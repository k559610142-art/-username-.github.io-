-- 怪物卡片後台：全部卡片的唯一紀錄，以及卡片移除道具。
-- 執行後再執行 tianmo-exchange.sql，才能在鑽石交易所寄賣卡片。
-- 在 tianmo-online-vitals.sql、tianmo-account-shared-collections.sql 之後執行，可重複執行。
-- 之後若重新執行 tianmo-online-vitals.sql，必須再執行一次本檔。
begin;

do $$ begin
 if to_regprocedure('public.tm_online_vital_additions(uuid,text,bigint)') is null then
  raise exception '請先執行 tianmo-online-vitals.sql';
 end if;
end $$;

-- 每張卡一列，id 是掉落時的單號。同一單號只會入帳一次，一張卡只有一個位置。
create table if not exists public.tm_monster_cards (
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 card text not null,
 gear_uid text,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 claimed_by uuid not null, -- 最初掉落的帳號，賣出後不變，用於單號核對與每日上限
 listing_id uuid           -- 寄賣中的交易所單號
);
-- 補上早期版本缺少的欄位，已有卡片保留。
alter table public.tm_monster_cards add column if not exists claimed_by uuid;
alter table public.tm_monster_cards add column if not exists listing_id uuid;
alter table public.tm_monster_cards add column if not exists source text not null default 'drop';
update public.tm_monster_cards set claimed_by=user_id where claimed_by is null;
alter table public.tm_monster_cards alter column claimed_by set not null;
drop index if exists public.tm_monster_cards_user;
create index if not exists tm_monster_cards_user on public.tm_monster_cards(user_id);
create index if not exists tm_monster_cards_claimed on public.tm_monster_cards(claimed_by,created_at);
create unique index if not exists tm_monster_cards_listing on public.tm_monster_cards(listing_id) where listing_id is not null;
create table if not exists public.tm_card_removers (
 user_id uuid primary key references auth.users(id) on delete cascade,
 amount integer not null default 0 check (amount>=0)
);
create table if not exists public.tm_card_remover_log (
 request_id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 character_id text not null,
 kind text not null check (kind in ('buy','remove')),
 card text,
 gear_uid text,
 created_at timestamptz not null default clock_timestamp()
);
alter table public.tm_monster_cards enable row level security;
alter table public.tm_card_removers enable row level security;
alter table public.tm_card_remover_log enable row level security;
revoke all on public.tm_monster_cards,public.tm_card_removers,public.tm_card_remover_log from public,anon,authenticated;

-- 卡片種類：F 閃光、D 鑽石、B BOSS、N 其他一般卡。不存在的代號回傳 null。
create or replace function public.tm_monster_card_kind(p_card text)
returns text language sql immutable set search_path='' as $$
 select case
  when p_card !~ '^[1-9][0-9]{0,2}[FD]?$' then null
  when p_card like '%F' then case when rtrim(p_card,'F')::int = any(array[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,44,47,50,53,56,59,62,65,68,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,144,147,150,153,156,159,162,165,168]) then 'F' end
  when p_card like '%D' then case when rtrim(p_card,'D')::int = any(array[42,43,45,46,48,49,51,52,54,55,57,58,60,61,63,64,66,67,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,142,143,145,146,148,149,151,152,154,155,157,158,160,161,163,164,166,167,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200]) then 'D' end
  when p_card::int = any(array[89,90,91,92,93,94,95,96,97,98,99,100,189,190,191,192,193,194,195,196,197,198,199,200]) then 'B'
  when p_card::int<=200 then 'N' end;
$$;

-- 卡片可提供的 HP／MP 上限（實際最高約 2280／890），加進登入存檔的合法範圍，避免誤判停用帳號。
create or replace function public.tm_card_vital_allowance()
returns numeric[] language sql immutable set search_path='' as $$ select array[2400,1000]::numeric[]; $$;
do $$ begin
 if (select prosrc from pg_proc where oid=to_regprocedure('public.tm_online_vital_additions(uuid,text,bigint)')) not like '%tm_card_vital_allowance%' then
  drop function if exists public.tm_online_vital_additions_core(uuid,text,bigint);
  alter function public.tm_online_vital_additions(uuid,text,bigint) rename to tm_online_vital_additions_core;
 end if;
