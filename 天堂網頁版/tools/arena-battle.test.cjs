const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,'data',f),'utf8');
function start(){
 let clock=1000,tick;const sentLog=[],killed=[],awards=[];
 const node=()=>({dataset:{},append(){},replaceChildren(){},setAttribute(){},addEventListener(){},showModal(){},close(){},remove(){},style:{setProperty(){}},hidden:false,firstChild:{}});
 const npc={name:'測試怪',gfx:1,hp:100,mp:0,walk:600,attack:1000,exp:9,skills:[]};
 const g={document:{createElement:node,querySelector:node,addEventListener(){},hidden:false},performance:{now:()=>clock},movementTime:()=>clock,setInterval:f=>{tick=f;},setTimeout,sceneStarted:true,
  INTERFACE_CATALOG:{items:[]},worldX:33500,worldY:32738,hp:50,maxHp:100,islandMonsterTemplates:{7:npc},islandMonsterFrames:{1:{}},CharacterActions:{dead:false,revive(){this.dead=false;return true;}},CombatSound:{monsterAttack(){}},IslandCombat:{clearShot:()=>true},IslandNpcAi:{updateRevive(){}},
  IslandMonsters:{addArena:(spawn,x,y)=>({spawn,x,y,hp:spawn.npc.hp,heading:4,step:null}),removeAlly(){},killArena:m=>{m.hp=0;killed.push(m.spawn.arena.no);},playEffect(){}},
  PlayerProgression:{roll:()=>({experience:9,loot:['道具']}),award:m=>awards.push(m.reward)},Colosseum:{battle:{id:'m',seat:0,character:'a'},quit(){},refresh(){}},
  row:[101,7,1000,1000,33505,32730,4,0,null,null],phase:'fight',stage:1,fail:false,
  TmCloud:{arenaSync:async d=>{sentLog.push(structuredClone(d));if(g.fail)throw Error('網路');return structuredClone({n:d.n,rev:5,stage:g.stage,phase:g.phase,left:9000,seat:0,best:0,mobs:[g.row],players:[{seat:0,name:'A',me:true,damage:0}]});}}};
 g.window=g;vm.createContext(g);vm.runInContext('Math.random=()=>roll',Object.assign(g,{roll:.5}));vm.runInContext(read('arena-battle.js'),g);
 return {g,sentLog,killed,awards,run:async(ms=400,n=1)=>{for(let i=0;i<n;i++){clock+=ms;tick();await new Promise(r=>setTimeout(r));}}};
}
test('傷害送後台；失敗用同一序號重送；死亡與經驗只看後台',async()=>{
 const s=start(),{g}=s;await s.run();const mob=g.ArenaBattle.mobs[0];assert.equal(mob.hp,1000);
 g.ArenaBattle.hit(mob,300);g.ArenaBattle.hit(mob,99999);assert.equal(mob.hp,1,'本機不會自行判定死亡');
 g.fail=true;await s.run();const first=s.sentLog.at(-1);assert.deepEqual(first.h,[[101,100299]]);
 g.ArenaBattle.hit(mob,5);g.fail=false;await s.run(1100);const again=s.sentLog.at(-1);assert.equal(again.n,first.n);assert.deepEqual(again.h,first.h);
 await s.run();assert.ok(s.sentLog.at(-1).n>first.n);assert.deepEqual(s.sentLog.at(-1).h,[[101,5]]);assert.equal(s.killed.length,0);
 g.row=[101,7,0,1000,33505,32730,4,0,null,null];await s.run();assert.deepEqual(s.killed,[101]);assert.equal(s.awards.length,1);assert.equal(s.awards[0].experience,9);assert.equal(s.awards[0].loot.length,0);
});
test('無限大戰掉落表：小怪看機率、BOSS 必得四種，倒下與世界 BOSS 沒有，背包滿仍給經驗',async()=>{
 const kill=async({no=101,roll=.5,down=false,world=false,full=null}={})=>{
  const s=start(),{g}=s,sync=g.TmCloud.arenaSync,got=[];g.roll=roll;g.row=[no,7,1000,1000,33505,32730,4,0,null,null];g.stage=Math.floor(no/100);g.OwnedInventory={items:(full||[]).map(key=>({key}))};
  if(world){g.Colosseum.battle.world=true;g.IslandMonsters.preload=()=>{};g.TmCloud.worldSync=async(...a)=>({...await sync(...a),world:true,power:1});}
  g.PlayerProgression.award=m=>{if(full&&m.reward.loot.some(r=>!full.includes(r.key)))return false;got.push([m.reward.experience,...m.reward.loot.map(r=>r.key.slice(8)+'x'+r.count)].join());return true;};
  await s.run();assert.equal(g.ArenaBattle.mobs.length,1);g.CharacterActions.dead=down;g.row=[no,7,0,1000,33505,32730,4,0,null,null];await s.run(400,2);assert.deepEqual(s.killed,[no]);return got;
 };
 assert.deepEqual(await kill(),['9']);assert.deepEqual(await kill({roll:.03}),['9,39287x1']);assert.deepEqual(await kill({roll:.02}),['9,990911x1,39287x1,60219x1']);
 assert.deepEqual(await kill({no:540,roll:.001}),['9,990911x1,990912x1,39287x1,60219x1,40074x1,40087x1']);
 for(const no of [401,801,2401])assert.deepEqual(await kill({no}),['9,990913x1,40308x150000,39287x30,60219x4']);
 assert.deepEqual(await kill({no:401,roll:.001}),['9,990913x1,40308x100100,39287x20,60219x3,40074x1,40087x1,990203x1,990105x1']);
 assert.deepEqual(await kill({no:401,roll:.9999}),['9,990913x1,40308x199990,39287x40,60219x5']);
 assert.deepEqual(await kill({no:401,down:true}),[]);assert.deepEqual(await kill({no:401,full:[]}),['9']);
 assert.deepEqual(await kill({no:401,full:['etcitem:40308','etcitem:39287']}),['9,40308x150000,39287x30']);
 assert.deepEqual(await kill({no:1,roll:0,world:true}),['9']);
});
test('自己負責的怪物跑 AI 並回報；別人負責的只跟隨位置',async()=>{
 const s=start(),{g}=s;await s.run();const mob=g.ArenaBattle.mobs[0];let thinks=0;
 g.ArenaBattle.advance(mob,2000,m=>{thinks++;m.x=33504;m.action={clip:'attack',order:2};});assert.equal(thinks,1);await s.run();
 const o=s.sentLog.at(-1).o[0];assert.deepEqual(o.slice(0,4),[101,33504,32730,4]);assert.equal(o[4][1],'attack');assert.equal(o[4][2],2);
 g.row=[101,7,1000,1000,33507,32730,2,3,null,null];await s.run();g.ArenaBattle.advance(mob,3000,()=>{thinks++;});assert.equal(thinks,1);assert.equal(mob.step.x,33505);
});
test('怪物不重疊：被佔住就繞到空位，四周站滿就等待',async()=>{
 const s=start(),{g}=s,dirs=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];await s.run();const A=g.ArenaBattle,mob=A.mobs[0];mob.nav={};
 assert.equal(A.taken(mob,mob.x,mob.y),false,'自己不算');assert.equal(A.taken({},mob.x,mob.y),true);
 const ways=A.detours(mob,mob.x+2,mob.y,dirs);assert.equal(ways[0],2);assert.ok(!ways.includes(6));
 mob.step={x:mob.x+1,y:mob.y};assert.equal(A.taken({},mob.x,mob.y),false,'正要離開的格子可進入');assert.equal(A.taken({},mob.x+1,mob.y),true);
});
test('無限大戰倒下後過關也不復活，後台記得倒下就直接倒地；怪物程式都經過同步',async()=>{
 const s=start(),{g}=s;await s.run();g.CharacterActions.dead=true;assert.equal(g.ArenaBattle.hit(g.ArenaBattle.mobs[0],5),false);await s.run();assert.equal(g.CharacterActions.dead,true);
 g.phase='rest';await s.run(400,2);assert.equal(g.CharacterActions.dead,true,'過關不復活');g.stage=2;g.phase='fight';await s.run(400,2);assert.equal(g.CharacterActions.dead,true);
 {const w=start(),q=w.g,sync=q.TmCloud.arenaSync;let down=true;q.CharacterActions.fall=function(){if(this.dead)return false;return this.dead=true;};q.TmCloud.arenaSync=async d=>{const r=await sync(d);r.players[0].down=down;return r;};
  await w.run();assert.equal(q.CharacterActions.dead,true,'重新登入仍是倒下');q.ArenaBattle.settle();assert.equal(q.CharacterActions.dead,false);await w.run();assert.equal(q.CharacterActions.dead,false,'離場途中不會再倒下');}
 const m=read('island-monsters.js');assert.ok(m.includes('if(mob.spawn.arena)window.ArenaBattle?.advance(mob,now,advanceMob);else advanceMob(mob,now);'));assert.ok(/parent\.spawn\.arena\)return/.test(m));
 assert.ok(read('player-progression.js').includes('if(window.ArenaBattle?.active)return 0;'));
 const h=fs.readFileSync(path.join(root,'index.html'),'utf8');assert.ok(h.indexOf('data/arena-battle.js')>h.indexOf('data/nearby-players.js'));
});
test('世界 BOSS 出現時先載入招式特效圖，每 30 秒再碰一次；小怪與無限大戰不載',async()=>{
 const s=start(),{g}=s,loads=[];g.IslandMonsters.preload=f=>loads.push([...f]);g.NPC_EFFECT_DATA={5:{directions:{'d0/idle':[['fx.webp',0,0,9,9,70,0,0],['fx.webp',0,0,9,9,70,9,0]]}}};
 g.islandMonsterTemplates[7].skills=[{order:0,gfx:0,spell:{gfx:5}},{order:1,gfx:0}];await s.run();assert.equal(loads.length,0);
 const w=start(),h=w.g;h.IslandMonsters.preload=f=>loads.push([...f]);h.NPC_EFFECT_DATA=g.NPC_EFFECT_DATA;h.islandMonsterTemplates[7].skills=g.islandMonsterTemplates[7].skills;
 h.Colosseum.battle.world=true;h.row[0]=1;h.TmCloud.worldSync=async d=>({n:d.n,rev:5,world:true,power:1,stage:1,phase:'fight',left:9000,seat:0,best:0,mobs:[h.row],players:[{seat:0,name:'A',me:true,damage:0}]});
 await w.run();assert.deepEqual(loads,[['fx.webp']]);await w.run(400,3);assert.equal(loads.length,1);await w.run(30000);await w.run();assert.equal(loads.length,2);
});

