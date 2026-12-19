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
const preserved=()=>JSON.stringify(book.map(c=>c.g>6?c:[c.n,c.g,c.p,c.unavailable]));
const before=preserved();
const originalSpecials=new Map(book.filter(c=>c.g>=4&&c.g<=6).map(c=>[c.n,c.fx
 .filter(s=>/PVP|抗性|無視|暴擊|狀態傷害|^命中|魔法防禦力|傷害減免|增幅力/.test(s))]));
for(const f of ['transform-tier-bonuses','player-ability-data','player-ability-rules','player-ranged-rules','db-game-rules'])run(f);
test('前三階速度、加成與評分不倒掛，保留卡名、限制與超越卡',()=>{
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

Object.assign(ctx,{job:'騎士',setInterval(){},activeCharacterId:'test',activeVitalGrowth:{maxHp:500,maxMp:80},
 hp:500,mp:80,playerAttributes:{str:10,dex:10,int:10,wis:10,con:10,cha:10}});
ctx.OwnedInventory.owner='test';
run('player-class-stats');
ctx.PlayerClassStats=vm.runInContext('PlayerClassStats',ctx);
run('native-combat-rules');
const choose=name=>ctx.activeTransformCard=book.find(c=>c.n===name);
test('逐張檢查英雄、傳說、神話的圖鑑和實際戰鬥數值，評分一路檢查至超越',()=>{
 const limits={
  4:[[39,48],[29,33],[9,10],100,[70,100],[4,4]],
  5:[[49,58],[34,38],[11,12],180,[120,180],[5,6]],
  6:[[59,68],[39,42],[13,15],300,[200,300],[7,8]]
 };
 const range=(x,[lo,hi],name)=>assert.ok(x>=lo&&x<=hi,name+' '+x+' outside '+lo+'..'+hi);
 let previous=0;
 for(let g=1;g<=7;g++){
  const group=book.filter(c=>c.g===g);
  assert.ok(group.length);
  for(const card of group){
   const name=card.n;
   assert.ok(ctx.TransformRarity.score(card)>previous,name);
   if(!limits[g])continue;
   const [attack,cast,move,hp,mp,power]=limits[g];
   ctx.activeTransformCard=card;
   const display=new Map();
   for(const text of card.fx){
    const [key,value]=text.replace(/\s/g,'').split('+');
    assert.ok(!display.has(key),name+' '+key);
    display.set(key,parseFloat(value));
   }
   const match=(k,v)=>assert.equal(display.get(k)||0,v,name+' '+k);
   for(const [key,field,band] of [['攻擊速度','attackSpeedPct',attack],['施展速度','castSpeedPct',cast],['移動速度','moveSpeedPct',move]]){
    range(card[field],band,name);match(key,card[field]);
   }
   const stats=ctx.PlayerClassStats.read();
   for(const [k,label] of Object.entries({str:'力量',dex:'敏捷',int:'智力',con:'體質',wis:'精神',cha:'魅力'}))
    match(label,stats.attributes[k]-10);
   range(Math.max(...Object.values(stats.attributes))-10,power,name);
   ctx.DBGameRules.syncVitals();
   assert.equal(ctx.maxHp-500,hp,name);
   range(ctx.maxMp-80,mp,name);
   match('最大HP',ctx.maxHp-500);match('最大MP',ctx.maxMp-80);
   const vitals=ctx.NativeCombatRules.vitals();
   match('最大HP',vitals.polyHp);match('最大MP',vitals.polyMp);
   const damage=[ctx.DBGameRules.damageBonus(false),ctx.DBGameRules.damageBonus(true),card.magicDamageBonus];
   const hit=[ctx.PlayerRangedRules.meleeHitBonus(10,[]),ctx.PlayerRangedRules.hitBonus(10,[],{}),ctx.PlayerAbilityRules.magicHitBonus()];
   for(const [i,kind] of ['近距離','遠距離','魔法'].entries()){
    match(kind+'傷害',damage[i]);match(kind+'命中',hit[i]);
   }
   range(Math.max(...damage),power,name);range(Math.max(...hit),power,name);
   match('魔法增幅力',stats.sp);
   for(const effect of originalSpecials.get(name))assert.ok(card.fx.includes(effect),name+' '+effect);
   const specialKeys={'魔法防禦力':'addMr','傷害減免':'reduction_dmg','抗性':'resist','魔法增幅力':'sp',
    '無視傷害減免':'pierce','遠距離暴擊':'bowCrit','命中':'accuracy','無視近距離迴避力':'ignoreDodge',
    '無視遠距離迴避力':'ignoreEr','狀態傷害量增加':'dot','PVP傷害減免':'pkReduction','PVP物理防禦力':'pkAc',
    'PVP近距離傷害':'pkMelee','PVP遠距離傷害':'pkBow','PVP魔法增幅力':'pkSp','PVP魔法傷害':'pkMagic','PVP魔法命中':'pkMagicHit'};
   for(const [key,value] of display){
    if(/^(攻擊速度|施展速度|移動速度|力量|敏捷|體質|智力|精神|魅力|最大HP|最大MP|(近距離|遠距離|魔法)(傷害|命中))$/.test(key))continue;
    assert.equal(card.specialBonuses[specialKeys[key]],value,name+' 未對應圖鑑效果 '+key);
   }
   assert.equal(card.powerScore,ctx.TransformRarity.score(card),name);
  }
  previous=Math.max(...group.map(c=>ctx.TransformRarity.score(c)));
 }
 ctx.activeTransformCard=null;
});
test('正式入口的變身加成載入順序及戰鬥腳本語法',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const scripts=[...html.matchAll(/src="data\/([^"?]+\.js)/g)].map(m=>m[1]);
 const order=['transform-rarity','transform-tier-bonuses','transform-cards','db-game-rules'];
 let previous=-1;
 for(const name of order){
  const i=scripts.indexOf(name+'.js');
  assert.ok(i>previous,name);
  previous=i;
 }
 for(const name of ['class-buffs','fake-players','island-combat']){
  new vm.Script(fs.readFileSync(path.join(__dirname,'../data',name+'.js'),'utf8'),{filename:name});
 }
});
test('共用外觀的兩張肯恩切換後獨立生效',()=>{
 const a=choose('戰將反王肯恩');
 assert.equal(ctx.DBGameRules.damageBonus(false),6);
 const b=choose('神話・戰將反王肯恩');
 assert.equal(a.p.gfx,b.p.gfx);
 assert.equal(ctx.DBGameRules.damageBonus(false),7);
 ctx.activeTransformCard=a;
 assert.equal(ctx.NativeCombatRules.vitals().polyHp,180);
 ctx.activeTransformCard=null;
});
test('特殊效果只對指定目標生效，取消變身不殘留',()=>{
 const combat=ctx.TransformCombat,magic=ctx.PlayerAbilityRules,range=ctx.PlayerRangedRules;
 const npc={level:10,ac:-10,damageReduction:2,er:4,dodge:4},mob={spawn:{npc}},bot={spawn:{npc,bot:true}};
 const p={level:10,attributes:{int:10}},def=()=>ctx.NativeCombatRules.defense();
 choose('海露拜');
 assert.equal(combat.physical(100,mob,true,()=>.039).amount,152);
 assert.equal(combat.physical(100,mob,true,()=>.04).amount,102);
 assert.equal(range.chance(p,mob),45);
 choose('炎魔');
 assert.equal(range.meleeChance(p,mob),50);
 assert.equal(combat.statusDamage(100),103);
 choose('甘特');
 assert.equal(combat.physical(10,mob,false).amount,10);
 assert.equal(combat.physical(10,bot,false).amount,11);
 assert.equal(def().status.stone,5);
 choose('艾莉絲');
 assert.equal(magic.magicHitBonus(bot)-magic.magicHitBonus(mob),3);
 const cast=target=>magic.magicAmount({},target,{raw:100,rng:()=>.5,profile:p}).amount;
 assert.equal(cast(bot)-cast(mob),4);
 choose('克特');
 const k=def();
 ctx.activeTransformCard=null;
 // Compare at equal WIS: the card also grants WIS +6, which affects MR.
 ctx.playerAttributes.wis+=6;
 assert.equal(k.mr-def().mr,3);
 ctx.playerAttributes.wis-=6;
 assert.equal(k.reduction-def().reduction,1);
 assert.equal(range.meleeChance(p,mob),30);
 assert.equal(combat.physical(100,mob,true,()=>0).amount,100);
});
