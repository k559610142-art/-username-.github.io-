-- Apply after tianmo-account-trade-safety.sql. Keep gameplay access local for restricted accounts.
begin;

alter table public.tm_account_trade_restrictions alter column operator_id drop not null;

create or replace function public.tm_lock_online_account(p_user uuid,p_character text,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 insert into public.tm_account_trade_restrictions(user_id,character_id,reason,operator_id)
 values(p_user,p_character,p_reason,null) on conflict(user_id) do nothing;
 -- Returning an error object lets the marker commit with the rejected operation.
 return jsonb_build_object('error','TM_ACCOUNT_OFFLINE_ONLY');
end; $$;

create or replace function public.tm_require_online_account(p_user uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if p_user is not null and not public.tm_trade_account_allowed(p_user) then
  raise exception 'TM_ACCOUNT_OFFLINE_ONLY';
 end if;
end; $$;

create or replace function public.tm_gear_over_online_limit(p_items jsonb)
returns boolean language sql immutable set search_path='' as $$
 select exists(
  select 1
  from jsonb_array_elements(case when jsonb_typeof(p_items)='array' then p_items else '[]'::jsonb end) e
  where (e->>'key' ~ '^weapon:[0-9]+$' or e->>'key' ~ '^armor:[0-9]+$' and
   e->>'slot' in ('helm','armor','tshirt','pants','cloak','glove','boots','shield'))
  and case
   when jsonb_typeof(e->'enchant')='number'
    or (e->>'enchant') ~ '^[0-9]{1,9}(\.[0-9]{1,9})?$'
   then (e->>'enchant')::numeric>15
   else false
  end
 );
$$;


create or replace function public.tm_economy_actor(p_character_id text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 perform public.tm_require_online_account(actor);
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 perform 1 from public.tm_player_rosters r
 where r.user_id=actor and exists(
  select 1 from jsonb_array_elements(r.characters) as slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 if not public.tm_character_access(p_character_id) then raise exception 'TM_CHARACTER_DISABLED'; end if;
 return actor;
end; $$;

create or replace function public.tm_load_roster() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 roster public.tm_player_rosters%rowtype;
begin
 perform public.tm_require_online_account(actor);
 if actor is null or not exists (
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 select * into roster from public.tm_player_rosters where user_id=actor;
 return jsonb_build_object('revision',coalesce(roster.revision,0),
  'characters',coalesce(roster.characters,'[null,null,null,null]'::jsonb));
end; $$;

create or replace function public.tm_save_roster(p_revision bigint,p_characters jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 entry jsonb;
 stat text;
 attr jsonb;
 points integer;
 ids text[] := array[]::text[];
 names text[] := array[]::text[];
 character_id text;
 character_name text;
 role text;
 next_revision bigint;
begin
 perform public.tm_require_online_account(actor);
 if actor is null or not exists (
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 if p_revision is null or p_revision<0 or jsonb_typeof(p_characters) is distinct from 'array'
    or pg_column_size(p_characters)>8192 then raise exception 'TM_FORMAT'; end if;
 if jsonb_array_length(p_characters)<>4 then raise exception 'TM_FORMAT'; end if;

 for entry in select value from jsonb_array_elements(p_characters) loop
  if entry='null'::jsonb then continue; end if;
  if jsonb_typeof(entry) is distinct from 'object' then raise exception 'TM_FORMAT'; end if;
  if not (entry ?& array['id','name','role','gender','stats'])
     or entry-array['id','name','role','gender','stats'] <> '{}'::jsonb
     or jsonb_typeof(entry->'id') is distinct from 'string'
     or jsonb_typeof(entry->'name') is distinct from 'string'
     or jsonb_typeof(entry->'role') is distinct from 'string'
     or jsonb_typeof(entry->'gender') is distinct from 'number'
     or jsonb_typeof(entry->'stats') is distinct from 'object'
     then raise exception 'TM_FORMAT'; end if;
  character_id := entry->>'id';
  character_name := entry->>'name';
  role := entry->>'role';
  if character_id !~ '^[a-z0-9-]{1,80}$'
     or char_length(character_name) not between 1 and 12
     or character_name ~ '[[:space:][:cntrl:]]'
     or role not in ('騎士','法師','王族','妖精','黑妖','龍騎士','幻術師','戰士','油傘女')
     or (entry->>'gender') not in ('0','1')
     or (role='油傘女' and entry->>'gender'<>'1')
     or character_id=any(ids) or lower(character_name)=any(names)
     then raise exception 'TM_FORMAT'; end if;
  if (entry->'stats')-array['str','dex','con','wis','cha','int'] <> '{}'::jsonb then
   raise exception 'TM_FORMAT';
  end if;
  points := 0;
  foreach stat in array array['str','dex','con','wis','cha','int'] loop
   attr := entry->'stats'->stat;
   if jsonb_typeof(attr) is distinct from 'number' or attr::text !~ '^([7-9]|1[0-9]|20)$' then
    raise exception 'TM_FORMAT';
   end if;
   points := points+attr::text::integer;
  end loop;
  if points<>75 then raise exception 'TM_FORMAT'; end if;
  ids := array_append(ids,character_id);
  names := array_append(names,lower(character_name));
 end loop;

 if p_revision=0 then
  insert into public.tm_player_rosters(user_id,revision,characters)
  values(actor,1,p_characters) on conflict(user_id) do nothing
  returning revision into next_revision;
 else
  update public.tm_player_rosters set revision=revision+1,characters=p_characters,updated_at=now()
  where user_id=actor and revision=p_revision returning revision into next_revision;
 end if;
 if next_revision is null then raise exception 'TM_CONFLICT'; end if;
 return next_revision;
end; $$;

create or replace function public.tm_require_gm() returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 perform public.tm_require_online_account(actor);
 if not exists(select 1 from public.tm_staff_roles where user_id=actor and role in ('gm','admin')) then
  raise exception 'TM_GM_REQUIRED';
 end if;
 return actor;
end; $$;

create or replace function public.tm_character_access(p_character_id text)
returns boolean language sql stable security definer set search_path='' as $$
 select public.tm_trade_account_allowed(auth.uid()) and exists(select 1 from public.tm_player_rosters r where r.user_id=auth.uid()
  and exists(select 1 from jsonb_array_elements(r.characters) c where c->>'id'=p_character_id))
  and not exists(select 1 from public.tm_character_safety s where s.user_id=auth.uid()
   and s.character_id=p_character_id and s.disabled);
$$;

create or replace function public.tm_gm_account_trade_restriction(
 p_user uuid,p_character text,p_reason text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare gm uuid:=public.tm_require_gm();
begin
 if p_reason is not null then raise exception 'TM_SYSTEM_ONLY'; end if;
 return coalesce((select jsonb_build_object(
   'restricted',true,'reason',reason,'characterId',character_id,'operatorId',operator_id,'at',created_at)
  from public.tm_account_trade_restrictions where user_id=p_user),jsonb_build_object('restricted',false));
end; $$;

create or replace function public.tm_sync_experience(
 p_character_id text,p_experience bigint,p_revision bigint
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 progress public.tm_character_progress%rowtype;
 next_experience bigint;
 stale boolean;
begin
 perform public.tm_require_online_account(actor);
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 perform 1 from public.tm_player_rosters r
 where r.user_id=actor and exists(
  select 1 from jsonb_array_elements(r.characters) slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 if p_experience>49136130653 then
  return public.tm_lock_online_account(actor,p_character_id,'提交的角色經驗超過遊戲上限');
 end if;
 if p_experience is null or p_experience<0 or p_revision<0 then raise exception 'TM_FORMAT'; end if;

 insert into public.tm_character_progress(user_id,character_id) values(actor,p_character_id) on conflict do nothing;
 select * into progress from public.tm_character_progress where user_id=actor and character_id=p_character_id for update;
 stale:=p_revision is not null and p_revision<>progress.revision and p_experience<>progress.experience;
 if not stale then
  -- 首次匯入取較高經驗；版本一致時也保存遊戲本身的死亡扣經驗。
  next_experience:=case when p_revision is null then greatest(p_experience,progress.experience) else p_experience end;
  if next_experience<>progress.experience then
   update public.tm_character_progress set experience=next_experience,revision=revision+1,updated_at=now()
   where user_id=actor and character_id=p_character_id returning * into progress;
  end if;
 end if;
 return jsonb_build_object('experience',progress.experience,'revision',progress.revision,'conflict',stale);
end; $$;

create or replace function public.tm_sync_character_checkpoint(
 p_character_id text,p_experience bigint,p_revision bigint,p_checkpoint jsonb
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 progress public.tm_character_progress%rowtype;
 next_experience bigint;
 next_checkpoint jsonb;
 stale boolean;
 character_data jsonb;
 validated jsonb;
 corrected boolean:=false;
begin
 perform public.tm_require_online_account(actor);
 if actor is null or not exists(
  select 1 from auth.users where id=actor and email_confirmed_at is not null
 ) then raise exception 'TM_AUTH'; end if;
 select slot into character_data from public.tm_player_rosters r
 cross join lateral jsonb_array_elements(r.characters) slot
 where r.user_id=actor and slot->>'id'=p_character_id for share of r;
 if not found then raise exception 'TM_CHARACTER'; end if;

 if not public.tm_character_access(p_character_id) then return jsonb_build_object('error','TM_CHARACTER_DISABLED'); end if;
 if p_experience>49136130653 then
  return public.tm_lock_online_account(actor,p_character_id,'提交的角色經驗超過遊戲上限');
 end if;
 if p_experience is null or p_experience not between 0 and 49136130653 or p_revision<0
  then perform public.tm_log_character_anomaly(actor,p_character_id,'rejected','經驗或存檔版本不合法'); return jsonb_build_object('error','TM_FORMAT'); end if;
 -- Earlier deployments do not use the optional proof. Never persist it as player state.
 if jsonb_typeof(p_checkpoint)='object' then p_checkpoint:=p_checkpoint-'vitalsAssetRevision'; end if;
 if p_checkpoint is not null then
  if jsonb_typeof(p_checkpoint) is distinct from 'object' or pg_column_size(p_checkpoint)>8192
   or not (p_checkpoint ?& array['mapId','x','y','hp','mp','maxHp','maxMp','vitalGrowth','statAllocations','elixirStats'])
   or p_checkpoint-array['mapId','x','y','hp','mp','maxHp','maxMp','vitalGrowth','statAllocations','elixirStats'] <> '{}'::jsonb
   or exists(
    select 1 from unnest(array['mapId','x','y','hp','mp','maxHp','maxMp']) as field
    where jsonb_typeof(p_checkpoint->field) is distinct from 'number'
      or (p_checkpoint->>field) !~ '^[0-9]{1,7}$'
   )
   or jsonb_typeof(p_checkpoint->'vitalGrowth') not in ('object','null')
   or jsonb_typeof(p_checkpoint->'statAllocations') is distinct from 'array'
   or jsonb_typeof(p_checkpoint->'elixirStats') is distinct from 'array'
   then perform public.tm_log_character_anomaly(actor,p_character_id,'rejected','角色狀態欄位格式錯誤'); return jsonb_build_object('error','TM_FORMAT'); end if;
  if jsonb_array_length(p_checkpoint->'statAllocations')>50 or jsonb_array_length(p_checkpoint->'elixirStats')>10 then
   return public.tm_lock_online_account(actor,p_character_id,'提交的常駐屬性配點或萬能藥數量超過遊戲上限');
  end if;
  if (p_checkpoint->>'hp')::integer>(p_checkpoint->>'maxHp')::integer
   or (p_checkpoint->>'mp')::integer>(p_checkpoint->>'maxMp')::integer
   then perform public.tm_log_character_anomaly(actor,p_character_id,'rejected','目前 HP 或 MP 超過存檔上限'); return jsonb_build_object('error','TM_FORMAT'); end if;
 end if;
 insert into public.tm_character_progress(user_id,character_id) values(actor,p_character_id) on conflict do nothing;
 select * into progress from public.tm_character_progress where user_id=actor and character_id=p_character_id for update;
 stale:=p_revision is not null and p_revision<>progress.revision and (p_experience<>progress.experience or (p_checkpoint is not null and p_checkpoint is distinct from progress.checkpoint));
 if not stale then
  -- 首次匯入取較高經驗；版本一致時也保存遊戲本身的死亡扣經驗。
  next_experience:=case when p_revision is null then greatest(p_experience,progress.experience) else p_experience end;
  next_checkpoint:=case when p_revision is null then coalesce(progress.checkpoint,p_checkpoint) else coalesce(p_checkpoint,progress.checkpoint) end;
  if p_checkpoint is not null and (p_revision is not null or progress.checkpoint is null) then
   validated:=public.tm_character_base_vitals(character_data,next_experience,
    jsonb_set(next_checkpoint,'{vitalGrowth}',coalesce(progress.checkpoint->'vitalGrowth','null'::jsonb)));
   if validated is null then perform public.tm_log_character_anomaly(actor,p_character_id,'rejected','角色基礎屬性不符合規則'); return jsonb_build_object('error','TM_FORMAT'); end if;
   next_checkpoint:=next_checkpoint||(validated-'attributes');
   corrected:=next_checkpoint is distinct from p_checkpoint;
   if corrected and (
    (p_checkpoint->'statAllocations') is distinct from (next_checkpoint->'statAllocations')
    or (p_checkpoint->'elixirStats') is distinct from (next_checkpoint->'elixirStats')
    or (p_checkpoint#>>'{vitalGrowth,level}')=(next_checkpoint#>>'{vitalGrowth,level}')
   ) then
    perform public.tm_log_character_anomaly(actor,p_character_id,'corrected','校正超出規則的配點、萬能藥屬性或基礎 HP／MP');
   end if;
  end if;
  if next_experience<>progress.experience or next_checkpoint is distinct from progress.checkpoint then
   update public.tm_character_progress set experience=next_experience,checkpoint=next_checkpoint,revision=revision+1,updated_at=now()
   where user_id=actor and character_id=p_character_id returning * into progress;
  end if;
 end if;
 return jsonb_build_object('experience',progress.experience,'revision',progress.revision,'conflict',stale or corrected,'checkpoint',progress.checkpoint);
end; $$;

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
 offender text;
begin
 perform public.tm_require_online_account(actor);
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

 -- Verify only the current revision; old devices may still have a copy of legacy gear.
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 if assets.revision is null or assets.revision=p_revision then
  select key into offender from jsonb_each(p_snapshot->'characters')
  where public.tm_gear_over_online_limit(value->'inventory') and
   (value->'inventory' is distinct from assets.snapshot#>array['characters',key,'inventory']);
  if offender is not null then
   return public.tm_lock_online_account(actor,offender,'提交的武器或防具強化值超過 +15');
  end if;
  if public.tm_gear_over_online_limit(p_snapshot->'warehouse') and
   p_snapshot->'warehouse' is distinct from assets.snapshot->'warehouse' then
   select key into offender from jsonb_each(p_snapshot->'characters') order by key limit 1;
   return public.tm_lock_online_account(actor,coalesce(offender,''),'提交的倉庫武器強化值超過 +15');
  end if;
 end if;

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
 if public.tm_gear_over_online_limit(p_snapshot->'equipment') then
  return public.tm_lock_online_account(actor,p_character_id,'傭兵登記提交的武器或防具強化值超過 +15');
 end if;
 if (case when jsonb_typeof(p_snapshot->'level')='number' then (p_snapshot->>'level')::numeric>100 else false end)
  or exists(select 1 from jsonb_each(case when jsonb_typeof(p_snapshot->'stats')='object'
   then p_snapshot->'stats' else '{}'::jsonb end) s
   where s.key in ('str','dex','con','wis','cha','int') and
    case when jsonb_typeof(s.value)='number' then s.value::text::numeric not between 7 and 45 else false end)
 then return public.tm_lock_online_account(actor,p_character_id,'傭兵登記提交的等級或六項素質超過遊戲範圍'); end if;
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

revoke all on function public.tm_lock_online_account(uuid,text,text),
 public.tm_require_online_account(uuid),public.tm_gear_over_online_limit(jsonb),
 public.tm_register_paid_merc(text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.tm_register_paid_merc(text,integer,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
