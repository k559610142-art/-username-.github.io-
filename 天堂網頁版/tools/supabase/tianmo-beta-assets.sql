-- 天堂測試服資產：每個帳號的角色背包、收藏與共用倉庫同次寫入。
begin;

create table if not exists public.tm_beta_account_assets (
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 1 check (revision>0),
 snapshot jsonb not null,
 updated_at timestamptz not null default now()
);
alter table public.tm_beta_account_assets enable row level security;
revoke all on public.tm_beta_account_assets from public,anon,authenticated;

create or replace function public.tm_sync_beta_account_assets(p_revision bigint,p_snapshot jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 roster jsonb;
 assets public.tm_beta_account_assets%rowtype;
 cid text;
 entry jsonb;
 bag jsonb;
 stale boolean;
 item_count integer;
 distinct_count integer;
 skill_state jsonb;
 cloud_with_imports jsonb;
begin
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 if p_revision<0 or jsonb_typeof(p_snapshot) is distinct from 'object' or pg_column_size(p_snapshot)>2097152
  or not (p_snapshot ?& array['characters','warehouse'])
  or p_snapshot-array['characters','warehouse'] <> '{}'::jsonb
  or jsonb_typeof(p_snapshot->'characters') is distinct from 'object'
  or jsonb_typeof(p_snapshot->'warehouse') is distinct from 'array'
  then raise exception 'TM_FORMAT'; end if;

 select characters into roster from public.tm_player_rosters where user_id=actor for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 if (select count(*) from jsonb_each(p_snapshot->'characters')) <>
  (select count(*) from jsonb_array_elements(roster) slot where slot<>'null'::jsonb)
  then raise exception 'TM_CHARACTER'; end if;

 bag:=p_snapshot->'warehouse';
 if jsonb_array_length(bag)>300 or exists(
  select 1 from jsonb_array_elements(bag) item where item->>'slot' is not null
 ) then raise exception 'TM_FORMAT'; end if;
 for cid,entry in select key,value from jsonb_each(p_snapshot->'characters') loop
  if not exists(select 1 from jsonb_array_elements(roster) slot where slot->>'id'=cid)
   then raise exception 'TM_CHARACTER'; end if;
  if jsonb_typeof(entry) is distinct from 'object'
   or not (entry ?& array['inventory','diamonds','collection','cards','tdj','bossEnchant'])
   or entry-array['inventory','diamonds','collection','cards','tdj','bossEnchant','skills'] <> '{}'::jsonb
   or jsonb_typeof(entry->'inventory') is distinct from 'array'
   or jsonb_typeof(entry->'collection') is distinct from 'array'
   or jsonb_typeof(entry->'diamonds') is distinct from 'number'
   or (entry->>'diamonds') !~ '^[0-9]{1,10}$'
   or (entry->>'diamonds')::numeric>2147483647
   or jsonb_typeof(entry->'cards') not in ('object','null')
   or jsonb_typeof(entry->'tdj') not in ('object','null')
   or jsonb_typeof(entry->'bossEnchant') not in ('object','null')
   then raise exception 'TM_FORMAT'; end if;
  if jsonb_array_length(entry->'inventory')>200 then raise exception 'TM_FORMAT'; end if;
  if entry ? 'skills' then
   skill_state:=entry->'skills';
   if jsonb_typeof(skill_state) is distinct from 'object'
    or jsonb_typeof(skill_state->'ids') is distinct from 'array'
    or jsonb_typeof(skill_state->'element') is distinct from 'string'
    or (skill_state->>'element') not in ('','地','風','水','火')
    or skill_state-array['ids','element','resets']<>'{}'::jsonb
    or (skill_state ? 'resets' and (jsonb_typeof(skill_state->'resets')<>'number'
     or skill_state->>'resets' !~ '^[0-9]{1,9}$')) then raise exception 'TM_FORMAT'; end if;
   if jsonb_array_length(skill_state->'ids')>1000
    or exists(select 1 from jsonb_array_elements(skill_state->'ids') id
      where jsonb_typeof(id)<>'number' or id::text !~ '^[1-9][0-9]{0,8}$')
    or (select count(distinct id) from jsonb_array_elements(skill_state->'ids') id)
       <>jsonb_array_length(skill_state->'ids') then raise exception 'TM_FORMAT'; end if;
  end if;
  bag:=bag||(entry->'inventory');
 end loop;
 -- 同一件裝備不能同時出現在兩個角色背包或共用倉庫。
 select count(*),count(distinct item->>'uid') into item_count,distinct_count
 from jsonb_array_elements(bag) item;
 if item_count<>distinct_count or exists(
  select 1 from jsonb_array_elements(bag) item where
   jsonb_typeof(item->'uid') is distinct from 'string'
   or char_length(item->>'uid') not between 1 and 80
 ) then raise exception 'TM_DUPLICATE_ITEM'; end if;

 insert into public.tm_beta_account_assets(user_id,snapshot) values(actor,p_snapshot) on conflict do nothing;
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 for cid,entry in select key,value from jsonb_each(p_snapshot->'characters') loop
  skill_state:=assets.snapshot #> array['characters',cid,'skills'];
  if skill_state is not null and not (entry ? 'skills') then
   p_snapshot:=jsonb_set(p_snapshot,array['characters',cid,'skills'],skill_state);
  end if;
 end loop;
 stale:=assets.snapshot<>p_snapshot and p_revision is distinct from assets.revision;
 if not stale and assets.snapshot<>p_snapshot then
  update public.tm_beta_account_assets set snapshot=p_snapshot,revision=revision+1,updated_at=now()
  where user_id=actor returning * into assets;
 elsif stale then
  -- An older device may be the sole copy of learned skills. Import that field
  -- once without accepting its stale inventory, equipment or warehouse.
  cloud_with_imports:=assets.snapshot;
  for cid,entry in select key,value from jsonb_each(p_snapshot->'characters') loop
   if entry ? 'skills' and cloud_with_imports #> array['characters',cid] is not null
    and cloud_with_imports #> array['characters',cid,'skills'] is null
    and (entry->'skills'->'ids'<>'[]'::jsonb or entry->'skills'->>'element'<>'') then
    cloud_with_imports:=jsonb_set(cloud_with_imports,array['characters',cid,'skills'],entry->'skills');
   end if;
  end loop;
  if cloud_with_imports<>assets.snapshot then
   update public.tm_beta_account_assets set snapshot=cloud_with_imports,revision=revision+1,updated_at=now()
   where user_id=actor returning * into assets;
  end if;
 end if;
 return jsonb_build_object('revision',assets.revision,'snapshot',assets.snapshot,'conflict',stale);
end; $$;

revoke all on function public.tm_sync_beta_account_assets(bigint,jsonb) from public,anon,authenticated;
grant execute on function public.tm_sync_beta_account_assets(bigint,jsonb) to authenticated;

commit;
