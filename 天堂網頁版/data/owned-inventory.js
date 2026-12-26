// 角色持有物品；原始物品定義不是背包內容。所有變更與角色狀態一併保存。
window.OwnedInventory=(()=>{
 const catalog=new Map(INTERFACE_CATALOG.items.map(i=>[i.kind+':'+i.id,i])),rules=ITEM_USE_RULES,cooldowns=new Map();
 const inventoryCapacity=rules.maxSizeExclusive-1,warehouseCapacity=rules.warehouseCapacity??inventoryCapacity;
 let owner='',entries=[],warehouse=[],collection=[],skillState={ids:[],element:''},sequence=0;
 const isEquipmentKey=key=>/^(weapon|armor):/.test(key)&&!catalog.get(key)?.drillRate;
 for(const [key,rule] of Object.entries(rules.definitions))if(isEquipmentKey(key))rule.stackable=false;
 // 只處理本次實際新增的裝備，孔數跟隨 UID 存檔。
 function rollNewSockets(rows,start){
  for(let i=start;i<rows.length;i++){
   const row=rows[i];
   if(isEquipmentKey(row.key)&&slotFor(definition(row))&&!isTalisman(definition(row))&&row.socketCount===undefined)row.socketCount=1+Math.floor(Math.random()*3);
  }
 }
 function splitLegacyEquipment(rows){
  if(!Array.isArray(rows))return rows;
  if(INTERFACE_CATALOG.normalizeElementArrows)rows=INTERFACE_CATALOG.normalizeElementArrows(rows);
  const extra=rows.reduce((n,e)=>n+(isEquipmentKey(e?.key)&&Number.isSafeInteger(e.count)&&e.count>1?e.count-1:0),0);
  if(!extra)return rows;
  if(rows.length+extra>warehouseCapacity)return null;
  const used=new Set(rows.map(e=>e?.uid));
  return rows.flatMap(e=>{
   if(!isEquipmentKey(e?.key)||!Number.isSafeInteger(e.count)||e.count<=1)return [e];
   const copies=[{...e,count:1}];
   for(let i=1;i<e.count;i++){
    let uid;
    do{uid='item-'+Date.now().toString(36)+'-'+(++sequence).toString(36);}while(used.has(uid));
    used.add(uid);
    // 舊武器堆疊只有一筆強化資料，不能套用到拆出的每把武器。
    const copy=e.key.startsWith('weapon:')?{key:e.key,...(e.unid?{unid:true}:{})}:e;
    copies.push({...copy,uid,count:1,slot:null});
   }
   return copies;
  });
 }
 const money='etcitem:40308';
 const visiblyTypedScroll=key=>/^etcitem:(?:[12])?400(?:74|87)$/.test(key);
 const clone=a=>JSON.parse(JSON.stringify(a)),level=()=>Number(window.activeCharacterLevel)||1;
 const slots=['weapon','weapon2','helm','armor','tshirt','pants','cloak','glove','boots','shield','necklace','belt','earring','ring1','ring2','ring3','ring4','talisman','talisman2','talisman3'];
 // 護身符欄位（2026-12-25）：欄位名稱就是道具類型，三種各一格。只有列在這裡的道具可以穿戴；護身符沒有鑲嵌孔。
 const wearableTalismans=new Set([21230]),isTalisman=item=>/^talisman[23]?$/.test(item?.type||''); // 21230 耶誕鈴鐺（talisman3）
 // 2026-11-17 右手欄：盾牌、臂甲（guarder，也放 shield 欄）或戰士的第二把單手斧（weapon2），三選一。臂甲可以配雙手武器。
 const isAxe=item=>item?.kind==='weapon'&&!item.twoHand&&/斧/.test(item.name||''),isGuarder=item=>item?.type==='guarder';
 function slotFor(item){if(item.kind==='weapon')return 'weapon';if(item.kind!=='armor')return null;if(isTalisman(item))return wearableTalismans.has(item.id)?item.type:null;return {helmet:'helm',shirt:'tshirt',T:'tshirt',gloves:'glove',amulet:'necklace',ring:'ring1',ring2:'ring1',guarder:'shield'}[item.type]||(['helm','armor','tshirt','pants','cloak','glove','boots','shield','necklace','belt','earring'].includes(item.type)?item.type:null)}
 const definition=e=>catalog.get(e.key),presented=e=>{
  let item=catalog.get(e.key);
  if(e.bless===1&&item?.cursed)item={...item,name:item.baseName||item.name,icon:item.baseIcon||item.icon,cursed:false};
  else if(e.unid&&!visiblyTypedScroll(e.key)&&item?.baseName)item={...item,name:item.baseName,icon:item.baseIcon||item.icon,unidentified:true};
  item=window.WeaponBlessing?.present(item,e)||item;
  if(e.awakening)item=window.Awakening?.present(item,e.awakening)||item;
  item=window.ChristmasEvent?.present(item,e)||item; // 耶誕鈴鐺 +1～+9
  const attribute=window.ItemEffects?.elementInfo(e);
  return attribute?{...item,attribute}:item;
 },config=e=>({...rules.definitions[e.key],bless:e.bless??rules.definitions[e.key]?.bless});
 function normalizeEquipment(rows){
  if(!Array.isArray(rows))return rows;
  return rows.map(row=>{
   if(!isEquipmentKey(row?.key))return row;
   if(row.bless===0||row.unid&&!definition(row)?.cursed){
    row={...row};
    if(row.bless===0)row.bless=1;
    if(!definition(row)?.cursed)delete row.unid;
   }
   if(typeof row.enchant!=='number')return row;
   const limit=window.ItemEffects?.equipmentEnchantLimit?.(definition(row))??Infinity;
   return row.enchant>limit?{...row,enchant:limit}:row;
  });
 }
 function displayName(entry,{showZero=false}={}){
  const item=entry.item??presented(entry),refine=entry.enchant||0;
  const enchant=refine||showZero?(refine>=0?'+':'')+refine:'';
  if(item.kind!=='weapon')return (enchant?enchant+' ':'')+item.name;
  const soul=window.TdjSystems?.enchant?.soulOf?.(entry);
  const title=soul?'LV'+soul.lv+soul.data.boss:'';
  const blessed=entry.weaponBlessing==='blessed';
  const name=blessed?item.name.replace(/^祝福的 /,''):item.name;
  return (blessed?'祝福':'')+(item.attribute?.name||'')+title+enchant+name;
 }
 // 舊存檔可讀取原有格數，交易只允許維持或縮減超額格數。
 function validate(rows,role=null,charLevel=1,capacity=warehouseCapacity){
  if(!Array.isArray(rows)||rows.length>capacity)return '背包格式或容量有誤';
  const ids=new Set(),used=new Set();for(const e of rows){
   if(!e||typeof e.uid!=='string'||!e.uid||e.uid.length>80||ids.has(e.uid)||!catalog.has(e.key)||!Number.isSafeInteger(e.count)||e.count<=0||e.count>2147483647)return '背包物品資料有誤';ids.add(e.uid);
   const r=config(e),item=definition(e);if(!r)return '道具設定不存在';if(!r.stackable&&e.count!==1)return '非堆疊物品數量有誤';if(e.slot!==undefined&&e.slot!==null&&typeof e.slot!=='string')return '穿戴欄位格式有誤';
   if(e.socketCount!==undefined&&(!isEquipmentKey(e.key)||!Number.isInteger(e.socketCount)||e.socketCount<1||e.socketCount>3))return '裝備孔數有誤';
   if(e.awakening!==undefined&&(!isEquipmentKey(e.key)||!Number.isInteger(e.awakening)||e.awakening<1||e.awakening>4||e.count!==1))return '裝備覺醒資料有誤';
   if(e.weaponBlessing!==undefined&&(!['weapon','armor'].includes(item.kind)||!['blessed','damaged'].includes(e.weaponBlessing)))return '裝備祝福資料有誤';
   if(e.weaponBlessing==='damaged'&&e.slot)return '毀損的裝備無法穿戴';
   if((e.attributeScroll!==undefined||e.attributeRank!==undefined)&&
      (item.kind!=='weapon'||!/^etcitem:5626[1-4]$/.test(e.attributeScroll)||!Number.isInteger(e.attributeRank)||e.attributeRank<1||e.attributeRank>5))return '武器屬性資料有誤';
   if(e.slot){if(!slots.includes(e.slot)||used.has(e.slot)||!(e.slot===slotFor(item)||/^ring[1-4]$/.test(e.slot)&&slotFor(item)==='ring1'||e.slot==='weapon2'&&isAxe(item)&&(!role||role==='戰士')))return '穿戴欄位資料有誤';used.add(e.slot);if(role&&!CreationRules.canEquip(role,item))return '穿戴物品不符合職業';if(role&&(r.minLevel>charLevel||r.maxLevel&&charLevel>r.maxLevel))return '穿戴物品不符合等級'}
  }const weapon=rows.find(e=>e.slot==='weapon'),shield=rows.find(e=>e.slot==='shield');if(weapon&&definition(weapon).twoHand&&shield&&!isGuarder(definition(shield)))return '雙手武器與盾牌不能同時穿戴';if(used.has('weapon2')&&(used.has('shield')||weapon&&!isAxe(definition(weapon))))return '第二把斧頭只能配單手斧、右手不能再裝盾牌';if(role&&([...used].filter(s=>s.startsWith('ring')).length>(charLevel>=81?4:charLevel>=76?3:2)||charLevel<76&&(used.has('ring3')||used.has('ring4'))||charLevel<81&&used.has('ring4')))return '戒指欄位不符合角色等級';return null;
 }
 function visualMode(rows){const weapon=rows.find(e=>e.slot==='weapon'),item=weapon&&definition(weapon),modes=CharacterActions.available.weapons;if(!item)return 'unarmed';if(modes.includes(item.mode))return item.mode;const native={chainsword:'chainsword',kiringku:'kiringku',edoryu:'edoryu',claw:'claw',gauntlet:'gauntlet'}[item.type];if(native&&modes.includes(native))return native;if(/staff/.test(item.type)&&modes.includes('blunt'))return 'blunt';return 'unarmed'}
 function sync(){window.MonsterCards?.touch();window.DBGameRules?.syncVitals();window.MonsterCards?.syncPets();potions=entries.filter(e=>window.NativePotions?.isHealing(e.key)||rules.handlers[config(e).handler]?.kind==='hpGaussian').reduce((n,e)=>n+e.count,0);stats();if(typeof updateReferenceHud==='function')updateReferenceHud()}
 function refresh(){sync();if(window.FloatingWindows){FloatingWindows.refreshInventory();return;}if(document.querySelector('#panel.classic-panel:not([hidden])')&&typeof classicTab!=='undefined'&&['bag','equipment','status'].includes(classicTab))panel(classicTab)}
 function transact(next,effect={}){
  if(window.TmCloud?.gmMailClaiming&&!effect.gmMailClaim)return false;
  if(effect.warehouse&&window.TmCloud?.giftWarehouseSyncing){toast('正在接收 GM 禮物，請稍後再操作倉庫。');return false;}
  if(window.gameFlowState!=='playing'||!owner||owner!==window.activeCharacterId)return false;next=normalizeEquipment(next);const autoResult=effect.skipAutoSell?null:window.AutoSell?.processRows(next);if(autoResult?.error){toast(autoResult.error);return false;}if(autoResult)next=autoResult.rows;const error=validate(next,job,level(),Math.max(inventoryCapacity,entries.length));if(error){toast(error);return false}
  const old=entries,oldStorage=warehouse,oldCollection=collection,oldSkills=skillState,oldElixirs=window.activeElixirStats,oldAttributes=window.playerAttributes,oldBuffs=window.activePotionBuffs,oldX=worldX,oldY=worldY,oldHp=hp,oldMp=mp,oldMode=CharacterActions.weapon;
  const oldCards=window.MonsterCards?.state,nextCards=effect.monsterCards;
  entries=clone(next);if(nextCards)MonsterCards.install(nextCards);collection=effect.collection??collection;warehouse=effect.warehouse?normalizeEquipment(effect.warehouse):warehouse;skillState=effect.skills??skillState;window.activePotionBuffs=effect.potionBuffs??window.activePotionBuffs;hp=effect.hp??hp;mp=effect.mp??mp;
  if(effect.elixirStats){
    window.activeElixirStats=effect.elixirStats;
    window.playerAttributes=PlayerGrowth.attributesWithPoints(window.initialPlayerAttributes,[...window.activeStatAllocations,...effect.elixirStats]);
  }
  if(effect.position){worldX=effect.position.x;worldY=effect.position.y;}
  const mode=visualMode(entries);if(mode!==oldMode||CharacterActions.dead!==(hp<=0))CharacterActions.reset(mode);
  if(!window.GameEntry?.saveActive(effect.checkIn)){entries=old;if(oldCards)MonsterCards.install(oldCards);warehouse=oldStorage;collection=oldCollection;skillState=oldSkills;window.activeElixirStats=oldElixirs;window.playerAttributes=oldAttributes;window.activePotionBuffs=oldBuffs;hp=oldHp;mp=oldMp;worldX=oldX;worldY=oldY;if(CharacterActions.weapon!==oldMode||CharacterActions.dead!==(oldHp<=0))CharacterActions.reset(oldMode);sync();toast('儲存失敗，物品與狀態未變更。');return false}
  if(!effect.warehouse&&!effect.offline){
   const delta=(entries.find(e=>e.key===money)?.count||0)-(old.find(e=>e.key===money)?.count||0);
   if(delta||autoResult?.total)window.AssistSystem?.recordCoins?.(delta,autoResult?.total||0);
  }
  const arrow=effect.arrowUid&&entries.find(entry=>entry.uid===effect.arrowUid);
  if(arrow&&entries.length===old.length&&entries.every((entry,i)=>entry.uid===old[i].uid&&(entry===arrow||entry.count===old[i].count))){
   sync();
   refreshBagItemCount(arrow.uid,arrow.count);
  }else refresh();
  const saleGold=(effect.saleGold||0)+(autoResult?.total||0);
  if(saleGold>0)window.DailyQuests?.bump('sellGold',saleGold);
  return true;
 }
 function reward(gain,loot,consume=null,potionBuffs,restock,offline=false){
  const tdj=window.TdjSystems;
  const enchantLoot=tdj ? loot.filter(tdj.isEnchantLoot) : [];
  if(enchantLoot.length)loot=loot.filter(drop=>!tdj.isEnchantLoot(drop));
  const cardLoot=window.MonsterCards?loot.filter(MonsterCards.isLoot):[];
  if(cardLoot.length)loot=loot.filter(drop=>!MonsterCards.isLoot(drop));
  const autoLoot=window.AutoSell?.prepareLoot(loot);if(autoLoot?.error)return false;if(autoLoot)loot=autoLoot.rows;
  let next=clone(entries);
  const materials=Array.isArray(consume)?consume:consume===null?[]:[{uid:consume,count:1}];
  for(const {uid,count} of materials){
   const row=next.find(e=>e.uid===uid&&!e.slot);
   if(!row||!Number.isSafeInteger(count)||count<1||row.count<count)return false;
   deduct(next,uid,count);
  }
  if(restock){
   if(!pay(next,restock.cost))return false;
   for(const {key,count} of restock.stock)if(!addItems(next,key,count))return false;
  }
  for(const drop of loot){
   const candidate=clone(next);
   if(!addItems(candidate,drop.key,drop.count,true))return false;
   rollNewSockets(candidate,next.length);
   next=candidate;
  }
  const oldExperience=window.activeCharacterExperience,oldLevel=window.activeCharacterLevel;
  const previousVitals={hp,mp,maxHp,maxMp,growth:window.activeVitalGrowth};
  const experience=Math.min(PlayerProgression.maxExperience,oldExperience+gain);
  window.activeCharacterExperience=experience;
  window.activeCharacterLevel=PlayerProgression.levelFor(experience);
  PlayerGrowth.advance(window.activeCharacterLevel);
  const commit=()=>transact(next,{skills:DBGameRules.automaticSkills(job,window.activeCharacterLevel,skillState),potionBuffs,offline,saleGold:autoLoot?.total,...(cardLoot.length?{monsterCards:MonsterCards.credit(cardLoot)}:{})});
  const result=enchantLoot.length?tdj.creditEnchantLoot(enchantLoot,commit):commit();
  if(!result){window.activeCharacterExperience=oldExperience;window.activeCharacterLevel=oldLevel;hp=previousVitals.hp;mp=previousVitals.mp;maxHp=previousVitals.maxHp;maxMp=previousVitals.maxMp;window.activeVitalGrowth=previousVitals.growth;sync();}
  return result;
 }
 function consumeArrow(){
  const next=clone(entries),index=next.findIndex(e=>definition(e).type==='arrow');
  if(index<0)return false;
  const {uid:arrowUid,key}=next[index];
  if(--next[index].count===0)next.splice(index,1);
  if(!transact(next,{arrowUid}))return false;
  window.OfflineIdle?.onSupply(key,1);
  return key;
 }
 function activate(rows=[],storage=[],skills={ids:[],element:''},collected=[]){const error=validate(rows,job,level());if(error)throw Error(error);owner=window.activeCharacterId||'';entries=clone(normalizeEquipment(rows));collection=[...new Set((Array.isArray(collected)?collected:[]).filter(key=>['weapon','armor'].includes(catalog.get(key)?.kind)||window.MonsterPetCollars?.byKey.has(key)))];warehouse=clone(normalizeEquipment(storage));skillState=DBGameRules.automaticSkills(job,level(),clone(skills));cooldowns.clear();CharacterActions.reset(visualMode(entries));sync()}
 function learnSkill(uid,skill){
  const next=clone(entries);
  if(!deduct(next,uid,1))return false;
  return transact(next,{skills:{...skillState,ids:[...skillState.ids,skill]}});
 }
 // 不用書直接學會（2026-11-17：1～2 階魔法到等級自動學會，data/auto-magic.js）
 function grantSkills(list){const add=list.filter(id=>!skillState.ids.includes(id));if(!add.length)return false;return transact(clone(entries),{skills:{...skillState,ids:[...skillState.ids,...add]}});}
 // 提煉魔石（黑妖技能 100，2026-11-17）：背包裡等級最低的黑魔石（一～四級，40320～40323）消耗 1 顆，成功率 70／50／30／15%，成功得到高一級的黑魔石。
 const stoneRates=[.7,.5,.3,.15];
 function bringStone(tier=null,mpCost=0){const next=clone(entries),stone=next.filter(e=>!e.slot&&(tier===null?/^etcitem:4032[0-3]$/.test(e.key):e.key==='etcitem:'+(40318+tier))).sort((a,b)=>a.key.localeCompare(b.key))[0];if(!stone)return {error:'背包裡沒有可提煉的黑魔石（一～四級）。'};
  const lv=+stone.key.slice(-1),ok=Math.random()<stoneRates[lv];if(!deduct(next,stone.uid,1))return {error:'黑魔石無法使用。'};if(ok&&!addItems(next,'etcitem:'+(40321+lv),1))return {error:'背包空間不足。'};
  if(mp<mpCost)return {error:'魔力不足。'};
  return transact(next,{mp:mp-mpCost})?{ok,from:lv+1,to:lv+2}:{error:'儲存失敗。'};}
 function setElfElement(element){
  if(job!=='妖精'||level()<30||skillState.element||!['地','風','水','火'].includes(element))return false;
  return transact(clone(entries),{skills:{...skillState,element}});
 }
 // 解除精靈力（2026-11-17 使用者：妖精要可以更換屬性，照 DB 艾利溫對話 ellyonne11／12）：付天幣或回憶蠟燭回到「純真狀態」，
 //  已學的屬性魔法一併遺忘（「想學其他屬性，就必需遺忘已學習過的」），之後可重新選屬性。天幣費用每解除一次加倍（「次數越多越貴」）。
 const ELF_RESET_BASE=10000,ELF_RESET_MAX=1280000,CANDLES=['etcitem:49142','etcitem:49144'];
 function elfResetCost(){return Math.min(ELF_RESET_MAX,ELF_RESET_BASE*2**(skillState.resets||0))}
 function resetElfElement(useCandle){
  if(job!=='妖精'||!skillState.element)return false;
  const next=clone(entries);
  if(useCandle){const c=next.find(e=>CANDLES.includes(e.key)&&!e.slot);if(!c||!deduct(next,c.uid,1)){toast('沒有回憶蠟燭。');return false}}
  else if(!pay(next,elfResetCost())){toast('天幣不足，需要 '+elfResetCost().toLocaleString()+' 天幣。');return false}
  const books=playerSkillData.books,elemental=new Set(Object.values(books).filter(b=>b.element).map(b=>b.skill));
  return transact(next,{skills:{...skillState,element:'',ids:skillState.ids.filter(id=>!elemental.has(id)),resets:(skillState.resets||0)+(useCandle?0:1)}});
 }
 function castCost(skill,nextHp,spentArrows){
  const next=clone(entries);
  if(skill.enchantUid){const row=next.find(e=>e.uid===skill.enchantUid&&e.slot==='weapon'&&e.key.startsWith('weapon:'));if(!row||(row.enchant||0)>=6)return false;row.enchant=(row.enchant||0)+1;}
  const arrows=[];
  if(skill.arrows){let left=skill.arrows;for(const row of [...next])if(definition(row).type==='arrow'){const n=Math.min(left,row.count);if(!deduct(next,row.uid,n))return false;arrows.push([row.key,n]);left-=n;if(!left)break;}if(left)return false;}
  const mpCost=window.PlayerAbilityRules?.manaCost(skill)??skill.mp;
  if(mp<mpCost||hp<=skill.hp)return false;
  if(skill.materialCount){
   const key='etcitem:'+skill.material;
   let remaining=skill.materialCount;
   for(const row of [...next]){
    if(row.key!==key||row.slot)continue;
    const amount=Math.min(row.count,remaining);
    if(!deduct(next,row.uid,amount))return false;
    remaining-=amount;
    if(!remaining)break;
   }
   if(remaining)return false;
  }
  if(!transact(next,{hp:nextHp??hp-skill.hp,mp:mp-mpCost}))return false;
  for(const [key,count] of arrows){
   window.OfflineIdle?.onSupply(key,count);
   if(spentArrows)for(let i=0;i<count;i++)spentArrows.push(key);
  }
  return true;
 }
 // unid：怪物掉落的祝福／詛咒物品先未鑑定（blessed-item-names.js 給 baseName；item-identify.js 鑑定）
 function nextItemUid(rows){
  let uid;
  do{uid='item-'+Date.now().toString(36)+'-'+(++sequence).toString(36)}while(rows.some(e=>e.uid===uid));
  return uid;
 }
 function addItems(next,key,count,unid=false){
  if(!Number.isSafeInteger(count)||count<=0||count>2147483647)return false;
  const r=rules.definitions[key];if(!catalog.has(key)||!r)return false;let uid;
  const visible=visiblyTypedScroll(key);
  unid=!!(unid&&!visible&&catalog.get(key)?.baseName);const same=e=>e.key===key&&(visible||!!e.unid===unid);
  if(r.stackable&&next.some(same)){const e=next.find(same);if(e.count+count>2147483647)return false;if(visible)delete e.unid;e.count+=count;uid=e.uid}
  else{if(next.length+(r.stackable?1:count)>=rules.maxSizeExclusive){toast('背包容量不足。');return false}for(let i=0;i<(r.stackable?1:count);i++){uid=nextItemUid(next);next.push(unid?{uid,key,count:r.stackable?count:1,slot:null,unid:true}:{uid,key,count:r.stackable?count:1,slot:null})}}
  return uid;
 }
 function receive(kind,id,count=1){
  const next=clone(entries),uid=addItems(next,kind+':'+id,count);
  return uid&&transact(next)?uid:false;
 }
 function deduct(next,uid,count){
  const i=next.findIndex(e=>e.uid===uid&&!e.slot);
  if(i<0||next[i].count<count)return false;
  next[i].count-=count;
  if(!next[i].count)next.splice(i,1);
  return true;
 }
 function pay(next,count){
  return count===0||deduct(next,next.find(e=>e.key===money)?.uid,count);
 }
 function validateWarehouse(rows){
  return validate(rows)|| (rows.some(e=>e.slot)?'倉庫含有穿戴中的物品':null);
 }

 function moveWarehouseRows(requests,withdraw,fee){
  const next=clone(entries),storage=clone(warehouse);
  const from=withdraw?storage:next,to=withdraw?next:storage;
  if(!requests.length)return '沒有可移動的物品。';
  if(withdraw&&!pay(next,fee))return '需要 '+fee+' 天幣。';
  for(const {uid,quantity} of requests){
   const item=from.find(entry=>entry.uid===uid);
   if(!item||item.slot||item.locked)return '找不到物品，或物品正在穿戴／鎖定。';
   const count=quantity??item.count;
   if(!Number.isSafeInteger(count)||count<1||count>item.count)return '數量超過持有量，或格式不正確。';
   const stackKey=rules.definitions[item.key]?.stackable?storedStackKey(item):null;
   const stack=stackKey&&to.find(entry=>!entry.slot&&entry.key===item.key&&storedStackKey(entry)===stackKey);
   if(stack){
    if(stack.count+count>2147483647)return '欄位不足或堆疊已滿。';
    stack.count+=count;
   }else{
    if(to.length>=(withdraw?inventoryCapacity:warehouseCapacity))return '欄位不足或堆疊已滿。';
    const movedUid=count<item.count||to.some(entry=>entry.uid===uid)?nextItemUid([...next,...storage]):uid;
    to.push({...item,count,uid:movedUid,slot:null});
   }
   deduct(from,uid,count);
  }
  return transact(next,{warehouse:storage})?'':'存檔失敗，物品未移動。';
 }
 function transfer(uid,withdraw,fee,quantity){
  return moveWarehouseRows([{uid,quantity}],withdraw,fee);
 }
 function storeBatch(ids){
  if(new Set(ids).size!==ids.length||ids.some(id=>entries.find(e=>e.uid===id)?.key===money))return '存入清單有誤。';
  return moveWarehouseRows(ids.map(uid=>({uid})),false,0);
 }
 function transferMoney(quantity,withdraw){
  if(!Number.isSafeInteger(quantity)||quantity<1)return '請輸入要移動的天幣數量。';
  const source=withdraw?warehouse:entries,requests=[];
  let left=quantity;
  for(const row of source){
   if(row.key!==money||row.slot||row.locked)continue;
   const amount=Math.min(left,row.count);
   requests.push({uid:row.uid,quantity:amount});
   left-=amount;
   if(!left)break;
  }
  return left?'天幣不足。':moveWarehouseRows(requests,withdraw,0);
 }
 function sortWarehouse(){
  return transact(clone(entries),{warehouse:sortedItems(warehouse)})?'':'存檔失敗，倉庫未重新排列。';
 }
 function buyBatch(orders){
  if(!Array.isArray(orders)||!orders.length)return '請先勾選要購買的道具。';
  let total=0;
  for(const {count,cost} of orders){
   if(!Number.isSafeInteger(count)||count<1||count>2147483647||!Number.isSafeInteger(cost)||cost<0)return '交易數量或價格有誤。';
   total+=cost;
  }
  if(total>2147483647)return '購買總價超過上限。';
  const next=clone(entries);
  if(!pay(next,total))return '天幣不足。';
  for(const {key,count} of orders)if(!addItems(next,key,count))return '背包欄位不足或堆疊已滿。';
  return transact(next)?'':'存檔失敗，交易未完成。';
 }
 function trade(key,count,price,sell){
  if(!Number.isSafeInteger(count)||count<1||count>2147483647||!Number.isSafeInteger(price)||price<0||price>2147483647)return '交易數量或價格有誤。';
  const next=clone(entries);
  if(sell){
   let remaining=count;for(const row of next.filter(e=>e.key===key&&!e.slot).sort((a,b)=>(!!(a.awakening||a.enchant||a.soul||a.weaponBlessing||window.MonsterCards?.has(a)))-(!!(b.awakening||b.enchant||b.soul||b.weaponBlessing||window.MonsterCards?.has(b))))){// 2026-11-22 先賣沒強化、沒附魔的
   const taken=Math.min(row.count,remaining);if(taken)deduct(next,row.uid,taken);remaining-=taken;if(!remaining)break;}
   if(remaining)return '背包沒有可出售的物品。';
   if(price&&!addItems(next,money,price))return '背包無法收取天幣。';
  }else{
   if(!pay(next,price))return '天幣不足。';
   if(!addItems(next,key,count))return '背包欄位不足或堆疊已滿。';
  }
  return transact(next,{saleGold:sell?price:0})?'':'存檔失敗，交易未完成。';
 }
 function unequip(uid){const e=entries.find(e=>e.uid===uid);if(!e?.slot)return false;const r=config(e);if(r.bless===2){toast('被詛咒的裝備無法卸下。');return false}if(characterMovementBlocked()||movementAnimating()){toast('請等目前動作結束。');return false}
  const next=clone(entries);next.find(i=>i.uid===uid).slot=null;return transact(next);
 }
 function prepareTransform(card){
  if(characterMovementBlocked()||movementAnimating())return false;
  const blocked=entries.filter(e=>e.slot&&!TransformCards.canEquip(definition(e),card));
  if(blocked.some(e=>config(e).bless===2))return false;
  const ids=new Set(blocked.map(e=>e.uid));
  return !ids.size||transact(entries.map(e=>ids.has(e.uid)?{...e,slot:null}:e));
 }
 function equip(uid){
  const e=entries.find(e=>e.uid===uid);if(!e)return false;if(e.weaponBlessing==='damaged'){toast('裝備已毀損，無法再使用。');return false;}if(e.slot)return unequip(uid);const item=definition(e),r=config(e),slot=slotFor(item);if(!slot)return false;
  if(!CreationRules.canEquip(job,item)){toast('目前職業無法使用這項裝備。');return false}if(window.TransformCards&&!TransformCards.canEquip(item)){toast('目前的變身無法裝備這項物品。');return false}if(level()<r.minLevel||r.maxLevel&&level()>r.maxLevel){toast('角色等級不符合道具限制。');return false}if(characterMovementBlocked()||movementAnimating()){toast('請等目前動作結束。');return false}
  if(item.kind==='weapon'&&[65,133,191,192].includes(item.id)){toast('這項任務武器不能在說話之島使用。');return false}
  let current=entries.find(i=>i.slot===slot);const weapon=entries.find(i=>i.slot==='weapon'),second=entries.find(i=>i.slot==='weapon2');let target=slot;
  // 戰士：手上已拿單手斧、再裝一把單手斧 → 放右手（第二把武器）
  if(slot==='weapon'&&job==='戰士'&&isAxe(item)&&weapon&&isAxe(definition(weapon))&&!second){if(entries.some(i=>i.slot==='shield')){toast('右手已有盾牌或臂甲，請先卸下才能裝第二把斧頭。');return false}target='weapon2';current=null}
  if(slot==='weapon'&&target==='weapon'&&second&&!isAxe(item)){toast('右手拿著第二把斧頭，請先卸下才能換其他武器。');return false}
  if(slot==='shield'&&second){toast('右手已裝備第二把斧頭，請先卸下。');return false}
  if(slot==='weapon'&&item.twoHand&&entries.some(i=>i.slot==='shield'&&!isGuarder(definition(i)))||slot==='shield'&&!isGuarder(item)&&weapon&&definition(weapon).twoHand){toast('雙手武器與盾牌不能同時裝備。');return false}
  const next=clone(entries);
  if(slot==='ring1'){const limit=level()>=81?4:level()>=76?3:2;target=['ring1','ring2','ring3','ring4'].slice(0,limit).find(s=>!entries.some(i=>i.slot===s));if(!target){toast('目前等級的戒指欄位已滿。');return false}}
  else if(current&&target!=='weapon2'){if(slot!=='weapon'){toast('這個欄位已有裝備，請先卸下。');return false}if(config(current).bless===2){toast('手上的武器被詛咒，無法更換。');return false}next.find(i=>i.uid===current.uid).slot=null}
  next.find(i=>i.uid===uid).slot=target;
  const cardError=window.MonsterCards?.equipError(next,uid);if(cardError){toast(cardError);return false}
  return transact(next);
 }
 function gaussian(){return Math.sqrt(-2*Math.log(Math.max(Number.MIN_VALUE,Math.random())))*Math.cos(2*Math.PI*Math.random())}
 const elixirAttributes={
  'power.PanaceaStr':'str','power.PanaceaCon':'con','power.PanaceaDex':'dex',
  'power.PanaceaInt':'int','power.PanaceaWis':'wis','power.PanaceaCha':'cha'
 };
 for(const [key,item] of catalog){
  if(elixirAttributes[rules.definitions[key]?.handler]&&!item.allowed.includes('油傘女'))item.allowed.push('油傘女');
 }
 function useElixir(entry,key){
  const rule=config(entry),characterLevel=level(),used=window.activeElixirStats||[];
  if(characterLevel<rule.minLevel||rule.maxLevel&&characterLevel>rule.maxLevel){toast('需要等級 '+rule.minLevel+' 才能使用萬能藥。');return false;}
  if(used.length>=PlayerGrowth.elixirLimit){toast('已達萬能藥使用上限 '+PlayerGrowth.elixirLimit+' 瓶。');return false;}
  const stat=PlayerGrowth.statNames[key];
  if(window.playerAttributes[key]>=PlayerGrowth.statLimit){toast(stat+'已達萬能藥上限 '+PlayerGrowth.statLimit+'。');return false;}
  const next=clone(entries);
  if(!deduct(next,entry.uid,1)||!transact(next,{elixirStats:[...used,{key,level:characterLevel}]}))return false;
  toast('使用 '+definition(entry).name+'，'+stat+'永久 +1。');
  return true;
 }
 function use(uid){
  const entry=entries.find(row=>row.uid===uid);
  const result=useItem(uid);
  if(result===true&&entry&&!entry.slot){
   const item=definition(entry), rule=config(entry);
   const isExp=window.ItemEffects?.isExp({key:entry.key,item});
   const remaining=entries.find(row=>row.uid===uid)?.count||0;
   if(!isExp&&(item.type==='food'||item.type==='potion'||rule.useType==='food'||rule.useType==='potion')&&remaining<entry.count){
    window.OfflineIdle?.onSupply(entry.key,entry.count-remaining);
   }
  }
  return result;
 }
 function openDrill(tool){
  if(tool.slot||document.getElementById('gear-drill'))return false;
  const actor=owner,{name,drillRate}=definition(tool);
  const eligible=row=>row.count===1&&slotFor(definition(row))&&!isTalisman(definition(row))&&(row.socketCount??0)<3;
  const options=entries.filter(eligible);
  if(!options.length){toast('沒有可打洞的裝備，已滿 3 洞的裝備無法再打洞。');return false;}
  cancelPointerGesture({preserveNavigation:true});
  const dialog=document.createElement('dialog');
  dialog.id='gear-drill';dialog.setAttribute('aria-label',name);
  const select=document.createElement('select'),submit=uiElement('button','','確認打洞'),cancel=uiElement('button','','取消');
  select.setAttribute('aria-label','選擇打洞裝備');
  select.append(new Option('選擇武器、防具或飾品',''));
  for(const row of options){
   const label=displayName(row,{showZero:true})+' · '+(row.socketCount||0)+'/3 洞'+(row.slot?' · 已穿戴':'')+' · 背包第 '+(entries.indexOf(row)+1)+' 格';
   select.append(new Option(label,row.uid));
  }
  submit.disabled=true;
  select.onchange=()=>{submit.disabled=!select.value;};
  cancel.onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  submit.onclick=()=>{
   if(submit.disabled||!dialog.open)return;
   const next=clone(entries),source=next.find(e=>e.uid===tool.uid),target=next.find(e=>e.uid===select.value);
   const original=options.find(e=>e.uid===select.value);
   if(actor!==owner||actor!==window.activeCharacterId||window.gameFlowState!=='playing'||CharacterActions.dead||
      !source||source.slot||source.key!==tool.key||!target||!original||target.key!==original.key||
      target.socketCount!==original.socketCount||!eligible(target)||!deduct(next,tool.uid,1)){
    dialog.close();toast('角色或裝備狀態已變更，未消耗打洞器。');return;
   }
   submit.disabled=true;
   const success=Math.random()*100<drillRate;
   if(success)target.socketCount=(target.socketCount||0)+1;
   dialog.close();
   if(transact(next,{skipAutoSell:true})){
    window.BagDetails?.hide();
    toast(success?'打洞成功！'+displayName(target)+' 目前 '+target.socketCount+'/3 洞。':'打洞失敗，已消耗 1 個'+name+'，裝備與孔數保留。');
   }else toast('打洞未完成，未消耗打洞器。');
  };
  const actions=uiElement('div','');actions.append(cancel,submit);
  dialog.append(uiElement('h2','',name+' · 成功率 '+drillRate+'%'),
   uiElement('p','','消耗 1 個打洞器。成功增加 1 洞，最多 3 洞。失敗保留裝備及原有孔數。'),select,actions);
  document.body.append(dialog);dialog.showModal();return true;
 }
 function useItem(uid){
  if(window.gameFlowState!=='playing'||owner!==window.activeCharacterId)return false;const e=entries.find(i=>i.uid===uid);if(!e){toast('背包中沒有這個物品。');return false}if(CharacterActions.dead){toast('倒地時無法使用物品。');return false}
  if(e.key===window.CARD_PACK?.key)return window.CardPack?.use(uid)??false;
  if(definition(e)?.drillRate)return openDrill(e);
  if(window.MonsterPetCollars?.xpCards.has(e.key)){toast('請在寵物空間選擇已收回的寵物，按「使用經驗卡」。');window.PetCollection?.open();return false;}
  if(e.key==='etcitem:990203'){toast('請帶至奇岩喚醒師（33459, 32791）進行覺醒。');return false;}
  if(e.key==='etcitem:990103'){
   const current=Number(window.activeCharacterExperience)||0,target=PlayerProgression.experienceForLevel(10);
   if(level()>=10||PlayerProgression.levelFor(current)>=10){toast('已達10等，無需使用立即10等藥水。');return false;}
   if(target===null||target<=current){toast('升級資料尚未就緒，藥水未消耗。');return false;}
   if(!reward(target-current,[],uid))return false;
   toast('使用立即10等藥水，等級提升至10等！');window.updateReferenceHud?.();return true;
  }
  if(e.weaponBlessing==='damaged'){toast('裝備已毀損，無法再使用。');return false;}
  const blessingUse=window.WeaponBlessing?.use(uid);if(blessingUse!==undefined&&blessingUse!==null)return blessingUse;
  const elixir=elixirAttributes[config(e)?.handler];
  if(elixir)return useElixir(e,elixir);
  if(window.PlayerSkills?.isBook(e.key))return PlayerSkills.learn(uid);
  const tdjUse=window.TdjSystems?.useItem?.(uid);if(tdjUse!==undefined&&tdjUse!==null)return tdjUse; // 魔法娃娃／武魂道具雙擊收進圖鑑（data/tdj-systems.js）
  const identifyUse=window.ItemIdentify?.use(uid);if(identifyUse!==undefined&&identifyUse!==null)return identifyUse; // 鑑定卷軸（data/item-identify.js）
  const towerUse=window.TowerScrolls?.use(uid);if(towerUse!==undefined&&towerUse!==null)return towerUse; // 傲慢之塔移動卷軸／傳送符（data/tower-scrolls.js）
  const scrollUse=window.TeleportScrolls?.use(uid);if(scrollUse!==undefined&&scrollUse!==null)return scrollUse;
  const foodUse=window.Satiety?.use(uid);if(foodUse!==undefined&&foodUse!==null)return foodUse; // 食物（data/satiety.js）
  const potionUse=window.NativePotions?.use(uid);if(potionUse!==undefined&&potionUse!==null)return potionUse;
  const effectUse=window.ItemEffects?.use(uid);if(effectUse!==undefined&&effectUse!==null)return effectUse; // 經驗藥水、魔法卷軸（data/item-effects.js）
  const petUse=window.Summons?.useCollar(uid,e.key);if(petUse!==undefined&&petUse!==null)return petUse;
  const hatchUse=window.Summons?.hatch(uid,e.key);if(hatchUse!==undefined&&hatchUse!==null)return hatchUse;
  const nativeUse=window.DBGameRules?.useItem(uid);if(nativeUse!==undefined&&nativeUse!==null)return nativeUse;
  const item=definition(e),r=config(e);if(item.kind!=='etcitem')return equip(uid);if(level()<r.minLevel||r.maxLevel&&level()>r.maxLevel){toast('等級不符合道具限制。');return false}
  const handler=rules.handlers[r.handler];if(!handler){toast('此道具需要目標或尚未接入的功能，物品未消耗。');return false}if(window.playerItemState?.decayPotion){toast('喉嚨灼熱，無法喝東西。');return false}
  const now=movementTime();if(r.delayId&&(cooldowns.get(r.delayId)||0)>now){toast('道具使用冷卻中。');return false}
  const effects=window.playerItemState||{};let nextHp=hp,nextMp=mp;
  if(handler.kind==='hpGaussian'){let amount=Math.trunc(handler.base*(gaussian()/handler.deviationDivisor+1));if(effects.healPotionBonusPct>0)amount+=Math.trunc(amount*effects.healPotionBonusPct/100);if(effects.pollutedWater)amount>>=1;if(effects.waterDragonHalf)amount>>=1;if(effects.waterDragonInvert)amount*=-1;amount=window.MonsterCards?.scale(amount,'heal')??amount;nextHp=Math.max(0,Math.min(maxHp,hp+amount))}
  else nextMp=Math.min(maxMp,mp+handler.base+Math.floor(Math.random()*handler.range));
  const next=clone(entries);const used=next.find(i=>i.uid===uid);used.count--;if(used.count===0)next.splice(next.indexOf(used),1);
  if(!transact(next,{hp:nextHp,mp:nextMp}))return false;if(r.delayId&&r.delayMs)cooldowns.set(r.delayId,now+r.delayMs);if(window.playerItemState)window.playerItemState.absoluteBarrier=false;toast('使用 '+item.name);return true;
 }

 function collectionKey(key){
  const item=catalog.get(key);
  if(item?.collectionBaseKey)return item.collectionBaseKey;
  if(!item?.cursed||!isEquipmentKey(key))return key;
  return item.kind+':'+(item.id-200000);
 }
 function registerPetCollar(uid,key){
  const pet=window.MonsterPetCollars?.byKey.get(key);
  const entry=entries.find(row=>row.uid===uid&&row.key===key&&!row.slot);
  if(!pet||!entry)return false;
  const registration=pet.registrationKey||pet.key;
  const next=clone(entries);
  if(!deduct(next,uid,1))return false;
  return window.TdjSystems.addPet(pet.npcId,pet.aptitude,()=>transact(next,{
   collection:collection.includes(registration)?collection:[...collection,registration],skipAutoSell:true
  }));
 }
 function hasCollection(key){
  return !!owner&&owner===window.activeCharacterId&&collection.some(saved=>collectionKey(saved)===collectionKey(key));
 }
 function collect(uid){
  const entry=entries.find(e=>e.uid===uid),item=entry&&definition(entry);
  if(!entry||!['weapon','armor'].includes(item?.kind))return false;
  if(entry.key===OilParasolRules.weaponKey){toast('青楓油傘是新手武器，無法加入圖鑑。');return false;}
  if(entry.slot){toast('請先卸下裝備，再加入圖鑑。');return false;}
  if(window.MonsterCards?.has(entry)){toast('這件裝備鑲有卡片，請先移除卡片。');return false;}
  if(hasCollection(entry.key)){toast('這件物品已開圖，不需重複加入。');return false;}
  if(window.TmCloud?.signedIn)return TmCloud.collectEquipment(uid,entry.key).then(result=>result===null?collectLocal(uid):result);
  return collectLocal(uid);
 }
 function collectLocal(uid){
  // 等待伺服器期間背包可能變更，扣件前重新確認。
  const entry=entries.find(e=>e.uid===uid),item=entry&&definition(entry);
  if(!entry||entry.slot||hasCollection(entry.key))return false;
  const next=clone(entries);if(!deduct(next,uid,1))return false;
  if(!transact(next,{collection:[...collection,collectionKey(entry.key)]}))return false;
  window.refreshEquipmentCollection?.();
  toast(item.name+' 已加入圖鑑，消耗 1 件。');return true;
 }
 function canDiscard(uid,{allowDolls=false}={}){
  const e=entries.find(e=>e.uid===uid);
  if(!e||e.slot)return false;
  const item=definition(e);
  if(item.kind==='etcitem'&&typeof DOLL_RESALE_PRICES!=='undefined'&&DOLL_RESALE_PRICES.has(item.id))return true;
  if(!item.sourceRules?.cant_delete)return true;
  const dollId=(typeof DOLL_ID_ALIASES!=='undefined'&&DOLL_ID_ALIASES[item.id])||item.id;
  return allowDolls&&item.kind==='etcitem'&&!!window.DollEvolution?.get(dollId);
 }
 function discard(requests,options){
  if(!Array.isArray(requests)||!requests.length)return false;
  const quantities=new Map();
  for(const request of requests){
   const uid=typeof request==='string'?request:request?.uid;
   if(typeof uid!=='string'||quantities.has(uid)||!canDiscard(uid,options))return false;
   const entry=entries.find(e=>e.uid===uid);
   const count=typeof request==='string'?entry.count:request.count;
   if(!Number.isSafeInteger(count)||count<1||count>entry.count)return false;
   quantities.set(uid,count);
  }
  const next=clone(entries);
  for(const [uid,count]of quantities)if(!deduct(next,uid,count))return false;
  return transact(next);
 }
 function storedStackKey(item){
  const {uid,count,slot,...attributes}=item;
  attributes.unid=!!attributes.unid;
  attributes.enchant=attributes.enchant||0;
  attributes.bless=config(item).bless;
  return JSON.stringify(Object.keys(attributes).sort().map(k=>[k,attributes[k]]));
 }
 function mergeStoredStacks(items){
  const stacks=new Map(),merged=[];
  for(const item of items){
   if(item.slot||!rules.definitions[item.key]?.stackable){merged.push(item);continue;}
   const key=storedStackKey(item),count=item.count;
   const stack=stacks.get(key);
   if(stack&&stack.count+count<=2147483647){stack.count+=count;continue;}
   stacks.set(key,item);
   merged.push(item);
  }
  return merged;
 }
 const bagTypes=['potion','scroll','food','arrow','sting','spellbook','weapon','armor','treasure_box','material','gem','questitem','wand','light','totem','petitem','firecracker','event'];
 const bagRank=new Map(bagTypes.map((type,index)=>[type,index]));
 function bagType(entry){
  const item=definition(entry);
  return item.kind==='etcitem'?(entry.key===money?'currency':item.type):item.kind;
 }
 function sortedItems(rows,byType=false){
  const rank={weapon:0,armor:1,etcitem:2},collator=new Intl.Collator('zh-Hant',{numeric:true});
  function compareType(a,b){
   const first=bagType(a),second=bagType(b);
   return (bagRank.get(first)??(first==='other'?bagTypes.length+1:bagTypes.length))
    -(bagRank.get(second)??(second==='other'?bagTypes.length+1:bagTypes.length))||collator.compare(first||'',second||'');
  }
  return mergeStoredStacks(clone(rows)).sort((a,b)=>(byType?compareType(a,b):(rank[definition(a).kind]??3)-(rank[definition(b).kind]??3))
    ||collator.compare(presented(a).name,presented(b).name)||collator.compare(a.uid,b.uid));
 }
 function sortInventory(){return transact(sortedItems(entries,true));}
 function usePotion(){const e=entries.find(i=>i.key==='etcitem:40010')||entries.find(i=>window.NativePotions?.isHealing(i.key)||rules.handlers[config(i).handler]?.kind==='hpGaussian');if(!e){toast('背包中沒有回復藥水。');return false}return use(e.uid)}
 document.querySelector('#heal').onclick=usePotion;potions=0;
 return {displayName,splitLegacyEquipment,collect,registerPetCollar,hasCollection,collectionKey,get collection(){return collection.slice()},canDiscard,discard,sortInventory,activate,validate,validateWarehouse,get healingItems(){return entries.filter(e=>window.NativePotions?.isHealing(e.key)||rules.handlers[config(e).handler]?.kind==='hpGaussian').map(e=>({...e,item:definition(e)}))},applyChange:transact,installCloudWarehouse(rows){warehouse=clone(normalizeEquipment(rows));},reward,learnSkill,setElfElement,bringStone,grantSkills,resetElfElement,elfResetCost,hasMemoryCandle:()=>entries.some(e=>CANDLES.includes(e.key)&&!e.slot),castCost,get skills(){return clone(skillState)},prepareTransform,transfer,transferMoney,storeBatch,sortWarehouse,warehouseCapacity,trade,buyBatch,receive,rollNewSockets,get warehouse(){return clone(warehouse)},get storedItems(){return warehouse.map(e=>({...e,item:presented(e)}))},use,equip,unequip,usePotion,consumeArrow,slotFor,deactivate(){owner='';entries=[];warehouse=[];collection=[];skillState={ids:[],element:''};cooldowns.clear();potions=0},get owner(){return owner},get snapshot(){return clone(entries)},get equippedWeaponType(){const weapon=entries.find(e=>e.slot==='weapon');return weapon?definition(weapon).type:null},get items(){return entries.map(e=>({...e,item:presented(e)}))}};
})();
