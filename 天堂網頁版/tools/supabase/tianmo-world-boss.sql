-- 奇岩競技場：世界 BOSS（2026-12-25）。先執行 tianmo-gm.sql、tianmo-economy-sources.sql、tianmo-arena.sql、tianmo-gm-items.sql、tianmo-gm-inbox.sql。可重複執行。
-- 玩家單人直接進場，全服扣同一條血；一個空間最多 20 人，滿了自動開新空間，血量仍然共用。由 GM 後台設定與開關。
begin;
do $$begin
 if to_regprocedure('public.tm_gm_item_stackable(text)') is null or to_regprocedure('public.tm_claim_gm_inbox_message(text,uuid,bigint)') is null then
  raise exception '寶物獎勵需要信件功能，請先執行 tianmo-gm-items.sql 與 tianmo-gm-inbox.sql';
 end if;
end$$;
create table if not exists public.tm_world_boss(
 singleton boolean primary key default true check(singleton), revision integer not null default 0, settings jsonb,
 round uuid, live jsonb, hp bigint not null default 0, max_hp bigint not null default 0,
 starts_at timestamptz, ends_at timestamptz, killed_at timestamptz, closed_at timestamptz, changed_at timestamptz, changed_by uuid
);
insert into public.tm_world_boss(singleton) values(true) on conflict do nothing;
create table if not exists public.tm_world_days(
 user_id uuid primary key references auth.users(id) on delete cascade, day date not null, used integer not null, round uuid not null, until_at timestamptz not null
);
create table if not exists public.tm_world_damage(
 round uuid not null, user_id uuid not null references auth.users(id) on delete cascade, character_id text not null, name text not null,
 damage bigint not null default 0, paid integer not null default 0, at timestamptz not null default clock_timestamp(), primary key(round,user_id)
);
-- 擊敗時的名次與寄出的道具（[[道具,數量],…]），供結算畫面顯示
alter table public.tm_world_damage add column if not exists place integer,add column if not exists gifts jsonb not null default '[]';
-- 場內暫存資料
create unlogged table if not exists public.tm_world_rooms(
 room uuid primary key, round uuid not null, rev bigint not null default 0, seen timestamptz not null default clock_timestamp(),
 hp bigint not null, pool bigint not null default 0, pool_at timestamptz not null default clock_timestamp(), next_no integer not null default 2
);
create unlogged table if not exists public.tm_world_fighters(
 user_id uuid primary key, room uuid not null references public.tm_world_rooms on delete cascade, seat integer not null check(seat between 0 and 19),
 character_id text not null, hero jsonb not null, seq bigint not null default 0, seen timestamptz not null default clock_timestamp(),
 x integer not null default 33502, y integer not null default 32740, down boolean not null default false, hid boolean not null default false,
 view jsonb not null default '{}', chat jsonb not null default '[]', damage bigint not null default 0,
 until_at timestamptz, end_at timestamptz, unique(room,seat)
);
create unlogged table if not exists public.tm_world_mobs(
 room uuid not null references public.tm_world_rooms on delete cascade, no integer not null, npc integer not null,
 hp bigint not null, max_hp bigint not null, x integer not null, y integer not null, dir integer not null default 4,
 act jsonb, fx jsonb not null default '{}', owner integer, threat bigint[] not null default '{0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0}',
 rev bigint not null default 0, died_at timestamptz, primary key(room,no)
);
alter table public.tm_world_fighters add column if not exists mail jsonb not null default '[]',add column if not exists mail_no bigint not null default 0;
-- 執行過 10 人版時升級成 20 人：座位範圍與仇恨欄位補滿 20 格
alter table public.tm_world_fighters drop constraint if exists tm_world_fighters_seat_check;
alter table public.tm_world_fighters add constraint tm_world_fighters_seat_check check(seat between 0 and 19);
alter table public.tm_world_mobs alter column threat set default '{0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0}';
update public.tm_world_mobs set threat=threat||array_fill(0::bigint,array[20-cardinality(threat)]) where cardinality(threat)<20;
do $$declare t text;begin foreach t in array array['tm_world_boss','tm_world_days','tm_world_damage','tm_world_rooms','tm_world_fighters','tm_world_mobs'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);
end loop;end$$;

create or replace function public.tm_world_state(b public.tm_world_boss) returns text language sql stable set search_path='' as $$
 select case when b.round is null then 'none' when b.killed_at is not null then 'killed' when b.closed_at is not null or b.ends_at<=clock_timestamp() then 'ended'
  when b.starts_at>clock_timestamp() then 'soon' else 'open' end
