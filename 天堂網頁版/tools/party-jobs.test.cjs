const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
function setup(){
 const timers=[],team=[],hits=[];
 const c={MonsterActions:{preload(){}},CHARACTER_ASSETS:{jobs:{}},characterCatalog:{jobs:{}},islandMonsterFrames:{},activeCharacterId:'h',
  document:{head:{append(){},appendChild(){}},createElement:()=>({}),addEventListener(){}},addEventListener(){},localStorage:{getItem(){return null}},setInterval:f=>timers.push(f),
  movementTime:()=>1000,gameFlowState:'playing',sceneStarted:false,worldX:10,worldY:10,
  IslandMonsters:{around:()=>[],playEffect(){},botHit:(m,n)=>hits.push(n),preload(){},addAlly(){}},
  FakePlayers:null,IslandCombat:{clearShot:()=>true},NpcSocial:{party:team},ItemProperties:{attackModifiers:()=>({hit:0,damage:0})}};
 c.window=c;vm.createContext(c);
 for(const f of ['sprite-movement-data','character-action-data','extra-class-data','dark-elf-data','character-action-fallbacks',
  'interface-catalog','item-use-data','db-native-catalog','player-skill-data','oil-parasol-rules','extra-class-skills','darkelf-skills','party-jobs','party-support','fake-players','monster-action-index','red-parasol-transform'])
  vm.runInContext(read(f),c,{filename:f});
 timers.find(f=>f.name==='maintain')();
 function bot(role){
  const look=c.FakePlayers.looks.find(l=>l.role===role);assert.ok(look,role);
  const b={x:10,y:10,hp:800,spawn:{npc:{level:60,hp:800,mp:0,ac:-50,name:role}},fp:{look,partyOwner:'h',ready:0}};
  team.push(b);c.PartySupport.init(b,1000);return b;
 }
 return {c,bot,hits,team};
}
test('nine jobs have complete walking and attack frames, plus hireable appearances',()=>{
 const {c,bot}=setup();
 for(const role of ['王族','騎士','戰士','龍騎士','幻術師','黑妖','法師','妖精','油傘女']){
  const b=bot(role),frames=c.islandMonsterFrames[b.fp.look.id];
  for(let d=0;d<8;d++)for(const clip of ['idle','walk','attack'])assert.ok(frames['d'+d+'/'+clip]?.length,role+clip);
  assert.ok(b.fp.mercMagic.skills.length,role);
  const hired=c.FakePlayers.hireBot({id:role,name:role,role,level:60,gender:0,maxMp:150,learnedSkills:[]},1,1);
  assert.ok(hired,role);assert.equal(c.PartySupport.init(hired,1000).skills.length,0);
 }
});
test('warrior defense, royal range and parasol shield and cleave',()=>{
 const {c,bot,hits}=setup(),jobs=c.PartyJobs;
 assert.equal(jobs.defend(bot('戰士'),30,1000),25);
 const king=bot('王族'),t={x:11,y:10,hp:500,spawn:{npc:{level:10}}};
 const cast=(b,time)=>jobs.cast(b,t,time,(_,s)=>!b.fp.mercMagic.cooldowns.has(s.id),(_,s)=>b.fp.mercMagic.cooldowns.set(s.id,time+s.reuse),()=>true);
 assert.ok(cast(king,1000));assert.ok(jobs.aura(114));king.x=30;assert.ok(!jobs.aura(114));
 const b=bot('油傘女');c.FakePlayers.combatProfile(b);
 assert.equal(b.fp.combatProfile.weapon.item.type,'parasol');
 assert.ok(cast(b,1000));assert.equal(jobs.defend(b,20,1200),0);assert.equal(jobs.defend(b,20,12000),20);
 c.IslandMonsters.around=()=>[t,{...t,alert:true},{...t,alert:false}];
 c.FakePlayers.attackDamage=()=>100;assert.ok(cast(b,2100));assert.deepEqual(hits,[70,70]);
});
