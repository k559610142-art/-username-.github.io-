-- Apply last, after character safety, beta assets and the mercenary SQL.
begin;

create table if not exists public.tm_account_trade_restrictions (
 user_id uuid primary key references auth.users(id) on delete cascade,
 character_id text not null,
 reason text not null check (char_length(reason) between 1 and 250),
 operator_id uuid not null,
 created_at timestamptz not null default now()
);
alter table public.tm_account_trade_restrictions enable row level security;
revoke all on public.tm_account_trade_restrictions from public,anon,authenticated;

create or replace function public.tm_trade_account_allowed(p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select p_user is not null and not exists (
  select 1 from public.tm_account_trade_restrictions where user_id=p_user
 );
$$;

create or replace function public.tm_my_trade_access()
returns boolean language sql stable security definer set search_path='' as $$
 select public.tm_trade_account_allowed(auth.uid());
$$;

create or replace function public.tm_gm_account_trade_restriction(
 p_user uuid,p_character text,p_reason text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare gm uuid:=public.tm_require_gm();
begin
 if p_reason is not null then
  if char_length(btrim(p_reason)) not between 1 and 250 then raise exception 'TM_FORMAT'; end if;
  perform 1 from public.tm_player_rosters r where r.user_id=p_user and exists (
   select 1 from jsonb_array_elements(r.characters) c where c->>'id'=p_character
  ) for update;
  if not found then raise exception 'TM_CHARACTER'; end if;
  insert into public.tm_account_trade_restrictions(user_id,character_id,reason,operator_id)
  values(p_user,p_character,btrim(p_reason),gm) on conflict(user_id) do nothing;
 end if;
 return coalesce((select jsonb_build_object(
   'restricted',true,'reason',reason,'characterId',character_id,'operatorId',operator_id,'at',created_at)
  from public.tm_account_trade_restrictions where user_id=p_user),jsonb_build_object('restricted',false));
end; $$;

create or replace function public.tm_merc_actor(p_character_id text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.tm_economy_actor(p_character_id);
begin
 if not public.tm_trade_account_allowed(actor) then raise exception 'TM_TRADE_RESTRICTED'; end if;
 return actor;
end; $$;

alter table public.tm_merc_listings add column if not exists verified boolean not null default false;

create or replace function public.tm_merc_listing_allowed(p_user uuid,p_character text)
returns boolean language sql stable security definer set search_path='' as $$
 select public.tm_trade_account_allowed(p_user)
 and not exists (select 1 from public.tm_character_safety s where s.user_id=p_user and s.character_id=p_character and s.disabled)
 and exists (select 1 from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) c
  where r.user_id=p_user and c->>'id'=p_character);
$$;

-- Canonical projection of equipped items. Keep accessory and attribute progression separate.
create or replace function public.tm_merc_equipment_snapshot(p_items jsonb,p_inventory boolean)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
 item jsonb;
 equipment jsonb:='[]'::jsonb;
 slots text[]:='{}';
 slot_name text;
 item_key text;
 refinement numeric;
begin
 if jsonb_typeof(p_items) is distinct from 'array' then return null; end if;
 for item in select value from jsonb_array_elements(p_items) loop
  slot_name:=item->>'slot';
  if p_inventory and slot_name is null then continue; end if;
  item_key:=item->>'key';
  if slot_name is null or slot_name not in ('weapon','weapon2','helm','armor','tshirt','pants','cloak',
    'glove','boots','shield','talisman','talisman2','talisman3','necklace','belt','earring','ring1','ring2','ring3','ring4')
    or slot_name=any(slots) or coalesce(item_key,'') !~ '^(weapon|armor):[0-9]+$'
    or (item_key like 'weapon:%')<>(slot_name in ('weapon','weapon2'))
    or (p_inventory and item->'count' is distinct from '1'::jsonb)
    or item->>'weaponBlessing'='damaged' then return null; end if;
  if item ? 'enchant' and (jsonb_typeof(item->'enchant') is distinct from 'number'
    or item->>'enchant' !~ '^-?[0-9]{1,3}$') then return null; end if;
  refinement:=coalesce((item->>'enchant')::numeric,0);
  if abs(refinement)>100 or (refinement>15 and slot_name not in
   ('necklace','belt','earring','ring1','ring2','ring3','ring4')) then return null; end if;
  slots:=array_append(slots,slot_name);
  equipment:=equipment||jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
   'key',item_key,'slot',slot_name,'enchant',refinement,'weaponBlessing',item->'weaponBlessing',
   'attributeScroll',item->'attributeScroll','attributeRank',item->'attributeRank')));
 end loop;
 return (select coalesce(jsonb_agg(e order by e->>'slot'),'[]'::jsonb) from jsonb_array_elements(equipment) e);