test('倒下時結算離場：復活並強制送出場外；斷線超過 30 秒視為過久',async()=>{
 const s=start(),{g}=s,quits=[];g.Colosseum.quit=f=>quits.push(f);const A=g.ArenaBattle;assert.equal(A.settle(),false);
 await s.run();assert.equal(A.active,true);assert.equal(A.stale,false);g.CharacterActions.dead=true;
 assert.equal(A.settle(),true);assert.equal(g.CharacterActions.dead,false);assert.deepEqual(quits,[true]);
 g.fail=true;await s.run(1100,5);assert.equal(A.stale,false);await s.run(5000,6);assert.equal(A.stale,true);g.fail=false;await s.run(1100,2);assert.equal(A.stale,false);
});

test('無限大戰站著也能離開：先確認，取消不離場；世界 BOSS 不提供',async()=>{
 const s=start(),{g}=s,quits=[],made=[],create=g.document.createElement;g.Colosseum.quit=f=>quits.push(f);const A=g.ArenaBattle;assert.equal(A.askLeave(),false);await s.run();
 g.document.createElement=()=>{const n=create(),on={};n.addEventListener=(k,f)=>{on[k]=f;};n.close=()=>on.close?.();made.push(n);return n;};
 const press=text=>made.filter(n=>n.textContent===text).at(-1).onclick();
 assert.equal(A.askLeave(),true);assert.equal(A.askLeave(),false,'不重複開啟');press('繼續戰鬥');assert.deepEqual(quits,[]);assert.equal(A.active,true);
 assert.equal(A.askLeave(),true);press('確定離開');assert.deepEqual(quits,[true]);
 const w=start();w.g.Colosseum.battle.world=true;w.g.TmCloud.worldSync=async d=>({n:d.n,rev:5,world:true,power:1,stage:1,phase:'fight',left:9000,seat:0,best:0,mobs:[],players:[{seat:0,name:'A',me:true,damage:0}]});await w.run();assert.equal(w.g.ArenaBattle.askLeave(),false);
});

