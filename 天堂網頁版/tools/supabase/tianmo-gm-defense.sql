-- Apply after tianmo-character-vitals.sql and tianmo-gm-online-players.sql.
begin;
create table if not exists public.tm_gm_defense(
 user_id uuid references auth.users(id) on delete cascade,
 character_id text, stats jsonb not null, primary key(user_id,character_id)
);
alter table public.tm_gm_defense enable row level security;
revoke all on public.tm_gm_defense from public,anon,authenticated;
-- Client-reported diagnostics only. Never use these values for combat or rewards.
create or replace function public.tm_update_player_presence(p_character text,p_session uuid,p_online boolean,p_defense jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 perform public.tm_update_player_presence(p_character,p_session,p_online);
 if p_online is not true or not exists(select 1 from public.tm_player_presence
   where user_id=actor and character_id=p_character and session_id=p_session and seen_at=statement_timestamp()) then return;end if;
 if exists(select 1 from unnest(array['ac','mr','reduction','magicReduction']) k
   where jsonb_typeof(p_defense->k) is distinct from 'number' or length(p_defense->>k)>18) then return;end if;
 insert into public.tm_gm_defense values(actor,p_character,jsonb_build_object(
  'ac',p_defense->'ac','mr',p_defense->'mr','reduction',p_defense->'reduction',
  'magicReduction',p_defense->'magicReduction','at',statement_timestamp()))
 on conflict(user_id,character_id) do update set stats=excluded.stats;
end; $$;
revoke all on function public.tm_update_player_presence(text,uuid,boolean,jsonb) from public,anon,authenticated;
grant execute on function public.tm_update_player_presence(text,uuid,boolean,jsonb) to authenticated;
create or replace function public.tm_gm_find_players(p_name text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 return (select coalesce(jsonb_agg(matches),'[]'::jsonb) from (
  select r.user_id as "userId",c->>'id' as "characterId",c->>'name' as name,c->>'role' as role,
   d.stats as defense, v.base->'attributes' as attributes,
   v.base#>'{vitalGrowth,maxHp}' as "baseMaxHp",v.base#>'{vitalGrowth,maxMp}' as "baseMaxMp",
   p.checkpoint->'hp' as hp,p.checkpoint->'mp' as mp,
   p.checkpoint->'maxHp' as "maxHp",p.checkpoint->'maxMp' as "maxMp",
   coalesce((select jsonb_agg(e) from jsonb_array_elements(
    coalesce(a.snapshot->'characters'->(c->>'id')->'inventory','[]'::jsonb)) e
    where coalesce(e->>'slot','')<>''),'[]'::jsonb) as equipment
  from public.tm_player_rosters r left join public.tm_beta_account_assets a on a.user_id=r.user_id
  cross join lateral jsonb_array_elements(r.characters) c
  left join public.tm_gm_defense d on d.user_id=r.user_id and d.character_id=c->>'id'
  left join public.tm_character_progress p on p.user_id=r.user_id and p.character_id=c->>'id'
  cross join lateral (select public.tm_character_base_vitals(c,coalesce(p.experience,0),p.checkpoint) as base) v
  where c->>'id' is not null and strpos(lower(c->>'name'),lower(btrim(coalesce(p_name,''))))>0
  order by c->>'name',r.user_id limit 50) matches);
end; $$;

notify pgrst, 'reload schema';
commit;
