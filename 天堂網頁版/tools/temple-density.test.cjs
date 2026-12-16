const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('fs'),vm=require('vm'),c={nativeMonsterFiles:new Set()};c.window=c;vm.createContext(c);for(const f of ['monster-action-index','island-monster-data','dungeon-monster-data'])vm.runInContext(fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8'),c);const [sp,g,n]=vm.runInContext('[islandMonsterSpawns,islandMonsterGroups,islandMonsterTemplates]',c);
test('魔族神殿分身四隻、司祭三隻，保留所有隨從與群怪重生時間',()=>{
 const src=fs.readFileSync(__dirname+'/../data/island-monsters.js','utf8');
 let ids=[];
 Object.assign(c,{steps:[],addMob(s){ids.push(s.npcId);return s}});
 const spawnPack=vm.runInContext('('+src.slice(src.indexOf('function spawnPack('),src.indexOf('\n  }',src.indexOf('function spawnPack('))+4)+')',c);
 const totals={0:0,70:0,71:0},seen=new Set();
 for(const s of sp.filter(s=>s.mapId===410&&!s.boss&&!s.resident&&!s.quest&&!s.decoration)){
  assert.deepEqual([...s.respawn],s.group?[60,120]:[30,60]);
  for(let i=0;i<s.count;i++){
   ids=[];spawnPack(s,s.bounds,0,0,Math.random,i);
   assert.equal(ids.length,s.group===70?4:s.group===71?3:1);
   totals[s.group||0]+=ids.length;
   ids.slice(1).forEach(id=>seen.add(id));
  }
 }
 assert.equal(seen.size,10);assert.deepEqual(totals,{0:131,70:60,71:105});
});
