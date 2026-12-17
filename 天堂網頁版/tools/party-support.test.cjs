const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function setup(){
 let t=300000;
 const callbacks=[],node=()=>({append(){},replaceChildren(){},classList:{toggle(){}},dataset:{}});
 const c={worldX:10,worldY:10,hp:1000,maxHp:1000,mp:123,activeCharacterId:'hero',gameFlowState:'playing',
  CharacterActions:{dead:false},Date:{now:()=>t},performance:{now:()=>t},movementTime:()=>t,IslandCombat:{clearShot:()=>true},
  IslandMonsters:{botList:[],playEffect(){}},updateReferenceHud(){},OilParasolRules:{skillIds:{}},
  setInterval:f=>callbacks.push(f),document:{createElement:node,head:node(),querySelector:()=>null},
  DBGameRules:{syncVitals(){}},interfaceCatalog:{skills:[]},OwnedInventory:{items:[]}};
 c.window=c;vm.createContext(c);
 for(const file of ['player-skill-data','player-ability-rules','class-buffs','party-support','npc-social'])
  vm.runInContext(fs.readFileSync(__dirname+'/../data/'+file+'.js','utf8'),c,{filename:file});
 callbacks.find(f=>f.name==='tick')();
 function add(ids,role='法師'){
  const b={x:11,y:10,hp:500,spawn:{mapId:0,npc:{name:role+c.IslandMonsters.botList.length,hp:500,level:55,mp:300}},
   fp:{look:{role},ready:0}};
  if(ids){
   b.fp.merc=b.spawn.npc.name;
   b.fp.mercMagic={role,skills:ids.map(i=>vm.runInContext('playerSkillData.skills['+i+']',c)),mp:300,cooldowns:new Map(),mpRecoveryAt:t+5000};
  }
  c.IslandMonsters.botList.push(b);c.NpcSocial.adopt(b);return b;
 }
 return {c,add,step:(b,ms=0,move=()=>false)=>c.NpcSocial.update(b,t+=ms,move)};
}
test('NPC and hired healer share target lock, learned spells and MP costs',()=>{
 const {c,add,step}=setup(),a=add(),b=add([35]);
 c.hp=100;step(a);assert.equal(a.fp.mercMagic.mp,460-20);assert.ok(c.hp>200);
 const after=c.hp;step(b);assert.equal(c.hp,after);assert.equal(b.fp.mercMagic.mp,300);
 step(b,1600);assert.ok(c.hp>after);assert.equal(b.fp.mercMagic.mp,280);assert.equal(c.mp,123);
});
test('party haste works without player action and refreshes only near expiry',()=>{
 const {c,add,step}=setup(),a=add([43]),b=add([43]);
 step(a);assert.ok(c.ClassBuffs.active(43));assert.equal(a.fp.mercMagic.mp,260);
 step(b);assert.equal(b.fp.mercMagic.mp,300);step(b,1186000);assert.equal(b.fp.mercMagic.mp,260);
});
test('group heals include pets and summons but exclude other maps and dead allies',()=>{
 const {c,add,step}=setup(),a=add([49,19]);
 const pet=(hp,mapId=0)=>({x:10,y:10,spawn:{npc:{hp:200},mapId},hp});
 c.Pets={mobs:[pet(10),pet(0)]};c.Summons={mobs:[pet(80),pet(10,2)]};c.hp=300;step(a);
 assert.equal(a.fp.mercMagic.mp,250);assert.ok(c.hp>300&&c.Pets.mobs[0].hp>10&&c.Summons.mobs[0].hp>80);
 assert.equal(c.Pets.mobs[1].hp,0);assert.equal(c.Summons.mobs[1].hp,10);
});
test('attack stance, mana reserve, range and offline expiry',()=>{
 const {c,add,step}=setup(),b=add([19]);c.hp=600;c.PartySupport.select(b,'攻擊型');step(b);assert.equal(c.hp,600);
 c.PartySupport.select(b,'平衡型');b.fp.mercMagic.mp=45;step(b,500);assert.equal(c.hp,600);
 c.hp=100;b.x=30;let moved=false;step(b,500,()=>moved=true);assert.ok(moved);assert.equal(c.hp,100);
 b.x=11;step(b,500);assert.ok(c.hp>100);
 const r=c.PartySupport.sample(c.performance.now()),result=c.PartySupport.replay(r,600000);
 assert.equal(result.healed,2);assert.equal(result.spent,30);
 r.support[0].remaining=1000;assert.equal(c.PartySupport.replay(r,600000).healed,0);
});
test('party panel cycles all four modes, protection targets the attacker first',()=>{
 const {c,add,step}=setup(),b=add([],'妖精');
 function node(){return {style:{},children:[],append(...x){this.children.push(...x)},replaceChildren(...x){this.children=x},
  setAttribute(k,v){this[k]=v},getBoundingClientRect:()=>({top:0,left:0,width:500,height:700})}}
 const game=node();game.querySelector=()=>null;
 c.document={createElement:node,querySelector:()=>game};c.ResizeObserver=class{observe(){}};
 vm.runInContext(fs.readFileSync(__dirname+'/../data/party-hud.js','utf8'),c);
 const [controls,panels]=game.children[0].children;controls.children[0].onclick();
 for(const next of ['輔助型','保護型','攻擊型','平衡型','輔助型','保護型']){
  panels.children[0].children[0].children[2].onclick({stopPropagation(){}});
  assert.equal(b.fp.mode,next);
 }
 c.WorldMaps={monsterSafe:()=>false};c.setTimeout=()=>{};
 const enemy={x:11,y:11,hp:100,spawn:{mapId:0},alert:true};
 c.IslandMonsters.target={...enemy,alert:false};c.IslandMonsters.nearest=(r,valid)=>valid(enemy)?enemy:null;
 step(b);assert.equal(b.fp.partyTarget,enemy);
});
test('offline buff renewal shares the party timer and restores caster MP',()=>{
 const {c,add,step}=setup(),a=add([43]),b=add([43]);
 step(a);step(b);const r=c.PartySupport.sample(c.performance.now());
 const result=c.PartySupport.replay(r,1200000);
 assert.equal(result.renewed,1);assert.equal(result.spent,40);
 c.PartySupport.settle(result);assert.equal(a.fp.mercMagic.mp,263);assert.equal(b.fp.mercMagic.mp,300);
});
test('targeted haste accelerates summon steps and attacks without bonus damage or stacking',()=>{
 const {c,step}=setup(),mob={hp:100,x:11,y:10,spawn:{ally:true,npc:{name:'黑豹',hp:100,attack:1000,walk:1000,gfx:1}}};
 c.IslandMonsters.support=mob;c.PlayerSkills={knows:()=>true};
 c.CharacterActions.skillBlocked=()=>false;c.CharacterActions.play=()=>true;
 c.TransformCards={canCast:true};c.OilParasolRules.skills={};c.OwnedInventory.castCost=s=>{c.mp-=s.mp;return true};
 assert.ok(c.ClassBuffs.cast(43,{support:true,manual:true}));assert.equal(c.mp,83);
 assert.equal(c.ClassBuffs.active(43),false);assert.equal(c.ClassBuffs.allyOut(mob,100),100);
 assert.equal(c.ClassBuffs.allyHasted({...mob}),false);
 function part(file,start,end){
  const src=fs.readFileSync(__dirname+'/../data/'+file+'.js','utf8');
  vm.runInContext(src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start))),c);
 }
 Object.assign(c,{steps:[[1,0]],islandMonsterFrames:{1:{'d0/walk':[]}},usable:()=>true,canTraverse:()=>true,
  enemyFor:()=>({hp:10,x:12,y:10,spawn:{npc:{}}}),dist:()=>1,faceEnemy(){},setTimeout(){},NativeCombatRules:{physical:()=>({})}});
 part('island-monsters','function startStep(','function stepToward(');
 part('summons','function update(mob,t,stepToward)','// ---- monsters fighting back');
 for(const [t,expected] of [[300000,755],[301000,755],[1500000,1000]]){
  if(t===301000)mob.petHasteUntil=302000;
  assert.ok(c.startStep(mob,0,t));assert.equal(mob.step.end-t,expected);mob.step=null;
  c.update(mob,t);assert.equal(mob.ready-t,expected);
 }
});
