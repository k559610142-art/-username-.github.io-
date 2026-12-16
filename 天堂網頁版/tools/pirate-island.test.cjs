const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const ids=[440,480,441,442,443],ctx={nativeMonsterFiles:new Set(),panel(){},activeCharacterLevel:45,Math:Object.create(Math),document:{addEventListener(){}},addEventListener(){},setInterval(){}};
ctx.window=ctx;ctx.Math.random=()=>0;vm.createContext(ctx);
for(const file of ['native-dungeon-maps','dungeon-minimaps','region-background-index','portable-teleport-data','monster-action-index','island-monster-data','dungeon-monster-data','interface-catalog','item-use-data','db-native-catalog','giran-crafting-data','db-active-settings','weapon-blessing','removed-items','db-game-rules','kill-reward-data','player-progression'])vm.runInContext(read('data/'+file+'.js'),ctx,{filename:file});
const spawns=vm.runInContext('islandMonsterSpawns',ctx),frames=vm.runInContext('islandMonsterFrames',ctx);
test('海賊島實際掉落池可打齊藍海賊四件，額外掉落只給指定小怪',()=>{
 const seen=new Set(),pieces=new Set(),gear=[20044,20155,20188,20217];
 for(const spawn of spawns.filter(s=>ids.includes(s.mapId)&&!s.resident)){
  assert.ok(frames[spawn.npc.gfx],spawn.npc.name);
  if(seen.has(spawn.npcId))continue;
  seen.add(spawn.npcId);
  const info=ctx.PlayerProgression.dropInfo({spawn}),extra=info.filter(d=>d.source==='region'&&[20044,20155].includes(d.id));
  if(spawn.boss||spawn.npcId===45877||spawn.npcId<45100){assert.equal(extra.length,0);continue}
  assert.equal(extra.length,2,spawn.npc.name);
  const rolled=ctx.PlayerProgression.roll({spawn}).loot;
  for(const id of gear)if(info.some(d=>d.id===id&&d.chance>0)){
   assert.ok(rolled.some(d=>d.key==='armor:'+id&&d.count>0));pieces.add(id);
  }
  assert.ok(!ctx.PlayerProgression.dropInfo({spawn:{...spawn,mapId:4}}).some(d=>d.id===20044));
 }
 assert.equal(pieces.size,4);
});
test('海賊島五處狩獵傳送點有可通行落點、背景和怪物',()=>{
 for(const id of ids){
  const r=ctx.PORTABLE_TELEPORT_ROUTES.find(t=>t.mapId===id&&t.category==='island');
  assert.ok(r&&r.group==='海賊島'&&r.monsterDetails.length,id);
  const m=ctx.NATIVE_DUNGEON_MAPS[id];let i=r.x-m.startX+(r.y-m.startY)*m.width;
  const cell=a=>{let n=i;for(let k=1;k<a.length;k+=2)if((n-=a[k])<0)return a[k-1]};
  assert.ok(cell(m.terrain)&&!(cell(m.terrain)&128)&&cell(m.collision)&3);
  assert.ok(ctx.DUNGEON_MINIMAPS[id]);
  const data=JSON.parse(read('assets/region-background/'+ctx.REGION_BACKGROUND_INDEX.maps[id].file));
  const key=[Math.floor(((r.x-m.startX+r.y-m.startY)*24+24)/1024),Math.floor(((r.y-m.startY-r.x+m.startX+m.width)*12)/1024)].join(',');
  assert.ok(data.pages[key],id+' '+key);
 }
});
