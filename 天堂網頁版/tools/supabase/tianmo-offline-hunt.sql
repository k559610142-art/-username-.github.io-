begin;
create table if not exists public.tm_offline_hunts (
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 session_id uuid not null,
 started_at timestamptz not null,
 heartbeat_at timestamptz not null,
 record jsonb not null,
 claim_id uuid,
 claim_ms bigint,
 primary key(user_id,character_id)
);
alter table public.tm_offline_hunts enable row level security;
revoke all on public.tm_offline_hunts from public,anon,authenticated;

create or replace function public.tm_offline_hunt(p_character_id text,p_action text,p_id uuid,p_record jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_economy_actor(p_character_id);
 current_hunt public.tm_offline_hunts%rowtype;
 stamp timestamptz;
 elapsed bigint;
 gap bigint;
 sample_count bigint;
 pet_gain integer:=0;
 pet_xp integer;
 shop_id integer;
 pet_wait bigint;
begin
 if p_id is null or p_action is null or p_action not in ('start','beat','stop','take','finish','release') then
  raise exception 'TM_FORMAT';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('tm_offline_hunt:'||actor::text||':'||p_character_id,0));
 stamp:=clock_timestamp();
 select * into current_hunt from public.tm_offline_hunts where user_id=actor and character_id=p_character_id;
 if p_action='start' then
  if current_hunt.session_id=p_id then return jsonb_build_object('status','ok'); end if;
  if current_hunt.claim_id is not null then return jsonb_build_object('status','pending'); end if;
  if current_hunt.session_id is not null and current_hunt.heartbeat_at>stamp-interval '2 minutes' then
   return jsonb_build_object('status','active');
  end if;
  if current_hunt.session_id is not null and current_hunt.heartbeat_at-current_hunt.started_at>=interval '5 minutes'
   and coalesce((current_hunt.record->>'kills')::integer,0)>0 then return jsonb_build_object('status','pending'); end if;
  insert into public.tm_offline_hunts values(actor,p_character_id,p_id,stamp,stamp,'{}',null,null)
   on conflict(user_id,character_id) do update set session_id=excluded.session_id,started_at=excluded.started_at,
    heartbeat_at=excluded.heartbeat_at,record=excluded.record,claim_id=null,claim_ms=null;
  return jsonb_build_object('status','ok');
 elsif p_action='beat' then
  if current_hunt.session_id is distinct from p_id or current_hunt.claim_id is not null then
   return jsonb_build_object('status','stale');
  end if;
  elapsed:=floor(extract(epoch from stamp-current_hunt.started_at)*1000);
  if jsonb_typeof(p_record) is distinct from 'object' or pg_column_size(p_record)>40000
   or jsonb_typeof(p_record->'npcs') is distinct from 'object'
   or coalesce(p_record->>'mapId','') !~ '^[0-9]{1,5}$'
   or coalesce(p_record->>'kills','') !~ '^[0-9]{1,7}$' then raise exception 'TM_FORMAT'; end if;
  if exists(select 1 from jsonb_each(p_record->'npcs') n where n.key !~ '^[1-9][0-9]{0,8}$'
   or coalesce(n.value->>'exp','') !~ '^[0-9]{1,9}$'
   or coalesce(n.value->>'count','') !~ '^[1-9][0-9]{0,6}$') then raise exception 'TM_FORMAT'; end if;
  select coalesce(sum((value->>'count')::bigint),0) into sample_count from jsonb_each(p_record->'npcs');
  if sample_count<>(p_record->>'kills')::bigint or sample_count>greatest(20,elapsed/200) then raise exception 'TM_FORMAT'; end if;
  -- An auto-summon can become ready during the offline session.
  if coalesce(p_record->>'petId','') ~ '^98080[1-8]$' then
   select greatest(0,ceil(extract(epoch from cooldown_until-stamp)*1000)::bigint)
    into pet_wait from public.tm_shop_pets where user_id=actor
    and (character_id=p_character_id or character_id is null)
    and pet_id=(p_record->>'petId')::integer;
   if not found then
    p_record:=p_record-'petId';
   else
    p_record:=p_record||jsonb_build_object('petDelay',greatest(pet_wait,
     case when p_record->>'petDelay' ~ '^[0-9]{1,10}$' then (p_record->>'petDelay')::bigint else 0 end));
   end if;
  end if;
  update public.tm_offline_hunts set heartbeat_at=stamp,record=p_record||jsonb_build_object('ms',elapsed)
   where user_id=actor and character_id=p_character_id;
  return jsonb_build_object('status','ok');
 elsif p_action='stop' then
  delete from public.tm_offline_hunts where user_id=actor and character_id=p_character_id and session_id=p_id and claim_id is null;
 elsif p_action='take' then
  if current_hunt.session_id is null then return jsonb_build_object('status','empty'); end if;
  if current_hunt.claim_id is not null and current_hunt.claim_id<>p_id then return jsonb_build_object('status','pending'); end if;
  if current_hunt.claim_id is null then
   gap:=floor(extract(epoch from stamp-current_hunt.heartbeat_at)*1000);
   if gap<60000 then return jsonb_build_object('status','active'); end if;
   if current_hunt.heartbeat_at-current_hunt.started_at<interval '5 minutes'
    or coalesce((current_hunt.record->>'kills')::integer,0)=0 then return jsonb_build_object('status','empty'); end if;
   current_hunt.claim_ms:=least(gap,43200000);
   update public.tm_offline_hunts set claim_id=p_id,claim_ms=current_hunt.claim_ms
    where user_id=actor and character_id=p_character_id;
  end if;
  return jsonb_build_object('status','ready','record',current_hunt.record,'ms',current_hunt.claim_ms);
 elsif p_action='release' then
  update public.tm_offline_hunts set claim_id=null,claim_ms=null
   where user_id=actor and character_id=p_character_id and claim_id=p_id;
 else
  -- Credit once, in the same transaction that consumes the claim.
  if current_hunt.claim_id=p_id and coalesce(current_hunt.record->>'petId','') ~ '^98080[1-8]$'
   and coalesce(p_record->>'petKills','') ~ '^[0-9]{1,10}$' then
   shop_id:=(current_hunt.record->>'petId')::integer;
   select xp into pet_xp from public.tm_shop_pets where user_id=actor and pet_id=shop_id and (character_id=p_character_id or character_id is null) for update;
   if found then
    elapsed:=greatest(1,least(300000,(current_hunt.record->>'ms')::bigint));
    sample_count:=(current_hunt.record->>'kills')::bigint;
    pet_wait:=least(current_hunt.claim_ms,coalesce((current_hunt.record->>'petDelay')::bigint,0));
    pet_gain:=least(12250-pet_xp,(p_record->>'petKills')::bigint,
     sample_count*(current_hunt.claim_ms-pet_wait)/elapsed);
    update public.tm_shop_pets set xp=xp+pet_gain where user_id=actor and pet_id=shop_id;
   end if;
  end if;
  delete from public.tm_offline_hunts where user_id=actor and character_id=p_character_id and claim_id=p_id;
  return jsonb_build_object('status','ok','petGain',pet_gain);
 end if;
 return jsonb_build_object('status','ok');
end;
$$;
revoke all on function public.tm_offline_hunt(text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.tm_offline_hunt(text,text,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
