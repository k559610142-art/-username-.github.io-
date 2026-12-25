const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,'data',f),'utf8');
function start(){
 let clock=1000,tick;const sentLog=[],killed=[],awards=[];
 const node=()=>({append(){},replaceChildren(){},setAttribute(){},addEventListener(){},showModal(){},close(){},remove(){},style:{},hidden:false,firstChild:{}});
 const npc={name:'測試怪',gfx:1,hp:100,mp:0,walk:600,attack:1000,exp:9,skills:[]};
 const g={document:{createElement:node,querySelector:node,addEventListener(){},hidden:false},performance:{now:()=>clock},movementTime:()=>clock,setInterval:f=>{tick=f;},setTimeout,sceneStarted:true,
  worldX:33500,worldY:32738,hp:50,maxHp:100,islandMonsterTemplates:{7:npc},islandMonsterFrames:{1:{}},CharacterActions:{dead:false,revive(){this.dead=false;return true;}},CombatSound:{monsterAttack(){}},IslandCombat:{clearShot:()=>true},IslandNpcAi:{updateRevive(){}},
  IslandMonsters:{addArena:(spawn,x,y)=>({spawn,x,y,hp:spawn.npc.hp,heading:4,step:null}),removeAlly(){},killArena:m=>{m.hp=0;killed.push(m.spawn.arena.no);},playEffect(){}},
  PlayerProgression:{roll:()=>({experience:9,loot:['道具']}),award:m=>awards.push(m.reward)},Colosseum:{battle:{id:'m',seat:0,character:'a'},quit(){},refresh(){}},
  row:[101,7,1000,1000,33505,32730,4,0,null,null],phase:'fight',stage:1,fail:false,
  TmCloud:{arenaSync:async d=>{sentLog.push(structuredClone(d));if(g.fail)throw Error('網路');return structuredClone({n:d.n,rev:5,stage:g.stage,phase:g.phase,left:9000,seat:0,best:0,mobs:[g.row],players:[{seat:0,name:'A',me:true,damage:0}]});}}};
 g.window=g;vm.createContext(g);vm.runInContext(read('arena-battle.js'),g);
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
test('倒下的玩家在過關後復活；怪物程式都經過同步',async()=>{
 const s=start(),{g}=s;await s.run();g.CharacterActions.dead=true;assert.equal(g.ArenaBattle.hit(g.ArenaBattle.mobs[0],5),false);await s.run();assert.equal(g.CharacterActions.dead,true);
 g.phase='rest';await s.run(400,2);assert.equal(g.CharacterActions.dead,false);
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

test('無限大戰沒有時間限制，攻擊每關提高且沒有上限',async()=>{
 const power=async stage=>{const s=start();s.g.stage=stage;await s.run();return s.g.ArenaBattle.mobs[0].spawn.arena.power;};
 let last=0;for(const n of [1,2,3,4,5,40,200]){const p=await power(n);assert.ok(p>last,'第 '+n+' 關');last=p;}
 assert.equal(await power(1),1);assert.equal(await power(5),1.15);assert.ok(last>6);
 const sql=fs.readFileSync(path.join(root,'tools/supabase/tianmo-arena.sql'),'utf8');
 assert.ok(!/interval '[58] minutes' end/.test(sql));assert.ok(/elsif standing=0 then/.test(sql));assert.ok(sql.includes('power(1.3,least((p_stage-1)/4.0,80))'));
});