test('無限大戰整場限時 30 分鐘，攻擊每關提高且沒有上限',async()=>{
 const power=async stage=>{const s=start();s.g.stage=stage;await s.run();return s.g.ArenaBattle.mobs[0].spawn.arena.power;};
 let last=0;for(const n of [1,2,3,4,5,40,200]){const p=await power(n);assert.ok(p>last,'第 '+n+' 關');last=p;}
 for(const n of [1,5,6,8,40]){const s=start();s.g.stage=n;await s.run();assert.equal(s.g.ArenaBattle.mobs[0].spawn.arena.sure,n>5,'必中 第 '+n+' 關');}
 assert.equal(await power(1),1);assert.equal(await power(5),1.15);assert.ok(last>6);
 const sql=fs.readFileSync(path.join(root,'tools/supabase/tianmo-arena.sql'),'utf8');
 assert.ok(!/interval '[58] minutes' end/.test(sql));assert.ok(/elsif standing=0 then/.test(sql));assert.ok(sql.includes("ends_at:=stamp+interval '30 minutes'"));assert.ok(sql.includes('power(1.3,least((p_stage-1)/4.0,80))'));
});

function duel(){
 const s=start(),{g}=s,added=[],log=[];Object.assign(g,{hp:50,maxHp:100,movementAnimating:()=>false,navigationPath:[],playerSkillData:{skills:{49:{gfx:759}}},ForceAttack:{on:false}});
 g.CharacterActions.damage=n=>{g.hp=Math.max(0,g.hp-n);if(!g.hp)g.CharacterActions.dead=true;log.push(n);};
 g.IslandMonsters.addAlly=m=>{added.push(m);return m;};g.IslandMonsters.removeAlly=m=>{const i=added.indexOf(m);if(i>=0)added.splice(i,1);};
 g.mail=[];g.mate={seat:1,id:'m:1',name:'乙',role:'法師',x:33503,y:32738,hp:40,max:200,ac:-60,mr:50,lv:60,down:false,damage:0};
 g.TmCloud.arenaSync=async d=>{s.sentLog.push(structuredClone(d));if(g.fail)throw Error('網路');return structuredClone({n:d.n,rev:5,stage:1,phase:g.phase,left:9000,seat:0,best:0,mail:g.mail,mobs:[g.row],players:[{seat:0,name:'A',me:true,damage:0},g.mate]});};
 return {...s,added,log};
}
test('對真人補血：送到後台、斷線同序號重送；群補只補 10 格內沒倒下的人',async()=>{
 const s=duel(),{g}=s,A=g.ArenaBattle;await s.run();const m=A.peers[0];assert.equal(m.hp,40);assert.equal(m.spawn.npc.ac,-60);assert.equal(s.added.length,1);
 assert.equal(A.healPeer(m,30,{id:1}),true);assert.equal(m.hp,70);g.fail=true;await s.run();g.fail=false;await s.run(1100);const [a,b]=s.sentLog.slice(-2);assert.equal(a.n,b.n);assert.deepEqual(b.q,[[1,'heal',30,1]]);
 await s.run();assert.deepEqual(s.sentLog.at(-1).q,[]);assert.equal(A.healNear({id:49,gfx:1},120),1);g.mate.x=33515;await s.run();assert.equal(A.healNear({id:49,gfx:1},120),0,'太遠');
 g.mate.x=33503;g.mate.down=true;await s.run();assert.equal(m.hp,0);assert.equal(A.healNear({id:49,gfx:1},120),0);assert.equal(A.healPeer(m,30,{id:1}),false,'倒下不能補');
 g.mate.down=false;g.phase='rest';await s.run();assert.equal(A.canHeal(m),true);g.mail=undefined;await s.run();assert.equal(A.canHeal(m),false,'舊版 SQL 停用');
});
test('世界 BOSS 自動組隊：群補不限距離與視線，倒下與滿血不補；無限大戰維持 10 格',async()=>{
 const s=duel(),{g}=s,A=g.ArenaBattle,fx=[];g.IslandMonsters.playEffect=(...a)=>fx.push(a);g.IslandCombat.clearShot=()=>false;g.Colosseum.battle.world=true;
 const mates=Array.from({length:19},(_,i)=>({...g.mate,seat:i+1,id:'m:'+(i+1),x:33491,y:32721}));mates[17].down=true;mates[18].hp=200;
 g.TmCloud.worldSync=async d=>{s.sentLog.push(structuredClone(d));return structuredClone({n:d.n,rev:5,world:true,power:1,stage:1,phase:'fight',left:900000,seat:0,best:0,mail:g.mail,mobs:[],players:[{seat:0,name:'A',me:true,damage:0},...mates]});};
 g.worldX=33519;g.worldY=32748;await s.run();assert.equal(A.healNear({id:49,gfx:1},120),17);assert.equal(fx.length,0,'隊友身上不播特效');
 await s.run();const q=s.sentLog.at(-1).q;assert.equal(q.length,17);assert.deepEqual(q[0],[1,'heal',120,49]);assert.equal(A.healNear({id:164,gfx:1},50),17);
 g.hp=10;g.mail=[[1,1,'heal',5,49],[2,2,'heal',5,49]];await s.run();assert.equal(g.hp,20,'每筆補血都套用');assert.equal(fx.length,1,'特效每秒一次');
});
test('傷害數字：世界 BOSS 不顯示，其他地方照常',()=>{
 const g={localStorage:{getItem:()=>null},gameFlowState:'playing',movementTime:()=>1,ArenaBattle:{state:{world:true}}};g.window=g;vm.createContext(g);vm.runInContext(read('damage-numbers.js'),g);
 g.DamageNumbers.add('player',5);assert.equal(g.DamageNumbers.count,0);g.ArenaBattle.state={};g.DamageNumbers.add('player',5);assert.equal(g.DamageNumbers.count,1);
});
test('攻擊真人要開強制攻擊；收到的補血與傷害各套用一次',async()=>{
 const s=duel(),{g}=s,A=g.ArenaBattle;await s.run();const m=A.peers[0];assert.equal(A.hitPeer(m,10),false);g.ForceAttack.on=true;assert.equal(A.hitPeer(m,10),true);assert.equal(A.hitPeer(m,25,4),true);
 await s.run();assert.deepEqual(s.sentLog.at(-1).q,[[1,'hit',10,0],[1,'magic',25,4]]);
 g.mail=[[1,1,'heal',30,49],[2,1,'hit',20,0]];g.NativeCombatRules={guard:n=>n-5};await s.run();assert.equal(g.hp,65);await s.run();assert.equal(g.hp,65,'重複收到不再套用');assert.equal(s.sentLog.at(-1).k,2);
 // 反擊技能反彈不需要強制攻擊，且對方不會再反彈一次
 g.ForceAttack.on=false;g.ClassBuffs={onHurt:(mob,n)=>{A.hitPeer(mob,n);return 0;}};g.mail=[[3,1,'hit',20,0]];await s.run();assert.equal(g.hp,65);await s.run();assert.deepEqual(s.sentLog.at(-1).q,[[1,'back',15,0]]);
 g.mail=[[4,1,'back',20,0]];await s.run();assert.equal(g.hp,50);await s.run();assert.deepEqual(s.sentLog.at(-1).q,[]);
 g.ClassBuffs=undefined;g.mail=[[5,1,'hit',999,0],[6,1,'heal',30,1]];await s.run();assert.equal(g.CharacterActions.dead,true);assert.equal(g.hp,0,'倒下後的補血無效');
 g.phase='rest';g.mail=[];g.CharacterActions.dead=false;g.hp=1;await s.run(400,2);
 g.mail=[[7,1,'hit',20,0]];await s.run();assert.equal(g.hp,1,'休息時間不受攻擊');
});
test('世界 BOSS：倒下 10 秒後在場內滿血復活，未滿 10 秒不復活，不離場',async()=>{
 const s=start(),{g}=s,calls=[],quits=[];g.Colosseum.quit=f=>quits.push(f);g.Colosseum.battle.world=true;
 g.TmCloud.worldSync=async d=>({n:d.n,rev:5,world:true,power:1,stage:1,phase:'fight',left:900000,seat:0,best:0,mobs:[],players:[{seat:0,name:'A',me:true,damage:0}]});
 g.CharacterActions.revive=function(...a){calls.push(a);this.dead=false;return true;};
 await s.run(400,2);g.CharacterActions.dead=true;await s.run(400);await s.run(400,24);
 assert.equal(g.CharacterActions.dead,true);assert.equal(calls.length,0);await s.run(400,2);
 assert.equal(g.CharacterActions.dead,false);assert.deepEqual(calls,[[]],'不指定 HP，使用預設補滿');assert.deepEqual(quits,[]);
});

