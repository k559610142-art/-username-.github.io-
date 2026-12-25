const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
test('召喚物管理：指令、取消、存檔失敗、單隻與全部解除不影響寵物',()=>{
 const src=read('summons'),part=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
 const list=['summon','elemental','tame','zombie','hatchling','collar','shopPet','shadow'].map(kind=>({
  kind,until:kind==='zombie'?Infinity:61000,mob:{x:4,y:0,hp:30,spawn:{npc:{hp:60,name:kind}}}
 }));
 let confirmed=false,save=false,paused=false,moves=0,hit,damage=0;
 const removed=[],buttons=[];
 function el(tag,cls,text){
  const node={style:{},text,append(){},replaceChildren(){},addEventListener(){},setAttribute(){},showModal(){this.open=true;}};
  if(tag==='button')buttons.push(node);
  return node;
 }
 const c={gameFlowState:'playing',owner:'a',activeCharacterId:'a',allies:list,worldX:0,worldY:0,game:el(),
  uiElement:el,setInterval(){},movementTime:()=>1000,now:()=>1000,confirm:()=>confirmed,
  AssistSystem:{pauseSummons(){return paused=save;}},IslandCombat:{clearShot:()=>true},
  IslandMonsters:{removeAlly:m=>removed.push(m),playEffect(){},target:{x:5,y:0,hp:100,spawn:{npc:{ac:0}}},damage(){damage++;}},
  NativeCombatRules:{physical:()=>({hit:true,damage:1})},setTimeout(fn){hit=fn},dist:(x,y,a,b)=>Math.max(Math.abs(x-a),Math.abs(y-b))};
 c.window=c;vm.createContext(c);
 vm.runInContext(part(' const managedKinds',' function capacity(')+part(' function managed(',' function release(')+part(' function enemyFor(',' // ---- monsters fighting back')+';window.Summons={managed,command,capacity:()=>({})};',c);
 vm.runInContext(read('pet-collection'),c);
 c.PetCollection.openSummons();
 const click=text=>buttons.filter(b=>b.text===text).at(-1).onclick();
 const m=list[0].mob,step=()=>{moves++;return true};
 assert.equal(c.managed().length,5);
 click('全部待命');c.update(m,1000,step);assert.equal(moves,0);assert.equal(hit,undefined);
 click('全部跟隨');c.update(m,1000,step);assert.equal(moves,1);assert.equal(hit,undefined);
 click('全部攻擊');c.update(m,1000,step);click('全部待命');hit();assert.equal(damage,0);
 click('全部攻擊');c.update(m,3000,step);hit();assert.equal(damage,1);
 click('全部解除召喚');assert.equal(c.managed().length,5);
 confirmed=true;click('全部解除召喚');assert.equal(removed.length,0);assert.equal(c.managed().length,5);
 save=true;click('解除召喚');assert.equal(c.managed().length,4);assert.equal(paused,true);
 click('全部解除召喚');assert.equal(removed.length,5);assert.equal(c.managed().length,0);
 assert.deepEqual(c.allies.map(a=>a.kind),['collar','shopPet','shadow']);
});
test('共用魅力、黑豹、戒指及舊存檔均遵守 3＋5 上限',()=>{
 const c={activeCharacterId:'test',activeCharacterLevel:72,gameFlowState:'playing',worldX:0,worldY:0,
  document:{createElement:()=>({}),head:{append(){}}},setInterval(){},movementTime:()=>100,
  IslandMonsters:{occupied:()=>false,addAlly(){},removeAlly(){},hasMob:()=>true,playEffect(){}},
  IslandNpcAi:{reset(){}},tile:()=>1,OwnedInventory:{items:[],skills:{element:'火'}},
  islandMonsterTemplates:new Proxy({},{get:()=>({hp:100,gfx:3049})}),islandMonsterFrames:{3049:true},
  PlayerClassStats:{read:()=>({attributes:{cha:c.cha}})},cha:100};
 c.window=c;vm.createContext(c);
 vm.runInContext(read('summons').replace('return {capacity,managed','return {tick,choose:(i,n=5)=>{chosen=i;quantity=n},pet:()=>allies.push({kind:"collar",cost:6,mob:{spawn:{npcId:1}}}),capacity,managed'),c);
 const s=c.Summons;s.tick();
 s.prepare('summon',{})();
 assert.equal(s.capacity().summons,5);
 for(const kind of ['summon','elemental','greater','tame','zombie'])assert.match(s.prepare(kind,{}),/5 隻/);
 for(let i=0;i<3;i++)s.pet();
 assert.equal(s.capacity().total,8);assert.equal(s.capacity().available,0);
 assert.equal(s.freePetSlots(),0);assert.match(s.petSpaceError(),/3 隻/);s.release();
 c.cha=62;c.OwnedInventory.items=[{key:'armor:20284',slot:'ring'}];s.choose(30);
 s.prepare('summon',{})();assert.equal(s.capacity().spent,50);assert.equal(s.freePetSlots(),3);
 for(let i=0;i<3;i++)s.pet();
 assert.equal(s.capacity().spent,68);assert.equal(s.capacity().free,0);assert.equal(s.capacity().summonSlots,4);
 assert.match(s.prepare('elemental',{}),/魅力不足/);s.release();
 for(const order of [[-1,30],[30,-1]]){
  c.cha=68;
  for(let i=0;i<3;i++)s.pet();
  for(const index of order){s.choose(index,1);s.prepare('summon',{})();}
  assert.equal(s.capacity().spent,74);assert.equal(s.capacity().summons,2);
  assert.ok(s.managed().some(a=>a.mob.spawn.npcId===81240));
  assert.ok(s.managed().some(a=>a.mob.spawn.npcId===81228));s.release();
 }
 for(const index of [28,29,30]){
  c.cha=62;for(let i=0;i<3;i++)s.pet();
  s.choose(index);s.prepare('summon',{})();assert.equal(s.capacity().summons,1);s.release();
 }
 c.cha=61;for(let i=0;i<3;i++)s.pet();
 s.choose(30);assert.match(s.prepare('summon',{}),/魅力不足/);s.release();
 c.activeCharacterLevel=71;s.choose(30);assert.match(s.prepare('summon',{}),/等級不足/);c.activeCharacterLevel=72;
 c.cha=61;s.choose(30);s.prepare('summon',{})();assert.equal(s.freePetSlots(),2);s.release();
 c.cha=100;s.choose(0);s.prepare('summon',{})();assert.equal(s.capacity().summons,5);s.release();
 c.activeCharacterId='next';s.restore('next',Array.from({length:10},()=>({kind:'summon',npcId:81210,hp:50,cost:6,left:10000})));
 s.tick();assert.equal(s.capacity().summons,5);
});
test('競技場內寵物留在寵物空間，離場後以原血量回來；召喚物不受影響',()=>{
 const said=[],c={activeCharacterId:'a',activeCharacterLevel:72,gameFlowState:'playing',worldX:0,worldY:0,CharacterActions:{dead:false},Colosseum:{inside:false},
  document:{createElement:()=>({}),head:{append(){}}},setInterval(){},movementTime:()=>100,toast:t=>said.push(t),
  IslandMonsters:{occupied:()=>false,addAlly(){},removeAlly(){},hasMob:()=>true,playEffect(){}},IslandNpcAi:{reset(){}},tile:()=>1,
  OwnedInventory:{items:[],skills:{},owner:'a',collection:['k']},AccountCollections:{reserved:()=>false},MythicPets:{},
  TdjSystems:{petActives:[7],petProfile:()=>({})},MonsterPetCollars:{species:id=>id,template:()=>({name:'狼'}),byNpc:new Map([[7,{key:'k'}]]),remainingCooldown:()=>0,stats:()=>({maxHp:500,physicalAttack:1,level:1})},
  islandMonsterTemplates:new Proxy({},{get:()=>({hp:100,gfx:3049,name:'狼'})}),islandMonsterFrames:{3049:true},PlayerClassStats:{read:()=>({attributes:{cha:100}})}};
 c.window=c;vm.createContext(c);
 vm.runInContext(read('summons').replace('return {capacity,managed','return {tick,choose:(i,n=5)=>{chosen=i;quantity=n},capacity,managed'),c);
 const s=c.Summons;s.tick();assert.equal(s.battlePets.length,1);s.battlePets[0].hp=123;s.prepare('summon',{})();const summoned=s.capacity().summons;assert.ok(summoned>0);
 c.Colosseum.inside=true;s.tick();assert.equal(s.battlePets.length,0);assert.equal(s.capacity().summons,summoned);assert.equal(s.freePetSlots(),0);
 assert.match(s.petSpaceError(),/競技場/);assert.equal(s.toggleRegisteredPet(7),false);s.tick();assert.equal(s.battlePets.length,0);
 c.Colosseum.inside=false;s.tick();assert.equal(s.battlePets.length,1);assert.equal(s.battlePets[0].hp,123);s.tick();assert.equal(s.battlePets.length,1);
 c.Colosseum.inside=true;s.tick();c.TdjSystems.petActives=[];c.Colosseum.inside=false;s.tick();assert.equal(s.battlePets.length,0);
});
test('寵物欄：已召喚的排最前，其次是勾選出戰的，其餘維持原順序',()=>{
 const src=read('pet-collection'),line=src.match(/const rank=p=>[^\n]+/)[0],sort=src.match(/pets\.sort\([^\n]+/)[0];
 const pets=[1,2,3,4,5].map(npcId=>({npcId})),out=vm.runInNewContext(line+sort+'pets.map(p=>p.npcId)',{pets,team:[3,5],active:id=>id===5});
 assert.deepEqual([...out],[5,3,1,2,4]);
});
test('寵物經驗：打到過就各得 1，不論誰收尾；沒打到、已倒下不給，也不重複給',()=>{
 const src=read('summons'),isl=read('island-monsters'),got=[];
 const pet=id=>({hp:10,petStats:{level:1},petName:id,spawn:{npcId:id,ally:true,npc:{}}}),a=pet('甲'),b=pet('乙'),miss=pet('沒打到'),down=pet('倒下');down.hp=0;
 const c={allies:[a,b,miss,down].map(mob=>({mob,kind:'collar'})),TdjSystems:{updatePet:id=>{got.push(id);return true;}},GameEntry:{},applyPetGrowth(){},toast(){},protectedBoss:()=>false,corpses:[],now:()=>0,
  islandMonsterFrames:{},movementTime:()=>0,monsterRespawnMinimum:()=>0,selected:null,directions:[],loadSheet(){}};
 c.window=c;vm.createContext(c);const cut=(s,from,to)=>s.slice(s.indexOf(from),s.indexOf(to,s.indexOf(from)));
 vm.runInContext(cut(src,' function killed(mob)',' // ---- ally AI')+cut(isl,'  function markDead(','  // 2026-11-21 傷害數字')+';window.Summons={killed,growPets};',c);
 const mob=()=>({hp:1,x:0,y:0,heading:0,spawn:{npcId:1,mapId:0,respawn:[1,1],npc:{kind:'L1Monster'}},petGrowthAttackers:new Set([a,b,down])});
 c.markDead(mob());assert.deepEqual(got.splice(0),['甲','乙'],'傭兵或隊友收尾');
 const m=mob();c.killed(m);c.markDead(m);assert.deepEqual(got.splice(0),['甲','乙'],'角色或寵物收尾只給一次');
 const none=mob();delete none.petGrowthAttackers;c.markDead(none);assert.deepEqual(got,[]);
});
