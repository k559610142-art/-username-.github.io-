// 亞丁城堡，地圖 4。沿用遊戲已有的反王及舊版賽尼斯八方向圖集。
const AdenCastleBosses=(()=>{
 const pairId=900230357;
 const entries=[
  [45680,900230357,3903,34088,[20024,20118,20170,20203],[20264,20268,20312]],
  [45678,900230356,3902,34089,[20042,20151,20185,20215],[20266,20267,20319]]
 ];
 for(const [npcId,spawnId,source,x,set,jewelry] of entries){
  const npc=islandMonsterTemplates[npcId];
  const frames={};
  for(const [clip,list] of Object.entries(monsterActionIndex[source])){
   frames[clip.replace('/cast','/skill')]=list.map(([file,...frame])=>
    ['../monster-actions/'+file+(file.startsWith('extra-poly-')?'?v=complete-layers5':''),...frame]);
  }
  islandMonsterFrames[npc.gfx]=frames;
  const rates=new Map([[39189,50],[84,0.5]]);
  for(const id of set)rates.set(id,2);
  for(const id of jewelry)rates.set(id,2);
  if(npcId===45680)rates.set(274,1);
  else for(const id of [20285,20300,20302,20304])rates.set(id,1.5);
  const castleDrops=[...rates].map(([id,percent])=>({id,min:1,max:1,chance:percent*10000,fixedRate:true}));
  islandMonsterSpawns.push({mapId:4,npcId,npc,spawnId,zone:'亞丁城堡',boss:true,adenPair:pairId,
   point:[x,33261],random:[0,0],bounds:[34084,33257,34092,33265],count:1,group:0,
   heading:5,respawn:[10800,10800],movement:0,castleDrops});
 }
 // The original tables split a glove and a boot between bosses. Each set now
 // belongs to its own boss. Do not roll the same item again in regional loot.
 const setIds=new Set(entries.flatMap(entry=>entry[4]));
 function drops(spawn,native,regional){
  const used=new Set([...setIds,...spawn.castleDrops.map(d=>d.id)]);
  const retained=native.filter(d=>!used.has(d.id));
  for(const d of retained)used.add(d.id);
  return [['monster',[...spawn.castleDrops,...retained]],['region',regional.filter(d=>!used.has(d.id))]];
 }
 function restore(mob,timer,now,at){
  if(timer?.fallen===mob.spawn.npcId||timer>now){
   mob.hp=0;mob.death=null;
   mob.respawnAt=timer>now?at+timer-now:Infinity;
  }
 }
 function defeated(mob,mobs,now,at){
  const other=mobs.find(m=>m!==mob&&m.spawn.adenPair===pairId);
  if(other?.hp){
   mob.respawnAt=Infinity;
   return {fallen:mob.spawn.npcId};
  }
  const delay=mob.spawn.respawn[0]*1000;
  mob.respawnAt=at+delay;
  if(other)other.respawnAt=mob.respawnAt;
  return now+delay;
 }
 function revive(mobs,reset){
  for(const m of mobs)if(m.spawn.adenPair===pairId&&!m.hp)reset(m);
 }
 return {drops,restore,defeated,revive};
})();
