const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
let time=1000,damage=0;
const c={worldX:1,worldY:0,activeCharacterId:'test',gameFlowState:'playing',activeMapId:4,
 movementTime:()=>time,movementAnimating:()=>true,setInterval(){},stats(){},mp:1000,
 game:{append(){}},document:{createElement:()=>({style:{}})},WorldMaps:{monsterSafe:()=>false},
 CharacterActions:{damage(n){damage+=n;}},CombatSound:{monsterAttack(){}},IslandCombat:{clearShot:()=>true},
 PlayerClassStats:{read:()=>({attributes:{},equipmentSets:{},level:1})},job:'騎士',DBGameRules:{rows:()=>[],reduction:()=>0},OwnedInventory:{items:[]},
 NativePotions:{sync(){},cancelHaste:()=>false}};
c.window=c;vm.createContext(c);
const run=s=>vm.runInContext(s,c);
for(const f of ['monster-action-index','island-monster-data','dungeon-monster-data','removed-npcs','native-combat-rules','boss-combat','island-npc-ai'])run(read(f));
const src=read('island-monsters');
run('var mobs=[],steps=[[1,0],[0,1],[-1,0],[0,-1]],occupancyTick,selected; const usable=()=>true,rollDreamIslandLevel=s=>s;'+src.slice(src.indexOf('  function addMob('),src.indexOf('  function spawnPack(')));
c.IslandMonsters={summonMinions:c.summonMinions,playEffect(){},occupied:(x,y)=>c.mobs.some(m=>m.x===x&&m.y===y)};
c.ClassBuffs={dispelBoss(){},silenced:()=>false,slowed:()=>false,invisible:()=>false,active:()=>false,ac:()=>0,mr:()=>0,dodge:()=>0,oilDodgeBonus:()=>0,onHurt:(m,d)=>d};
const ai=c.IslandNpcAi,B=c.BossCombat;
ai.playerActive();
const bosses=new Map(run('islandMonsterSpawns').filter(spawn=>B.is({spawn})).map(x=>[x.npcId,x]));
assert.equal(bosses.size,110);
let checked=0,summons=0,hits=0;
for(const spawn of bosses.values()){
 for(const k of spawn.npc.skills){
  c.mobs.length=0;time+=70000;ai.cure();damage=0;
  const m=c.addMob({...spawn,npc:{...spawn.npc,skills:[k]}},null,0,0,Math.random);
  m.hp=1;m.alert=true;
  run('Math.random=()=>0');
  ai.update(m,time,c.mobs,c.steps,()=>false);
  assert.equal(m.windup?.skill,k,spawn.npc.name+' #'+k.order);
  run('Math.random=()=>.65');
  time+=Math.ceil(m.windup.at-time);
  ai.update(m,time,c.mobs,c.steps,()=>false);
  if(k.type===3){
   assert.ok(c.mobs.length>=3);m.hp=0;c.pruneMinions(time);assert.equal(c.mobs.length,1);summons++;
  }else if(k.type===1||k.type===2&&k.spell.damage.some(Boolean)&&!B.special(k)&&![11,29,33,76].includes(k.id)){
   assert.ok(damage>0,spawn.npc.name+' '+k.id);hits++;
   if(spawn.npcId>=45681&&spawn.npcId<=45684)assert.ok(damage<=1200);
  }
  checked++;
 }
}
assert.equal(checked,392);assert.equal(summons,29);assert.equal(hits,329);
const example={spawn:{boss:true,npc:{level:80,hp:100}},hp:30};
assert.equal(B.scale(example,null,100),200);
example.hp=29;assert.equal(B.scale(example,null,100),240);
example.spawn.boss=false;assert.equal(B.scale(example,null,100),100);
console.log({checked,summons,hits});
const queen={spawn:bosses.get(46141),hp:10000,x:0,y:0};
const storm=queen.spawn.npc.skills.find(k=>k.id===12071);
const pet=x=>({spawn:{npc:{mr:100}},hp:5000,x,y:0});
const near=pet(2),edge=pet(10),far=pet(11);
c.Summons={battlePets:[near,far],healingSummons:[edge],hurt(a,d){a.hp-=d;}};
B.splash(queen,storm);
assert.ok(near.hp<5000&&edge.hp<5000&&far.hp===5000);
B.splash(queen,queen.spawn.npc.skills.find(k=>k.id===14082),near);
assert.ok(near.hp<edge.hp);
for(const [type,id,key] of [[4,0,'poly'],[5,0,'stun'],[8,0,'potion'],[10,0,'heal'],[13,0,'wind'],[14,64,'silence'],[14,71,'frost']]){
 B.cast(queen,{type,id,poly:52},time);assert.ok(B.active(key),key);
 time+=12000;assert.ok(!B.active(key));
}
for(const [level,factors] of [[49,[130,120,110]],[50,[160,140,120]],[70,[200,160,130]],[90,[230,180,140]]]){
 const m={spawn:{boss:true,npc:{hp:100,level}},hp:100};
 for(const [i,k] of [null,{type:1},{type:2}].entries())assert.equal(B.scale(m,k,100),factors[i]);
}
for(const id of [45681,45682,45683,45684]){
 const m={spawn:bosses.get(id),hp:1};
 assert.equal(B.scale(m,null,1e6),800);
 assert.equal(B.scale(m,{type:2},1e6),950);
 assert.equal(B.scale(m,{type:2,spell:{name:'安息'}},1e6),1200);
}