end $$;
create or replace function public.tm_online_vital_additions(p_user uuid,p_character text,p_asset_revision bigint)
returns numeric[] language sql stable security definer set search_path='' as $$
 select array[core[1]+card[1],core[2]+card[2]]
 from (select public.tm_online_vital_additions_core(p_user,p_character,p_asset_revision) core,public.tm_card_vital_allowance() card) v;
$$;

create or replace function public.tm_monster_cards(p_character_id text,p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=auth.uid();
 entry public.tm_monster_cards%rowtype;
 receipt public.tm_card_remover_log%rowtype;
 snapshot jsonb;
 gear jsonb;
 kind text;
 request uuid;
 used integer;
 balance bigint;
 remaining bigint;
 debit bigint;
 point_row record;
 limited boolean:=false;
begin
 perform public.tm_require_online_account(actor);
 if actor is null or not exists(select 1 from auth.users where id=actor and email_confirmed_at is not null) then raise exception 'TM_AUTH'; end if;
 if not public.tm_character_access(p_character_id) then raise exception 'TM_CHARACTER'; end if;
 if p_data is null or jsonb_typeof(p_data)<>'object' or pg_column_size(p_data)>2048 then raise exception 'TM_FORMAT'; end if;
 -- 同一帳號的卡片操作依序執行。
 perform pg_advisory_xact_lock(hashtextextended('tm_monster_cards:'||actor::text,0));

 if p_action='claim' then
  request:=(p_data->>'id')::uuid;
  kind:=public.tm_monster_card_kind(coalesce(p_data->>'card',''));
  if request is null or kind is null then raise exception 'TM_FORMAT'; end if;
  select * into entry from public.tm_monster_cards where id=request;
  if found then
   if entry.claimed_by<>actor or entry.card<>p_data->>'card' then raise exception 'TM_REQUEST_MISMATCH'; end if;
  else
   -- 戰鬥在玩家端計算，以 24 小時入帳數量限制假造掉落。
   select count(*) into used from public.tm_monster_cards c where c.claimed_by=actor
    and c.source='drop' and c.created_at>clock_timestamp()-interval '24 hours' and public.tm_monster_card_kind(c.card)=kind;
   if used >= (case kind when 'F' then 10 when 'D' then 5 when 'B' then 10 else 50 end) then limited:=true;
   else insert into public.tm_monster_cards(id,user_id,claimed_by,character_id,card) values(request,actor,actor,p_character_id,p_data->>'card');
   end if;
  end if;

 elsif p_action in ('insert','remove') then
  -- 與交易所相同，先鎖帳號資產再鎖卡片。
  select a.snapshot into snapshot from public.tm_beta_account_assets a where a.user_id=actor for share;
  select * into entry from public.tm_monster_cards where id=(p_data->>'id')::uuid and user_id=actor and listing_id is null for update;
  if not found then raise exception 'TM_CARD_GONE'; end if;
  if p_action='insert' then
   select e into gear from (
    select jsonb_array_elements(snapshot->'warehouse') e
    union all
    select jsonb_array_elements(c.value->'inventory') from jsonb_each(snapshot->'characters') c
   ) items where e->>'uid'=p_data->>'gear';
   if gear is null or gear->>'key' !~ '^(weapon|armor):' then raise exception 'TM_CARD_GEAR'; end if;
   if entry.gear_uid is distinct from p_data->>'gear' then
    if entry.gear_uid is not null and exists(
     select 1 from (
      select jsonb_array_elements(snapshot->'warehouse') e
      union all
      select jsonb_array_elements(c.value->'inventory') from jsonb_each(snapshot->'characters') c
     ) items where e->>'uid'=entry.gear_uid) then raise exception 'TM_CARD_PLACED'; end if;
    if exists(select 1 from public.tm_monster_cards c where c.user_id=actor and c.gear_uid=p_data->>'gear'
      and rtrim(c.card,'FD')=rtrim(entry.card,'FD')) then raise exception 'TM_CARD_DUPLICATE'; end if;
    select count(*) into used from public.tm_monster_cards c where c.user_id=actor and c.gear_uid=p_data->>'gear';
    if used>=least(3,coalesce((gear->>'socketCount')::int,0)) then raise exception 'TM_CARD_SOCKET'; end if;
    update public.tm_monster_cards set gear_uid=p_data->>'gear',updated_at=clock_timestamp() where id=entry.id;
   end if;
  else
   request:=(p_data->>'request')::uuid;
   if request is null or coalesce(p_data->>'card','')='' or coalesce(p_data->>'gear','')='' then raise exception 'TM_FORMAT'; end if;
   select * into receipt from public.tm_card_remover_log where request_id=request;
   if found then
    if (receipt.user_id,receipt.kind,receipt.card,receipt.gear_uid) is distinct from (actor,'remove'::text,p_data->>'card',p_data->>'gear')
     then raise exception 'TM_REQUEST_MISMATCH'; end if;
   else
    if entry.gear_uid is distinct from p_data->>'gear' or entry.card<>p_data->>'card' then raise exception 'TM_CARD_GONE'; end if;
    update public.tm_card_removers set amount=amount-1 where user_id=actor and amount>0;
    if not found then raise exception 'TM_CARD_REMOVER'; end if;
    insert into public.tm_card_remover_log values(request,actor,p_character_id,'remove',p_data->>'card',p_data->>'gear');
    update public.tm_monster_cards set gear_uid=null,updated_at=clock_timestamp() where id=entry.id;
   end if;
  end if;

 elsif p_action='buy' then
  perform public.tm_merc_actor(p_character_id);
  request:=(p_data->>'request')::uuid;
  if request is null then raise exception 'TM_FORMAT'; end if;
  perform 1 from public.tm_merc_points where user_id=actor order by character_id for update;
  select coalesce(sum(points),0) into balance from public.tm_merc_points where user_id=actor;
  select * into receipt from public.tm_card_remover_log where request_id=request;
  if found then
   if (receipt.user_id,receipt.kind) is distinct from (actor,'buy'::text) then raise exception 'TM_REQUEST_MISMATCH'; end if;
  else
   if balance<50 then raise exception 'TM_NO_MERC_POINTS'; end if;
   remaining:=50;
   for point_row in select character_id,points from public.tm_merc_points where user_id=actor and points>0 order by character_id loop
    debit:=least(point_row.points,remaining);
    update public.tm_merc_points set points=points-debit where user_id=actor and character_id=point_row.character_id;
    remaining:=remaining-debit;
    exit when remaining=0;
   end loop;
   balance:=balance-50;
   insert into public.tm_card_remover_log(request_id,user_id,character_id,kind) values(request,actor,p_character_id,'buy');
   insert into public.tm_card_removers as r(user_id,amount) values(actor,1) on conflict(user_id) do update set amount=r.amount+1;
  end if;

 elsif p_action is distinct from 'list' then raise exception 'TM_FORMAT';
 end if;

 return jsonb_build_object(
  'cards',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'card',c.card,'gear',c.gear_uid,'count',c.amount) order by c.card,c.gear_uid)
   from (select min(id::text) id,card,gear_uid,count(*) amount from public.tm_monster_cards
    where user_id=actor and listing_id is null group by card,gear_uid) c),'[]'::jsonb),
  'removers',coalesce((select amount from public.tm_card_removers where user_id=actor),0),
  'points',balance,'limited',limited,
  -- 重新執行舊版 HP 檢查後會變回 false，前端隨即停用卡片的 HP／MP，避免誤判。
  'ready',(select prosrc like '%tm_card_vital_allowance%' from pg_catalog.pg_proc where oid=to_regprocedure('public.tm_online_vital_additions(uuid,text,bigint)')));
end $$;
revoke all on function public.tm_monster_card_kind(text),public.tm_card_vital_allowance(),
 public.tm_online_vital_additions(uuid,text,bigint),public.tm_online_vital_additions_core(uuid,text,bigint),
 public.tm_monster_cards(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.tm_monster_cards(text,text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
