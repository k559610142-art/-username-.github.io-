const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'../data',file),'utf8');
function fixture(){
 let now=0;const calls=[],timers=[];
 const c={gameFlowState:'playing',activeCharacterId:'hero',activeMapId:4,worldX:10,worldY:10,
  hp:50,maxHp:100,mp:20,maxMp:100,stats(){},Math:Object.create(Math),movementTime:()=>now,
  setTimeout(fn,delay){timers.push({fn,at:now+delay});},CharacterActions:{dead:false},
  IslandMonsters:{playEffect(gfx){calls.push(gfx);return gfx!==7025;},playWeaponMagic(){calls.push('fallback')},damage(mob,amount){mob.hp-=amount;}},
  ClassBuffs:{mark(mob,id,duration){mob.status={id,duration};}}};
 c.window=c;vm.createContext(c);
 vm.runInContext(read('db-active-settings.js')+`
 const DBGameRules={rows(name){const {columns,rows}=dbActiveSettings[name];return rows.map(row=>Object.fromEntries(columns.map((col,i)=>[col.name,row[i]])));}};
 window.bindings=DBGameRules.rows('weapon_skill_in');
 `,c);
 vm.runInContext(read('player-ability-rules.js'),c);vm.runInContext(read('weapon-magic.js'),c);
 c.Math.random=()=>0;
 const mob={x:11,y:10,hp:1000,mp:100,spawn:{npc:{name:'測試怪',mr:0,ac:-10,undead:0}}},profile={attributes:{str:18,dex:14,int:12,wis:9,cha:8,con:12}};
 const weapon=(id,enchant=0)=>({item:{id},enchant});
 function advance(end){for(;;){timers.sort((a,b)=>a.at-b.at);const next=timers[0];if(!next||next.at>end)break;timers.shift();now=next.at;next.fn();}now=end;}
 return {c,mob,weapon,profile,calls,advance};
}
test('原武器對照表中可用的怪物戰鬥技能都有入口，底比斯每把觸發率依原表與精煉值',()=>{
 const {c,weapon}=fixture();
 const missing=c.bindings.filter(({item_id:id})=>!c.WeaponMagic.descriptions(weapon(id)).length).map(r=>r.item_id).sort((a,b)=>a-b);
 assert.deepEqual(Array.from(missing),[2,58,200002]);
 for(const [id,base] of [[265,4],[266,4],[267,4],[268,1]]){
  assert.equal(c.WeaponMagic.descriptions(weapon(id))[0].chance,base);
  assert.equal(c.WeaponMagic.descriptions(weapon(id,6))[0].chance,base+6);
 }
});
test('惡魔之吻分三段發動，沒有圖格會畫替代特效，換圖後取消剩餘效果',()=>{
 const {c,mob,weapon,profile,calls,advance}=fixture();
 const w=weapon(266,6);
 c.Math.random=()=>.1;assert.equal(c.WeaponMagic.onHit(mob,w,100,profile),0);advance(100);assert.equal(mob.hp,1000);
 c.Math.random=()=>.099;assert.equal(c.WeaponMagic.onHit(mob,w,100,profile),0);
 c.WeaponMagic.onHit(mob,w,100,profile);
 advance(2200);
 assert.equal(mob.hp,820);
 assert.deepEqual(calls,[7025,'fallback',7025,'fallback',7025,'fallback']);
 advance(4000);c.WeaponMagic.onHit(mob,w,100,profile);advance(4100);
 c.activeMapId=70;advance(7000);assert.equal(mob.hp,760);
});
test('原設定的直接魔法、吸血、吸魔與封印各自結算',()=>{
 const {c,mob,weapon,profile}=fixture();
 const cast=id=>c.WeaponMagic.onHit(mob,weapon(id),100,profile);
 assert.equal(cast(263),55);
 assert.equal(cast(12),0);assert.equal(c.hp,51);
 assert.equal(cast(126),0);assert.equal(c.mp,22);assert.equal(mob.mp,98);
 cast(47);assert.deepEqual({...mob.status},{id:64,duration:16000});
 assert.equal(cast(410131),0);mob.spawn.npc.undead=1;assert.equal(cast(410131),mob.hp);
});

