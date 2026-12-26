-- Apply after the GM warehouse migrations. Reapply this file if a warehouse migration is rerun.
begin;

alter table public.tm_gm_warehouse_deliveries
 alter column quantity type numeric,
 add column if not exists claimed_amount numeric not null default 0,
 add column if not exists claim_by_mail boolean not null default false,
 add column if not exists claimed_character_id text,
 add column if not exists enchant smallint not null default 0 check(enchant between 0 and 15);
alter table public.tm_gm_warehouse_deliveries alter column claim_by_mail set default true;

create index if not exists tm_gm_warehouse_deliveries_user_idx
 on public.tm_gm_warehouse_deliveries(user_id);

create table if not exists public.tm_gm_inbox_dismissals (
 request_id uuid not null,
 user_id uuid not null,
 primary key(request_id,user_id),
 foreign key(request_id,user_id) references public.tm_gm_warehouse_deliveries(request_id,user_id) on delete cascade
);
alter table public.tm_gm_inbox_dismissals enable row level security;
revoke all on public.tm_gm_inbox_dismissals from public,anon,authenticated;

create or replace function public.tm_deliver_gm_warehouse(p_user uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare
 assets public.tm_beta_account_assets%rowtype;
 delivery public.tm_gm_warehouse_deliveries%rowtype;
 storage jsonb; stackable boolean; slot_index integer; amount integer;
 delivered_count integer:=0;
begin
 if not exists(select 1 from public.tm_gm_warehouse_deliveries where user_id=p_user and not delivered and not claim_by_mail) then return 0; end if;
 select * into assets from public.tm_beta_account_assets where user_id=p_user for update;
 if not found or jsonb_typeof(assets.snapshot->'warehouse') is distinct from 'array' then return 0; end if;
 storage:=assets.snapshot->'warehouse';
 for delivery in select d.* from public.tm_gm_warehouse_deliveries d join public.tm_gm_actions a using(request_id)
  where d.user_id=p_user and not d.delivered and not d.claim_by_mail order by a.created_at,d.request_id
 loop
  stackable:=public.tm_gm_item_stackable(delivery.item_key);
  if stackable is null then continue; end if;
  slot_index:=null;
  if stackable then
   select (n-1)::int into slot_index from jsonb_array_elements(storage) with ordinality s(e,n)
   where e->>'key'=delivery.item_key and e->>'slot' is null and not (e ? 'locked')
    and (e->>'count')::bigint<=2147483647-delivery.quantity order by n limit 1;
  end if;
  if slot_index is not null then
   storage:=jsonb_set(storage,array[slot_index::text,'count'],
    to_jsonb((storage->slot_index->>'count')::bigint+delivery.quantity));
  else
   amount:=case when stackable then 1 else delivery.quantity end;
   if jsonb_array_length(storage)+amount>300 then continue; end if;
   storage:=storage||(select jsonb_agg(jsonb_build_object('uid',gen_random_uuid(),'key',delivery.item_key,
    'count',case when stackable then delivery.quantity else 1 end,'slot',null)) from generate_series(1,amount));
  end if;
  update public.tm_gm_warehouse_deliveries set delivered=true where request_id=delivery.request_id and user_id=p_user;
  delivered_count:=delivered_count+1;
 end loop;
 if delivered_count>0 then
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{warehouse}',storage),
   revision=revision+1,updated_at=now() where user_id=p_user;
 end if;
 return delivered_count;
end; $$;

create or replace function public.tm_gm_action(
 p_request_id uuid,p_kind text,p_payload jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_require_gm();
 prior public.tm_gm_actions%rowtype;
 target_user uuid;
 target_character text;
 selection record;
 item_key text;
 amount numeric;
 refinement smallint := 0;
 processed integer := 0;
 pending integer := 0;
 action_result jsonb;
begin
 if p_request_id is null or p_kind is null or p_kind not in ('gift','broadcast','boss')
  or jsonb_typeof(p_payload) is distinct from 'object' or pg_column_size(case when p_kind='gift' then p_payload-'quantity' else p_payload end)>4096
  or char_length(btrim(coalesce(p_payload->>'reason',''))) not between 1 and 250 then
  raise exception 'TM_FORMAT';
 end if;
 insert into public.tm_gm_actions(request_id,operator_id,kind,payload)
 values(p_request_id,actor,p_kind,p_payload) on conflict do nothing;
 if not found then
  select * into prior from public.tm_gm_actions where request_id=p_request_id;
  if (prior.operator_id,prior.kind,prior.payload) is distinct from (actor,p_kind,p_payload) then
   raise exception 'TM_REQUEST_MISMATCH';
  end if;
  return prior.result;
 end if;

 if p_kind='gift' then
  if coalesce(p_payload->>'scope','') not in ('one','all') then raise exception 'TM_FORMAT'; end if;
  if p_payload->>'scope'='one' then
   target_user:=(p_payload->>'userId')::uuid;
   target_character:=p_payload->>'characterId';
   if target_user is null or target_character is null then raise exception 'TM_CHARACTER'; end if;
  end if;
  item_key:=case p_payload->>'item' when '990203' then 'etcitem:990203' when 'raffle_tickets' then 'etcitem:990105' else p_payload->>'item' end;
  if coalesce(p_payload->>'quantity','') !~ '^[1-9][0-9]*$' then raise exception 'TM_FORMAT'; end if;
  amount:=(p_payload->>'quantity')::numeric;
  if item_key is null
   or (item_key<>'diamonds' and public.tm_gm_item_stackable(item_key) is null)
   then raise exception 'TM_FORMAT'; end if;
  -- Refinement: weapons and armor only, same +15 cap as the game and the online account check.
  if coalesce(p_payload->>'enchant','0') !~ '^([0-9]|1[0-5])$' then raise exception 'TM_FORMAT'; end if;
  refinement:=coalesce(p_payload->>'enchant','0')::smallint;
  if refinement>0 and (item_key !~ '^(weapon|armor):' or public.tm_gm_item_stackable(item_key) is distinct from false
   or item_key='armor:21230' and refinement>9) then raise exception 'TM_FORMAT'; end if;
  for selection in
   select r.user_id,c.id as character_id from public.tm_player_rosters r
   cross join lateral (select slot->>'id' as id from jsonb_array_elements(r.characters) with ordinality s(slot,n)
    where slot->>'id' is not null and (target_character is null or slot->>'id'=target_character) order by n limit 1) c
   where target_user is null or r.user_id=target_user order by r.user_id
  loop
   insert into public.tm_gm_warehouse_deliveries(request_id,user_id,item_key,quantity,delivered,claim_by_mail,enchant)
    values(p_request_id,selection.user_id,item_key,amount,false,true,refinement);
   pending:=pending+1;
   processed:=processed+1;
  end loop;
  if target_user is not null and processed=0 then raise exception 'TM_CHARACTER'; end if;
  action_result:=jsonb_build_object('recipients',processed,'pendingWarehouse',pending);
 elsif p_kind='broadcast' then
  if char_length(btrim(coalesce(p_payload->>'message',''))) not between 1 and 250 then raise exception 'TM_FORMAT'; end if;
  action_result:=jsonb_build_object('recorded',true);
 else
  if coalesce(p_payload->>'mapId','') !~ '^[0-9]{1,9}$'
   or coalesce(p_payload->>'npcId','') !~ '^[1-9][0-9]{0,8}$' then raise exception 'TM_FORMAT'; end if;
  action_result:=jsonb_build_object('queued',true);
 end if;
 update public.tm_gm_actions set result=action_result where request_id=p_request_id;
 return action_result;
end; $$;

create or replace function public.tm_get_gm_inbox()
returns jsonb
language sql stable security definer set search_path=''
as $$
 select coalesce(jsonb_agg(to_jsonb(m) order by m.claimable desc,m."sentAt" desc,m.id desc),'[]'::jsonb)
 from (
  select d.request_id as id,d.item_key as "itemKey",d.enchant,(case when d.delivered then d.quantity else d.quantity-d.claimed_amount end)::text as quantity,d.delivered,
         d.claim_by_mail and not d.delivered as claimable,
         d.claimed_character_id is not null as claimed,
         a.created_at as "sentAt",a.payload->>'reason' as reason
  from public.tm_gm_warehouse_deliveries d
  join public.tm_gm_actions a on a.request_id=d.request_id
  where d.user_id=(select auth.uid()) and a.kind='gift'
   and not exists (
    select 1 from public.tm_gm_inbox_dismissals hidden
    where hidden.request_id=d.request_id and hidden.user_id=d.user_id
   )
  order by claimable desc,a.created_at desc,d.request_id desc
  limit 50
 ) m;
$$;

create or replace function public.tm_delete_gm_inbox_message(p_request_id uuid)
returns void
language sql security definer set search_path=''
as $$
 insert into public.tm_gm_inbox_dismissals(request_id,user_id)
 select d.request_id,d.user_id
 from public.tm_gm_warehouse_deliveries d
 where d.request_id=p_request_id and d.user_id=(select auth.uid()) and (not d.claim_by_mail or d.delivered)
 on conflict(request_id,user_id) do nothing;
$$;

create or replace function public.tm_claim_gm_inbox_message(p_character_id text,p_request_id uuid,p_assets_revision bigint)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 actor uuid:=public.tm_economy_actor(p_character_id);
 assets public.tm_beta_account_assets%rowtype;
 delivery public.tm_gm_warehouse_deliveries%rowtype;
 bag_path text[]:=array['characters',p_character_id,'inventory'];
 bag jsonb;
 balance bigint;
 diamond_path text[]:=array['characters',p_character_id,'diamonds'];
 stackable boolean;
 slot_index integer;
 slots_needed integer;
 remaining numeric;
 taken integer;
begin
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 select * into delivery from public.tm_gm_warehouse_deliveries
  where user_id=actor and request_id=p_request_id for update;
 if not found or not delivery.claim_by_mail then raise exception 'TM_MAIL_UNAVAILABLE'; end if;
 if delivery.delivered then return jsonb_build_object('alreadyClaimed',true); end if;
 bag:=assets.snapshot#>bag_path;
 if assets.revision is null or assets.revision is distinct from p_assets_revision
  or jsonb_typeof(bag) is distinct from 'array' then raise exception 'TM_MAIL_SYNC'; end if;
 remaining:=delivery.quantity-delivery.claimed_amount;
 if remaining<=0 then raise exception 'TM_MAIL_UNAVAILABLE'; end if;
 if delivery.item_key='diamonds' then
  balance:=(assets.snapshot#>>diamond_path)::bigint;
  if balance is null or balance<0 or balance>=2147483647 then raise exception 'TM_MAIL_BALANCE'; end if;
  taken:=least(remaining,2147483647-balance)::integer;
  balance:=balance+taken;
  if balance is null or balance>2147483647 then raise exception 'TM_MAIL_BALANCE'; end if;
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,diamond_path,to_jsonb(balance)),
   revision=revision+1,updated_at=now() where user_id=actor returning * into assets;
  update public.tm_gm_warehouse_deliveries set delivered=(remaining=taken),claimed_amount=claimed_amount+taken,claimed_character_id=p_character_id
   where request_id=p_request_id and user_id=actor;
  return jsonb_build_object('diamonds',balance,'assetsRevision',assets.revision,'remaining',(remaining-taken)::text);
 end if;
 stackable:=public.tm_gm_item_stackable(delivery.item_key);
 if stackable is null then raise exception 'TM_MAIL_UNAVAILABLE'; end if;
 taken:=0;
 if stackable then
  select (n-1)::integer into slot_index from jsonb_array_elements(bag) with ordinality s(item,n)
   where item->>'key'=delivery.item_key and item->>'slot' is null and not (item ? 'locked')
    and coalesce(item->>'enchant','0')='0' and coalesce(item->>'bless','1')='1'
    and (item->>'count')::bigint between 1 and 2147483646 order by n limit 1;
  if slot_index is not null then
   balance:=(bag->slot_index->>'count')::bigint;
   taken:=least(remaining,2147483647-balance)::integer;
   bag:=jsonb_set(bag,array[slot_index::text,'count'],to_jsonb(balance+taken));
  end if;
  if taken<remaining and taken<2147483647 and jsonb_array_length(bag)<200 then
   balance:=least(remaining-taken,2147483647-taken)::integer;
   bag:=bag||jsonb_build_array(jsonb_build_object('uid',gen_random_uuid(),'key',delivery.item_key,'count',balance,'slot',null));
   taken:=taken+balance;
  end if;
 else
  slots_needed:=least(remaining,200-jsonb_array_length(bag))::integer;
  if slots_needed>0 then
   bag:=bag||(select jsonb_agg(jsonb_build_object('uid',gen_random_uuid(),'key',delivery.item_key,
    'count',1,'slot',null)||case when delivery.enchant>0 then jsonb_build_object('enchant',delivery.enchant) else '{}'::jsonb end)
    from generate_series(1,slots_needed));
   taken:=slots_needed;
  end if;
 end if;
 if taken=0 then raise exception 'TM_MAIL_BAG_FULL'; end if;
 update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,bag_path,bag),
  revision=revision+1,updated_at=now() where user_id=actor returning * into assets;
 update public.tm_gm_warehouse_deliveries set delivered=(remaining=taken),claimed_amount=claimed_amount+taken,claimed_character_id=p_character_id
  where request_id=p_request_id and user_id=actor;
 return jsonb_build_object('inventory',bag,'assetsRevision',assets.revision,'remaining',(remaining-taken)::text);
end;
$$;

-- The GM page calls this before sending a refined gift. An older backend would silently send +0.
create or replace function public.tm_gm_gift_enchant_limit()
returns integer language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return 15;
end; $$;
revoke all on function public.tm_gm_gift_enchant_limit() from public,anon,authenticated;
grant execute on function public.tm_gm_gift_enchant_limit() to authenticated;

revoke all on function public.tm_get_gm_inbox() from public,anon,authenticated;
grant execute on function public.tm_get_gm_inbox() to authenticated;
revoke all on function public.tm_delete_gm_inbox_message(uuid) from public,anon,authenticated;
grant execute on function public.tm_delete_gm_inbox_message(uuid) to authenticated;
revoke all on function public.tm_claim_gm_inbox_message(text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.tm_claim_gm_inbox_message(text,uuid,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_GM_GIFT_ENCHANT_V1' as feature;
