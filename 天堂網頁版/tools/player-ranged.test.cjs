const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f),'utf8');
test('弓以目前視窗實際可見的精靈圖為界，換畫面後即時重算',()=>{
  let width=100;
  const context=vm.createContext({document:{hidden:false},window:{activeMapId:0},getRenderedSceneView:()=>({width,height:80,zoom:1,ox:0,oy:0}),project:(x,y)=>[x,y],movementTime:()=>50,characterRenderScale:()=>1});
  const source=read('island-monsters.js');
  vm.runInContext(source.slice(source.indexOf('  function visibleInViewport('),source.indexOf('  function redrawSoon(')),context);
  const mob={x:104,y:40,hp:100,spawn:{mapId:0},lastDrawn:{fx:-7,fy:-20,sw:14,sh:20}};
  assert.equal(context.visibleInViewport(mob),true);
  width=90;
  assert.equal(context.visibleInViewport(mob),false);
  mob.step={x:60,y:40,start:0,end:100};
  assert.equal(context.visibleInViewport(mob),true);
  mob.spawn.mapId=4;
  assert.equal(context.visibleInViewport(mob),false);
});
function context(){const c={setInterval(){},job:'妖精',playerAttributes:{str:12,dex:10,con:12,wis:12,int:12,cha:12},activeCharacterLevel:30,INTERFACE_CATALOG:{items:[]},OilParasolRules:{isWeapon:()=>false},OwnedInventory:{items:[]},EquipmentSets:{read:()=>({hpr:0,mpr:0})},DBGameRules:{damageBonus:()=>2,rows:()=>[]},ClassBuffs:{stats:()=>({}),sp:()=>0,mpr:()=>0,onHit:()=>0},playerGearRecovery:{}};c.window=c;vm.createContext(c);vm.runInContext(read('item-properties.js'),c);vm.runInContext(read('player-ranged-rules.js'),c);vm.runInContext(read('player-class-stats.js')+';this.profile=PlayerClassStats;',c);return c;}
test('原始 DEXD／DEXH 表與敏捷裝備、技能實際改變遠攻加成',()=>{const c=context(),r=c.PlayerRangedRules;for(const [dex,damage,hit]of [[7,2,-3],[8,2,-2],[9,3,-1],[10,3,0],[17,5,7],[18,6,8],[20,6,10],[21,7,11]]){assert.equal(r.dexBonus(dex).damage,damage);assert.equal(r.dexBonus(dex).hit,hit);}const base=c.profile.read();assert.equal(base.rangedBonus,8);c.OwnedInventory.items=[{slot:'glove',item:{nativeDb:true,bonuses:{dex:3},sourceRules:{bow_hit_modifier:2}}}];c.ClassBuffs.stats=()=>({dex:5});const buffed=c.profile.read();assert.equal(buffed.attributes.dex,18);assert.equal(buffed.rangedBonus,11);assert.equal(buffed.rangedHitBonus,10);});
test('遠攻按敏捷、等級與目標 AC 擲骰，命中率限制 5%～95%',()=>{const r=context().PlayerRangedRules,mob={spawn:{npc:{ac:-30}}},p={level:20,rangedHitBonus:0};assert.equal(r.chance(p,mob),5);assert.equal(r.chance({...p,rangedHitBonus:8},mob),40);assert.equal(r.chance({...p,level:30,rangedHitBonus:8},mob),90);let hits=0;for(let i=0;i<20;i++)hits+=r.hits({...p,rangedHitBonus:8},mob,()=>i/20);assert.equal(hits,8);assert.equal(r.chance({level:100,rangedHitBonus:100},mob),95);});
test('實際遠攻未命中仍消耗箭矢，不扣怪血、不觸發武器效果；近戰也必須通過命中判定',()=>{const c=context();let clock=1000,arrows=0,procs=0,hits=0,bow=true,visible=true;Object.assign(c,{localStorage:{getItem:()=>null},gameFlowState:'playing',activeCharacterId:'hero',worldX:10,worldY:10,originalWeaponRanges:{1:10},TransformCards:{canAttack:()=>true},CharacterActions:{dead:false,play:()=>true,skillBlocked:()=>false,attackBlocked:()=>false},movementTime:()=>clock,characterMovementBlocked:()=>false,movementAnimating:()=>false,navigationPath:[],characterHeadingForStep:()=>0,refreshCharacter(){},characterActionState:{duration:100},canTraverse:()=>true,IslandMonsters:{damage:()=>hits++,visibleInViewport:()=>visible},IslandNpcAi:{provoke(){}},Math:Object.create(Math)});c.Math.random=()=>0;c.DBGameRules.weaponProc=()=>{procs++;return 2;};c.OwnedInventory={get equippedWeaponType(){return bow?'bow':'sword';},items:[{slot:'weapon',item:{id:1,damage:[10,10],nativeDb:true,sourceRules:{}}},{count:10,item:{type:'arrow'}}],consumeArrow:()=>{arrows++;return true;}};vm.runInContext(read('island-combat.js')+';this.combat=IslandCombat;',c);const mob={x:11,y:10,hp:100,spawn:{npc:{ac:0}}};assert(c.combat.begin('once',mob));clock+=100;c.combat.tick();assert.equal(arrows,1);assert.equal(hits,0);assert.equal(procs,0);assert(mob.rangedMissUntil>clock);c.Math.random=()=>.99;c.combat.begin('once',mob);clock+=100;c.combat.tick();assert.equal(arrows,2);assert.equal(hits,1);assert.equal(procs,1);bow=false;c.Math.random=()=>0;c.combat.begin('once',mob);clock+=100;c.combat.tick();assert.equal(arrows,2);assert.equal(hits,1);c.Math.random=()=>.99;c.combat.begin('once',mob);clock+=100;c.combat.tick();assert.equal(hits,2);bow=true;visible=false;assert.equal(c.combat.begin('once',mob),false);assert.equal(arrows,2);visible=true;assert(c.combat.begin('once',mob));visible=false;clock+=100;c.combat.tick();assert.equal(arrows,3);assert.equal(hits,2);});