test('四把首領傘共用機率上限、抗性和離線期望值，回復不超出上限',()=>{
 for(const [id,raw] of [[980024,87],[980029,57],[980034,57],[980039,67]]){
  const {c,mob,weapon,profile}=fixture();
  let shield=0,log;
  c.ClassBuffs.restoreParasolShield=n=>shield+=n;
  c.OfflineIdle={onParasolHit:(m,mean,dealt)=>log={mean,dealt}};
  c.hp=c.mp=97;
  for(const [plus,chance] of [[0,10],[1,10.5],[9,14.5],[10,15],[15,15]]){
   const w=weapon(id,plus);
   assert.equal(c.WeaponMagic.descriptions(w)[0].chance,chance);
   c.Math.random=()=>chance/100;
   assert.equal(c.WeaponMagic.onHit(mob,w,10,profile),0);
   assert.equal(log.mean,raw*chance/100);
   assert.equal(log.dealt,0);
   c.Math.random=()=>chance/100-.0001;
   assert.equal(c.WeaponMagic.onHit(mob,w,10,profile),raw);
   assert.equal(log.dealt,raw);
  }
  assert.equal(shield,id===980034?150:0);
  assert.equal(c.hp,id===980039?100:97);
  assert.equal(c.mp,id===980029?100:97);
  mob.spawn.npc.mr=100;
  assert.equal(c.WeaponMagic.onHit(mob,weapon(id,10),10,profile),Math.floor(raw/2));
  mob.hp=5;
  c.WeaponMagic.onHit(mob,weapon(id,10),10,profile);
  assert.deepEqual(log,{mean:0,dealt:0});
  assert.equal(c.WeaponMagic.onHit(mob,weapon(980038),10,profile),0);
 }
});

test('玄武守護能從零補盾，受擊扣盾並受最大值與時間限制',()=>{
 const {c}=fixture();
 let time=0;
 Object.assign(c,{INTERFACE_CATALOG:{items:[],skills:[]},ITEM_USE_RULES:{definitions:{}},job:'油傘女',OwnedInventory:{equippedWeaponType:'parasol'},now:()=>time,level:()=>55,knows:()=>false,oil:{shield:1},buffs:new Map()});
 c.IslandMonsters.playParasol=()=>{};
 const src=read('class-buffs.js');
 vm.runInContext(read('oil-parasol-rules.js')+'\n'+
  'let oilShield=0,oilShieldMax=0,oilShieldDollBonus=0,oilShieldBroken=false,owner=activeCharacterId;const on=id=>buffs.get(id)>now();'+
  'const PlayerClassStats={read:()=>({level:55,attributes:{wis:20},weapon:OilParasolRules.weapons.find(w=>w.id===980034)})};'+
  src.slice(src.indexOf(' const dollShieldBonus='),src.indexOf(' function mpr()')),c);
 c.restoreParasolShield(30);assert.equal(c.oilShieldStatus().current,30);
 assert.equal(c.absorbOilParasolDamage(15),0);assert.equal(c.oilShieldStatus().current,15);
 for(let i=0;i<10;i++)c.restoreParasolShield(30);
 assert.equal(c.oilShieldStatus().current,175);time=10001;assert.equal(c.absorbOilParasolDamage(20),20);
});

test('四把首領傘線上與離線傷害採敏捷，智力不影響',()=>{
 for(const id of [980024,980029,980034,980039]){
  const {c,mob,weapon,profile}=fixture(),w=weapon(id);
  let mean;c.OfflineIdle={onParasolHit:(m,n)=>mean=n};
  const hit=()=>[c.WeaponMagic.onHit(mob,w,10,profile),mean];
  const [base,expected]=hit();
  profile.attributes.int+=50;profile.attributes.dex++;
  assert.deepEqual(hit(),[base,expected]);
  profile.attributes.dex++;profile.sp=3;
  assert.deepEqual(hit(),[base+4,(base+4)*10/100]);
  assert.match(c.WeaponMagic.descriptions(w)[0].name,/敏捷/);
 }
});
