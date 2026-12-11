begin;

-- Use the character's synchronized skills at registration time.
create or replace function public.tm_snapshot_merc_magic() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 learned jsonb;
 intelligence jsonb;
begin
 select a.snapshot #> array['characters',new.character_id,'skills','ids'] into learned
 from public.tm_beta_account_assets a where a.user_id=new.user_id;

 select public.tm_character_base_vitals(slot,p.experience,p.checkpoint)#>'{attributes,int}' into intelligence
 from public.tm_character_progress p
 join public.tm_player_rosters r on r.user_id=p.user_id
 cross join lateral jsonb_array_elements(r.characters) slot
 where p.user_id=new.user_id and p.character_id=new.character_id
 and slot->>'id'=new.character_id;

 new.snapshot:=new.snapshot||jsonb_build_object(
  'learnedSkills',case when jsonb_typeof(learned)='array' then learned else '[]'::jsonb end,
  'intelligence',intelligence);
 return new;
end;
$$;

revoke all on function public.tm_snapshot_merc_magic() from public,anon,authenticated;
drop trigger if exists tm_snapshot_merc_magic on public.tm_merc_listings;
create trigger tm_snapshot_merc_magic before insert or update of snapshot on public.tm_merc_listings
for each row execute function public.tm_snapshot_merc_magic();

commit;