test('近戰命中有上下限，力量、裝備、強化及目標閃避確實生效',()=>{const c=context(),r=c.PlayerRangedRules,p={level:20,meleeHitBonus:0},m={spawn:{npc:{ac:-25}}};assert.equal(r.meleeChance(p,m),25);assert.equal(r.meleeChance({...p,meleeHitBonus:5},m),50);assert.equal(r.meleeChance({...p,level:200},m),95);assert.equal(r.meleeChance(p,{spawn:{npc:{ac:-100}}}),5);assert.equal(r.meleeHits(p,m,()=>0),false);assert.equal(r.meleeHits(p,m,()=>.999),true);assert(r.meleeHitBonus(20,[{slot:'weapon',enchant:6,item:{sourceRules:{hitmodifier:3}}}],{})>r.meleeHitBonus(10,[],{}));assert(r.meleeChance(p,{spawn:{npc:{ac:-25,dodge:2}}})<r.meleeChance(p,m));assert(r.chance({level:20,rangedHitBonus:0},{spawn:{npc:{ac:-25,er:2}}})<25);});

test('銀、米索莉、四屬性與奧里哈魯根箭只對不死系 1、3 加傷',()=>{
 const {arrowBonus,arrowMean}=context().PlayerRangedRules;
 for(const [id,min] of [[40743,0],[40744,1],[40745,0],[40746,5],[40747,5],[40748,10],[84077,5],[84078,5],[84079,5],[84080,5],[42007,0]]){
  const key='etcitem:'+id;
  assert.equal(arrowMean(key),min?(min+20)/2:0);
  for(const undead of [0,1,2,3,4,5]){
   const mob={hp:100,spawn:{npc:undead===3?{raw:{undead}}:{undead}}};
   const active=min&&[1,3].includes(undead);
   assert.equal(arrowBonus(key,mob,()=>0),active?min:0);
   assert.equal(arrowBonus(key,mob,()=>.9999),active?20:0);
   mob.spawn.bot=true;assert.equal(arrowBonus(key,mob),0);
  }
 }
});

test('三重矢跨堆扣箭，第二支未命中，第一與第三支逐支加傷',()=>{
 const c=context(),inventory=read('owned-inventory.js'),skills=read('class-buffs.js');
 const part=(a,b)=>inventory.slice(inventory.indexOf(a),inventory.indexOf(b,inventory.indexOf(a)));
 const damage=[],hits=[true,false,true];
 Object.assign(c,{entries:[{uid:'a',key:'etcitem:40744',count:1},{uid:'b',key:'etcitem:40748',count:2}],
  definition:()=>({type:'arrow'}),clone:structuredClone,mp:100,hp:100,transact:rows=>{c.entries=rows;return true;},
  mob:{hp:100,spawn:{npc:{undead:3,hp:100}}},id:132,t:0,IslandMonsters:{damage:(_,d)=>damage.push(d)},
  PlayerClassStats:{read:()=>({weapon:{damage:[1]},rangedBonus:0})}});
 c.Math=Object.create(Math);c.Math.random=()=>0;c.PlayerRangedRules.hits=()=>hits.shift();
 vm.runInContext(part(' function castCost(',' // unid：')+part(' function deduct(',' function pay('),c);
 vm.runInContext('PlayerClassStats.read=()=>({weapon:{damage:[1]},rangedBonus:0})',c);
 c.spentArrows=[];
 assert(c.castCost({arrows:3,mp:1,hp:0},undefined,c.spentArrows));
 assert.equal(c.entries.length,0);
 vm.runInContext(skills.slice(skills.indexOf('  if(id===132){'),skills.indexOf('  if(id===218){',skills.indexOf('  if(id===132){'))),c);
 assert.deepEqual(damage,[2,11]);
});