test('復活血量：可指定 HP，預設補滿；MP 都不變',()=>{
 const src=read('character-actions.js').match(/revive\(at=maxHp\)\{[\s\S]*?return true\}/)[0],g={gameFlowState:'playing',movementAnimating:()=>false,resetCharacterActions(){},characterWeapon:'',stats(){},hp:0,maxHp:300,mp:17};g.window=g;
 vm.createContext(g);vm.runInContext('var api={'+src+'}',g);g.api.revive(1);assert.equal(g.hp,1);assert.equal(g.mp,17);g.hp=0;g.api.revive();assert.equal(g.hp,300);
});
test('真人命中：高防會降低命中但不會固定 5%；怪物命中不變',()=>{
 const g={};g.window=g;vm.createContext(g);vm.runInContext(read('player-ranged-rules.js'),g);const R=g.PlayerRangedRules,p={level:70,meleeHitBonus:20,rangedHitBonus:20};
 const rate=mob=>{let n=0;for(let i=0;i<20000;i++)if(R.meleeHits(p,mob))n++;return n/20000;};
 const high=rate({spawn:{peer:'x',npc:{ac:-140}}}),low=rate({spawn:{peer:'x',npc:{ac:0}}});assert.ok(high>.55&&high<.8,String(high));assert.ok(low>.9);assert.ok(rate({spawn:{npc:{ac:-140}}})<.08);
});

