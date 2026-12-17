const vm=require('vm'),fs=require('fs'),c={};c.window=c;vm.createContext(c);const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8'),run=s=>vm.runInContext(s,c);for(let f of ['monster-action-index','island-monster-data','dungeon-monster-data'])run(read(f));let [s,n]=run('[islandMonsterSpawns,islandMonsterTemplates]');
const assert=require('node:assert/strict');
const rows=s.filter(x=>x.npc.name==='奇岩盜賊');
assert.equal(new Set(rows.map(x=>x.npcId)).size,9);
const part=(f,a,b)=>{const src=read(f);return src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))};
Object.assign(c,{gameFlowState:'playing',activeCharacterId:'test',activeCharacterLevel:40,activeCharacterExperience:0,CharacterActions:{dead:false},PlayerProgression:{maxExperience:1e8,levelFor:()=>40},PlayerGrowth:{advance(){}},rates:{RateXp:1},DBGameRules:{killRewards:()=>[],xpMultiplier:()=>1,automaticSkills(){}},dropGroups:()=>[],document:{querySelector:()=>({})},updateReferenceHud(){},hp:100,mp:100,maxHp:100,maxMp:100,entries:[],clone:structuredClone,transact:()=>true,job:'騎士',skillState:{},auto:()=>true,mapId:()=>c.streak.mapId,performance});
run(part('owned-inventory',' function reward(gain',' function consumeArrow('));
run(part('offline-idle',' function onKill(mob)',' async function beat('));
run(part('player-progression','  function roll(mob','  return {roll,experienceForLevel'));
c.OwnedInventory={owner:'test',reward:c.reward};c.OfflineIdle={onKill:c.onKill};
for(const spawn of rows){
 const expected={28:785,31:962,32:1025}[spawn.npc.level],mob={spawn},before=c.activeCharacterExperience;
 c.streak={mapId:spawn.mapId,events:[]};assert.ok(c.award(mob));assert.ok(c.award(mob));
 assert.equal(c.activeCharacterExperience-before,expected);assert.deepEqual(c.streak.events.map(e=>e.exp),[expected]);
}
console.log('Validated Giran thief XP',rows.length);
