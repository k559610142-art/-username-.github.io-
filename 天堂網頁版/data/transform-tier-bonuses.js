// Run after rarity assignment and before DBGameRules copies the combat tables.
(()=>{
 const table=dbActiveSettings.system_poly_orginal;
 const columns=table.columns.map(c=>c.name);
 const byGfx=new Map(table.rows.map(row=>[row[columns.indexOf('gfxId')],row]));
 const tiers={
  1:{attack:[5,15],cast:[0,10],move:[0,2],hp:10,mp:5},
  2:{attack:[16,25],cast:[10,18],move:[3,5],hp:30,mp:20},
  3:{attack:[26,38],cast:[19,28],move:[6,8],hp:60,mp:35},
  4:{attack:[39,48],cast:[29,33],move:[9,10],hp:100,mp:70,maxMp:100,base:4},
  5:{attack:[49,58],cast:[34,38],move:[11,12],hp:180,mp:120,maxMp:180,base:5},
  6:{attack:[59,68],cast:[39,42],move:[13,15],hp:300,mp:200,maxMp:300,base:7}
 };
 const labels={addStr:'力量',addDex:'敏捷',addCon:'體質',addInt:'智力',addWis:'精神',addCha:'魅力',
  addMaxHP:'最大HP',addMaxMP:'最大MP',addDmg:'近距離傷害',addHit:'近距離命中',
  addBowDmg:'遠距離傷害',addBowHit:'遠距離命中',magicDamage:'魔法傷害',magicHit:'魔法命中'};
 const replaced=new Set([...Object.values(labels),'HP','MP','STR','攻擊速度','移動速度','施展速度','施法速度']);
 const specials={
  '魔法防禦力':'addMr','傷害減免':'reduction_dmg','抗性':'resist','魔法增幅力':'sp',
  '無視傷害減免':'pierce','遠距離暴擊':'bowCrit','命中':'accuracy',
  '無視近距離迴避力':'ignoreDodge','無視遠距離迴避力':'ignoreEr','狀態傷害量增加':'dot',
  'PVP傷害減免':'pkReduction','PVP物理防禦力':'pkAc','PVP近距離傷害':'pkMelee',
  'PVP遠距離傷害':'pkBow','PVP魔法增幅力':'pkSp','PVP魔法傷害':'pkMagic','PVP魔法命中':'pkMagicHit'
 };
 const attributes=['addStr','addDex','addCon','addInt','addWis','addCha'];
 const shared=new Set(transformCardBook.filter((c,i,list)=>list.some(b=>b!==c&&b.p.gfx===c.p.gfx)).map(c=>c.p.gfx));
 const cards=transformCardBook.filter(c=>tiers[c.g]);
 const speeds=[['attack','攻擊速度'],['cast','施展速度'],['move','移動速度']];
 // Preserve each speed's relative ordering within its original tier.
 for(const [key,label] of speeds){
  for(const [g,tier] of Object.entries(tiers)){
   const group=cards.filter(c=>c.g===Number(g));
   const values=group.map(c=>Math.max(0,c[key+'SpeedPct']||0,...[...c.fx,...(c.pb?.fx||[])]
    .map(s=>s.replace(/\s/g,'').replace('施法速度','施展速度'))
    .filter(s=>s.startsWith(label+'+')).map(s=>parseFloat(s.split('+')[1])||0)));
   const min=Math.min(...values),max=Math.max(...values),[lo,hi]=tier[key];
   group.forEach((card,i)=>{card[key+'SpeedPct']=min===max&&values[i]>=hi?hi:lo+Math.round((values[i]-min)*(hi-lo)/(max-min||1));});
  }
 }
 for(const card of cards){
  const g=card.g,tier=tiers[g],gfx=card.p.gfx;
  const bow=transformWeaponRules[gfx]?.bowOnly||card.p.w===256||/^(紫警衛\(弓\)|真女?妖精)$/.test(card.n);
  const mage=card.p.m!==0&&(/法師|思克巴|西瑪|卡士柏|巴土瑟|馬庫爾|長老|長者/.test(card.n)||
   g>=4&&/陰陽師|幻術|艾莉絲|巫妖|潔尼斯|幻象眼魔|大不死鳥|舊版賽尼斯/.test(card.n));
  const primary=bow?'addDex':mage?'addInt':'addStr';
  const damage=bow?'addBowDmg':mage?'magicDamage':'addDmg';
  const hit=bow?'addBowHit':mage?'magicHit':'addHit';
  let row=byGfx.get(gfx);
  if(!row){
   row=columns.map(k=>k==='gfxId'?gfx:k==='note'?card.n:0);
   table.rows.push(row);
   byGfx.set(gfx,row);
  }
  const bonus=Object.fromEntries(Object.keys(labels).map(k=>[k,row[columns.indexOf(k)]||0]));
  bonus.addMaxHP=Math.max(tier.hp,bonus.addMaxHP,card.n==='食人妖精王'?20:0);
  bonus.addMaxMP=Math.max(tier.mp,bonus.addMaxMP,card.n==='巴土瑟'?20:card.n==='長老'?10:0);
  if(g<=3){
   bonus[primary]=Math.max(g-1,bonus[primary]);
   bonus[damage]=Math.max(g,bonus[damage]);
   bonus[hit]=Math.max(g,bonus[hit]);
  }else{
   // Keep the original six-stat and dual-weapon profiles. Higher tiers also
   // receive secondary stats so hybrid heroes don't outscore legends.
   const high=TransformRarity.score(card)>=(g===5?117:145);
   const value=tier.base+(g>4&&high?1:0);
   const hybrid=card.n==='特羅斯';
   for(const k of attributes){
    if(g>=5&&!hybrid)bonus[k]=g===5?4:6;
   }
   bonus[primary]=value;
   bonus[damage]=bonus[hit]=value;
   if(bonus.addDmg)bonus.addDmg=bonus.addHit=value;
   if(bonus.addBowDmg)bonus.addBowDmg=bonus.addBowHit=value;
   bonus.addMaxHP=tier.hp;
   bonus.addMaxMP=mage||high||bonus.addMaxMP>=tier.maxMp?tier.maxMp:tier.mp;
   if(hybrid){
    bonus.addDex=bonus.addInt=bonus.addStr=7;
    bonus.addBowDmg=bonus.addBowHit=bonus.magicDamage=bonus.magicHit=bonus.addDmg=bonus.addHit=7;
   }
  }
  for(const [key,value] of Object.entries(bonus)){
   const i=columns.indexOf(key);
   if(i>=0&&!shared.has(gfx))row[i]=value;
  }
  card.attributeBonuses=Object.fromEntries(['str','dex','con','int','wis','cha'].map(k=>
   [k,bonus['add'+k[0].toUpperCase()+k.slice(1)]]));
  card.magicDamageBonus=bonus.magicDamage;
  card.magicHitBonus=bonus.magicHit;
  const extras=[...card.fx,...(card.pb?.fx||[])].filter(s=>!replaced.has(s.split('+')[0].replace(/\s/g,'')));
  if(g>=4){
   const effects={};
   for(const text of extras){
    const [label,raw]=text.replace(/\s/g,'').split('+');
    const key=specials[label];
    if(key)effects[key]=parseFloat(raw);
   }
   card.specialBonuses=effects;
   card.spBonus=effects.sp||0;
   // Both grades of 戰將反王肯恩 use the same sprite ID.
   card.combatBonuses={...Object.fromEntries(columns.map((k,i)=>[k,row[i]])),...bonus,addMr:effects.addMr||0,reduction_dmg:effects.reduction_dmg||0};
  }
  card.fx=[
   ...speeds.map(([key,label])=>label+' +'+card[key+'SpeedPct']+'%'),
   ...Object.entries(labels).filter(([k])=>bonus[k]).map(([k,label])=>label+' +'+bonus[k]),
   ...new Set(extras)
  ];
  // All bonuses are now shown once in the main card detail.
  delete card.pb;
  card.bonusSource='變身階級與戰鬥定位';
  card.powerScore=TransformRarity.score(card);
 }
 // The current PK targets are hostile player bots. Pets and ordinary monsters
 // do not receive PvP modifiers, and piercing is limited by the target's DR.
 function pierce(npc){
  const reduction=Number(npc?.damageReduction??npc?.raw?.damage_reduction)||0;
  return Math.min(Math.max(0,reduction),window.activeTransformCard?.specialBonuses?.pierce||0);
 }
 function physical(amount,mob,bow,rng=Math.random){
  const effects=window.activeTransformCard?.specialBonuses;
  if(!effects||amount<=0)return {amount};
  if(mob.spawn.bot)amount+=(bow?effects.pkBow:effects.pkMelee)||0;
  const critical=!!(bow&&effects.bowCrit&&rng()*100<effects.bowCrit);
  if(critical)amount=Math.floor(amount*1.5);
  return {amount:amount+pierce(mob.spawn.npc),critical};
 }
 function statusDamage(amount,rng=Math.random){
  const pct=window.activeTransformCard?.specialBonuses?.dot;
  if(!pct)return amount;
  // Small periodic hits would always lose a fractional bonus to flooring.
  const extra=amount*pct/100;
  return amount+Math.floor(extra)+(rng()<extra%1?1:0);
 }
 window.TransformCombat={pierce,physical,statusDamage};
})();
