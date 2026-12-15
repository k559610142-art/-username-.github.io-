-- Requires the existing cloud roster and beta account assets migrations.
begin;

create or replace function public.tm_shop_pet_actor(p_character_id text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
 if actor is null or not exists(select from auth.users where id=actor and email_confirmed_at is not null)
  then raise exception 'TM_AUTH'; end if;
 perform 1 from public.tm_player_rosters r where r.user_id=actor and exists(
  select from jsonb_array_elements(r.characters) slot where slot->>'id'=p_character_id
 ) for share;
 if not found then raise exception 'TM_CHARACTER'; end if;
 return actor;
end; $$;

create or replace function public.tm_shop_pet_random() returns double precision
language sql volatile set search_path='' as $$
 select (('x'||substr(gen_random_uuid()::text,1,7))::bit(28)::integer)::double precision / 268435456;
$$;

revoke all on function public.tm_shop_pet_actor(text),public.tm_shop_pet_random() from public,anon,authenticated;

create table if not exists public.tm_shop_pets (
 user_id uuid not null references auth.users(id) on delete cascade,
 pet_id integer not null check (pet_id between 980801 and 980808),
 aptitude integer not null check (aptitude between 50 and 100),
 xp integer not null default 0 check (xp between 0 and 12250),
 cooldown_until timestamptz,
 character_id text,
 lease uuid,
 primary key (user_id,pet_id)
);
-- Existing IDs remain valid. New IDs keep the species in the last digit.
alter table public.tm_shop_pets drop constraint if exists tm_shop_pets_pet_id_check;
alter table public.tm_shop_pets add constraint tm_shop_pets_pet_id_check
 check (pet_id between 980801 and 980808 or (pet_id>=1000000 and pet_id%10 between 1 and 8));
create sequence if not exists public.tm_shop_pet_instances start 100000;
revoke all on sequence public.tm_shop_pet_instances from public,anon,authenticated;
drop index if exists public.tm_shop_pets_character;
create index if not exists tm_shop_pets_owner_character on public.tm_shop_pets(user_id,character_id);
create table if not exists public.tm_shop_pet_draws (
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 character_id text not null,
 result jsonb not null,
 primary key (user_id,request_id)
);
alter table public.tm_shop_pets enable row level security;
alter table public.tm_shop_pet_draws enable row level security;
revoke all on public.tm_shop_pets,public.tm_shop_pet_draws from public,anon,authenticated;

create or replace function public.tm_shop_pet_state(
 p_character_id text,p_action text default 'list',p_pet_id integer default null,
 p_lease uuid default null,p_xp integer default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_shop_pet_actor(p_character_id);
 pet public.tm_shop_pets%rowtype;
begin
 if p_action is null or p_action not in ('list','summon','recall','death','gain','release') then raise exception 'TM_FORMAT'; end if;
 if p_action <> 'list' then
  perform pg_advisory_xact_lock(hashtextextended('shop-pets:'||actor::text,0));
  select * into pet from public.tm_shop_pets where user_id=actor and pet_id=p_pet_id;
  if not found then raise exception 'TM_PET_NOT_OWNED'; end if;
  if p_action='release' then
   if pet.character_id is not null and exists(
    select from public.tm_player_rosters r,jsonb_array_elements(r.characters) slot
    where r.user_id=actor and slot->>'id'=pet.character_id
   ) then raise exception 'TM_PET_BUSY'; end if;
   delete from public.tm_shop_pets where user_id=actor and pet_id=p_pet_id;
  elsif p_action='summon' then
   if p_lease is null then raise exception 'TM_FORMAT'; end if;
   if pet.cooldown_until>clock_timestamp() then raise exception 'TM_PET_COOLDOWN'; end if;
   if pet.character_id is not null and pet.character_id<>p_character_id and exists(
    select from public.tm_player_rosters r,jsonb_array_elements(r.characters) slot
    where r.user_id=actor and slot->>'id'=pet.character_id
   ) then raise exception 'TM_PET_BUSY'; end if;
   if pet.character_id is distinct from p_character_id or pet.lease is distinct from p_lease then
    if (select count(*) from public.tm_shop_pets where user_id=actor and character_id=p_character_id and pet_id<>p_pet_id)>=3
     then raise exception 'TM_PET_LIMIT'; end if;
    update public.tm_shop_pets set character_id=p_character_id,lease=p_lease
     where user_id=actor and pet_id=p_pet_id;
   end if;
  elsif pet.character_id=p_character_id and pet.lease=p_lease then
   if p_action='gain' then
    update public.tm_shop_pets set xp=xp+1
     where user_id=actor and pet_id=p_pet_id and xp= p_xp and xp<12250;
   else
    update public.tm_shop_pets set character_id=null,lease=null,
     cooldown_until=case when p_action='death' then clock_timestamp()+interval '10 minutes' else cooldown_until end
     where user_id=actor and pet_id=p_pet_id;
   end if;
  end if;
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
  'id',pets.pet_id,'aptitude',pets.aptitude,'xp',pets.xp,
  'cooldownUntil',coalesce(floor(extract(epoch from pets.cooldown_until)*1000)::bigint,0),
  'characterId',case when exists(select from public.tm_player_rosters r,jsonb_array_elements(r.characters) slot
    where r.user_id=actor and slot->>'id'=pets.character_id) then pets.character_id end,
  'lease',case when pets.character_id=p_character_id then pets.lease end
 ) order by pets.pet_id) from public.tm_shop_pets pets where pets.user_id=actor),'[]'::jsonb);
