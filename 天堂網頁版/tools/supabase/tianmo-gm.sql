-- Apply after tianmo-phase2.sql and tianmo-beta-assets.sql.
begin;

create table if not exists public.tm_gm_actions (
 request_id uuid primary key,
 operator_id uuid not null,
 kind text not null,
 payload jsonb not null,
 result jsonb,
 created_at timestamptz not null default now()
);
create table if not exists public.tm_gm_warehouse_deliveries (
 request_id uuid not null references public.tm_gm_actions(request_id),
 user_id uuid not null references auth.users(id) on delete cascade,
 item_key text not null,
 quantity integer not null check(quantity>0),
 delivered boolean not null default false,
 primary key(request_id,user_id)
);
alter table public.tm_gm_actions enable row level security;
alter table public.tm_gm_warehouse_deliveries enable row level security;
revoke all on public.tm_gm_actions,public.tm_gm_warehouse_deliveries from public,anon,authenticated;

create or replace function public.tm_require_gm() returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if not exists(select 1 from public.tm_staff_roles where user_id=actor and role in ('gm','admin')) then
  raise exception 'TM_GM_REQUIRED';
 end if;
 return actor;
end; $$;

create or replace function public.tm_gm_find_players(p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return (select coalesce(jsonb_agg(matches),'[]'::jsonb) from (
  select r.user_id as "userId",c->>'id' as "characterId",c->>'name' as name,c->>'role' as role,
   coalesce((select jsonb_agg(e) from jsonb_array_elements(
    coalesce(a.snapshot->'characters'->(c->>'id')->'inventory','[]'::jsonb)) e
    where coalesce(e->>'slot','')<>''),'[]'::jsonb) as equipment
  from public.tm_player_rosters r left join public.tm_beta_account_assets a on a.user_id=r.user_id
  cross join lateral jsonb_array_elements(r.characters) c
  where c->>'id' is not null and strpos(lower(c->>'name'),lower(btrim(coalesce(p_name,''))))>0
  order by c->>'name',r.user_id limit 50) matches);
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
 amount integer;
 processed integer := 0;
 pending integer := 0;
 assets public.tm_beta_account_assets%rowtype;
 warehouse jsonb;
 action_result jsonb;
begin
 if p_request_id is null or p_kind is null or p_kind not in ('gift','broadcast','boss')
  or jsonb_typeof(p_payload) is distinct from 'object' or pg_column_size(p_payload)>4096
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
  item_key:=p_payload->>'item';
  amount:=(p_payload->>'quantity')::integer;
  if amount is null or amount not between 1 and 1000000 or item_key is null
   or (item_key not in ('diamonds','raffle_tickets','etcitem:990105') and item_key !~ '^(etcitem|weapon|armor):[1-9][0-9]*$')
   then raise exception 'TM_FORMAT'; end if;
  for selection in
   select r.user_id,c.id as character_id from public.tm_player_rosters r
   cross join lateral (select slot->>'id' as id from jsonb_array_elements(r.characters) with ordinality s(slot,n)
    where slot->>'id' is not null and (target_character is null or slot->>'id'=target_character) order by n limit 1) c
   where target_user is null or r.user_id=target_user order by r.user_id
  loop
   if item_key in ('diamonds','raffle_tickets','etcitem:990105') then
    perform public.tm_credit_wallet(selection.user_id,selection.character_id,'staff_grant',gen_random_uuid(),
     case when item_key='diamonds' then amount else 0 end,
     case when item_key='diamonds' then 0 else amount end);
   else
    insert into public.tm_gm_warehouse_deliveries values(p_request_id,selection.user_id,item_key,amount,false);
    select * into assets from public.tm_beta_account_assets where user_id=selection.user_id for update;
    warehouse:=assets.snapshot->'warehouse';
    if found and jsonb_array_length(warehouse)+amount<=300 then
     select warehouse||jsonb_agg(jsonb_build_object('uid',gen_random_uuid(),'key',item_key,
      'count',1,'slot',null)) into warehouse from generate_series(1,amount);
     update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{warehouse}',warehouse),
      revision=revision+1,updated_at=now() where user_id=selection.user_id;
     update public.tm_gm_warehouse_deliveries set delivered=true where request_id=p_request_id and user_id=selection.user_id;
    else
     pending:=pending+1;
    end if;
   end if;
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

create or replace function public.tm_get_gm_broadcasts(p_character_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_economy_actor(p_character_id);
 return (select coalesce(jsonb_agg(messages order by "sentAt"),'[]'::jsonb) from (
  select request_id as id,payload->>'message' as message,created_at as "sentAt"
  from public.tm_gm_actions where kind='broadcast' and created_at>=now()-interval '5 minutes'
  order by created_at desc limit 50) messages);
end; $$;

revoke all on function public.tm_require_gm(),public.tm_gm_find_players(text),public.tm_gm_action(uuid,text,jsonb)
 from public,anon,authenticated;
grant execute on function public.tm_gm_find_players(text),public.tm_gm_action(uuid,text,jsonb) to authenticated;
revoke all on function public.tm_get_gm_broadcasts(text) from public,anon,authenticated;
grant execute on function public.tm_get_gm_broadcasts(text) to authenticated;
commit;
