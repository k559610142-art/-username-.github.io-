// Run after rarity assignment and before DBGameRules copies the combat tables.
(()=>{
 const table=dbActiveSettings.system_poly_orginal;
 const columns=table.columns.map(c=>c.name);
 const byGfx=new Map(table.rows.map(row=>[row[columns.indexOf('gfxId')],row]));
 const tiers={
  1:{attack:[5,15],cast:[0,10],move:[0,2],hp:10,mp:5},
  2:{attack:[16,25],cast:[10,18],move:[3,5],hp:30,mp:20},
  3:{attack:[26,38],cast:[19,28],move:[6,8],hp:60,mp:35}
 };
 const labels={addStr:'力量',addDex:'敏捷',addCon:'體質',addInt:'智力',addWis:'精神',addCha:'魅力',
  addMaxHP:'最大HP',addMaxMP:'最大MP',addDmg:'近距離傷害',addHit:'近距離命中',
  addBowDmg:'遠距離傷害',addBowHit:'遠距離命中',magicDamage:'魔法傷害',magicHit:'魔法命中'};
 const replaced=new Set([...Object.values(labels),'HP','MP','攻擊速度','移動速度','施展速度','施法速度']);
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
   group.forEach((card,i)=>{card[key+'SpeedPct']=lo+Math.round((values[i]-min)*(hi-lo)/(max-min||1));});
  }
 }
 for(const card of cards){
  const g=card.g,tier=tiers[g],gfx=card.p.gfx;
  const bow=transformWeaponRules[gfx]?.bowOnly;
  const mage=card.p.m!==0&&/法師|思克巴|西瑪|卡士柏|巴土瑟|馬庫爾|長老|長者/.test(card.n);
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
  bonus[primary]=Math.max(g-1,bonus[primary]);
  bonus[damage]=Math.max(g,bonus[damage]);
  bonus[hit]=Math.max(g,bonus[hit]);
  for(const [key,value] of Object.entries(bonus)){
   const i=columns.indexOf(key);
   if(i>=0)row[i]=value;
  }
  card.attributeBonuses=Object.fromEntries(['str','dex','con','int','wis','cha'].map(k=>
   [k,bonus['add'+k[0].toUpperCase()+k.slice(1)]]));
  card.magicDamageBonus=bonus.magicDamage;
  card.magicHitBonus=bonus.magicHit;
  const extras=[...card.fx,...(card.pb?.fx||[])].filter(s=>!replaced.has(s.split('+')[0].replace(/\s/g,'')));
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
})();
