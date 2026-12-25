-- 奇岩競技場：組隊、配對、同時進場與無限大賽同步戰鬥（2026-12-24）。不碰背包與經驗。可重複執行。
begin;
create table if not exists public.tm_arena_players(
 user_id uuid primary key references auth.users(id) on delete cascade,
 character_id text not null, hero jsonb not null,
 team_id uuid not null, code text not null, leader boolean not null default false,
 joined_at timestamptz not null default clock_timestamp(), queued_at timestamptz,
 match_id uuid, seat integer, start_at timestamptz, entered boolean not null default false,
 seen timestamptz not null default clock_timestamp()
);
create index if not exists tm_arena_team on public.tm_arena_players(team_id);
create index if not exists tm_arena_match on public.tm_arena_players(match_id);
alter table public.tm_arena_players enable row level security;
revoke all on public.tm_arena_players from public,anon,authenticated;

-- 每個帳號每天一次（台灣時間 0 點重置）：只記最近一次開打的日期。第 1 關開打才記錄，見 tm_arena_sync。
create table if not exists public.tm_arena_days(user_id uuid primary key references auth.users(id) on delete cascade, day date not null, match_id uuid);
alter table public.tm_arena_days enable row level security;
revoke all on public.tm_arena_days from public,anon,authenticated;