test('BOSS 範圍招式：鎖定別人時，範圍內的旁人也受傷且特效只播一次；單體與範圍外不受傷',async()=>{
 const s=start(),{g}=s,hits=[],fx=[];g.setTimeout=(f,ms)=>ms?f():setTimeout(f);g.IslandNpcAi.strike=(m,k,t,quiet)=>hits.push([k.order,quiet]);g.IslandMonsters.playEffect=id=>fx.push(id);
 vm.runInContext("window.BossCombat={is:()=>true,special:()=>false,radius:k=>Math.max(...k.area)}",g);
 g.islandMonsterTemplates[7].skills=[{order:2,area:[3,3],spell:{gfx:5,target:'attack'}},{order:3,area:[0,0]}];
 await s.run();let id=1000001;const act=async(order,x,y)=>{g.row=[101,7,1000,1000,33505,32730,4,1,[id++,'cast',order,x,y],null];await s.run();};
 await act(2,33503,32738);assert.deepEqual(hits,[[2,true]]);assert.deepEqual(fx,[5]);
 await act(2,33504,32738);await act(3,33501,32738);assert.equal(hits.length,1,'4 格外與單體招式不受傷');
});

test('世界 BOSS：普通攻擊與技能必定命中、有最低傷害，普攻擴散 3 格、傷害技能至少 8 格；其他怪物不變',()=>{
 const g={movementTime:()=>0,CharacterActions:{}};g.window=g;vm.createContext(g);vm.runInContext(read('native-combat-rules.js'),g);vm.runInContext(read('boss-combat.js'),g);
 const N=g.NativeCombatRules,B=g.BossCombat,npc={name:'[BOSS] 測',level:100,str:40},spell={type:2,id:1,leverage:10,area:[3,3],spell:{damage:[300,10,10]}},palm={type:1,leverage:30};
 const wall={ac:-400,dodge:99,reduction:9999,magicReduction:9999,mr:900,role:'騎士'};
 for(let i=0;i<3000;i++){for(const k of [null,palm]){const r=N.physical(npc,wall,Math.random,k,true);assert.ok(r.hit&&r.damage>=5);}assert.ok(N.magical(npc,spell,wall,Math.random,true).damage>=31);}
 assert.equal(N.physical(npc,wall,Math.random,null).hit,false);assert.equal(N.magical(npc,spell,wall).damage,0);
 const world={spawn:{npc,boss:true,arena:{power:1}}},minion={spawn:{npc,arena:{power:1}}},wild={spawn:{npc,boss:true}};
 assert.ok(B.world(world)&&!B.world(minion)&&!B.world(wild));
 const late={spawn:{npc,arena:{power:1,sure:true}}};assert.ok(B.sure(world)&&B.sure(late)&&!B.sure(minion)&&!B.sure(wild)&&!B.world(late));assert.equal(B.radius(null,late),0,'無限大戰普攻不擴散');
 assert.deepEqual([null,palm,spell,{type:2,id:11,spell:{damage:[0,0,0]}},{type:5}].map(k=>B.radius(k,world)),[3,8,8,0,0]);
 assert.deepEqual([null,palm,spell].map(k=>B.radius(k,wild)),[0,0,3]);
});
test('世界 BOSS 普通攻擊擴散：旁人 3 格內受傷、外面不受傷，障礙物擋不住；小怪普攻不擴散',async()=>{
 const s=start(),{g}=s,hits=[],fx=[];g.setTimeout=(f,ms)=>ms?f():setTimeout(f);g.IslandNpcAi.strike=(m,k,t,quiet)=>hits.push([k,quiet]);g.IslandMonsters.playEffect=id=>fx.push(id);g.IslandCombat.clearShot=()=>false;
 g.sure=true;vm.runInContext("window.BossCombat={WAVE:990904,is:()=>true,world:()=>sure,sure:()=>sure,special:()=>false,radius:k=>k?8:3}",g);
 await s.run();let id=1000001;const act=async(x,y)=>{g.row=[101,7,1000,1000,33505,32730,4,1,[id++,'attack',null,x,y],null];await s.run();};
 await act(33503,32738);assert.deepEqual(hits,[[null,true]]);assert.deepEqual(fx,[990904]);
 await act(33504,32738);assert.equal(hits.length,1);g.sure=false;await act(33500,32738);assert.equal(hits.length,1);
});

