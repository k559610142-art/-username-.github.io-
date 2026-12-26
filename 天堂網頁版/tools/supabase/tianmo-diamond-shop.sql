-- Cloud shop ledger. Apply after tianmo-phase2.sql and tianmo-beta-assets.sql.
begin;

-- Server-owned sale switch for the card pack. Keep the requested price fixed
-- at 10 diamonds; disabling sales must not invalidate existing purchases.
create table if not exists public.tm_card_pack_sale (
 item_id integer primary key check(item_id=990204),
 enabled boolean not null default true,
 price integer not null default 10 check(price=10),
 revision bigint not null default 0,
 updated_at timestamptz not null default now(),
 updated_by uuid
);
insert into public.tm_card_pack_sale(item_id) values(990204) on conflict do nothing;
alter table public.tm_card_pack_sale enable row level security;
revoke all on public.tm_card_pack_sale from public,anon,authenticated;

create or replace function public.tm_require_card_pack_sale() returns integer
language plpgsql security definer set search_path='' as $$
declare cfg public.tm_card_pack_sale%rowtype;
begin
 select * into cfg from public.tm_card_pack_sale where item_id=990204 for share;
 if cfg.enabled is distinct from true then raise exception 'TM_PACK_NOT_FOR_SALE'; end if;
 return cfg.price;
end $$;

create or replace function public.tm_gm_card_pack_sale(p_enabled boolean default null,p_revision bigint default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=public.tm_require_gm(); cfg public.tm_card_pack_sale%rowtype;
begin
 select * into strict cfg from public.tm_card_pack_sale where item_id=990204 for update;
 if p_enabled is not null then
  if p_revision is distinct from cfg.revision then raise exception 'TM_PACK_SALE_CONFLICT'; end if;
  update public.tm_card_pack_sale set enabled=p_enabled,revision=revision+1,updated_at=now(),updated_by=actor
  where item_id=990204 returning * into cfg;
 end if;
 return jsonb_build_object('itemId',cfg.item_id,'enabled',cfg.enabled,'price',cfg.price,'revision',cfg.revision,'updatedAt',cfg.updated_at);
end $$;
revoke all on function public.tm_require_card_pack_sale(),public.tm_gm_card_pack_sale(boolean,bigint) from public,anon,authenticated;
grant execute on function public.tm_gm_card_pack_sale(boolean,bigint) to authenticated;

create table if not exists public.tm_diamond_shop_receipts (
 user_id uuid not null,
 character_id text not null,
 request_id uuid not null,
 item_id integer not null,
 quantity integer not null check (quantity>0),
 cost integer not null check (cost>0),
 diamonds_after integer not null check (diamonds_after>=0),
 created_at timestamptz not null default now(),
 primary key(user_id,character_id,request_id),
 foreign key(user_id,character_id) references public.tm_wallets(user_id,character_id) on delete cascade
);

alter table public.tm_diamond_shop_receipts enable row level security;
revoke all on public.tm_diamond_shop_receipts from public,anon,authenticated;

create or replace function public.tm_buy_diamond_shop_item(
 p_character_id text,p_item_id integer,p_request_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := public.tm_economy_actor(p_character_id);
 receipt public.tm_diamond_shop_receipts%rowtype;
 price integer := case p_item_id when 990202 then 300 when 990204 then 10 end;
 remaining integer;
 replayed boolean;
 assets public.tm_beta_account_assets%rowtype;
 inventory jsonb;
begin
 if price is null or p_request_id is null then raise exception 'TM_FORMAT'; end if;
 perform 1 from public.tm_wallets where user_id=actor and character_id=p_character_id for update;
 if not found then raise exception 'TM_NO_DIAMONDS'; end if;
 select * into receipt from public.tm_diamond_shop_receipts where user_id=actor
  and character_id=p_character_id and request_id=p_request_id;
 replayed:=found;
 if replayed then
  if receipt.item_id<>p_item_id then raise exception 'TM_REQUEST_MISMATCH'; end if;
 else
  if p_item_id=990204 then price:=public.tm_require_card_pack_sale(); end if;
  select * into assets from public.tm_beta_account_assets where user_id=actor for update;
  inventory:=assets.snapshot #> array['characters',p_character_id,'inventory'];
  if jsonb_typeof(inventory) is distinct from 'array' then raise exception 'TM_SHOP_SYNC'; end if;
  if jsonb_array_length(inventory)>=200 then raise exception 'TM_SHOP_BAG_FULL'; end if;
  update public.tm_wallets set diamonds=diamonds-price
   where user_id=actor and character_id=p_character_id and diamonds>=price
   returning diamonds into remaining;
  if not found then raise exception 'TM_NO_DIAMONDS'; end if;
  inventory:=inventory||jsonb_build_array(jsonb_build_object(
   'uid',gen_random_uuid(),'key','etcitem:'||p_item_id,'count',1,'slot',null));
  update public.tm_beta_account_assets set snapshot=jsonb_set(snapshot,array['characters',p_character_id,'inventory'],inventory),
   revision=revision+1,updated_at=now() where user_id=actor;
  insert into public.tm_diamond_shop_receipts(user_id,character_id,request_id,item_id,quantity,cost,diamonds_after)
   values(actor,p_character_id,p_request_id,p_item_id,1,price,remaining) returning * into receipt;
 end if;
 return jsonb_build_object('itemId',receipt.item_id,'quantity',receipt.quantity,'cost',receipt.cost,
  'diamondsAfter',receipt.diamonds_after,'replayed',replayed);
end; $$;

revoke all on function public.tm_buy_diamond_shop_item(text,integer,uuid) from public,anon,authenticated;
grant execute on function public.tm_buy_diamond_shop_item(text,integer,uuid) to authenticated;
notify pgrst, 'reload schema';

commit;
