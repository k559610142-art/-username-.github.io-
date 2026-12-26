// 需要 @electric-sql/pglite
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/supabase/'+f,'utf8'),id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
async function start(){
 const db=new (require('@electric-sql/pglite').PGlite)(),seq={};
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
 create function tm_economy_actor(text) returns uuid language sql as $$select auth.uid()$$;
 create function tm_require_gm() returns uuid language plpgsql as $$begin if auth.uid()<>'${id(99)}' then raise exception 'TM_GM_REQUIRED'; end if;return auth.uid();end$$;
 create table tm_player_rosters(user_id uuid,characters jsonb);
 create table tm_merc_points(user_id uuid,character_id text,points bigint not null default 0,primary key(user_id,character_id));insert into auth.users values('${id(99)}');
 create table tm_gm_actions(request_id uuid primary key,operator_id uuid not null,kind text not null,payload jsonb not null,result jsonb,created_at timestamptz not null default now());
 create table tm_gm_warehouse_deliveries(request_id uuid not null references tm_gm_actions(request_id),user_id uuid not null references auth.users(id) on delete cascade,item_key text not null,quantity integer not null check(quantity>0),delivered boolean not null default false,primary key(request_id,user_id));
 create table tm_beta_account_assets(user_id uuid primary key,snapshot jsonb,revision bigint not null default 1,updated_at timestamptz);`);
 await db.exec(read('tianmo-gm-items.sql'));await db.exec(read('tianmo-gm-inbox.sql'));
 for(let i=1;i<=22;i++)await db.exec(`insert into auth.users values('${id(i)}');insert into tm_player_rosters values('${id(i)}','[{"id":"c${i}","name":"P${i}","role":"騎士","gender":1}]')`);
 await db.exec(read('tianmo-arena.sql'));await db.exec(read('tianmo-world-boss.sql'));const last=(await db.exec(read('tianmo-world-boss.sql'))).at(-1).rows[0];
 const as=n=>db.exec(`set test.uid='${id(n)}'`),one=async(q,a)=>(await db.query(q,a)).rows[0].r;
 const gm=async(action,s,rev,n=99)=>{await as(n);const cur=rev??(await one('select revision r from tm_world_boss'));return one('select tm_gm_world_boss($1,$2,$3) r',[action,cur,s?JSON.stringify(s):null]);};
 const world=async(n,a)=>{await as(n);return one('select tm_world_boss($1,$2) r',['c'+n,a]);};
 const raw=async(n,d)=>{await as(n);return one('select tm_world_sync($1,$2) r',['c'+n,JSON.stringify(d)]);};
 const sync=(n,{p,...more}={})=>raw(n,{n:seq[n]=(seq[n]||0)+1,s:1,p:{x:33500,y:32738,look:{},pets:[],hp:5,max:9,...p},...more});
 const flush=()=>db.exec("update tm_world_rooms set pool_at=now()-interval '2 seconds'");
 return {db,last,as,one,gm,world,raw,sync,flush,seq};
}
const base={npc:45583,hp:1000,power:1.5,minionNpc:45161,minionCount:3,minionHp:50,minutes:10,daily:1,points:50,startsAt:'',endsAt:''};
test('GM 設定：權限、範圍、版本衝突、開放、排程與關閉',async()=>{
 const s=await start(),{gm,world,db}=s;try{
 assert.equal(s.last.signed_in,true);assert.equal(s.last.anonymous,false);
 await assert.rejects(gm('open',base,0,1),/TM_GM_REQUIRED/);assert.equal((await world(1,'status')).state,'none');await assert.rejects(world(1,'enter'),/TM_WORLD_CLOSED/);
 for(const bad of [{hp:0},{hp:1.5},{hp:null},{power:0},{power:21},{minionCount:41},{minionNpc:0},{minutes:1441},{minutes:0},{minutes:90.5},{daily:0},{points:-1},{points:10001},{npc:'x'}])await assert.rejects(gm('save',{...base,...bad}),/TM_FORMAT/,JSON.stringify(bad));
 await assert.rejects(gm('open',{...base,endsAt:new Date(Date.now()-1e6).toISOString()}),/TM_WORLD_TIME/);
 let r=await gm('save',base);assert.equal(r.state,'none');assert.equal(r.settings.power,1.5);await assert.rejects(gm('save',base,r.revision-1),/TM_WORLD_CONFLICT/);await assert.rejects(gm('close'),/TM_WORLD_IDLE/);
 r=await gm('open',{...base,startsAt:new Date(Date.now()+36e5).toISOString()});assert.equal(r.state,'soon');r=await world(1,'status');assert.ok(r.startsIn>35e5);await assert.rejects(world(1,'enter'),/TM_WORLD_CLOSED/);
 await assert.rejects(gm('open',base),/TM_WORLD_ACTIVE/);await db.exec("update tm_world_boss set starts_at=now()-interval '1 second'");assert.equal((await world(1,'status')).state,'open');
 // 進行中改設定，不影響這一場
 r=await gm('save',{...base,hp:77777});assert.equal(r.max,1000);assert.equal(r.live.hp,1000);
 r=await gm('close');assert.equal(r.state,'ended');assert.equal((await db.query('select count(*)::int n from tm_merc_points')).rows[0].n,0);
 r=await gm('open',base);await db.exec("update tm_world_boss set ends_at=now()-interval '1 second'");assert.equal((await world(1,'status')).state,'ended');
 }finally{await db.close();}
});
test('單人進場、20 人一個空間、全服共用血量、只發一次獎品',async()=>{
 const s=await start(),{gm,world,sync,raw,flush,db,seq}=s;try{
 await gm('open',base);let r;const rooms=[];
 const order=[...Array(10)].map((_,i)=>i+1).concat([...Array(10)].map((_,i)=>i+13),11,12);for(const n of order){r=await world(n,'enter');rooms.push(r.room);}
 assert.equal(new Set(rooms.slice(0,20).map(x=>x.id)).size,1);assert.deepEqual(rooms.slice(0,20).map(x=>x.seat).sort((a,b)=>a-b),[...Array(20).keys()]);assert.notEqual(rooms[20].id,rooms[0].id);assert.equal(rooms[21].id,rooms[20].id);
 assert.equal(r.daily.used,0,'第一次同步才扣');
 r=await sync(1);assert.equal(r.phase,'fight');assert.equal(r.mobs.length,4);assert.equal(r.mobs[0][1],45583);assert.equal(r.mobs[0][3],1000);assert.equal(r.power,1.5);assert.equal(r.players.length,20);assert.ok(r.left>59e4);assert.equal(JSON.stringify(r).includes(id(1)),false);assert.equal(r.mobs[0][7]!=null,true);
 assert.equal((await world(1,'status')).daily.used,1);
 // 同空間立即看到；另一空間在合併後看到
 await sync(1,{h:[[1,200]]});r=await sync(2);assert.equal(r.mobs[0][2],800);await flush();await sync(1);await flush();r=await sync(11);assert.equal(r.mobs[0][2],800);
 r=await raw(1,{n:seq[1]-1,s:1,p:{x:1,y:1},h:[[1,200]]});assert.equal(r.players.find(p=>p.me).damage,200,'重送不重複');
 for(const bad of [-5,99999999])await sync(2,{h:[[1,bad]]});assert.equal((await sync(2)).players.find(p=>p.me).damage,0);
 // 玩家互動：同空間可補血與攻擊，另一空間收不到，不影響傷害排行
 {const a=(await sync(1)).seat,b=(await sync(2)).seat;await sync(1,{q:[[b,'heal',80,49],[b,'hit',30,0],[a,'heal',5,0]]});r=await sync(2);assert.deepEqual(r.mail,[[1,a,'heal',80,49],[2,a,'hit',30,0]]);assert.deepEqual((await sync(2,{k:2})).mail,[]);assert.deepEqual((await sync(11)).mail,[]);assert.equal((await sync(1)).players.find(p=>p.me).damage,200);}
 // 自動組隊：補血不限距離，攻擊仍限 20 格
 {const a=(await sync(1)).seat,far={p:{x:33519,y:32748}},b=(await sync(2,far)).seat;await sync(1,{p:{x:33491,y:32721},q:[[b,'heal',70,164],[b,'hit',30,0]]});r=await sync(2,{...far,k:2});assert.deepEqual(r.mail,[[3,a,'heal',70,164]]);await sync(2,{k:3});await sync(1);}
 // 小怪各空間分開，傷害不計入排行；30 秒後換編號補滿
 r=await sync(3,{h:[[2,50]]});assert.equal(r.alive.length,3);assert.equal(r.players.find(p=>p.me).damage,0);assert.equal((await sync(11)).alive.length,4);
 await db.exec("update tm_world_mobs set died_at=now()-interval '31 seconds' where hp=0");r=await sync(3);assert.deepEqual(r.alive.sort((a,b)=>a-b),[1,3,4,5]);
 // 最後的座位 19 也能累積仇恨
 const last=await sync(22);assert.equal(last.seat,19);await db.exec('begin');await sync(22,{h:[[1,290]]});r=await sync(22);assert.equal(r.mobs.find(m=>m[0]===1)[7],19);await db.exec('rollback');seq[22]-=2;
 const ten=(await sync(10,{h:[[1,300]]}));assert.equal(ten.seat,9);r=await sync(10);assert.equal(r.mobs.find(m=>m[0]===1)[7],9);await sync(10,{o:[[1,33505,32735,3,[7,'attack',1,33502,32738]]]});r=await sync(1);assert.deepEqual(r.mobs.find(m=>m[0]===1).slice(4,7),[33505,32735,3]);
 await flush();await sync(1);await flush();assert.equal((await sync(11)).mobs[0][2],500);
 // 離場的人也拿得到；沒打過的人沒有
 await world(1,'leave');await assert.rejects(sync(1),/TM_ARENA_GONE/);
 r=await sync(11,{h:[[1,500]]});assert.equal(r.phase,'end');assert.equal(r.reason,'killed');assert.equal(r.paid,50);assert.equal(r.mobs.find(m=>m[0]===1)[2],0);assert.equal(r.fighters,3);assert.deepEqual(r.rank.map(x=>x.damage),[500,300,200]);
 await flush();r=await sync(10);assert.equal(r.reason,'killed');assert.equal(r.paid,50);assert.equal((await sync(2)).paid,0);await sync(11,{h:[[1,500]]});await flush();await sync(11);
 const pts=(await db.query('select character_id c,points::int p from tm_merc_points order by 1')).rows;assert.deepEqual(pts,[{c:'c1',p:50},{c:'c10',p:50},{c:'c11',p:50}]);
 r=await world(1,'status');assert.equal(r.state,'killed');assert.equal(r.mine.paid,50);await assert.rejects(world(1,'enter'),/TM_WORLD_CLOSED/);
 // 新的一場：舊空間失效，次數已用完
 await gm('open',base);await assert.rejects(sync(2),/TM_ARENA_GONE/);await assert.rejects(world(1,'enter'),/TM_WORLD_DAILY/);assert.equal((await world(4,'enter')).hp,1000);
 }finally{await db.close();}
});
test('每日次數、時間到、斷線接續、無限大戰互斥與高血量',async()=>{
 const s=await start(),{gm,world,sync,as,one,flush,db}=s;try{
 await gm('open',{...base,hp:1e12,minionNpc:0,minionCount:0,daily:2});
 await as(1);await one("select tm_arena('c1','create') r");await assert.rejects(world(1,'enter'),/TM_WORLD_TEAM/);await as(1);await one("select tm_arena('c1','leave') r");
 await world(1,'enter');let r=await sync(1,{h:[[1,20000000]]});assert.equal(r.alive.length,1);assert.equal(r.mobs[0][2],1e12-2e7);
 // 離開後接續剩餘時間，不多扣次數，傷害保留
 await world(1,'leave');r=await world(1,'status');assert.equal(r.resume,true);assert.equal(r.daily.used,1);await world(1,'enter');r=await sync(1);assert.ok(r.left<6e5);assert.equal(r.players[0].damage,2e7);assert.equal((await world(1,'status')).daily.used,1);
 // 個人時間到
 await db.exec("update tm_world_fighters set until_at=now();update tm_world_days set until_at=now()");r=await sync(1,{h:[[1,500]]});assert.equal(r.phase,'end');assert.equal(r.reason,'time');assert.ok(r.left>14000&&r.left<=15000);assert.equal(r.players[0].damage,2e7);
 await world(1,'leave');await world(1,'enter');await sync(1);assert.equal((await world(1,'status')).daily.used,2);await world(1,'leave');await db.exec("update tm_world_days set until_at=now()");await assert.rejects(world(1,'enter'),/TM_WORLD_DAILY/);
 await db.exec('update tm_world_days set day=day-1');assert.ok((await world(1,'enter')).room);
 // 斷線 60 秒移除；GM 關閉後離場
 await world(2,'enter');await sync(2);await sync(1);await db.exec(`update tm_world_fighters set seen=now()-interval '61 seconds' where character_id='c1'`);r=await sync(2);assert.equal(r.players.length,1);
 await gm('close');await flush();r=await sync(2);assert.equal(r.reason,'closed');assert.equal(r.paid,0);
 await assert.rejects(world(1,'hack'),/TM_FORMAT/);
 }finally{await db.close();}
});
test('執行過 10 人版 SQL 的資料庫可重跑升級為 20 人',async()=>{
 const s=await start(),{gm,world,sync,db}=s;try{
 await gm('open',base);await world(1,'enter');await sync(1);
 await db.exec("alter table tm_world_fighters drop constraint tm_world_fighters_seat_check;alter table tm_world_fighters add constraint tm_world_fighters_seat_check check(seat between 0 and 9);alter table tm_world_mobs alter column threat set default '{0,0,0,0,0,0,0,0,0,0}';update tm_world_mobs set threat='{5,0,0,0,0,0,0,0,0,0}'");
 await db.exec(read('tianmo-world-boss.sql'));
 assert.equal((await db.query('select min(cardinality(threat)) n,max(threat[1])::int t from tm_world_mobs')).rows[0].n,20);
 const seats=[];for(let n=2;n<=21;n++)seats.push((await world(n,'enter')).room);assert.equal(new Set(seats.slice(0,19).map(r=>r.id)).size,1);assert.equal(seats[18].seat,19);assert.notEqual(seats[19].id,seats[0].id);
 }finally{await db.close();}
});
test('名次與參戰獎勵：驗證、寄信、加發點數、只發一次、可領到背包',async()=>{
 const s=await start(),{gm,world,sync,flush,db,as,one}=s;try{
 const prize={all:[['raffle_tickets',2]],tiers:[{from:2,to:3,points:30,items:[['etcitem:990203',5]]},{from:1,to:1,points:100,items:[['diamonds',500],['weapon:1',1]]}]};
 for(const bad of [{all:[['etcitem:999999999',1]]},{all:[['weapon:1',11]]},{all:[['diamonds',0]]},{all:[['diamonds',1],['diamonds',2]]},{all:Array(6).fill(['diamonds',1])},{all:{}},{tiers:[{from:3,to:1,points:0,items:[]}]},{tiers:[{from:1,to:1,points:-1,items:[]}]},[]])
  await assert.rejects(gm('save',{...base,prize:bad}),/TM_WORLD_PRIZE/,JSON.stringify(bad));
 await assert.rejects(gm('save',{...base,prize:{tiers:[{from:1,to:3,points:0,items:[]},{from:3,to:5,points:0,items:[]}]}}),/TM_WORLD_PRIZE_RANK/);
 let r=await gm('save',base);assert.deepEqual(r.settings.prize,{all:[],tiers:[]});
 r=await gm('open',{...base,prize});assert.deepEqual(r.live.prize.tiers.map(t=>t.from),[1,2]);assert.deepEqual(r.live.prize.all,[['etcitem:990105',2]]);
 for(const n of [1,2,3,4,5]){await world(n,'enter');await sync(n);}
 assert.deepEqual((await world(1,'status')).prize,r.live.prize);
 for(const [n,d]of [[1,100],[2,300],[3,200],[4,50]])await sync(n,{h:[[1,d]]});
 await flush();await sync(4,{h:[[1,400]]}); // 4 號最後一擊後共 450，拿第 1
 const rows=(await db.query('select user_id,paid,place,gifts from tm_world_damage order by place')).rows;
 assert.deepEqual(rows.map(x=>[Number(x.user_id.slice(-2)),x.paid,x.place]),[[4,150,1],[2,80,2],[3,80,3],[1,50,4]]);
 assert.deepEqual(rows[0].gifts,[['etcitem:990105',2],['diamonds',500],['weapon:1',1]]);assert.deepEqual(rows[3].gifts,[['etcitem:990105',2]]);
 const count=async()=>(await db.query('select count(*)::int n,sum(quantity)::int q from tm_gm_warehouse_deliveries')).rows[0];assert.deepEqual(await count(),{n:8,q:4*2+501+2*5});
 // 重跑發獎與後續同步都不會重複
 await db.exec("select tm_world_award(round,live,changed_by) from tm_world_boss");for(const n of [1,2,3]){await flush();await sync(n);}
 assert.equal((await count()).n,8);assert.equal(Number((await db.query('select sum(points) p from tm_merc_points')).rows[0].p),360);
 r=await world(4,'status');assert.equal(r.mine.place,1);assert.equal(r.mine.paid,150);assert.equal(r.mine.gifts.length,3);assert.equal(r.rank[0].name,'P4');
 await as(4);const mail=await one('select tm_get_gm_inbox() r');assert.equal(mail.length,3);assert.ok(mail.every(m=>m.claimable));assert.ok(mail.some(m=>m.reason==='世界 BOSS 第 1 名獎勵'));
 await db.exec(`insert into tm_beta_account_assets values('${id(4)}','{"characters":{"c4":{"inventory":[],"diamonds":7}}}',1,now())`);
 let rev=1;for(const m of mail){const got=await one('select tm_claim_gm_inbox_message($1,$2,$3) r',['c4',m.id,rev]);rev=got.assetsRevision;assert.equal(got.remaining,'0');assert.equal((await one('select tm_claim_gm_inbox_message($1,$2,$3) r',['c4',m.id,rev])).alreadyClaimed,true);}
 const bag=(await one(`select snapshot r from tm_beta_account_assets where user_id='${id(4)}'`)).characters.c4;assert.equal(bag.diamonds,507);assert.deepEqual(bag.inventory.map(i=>[i.key,i.count]).sort(),[['etcitem:990105',2],['weapon:1',1]]);
 await as(5);assert.deepEqual(await one('select tm_get_gm_inbox() r'),[]); // 沒打到 BOSS 的人沒有獎勵
 // 一般玩家不能直接呼叫發獎；關閉不發獎；沒設定 prize 的舊場次照常
 assert.equal((await db.query("select has_function_privilege('authenticated','tm_world_award(uuid,jsonb,uuid)','execute') a")).rows[0].a,false);
 }finally{await db.close();}
});
test('每次可打時間可延長到 24 小時，中途離開再進場接續剩餘時間',async()=>{
 const s=await start(),{gm,world,sync,db}=s;try{
 await gm('open',{...base,minutes:1440});await world(1,'enter');let r=await sync(1);assert.equal(r.phase,'fight');assert.ok(r.left>1439*6e4&&r.left<=1440*6e4,String(r.left));
 await db.exec("update tm_world_fighters set until_at=until_at-interval '23 hours';update tm_world_days set until_at=until_at-interval '23 hours'");
 r=await sync(1);assert.equal(r.phase,'fight');assert.ok(r.left>59*6e4&&r.left<=60*6e4);
 await world(1,'leave');await world(1,'enter');r=await sync(1);assert.ok(r.left<=60*6e4);assert.equal((await world(1,'status')).daily.used,1);
 }finally{await db.close();}
});
