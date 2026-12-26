-- Apply after updated tianmo-monster-cards.sql, tianmo-diamond-shop.sql,
-- tianmo-gm-inbox.sql and tianmo-gm-items.sql.
-- Card packs use the current beta wallet when economyEnabled=false. The
-- formal wallet path uses tm_buy_diamond_shop_item and its existing receipts.
begin;

create table if not exists public.tm_card_pack_beta_purchases(
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, character_id text not null,
 created_at timestamptz not null default now(),
 primary key(user_id,request_id)
);
create table if not exists public.tm_card_pack_opens(
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, character_id text not null, item_uid text not null,
 card text not null, card_uid uuid not null unique,
 created_at timestamptz not null default now(),
 primary key(user_id,request_id)
);
alter table public.tm_card_pack_beta_purchases enable row level security;
alter table public.tm_card_pack_opens enable row level security;
revoke all on public.tm_card_pack_beta_purchases,public.tm_card_pack_opens from public,anon,authenticated;
alter table public.tm_monster_cards add column if not exists source text not null default 'drop';

-- The valid base card and each card's actual F/D variant are the complete pool.
create or replace function public.tm_card_pack_pool() returns text[]
language sql immutable set search_path='' as $$
 select array_agg(n::text||f order by case f when '' then 0 when 'F' then 1 else 2 end,n)
 from generate_series(1,200) n cross join (values(''),('F'),('D')) v(f)
 where public.tm_monster_card_kind(n::text||f) is not null;
$$;
do $$ declare pool text[]:=public.tm_card_pack_pool(); begin
 if cardinality(pool) is distinct from 400
  or (select count(*) from unnest(pool) c where c !~ '[FD]$')<>200
  or (select count(*) from unnest(pool) c where c like '%F')<>100
  or (select count(*) from unnest(pool) c where c like '%D')<>100 then raise exception 'TM_CARD_PACK_POOL'; end if;
end $$;
-- 1,000 tickets: 80 normal x7 (560), 60 rare x3 (180), 36 hero x1, 24 boss x1,
-- 100 flash x1 and 100 diamond x1. Tiers repeat every 100 card numbers.
create or replace function public.tm_card_pack_tickets() returns text[]
language sql immutable set search_path='' as $$
 select array_agg(w.card order by w.card,k)
 from (select c card,case when c ~ '[FD]$' then 1 when (c::integer-1)%100<40 then 7
   when (c::integer-1)%100<70 then 3 else 1 end weight
  from unnest(public.tm_card_pack_pool()) c) w cross join lateral generate_series(1,w.weight) k;
$$;
do $$ declare tickets text[]:=public.tm_card_pack_tickets(); begin
 if cardinality(tickets) is distinct from 1000
  or (select count(distinct t) from unnest(tickets) t)<>400
  or (select count(*) from unnest(tickets) t where t ~ '[FD]$')<>200
  or (select count(*) from unnest(tickets) t where public.tm_monster_card_kind(t)='B')<>24 then raise exception 'TM_CARD_PACK_POOL'; end if;
