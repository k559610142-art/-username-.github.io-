const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
function setup(){
 const c={islandMonsterFrames:{},islandMonsterTemplates:{},nativeMonsterFiles:new Set(),combatSoundData:{},
  worldX:1,worldY:0,activeCharacterId:'test',gameFlowState:'playing',activeMapId:4,
  movementTime:()=>1000,movementAnimating:()=>true,setInterval(){},stats(){},mp:1000,
  game:{append(){}},document:{createElement:()=>({style:{}})},WorldMaps:{monsterSafe:()=>false},
  CharacterActions:{damage(n){c.damage+=n;}},CombatSound:{monsterAttack(){}},IslandCombat:{clearShot:()=>true},
  PlayerClassStats:{read:()=>({attributes:{},equipmentSets:{},level:1})},job:'騎士',DBGameRules:{rows:()=>[],reduction:()=>0},OwnedInventory:{items:[]},
  NativePotions:{sync(){},cancelHaste:()=>false},ClassBuffs:{silenced:()=>false,slowed:()=>false,invisible:()=>false,active:()=>false,ac:()=>0,mr:()=>0,dodge:()=>0,oilDodgeBonus:()=>0,onHurt:(m,d)=>d},
  IslandMonsters:{playEffect(){},playKi(kind,m,x,y,now,ms){c.calls.push([kind,ms]);}},calls:[],damage:0,
  performance:{now:()=>1000},Image:class{constructor(){this.complete=true;this.naturalWidth=1448;}}};
 c.window=c;vm.createContext(c);
 for(const f of ['sword-palace-arena','sword-emperor-art','sword-emperor','sword-emperor-release','world-boss-list','native-combat-rules','boss-combat','island-npc-ai'])vm.runInContext(read('data/'+f+'.js'),c);
 vm.runInContext('Math.random=()=>0',c);
 return c;
}
test('192 distinct body cells, exact file bounds and every effect cell',()=>{
 const c=setup(),frames=c.islandMonsterFrames[990943],unique=new Set();
 for(let d=0;d<8;d++)for(const action of ['idle','walk','attack','cast','hit','death']){
  const list=frames['d'+d+'/'+action];assert.equal(list.length,4);
  for(const f of list){const [file,x,y,w,h,ms,sx,sy]=f; const img=fs.readFileSync(path.join(root,'assets/native-monsters',file));assert.ok(sx+w<=img.readUInt32BE(16)&&sy+h<=img.readUInt32BE(20));assert.ok(x<0&&y<0&&ms>0&&!f[9]);unique.add([file,sx,sy].join(':'));}
 }
 assert.equal(unique.size,192);
 const cells=new Set(),pen={save(){},restore(){},drawImage(image,x,y,w,h,...dst){assert.ok(dst.every(Number.isFinite));cells.add([image.src,x,y,w,h].join(':'));}};
 for(const s of c.islandMonsterTemplates[990943].skills){
  for(let d=0;d<8;d++)assert.equal(frames['d'+d+'/'+s.clip].reduce((v,f)=>v+f[5],0),s.ms);
  if(s.ki!=='emperor-array')continue;
  for(let n=0;n<120;n++)c.SwordEmperorSkills.draw(pen,{ki:s.ki,cast:s.ms},s.ms*(n+.5)/120,300,300,400,400,1);
 }
 assert.equal(cells.size,24);
 for(const spec of Object.values(c.SWORD_EMPEROR_ART.effects)){const img=fs.readFileSync(path.join(root,'assets/skill-effects',spec.file));assert.equal(img.readUInt32BE(16),spec.cell*4);assert.equal(img.readUInt32BE(20),spec.cell*3);}
});
test('real NPC AI: health gates, range, exact impact timing, damage, MP and cooldown',()=>{
 const c=setup(),AI=c.IslandNpcAi,B=c.BossCombat,npc=c.islandMonsterTemplates[990943],m={x:0,y:0,homeX:0,homeY:0,hp:npc.hp,heading:4,spawn:{npc,boss:true,arena:{power:1}}};
 AI.playerActive(); AI.reset(m);m.alert=true;
 const steps=[[1,0],[0,1],[-1,0],[0,-1]],update=now=>AI.update(m,now,[m],steps,()=>false);
 const array=npc.skills.find(s=>s.ki==='emperor-array');
 assert.equal(AI.pickSkill(m,9,1000,3),undefined);assert.equal(AI.pickSkill(m,8,1000,3),array);
 update(1000);assert.equal(m.windup.skill,array);assert.equal(m.windup.at,2200);assert.deepEqual(Array.from(npc.skills,s=>s.spell.name),['九天十地無蒼生','大千諸仙弒魔訣','軒轅劍陣']);assert.equal(m.mp,7960);
 update(2199);assert.equal(c.damage,0);update(2200);assert.ok(c.damage>0);const first=c.damage;
 // 第二段：劍陣圖播完 2.4 秒後接九劍轟下，在第二張圖的 7/12 打中
 assert.equal(m.windup.at,5500);update(5499);assert.equal(c.damage,first);update(5500);assert.ok(c.damage>first);assert.equal(m.windup,null);
 assert.equal(m.skillUse.get(array.order).ready,12600);assert.equal(AI.pickSkill(m,1,12599,3),undefined);assert.equal(AI.pickSkill(m,1,12600,3),array);
 assert.equal(B.radius(array,m),8);assert.deepEqual(c.calls,[['emperor-array',6000]]);
 // 先畫完劍陣 12 格（在 BOSS 身上），再畫九劍 12 格（在目標身上）
 const seen=[],pen={save(){},restore(){},drawImage(image,x,y,w,h,dx){seen.push(image.src.match(/v1-(\w+)/)[1]+(dx<200?'@boss':'@target'));}};
 for(let t=10;t<6000;t+=50)c.SwordEmperorSkills.draw(pen,{ki:array.ki,cast:array.ms},t,300,300,900,300,1);
 assert.deepEqual([...new Set(seen)],['array@boss','ultimate@target']);
});
test('大千諸仙弒魔訣：先金字後動畫，目標中心 10 格，巨劍刺地時命中一次',()=>{
 const c=setup(),AI=c.IslandNpcAi,npc=c.islandMonsterTemplates[990943],s=npc.skills.find(k=>k.ki==='emperor-ultimate'),hurt=[];
 assert.equal(s.ms,8250);assert.equal(s.hits,undefined);npc.skills=[s];
 const m={x:0,y:0,homeX:0,homeY:0,hp:npc.hp*.6+1,heading:4,spawn:{npc,boss:true,arena:{power:1}}},steps=[[1,0],[0,1],[-1,0],[0,-1]];
 AI.playerActive();AI.reset(m);m.alert=true;
 assert.equal(AI.pickSkill(m,1,1000,3),undefined);m.hp=npc.hp*.6;assert.equal(AI.pickSkill(m,10,1000,3),s);assert.equal(AI.pickSkill(m,11,1000,3),undefined);assert.equal(c.BossCombat.radius(s,m),10);
 c.CharacterActions.damage=n=>hurt.push(n);for(let t=1000;t<=8540;t+=10)AI.update(m,t,[m],steps,()=>false);assert.equal(hurt.length,0);
 for(let t=8550;t<9240;t+=10)AI.update(m,t,[m],steps,()=>false);assert.equal(hurt.length,1);assert.equal(m.skillUse.get(0).ready,23650);
 const cells=[],pen={canvas:{width:780,height:1600},getTransform:()=>({a:2}),save(){},restore(){},fillRect(){},drawImage(image,x,y,w,h,...dst){assert.ok(dst.every(Number.isFinite));cells.push(image.src.match(/heaven(-title)?/)[0]+':'+x+','+y);}};
 for(let t=5;t<s.ms;t+=10)c.SwordEmperorSkills.draw(pen,{ki:s.ki,cast:s.ms},t,0,0,0,0,1);
 const order=[...new Set(cells)];assert.equal(order.length,27);assert.ok(order.slice(0,12).every(x=>x.startsWith('heaven-title')));assert.ok(order.slice(12).every(x=>x.startsWith('heaven:')));
});
test('九天十地無蒼生：20 格施放觸發、全戰場、剛好 10 段傷害',()=>{
 const c=setup(),AI=c.IslandNpcAi,npc=c.islandMonsterTemplates[990943],V=c.SwordEmperorSkills.VOID,s=npc.skills[0],hurt=[];
 assert.equal(s.spell.name,'九天十地無蒼生');assert.equal(s.hits.length,10);assert.equal(s.ms,8000);assert.ok(s.hits.every((h,i)=>h*s.ms>=V.title&&h<1&&(!i||h>s.hits[i-1])));
 const m={x:0,y:0,homeX:0,homeY:0,hp:npc.hp*.5+1,heading:4,spawn:{npc,boss:true,arena:{power:1}}},steps=[[1,0],[0,1],[-1,0],[0,-1]];
 AI.playerActive();AI.reset(m);m.alert=true;
 assert.notEqual(AI.pickSkill(m,1,1000,3),s);m.hp=npc.hp*.5;assert.equal(AI.pickSkill(m,20,1000,3),s);assert.notEqual(AI.pickSkill(m,21,1000,3),s);
 assert.equal(c.BossCombat.radius(s,m),20);assert.equal(c.BossCombat.fullBattle(m,s),true);assert.equal(c.BossCombat.fullBattle(m,npc.skills[1]),false);
 c.CharacterActions.damage=n=>hurt.push(n);const at=[];
 for(let t=1000;t<9000;t+=10){if(t===2000){c.worldX=50;c.IslandCombat.clearShot=()=>false;}const n=hurt.length;AI.update(m,t,[m],steps,()=>false);if(hurt.length>n)at.push(t);if(t===4990)assert.equal(hurt.length,0);}
 assert.equal(hurt.length,10);assert.ok(hurt.every(n=>n>0));assert.deepEqual(at,Array.from(V.hits,n=>1000+4000+(n-1)*200));
 c.worldX=1;c.IslandCombat.clearShot=()=>true;AI.reset(m);m.alert=true;m.hp=npc.hp*.5;hurt.length=0;AI.update(m,60000,[m],steps,()=>false);AI.update(m,64400,[m],steps,()=>false);assert.equal(hurt.length,1);
 c.CharacterActions.dead=true;for(let t=64500;t<68000;t+=100)AI.update(m,t,[m],steps,()=>false);assert.equal(hurt.length,1);
 // 每一格都畫得到，血字在技能動畫之前；畫面以整個視窗為準
 const cells=[],pen={canvas:{width:780,height:1600},getTransform:()=>({a:2}),save(){},restore(){},fillRect(...r){assert.deepEqual(r,[0,0,390,800]);},drawImage(image,x,y,w,h,...dst){assert.ok(dst.every(Number.isFinite));cells.push(image.src.match(/void-(\w+)/)[1]+':'+x+','+y);}};
 for(let t=5;t<8000;t+=10)c.SwordEmperorSkills.draw(pen,{ki:s.ki,cast:s.ms},t,0,0,0,0,1);
 const order=[...new Set(cells)];assert.equal(order.length,32);assert.ok(order.slice(0,12).every(x=>x.startsWith('title')));assert.ok(order.slice(12).every(x=>/^[12]:/.test(x)));
});
test('release protection, data load order and GM entry metadata',()=>{
 const c=setup();assert.ok(c.WORLD_BOSS_LIST.boss.some(r=>r[0]===990943));
 assert.equal(c.SwordPalaceArena.pending().length,0);
 assert.equal(c.SwordPalaceArena.verified(990943),false,'GM selection is separate from Storage QA');
 c.SWORD_EMPEROR_RELEASE.gmSelectableIds=[];vm.runInContext(read('data/world-boss-list.js'),c);
 assert.ok(!c.WORLD_BOSS_LIST.boss.some(r=>r[0]===990943));
 c.SWORD_EMPEROR_RELEASE.enabled=true;vm.runInContext(read('data/world-boss-list.js'),c);
 assert.deepEqual(Array.from(c.WORLD_BOSS_LIST.boss.find(r=>r[0]===990943)),[990943,'劍帝・軒轅無敵',140,20000000]);
 assert.equal(c.SwordPalaceArena.pending().length,5);
 c.SWORD_EMPEROR_RELEASE.arenaReadyIds=[148338];vm.runInContext(read('data/world-boss-list.js'),c);
 assert.deepEqual(Array.from(c.WORLD_BOSS_LIST.boss.find(r=>r[0]===148338)),[148338,'劍尊・劍寧兒',110,3000000]);
 assert.equal(c.WORLD_BOSS_LIST.boss.some(r=>r[0]===148339),false);
 const html=read('index.html'),gm=read('gm.html');
 assert.ok(html.indexOf('data/duel-bosses.js')<html.indexOf('data/sword-emperor-art.js')&&html.indexOf('data/sword-emperor-art.js')<html.indexOf('data/sword-emperor.js'));
 assert.ok(gm.indexOf('data/sword-emperor-release.js')<gm.indexOf('data/world-boss-list.js'));
});
