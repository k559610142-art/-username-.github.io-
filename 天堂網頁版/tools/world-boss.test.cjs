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
 for(const k of n.skills){if(k.ki){assert.deepEqual([...k.forms],[990908,990909],k.ki);assert.ok(k.clip===k.ki&&k.ms>=2000&&k.type===2);continue;}if(k.type===2)assert.ok(g.NPC_EFFECT_DATA[k.spell.gfx].directions['d0/idle'].length>10); if(k.clip)assert.ok(f['d0/'+k.clip]);}
 assert.deepEqual([...n.skills].map(k=>Math.max(...k.area)),[10,8,8,6,4,3,0],'元氣彈 10 格、龜派氣功與龍拳 8 格、禮物雨 6 格、陰陽旋風 4 格、降龍掌 3 格、連環掌單體');
 const html=read('index.html');assert.ok(html.indexOf('data/npc-effect-data.js')<html.indexOf('data/kungfu-santa.js')&&html.indexOf('data/combat-sound-data.js')<html.indexOf('data/kungfu-santa.js'));
});
test('功夫聖誕老人戰鬥型態：外觀、變身影格與範本設定一致',()=>{
 const g={islandMonsterFrames:{},islandMonsterTemplates:{990901:{}},nativeMonsterFiles:new Set(),combatSoundData:{990901:{1:[]}}};vm.createContext(g);vm.runInContext(read('data/kungfu-santa-battle.js'),g);
 const forms=g.islandMonsterTemplates[990901].battle,ki={window:{}};vm.createContext(ki);vm.runInContext(read('data/santa-ki-effects.js'),ki);const KI=ki.window.SantaKi;assert.deepEqual([...KI.kinds].sort(),['dragon','kame','spirit']);assert.deepEqual([...forms].map(b=>+!!b.side+(b.ki?1:0)),[1,1,1,2,2]);assert.deepEqual([...forms].map(b=>[b.hp,b.title].join()),['80,爆衣變身','70,賽亞老人1','60,賽亞老人2','50,賽亞老人3','30,終極賽亞老人']);assert.equal(new Set([...forms].flatMap(b=>[b.gfx,b.sheet,b.art])).size,15);
 for(const b of forms){const f=g.islandMonsterFrames[b.gfx];assert.ok(g.nativeMonsterFiles.has(b.sheet)&&g.combatSoundData[b.gfx]);
 for(let d=0;d<8;d++)for(const c of ['idle','walk','attack','cast','special','death','transform']){const l=f['d'+d+'/'+c],sheet=['special','transform'].includes(c)||(d===1||d===5)&&['idle','walk'].includes(c)?b.sheet:b.side;assert.ok(l?.length>=7,d+c);for(const r of l)assert.ok(r[0]===sheet&&g.nativeMonsterFiles.has(sheet)&&r[9][0]===2.4&&r[9][1]===(d>0&&d<5)&&(r[6]+r[3])*2.4<=4097&&r[5]>0);}
 for(const [i,r] of f['d3/attack'].entries()){const o=f['d7/attack'][i];assert.equal(r[1],-o[1]-o[3],'面向右側以腳底為軸鏡射');assert.equal(r[6],o[6]);}
 for(let d=0;d<8;d++)for(const c of KI.kinds)assert.equal(!!f['d'+d+'/'+c],!!b.ki,b.title+d+c);}
 const html=read('index.html');assert.ok(html.indexOf('data/kungfu-santa.js')<html.indexOf('data/kungfu-santa-battle.js')&&html.includes('data/santa-ki-effects.js'));assert.ok(/setTarget,damage,playEffect,playKi,/.test(read('data/island-monsters.js')));
});
test('功夫聖誕老人變身強度：各階段攻擊倍率，不疊加狂暴，乘上 GM 倍率',()=>{
 const g={islandMonsterFrames:{},islandMonsterTemplates:{990901:{}},nativeMonsterFiles:new Set(),combatSoundData:{990901:{}}};g.window=g;vm.createContext(g);vm.runInContext(read('data/kungfu-santa-battle.js'),g);vm.runInContext(read('data/boss-combat.js'),g);
 const B=g.BossCombat,mob=(form,power=1,extra={})=>({form,hp:form===5?1:90,spawn:{boss:true,arena:{power},npc:{level:100,hp:100,battle:g.islandMonsterTemplates[990901].battle},...extra}});
 for(const k of [null,{type:1},{type:2}]){const base=B.scale(mob(0),k,1000);for(const [i,x] of [1,1.5,2,2.5,3,5].entries()){assert.equal(B.scale(mob(i),k,1000),base*x,'階段 '+i);assert.equal(B.scale(mob(i,2),k,1000),base*x*2);}}
 const plain=mob(0);plain.hp=1;assert.equal(B.scale(plain,null,1000),2760,'其他世界 BOSS 低血量狂暴照舊');
 const minion={hp:90,spawn:{arena:{power:1},npc:{level:100,hp:100}}};assert.equal(B.scale(minion,null,1000),1000,'小怪不受影響');
});