create or replace function public.tm_arena(p_character_id text,p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $arena$
declare
 actor uuid:=public.tm_economy_actor(p_character_id);
 stamp timestamptz:=clock_timestamp(); today date:=(stamp at time zone 'Asia/Taipei')::date; used boolean;
 me public.tm_arena_players%rowtype; profile jsonb; wanted text; target uuid; members integer; waiting_team boolean;
 pattern integer[]; picked uuid[]; best uuid[]; oldest timestamptz; best_at timestamptz; part record; found_ids uuid[]; game uuid;
begin
 if p_action not in ('status','create','join','queue','cancel','leave','enter') then raise exception 'TM_FORMAT'; end if;
 perform pg_catalog.pg_advisory_xact_lock(724120088);

 -- 逾時清除：未進場 90 秒、已進場 5 分鐘沒有連線；配對成功 60 秒仍未進場視為放棄。
 delete from public.tm_arena_players where (not entered and seen<stamp-interval '90 seconds')
  or seen<stamp-interval '5 minutes' or (match_id is not null and not entered and start_at<stamp-interval '60 seconds');
 -- 換角色視同離開
 delete from public.tm_arena_players where user_id=actor and character_id<>p_character_id;
 select * into me from public.tm_arena_players where user_id=actor;

 used:=exists(select 1 from public.tm_arena_days where user_id=actor and day=today);
 if used and p_action in ('create','join','queue') and me.match_id is null then raise exception 'TM_ARENA_DAILY'; end if;

 if p_action='leave' then
  delete from public.tm_arena_players where user_id=actor;
  if me.match_id is null then update public.tm_arena_players set queued_at=null where team_id=me.team_id; end if;
 elsif p_action in ('create','join') or p_action='queue' and me.user_id is null then
  if me.match_id is not null then raise exception 'TM_ARENA_BUSY'; end if;
  if p_action='join' then
   wanted:=trim(p_data->>'code');
   if wanted is null or wanted!~'^[0-9]{4}$' then raise exception 'TM_ARENA_CODE'; end if;
   select team_id,count(*),bool_or(queued_at is not null) into target,members,waiting_team
    from public.tm_arena_players where code=wanted and match_id is null group by team_id;
   if target is null then raise exception 'TM_ARENA_CODE'; end if;
  end if;
  if target is null or target is distinct from me.team_id then
   if members>=4 then raise exception 'TM_ARENA_FULL'; end if;
   if waiting_team then raise exception 'TM_ARENA_QUEUED'; end if;
   select jsonb_build_object('name',c->>'name','role',c->>'role','gender',c->'gender') into profile
    from public.tm_player_rosters r cross join lateral jsonb_array_elements(r.characters) c
    where r.user_id=actor and c->>'id'=p_character_id;
   if profile is null then raise exception 'TM_CHARACTER'; end if;
   if target is null then
    target:=gen_random_uuid();
    select lpad(n::text,4,'0') into wanted from generate_series(0,9999) n
     where not exists(select 1 from public.tm_arena_players where code=lpad(n::text,4,'0')) order by random() limit 1;
    if wanted is null then raise exception 'TM_ARENA_BUSY'; end if;
   end if;
   if me.user_id is not null then
    delete from public.tm_arena_players where user_id=actor;
    update public.tm_arena_players set queued_at=null where team_id=me.team_id;
   end if;
   insert into public.tm_arena_players(user_id,character_id,hero,team_id,code,leader,joined_at,seen)
    values(actor,p_character_id,profile,target,wanted,p_action<>'join',stamp,stamp);
  end if;
 end if;

 -- 隊長離開或斷線：由最早加入的隊員接任
 update public.tm_arena_players p set leader=true where match_id is null
  and not exists(select 1 from public.tm_arena_players q where q.team_id=p.team_id and q.leader)
  and p.user_id=(select q.user_id from public.tm_arena_players q where q.team_id=p.team_id order by q.joined_at,q.user_id limit 1);
 update public.tm_arena_players set seen=stamp where user_id=actor;
 select * into me from public.tm_arena_players where user_id=actor;

 if p_action='queue' and me.match_id is null then
  if not me.leader then raise exception 'TM_ARENA_LEADER'; end if;
  update public.tm_arena_players set queued_at=stamp where team_id=me.team_id and queued_at is null;
 elsif p_action='cancel' and me.match_id is null then
  update public.tm_arena_players set queued_at=null where team_id=me.team_id;
 elsif p_action='enter' then
  if me.match_id is null then raise exception 'TM_ARENA_GONE'; end if;
  if me.start_at>stamp+interval '1 second' then raise exception 'TM_ARENA_EARLY'; end if;
  update public.tm_arena_players set entered=true where user_id=actor;
 end if;

 -- 配對：隊伍不拆開，湊滿剛好 4 人；多種湊法時讓等最久的隊伍先進。只取 12 秒內有連線的隊伍。
 if exists(select 1 from public.tm_arena_players where user_id=actor and queued_at is not null and match_id is null) then
  foreach pattern slice 1 in array array[[4,0,0,0],[3,1,0,0],[2,2,0,0],[2,1,1,0],[1,1,1,1]] loop
   picked:='{}'; oldest:=null;
   for part in select s.size,count(*)::integer needed from unnest(pattern) s(size) where s.size>0 group by s.size loop
    select array_agg(t.team_id),least(oldest,min(t.queued)) into found_ids,oldest from (
     select q.team_id,min(q.queued_at) queued from public.tm_arena_players q where q.match_id is null
     group by q.team_id having count(*)=part.size and bool_and(q.queued_at is not null) and min(q.seen)>stamp-interval '12 seconds'
     order by min(q.queued_at),q.team_id limit part.needed) t;
    if coalesce(cardinality(found_ids),0)<part.needed then picked:=null; exit; end if;
    picked:=picked||found_ids;
   end loop;
   if picked is not null and (best_at is null or oldest<best_at) then best:=picked; best_at:=oldest; end if;
  end loop;
  if best is not null then
   game:=gen_random_uuid();
   update public.tm_arena_players p set match_id=game,start_at=stamp+interval '8 seconds',queued_at=null,seat=n.seat
    from (select user_id,row_number() over(order by joined_at,user_id)-1 seat from public.tm_arena_players where team_id=any(best)) n
    where p.user_id=n.user_id;
  end if;
 end if;

 select * into me from public.tm_arena_players where user_id=actor;
 return jsonb_build_object('ready',true,
  'daily',jsonb_build_object('limit',1,'used',used::integer),
  'waiting',(select count(*) from public.tm_arena_players where queued_at is not null and match_id is null and seen>stamp-interval '12 seconds'),
  'team',case when me.user_id is not null and me.match_id is null then jsonb_build_object('code',me.code,'leader',me.leader,'queued',me.queued_at is not null,
   'waited',greatest(0,floor(extract(epoch from stamp-me.queued_at)))) end,
  'match',case when me.match_id is not null then jsonb_build_object('id',me.match_id,'seat',me.seat,'entered',me.entered,
   'startsIn',greatest(0,ceil(extract(epoch from me.start_at-stamp)*1000))) end,
  'members',coalesce((select jsonb_agg(q.hero||jsonb_build_object('leader',q.leader,'me',q.user_id=actor,'entered',q.entered) order by q.joined_at,q.user_id)
   from public.tm_arena_players q where case when me.match_id is null then q.team_id=me.team_id else q.match_id=me.match_id end),'[]'::jsonb));
end $arena$;
revoke all on function public.tm_arena(text,text,jsonb) from public,anon;
grant execute on function public.tm_arena(text,text,jsonb) to authenticated;

-- 無限大賽：後台裁判。怪物血量、死亡、仇恨、關卡與復活都由這裡決定，4 人看到同一份結果。
create unlogged table if not exists public.tm_arena_matches(
 match_id uuid primary key, stage integer not null default 0, phase text not null default 'wait',
 until_at timestamptz not null, seen timestamptz not null default clock_timestamp()
);
create unlogged table if not exists public.tm_arena_fighters(
 match_id uuid not null references public.tm_arena_matches on delete cascade, seat integer not null, user_id uuid not null,
 seq bigint not null default 0, seen timestamptz not null, x integer not null, y integer not null,
 down boolean not null default false, hid boolean not null default false,
 view jsonb not null default '{}', chat jsonb not null default '[]', damage bigint not null default 0,
 primary key(match_id,seat)
);
create unlogged table if not exists public.tm_arena_mobs(
 match_id uuid not null references public.tm_arena_matches on delete cascade, no integer not null,
 npc integer not null, hp bigint not null, max_hp bigint not null, x integer not null, y integer not null, dir integer not null default 4,
 act jsonb, fx jsonb not null default '{}', owner integer, threat bigint[] not null default '{0,0,0,0}',
 primary key(match_id,no)
);
-- 變動序號：只回傳上次同步後有變動的怪物，節省流量
alter table public.tm_arena_matches add column if not exists rev bigint not null default 0;
-- 每場限時 30 分鐘（2026-12-25）：第 1 關開打時設定，過關休息也計入
alter table public.tm_arena_matches add column if not exists ends_at timestamptz;
alter table public.tm_arena_mobs add column if not exists rev bigint not null default 0;
create table if not exists public.tm_arena_records(
 user_id uuid not null references auth.users(id) on delete cascade, character_id text not null,
 best_stage integer not null, best_at timestamptz not null default clock_timestamp(), primary key(user_id,character_id)
);
do $$declare t text;begin foreach t in array array['tm_arena_matches','tm_arena_fighters','tm_arena_mobs','tm_arena_records'] loop
 execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);
