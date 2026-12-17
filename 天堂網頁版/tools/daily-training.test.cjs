const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../data/'+name+'.js','utf8');
const maps={window:{}};
vm.runInNewContext(read('native-dungeon-maps'),maps);
test('大陸出生表與舊任務替換',()=>{
 const db={};db.window=db;vm.createContext(db);
 for(const f of ['monster-action-index','island-monster-data','dungeon-monster-data'])vm.runInContext(read(f),db);
 const c=game(),seen=new Set();
 c.islandMonsterSpawns=vm.runInContext('islandMonsterSpawns',db);
 c.islandMonsterTemplates=vm.runInContext('islandMonsterTemplates',db);
 for(const level of [1,3,9,12,30,60,90]){
  c.activeCharacterLevel=level;
  for(let i=0;i<24;i++){
   const names=new Set();
   for(const t of c.role('mainland'+level+'-'+i).filter(t=>t.type==='hunt')){
    const s=c.islandMonsterSpawns.find(x=>x.npcId===t.target&&x.mapId===4&&!x.boss);
    assert.ok(s&&s.npc.level<=level);assert.equal(t.count,30);
    assert.doesNotMatch(s.npc.name,/^(牛|鴿子)$|boss/i);
    assert.ok(!names.has(s.npc.name));names.add(s.npc.name);seen.add(s.npc.name);
   }
  }
 }
 assert.ok(seen.has('狼人')&&seen.has('妖魔法師'));
 c.activeCharacterLevel=12;
 const day=c.DailyQuests.snapshot.day;
 const tasks=[70984,81159,70984].map((target,id)=>({id,type:'hunt',target,progress:id===2?30:1,count:30,done:id===2}));
 c.GameEntry.characters=[{id:'old',daily:{day,tasks,claimed:1}}];
 const updated=c.role('old');assert.equal(updated[2].target,70984);assert.ok(updated[2].done);
 assert.notEqual(updated[0].target,updated[1].target);
 for(const t of updated.slice(0,2)){assert.ok(t.mainland);assert.equal(t.progress,0);assert.equal(t.count,30)}
});
function game(){
 let now=new Date(2026,11,16,12).getTime();
 const c={Date:class extends Date{static now(){return now}},setInterval(){},gameFlowState:'playing',activeCharacterLevel:50,
  NATIVE_DUNGEON_MAPS:maps.window.NATIVE_DUNGEON_MAPS,GameEntry:{characters:[],saveActive:()=>true},
  islandMonsterSpawns:[],islandMonsterTemplates:{},DBGameRules:{craft(){},craftBatch(){}},PlayerProgression:{award:()=>true},
  OwnedInventory:{use(){},usePotion(){},reward:()=>true}};
 c.window=c;vm.runInNewContext(read('daily-quests'),c);
 c.role=id=>{c.activeCharacterId=c.OwnedInventory.owner=id;return c.DailyQuests.list()};
 c.kill=(map,ms)=>{now+=ms;c.activeMapId=map;c.PlayerProgression.award({spawn:{npcId:1,mapId:map,npc:{kind:'L1Monster',name:'一般怪物'}},reward:{loot:[]}})};
 return c;
}
test('每日十項，三區任務能抽到，每日最多一區，40級前不抽夢幻島',()=>{
 const c=game(),zones=new Set();
 for(let i=0;i<120;i++){
  c.activeCharacterLevel=i<60?39:50;
  const tasks=c.role('r'+i),training=tasks.filter(t=>t.type==='training');
  assert.equal(tasks.length,10);assert.ok(!tasks.some(t=>t.type==='strong'));assert.ok(training.length<=1);
  if(training.length){if(i<60)assert.notEqual(training[0].zone,'dream');zones.add(training[0].zone)}
 }
 assert.equal(zones.size,3);
});
test('跨樓累積、閒置不算、離線補滿一小時只領一次',()=>{
 const c=game();let i=0;while(!c.role('p'+i++).some(t=>t.zone==='tower'))assert.ok(i<100);
 const q=c.DailyQuests,task=()=>q.list().find(t=>t.zone==='tower');
 c.kill(101,0);c.kill(101,30000);c.kill(101,61000);c.kill(3301,0);c.kill(3301,30000);
 assert.equal(task().progress,60);
 q.offlineTraining(301,3600000);q.offlineTraining(303,3600000);assert.equal(task().progress,60);
 q.offlineTraining(3310,3540000);assert.ok(task().done);q.offlineTraining(3302,3600000);
 assert.equal(q.takeDiamonds(),10);
});
test('舊任務替換不洗掉其他進度，跨清晨五點只計重置後時間',()=>{
 const c=game();c.role('a');const day=c.DailyQuests.snapshot.day;
 c.GameEntry.characters.push({id:'b',daily:{day,claimed:1,tasks:[{type:'strong',progress:7},{type:'kill',progress:35,count:100},{type:'strong',done:true}]}});
 const [task,other,done]=c.role('b');assert.equal(task.type,'training');assert.equal(task.progress,0);assert.equal(other.progress,35);assert.ok(done.done);
 const id={dream:303,forgotten:1700,tower:3301}[task.zone];
 c.DailyQuests.offlineTraining(id,600000,new Date(2026,11,16,4,55).getTime());
 assert.equal(c.DailyQuests.list()[0].progress,300);assert.equal(c.DailyQuests.takeDiamonds(),0);
});

test('低等不派高等怪物或未開放區域，任務不足仍維持十項',()=>{
 const c=game();
 c.islandMonsterSpawns=[1,2,51].map(level=>({npcId:level,mapId:4,npc:{kind:'L1Monster',level,name:'怪'+level}}));
 for(const level of [1,19,20,39,40,44,45,49,50]){
  c.activeCharacterLevel=level;
  const zones=new Set();
  for(let i=0;i<60;i++){
   const tasks=c.role(level+'-'+i);
   assert.equal(tasks.length,10);
   for(const t of tasks){
    if(t.type==='hunt')assert.ok(t.target<=level);
    if(t.type==='training')zones.add(t.zone);
    if(t.type==='dungeon')assert.ok(level>=20);
    if(level<40&&t.type.endsWith('Gold'))assert.ok(t.count<=(level<20?20000:100000));
   }
  }
  assert.deepEqual([...zones].sort(),['dream','forgotten','tower'].filter((z,i)=>level>=40+i*5));
 }
});
