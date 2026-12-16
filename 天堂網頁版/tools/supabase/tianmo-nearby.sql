-- Transient visuals only. No inventory, combat or checkpoint writes.
begin;
create unlogged table if not exists public.tm_nearby_players(
 owner_id uuid primary key, character_id text not null, session_id uuid not null,
 map_id integer not null,x integer not null,y integer not null,
 appearance jsonb not null, seen timestamptz not null,
 speech jsonb, spoken timestamptz
);
alter table public.tm_nearby_players enable row level security;
revoke all on public.tm_nearby_players from public,anon,authenticated;
create index if not exists tm_nearby_map on public.tm_nearby_players(map_id,x);
create or replace function public.tm_nearby(p_character text,p_session uuid,p_scene jsonb)
returns jsonb language plpgsql security definer set search_path='' as $near$
declare
 actor uuid:=auth.uid(); stamp timestamptz:=statement_timestamp();
 zone integer; px integer; py integer; hero jsonb; visual jsonb; msg jsonb;
begin
 if actor is null or p_session is null then raise exception 'TM_AUTH'; end if;
 if p_scene is null then
  delete from public.tm_nearby_players where owner_id=actor and session_id=p_session;
  return '[]'::jsonb;
 end if;
 perform public.tm_economy_actor(p_character);
 select c into hero from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) c
 where r.user_id=actor and c->>'id'=p_character;
 zone:=(p_scene->>'map')::integer; px:=(p_scene->>'x')::integer; py:=(p_scene->>'y')::integer;
 if hero is null or zone is null or zone<0 or px is null or py is null or px not between 0 and 65535 or py not between 0 and 65535
 or octet_length(p_scene::text)>4096 then raise exception 'TM_FORMAT'; end if;
 visual:=jsonb_build_object('name',hero->>'name','role',hero->>'role','gender',hero->'gender',
 'look',p_scene->'look','pets',p_scene->'pets');
 if length(trim(p_scene->>'say')) between 1 and 60 then
  msg:=jsonb_build_object('at',stamp,'id',gen_random_uuid(),'text',trim(p_scene->>'say'),'x',px,'y',py);
 end if;
 insert into public.tm_nearby_players as prev values(actor,p_character,p_session,zone,px,py,visual,stamp,case when msg is not null then jsonb_build_array(msg) end,case when msg is not null then stamp end)
 on conflict(owner_id) do update set character_id=p_character,session_id=p_session,map_id=zone,x=px,y=py,appearance=visual,seen=stamp,
 speech=(select jsonb_agg(entry) from (
   select entry from jsonb_array_elements(
    coalesce(excluded.speech,'[]'::jsonb)||coalesce(case when prev.map_id=zone and prev.session_id=p_session and prev.character_id=p_character then prev.speech end,'[]'::jsonb)
   ) entry where (entry->>'at')::timestamptz>stamp-interval '6 seconds' limit 8
  ) recent),
 spoken=case when msg is not null then stamp else prev.spoken end
 where prev.seen<stamp-interval '300 milliseconds' or prev.session_id<>p_session;
 if not found then raise exception 'TM_NEARBY_BUSY'; end if;
 if random()<0.02 then delete from public.tm_nearby_players where seen<stamp-interval '1 minute'; end if;
 return (select coalesce(jsonb_agg(q.row_data),'[]'::jsonb) from (
 select p.appearance||jsonb_build_object('id',p.session_id,'x',p.x,'y',p.y,'messages',
 (select jsonb_agg(entry order by entry->>'at') from jsonb_array_elements(p.speech) entry
 where (entry->>'at')::timestamptz>stamp-interval '6 seconds' and abs((entry->>'x')::integer-px)<=30 and abs((entry->>'y')::integer-py)<=30)) row_data
 from public.tm_nearby_players p where p.owner_id<>actor and p.map_id=zone and p.seen>stamp-interval '6 seconds'
 and p.x between px-30 and px+30 and p.y between py-30 and py+30
 order by greatest(abs(p.x-px),abs(p.y-py)) limit 50
 ) q);
end $near$;
revoke all on function public.tm_nearby(text,uuid,jsonb) from public,anon;
grant execute on function public.tm_nearby(text,uuid,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_NEARBY_V1' as feature,has_function_privilege('authenticated','public.tm_nearby(text,uuid,jsonb)','execute') signed_in,has_function_privilege('anon','public.tm_nearby(text,uuid,jsonb)','execute') anonymous;
