const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'../data',name+'.js'),'utf8');
let now=0;
const storage=new Map();
const c={Math:Object.create(Math),Date:class extends Date{static now(){return 1800000000000+now}},
 activeMapId:4,activeCharacterLevel:75,worldX:33000,worldY:33000,sceneStarted:true,gameFlowState:'playing',
 movementTime:()=>now,localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
 panel(){},document:{addEventListener(){},createElement:()=>({style:{},setAttribute(){},getContext(){}})},
 canvas:{after(){}},Image:class{},IslandNpcAi:{reset(){},playerActive(){}},BossNotices:{update(){}},
 canTraverse:(x,y,dx,dy)=>!!(c.tile(x+dx,y+dy)&15),WorldMaps:{monsterSafe:(_,x,y)=>(c.tile(x,y)&48)===16}};
c.window=c;vm.createContext(c);
for(const f of ['interface-catalog','item-use-data','daily-items','db-native-catalog','giran-crafting-data','db-active-settings',
 'mainland-scene-data','transform-cards-data','monster-action-index','morph-weapon-data','death-knight-layer-data',
 'death-knight-original-data','original-polymorph-extra-data','island-monster-data','removed-npcs','dungeon-monster-data',
 'extra-transform-cards-data','aden-castle-bosses','kill-reward-data','removed-items','weapon-blessing','db-game-rules','player-progression']){
 vm.runInContext(read(f),c,{filename:f});
}
const map=c.MAINLAND_MAP,bytes=Buffer.from(map.tiles,'base64');
c.tile=(x,y)=>bytes[(y-map.startY)*map.width+x-map.startX];
const spawns=vm.runInContext('islandMonsterSpawns.filter(s=>s.adenPair)',c);
const src=read('island-monsters');
c.performance=performance;
vm.runInContext(src.slice(0,src.indexOf('  return {summonMinions'))+
 '  return {mobs,markDead,seedSpawn,updateBackground,restoreMap(){populationMap=4;taken.clear();mobs.length=0;}};})();this.sim=IslandMonsters;',c);
function load(){
 c.sim.restoreMap();
 for(const s of spawns)c.sim.seedSpawn(s);
 return c.sim.mobs;
}
test('亞丁城堡兩個出生點、地形與八方向動畫',()=>{
 const mobs=load();
 assert.equal(mobs.length,2);
 assert.deepEqual(Array.from(mobs,m=>[m.spawn.npcId,m.x,m.y]),[[45680,34088,33261],[45678,34089,33261]]);
 for(const m of mobs){
  assert.ok(m.hp>0&&m.spawn.boss&&m.spawn.npc.skills.length);
  const frames=vm.runInContext('islandMonsterFrames['+m.spawn.npc.gfx+']',c);
  for(let i=0;i<8;i++)for(const clip of ['idle','walk','attack','hurt','death']){
   assert.ok(frames['d'+i+'/'+clip]?.length,clip+i);
  }
 }
});
for(const first of [0,1])test('先擊殺'+(first?'賽尼斯':'反王')+'，重登仍等第二隻倒下後三小時同步重生',()=>{
 storage.clear();now=0;
 const mobs=load();
 c.sim.markDead(mobs[first]);
 now+=4*3600000;load();
 assert.equal(mobs[first].hp,0);
 assert.ok(mobs[1-first].hp>0);
 c.sim.markDead(mobs[1-first]);
 now+=10800000-1;load();c.sim.updateBackground(now);
 assert.ok(mobs.every(m=>!m.hp));
 now++;c.sim.updateBackground(now);
 assert.ok(mobs.every(m=>m.hp===m.spawn.npc.hp));
 assert.ok(load().every(m=>m.hp>0));
});
test('兩套各四件、證明、暗黑雙刀與飾品均可實際抽到，固定機率不重複抽',()=>{
 for(const mob of load()){
  const king=mob.spawn.npcId===45680;
  const drops=c.PlayerProgression.dropInfo(mob);
  const ids=king?[20024,20118,20170,20203,20264,20268,20312]:[20042,20151,20185,20215,20266,20267,20319];
  for(const [id,rate] of [[39189,500000],[84,5000],...ids.map(id=>[id,20000]),...(king?[[274,10000]]:[[20285,15000],[20300,15000],[20302,15000],[20304,15000]])]){
   const matches=drops.filter(d=>d.id===id);
   assert.equal(matches.length,1,String(id));
   assert.equal(matches[0].chance,rate);
   for(const offset of [-1,0]){
    c.Math.random=()=>(rate+offset)/1000000;
    const reward=c.PlayerProgression.roll(mob);
    assert.ok(reward.experience>0);
    assert.equal(reward.loot.some(d=>d.key===matches[0].key),offset<0,String(id));
   }
  }
 }
});
