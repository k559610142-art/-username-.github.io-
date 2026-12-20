-- Exact roster lookup includes offline characters. Return two rows to detect ambiguous IDs.
create or replace function public.tm_gm_gift_recipient(p_character_id text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_gm();
 if nullif(btrim(p_character_id),'') is null then return '[]'::jsonb; end if;
 return (select coalesce(jsonb_agg(matches),'[]'::jsonb) from (
  select r.user_id as "userId", c->>'id' as "characterId", c->>'name' as name, c->>'role' as role
  from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) c
  where c->>'id'=btrim(p_character_id) limit 2
 ) matches);
end; $$;
revoke all on function public.tm_gm_gift_recipient(text) from public,anon,authenticated;
grant execute on function public.tm_gm_gift_recipient(text) to authenticated;
notify pgrst, 'reload schema';