end; $$;

drop function if exists public.tm_register_paid_merc(text,integer,jsonb);
create or replace function public.tm_register_paid_merc(p_character_id text,p_hourly_price integer,p_snapshot jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_merc_actor(p_character_id);
 profile jsonb;
 progress public.tm_character_progress%rowtype;
 verified_vitals jsonb;
 equipment jsonb;
 submitted_equipment jsonb;
 current_level integer;
begin
 if p_hourly_price is null or p_hourly_price not between 1 and 500 or
  jsonb_typeof(p_snapshot) is distinct from 'object' or pg_column_size(p_snapshot)>8192 then raise exception 'TM_FORMAT'; end if;
 select c into profile from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) c
 where r.user_id=actor and c->>'id'=p_character_id;
 select * into progress from public.tm_character_progress where user_id=actor and character_id=p_character_id for share;
 if not found then raise exception 'TM_MERC_SYNC'; end if;
 current_level:=public.tm_level_for_experience(progress.experience);
 if current_level<30 then raise exception 'TM_MERC_LEVEL'; end if;
 if p_snapshot->'level' is distinct from to_jsonb(current_level) then raise exception 'TM_MERC_INVALID_CHARACTER'; end if;
 if jsonb_typeof(progress.checkpoint) is distinct from 'object' then raise exception 'TM_MERC_SYNC'; end if;
 verified_vitals:=public.tm_character_base_vitals(profile,progress.experience,progress.checkpoint);
 if verified_vitals is null
  or p_snapshot->'stats' is distinct from verified_vitals->'attributes'
  or progress.checkpoint->'statAllocations' is distinct from verified_vitals->'statAllocations'
  or progress.checkpoint->'elixirStats' is distinct from verified_vitals->'elixirStats'
  or progress.checkpoint->'vitalGrowth' is distinct from verified_vitals->'vitalGrowth'
  or p_snapshot->'maxHp' is distinct from progress.checkpoint->'maxHp'
  or p_snapshot->'maxMp' is distinct from progress.checkpoint->'maxMp'
 then raise exception 'TM_MERC_INVALID_CHARACTER'; end if;

 select public.tm_merc_equipment_snapshot(a.snapshot#>array['characters',p_character_id,'inventory'],true)
  into equipment from public.tm_beta_account_assets a where a.user_id=actor for share;
 if not found then raise exception 'TM_MERC_SYNC'; end if;
 submitted_equipment:=public.tm_merc_equipment_snapshot(p_snapshot->'equipment',false);
 if equipment is null or submitted_equipment is distinct from equipment then raise exception 'TM_MERC_INVALID_EQUIPMENT'; end if;
 if exists(select 1 from unnest(array['ac','meleeBonus','meleeHitBonus','rangedBonus','rangedHitBonus']) k
  where jsonb_typeof(p_snapshot->'combat'->k) is distinct from 'number' or
   case when jsonb_typeof(p_snapshot->'combat'->k)='number'
    then abs((p_snapshot->'combat'->>k)::numeric)>1000 else false end)
 then raise exception 'TM_MERC_INVALID_CHARACTER'; end if;
 insert into public.tm_merc_listings(user_id,character_id,hourly_price,snapshot,verified)
 values(actor,p_character_id,p_hourly_price,jsonb_build_object(
  'name',profile->'name','role',profile->'role','gender',profile->'gender','level',current_level,
  'maxHp',p_snapshot->'maxHp','maxMp',p_snapshot->'maxMp','combat',p_snapshot->'combat','equipment',equipment),true)
 on conflict(user_id,character_id) do update set hourly_price=excluded.hourly_price,
  snapshot=excluded.snapshot,verified=true;
 return jsonb_build_object('registered',true);
end; $$;


create or replace function public.tm_get_random_merc_board(p_character_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_merc_actor(p_character_id);
begin
 return jsonb_build_object(
  'registeredCount',(select count(*) from public.tm_merc_listings
    where verified and public.tm_merc_listing_allowed(user_id,character_id)),
  'availableCount',(select count(*) from public.tm_merc_listings l
    join public.tm_beta_account_assets a on a.user_id=l.user_id
    where l.user_id<>actor and l.verified and public.tm_merc_listing_allowed(l.user_id,l.character_id)
     and jsonb_typeof(a.snapshot #> array['characters',l.character_id,'inventory'])='array'
     and not exists(select 1 from public.tm_paid_merc_contracts c where c.merc_user_id=l.user_id
       and c.merc_character_id=l.character_id and c.ends_at>now())),
  'activeCount',(select count(*) from public.tm_paid_merc_contracts where hirer_user_id=actor and ends_at>now()),
  'mine',exists(select 1 from public.tm_merc_listings where user_id=actor and character_id=p_character_id and verified),
  'contracts',(select coalesce(jsonb_agg(jsonb_build_object(
    'contractId',c.contract_id,'endsAt',c.ends_at,'snapshot',c.snapshot,'playerId',c.merc_character_id
   ) order by c.started_at),'[]'::jsonb)
   from public.tm_paid_merc_contracts c where c.hirer_user_id=actor
    and c.hirer_character_id=p_character_id and c.ends_at>now()
    and public.tm_merc_listing_allowed(c.merc_user_id,c.merc_character_id)));
end; $$;

create or replace function public.tm_hire_random_merc(
 p_character_id text,p_hours integer,p_request_id uuid,p_assets_revision bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_merc_actor(p_character_id);
 receipt public.tm_paid_merc_contracts%rowtype;
 listing public.tm_merc_listings%rowtype;
 buyer public.tm_beta_account_assets%rowtype;
 recipient public.tm_beta_account_assets%rowtype;
 buyer_path text[];
 recipient_path text[];
 bag jsonb;
 recipient_bag jsonb;
 new_bag jsonb := '[]'::jsonb;
 item jsonb;
 stack_count bigint;
 stack_index integer;
 remaining bigint;
 cost integer;
 fee integer;
 points integer := case p_hours when 1 then 10 when 2 then 25 when 4 then 60 when 8 then 150 end;
 started timestamptz;
 contract_day date := public.tm_wallet_task_day();
begin
 if points is null or p_request_id is null then raise exception 'TM_FORMAT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('tm_hire_paid_merc',0));
 select * into receipt from public.tm_paid_merc_contracts where contract_id=p_request_id;
 if found then
  if not public.tm_merc_listing_allowed(receipt.merc_user_id,receipt.merc_character_id) then raise exception 'TM_MERC_UNAVAILABLE'; end if;
  if (receipt.hirer_user_id,receipt.hirer_character_id,receipt.hours,receipt.currency)
   is distinct from (actor,p_character_id,p_hours,'gold') then raise exception 'TM_REQUEST_MISMATCH'; end if;
  return jsonb_build_object('contractId',receipt.contract_id,'snapshot',receipt.snapshot,'playerId',receipt.merc_character_id,
   'endsAt',receipt.ends_at,'replayed',true);
 end if;
 started:=clock_timestamp();
 if (select count(*) from public.tm_paid_merc_contracts where hirer_user_id=actor and ends_at>started)>=3
 then raise exception 'TM_MERC_LIMIT'; end if;
 select l.* into listing from public.tm_merc_listings l join public.tm_beta_account_assets a on a.user_id=l.user_id
 where l.user_id<>actor and l.verified and public.tm_merc_listing_allowed(l.user_id,l.character_id)
  and jsonb_typeof(a.snapshot #> array['characters',l.character_id,'inventory'])='array'
  and not exists(select 1 from public.tm_paid_merc_contracts c where c.merc_user_id=l.user_id
   and c.merc_character_id=l.character_id and c.ends_at>started)
 order by random() limit 1 for share of l;
 if not found then raise exception 'TM_MERC_UNAVAILABLE'; end if;

 perform 1 from public.tm_beta_account_assets where user_id in (actor,listing.user_id) order by user_id for update;
 select * into buyer from public.tm_beta_account_assets where user_id=actor;
 if buyer.revision is distinct from p_assets_revision or buyer.revision is null then raise exception 'TM_MERC_SYNC'; end if;
 select * into recipient from public.tm_beta_account_assets where user_id=listing.user_id;
 buyer_path:=array['characters',p_character_id,'inventory'];
 recipient_path:=array['characters',listing.character_id,'inventory'];
 bag:=buyer.snapshot #> buyer_path;
 recipient_bag:=recipient.snapshot #> recipient_path;
 if jsonb_typeof(bag) is distinct from 'array' or jsonb_typeof(recipient_bag) is distinct from 'array'
  then raise exception 'TM_MERC_SYNC'; end if;
 cost:=100000*p_hours;
 fee:=cost/5;
 remaining:=cost;
 for item in select value from jsonb_array_elements(bag) loop
  if remaining>0 and item->>'key'='etcitem:40308' and item->>'slot' is null then
   stack_count:=(item->>'count')::bigint;
   if stack_count<=remaining then remaining:=remaining-stack_count;continue;end if;
   item:=jsonb_set(item,'{count}',to_jsonb(stack_count-remaining));
   remaining:=0;
  end if;
  new_bag:=new_bag||jsonb_build_array(item);
 end loop;
 if remaining>0 then raise exception 'TM_NO_GOLD'; end if;
 select (n-1)::int,(e->>'count')::bigint into stack_index,stack_count
 from jsonb_array_elements(recipient_bag) with ordinality s(e,n)
 where e->>'key'='etcitem:40308' and e->>'slot' is null and (e->>'count')::bigint<=2147483647-(cost-fee)
 order by n limit 1;
 if found then
  recipient_bag:=jsonb_set(recipient_bag,array[stack_index::text,'count'],to_jsonb(stack_count+cost-fee));
 else
  if jsonb_array_length(recipient_bag)>=200 then raise exception 'TM_MERC_RECIPIENT_BAG'; end if;
  recipient_bag:=recipient_bag||jsonb_build_array(jsonb_build_object(
   'uid',gen_random_uuid(),'key','etcitem:40308','count',cost-fee,'slot',null));
 end if;
 perform public.tm_record_merc_contract_points(listing.user_id,listing.character_id,p_request_id,p_hours);
 update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,buyer_path,new_bag),
  revision=revision+1,updated_at=now() where user_id=actor returning * into buyer;
 update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,recipient_path,recipient_bag),
  revision=revision+1,updated_at=now() where user_id=listing.user_id;
 insert into public.tm_paid_merc_contracts(contract_id,hirer_user_id,hirer_character_id,merc_user_id,
  merc_character_id,hours,cost,fee,points_awarded,started_at,ends_at,snapshot,currency)
 values(p_request_id,actor,p_character_id,listing.user_id,listing.character_id,p_hours,cost,fee,points,
  started,started+make_interval(hours=>p_hours),listing.snapshot,'gold') returning * into receipt;
 if exists(select 1 from public.tm_daily_gameplay_goals g where g.user_id=actor
  and g.character_id=p_character_id and g.task_day=contract_day) then
  perform public.tm_record_gameplay_wallet_event(actor,p_character_id,p_request_id,'merc','{}'::jsonb);
 else
  perform public.tm_record_daily_wallet_task(actor,p_character_id,contract_day,5,p_request_id);
 end if;
 return jsonb_build_object('contractId',receipt.contract_id,'snapshot',receipt.snapshot,'playerId',receipt.merc_character_id,
  'endsAt',receipt.ends_at,'replayed',false,'assetsRevision',buyer.revision,'inventory',new_bag,'cost',cost);
end; $$;

create or replace function public.tm_merc_mission(p_character_id text,p_action text,p_id uuid default null,
 p_mission text default null,p_use_token boolean default false,p_assets_revision bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_merc_actor(p_character_id);
 today date;
 used integer;
 job public.tm_merc_missions%rowtype;
 assets public.tm_beta_account_assets%rowtype;
 path text[] := array['characters',p_character_id,'inventory'];
 bag jsonb;
 item_index integer;
 item_count bigint;
 minutes integer;
 factor numeric;
 assigned_level integer;
 changed boolean := false;
begin
 if p_action is null or p_action not in ('status','start','claim','abandon') then raise exception 'TM_FORMAT'; end if;
 if p_action<>'status' then
  if p_id is null then raise exception 'TM_FORMAT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('tm_merc_mission:'||actor::text,0));
  select * into job from public.tm_merc_missions where id=p_id and user_id=actor and character_id=p_character_id;
 end if;
 today:=(clock_timestamp()+interval '3 hours') at time zone 'UTC';
 select count(*) into used from public.tm_merc_missions where user_id=actor and task_day=today and not used_token;
 if p_action='start' then
  if p_mission is null or p_mission not in ('patrol','escort','hunt') or p_use_token is null then raise exception 'TM_FORMAT'; end if;
  if job.id is not null and (job.mission<>p_mission or job.used_token<>p_use_token) then raise exception 'TM_FORMAT'; end if;
  if job.id is null then
   if exists(select 1 from public.tm_merc_missions where user_id=actor and state='active') then raise exception 'TM_MISSION_ACTIVE'; end if;
   if p_use_token<>(used>=10) then raise exception 'TM_MISSION_QUOTA'; end if;
   select (snapshot->>'level')::int into assigned_level from public.tm_merc_listings
    where user_id<>actor and verified and public.tm_merc_listing_allowed(user_id,character_id) order by random() limit 1;
   if not found then raise exception 'TM_MERC_UNAVAILABLE'; end if;
   minutes:=case p_mission when 'patrol' then 30 when 'escort' then 180 else 120 end;
   factor:=case p_mission when 'patrol' then 1 when 'escort' then 1.2 else 1.5 end;
   insert into public.tm_merc_missions values(p_id,actor,p_character_id,p_mission,today,p_use_token,
    round(assigned_level*assigned_level*minutes*factor),round(assigned_level*500*minutes*factor/60),
    clock_timestamp()+make_interval(mins=>minutes),'active') returning * into job;
   changed:=p_use_token;
  end if;
 elsif p_action in ('claim','abandon') then
  if job.id is null or (job.state<>'active' and job.state<>case p_action when 'claim' then 'claimed' else 'abandoned' end)
   then raise exception 'TM_MISSION_MISSING'; end if;
  if job.state='active' then
   if p_action='claim' and job.ends_at>clock_timestamp() then raise exception 'TM_MISSION_WAIT'; end if;
   update public.tm_merc_missions set state=case p_action when 'claim' then 'claimed' else 'abandoned' end
    where id=p_id returning * into job;
   changed:=p_action='claim';
  end if;
 end if;
 if changed then
  select * into assets from public.tm_beta_account_assets where user_id=actor for update;
  bag:=assets.snapshot #> path;
  if assets.revision is null or assets.revision is distinct from p_assets_revision or jsonb_typeof(bag) is distinct from 'array'
   then raise exception 'TM_MERC_SYNC'; end if;
  select (n-1)::int,(e->>'count')::bigint into item_index,item_count
   from jsonb_array_elements(bag) with ordinality s(e,n)
   where e->>'slot' is null and e->>'key'=case p_action when 'start' then 'etcitem:990102' else 'etcitem:40308' end
    and (e->>'count')::bigint between 1 and case p_action when 'start' then 2147483647 else 2147483647-job.gold end
   order by n limit 1;
  if p_action='start' then
   if not found then raise exception 'TM_MISSION_TOKEN'; end if;
   if item_count=1 then bag:=bag-item_index;
   else bag:=jsonb_set(bag,array[item_index::text,'count'],to_jsonb(item_count-1)); end if;
  else
   if found then bag:=jsonb_set(bag,array[item_index::text,'count'],to_jsonb(item_count+job.gold));
   else
    if jsonb_array_length(bag)>=200 then raise exception 'TM_MISSION_BAG'; end if;
    bag:=bag||jsonb_build_array(jsonb_build_object('uid',gen_random_uuid(),'key','etcitem:40308','count',job.gold,'slot',null));
   end if;
   insert into public.tm_character_progress(user_id,character_id,experience,revision) values(actor,p_character_id,job.experience,1)
   on conflict(user_id,character_id) do update set
    experience=least(49136130653,tm_character_progress.experience+excluded.experience),
    revision=tm_character_progress.revision+1,updated_at=now();
  end if;
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,path,bag),revision=revision+1,updated_at=now()
   where user_id=actor returning * into assets;
 end if;
 return jsonb_build_object(
  'freeLeft',greatest(0,10-(select count(*) from public.tm_merc_missions where user_id=actor and task_day=today and not used_token)),
  'active',(select to_jsonb(m)-'user_id' from public.tm_merc_missions m where user_id=actor and state='active'),
  'result',case when job.id is not null then to_jsonb(job)-'user_id' end,
  'inventory',bag,'assetsRevision',assets.revision);
end; $$;

create or replace function public.tm_get_merc_shop_points(p_character_id text) returns bigint
language plpgsql security definer set search_path='' as $$
declare actor uuid := public.tm_merc_actor(p_character_id);
begin
 return coalesce((select points from public.tm_merc_points
  where user_id=actor and character_id=p_character_id),0);
end; $$;

create or replace function public.tm_redeem_merc_raffle_ticket(p_character_id text,p_request_id uuid)
returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_merc_actor(p_character_id);
 balance bigint;
 receipt public.tm_wallet_credits%rowtype;
 credit jsonb;
begin
 if p_request_id is null then raise exception 'TM_FORMAT'; end if;
 select points into balance from public.tm_merc_points
 where user_id=actor and character_id=p_character_id for update;
 select * into receipt from public.tm_wallet_credits where source='merc_shop' and source_id=p_request_id;
 if found then
  if (receipt.user_id,receipt.character_id,receipt.diamonds_added,receipt.tickets_added)
   is distinct from (actor,p_character_id,0,1) then raise exception 'TM_REQUEST_MISMATCH'; end if;
  return jsonb_build_object('points',coalesce(balance,0),'replayed',true);
 end if;
 if coalesce(balance,0)<300 then raise exception 'TM_NO_MERC_POINTS'; end if;
 credit:=public.tm_credit_wallet(actor,p_character_id,'merc_shop',p_request_id,0,1);
 if not (credit->>'replayed')::boolean then
  update public.tm_merc_points set points=points-300 where user_id=actor and character_id=p_character_id
  returning points into balance;
 end if;
 return jsonb_build_object('points',balance,'replayed',(credit->>'replayed')::boolean);
end; $$;


revoke all on function public.tm_trade_account_allowed(uuid),public.tm_merc_actor(text),
 public.tm_merc_listing_allowed(uuid,text),public.tm_merc_equipment_snapshot(jsonb,boolean),
 public.tm_my_trade_access(),public.tm_gm_account_trade_restriction(uuid,text,text)
 from public,anon,authenticated;
revoke all on function public.tm_register_paid_merc(text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.tm_my_trade_access(),public.tm_gm_account_trade_restriction(uuid,text,text),
 public.tm_register_paid_merc(text,integer,jsonb) to authenticated;
do $$
declare legacy regprocedure;
begin
 for legacy in
  select p.oid::regprocedure from pg_catalog.pg_proc p
  where p.pronamespace='public'::regnamespace and p.prokind='f'
   and p.proname in ('tm_get_paid_merc_board','tm_hire_merc_listing','tm_hire_paid_merc')
 loop
  execute format('revoke execute on function %s from public,anon,authenticated',legacy);
 end loop;
end; $$;
notify pgrst,'reload schema';
commit;