end loop;end$$;

-- 關卡：每 4 關一輪，前 3 關各 40 隻，第 4 關 BOSS。血量依 4 人設定，每過一關都再提高，沒有最後一關。
create or replace function public.tm_arena_spawn(p_match uuid,p_stage integer) returns void
language plpgsql security definer set search_path='' as $spawn$
declare
 lap integer:=(p_stage-1)/4; part integer:=(p_stage-1)%4+1;
 pool jsonb:=case part
  when 1 then '[[45161,960],[45173,960],[45157,880],[45164,1600],[45144,720],[45138,720],[45130,720],[45122,640]]'
  when 2 then '[[45284,2240],[45291,1840],[45298,3200],[45289,2800],[45278,4000],[45280,2160],[45267,2160],[45322,2400]]'
  when 3 then '[[45346,3200],[45359,4800],[45373,4800],[45365,5600],[45372,6000],[45393,4000],[45341,5600],[45420,7200],[45493,6400],[45494,5600]]'
  else '[[45583,100000],[45614,120000],[45573,150000],[45649,180000],[45617,220000],[45684,800000]]' end;
begin
 delete from public.tm_arena_mobs where match_id=p_match;
 if part=4 then
  insert into public.tm_arena_mobs(match_id,no,npc,hp,max_hp,x,y)
   select p_match,p_stage*100+1,(e->>0)::integer,h,h,33502,32728 from (select pool->(lap%6) e) b
   cross join lateral (select least(1e12,floor((e->>1)::numeric*power(1.15,least(lap,150))))::bigint h) q;
 else
  insert into public.tm_arena_mobs(match_id,no,npc,hp,max_hp,x,y)
   select p_match,p_stage*100+p.n,(e->>0)::integer,h,h,p.x,p.y
   from (select row_number() over(order by random())::integer n,(v->>0)::integer x,(v->>1)::integer y from jsonb_array_elements(
    '[[33492,32722],[33495,32722],[33498,32722],[33501,32722],[33510,32722],[33513,32722],[33516,32722],[33492,32725],[33495,32725],[33498,32725],[33501,32725],[33504,32725],[33507,32725],[33510,32725],[33513,32725],[33516,32725],[33492,32728],[33495,32728],[33498,32728],[33501,32728],[33504,32728],[33507,32728],[33510,32728],[33513,32728],[33516,32728],[33492,32731],[33495,32731],[33498,32731],[33501,32731],[33504,32731],[33507,32731],[33510,32731],[33513,32731],[33516,32731],[33495,32734],[33498,32734],[33501,32734],[33504,32734],[33507,32734],[33510,32734],[33513,32734],[33516,32734],[33495,32737],[33510,32737],[33513,32737],[33516,32737],[33492,32740],[33495,32740],[33510,32740],[33513,32740],[33516,32740],[33492,32743],[33495,32743],[33510,32743],[33513,32743],[33516,32743],[33492,32746],[33495,32746],[33498,32746],[33501,32746],[33504,32746],[33507,32746],[33510,32746],[33513,32746],[33516,32746]]'::jsonb) v) p
   cross join lateral (select pool->(floor(random()*jsonb_array_length(pool)+p.n*0)::integer) e) b
   cross join lateral (select least(1e12,floor((e->>1)::numeric*power(1.3,least((p_stage-1)/4.0,80))))::bigint h) q
   where p.n<=40;
 end if;
