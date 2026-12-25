const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const sql=fs.readFileSync(__dirname+'/supabase/tianmo-arena.sql','utf8');
test('競技場後台：組隊、配對滿 4 人、進場、離開與逾時',async()=>{
 const db=new (require('@electric-sql/pglite').PGlite)(),id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
 create function tm_economy_actor(text) returns uuid language sql as $$select auth.uid()$$;
 create table tm_player_rosters(user_id uuid,characters jsonb);`);
 for(let i=1;i<=9;i++)await db.exec(`insert into auth.users values('${id(i)}');insert into tm_player_rosters values('${id(i)}','[{"id":"c${i}","name":"P${i}","role":"騎士","gender":0},{"id":"d${i}","name":"Q${i}","role":"法師"}]')`);
 await db.exec(sql);const last=(await db.exec(sql)).at(-1).rows[0];assert.equal(last.signed_in,true);assert.equal(last.anonymous,false);
 const call=async(n,action,data={},c='c')=>{await db.exec(`set test.uid='${id(n)}'`);return (await db.query('select tm_arena($1,$2,$3) r',[c+n,action,JSON.stringify(data)])).rows[0].r;};
 const wipe=()=>db.exec('delete from tm_arena_players');
 let r=await call(1,'status');assert.equal(r.team,null);assert.equal(r.match,null);assert.deepEqual(r.members,[]);
 // 4 個單人：第 4 人報名時成立，4 人同一場、位置不同
 for(const n of [1,2,3]){r=await call(n,'queue');assert.equal(r.match,null);assert.equal(r.team.queued,true);}
 assert.equal(r.waiting,3);r=await call(4,'queue');assert.ok(r.match);assert.equal(r.members.length,4);assert.ok(r.match.startsIn>7000&&r.match.startsIn<=8000);
 const seats=[];for(const n of [1,2,3,4]){const s=await call(n,'status');assert.equal(s.match.id,r.match.id);seats.push(s.match.seat);assert.equal(s.members.find(m=>m.me).name,'P'+n);}
 assert.deepEqual(seats.sort(),[0,1,2,3]);assert.equal(JSON.stringify(r).includes(id(1)),false,'不外洩帳號編號');
 await assert.rejects(call(1,'enter'),/TM_ARENA_EARLY/);await assert.rejects(call(1,'create'),/TM_ARENA_BUSY/);
 await db.exec("update tm_arena_players set start_at=now()-interval '1 second'");
 for(const n of [1,2,3])assert.equal((await call(n,'enter')).match.entered,true);
 // 未進場 60 秒視為放棄；已進場的保留
 await db.exec("update tm_arena_players set start_at=now()-interval '61 seconds'");r=await call(1,'status');assert.equal(r.members.length,3);
 assert.equal((await call(4,'status')).match,null);await assert.rejects(call(4,'enter'),/TM_ARENA_GONE/);
 r=await call(1,'leave');assert.equal(r.match,null);assert.equal((await call(2,'status')).members.length,2);await wipe();
 // 房號組隊
 r=await call(1,'create');assert.match(r.team.code,/^\d{4}$/);const code=r.team.code;
 for(const bad of ['','12','abcd',null])await assert.rejects(call(2,'join',{code:bad}),/TM_ARENA_CODE/);
 await call(2,'join',{code});await call(2,'join',{code});r=await call(3,'join',{code});assert.equal(r.members.length,3);assert.equal(r.team.leader,false);
 await assert.rejects(call(2,'queue'),/TM_ARENA_LEADER/);await call(1,'queue');await assert.rejects(call(4,'join',{code}),/TM_ARENA_QUEUED/);
 // 3 人隊不會跟 2 人隊湊成 5 人；最早的 2 人隊先等，3+1 可成立
 const c5=(await call(5,'create')).team.code;await call(6,'join',{code:c5});r=await call(5,'queue');assert.equal(r.match,null);
 r=await call(7,'queue');assert.ok(r.match);assert.deepEqual(r.members.map(m=>m.name).sort(),['P1','P2','P3','P7']);
 assert.equal((await call(6,'status')).team.queued,true);
 // 2+1+1
 await call(8,'queue');r=await call(9,'queue');assert.deepEqual(r.members.map(m=>m.name).sort(),['P5','P6','P8','P9']);await wipe();
 // 滿 4 人不能再加入，隊長一開始就成立
 const c=(await call(1,'create')).team.code;for(const n of [2,3,4])await call(n,'join',{code:c});await assert.rejects(call(5,'join',{code:c}),/TM_ARENA_FULL/);
 assert.ok((await call(1,'queue')).match);await wipe();
 // 隊長離開由隊員接任並停止配對；取消配對
 const k=(await call(1,'create')).team.code;await call(2,'join',{code:k});await call(1,'queue');await call(1,'leave');
 r=await call(2,'status');assert.equal(r.team.leader,true);assert.equal(r.team.queued,false);await call(2,'queue');assert.equal((await call(2,'cancel')).team.queued,false);await wipe();
 // 沒有連線的人不列入配對，逾時清除；換角色視同離開
 for(const n of [1,2,3])await call(n,'queue');await db.exec(`update tm_arena_players set seen=now()-interval '20 seconds' where user_id='${id(1)}'`);
 assert.equal((await call(4,'queue')).match,null);assert.ok((await call(1,'status')).match);await wipe();
 await call(1,'queue');await db.exec("update tm_arena_players set seen=now()-interval '91 seconds'");assert.equal((await call(1,'status')).team,null);
 await call(1,'queue');assert.equal((await call(1,'status',{},'d')).team,null);
 await assert.rejects(call(1,'hack'),/TM_FORMAT/);
 }finally{await db.close();}
});

test('無限大賽後台：4 人同一批怪物、血量累加、仇恨、過關、倒下不復活與結束',async()=>{
 const db=new (require('@electric-sql/pglite').PGlite)(),id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0'),seq={};
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
 create function tm_economy_actor(text) returns uuid language sql as $$select auth.uid()$$;
 create table tm_player_rosters(user_id uuid,characters jsonb);`);
 for(let i=1;i<=5;i++)await db.exec(`insert into auth.users values('${id(i)}');insert into tm_player_rosters values('${id(i)}','[{"id":"c${i}","name":"P${i}","role":"騎士","gender":1}]')`);
 await db.exec(sql);
 const as=n=>db.exec(`set test.uid='${id(n)}'`),arena=async(n,a)=>{await as(n);return (await db.query('select tm_arena($1,$2) r',['c'+n,a])).rows[0].r;};
 const raw=async(n,data)=>{await as(n);return (await db.query('select tm_arena_sync($1,$2) r',['c'+n,JSON.stringify(data)])).rows[0].r;};
 const sync=(n,{p,...more}={})=>raw(n,{n:seq[n]=(seq[n]||0)+1,p:{x:33500+n,y:32738,look:{dir:'S'},pets:[],hp:50,max:100,...p},...more});
 for(const n of [1,2,3,4])await arena(n,'queue');
 await assert.rejects(sync(1),/TM_ARENA_GONE/);await db.exec("update tm_arena_players set start_at=now()-interval '1 second'");
 for(const n of [1,2,3,4])await arena(n,'enter');
 // 等 4 人到齊才倒數
 let r;for(const n of [1,2,3]){r=await sync(n);assert.equal(r.phase,'wait');}r=await sync(4);assert.equal(r.phase,'rest');assert.equal(r.players.length,4);
 assert.equal(JSON.stringify(r).includes(id(1)),false);assert.equal(r.players[0].gender,1);
 const skip=()=>db.exec("update tm_arena_matches set until_at=now()-interval '1 second'");
 await skip();r=await sync(1);assert.equal(r.phase,'fight');assert.equal(r.stage,1);assert.equal(r.mobs.length,40);assert.equal(new Set(r.mobs.map(m=>m[4]+','+m[5])).size,40);assert.ok(new Set(r.mobs.map(m=>m[1])).size>1);
 const same=await sync(2);assert.deepEqual(same.mobs.map(m=>m.slice(0,6)),r.mobs.map(m=>m.slice(0,6)));assert.ok(r.mobs.every(m=>m[7]!=null));
 // 傷害累加；同一序號重送不重複；舊關卡與不合理數字不算
 const [no,,hp]=r.mobs[0],seat={};for(const n of [1,2,3,4])seat[n]=(await sync(n)).seat;
 await sync(1,{s:1,h:[[no,100]]});r=await sync(2,{s:1,h:[[no,150]]});assert.equal(r.mobs[0][2],hp-250);assert.equal(r.mobs[0][7],seat[2]);
 r=await raw(2,{n:seq[2],s:1,p:{x:33502,y:32738},h:[[no,150]]});assert.equal(r.mobs[0][2],hp-250);
 for(const bad of [{s:0,h:[[no,50]]},{s:1,h:[[no,-5]]},{s:1,h:[[no,99999999]]}])assert.equal((await sync(3,bad)).mobs[0][2],hp-250);
 // 帶上次序號時只回傳有變動的怪物
 const rev=(await sync(4)).rev;await sync(1,{s:1,h:[[no,10]]});r=await sync(4,{r:rev});assert.deepEqual(r.mobs.map(m=>[m[0],m[2]]),[[no,hp-260]]);r=await sync(4,{r:r.rev});assert.equal(r.mobs.length,0);assert.equal((await sync(4,{r:1e9})).mobs.length,40);
 // 只有被追打的人能回報怪物位置，並廣播給其他人；減益共享
 await sync(1,{s:1,o:[[no,33500,32730,2,null]]});r=await sync(2,{s:1,o:[[no,33501,32731,3,[7,'attack',1,33502,32738]]],f:[[no,29,5000]]});
 r=await sync(3);assert.deepEqual(r.mobs[0].slice(4,7),[33501,32731,3]);assert.deepEqual(r.mobs[0][8],[7,'attack',1,33502,32738]);assert.ok(r.mobs[0][9][29]>4000);
 // 倒下就換人追
 r=await sync(2,{p:{down:true}});assert.notEqual(r.mobs[0][7],seat[2]);
 // 倒下後整場不能復活：回報站著也沒用，傷害、減益、補血都無效
 {const before=(await sync(3)).mobs[0],mine=r.players.find(p=>p.me).damage;assert.equal(r.players.find(p=>p.me).down,true);
  r=await sync(2,{s:1,h:[[no,50]],f:[[no,57,5000]],q:[[seat[3],'heal',5,1]]});assert.equal(r.players.find(p=>p.me).down,true);assert.equal(r.players.find(p=>p.me).damage,mine);assert.equal(r.mobs[0][2],before[2]);assert.equal(r.mobs[0][9]?.[57],undefined);assert.notEqual(r.mobs[0][7],seat[2]);assert.deepEqual((await sync(3)).mail,[]);}
 // 聊天與位置
 await sync(4,{p:{say:'集火'}});r=await sync(1);assert.equal(r.players.find(p=>p.name==='P4').messages[0].text,'集火');assert.equal(r.players.find(p=>p.name==='P2').down,true);
 // 玩家互動：補血與攻擊送到對方，收到回報後清除；重送、自己、太遠、倒下、超額都無效
 r=await sync(1,{q:[[seat[3],'heal',80,49],[seat[3],'hit',30,0],[seat[1],'heal',9,0],[seat[2],'hit',9,0],[seat[3],'heal',2001,0],[seat[3],'hit',20001,0],[seat[3],'hack',5,0],[seat[3],'hit',-5,0]]});
 r=await raw(1,{n:seq[1],p:{x:33501,y:32738},q:[[seat[3],'heal',80,49]]});assert.deepEqual(r.mail,[]);
 r=await sync(3);assert.deepEqual(r.mail,[[1,seat[1],'heal',80,49],[2,seat[1],'hit',30,0]]);assert.deepEqual((await sync(3,{k:1})).mail.map(m=>m[0]),[2]);assert.deepEqual((await sync(3,{k:2})).mail,[]);
 assert.deepEqual((await sync(2,{p:{down:true}})).mail,[],'倒下的人不能被補或被打');await sync(2,{p:{down:true},q:[[seat[3],'hit',5,0]]});assert.deepEqual((await sync(3,{k:2})).mail,[],'倒下的人不能出手');
 await sync(3,{k:2,p:{x:33519,y:32748}});await sync(4,{p:{x:33491,y:32721},q:[[seat[3],'hit',5,0]]});assert.deepEqual((await sync(3,{k:2})).mail,[],'距離太遠');await sync(4);
 for(let i=0;i<4;i++)await sync(1,{q:Array.from({length:30},()=>[seat[3],'heal',1,1])});r=await sync(3,{k:2});assert.equal(r.mail.length,60);assert.equal(r.mail.at(-1)[0],98);await sync(3,{k:98});
 await sync(3,{p:{ac:-140,mr:90,lv:70}});{const p=(await sync(1)).players.find(x=>x.name==='P3');assert.deepEqual([p.ac,p.mr,p.lv],[-140,90,70]);}
 // 全部擊倒 → 記錄 → 下一關；第 4 關是 BOSS，第 5 關血量提高；過關後倒下的人仍倒下
 const clear=async()=>{r=await sync(1);return sync(1,{s:r.stage,h:r.mobs.map(m=>[m[0],m[2]])});};
 r=await clear();assert.equal(r.phase,'rest');await sync(1,{q:[[seat[3],'hit',9,0],[seat[3],'heal',9,1]]});assert.deepEqual((await sync(3,{k:98})).mail.map(m=>m[2]),['heal'],'休息時間只能補血');await sync(3,{k:999});assert.equal(r.best,1);assert.equal(r.players.find(p=>p.me).damage>0,true);
 for(const stage of [2,3,4]){await skip();r=await sync(1);assert.equal(r.stage,stage);if(stage<4)await clear();}
 assert.equal(r.mobs.length,1);assert.equal(r.mobs[0][1],45583);await clear();await skip();r=await sync(1);assert.equal(r.stage,5);assert.equal((await sync(2)).players.find(p=>p.me).down,true);assert.equal(r.mobs.length,40);assert.ok(r.mobs.every(m=>m[2]>=832));
 // 回傳這一關已打時間與整場剩餘時間
 await db.exec("update tm_arena_matches set until_at=now()-interval '10 minutes'");r=await sync(1);assert.equal(r.phase,'fight');assert.equal(r.stage,5);assert.ok(r.spent>=600000);assert.ok(r.limit>1700000&&r.limit<=1800000);assert.equal(r.timeup,false);assert.equal(r.cleared,4);
 // 時間到：戰鬥中與休息中都會結束，通過關數正確；期限只在第 1 關設定一次
 const end=(await db.query('select ends_at e from tm_arena_matches')).rows[0].e,late=()=>db.exec("update tm_arena_matches set ends_at=now()-interval '1 second'"),back=(phase)=>db.query('update tm_arena_matches set ends_at=$1,phase=$2,until_at=now()',[end,phase]);
 await late();r=await sync(1);assert.equal(r.phase,'end');assert.equal(r.timeup,true);assert.equal(r.cleared,4);assert.equal(r.limit,null);assert.ok(r.left>14000&&r.left<=15000);assert.equal((await sync(3)).timeup,true);
 await back('fight');r=await clear();assert.equal(r.phase,'rest');assert.ok(r.limit>1700000);await late();r=await sync(1);assert.equal(r.phase,'end');assert.equal(r.cleared,5,'休息時結束，剛過的關要算');
 await back('rest');r=await sync(1);assert.equal(r.stage,6);assert.ok(r.limit<=1800000);assert.equal(+(await db.query('select ends_at e from tm_arena_matches')).rows[0].e,+end);
 // 離開的人立即移除；剩下的人全倒 → 結束
 await arena(4,'leave');await assert.rejects(sync(4),/TM_ARENA_GONE/);r=await sync(1);assert.equal(r.players.length,3);
 for(const n of [1,2])assert.equal((await sync(n,{p:{down:true}})).phase,'fight');r=await sync(3,{p:{down:true}});assert.equal(r.phase,'end');assert.equal(r.timeup,false);assert.equal(r.cleared,5);assert.equal(r.best,5);
 await assert.rejects(sync(5),/TM_ARENA_GONE/);await assert.rejects(raw(1,{n:1}),/TM_FORMAT/);
 // 每日一次：開打才扣；打過的人不能再報名，隔天重置；沒開打的人不受影響
 await db.exec('delete from tm_arena_players;delete from tm_arena_matches;delete from tm_arena_days');for(const n of [1,2,3,4])seq[n]=0;
 for(const n of [1,2,3,4])assert.equal((await arena(n,'queue')).daily.used,0);await db.exec("update tm_arena_players set start_at=now()-interval '1 second'");
 for(const n of [1,2,3,4])await arena(n,'enter');for(const n of [1,2,3])await sync(n);const days=async()=>(await db.query('select count(*)::int n from tm_arena_days')).rows[0].n;
 await skip();await sync(1);assert.equal(await days(),0,'等待與倒數不扣');await skip();r=await sync(1);assert.equal(r.stage,1);assert.equal(await days(),3);
 await sync(4);assert.equal(await days(),4,'晚到的人到場才扣');
 // 跨日仍在同一場：重連與下一關都不會扣到新的一天
 await db.exec('update tm_arena_days set day=day-1');await sync(1);await clear();await skip();r=await sync(2);assert.equal(r.stage,2);assert.equal((await arena(1,'status')).daily.used,0);
 await db.exec('update tm_arena_days set day=day+1');r=await arena(1,'leave');assert.deepEqual(r.daily,{limit:1,used:1});
 for(const a of ['queue','create'])await assert.rejects(arena(1,a),/TM_ARENA_DAILY/);const room=(await arena(5,'create')).team.code;await as(1);
 await assert.rejects(db.query("select tm_arena('c1','join',$1)",[JSON.stringify({code:room})]),/TM_ARENA_DAILY/);assert.equal((await arena(2,'status')).match.entered,true);
 await db.exec('update tm_arena_days set day=day-1');assert.equal((await arena(1,'queue')).team.queued,true);
 await db.exec('delete from tm_arena_players;delete from tm_arena_matches');for(const n of [1,2,3,4])await arena(n,'queue');await db.exec("update tm_arena_players set start_at=now()-interval '1 second'");for(const n of [1,2,3,4])await arena(n,'enter');await sync(1,{});
 // 每關都比前一關強（同一種怪的血量）
 {const g=(await db.query('select match_id m from tm_arena_matches')).rows[0].m,of=async s=>{await db.query('select tm_arena_spawn($1,$2)',[g,s]);return new Map((await db.query('select npc,hp from tm_arena_mobs')).rows.map(x=>[x.npc,Number(x.hp)]));};
 const a=await of(1),b=await of(5);for(const [npc,v]of a)if(b.has(npc))assert.equal(b.get(npc),Math.floor(v*1.3+1e-6));const c=await of(2);if(c.has(45284))assert.equal(c.get(45284),Math.floor(2240*1.3**.25));}
 // 第 200 關血量不溢位
 const m=(await db.query('select match_id m from tm_arena_matches')).rows[0].m;for(const s of [24,199,200,2000]){await db.query('select tm_arena_spawn($1,$2)',[m,s]);assert.ok((await db.query('select min(hp) h from tm_arena_mobs')).rows[0].h>0);}
 }finally{await db.close();}
});