end; $$;

create or replace function public.tm_absorb_shop_pet(p_character_id text,p_target integer,p_source integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_shop_pet_actor(p_character_id);
 main public.tm_shop_pets%rowtype;
 donor public.tm_shop_pets%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('shop-pets:'||actor::text,0));
 select * into main from public.tm_shop_pets where user_id=actor and pet_id=p_target for update;
 select * into donor from public.tm_shop_pets where user_id=actor and pet_id=p_source for update;
 if main.pet_id is null or donor.pet_id is null or p_source%10<>p_target%10
  or donor.aptitude<=main.aptitude or donor.character_id is not null
  or main.character_id<>p_character_id then raise exception 'TM_PET_INVALID'; end if;
 update public.tm_shop_pets set aptitude=donor.aptitude where user_id=actor and pet_id=p_target;
 delete from public.tm_shop_pets where user_id=actor and pet_id=p_source;
 return public.tm_shop_pet_state(p_character_id);
end; $$;
revoke all on function public.tm_absorb_shop_pet(text,integer,integer) from public,anon,authenticated;
grant execute on function public.tm_absorb_shop_pet(text,integer,integer) to authenticated;

create or replace function public.tm_draw_shop_pet(
 p_character_id text,p_request_id uuid,p_assets_revision bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_shop_pet_actor(p_character_id);
 assets public.tm_beta_account_assets%rowtype;
 pet_id integer;
 instance_id integer;
 aptitude integer;
 balance bigint;
 award jsonb;
begin
 if p_request_id is null then raise exception 'TM_FORMAT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('shop-pets:'||actor::text,0));
 select result into award from public.tm_shop_pet_draws where user_id=actor and request_id=p_request_id;
 if found then
  if award->>'characterId'<>p_character_id then raise exception 'TM_REQUEST_MISMATCH'; end if;
  return award;
 end if;
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 if not found or assets.revision is distinct from p_assets_revision or not (assets.snapshot->'characters' ? p_character_id)
  then raise exception 'TM_PET_SYNC'; end if;
 balance:=(assets.snapshot#>>array['characters',p_character_id,'diamonds'])::bigint;
 if balance is null or balance<500 then raise exception 'TM_NO_DIAMONDS'; end if;
 pet_id:=980801+floor(public.tm_shop_pet_random()*8)::integer;
 aptitude:=50+floor(public.tm_shop_pet_random()*51)::integer;
 instance_id:=nextval('public.tm_shop_pet_instances')*10+pet_id%10;
 insert into public.tm_shop_pets(user_id,pet_id,aptitude) values(actor,instance_id,aptitude);
 update public.tm_beta_account_assets set revision=revision+1,updated_at=now(),
  snapshot=jsonb_set(snapshot,array['characters',p_character_id,'diamonds'],to_jsonb(balance-500))
 where user_id=actor returning * into assets;
 award:=jsonb_build_object('id',pet_id,'instanceId',instance_id,'aptitude',aptitude,'characterId',p_character_id,
  'diamonds',balance-500,'assetsRevision',assets.revision,'tier','商城');
 insert into public.tm_shop_pet_draws values(actor,p_request_id,p_character_id,award);
 return award;
end; $$;

revoke all on function public.tm_shop_pet_state(text,text,integer,uuid,integer),
 public.tm_draw_shop_pet(text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.tm_shop_pet_state(text,text,integer,uuid,integer),
 public.tm_draw_shop_pet(text,uuid,bigint) to authenticated;
-- Updated clients must never pay for the old merge-on-draw operation.
create or replace function public.tm_draw_shop_pet_instance(p_character_id text,p_request_id uuid,p_assets_revision bigint)
returns jsonb language sql security invoker set search_path='' as $$
 select public.tm_draw_shop_pet(p_character_id,p_request_id,p_assets_revision);
$$;
revoke all on function public.tm_draw_shop_pet_instance(text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.tm_draw_shop_pet_instance(text,uuid,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