end $spawn$;
revoke all on function public.tm_arena_spawn(uuid,integer) from public,anon,authenticated;

alter table public.tm_arena_fighters add column if not exists mail jsonb not null default '[]',add column if not exists mail_no bigint not null default 0;
-- 每位玩家約每 0.3 秒呼叫一次。p_data：n 序號、s 關卡、p 自己的狀態、o 自己負責的怪物移動、h 造成的傷害、f 減益。
create or replace function public.tm_arena_sync(p_character_id text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $sync$
declare
 actor uuid:=auth.uid(); stamp timestamptz:=clock_timestamp(); epoch bigint:=floor(extract(epoch from stamp)*1000);
 me public.tm_arena_players%rowtype; game public.tm_arena_matches%rowtype; mine public.tm_arena_fighters%rowtype;
 fresh boolean; fallen boolean; entry jsonb; amount bigint; present integer; standing integer; expected integer; known bigint; joined boolean; starting boolean:=false; today date:=(stamp at time zone 'Asia/Taipei')::date;
begin
 if actor is null then raise exception 'TM_AUTH'; end if;
 select * into me from public.tm_arena_players where user_id=actor and character_id=p_character_id and match_id is not null and entered;
 if not found then raise exception 'TM_ARENA_GONE'; end if;
 if jsonb_typeof(p_data->'p') is distinct from 'object' or octet_length(p_data::text)>16000
  or (p_data->>'n') is null or (p_data#>>'{p,x}') is null or (p_data#>>'{p,y}') is null then raise exception 'TM_FORMAT'; end if;
 if me.seen<stamp-interval '20 seconds' then update public.tm_arena_players set seen=stamp where user_id=actor; end if;

 insert into public.tm_arena_matches(match_id,until_at) values(me.match_id,stamp+interval '20 seconds') on conflict do nothing;
 if found then delete from public.tm_arena_matches where seen<stamp-interval '10 minutes'; end if;
 select * into game from public.tm_arena_matches where match_id=me.match_id for update;
 game.rev:=game.rev+1;
 update public.tm_arena_matches set seen=stamp,rev=game.rev where match_id=me.match_id;
 known:=coalesce((p_data->>'r')::bigint,0);if known>=game.rev then known:=0; end if;

 select * into mine from public.tm_arena_fighters where match_id=me.match_id and seat=me.seat;
 fresh:=not found or (p_data->>'n')::bigint>mine.seq;
 fallen:=coalesce(mine.down,false) and game.stage>0; -- 倒下後整場不能復活（2026-12-25）：不看玩家之後回報的狀態
 insert into public.tm_arena_fighters(match_id,seat,user_id,seq,seen,x,y) values(me.match_id,me.seat,actor,0,stamp,33502,32740) on conflict do nothing;
 joined:=found;
 if fresh then
  update public.tm_arena_fighters set seq=(p_data->>'n')::bigint,seen=stamp,
   x=greatest(33491,least(33519,(p_data#>>'{p,x}')::integer)),y=greatest(32721,least(32748,(p_data#>>'{p,y}')::integer)),
   down=fallen or coalesce((p_data#>>'{p,down}')::boolean,false),hid=coalesce((p_data#>>'{p,hid}')::boolean,false),
   view=jsonb_build_object('look',p_data#>'{p,look}','pets',p_data#>'{p,pets}','hp',p_data#>'{p,hp}','max',p_data#>'{p,max}','ac',p_data#>'{p,ac}','mr',p_data#>'{p,mr}','lv',p_data#>'{p,lv}'),
   chat=(select coalesce(jsonb_agg(c order by c->>'at'),'[]'::jsonb) from (select c from jsonb_array_elements(chat
     ||case when length(trim(p_data#>>'{p,say}')) between 1 and 60 then jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'at',epoch,'text',trim(p_data#>>'{p,say}'))) else '[]'::jsonb end) c
     where (c->>'at')::bigint>epoch-8000 order by c->>'at' desc limit 5) q)
   where match_id=me.match_id and seat=me.seat;
 else update public.tm_arena_fighters set seen=stamp where match_id=me.match_id and seat=me.seat; end if;
 delete from public.tm_arena_fighters f where f.match_id=me.match_id and not exists(select 1 from public.tm_arena_players p where p.user_id=f.user_id and p.match_id=me.match_id);

 if game.phase='fight' and fresh and (p_data->>'s')::integer=game.stage then
  if jsonb_typeof(p_data->'o')='array' then
   update public.tm_arena_mobs m set x=greatest(33491,least(33519,q.x)),y=greatest(32721,least(32748,q.y)),dir=greatest(0,least(7,q.dir)),
    act=case when jsonb_typeof(q.act)='array' and octet_length(q.act::text)<120 then q.act else m.act end,rev=game.rev
    from (select distinct on ((e->>0)::integer) (e->>0)::integer no,(e->>1)::integer x,(e->>2)::integer y,(e->>3)::integer dir,e->4 act
     from (select e from jsonb_array_elements(p_data->'o') e limit 40) l) q
    where m.match_id=me.match_id and m.no=q.no and m.owner=me.seat and m.hp>0
     and ((m.x,m.y,m.dir) is distinct from (q.x,q.y,q.dir) or jsonb_typeof(q.act)='array' and m.act is distinct from q.act);
  end if;
  if not fallen and (not coalesce((p_data#>>'{p,down}')::boolean,false) or jsonb_typeof(p_data->'h')='array') then
   with q as (select (e->>0)::integer no,(e->>1)::bigint dmg from (select e from jsonb_array_elements(case when jsonb_typeof(p_data->'h')='array' then p_data->'h' else '[]'::jsonb end) e limit 40) l),
    sums as (select q.no,sum(q.dmg)::bigint dmg from q where q.dmg between 1 and 20000000 group by q.no),
    done as (update public.tm_arena_mobs m set hp=greatest(0,m.hp-s.dmg),threat[me.seat+1]=m.threat[me.seat+1]+s.dmg,rev=game.rev
     from sums s where m.match_id=me.match_id and m.no=s.no and m.hp>0 returning s.dmg)
    select coalesce(sum(d.dmg),0)::bigint into amount from done d;
   if amount>0 then update public.tm_arena_fighters set damage=damage+amount where match_id=me.match_id and seat=me.seat; end if;
   for entry in select e from jsonb_array_elements(case when jsonb_typeof(p_data->'f')='array' then p_data->'f' else '[]'::jsonb end) e limit 40 loop
    if (entry->>1)::integer between 1 and 9999 and (entry->>2)::integer between 1 and 60000 then
     update public.tm_arena_mobs set fx=(select coalesce(jsonb_object_agg(k,v),'{}'::jsonb) from jsonb_each(fx) j(k,v) where v::text::bigint>epoch)
      ||jsonb_build_object((entry->>1)::integer::text,epoch+(entry->>2)::integer),rev=game.rev where match_id=me.match_id and no=(entry->>0)::integer and hp>0;
    end if;
   end loop;
  end if;
 end if;

 -- 玩家互相補血與攻擊（2026-12-25）：q＝[對象座位, heal／hit／magic／back, 數值, 技能]，放進對方的 mail，由對方的遊戲套用後用 k 回報已收到
 update public.tm_arena_fighters f set mail=(select coalesce(jsonb_agg(j.v order by j.i),'[]'::jsonb) from jsonb_array_elements(f.mail) with ordinality j(v,i) where (j.v->>0)::bigint>coalesce((p_data->>'k')::bigint,0))
  where f.match_id=me.match_id and f.seat=me.seat and f.mail<>'[]'::jsonb;
 if fresh and not fallen and game.phase in ('rest','fight') and not coalesce((p_data#>>'{p,down}')::boolean,false) and jsonb_typeof(p_data->'q')='array' then
  for entry in select e from jsonb_array_elements(p_data->'q') e limit 24 loop
   if (entry->>1) in ('heal','hit','magic','back') and (entry->>2)::integer between 1 and (case when entry->>1='heal' then 2000 else 20000 end) and (entry->>1='heal' or game.phase='fight') then
    update public.tm_arena_fighters f set mail_no=f.mail_no+1,mail=case when jsonb_array_length(f.mail)>=60 then f.mail-0 else f.mail end
      ||jsonb_build_array(jsonb_build_array(f.mail_no+1,me.seat,entry->>1,(entry->>2)::integer,coalesce((entry->>3)::integer,0)))
     where f.match_id=me.match_id and f.seat=(entry->>0)::integer and f.seat<>me.seat and not f.down and f.seen>stamp-interval '4 seconds'
      and greatest(abs(f.x-(p_data#>>'{p,x}')::integer),abs(f.y-(p_data#>>'{p,y}')::integer))<=20;
   end if;
  end loop;
 end if;

 select count(*),count(*) filter(where not down and seen>stamp-interval '30 seconds') into present,standing from public.tm_arena_fighters where match_id=me.match_id;
 select count(*) into expected from public.tm_arena_players where match_id=me.match_id;
 if game.phase='wait' and (present>=expected or stamp>=game.until_at) then
  game.phase:='rest';game.until_at:=stamp+interval '5 seconds';
 elsif game.phase='rest' and stamp>=game.until_at then
  game.stage:=game.stage+1;game.phase:='fight';starting:=game.stage=1;
  game.until_at:=stamp; -- 戰鬥中 until_at 是這一關的開始時間；整場期限看 ends_at
  if starting then game.ends_at:=stamp+interval '30 minutes'; end if;
  perform public.tm_arena_spawn(me.match_id,game.stage);
  update public.tm_arena_mobs set rev=game.rev where match_id=me.match_id;
 elsif game.phase='fight' then
  if not exists(select 1 from public.tm_arena_mobs where match_id=me.match_id and hp>0) then
   insert into public.tm_arena_records(user_id,character_id,best_stage)
    select p.user_id,p.character_id,game.stage from public.tm_arena_players p join public.tm_arena_fighters f on f.match_id=p.match_id and f.user_id=p.user_id
    where p.match_id=me.match_id and f.seen>stamp-interval '30 seconds'
    on conflict(user_id,character_id) do update set best_stage=excluded.best_stage,best_at=stamp where tm_arena_records.best_stage<excluded.best_stage;
   game.phase:='rest';game.until_at:=stamp+interval '8 seconds';
  elsif standing=0 then -- 全員倒下才結束，先倒下的人等隊友一起結算
   game.phase:='end';game.until_at:=stamp+interval '15 seconds';
  end if;
 end if;
 if game.phase in ('rest','fight') and stamp>=game.ends_at then -- 時間到：不論站著或倒下，全員一起結算
  game.phase:='end';game.until_at:=stamp+interval '15 seconds';
 end if;
 -- 每日次數：第 1 關開打時全場各記一次；開打後才到場的人到場時記。重連回同一場不會重複記。
 if starting or joined and game.stage>0 then
  insert into public.tm_arena_days(user_id,day,match_id)
   select user_id,today,match_id from public.tm_arena_fighters where match_id=me.match_id and (starting or user_id=actor)
   on conflict(user_id) do update set day=excluded.day,match_id=excluded.match_id;
 end if;
 update public.tm_arena_matches set stage=game.stage,phase=game.phase,until_at=game.until_at,ends_at=game.ends_at where match_id=me.match_id;

 -- 仇恨：傷害最高者被追打，超過目前目標 25% 才換人；倒下、隱身或斷線 3 秒就換人。被追打的玩家負責回報該怪物的位置。
 if game.phase='fight' then
  update public.tm_arena_mobs m set owner=pick.seat,rev=game.rev from (
   select a.no,(select f.seat from public.tm_arena_fighters f where f.match_id=a.match_id and not f.down and f.seen>stamp-interval '3 seconds'
     order by f.hid,(a.threat[f.seat+1]*case when f.seat=a.owner then 1.25 else 1 end) desc,(f.seat=a.owner) desc nulls last,
      greatest(abs(f.x-a.x),abs(f.y-a.y)),f.seat limit 1) seat
   from public.tm_arena_mobs a where a.match_id=me.match_id and a.hp>0) pick
   where m.match_id=me.match_id and m.no=pick.no and pick.seat is not null and m.owner is distinct from pick.seat;
 end if;

 return jsonb_build_object('n',p_data->'n','rev',game.rev,'stage',game.stage,'phase',game.phase,'left',greatest(0,floor(extract(epoch from game.until_at-stamp)*1000)),
  'mail',coalesce((select mail from public.tm_arena_fighters where match_id=me.match_id and seat=me.seat),'[]'::jsonb),'spent',case when game.phase='fight' then greatest(0,floor(extract(epoch from stamp-game.until_at)*1000)) end,
  'limit',case when game.phase in ('rest','fight') then greatest(0,floor(extract(epoch from game.ends_at-stamp)*1000)) end,'timeup',game.phase='end' and game.until_at-interval '15 seconds'>=game.ends_at,
  'cleared',greatest(0,game.stage-case when exists(select 1 from public.tm_arena_mobs where match_id=me.match_id and hp>0) then 1 else 0 end),'seat',me.seat,
  'best',coalesce((select best_stage from public.tm_arena_records where user_id=actor and character_id=p_character_id),0),
  'mobs',coalesce((select jsonb_agg(jsonb_build_array(no,npc,hp,max_hp,x,y,dir,owner,act,
    (select jsonb_object_agg(k,v::text::bigint-epoch) from jsonb_each(fx) j(k,v) where v::text::bigint>epoch)) order by no) from public.tm_arena_mobs where match_id=me.match_id and rev>known),'[]'::jsonb),
  'players',coalesce((select jsonb_agg(case when f.seat=me.seat then jsonb_build_object('seat',f.seat,'name',p.hero->>'name','damage',f.damage,'down',f.down,'me',true)
    else f.view||p.hero||jsonb_build_object('id',me.match_id||':'||f.seat,'seat',f.seat,'x',f.x,'y',f.y,'down',f.down,'damage',f.damage,'messages',f.chat,'lost',f.seen<stamp-interval '4 seconds') end order by f.seat)
    from public.tm_arena_fighters f join public.tm_arena_players p on p.user_id=f.user_id and p.match_id=f.match_id where f.match_id=me.match_id),'[]'::jsonb));
end $sync$;
revoke all on function public.tm_arena_sync(text,jsonb) from public,anon;
grant execute on function public.tm_arena_sync(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;
select 'TM_ARENA_V8' as feature,has_function_privilege('authenticated','public.tm_arena_sync(text,jsonb)','execute') signed_in,has_function_privilege('anon','public.tm_arena_sync(text,jsonb)','execute') anonymous;
