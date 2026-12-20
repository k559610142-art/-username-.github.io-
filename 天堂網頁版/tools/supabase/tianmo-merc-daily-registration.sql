-- Apply after the account safety, shared collections and registration card migrations.
begin;
-- Existing eligible snapshots get the remainder of this mission day only.
alter table public.tm_merc_listings add column if not exists registered_day date
 default (((now() at time zone 'Asia/Taipei') - interval '5 hours')::date);

create or replace function public.tm_merc_has_weapon(s jsonb)
returns boolean language sql immutable set search_path='' as $$
 select exists(select 1 from jsonb_array_elements(case when jsonb_typeof(s->'equipment')='array'
  then s->'equipment' else '[]'::jsonb end) e
  where e->>'slot'='weapon' and e->>'key' ~ '^weapon:[0-9]+$'
   and e->>'weaponBlessing' is distinct from 'damaged')
$$;
create or replace function public.tm_merc_registration_guard() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 -- The registration RPC has already verified this snapshot against cloud progress and inventory.
 if coalesce((new.snapshot->>'level')::integer,0)<40 then raise exception 'TM_MERC_LEVEL'; end if;
 if not public.tm_merc_has_weapon(new.snapshot) then raise exception 'TM_MERC_WEAPON'; end if;
 new.registered_day:=((statement_timestamp() at time zone 'Asia/Taipei')-interval '5 hours')::date;
 return new;
end $$;
create or replace trigger tm_merc_registration_guard before insert or update of snapshot on public.tm_merc_listings
 for each row execute function public.tm_merc_registration_guard();
revoke all on function public.tm_merc_has_weapon(jsonb),public.tm_merc_registration_guard() from public,anon,authenticated;

create or replace view public.tm_current_merc_listings with (security_invoker=true) as
 select * from public.tm_merc_listings l where verified
 and registered_day=((statement_timestamp() at time zone 'Asia/Taipei')-interval '5 hours')::date
 and l.snapshot->'level'>='40'::jsonb and jsonb_typeof(l.snapshot->'level')='number'
 and public.tm_merc_has_weapon(l.snapshot);
revoke all on public.tm_current_merc_listings from public,anon,authenticated;

-- Keep existing safety checks, locks, payment and contract replay logic. Only filter
-- listing reads. Contract snapshots and the account eligibility predicate stay unchanged.
do $$
declare fn record; body text; applied integer:=0;
begin
 for fn in select p.oid,p.proname from pg_proc p where p.pronamespace='public'::regnamespace
  and p.proname in ('tm_get_random_merc_board','tm_hire_random_merc','tm_merc_mission','tm_get_my_merc_registration')
 loop
  body:=pg_get_functiondef(fn.oid);
  if position('from public.tm_merc_listings' in body)>0 then
   execute replace(body,'from public.tm_merc_listings','from public.tm_current_merc_listings');
  elsif position('from public.tm_current_merc_listings' in body)=0 then
   raise exception 'Unexpected mercenary function: %',fn.proname;
  end if;
  applied:=applied+1;
 end loop;
 if applied<>4 then raise exception 'Expected 4 mercenary functions, found %',applied;end if;
end $$;
notify pgrst,'reload schema';
commit;