test('世界 BOSS 變身：血量剩 80% 換戰鬥型態並播一次演出，不會變回；進場時已達門檻不播演出',async()=>{
 const make=hp=>{const s=start(),{g}=s,cut=[];g.warmed=[];g.IslandMonsters.preload=()=>{};g.IslandMonsters.warm=(file,decode)=>g.warmed.push(file+(decode?'!':''));g.IslandMonsters.cancelKi=()=>{};g.IslandMonsters.releaseArt=files=>{g.released=files;};g.Image=function(){};g.NPC_EFFECT_DATA={};g.islandMonsterFrames[9]={};g.islandMonsterFrames[10]={};g.document.querySelector=()=>({append(x){cut.push(x);}});g.document.querySelector=q=>q==='.boss-cutin'?null:{append(x){if(x.isCut)cut.push(x);}};
  const ce=g.document.createElement;g.document.createElement=t=>{const n=ce(t);Object.defineProperty(n,'isCut',{get(){return /^boss-cutin/.test(this.className);}});return n;};
  g.islandMonsterTemplates[7].battle=[{gfx:9,hp:80,sheet:'b.webp',art:'b'},{gfx:10,hp:70,sheet:'c.webp',art:'c',title:'二段',tone:'gold'}];g.Colosseum.battle.world=true;g.row[0]=1;g.row[2]=hp;
  g.TmCloud.worldSync=async d=>structuredClone({n:d.n,rev:5,world:true,power:1,stage:1,phase:'fight',left:9000,seat:0,best:0,mobs:[g.row],players:[{seat:0,name:'A',me:true,damage:0}]});return {s,g,cut};};
 const a=make(1000);await a.s.run();const mob=a.g.ArenaBattle.mobs[0];assert.equal(mob.spawn.npc.gfx,1);
 a.g.row[2]=801;await a.s.run();assert.equal(mob.spawn.npc.gfx,1,'高於 80% 還不變');assert.deepEqual([...new Set(a.g.warmed)],['b.webp!','c.webp'],'只有下一階段先解碼');
 a.g.row[2]=800;await a.s.run();assert.equal(mob.spawn.npc.gfx,9);assert.equal(mob.action.clip,'transform');assert.equal(mob.action.start,mob.morph.swap,'舊造型蓄氣後才換');assert.equal(mob.action.end-mob.morph.start,1620);assert.equal(a.cut.length,1);
 a.g.row[2]=900;await a.s.run(400,3);assert.equal(mob.spawn.npc.gfx,9);assert.equal(a.cut.length,1);
 a.g.row[2]=700;await a.s.run(400,3);assert.equal(mob.spawn.npc.gfx,10,'第二階段');assert.equal(a.cut.length,2);assert.equal(a.cut[1].className,'boss-cutin gold');assert.deepEqual([...a.g.released],['b.webp'],'釋放上一階段的圖');assert.equal(a.g.islandMonsterTemplates[7].gfx,1,'不能改到共用範本');
 const b=make(300);await b.s.run(400,2);assert.equal(b.g.ArenaBattle.mobs[0].spawn.npc.gfx,10);assert.equal(b.cut.length,0);
 const c=make(1000);await c.s.run();c.g.row[2]=600;await c.s.run();assert.equal(c.g.ArenaBattle.mobs[0].spawn.npc.gfx,10,'一次扣很多血直接到最後符合的階段');assert.equal(c.cut.length,1);
});