end $$;
create or replace function public.tm_card_pack_status(p_character_id text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_online_account(public.tm_economy_actor(p_character_id));
 return true;
end $$;

create or replace function public.tm_card_pack_sale_status(p_character_id text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform public.tm_require_online_account(public.tm_economy_actor(p_character_id));
 return coalesce((select enabled from public.tm_card_pack_sale where item_id=990204),false);
end $$;

-- The beta diamonds shown in the mall live in the synchronized account snapshot.
-- Claim/replay uses one immutable request ID and returns the latest bag.
create or replace function public.tm_buy_card_pack_beta(
 p_character_id text,p_request_id uuid,p_assets_revision bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_economy_actor(p_character_id);
 assets public.tm_beta_account_assets%rowtype;
 receipt public.tm_card_pack_beta_purchases%rowtype;
 bag_path text[]:=array['characters',p_character_id,'inventory'];
 diamond_path text[]:=array['characters',p_character_id,'diamonds'];
 bag jsonb; balance bigint; pos integer; price integer;
begin
 perform public.tm_require_online_account(actor);
 if p_request_id is null then raise exception 'TM_FORMAT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('tm_monster_cards:'||actor::text,0));
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 bag:=assets.snapshot#>bag_path;
 balance:=(assets.snapshot#>>diamond_path)::bigint;
 if jsonb_typeof(bag) is distinct from 'array' or balance is null then raise exception 'TM_PACK_SYNC'; end if;
 select * into receipt from public.tm_card_pack_beta_purchases where user_id=actor and request_id=p_request_id;
 if found then
  if receipt.character_id<>p_character_id then raise exception 'TM_REQUEST_MISMATCH'; end if;
 else
  price:=public.tm_require_card_pack_sale();
  if assets.revision is distinct from p_assets_revision then raise exception 'TM_PACK_SYNC'; end if;
  if balance<price then raise exception 'TM_NO_DIAMONDS'; end if;
  select (n-1)::integer into pos from jsonb_array_elements(bag) with ordinality s(item,n)
  where item->>'key'='etcitem:990204' and item->>'slot' is null and not (item ? 'locked')
   and (item->>'count')::bigint between 1 and 2147483646 order by n limit 1;
  if pos is not null then
   bag:=jsonb_set(bag,array[pos::text,'count'],to_jsonb((bag->pos->>'count')::bigint+1));
  else
   if jsonb_array_length(bag)>=200 then raise exception 'TM_SHOP_BAG_FULL'; end if;
   bag:=bag||jsonb_build_array(jsonb_build_object('uid',gen_random_uuid(),'key','etcitem:990204','count',1,'slot',null));
  end if;
  balance:=balance-price;
  update public.tm_beta_account_assets set snapshot=jsonb_set(jsonb_set(snapshot,bag_path,bag),diamond_path,to_jsonb(balance)),
   revision=revision+1,updated_at=now() where user_id=actor returning * into assets;
  insert into public.tm_card_pack_beta_purchases(user_id,request_id,character_id) values(actor,p_request_id,p_character_id);
 end if;
 return jsonb_build_object('inventory',bag,'diamonds',balance,'assetsRevision',assets.revision,'itemId',990204,'quantity',1,'cost',10);
end $$;

create or replace function public.tm_open_card_pack(
 p_character_id text,p_item_uid text,p_request_id uuid,p_assets_revision bigint
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=public.tm_economy_actor(p_character_id);
 assets public.tm_beta_account_assets%rowtype;
 receipt public.tm_card_pack_opens%rowtype;
 bag_path text[]:=array['characters',p_character_id,'inventory'];
 bag jsonb; pos integer; amount integer;
 entitled numeric; opened bigint; pool text[]; selected text; card_uid uuid;
 random_bits integer;
begin
 perform public.tm_require_online_account(actor);
 if p_request_id is null or p_item_uid is null or char_length(p_item_uid) not between 1 and 80 then raise exception 'TM_FORMAT'; end if;
 perform pg_advisory_xact_lock(hashtextextended('tm_monster_cards:'||actor::text,0));
 select * into assets from public.tm_beta_account_assets where user_id=actor for update;
 bag:=assets.snapshot#>bag_path;
 if jsonb_typeof(bag) is distinct from 'array' then raise exception 'TM_PACK_SYNC'; end if;
 select * into receipt from public.tm_card_pack_opens where user_id=actor and request_id=p_request_id;
 if found then
  if (receipt.character_id,receipt.item_uid) is distinct from (p_character_id,p_item_uid) then raise exception 'TM_REQUEST_MISMATCH'; end if;
  selected:=receipt.card;
 else
  if assets.revision is distinct from p_assets_revision then raise exception 'TM_PACK_SYNC'; end if;
  -- Never grant cards merely because a client supplied a forged inventory row.
  -- Legitimate packs are bought by either shop wallet or delivered by the GM.
  select (select count(*) from public.tm_card_pack_beta_purchases where user_id=actor)
   +coalesce((select sum(quantity) from public.tm_diamond_shop_receipts where user_id=actor and item_id=990204),0)
   +coalesce((select sum(case when delivered then quantity else claimed_amount end)
    from public.tm_gm_warehouse_deliveries where user_id=actor and item_key='etcitem:990204'),0)
   into entitled;
  select count(*) into opened from public.tm_card_pack_opens where user_id=actor;
  if opened>=entitled then raise exception 'TM_PACK_UNISSUED'; end if;
  select (n-1)::integer,(item->>'count')::integer into pos,amount
   from jsonb_array_elements(bag) with ordinality s(item,n)
   where item->>'uid'=p_item_uid and item->>'key'='etcitem:990204' and item->>'slot' is null
    and (item->>'count')~'^[1-9][0-9]{0,9}$' limit 1;
  if pos is null or amount<1 then raise exception 'TM_PACK_MISSING'; end if;
  pool:=public.tm_card_pack_tickets();
  if cardinality(pool) is distinct from 1000 then raise exception 'TM_CARD_PACK_POOL'; end if;
  -- 1,000 equiprobable tickets, no empty reward. Reject the incomplete UUID tail.
  loop
   random_bits:=(('x'||substr(gen_random_uuid()::text,1,7))::bit(28))::integer;
   exit when random_bits<268435000;
  end loop;
  selected:=pool[1+random_bits%1000];
  card_uid:=gen_random_uuid();
  if amount=1 then bag:=bag-pos;else bag:=jsonb_set(bag,array[pos::text,'count'],to_jsonb(amount-1));end if;
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,bag_path,bag),
   revision=revision+1,updated_at=now() where user_id=actor returning * into assets;
  insert into public.tm_monster_cards(id,user_id,claimed_by,character_id,card,source)
   values(card_uid,actor,actor,p_character_id,selected,'pack');
  insert into public.tm_card_pack_opens(user_id,request_id,character_id,item_uid,card,card_uid)
   values(actor,p_request_id,p_character_id,p_item_uid,selected,card_uid);
 end if;
 return jsonb_build_object('inventory',bag,'assetsRevision',assets.revision,'cardId',selected);
end $$;

revoke all on function public.tm_card_pack_pool(),public.tm_card_pack_tickets(),
 public.tm_card_pack_status(text),public.tm_card_pack_sale_status(text),public.tm_buy_card_pack_beta(text,uuid,bigint),public.tm_open_card_pack(text,text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.tm_card_pack_status(text),public.tm_card_pack_sale_status(text),public.tm_buy_card_pack_beta(text,uuid,bigint),public.tm_open_card_pack(text,text,uuid,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_CARD_PACK_ODDS_V2' as feature;
