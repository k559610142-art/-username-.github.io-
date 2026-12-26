const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
test('GM 怪物選單：編號、名稱與血量都和遊戲資料一致且有圖',()=>{
 const g={window:{}};vm.createContext(g);vm.runInContext(read('data/world-boss-list.js'),g);
 const d={};vm.createContext(d);vm.runInContext(read('data/island-monster-data.js')+'\n;this.T=islandMonsterTemplates;this.F=islandMonsterFrames;',d);
 const {boss,minion}=g.window.WORLD_BOSS_LIST;assert.ok(boss.length>100&&minion.length>500);
 let found=0;for(const [id,name,level,hp]of [...boss,...minion]){const n=d.T[id];if(!n)continue;found++;assert.ok(n.name.includes(name),name);assert.equal(n.level,level,name);assert.ok(hp>0);}
 assert.ok(found>600,'找到 '+found);assert.equal(new Set(boss.map(r=>r[0])).size,boss.length);
});
test('接入：GM 頁載入順序、雲端呼叫、分頁與世界 BOSS 同步',()=>{
 const gm=read('gm.html');assert.ok(gm.indexOf('data/world-boss-list.js')<gm.indexOf('data/gm-admin.js')&&gm.includes('id="world-boss-form"'));
 const cloud=read('data/cloud-account.js');assert.ok(cloud.includes("rpc('tm_world_boss'")&&cloud.includes("rpc('tm_world_sync'"));
 const c=read('data/colosseum.js');assert.ok(c.includes("['endless','無限大戰'],['world','世界 BOSS']"));assert.ok(read('data/arena-battle.js').includes("token.world?'worldSync':'arenaSync'"));
});
test('功夫聖誕老人：範本、影格、特效與選單一致',()=>{
 const g={islandMonsterFrames:{},islandMonsterTemplates:{},nativeMonsterFiles:new Set(),NPC_EFFECT_DATA:{},combatSoundData:{4034:{1:[]}},window:{}};vm.createContext(g);
 vm.runInContext(read('data/kungfu-santa.js'),g);vm.runInContext(read('data/world-boss-list.js'),g);
 const n=g.islandMonsterTemplates[990901],f=g.islandMonsterFrames[990901],row=g.window.WORLD_BOSS_LIST.boss.find(r=>r[0]===990901);
 assert.ok(n.name.includes(row[1])&&n.name.includes('[BOSS]'));assert.equal(n.level,row[2]);assert.equal(n.hp,row[3]);assert.ok(g.nativeMonsterFiles.has('kungfu-santa-140.webp'));
 for(let d=0;d<8;d++)for(const c of ['idle','walk','attack','cast','special','death']){const l=f['d'+d+'/'+c];assert.ok(l?.length>=7,d+c);for(const r of l)assert.ok(r.length===9&&r[8]===4096&&r[6]+r[3]<=4096&&r[5]>0);}
 for(const k of n.skills){if(k.type===2)assert.ok(g.NPC_EFFECT_DATA[k.spell.gfx].directions['d0/idle'].length>10); if(k.clip)assert.ok(f['d0/'+k.clip]);}
 assert.deepEqual([...n.skills].map(k=>Math.max(...k.area)),[6,4,3,0],'禮物雨 6 格、陰陽旋風 4 格、降龍掌 3 格、連環掌單體');
 const html=read('index.html');assert.ok(html.indexOf('data/npc-effect-data.js')<html.indexOf('data/kungfu-santa.js')&&html.indexOf('data/combat-sound-data.js')<html.indexOf('data/kungfu-santa.js'));
});
test('功夫聖誕老人戰鬥型態：外觀、變身影格與範本設定一致',()=>{
 const g={islandMonsterFrames:{},islandMonsterTemplates:{990901:{}},nativeMonsterFiles:new Set(),combatSoundData:{990901:{1:[]}}};vm.createContext(g);vm.runInContext(read('data/kungfu-santa-battle.js'),g);
 const b=g.islandMonsterTemplates[990901].battle,f=g.islandMonsterFrames[b.gfx];assert.equal(b.hp,50);assert.ok(g.nativeMonsterFiles.has(b.sheet)&&g.combatSoundData[b.gfx]);
 for(let d=0;d<8;d++)for(const c of ['idle','walk','attack','cast','special','death','transform']){const l=f['d'+d+'/'+c];assert.ok(l?.length>=7,d+c);for(const r of l)assert.ok(r[0]===b.sheet&&r.length===9&&r[6]+r[3]<=4096&&r[5]>0);}
 const html=read('index.html');assert.ok(html.indexOf('data/kungfu-santa.js')<html.indexOf('data/kungfu-santa-battle.js'));
});
