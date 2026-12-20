-- After daily registration and shared collections. Existing rewards and deadlines are retained.
begin;
set local lock_timeout='5s';
alter table public.tm_merc_missions
 add column if not exists slot smallint not null default 1 check(slot between 1 and 3),
 add column if not exists points integer not null default 0 check(points>=0);
create unique index if not exists tm_merc_mission_active_slot on public.tm_merc_missions(user_id,slot) where state='active';
drop index if exists public.tm_merc_mission_one_active;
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
 free_slot integer;
 kind integer;
 assigned_level integer;
 changed boolean := false;
 granted boolean:=false;
begin
 if p_action is null or p_action not in ('status','start','claim','abandon') then raise exception 'TM_FORMAT'; end if;
 if p_action<>'status' then
  if p_id is null then raise exception 'TM_FORMAT'; end if;
  perform pg_advisory_xact_lock(hashtextextended('tm_merc_mission:'||actor::text,0));
  select * into job from public.tm_merc_missions where id=p_id and user_id=actor;
 end if;
 today:=(clock_timestamp()+interval '3 hours') at time zone 'UTC';
 select count(*) into used from public.tm_merc_missions where user_id=actor and task_day=today and not used_token;
 if p_action='start' then
  if p_mission is null or p_mission not in ('patrol','escort','hunt') or p_use_token is null then raise exception 'TM_FORMAT'; end if;
  if job.id is not null and (job.mission<>p_mission or job.used_token<>p_use_token) then raise exception 'TM_FORMAT'; end if;
  if job.id is null then
   select n into free_slot from generate_series(1,3) n where not exists
    (select 1 from public.tm_merc_missions m where m.user_id=actor and m.state='active' and m.slot=n) order by n limit 1;
   if free_slot is null then raise exception 'TM_MISSION_ACTIVE'; end if;
   if p_use_token<>(used>=10) then raise exception 'TM_MISSION_QUOTA'; end if;
   select (snapshot->>'level')::int into assigned_level from public.tm_current_merc_listings
    where user_id<>actor and verified and public.tm_merc_listing_allowed(user_id,character_id) order by random() limit 1;
   if not found then raise exception 'TM_MERC_UNAVAILABLE'; end if;
   -- No request field chooses the payout. Store the roll once, even across retries.
   kind:=floor(random()*3)::integer;
   insert into public.tm_merc_missions(id,user_id,character_id,mission,task_day,used_token,
    experience,gold,ends_at,state,slot,points)
   values(p_id,actor,p_character_id,p_mission,today,p_use_token,
    case when kind=0 then assigned_level*assigned_level*60 else 0 end,
    case when kind=1 then assigned_level*500 else 0 end,
    clock_timestamp()+interval '1 hour','active',free_slot,case when kind=2 then 10 else 0 end)
   returning * into job;
   changed:=p_use_token;
  end if;
 elsif p_action in ('claim','abandon') then
  if job.id is null or (p_action='claim' and job.state='claimed' and job.character_id<>p_character_id) or (job.state<>'active' and job.state<>case p_action when 'claim' then 'claimed' else 'abandoned' end)
   then raise exception 'TM_MISSION_MISSING'; end if;
  if job.state='active' then
   if p_action='claim' and job.ends_at>clock_timestamp() then raise exception 'TM_MISSION_WAIT'; end if;
   update public.tm_merc_missions set state=case p_action when 'claim' then 'claimed' else 'abandoned' end,
    character_id=case when p_action='claim' then p_character_id else job.character_id end
    where id=p_id returning * into job;
   granted:=p_action='claim';
   changed:=p_action='claim' and job.gold>0;
   if p_action='claim' and job.points>0 then
    insert into public.tm_merc_points as m(user_id,character_id,points) values(actor,p_character_id,job.points)
    on conflict(user_id,character_id) do update set points=m.points+excluded.points;
   end if;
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

  end if;
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,path,bag),revision=revision+1,updated_at=now()
   where user_id=actor returning * into assets;
 end if;
 if p_action='claim' and job.experience>0 and granted then
  insert into public.tm_character_progress(user_id,character_id,experience,revision) values(actor,p_character_id,job.experience,1)
  on conflict(user_id,character_id) do update set
   experience=least(49136130653,tm_character_progress.experience+excluded.experience),
   revision=tm_character_progress.revision+1,updated_at=now();
 end if;
 return jsonb_build_object(
  'granted',granted,
  'jobs',coalesce((select jsonb_agg(to_jsonb(m)-'user_id' order by slot) from public.tm_merc_missions m
     where user_id=actor and state='active'),'[]'::jsonb),
  'freeLeft',greatest(0,10-(select count(*) from public.tm_merc_missions where user_id=actor and task_day=today and not used_token)),
  'active',(select to_jsonb(m)-'user_id' from public.tm_merc_missions m where user_id=actor and state='active' order by slot limit 1),
  'result',case when job.id is not null then to_jsonb(job)-'user_id' end,
  'inventory',bag,'assetsRevision',assets.revision);
end; $$;
revoke all on function public.tm_merc_mission(text,text,uuid,text,boolean,bigint) from public,anon,authenticated;
grant execute on function public.tm_merc_mission(text,text,uuid,text,boolean,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
