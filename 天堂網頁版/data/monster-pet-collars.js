// Collar IDs are tied to the summon template IDs so new entries do not change older items.
const MonsterPetCollars=(()=>{
 const pets=[
  [45034,'牧羊犬'],[45042,'杜賓狗'],[45046,'小獵犬'],[45047,'聖伯納犬'],[45053,'哈士奇'],
  [45039,'貓'],[45048,'狐狸'],[45049,'暴走兔'],[46042,'袋鼠'],[45101,'鱷魚'],
  [45237,'魔狼'],[45252,'魔熊'],[45267,'冰原老虎'],[45243,'奇岩冰原老虎'],[46127,'歐熊'],
  [45068,'漂浮之眼'],[45115,'巨蟻'],[45325,'奇岩奇美拉'],[45381,'邪惡蜥蜴'],[45024,'狼人'],
  [45144,'蜥蜴人'],[45079,'冰原狼人'],[45192,'鼠人'],[45284,'火焰戰士'],[45291,'火焰弓箭手'],
  [45122,'骷髏弓箭手'],[45294,'雪怪'],[46129,'雪人'],[46133,'高崙冰石人'],[45416,'地之牙'],
  [45419,'水之牙'],[45418,'風之牙'],[45549,'閃電球'],[45259,'毒蠍'],[45482,'炎魔的小惡魔'],
  [45322,'活鎧甲'],[45174,'鬼魂'],[45223,'食人妖精'],[45276,'強盜'],[97096,'海洋飛龍'],[45313,'虎男']
 ];
 const base=[
  [72,8,7],[66,10,8],[58,7,10],[108,8,5],[84,9,7],[45,6,12],[56,8,11],[50,9,10],[86,11,8],[120,11,5],
  [94,14,9],[138,15,6],[109,16,11],[118,18,10],[145,13,7],[54,7,18],[96,9,6],[127,19,10],[102,12,8],[88,13,9],
  [80,11,11],[112,15,9],[60,8,13],[116,18,8],[68,14,15],[63,12,14],[131,12,6],[125,10,7],[165,14,5],[142,15,6],
  [110,12,9],[77,12,14],[65,14,13],[76,13,9],[85,18,10],[152,16,6],[70,10,14],[139,19,7],[78,11,8],[220,23,13],[92,14,11]
 ];
 const growth=[
  [10,2,2],[9,3,2],[7,2,3],[16,2,1],[12,2,2],[6,1,4],[8,2,3],[7,3,3],[11,3,2],[17,3,1],
  [12,4,2],[19,4,1],[13,4,3],[14,5,2],[20,3,1],[7,1,5],[14,2,1],[16,5,2],[13,3,2],[11,4,2],
  [10,3,3],[14,4,2],[8,2,4],[15,5,1],[8,4,4],[7,3,4],[18,3,1],[17,2,2],[22,3,1],[18,4,1],
  [12,3,2],[9,3,4],[8,4,3],[10,4,2],[10,5,2],[20,4,1],[9,2,4],[18,5,1],[10,3,2],[18,5,2],[11,4,3]
 ];
 const deathCooldownMs=10*60*1000;
 // 各星級的等級上限。升星保留等級與經驗，等級成長只算一次，再乘上星級加成。
 const starCaps=[50,50,50,55,60,65,80],maxStar=starCaps.length-1;
 const promotions=[
  {count:3,gold:10000000,potions:100},{count:2,gold:10000000,potions:100},{count:3,gold:20000000,potions:200},
  {count:4,gold:30000000,potions:500},{count:5,gold:40000000,potions:1000},{count:6,gold:50000000,potions:3000,minAptitude:80}
 ];
 const starOf=record=>Number.isInteger(record?.star)&&record.star>0?Math.min(maxStar,record.star):0;
 // 升下一級需要的經驗：50 級以前是等級 ×10；50 級起用下表（50→51、51→52…），64→65 起每級 100,000。後台 tm_shop_pet_max_xp 的累積值要一致。
 const lateXp=[5000,10000,15000,20000,25000,30000,35000,40000,40000,50000,60000,70000,80000,90000];
 const needXp=level=>level<50?10*level:lateXp[level-50]??100000;
 const levelXp=[0,0];for(let level=1;level<starCaps[maxStar];level++)levelXp[level+1]=levelXp[level]+needXp(level); // 到達該級的累積經驗
 const maxXpOf=record=>levelXp[starCaps[starOf(record)]];
 const goldKey='etcitem:40308',potionKey='etcitem:60219';
 const held=(rows,key)=>rows.reduce((sum,row)=>sum+(row.key===key&&!row.slot?row.count:0),0);
 const payPromotion=(rows,rule)=>takeItems(rows,[[goldKey,rule.gold],[potionKey,rule.potions]]);
 // 扣除背包道具，數量不足時回傳 null。
 function takeItems(rows,costs){
  const next=rows.map(row=>({...row}));
  for(let [key,left] of costs){
   for(const row of next){
    if(!left)break;
    if(row.key!==key||row.slot)continue;
    const taken=Math.min(left,row.count);
    row.count-=taken;left-=taken;
   }
   if(left)return null;
  }
  return next.filter(row=>row.count>0);
 }
 // 材料須與主寵同星級並達到該星級的等級上限，不限種類。
 function canSacrifice(target,record){
  const star=starOf(target),rule=promotions[star];
  return !!rule&&!!record&&!record.absorbed&&starOf(record)===star&&record.xp>=maxXpOf(record)&&record.aptitude>=(rule.minAptitude||0);
 }
 const canPromote=record=>!!promotions[starOf(record)]&&!record.absorbed&&record.xp>=maxXpOf(record);
 // 回傳空字串代表恢復原名，null 代表名稱無效。
 function cleanName(value){
  const name=String(value??'').trim().replace(/\s+/g,' ');
  return Array.from(name).length<=12&&!/[<>&^|"'\\\p{C}]/u.test(name)?name:null;
 }
 const remainingCooldown=profile=>Math.max(0,(profile?.cooldownUntil||0)-Date.now());
 const normalize=name=>String(name||'').replace(/\s+/g,'');
 const byKey=new Map(),byNpc=new Map(),byName=new Map();
 for(const [index,[npcId,name]] of pets.entries()){
  const id=1000000+npcId,key='etcitem:'+id;
  const pet={id,key,npcId,name,aptitude:50,base:base[index],growth:growth[index]};
  byKey.set(key,pet);byNpc.set(npcId,pet);byName.set(normalize(name),pet);
  addItem(pet,name+'寵物項圈');
  pet.variants=Array.from({length:100},(_,index)=>{
   const aptitude=index+1,id=5000000+npcId*100+index,key='etcitem:'+id;
   const variant={...pet,id,key,aptitude,registrationKey:pet.key};
   byKey.set(key,variant);
   addItem(variant,name+'寵物項圈（資質 '+aptitude+'）');
   return variant;
  });
 }
 function addItem({id,key},name){
  INTERFACE_CATALOG.items.push({id,kind:'etcitem',name,type:'petcollar',
   icon:'assets/interface/client-icons/487.png',weight:0,sourceRules:{trade:1}});
  ITEM_USE_RULES.definitions[key]={handler:'0',useType:'petcollar',stackable:true,minLevel:0,maxLevel:0,bless:1};
 }
 // 寵物經驗卡：在寵物空間對已收回的寵物使用。商城寵物由後台 tm_use_pet_xp_card 處理，數值要一致。
 const xpCards=new Map([[990911,100,'#3f9b57','#1c5a30'],[990912,200,'#3d7fc4','#1b4378'],[990913,500,'#b0579c','#642458']].map(([id,amount,light,dark])=>{
  const key='etcitem:'+id,name='寵物經驗卡（+'+amount+'）';
  const icon='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="'+light+'"/><stop offset="1" stop-color="'+dark+'"/></linearGradient></defs><rect x="11" y="3" width="42" height="58" rx="5" fill="url(#g)" stroke="#e7c169" stroke-width="3"/><g fill="#fff1c4"><ellipse cx="32" cy="31" rx="9" ry="7.5"/><circle cx="20.500" cy="22.500" r="4"/><circle cx="28" cy="15.500" r="4.300"/><circle cx="36.500" cy="15.500" r="4.300"/><circle cx="43.500" cy="22.500" r="4"/></g><text x="32" y="54" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#fff">+'+amount+'</text></svg>');
  INTERFACE_CATALOG.items.push({id,kind:'etcitem',name,type:'other',icon,weight:0,sourceRules:{trade:1},
   description:'在寵物空間使用，寵物經驗 +'+amount+'。寵物須先收回，出戰中或已滿級時無法使用。'});
  ITEM_USE_RULES.definitions[key]={handler:'0',useType:'none',stackable:true,minLevel:0,maxLevel:0,bless:1};
  return [key,{key,name,amount,icon}];
 }));
 // 練到目前星級上限最多用得到幾張。
 const xpCardLimit=(record,key)=>Math.ceil(Math.max(0,maxXpOf(record)-record.xp)/xpCards.get(key).amount);
 function eligiblePet(spawn){
  if(!spawn?.npc||spawn.npc.kind!=='L1Monster'||spawn.resident||spawn.ally||spawn.bot||spawn.boss||spawn.quest||spawn.decoration||/BOSS/i.test(spawn.npc.name))return null;
  return byNpc.get(spawn.npcId)||byName.get(normalize(spawn.npc.name))||null;
 }
 function drop(spawn){
  const pet=eligiblePet(spawn);
  return pet?[{id:pet.id,min:1,max:1,chance:500,fixedRate:true}]:[];
 }
 function rollItem(id,rng=Math.random){
  const pet=byKey.get('etcitem:'+id);
  return pet?.variants?.[Math.min(99,Math.floor(rng()*100))]?.id??id;
 }
 // 舊寵物沿用 NPC 編號。新個體使用負數，末五位為物種編號。
 const species=id=>id<0?-id%100000:id;
 const template=id=>byNpc.get(species(id));
 function profiles(records){
  const valid={};
  for(const [id,record] of Object.entries(records||{})){
   if(!Number.isSafeInteger(+id)||!template(+id))continue;
   if(record?.absorbed){valid[id]={absorbed:true};continue;}
   if(!Number.isInteger(record?.aptitude)||record.aptitude<1||record.aptitude>100||
    !Number.isInteger(record.xp)||record.xp<0)continue;
   const {cooldownUntil}=record;
   const star=starOf(record),name=typeof record.name==='string'&&cleanName(record.name);
   valid[id]={aptitude:record.aptitude,xp:Math.min(maxXpOf(record),record.xp),
    ...(star?{star}:{}),...(name?{name}:{}),
    ...(Number.isSafeInteger(cooldownUntil)&&cooldownUntil>0?{cooldownUntil}:{})};
  }
  return valid;
 }
 function calculateStats(pet,record={aptitude:50,xp:0},id=record.id??pet.npcId??pet.id){
  const {aptitude,xp}=record,star=starOf(record),maxLevel=starCaps[star];
  let level=1;while(level<maxLevel&&xp>=levelXp[level+1])level++;
  const multiplier=150+aptitude;
  // 個體編號與升級次數決定固定亂數序列。重登、離線補級及吸收資質都沿用原分配。
  let seed=2166136261;
  for(const ch of String(id))seed=Math.imul(seed^ch.charCodeAt(0),16777619);
  const scale=value=>Math.floor(value*multiplier/200);
  function bonuses(at){
   const steps=at-1;
   let extraAttack=0;
   for(let i=1;i<=steps;i++){
    let x=seed+Math.imul(i,0x9e3779b9);
    x=Math.imul(x^(x>>>16),0x7feb352d);
    x=Math.imul(x^(x>>>15),0x846ca68b);
    extraAttack+=x>>>31;
   }
   const fixed=steps*(pet.shop?2:1);
   // 商城寵物達到 5、10、…、50 級時固定加成，不受資質倍率影響。
   const bonus=pet.shop?3*Math.floor(at/5):0;
   return [scale(pet.growth[0]*steps),scale(fixed+extraAttack)+bonus,scale(fixed+steps-extraAttack)+bonus];
  }
  // 每星最大 HP、命中 +5%，普攻 +2%。
  const starPercent=[5,2,5].map(percent=>100+percent*star);
  const totals=at=>bonuses(at).map((grown,index)=>Math.floor((pet.base[index]+grown)*starPercent[index]/100));
  const current=totals(level),start=totals(1);
  const [maxHp,physicalAttack,accuracy]=current,[hp,attack,hit]=current.map((value,index)=>value-start[index]);
  return {star,maxLevel,maxMp:50+level+star*20,type:pet.growth[2]>pet.growth[1]?'補助型':'戰鬥型',aptitude,level,hp,attack,hit,maxHp,physicalAttack,accuracy,criticalRate:pet.shop?8:5,multiplier:multiplier/200,
   progress:xp-levelXp[level],required:level===maxLevel?0:needXp(level),
   next:level===maxLevel?null:totals(level+1).map((value,index)=>value-current[index])};
 }
 return {promotions,maxStar,starCaps,starOf,maxXpOf,levelXp,held,goldKey,potionKey,payPromotion,takeItems,xpCards,xpCardLimit,canSacrifice,canPromote,cleanName,species,template,byKey,byNpc,eligiblePet,drop,rollItem,profiles,calculateStats,deathCooldownMs,remainingCooldown,stats:(id,record)=>calculateStats(template(id),record,id)};
})();window.MonsterPetCollars=MonsterPetCollars;
