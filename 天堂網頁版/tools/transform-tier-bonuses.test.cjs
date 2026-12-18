const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx={panel(){},document:{addEventListener(){}},EquipmentSets:{read:()=>({})},OwnedInventory:{items:[]},
 monsterActionIndex:{},weaponMorphModes:{},weaponMorphFrames:{}};
ctx.window=ctx;
vm.createContext(ctx);
const run=f=>vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',f+'.js'),'utf8'),ctx,{filename:f});
for(const f of ['interface-catalog','item-use-data','db-native-catalog','giran-crafting-data','db-active-settings','removed-items',
 'transform-cards-data','extra-transform-cards-data','purple-guard-cards','removed-transform-cards','death-knight-card-bonuses',
 'transcendent-card-bonuses','transform-weapon-rules','transform-rarity'])run(f);
const book=vm.runInContext('transformCardBook',ctx);
const preserved=()=>JSON.stringify(book.map(c=>c.g>3?c:[c.n,c.g,c.p,c.unavailable]));
const before=preserved();
for(const f of ['transform-tier-bonuses','player-ability-data','player-ability-rules','player-ranged-rules','db-game-rules'])run(f);
test('三階速度、加成與評分不倒掛，保留卡名、限制與高階卡',()=>{
 assert.equal(preserved(),before);
 let previous=0;
 for(const [g,n,attack,cast,move] of [[1,29,[5,15],[0,10],[0,2]],[2,15,[16,25],[10,18],[3,5]],[3,19,[26,38],[19,28],[6,8]]]){
  const group=book.filter(c=>c.g===g);
  assert.equal(group.length,n);
  for(const c of group){
   for(const [key,[min,max]] of [['attack',attack],['cast',cast],['move',move]]){
    const speed=c[key+'SpeedPct'];
    assert.ok(speed>=min&&speed<=max,c.n);
   }
   assert.ok(c.powerScore>previous,c.n);
   const row=ctx.DBGameRules.rows('system_poly_orginal').find(r=>r.gfxId===c.p.gfx);
   assert.ok(c.fx.includes('最大HP +'+row.addMaxHP)&&c.fx.includes('最大MP +'+row.addMaxMP),c.n);
   assert.equal(Math.max(row.addDmg,row.addBowDmg,c.magicDamageBonus),g,c.n);
   assert.equal(Math.max(row.addHit,row.addBowHit,c.magicHitBonus),g,c.n);
  }
  previous=Math.max(...group.map(c=>c.powerScore));
 }
});
test('實際物理與魔法加成依變身切換，治療不吃魔法傷害',()=>{
 const select=name=>ctx.activeTransformCard=book.find(c=>c.n===name);
 const r=ctx.PlayerRangedRules,m=ctx.PlayerAbilityRules;
 select('死亡騎士');
 assert.equal(ctx.DBGameRules.damageBonus(false),2);
 assert.equal(r.meleeHitBonus(10,[]),2);
 select('銀光巡守');
 assert.equal(ctx.DBGameRules.damageBonus(true),3);
 assert.equal(r.hitBonus(10,[],{}),3);
 assert.equal(ctx.DBGameRules.damageBonus(false),0);
 select('銀光法師');
 const amount=healing=>m.magicAmount({},null,{raw:100,healing,rng:()=>.8,profile:{attributes:{int:10,wis:10}}}).amount;
 assert.equal(m.magicHitBonus(),3);
 assert.equal(amount(false),103);
 assert.equal(amount(true),100);
 ctx.activeTransformCard=null;
 assert.equal(m.magicHitBonus(),0);
 assert.equal(amount(false),100);
});