$$;
create or replace function public.tm_world_rank(p_round uuid,p_limit integer) returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('name',name,'damage',damage) order by damage desc,at,user_id),'[]'::jsonb)
 from (select name,damage,at,user_id from public.tm_world_damage where round=p_round and damage>0 order by damage desc,at,user_id limit p_limit) q
$$;

-- GM 設定。save 只存設定；open 以目前設定開新的一場；close 立即結束，不發獎品。進行中的場次不受 save 影響。
-- 獎勵設定：{all:[[道具,數量],…],tiers:[{from,to,points,items:[[道具,數量],…]},…]}。all 是參賽獎勵，tiers 是名次獎勵（另外加發）
create or replace function public.tm_world_items(p_items jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare e jsonb; k text; r jsonb:='[]'; seen text[]:='{}';
begin
 if p_items is null then return r; end if;
 if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>5 then raise exception 'TM_WORLD_PRIZE'; end if;
 for e in select v from jsonb_array_elements(p_items) v loop
  if jsonb_typeof(e) is distinct from 'array' or jsonb_array_length(e)<>2 or jsonb_typeof(e->0)<>'string' or coalesce(e->>1,'') !~ '^[1-9][0-9]{0,6}$' then raise exception 'TM_WORLD_PRIZE'; end if;
  k:=case e->>0 when 'raffle_tickets' then 'etcitem:990105' else e->>0 end;
  if k<>'diamonds' and public.tm_gm_item_stackable(k) is null or k=any(seen) then raise exception 'TM_WORLD_PRIZE'; end if;
  if (e->>1)::integer>(case when k='diamonds' or public.tm_gm_item_stackable(k) then 1000000 else 10 end) then raise exception 'TM_WORLD_PRIZE'; end if;
  seen:=seen||k;r:=r||jsonb_build_array(jsonb_build_array(k,(e->>1)::integer));
 end loop;
 return r;
end$$;
create or replace function public.tm_world_prize(p_prize jsonb) returns jsonb language plpgsql stable set search_path='' as $$
declare t jsonb; a integer; z integer; pts integer; r jsonb:='[]'; used int4multirange:='{}';
begin
 if p_prize is null or jsonb_typeof(p_prize)='null' then return '{"all":[],"tiers":[]}'; end if;
 if jsonb_typeof(p_prize) is distinct from 'object' then raise exception 'TM_WORLD_PRIZE'; end if;
 if p_prize ? 'tiers' then
  if jsonb_typeof(p_prize->'tiers') is distinct from 'array' or jsonb_array_length(p_prize->'tiers')>10 then raise exception 'TM_WORLD_PRIZE'; end if;
  for t in select v from jsonb_array_elements(p_prize->'tiers') v loop
   if jsonb_typeof(t) is distinct from 'object' or coalesce(t->>'from','') !~ '^[1-9][0-9]{0,3}$' or coalesce(t->>'to','') !~ '^[1-9][0-9]{0,3}$' or coalesce(t->>'points','') !~ '^[0-9]{1,6}$' then raise exception 'TM_WORLD_PRIZE'; end if;
   a:=(t->>'from')::integer;z:=(t->>'to')::integer;pts:=(t->>'points')::integer;
   if a>z or z>1000 or pts>100000 then raise exception 'TM_WORLD_PRIZE'; end if;
   if used && int4range(a,z,'[]') then raise exception 'TM_WORLD_PRIZE_RANK'; end if;
   used:=used+int4multirange(int4range(a,z,'[]'));
   r:=r||jsonb_build_array(jsonb_build_object('from',a,'to',z,'points',pts,'items',public.tm_world_items(t->'items')));
  end loop;
 end if;
 return jsonb_build_object('all',public.tm_world_items(p_prize->'all'),'tiers',(select coalesce(jsonb_agg(v order by (v->>'from')::integer),'[]'::jsonb) from jsonb_array_elements(r) v));
end$$;
-- 擊敗當下發獎，只由結算那一次呼叫：傭兵點數直接入帳，道具各寄一封信件（tm_get_gm_inbox），編號固定所以不會重寄
create or replace function public.tm_world_award(p_round uuid,p_live jsonb,p_operator uuid) returns void language plpgsql security definer set search_path='' as $$
declare t record; g record; mail uuid; prize jsonb:=coalesce(p_live->'prize','{"all":[],"tiers":[]}');
begin
 update public.tm_world_damage d set place=q.n from (select user_id,row_number() over(order by damage desc,at,user_id) n from public.tm_world_damage where round=p_round and damage>0) q
  where d.round=p_round and d.user_id=q.user_id;
 with paid as (update public.tm_world_damage d set paid=(p_live->>'points')::integer+coalesce((select sum((v->>'points')::integer)::integer from jsonb_array_elements(prize->'tiers') v where d.place between (v->>'from')::integer and (v->>'to')::integer),0)
   where d.round=p_round and d.place is not null and d.paid=0 returning user_id,character_id,paid)
  insert into public.tm_merc_points as m(user_id,character_id,points) select user_id,character_id,paid from paid where paid>0 order by user_id
  on conflict(user_id,character_id) do update set points=m.points+excluded.points;
 for t in select 0 no,1 low,2147483647 high,prize->'all' items,'參戰獎勵' label
  union all select n::integer,(v->>'from')::integer,(v->>'to')::integer,v->'items',case when v->>'from'=v->>'to' then '第 '||(v->>'from')||' 名獎勵' else '第 '||(v->>'from')||'～'||(v->>'to')||' 名獎勵' end
  from jsonb_array_elements(prize->'tiers') with ordinality x(v,n) loop
  if not exists(select 1 from public.tm_world_damage where round=p_round and place between t.low and t.high) then continue; end if;
  for g in select n,v->>0 item,(v->>1)::integer amount from jsonb_array_elements(t.items) with ordinality x(v,n) loop
   mail:=md5(p_round::text||':'||t.no||':'||g.n)::uuid;
   insert into public.tm_gm_actions(request_id,operator_id,kind,payload,result) values(mail,p_operator,'gift',
    jsonb_build_object('scope','world','item',g.item,'quantity',g.amount::text,'reason','世界 BOSS '||t.label),'{"world":true}') on conflict do nothing;
   if not found then continue; end if;
   insert into public.tm_gm_warehouse_deliveries(request_id,user_id,item_key,quantity,delivered,claim_by_mail)
    select mail,user_id,g.item,g.amount,false,true from public.tm_world_damage where round=p_round and place between t.low and t.high;
   update public.tm_world_damage set gifts=gifts||jsonb_build_array(jsonb_build_array(g.item,g.amount)) where round=p_round and place between t.low and t.high;
  end loop;
 end loop;
end$$;

create or replace function public.tm_gm_world_boss(p_action text,p_revision integer default null,p_settings jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $gm$
declare actor uuid:=public.tm_require_gm(); b public.tm_world_boss%rowtype; s jsonb; k text; low numeric; high numeric; v numeric; t_start timestamptz; t_end timestamptz;
begin
 if p_action is null or p_action not in ('read','save','open','close') then raise exception 'TM_FORMAT'; end if;
 select * into b from public.tm_world_boss where singleton for update;
 if p_action<>'read' and p_revision is distinct from b.revision then raise exception 'TM_WORLD_CONFLICT'; end if;
 if p_action in ('save','open') then
  if p_action='open' and public.tm_world_state(b) in ('soon','open') then raise exception 'TM_WORLD_ACTIVE'; end if;
  if jsonb_typeof(p_settings) is distinct from 'object' then raise exception 'TM_FORMAT'; end if;
  s:='{}';
  for k,low,high in select * from (values('npc',1,99999999),('hp',1,1000000000000),('power',0.1,20),('minionNpc',0,99999999),('minionCount',0,40),
   ('minionHp',1,1000000000),('minutes',1,1440),('daily',1,20),('points',0,10000)) r(field,lo,hi) loop
   if jsonb_typeof(p_settings->k) is distinct from 'number' then raise exception 'TM_FORMAT'; end if;
   v:=(p_settings->>k)::numeric;
   if v<low or v>high or k<>'power' and v<>trunc(v) then raise exception 'TM_FORMAT'; end if;
   s:=s||jsonb_build_object(k,v);
  end loop;
  if (s->>'minionCount')::integer>0 and (s->>'minionNpc')::integer=0 then raise exception 'TM_FORMAT'; end if;
  t_start:=nullif(p_settings->>'startsAt','')::timestamptz; t_end:=nullif(p_settings->>'endsAt','')::timestamptz;
  if t_end<=coalesce(t_start,clock_timestamp()) or p_action='open' and t_end<=clock_timestamp() then raise exception 'TM_WORLD_TIME'; end if;
  s:=s||jsonb_build_object('startsAt',t_start,'endsAt',t_end,'prize',public.tm_world_prize(p_settings->'prize'));
  update public.tm_world_boss set settings=s,revision=revision+1,changed_at=clock_timestamp(),changed_by=actor where singleton;
  if p_action='open' then
   update public.tm_world_boss set round=gen_random_uuid(),live=s,hp=(s->>'hp')::bigint,max_hp=(s->>'hp')::bigint,
    starts_at=greatest(coalesce(t_start,clock_timestamp()),clock_timestamp()),ends_at=t_end,killed_at=null,closed_at=null where singleton;
  end if;
 elsif p_action='close' then
  if public.tm_world_state(b) not in ('soon','open') then raise exception 'TM_WORLD_IDLE'; end if;
  update public.tm_world_boss set closed_at=clock_timestamp(),revision=revision+1,changed_at=clock_timestamp(),changed_by=actor where singleton;
 end if;
 select * into b from public.tm_world_boss where singleton;
 return jsonb_build_object('revision',b.revision,'settings',b.settings,'state',public.tm_world_state(b),'live',b.live,'hp',b.hp,'max',b.max_hp,
  'startsAt',b.starts_at,'endsAt',b.ends_at,'killedAt',b.killed_at,'changedAt',b.changed_at,
  'fighters',(select count(*) from public.tm_world_damage where round=b.round and damage>0),
  'inside',(select count(*) from public.tm_world_fighters f join public.tm_world_rooms r using(room) where r.round=b.round and f.seen>clock_timestamp()-interval '10 seconds'),
  'rank',public.tm_world_rank(b.round,20));
end $gm$;

create or replace function public.tm_world_spots(p_room uuid) returns table(x integer,y integer) language sql volatile set search_path='' as $$
 select (v->>0)::integer,(v->>1)::integer from jsonb_array_elements(
  '[[33492,32722],[33495,32722],[33498,32722],[33501,32722],[33510,32722],[33513,32722],[33516,32722],[33492,32725],[33495,32725],[33498,32725],[33501,32725],[33504,32725],[33507,32725],[33510,32725],[33513,32725],[33516,32725],[33492,32728],[33495,32728],[33498,32728],[33501,32728],[33504,32728],[33507,32728],[33510,32728],[33513,32728],[33516,32728],[33492,32731],[33495,32731],[33498,32731],[33501,32731],[33504,32731],[33507,32731],[33510,32731],[33513,32731],[33516,32731],[33495,32734],[33498,32734],[33501,32734],[33504,32734],[33507,32734],[33510,32734],[33513,32734],[33516,32734],[33495,32737],[33510,32737],[33513,32737],[33516,32737],[33492,32740],[33495,32740],[33510,32740],[33513,32740],[33516,32740],[33492,32743],[33495,32743],[33510,32743],[33513,32743],[33516,32743],[33492,32746],[33495,32746],[33498,32746],[33501,32746],[33504,32746],[33507,32746],[33510,32746],[33513,32746],[33516,32746]]'::jsonb) v
 where not exists(select 1 from public.tm_world_mobs m where m.room=p_room and m.hp>0 and m.x=(v->>0)::integer and m.y=(v->>1)::integer) order by random()
$$;

-- 玩家：查詢、進場、離場
create or replace function public.tm_world_boss(p_character_id text,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $world$
declare
 actor uuid:=public.tm_economy_actor(p_character_id); stamp timestamptz:=clock_timestamp(); today date:=(stamp at time zone 'Asia/Taipei')::date;
 b public.tm_world_boss%rowtype; me public.tm_world_fighters%rowtype; d public.tm_world_days%rowtype; status text; used integer; quota integer; resume boolean;
 profile jsonb; target uuid; spot integer; own public.tm_world_damage%rowtype;
begin
 if p_action is null or p_action not in ('status','enter','leave') then raise exception 'TM_FORMAT'; end if;
 if p_action<>'status' then perform pg_catalog.pg_advisory_xact_lock(724120089); end if;
 select * into b from public.tm_world_boss where singleton;
 status:=public.tm_world_state(b); quota:=coalesce((b.live->>'daily')::integer,1);
 select * into d from public.tm_world_days where user_id=actor;
 used:=case when d.day=today then d.used else 0 end;
 resume:=coalesce(d.round=b.round and d.until_at>stamp+interval '5 seconds',false);
 if p_action='leave' then delete from public.tm_world_fighters where user_id=actor;
 elsif p_action='enter' then
  if status<>'open' then raise exception 'TM_WORLD_CLOSED'; end if;
  delete from public.tm_world_fighters where seen<stamp-interval '60 seconds';
  delete from public.tm_world_rooms r where (r.round<>b.round or r.seen<stamp-interval '10 minutes') and not exists(select 1 from public.tm_world_fighters f where f.room=r.room and r.round=b.round);
  select * into me from public.tm_world_fighters where user_id=actor;
  if me.user_id is null or me.character_id<>p_character_id then
   if exists(select 1 from public.tm_arena_players where user_id=actor) then raise exception 'TM_WORLD_TEAM'; end if;
   if not resume and used>=quota then raise exception 'TM_WORLD_DAILY'; end if;
   select jsonb_build_object('name',c->>'name','role',c->>'role','gender',c->'gender') into profile
    from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) c where r.user_id=actor and c->>'id'=p_character_id;
   if profile is null then raise exception 'TM_CHARACTER'; end if;
   delete from public.tm_world_fighters where user_id=actor;
   select r.room into target from public.tm_world_rooms r left join public.tm_world_fighters f using(room) where r.round=b.round
    group by r.room having count(f.user_id)<20 order by count(f.user_id) desc,r.room limit 1;
   if target is null then
    target:=gen_random_uuid();
    insert into public.tm_world_rooms(room,round,hp,next_no) values(target,b.round,b.hp,2+(b.live->>'minionCount')::integer);
    insert into public.tm_world_mobs(room,no,npc,hp,max_hp,x,y) values(target,1,(b.live->>'npc')::integer,b.hp,b.max_hp,33502,32728);
    insert into public.tm_world_mobs(room,no,npc,hp,max_hp,x,y)
     select target,1+row_number() over(),(b.live->>'minionNpc')::integer,(b.live->>'minionHp')::bigint,(b.live->>'minionHp')::bigint,s.x,s.y
     from (select * from public.tm_world_spots(target) limit (b.live->>'minionCount')::integer) s;
   end if;
   select n into spot from generate_series(0,19) n where not exists(select 1 from public.tm_world_fighters where room=target and seat=n) order by n limit 1;
   insert into public.tm_world_fighters(user_id,room,seat,character_id,hero,until_at,damage)
    values(actor,target,spot,p_character_id,profile,case when resume then d.until_at end,
     coalesce((select w.damage from public.tm_world_damage w where w.round=b.round and w.user_id=actor),0));
  end if;
 end if;
 select * into me from public.tm_world_fighters where user_id=actor and character_id=p_character_id and seen>stamp-interval '60 seconds';
 select * into own from public.tm_world_damage where round=b.round and user_id=actor;
 return jsonb_build_object('ready',true,'state',status,'npc',b.live->'npc','hp',b.hp,'max',b.max_hp,'minutes',b.live->'minutes','points',b.live->'points','prize',b.live->'prize',
  'startsIn',case when status='soon' then ceil(extract(epoch from b.starts_at-stamp)*1000) end,
  'endsIn',case when status='open' then ceil(extract(epoch from b.ends_at-stamp)*1000) end,
  'daily',jsonb_build_object('limit',quota,'used',used),'resume',resume,
  'room',case when me.user_id is not null then jsonb_build_object('id',me.room,'seat',me.seat) end,
  'mine',jsonb_build_object('damage',coalesce(own.damage,0),'paid',coalesce(own.paid,0),'place',own.place,'gifts',coalesce(own.gifts,'[]'::jsonb)),'rank',public.tm_world_rank(b.round,10));
end $world$;

-- 場內同步，每人約 0.3 秒一次。格式與 tm_arena_sync 相同。
-- 傷害先累積在自己的空間，每秒一次合併到全服血量，避免所有人同時搶同一列。
create or replace function public.tm_world_sync(p_character_id text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $sync$
declare
 actor uuid:=auth.uid(); stamp timestamptz:=clock_timestamp(); epoch bigint:=floor(extract(epoch from stamp)*1000); today date:=(stamp at time zone 'Asia/Taipei')::date;
 me public.tm_world_fighters%rowtype; g public.tm_world_rooms%rowtype; b public.tm_world_boss%rowtype;
 fresh boolean; entry jsonb; onboss bigint:=0; known bigint; status text; reason text; died record;
begin
 if actor is null then raise exception 'TM_AUTH'; end if;
 select * into me from public.tm_world_fighters where user_id=actor and character_id=p_character_id;
 if not found then raise exception 'TM_ARENA_GONE'; end if;
 if jsonb_typeof(p_data->'p') is distinct from 'object' or octet_length(p_data::text)>16000
  or (p_data->>'n') is null or (p_data#>>'{p,x}') is null or (p_data#>>'{p,y}') is null then raise exception 'TM_FORMAT'; end if;
 select * into g from public.tm_world_rooms where room=me.room for update;
 select * into me from public.tm_world_fighters where user_id=actor and character_id=p_character_id for update;
 if not found or g.room is null or me.room<>g.room then raise exception 'TM_ARENA_GONE'; end if;
 select * into b from public.tm_world_boss where singleton;
 if b.round is distinct from g.round then raise exception 'TM_ARENA_GONE'; end if;
 status:=public.tm_world_state(b); g.rev:=g.rev+1;
 known:=coalesce((p_data->>'r')::bigint,0);if known>=g.rev then known:=0; end if;
 -- 第一次同步才算一次，並開始個人倒數；時間內離開再進場會接續，不重複扣次數
 if me.until_at is null then
  me.until_at:=stamp+make_interval(mins=>(b.live->>'minutes')::integer);
  insert into public.tm_world_days as w(user_id,day,used,round,until_at) values(actor,today,1,b.round,me.until_at)
   on conflict(user_id) do update set used=case when w.day=excluded.day then w.used+1 else 1 end,day=excluded.day,round=excluded.round,until_at=excluded.until_at;
 end if;
 fresh:=(p_data->>'n')::bigint>me.seq;
 if fresh then
  me.seq:=(p_data->>'n')::bigint;
  me.x:=greatest(33491,least(33519,(p_data#>>'{p,x}')::integer));me.y:=greatest(32721,least(32748,(p_data#>>'{p,y}')::integer));
  me.down:=coalesce((p_data#>>'{p,down}')::boolean,false);me.hid:=coalesce((p_data#>>'{p,hid}')::boolean,false);
  me.view:=jsonb_build_object('look',p_data#>'{p,look}','pets',p_data#>'{p,pets}','hp',p_data#>'{p,hp}','max',p_data#>'{p,max}','ac',p_data#>'{p,ac}','mr',p_data#>'{p,mr}','lv',p_data#>'{p,lv}');
  me.chat:=(select coalesce(jsonb_agg(c order by c->>'at'),'[]'::jsonb) from (select c from jsonb_array_elements(me.chat
   ||case when length(trim(p_data#>>'{p,say}')) between 1 and 60 then jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'at',epoch,'text',trim(p_data#>>'{p,say}'))) else '[]'::jsonb end) c
   where (c->>'at')::bigint>epoch-8000 order by c->>'at' desc limit 5) q);
 end if;

 if fresh and status='open' and me.end_at is null and stamp<me.until_at then
  if jsonb_typeof(p_data->'o')='array' then
   update public.tm_world_mobs m set x=greatest(33491,least(33519,q.x)),y=greatest(32721,least(32748,q.y)),dir=greatest(0,least(7,q.dir)),
    act=case when jsonb_typeof(q.act)='array' and octet_length(q.act::text)<120 then q.act else m.act end,rev=g.rev
    from (select distinct on ((e->>0)::integer) (e->>0)::integer no,(e->>1)::integer x,(e->>2)::integer y,(e->>3)::integer dir,e->4 act
     from (select e from jsonb_array_elements(p_data->'o') e limit 41) l) q
    where m.room=g.room and m.no=q.no and m.owner=me.seat and m.hp>0
     and ((m.x,m.y,m.dir) is distinct from (q.x,q.y,q.dir) or jsonb_typeof(q.act)='array' and m.act is distinct from q.act);
  end if;
  if jsonb_typeof(p_data->'h')='array' then
   with q as (select (e->>0)::integer no,(e->>1)::bigint dmg from (select e from jsonb_array_elements(p_data->'h') e limit 41) l),
    sums as (select q.no,least(20000000,sum(q.dmg))::bigint dmg from q where q.dmg between 1 and 20000000 group by q.no),
    done as (update public.tm_world_mobs m set hp=case when m.no=1 then m.hp else greatest(0,m.hp-s.dmg) end,
      died_at=case when m.no>1 and m.hp<=s.dmg then stamp end,threat[me.seat+1]=m.threat[me.seat+1]+s.dmg,rev=g.rev
     from sums s where m.room=g.room and m.no=s.no and m.hp>0 returning m.no,s.dmg)
    select coalesce(sum(done.dmg) filter(where done.no=1),0)::bigint into onboss from done;
  end if;
  for entry in select e from jsonb_array_elements(case when jsonb_typeof(p_data->'f')='array' then p_data->'f' else '[]'::jsonb end) e limit 40 loop
   if (entry->>1)::integer between 1 and 9999 and (entry->>2)::integer between 1 and 60000 then
    update public.tm_world_mobs set fx=(select coalesce(jsonb_object_agg(j.k,j.v),'{}'::jsonb) from jsonb_each(fx) j(k,v) where j.v::text::bigint>epoch)
     ||jsonb_build_object((entry->>1)::integer::text,epoch+(entry->>2)::integer),rev=g.rev where room=g.room and no=(entry->>0)::integer and hp>0;
   end if;
  end loop;
  if onboss>0 then -- 只有打 BOSS 的傷害計入排行與獎品
   me.damage:=me.damage+onboss;g.pool:=g.pool+onboss;
   -- 這次會結算共用血量時，先鎖 BOSS 再寫傷害，避免跟發獎互相等待
   if g.pool>=g.hp or g.pool_at<=stamp-interval '1 second' then perform 1 from public.tm_world_boss where singleton for update; end if;
   insert into public.tm_world_damage(round,user_id,character_id,name,damage) values(b.round,actor,p_character_id,me.hero->>'name',me.damage)
    on conflict(round,user_id) do update set damage=excluded.damage,character_id=excluded.character_id,name=excluded.name,at=stamp;
  end if;
 end if;

 -- 玩家互相補血與攻擊（2026-12-25）：q＝[對象座位, heal／hit／magic／back, 數值, 技能]，放進對方的 mail，由對方的遊戲套用後用 k 回報已收到
 update public.tm_world_fighters f set mail=(select coalesce(jsonb_agg(j.v order by j.i),'[]'::jsonb) from jsonb_array_elements(f.mail) with ordinality j(v,i) where (j.v->>0)::bigint>coalesce((p_data->>'k')::bigint,0))
  where f.room=g.room and f.seat=me.seat and f.mail<>'[]'::jsonb;
 if fresh and status='open' and me.end_at is null and stamp<me.until_at and not coalesce((p_data#>>'{p,down}')::boolean,false) and jsonb_typeof(p_data->'q')='array' then
  for entry in select e from jsonb_array_elements(p_data->'q') e limit 24 loop
   if (entry->>1) in ('heal','hit','magic','back') and (entry->>2)::integer between 1 and (case when entry->>1='heal' then 2000 else 20000 end) then
    update public.tm_world_fighters f set mail_no=f.mail_no+1,mail=case when jsonb_array_length(f.mail)>=60 then f.mail-0 else f.mail end
      ||jsonb_build_array(jsonb_build_array(f.mail_no+1,me.seat,entry->>1,(entry->>2)::integer,coalesce((entry->>3)::integer,0)))
     where f.room=g.room and f.seat=(entry->>0)::integer and f.seat<>me.seat and not f.down and f.seen>stamp-interval '4 seconds'
      and (entry->>1='heal' or greatest(abs(f.x-(p_data#>>'{p,x}')::integer),abs(f.y-(p_data#>>'{p,y}')::integer))<=20); -- 同空間自動組隊：補血不限距離
   end if;
  end loop;
 end if;

 if status='open' and (g.pool>=g.hp or g.pool_at<=stamp-interval '1 second') then
  if g.pool>0 then
   update public.tm_world_boss set hp=greatest(0,hp-g.pool),killed_at=case when hp<=g.pool then stamp end
    where singleton and round=g.round and killed_at is null and closed_at is null returning hp,killed_at into died;
   if found and died.killed_at is not null then
    -- 打死的當下發獎，只發一次：參戰獎勵人人一樣，名次獎勵依傷害排行另外加發
    perform public.tm_world_award(g.round,b.live,b.changed_by);
   end if;
   g.pool:=0;
  end if;
  select * into b from public.tm_world_boss where singleton;status:=public.tm_world_state(b);g.hp:=b.hp;g.pool_at:=stamp;
 end if;
 update public.tm_world_mobs m set hp=q.hp,rev=g.rev,died_at=case when q.hp=0 then stamp end
  from (select case when status='killed' then 0 else greatest(1,g.hp-g.pool) end hp) q where m.room=g.room and m.no=1 and m.hp>0 and m.hp<>q.hp;

 -- 小怪死亡 30 秒後補滿，使用新編號
 if status='open' then
  with gone as (delete from public.tm_world_mobs where room=g.room and no>1 and hp=0 and died_at<stamp-interval '30 seconds' returning 1), total as (select count(*)::integer n from gone),
   born as (insert into public.tm_world_mobs(room,no,npc,hp,max_hp,x,y,rev)
    select g.room,g.next_no+row_number() over()::integer-1,(b.live->>'minionNpc')::integer,(b.live->>'minionHp')::bigint,(b.live->>'minionHp')::bigint,s.x,s.y,g.rev
    from (select s0.x,s0.y,row_number() over() rn from public.tm_world_spots(g.room) s0) s,total where s.rn<=total.n returning 1)
   select g.next_no+count(*)::integer into g.next_no from born;
 end if;

 reason:=case when status='killed' then 'killed' when status<>'open' then 'closed' when stamp>=me.until_at then 'time' end;
 if reason is not null and me.end_at is null then me.end_at:=stamp+interval '15 seconds'; end if;
 update public.tm_world_fighters set seq=me.seq,seen=stamp,x=me.x,y=me.y,down=me.down,hid=me.hid,view=me.view,chat=me.chat,damage=me.damage,until_at=me.until_at,end_at=me.end_at where user_id=actor;
 update public.tm_world_rooms set rev=g.rev,seen=stamp,hp=g.hp,pool=g.pool,pool_at=g.pool_at,next_no=g.next_no where room=g.room;
 delete from public.tm_world_fighters where room=g.room and seen<stamp-interval '60 seconds';

 if status='open' then
  update public.tm_world_mobs m set owner=pick.seat,rev=g.rev from (
   select a.no,(select f.seat from public.tm_world_fighters f where f.room=a.room and not f.down and f.end_at is null and f.seen>stamp-interval '3 seconds'
     order by f.hid,(a.threat[f.seat+1]*case when f.seat=a.owner then 1.25 else 1 end) desc,(f.seat=a.owner) desc nulls last,
      greatest(abs(f.x-a.x),abs(f.y-a.y)),f.seat limit 1) seat
   from public.tm_world_mobs a where a.room=g.room and a.hp>0) pick
   where m.room=g.room and m.no=pick.no and pick.seat is not null and m.owner is distinct from pick.seat;
 end if;

 return jsonb_build_object('n',p_data->'n','rev',g.rev,'stage',1,'world',true,'phase',case when reason is null then 'fight' else 'end' end,'reason',reason,
  'left',greatest(0,floor(extract(epoch from coalesce(me.end_at,least(me.until_at,b.ends_at))-stamp)*1000)),'seat',me.seat,'power',b.live->'power',
  'mail',coalesce((select mail from public.tm_world_fighters where user_id=actor),'[]'::jsonb),'alive',(select coalesce(jsonb_agg(no),'[]'::jsonb) from public.tm_world_mobs where room=g.room and hp>0),
  'mobs',coalesce((select jsonb_agg(jsonb_build_array(no,npc,hp,max_hp,x,y,dir,owner,act,
    (select jsonb_object_agg(j.k,j.v::text::bigint-epoch) from jsonb_each(fx) j(k,v) where j.v::text::bigint>epoch)) order by no) from public.tm_world_mobs where room=g.room and rev>known),'[]'::jsonb),
  'players',coalesce((select jsonb_agg(case when f.user_id=actor then jsonb_build_object('seat',f.seat,'name',f.hero->>'name','damage',f.damage,'me',true)
    else f.view||f.hero||jsonb_build_object('id',g.room||':'||f.seat,'seat',f.seat,'x',f.x,'y',f.y,'down',f.down,'damage',f.damage,'messages',f.chat,'lost',f.seen<stamp-interval '4 seconds') end order by f.seat)
    from public.tm_world_fighters f where f.room=g.room),'[]'::jsonb))
  ||case when reason is null then '{}'::jsonb else jsonb_build_object('rank',public.tm_world_rank(b.round,10),'fighters',(select count(*) from public.tm_world_damage where round=b.round and damage>0),
   'paid',0,'gifts','[]'::jsonb)||coalesce((select jsonb_build_object('paid',paid,'place',place,'gifts',gifts) from public.tm_world_damage where round=b.round and user_id=actor),'{}'::jsonb) end;
end $sync$;
revoke all on function public.tm_world_items(jsonb),public.tm_world_prize(jsonb),public.tm_world_award(uuid,jsonb,uuid),public.tm_world_state(public.tm_world_boss),public.tm_world_rank(uuid,integer),public.tm_world_spots(uuid),public.tm_gm_world_boss(text,integer,jsonb),public.tm_world_boss(text,text),public.tm_world_sync(text,jsonb) from public,anon,authenticated;
grant execute on function public.tm_gm_world_boss(text,integer,jsonb),public.tm_world_boss(text,text),public.tm_world_sync(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_WORLD_BOSS_V3' as feature,has_function_privilege('authenticated','public.tm_world_sync(text,jsonb)','execute') signed_in,has_function_privilege('anon','public.tm_world_sync(text,jsonb)','execute') anonymous;
