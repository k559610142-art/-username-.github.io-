// Read-only item descriptions, shared by crafting previews and future inventory UI.
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 root.ItemProperties=api;
 const definitions=root.ITEM_USE_RULES?.definitions;
 for(const key of api.stackableMaterialKeys){
  const rule=definitions?.[key];
  if(rule)rule.stackable=true;
 }
 for(const item of INTERFACE_CATALOG.items){
  if(item.kind!=='etcitem'||item.type!=='questitem')continue;
  const rule=definitions?.['etcitem:'+item.id];
  if(rule)rule.stackable=true;
 }
})(typeof window!=='undefined'?window:globalThis,(root)=>{
 const TYPES={helm:'頭盔',armor:'盔甲',pants:'脛甲',cloak:'斗篷',glove:'手套',boots:'靴子',shield:'盾牌',ring:'戒指',amulet:'項鍊',earring:'耳環',belt:'腰帶',talisman:'護身符',talisman2:'護身符',talisman3:'護身符',runeword:'符石',sword:'單手劍',dagger:'匕首',tohandsword:'雙手劍',blunt:'鈍器',bow:'弓',staff:'法杖',parasol:'油傘',spear:'矛',singlespear:'單手矛',edoryu:'雙刀',claw:'鋼爪',kiringku:'奇古獸',chainsword:'鎖鏈劍',tohandblunt:'雙手鈍器',tshirt:'內衣',arrow:'箭矢',potion:'藥水',scroll:'卷軸',gem:'寶石',material:'材料',questitem:'任務／製作道具',spellbook:'技能書'};
 const ATTR={str:'力量',dex:'敏捷',con:'體質',int:'智力',wis:'精神',cha:'魅力',hp:'HP',mp:'MP'};
 const RULES={m_def:'魔法防禦 MR',add_sp:'魔攻 SP',add_hpr:'體力恢復',add_mpr:'魔力恢復',damage_reduction:'傷害減免',magic_critical:'魔法暴擊',exp_point:'經驗加成'};
 const sign=n=>n>0?'+'+n:String(n);
 function read(item,options={}){
  const out=[],add=(label,value)=>{if(value!==undefined&&value!==null&&value!=='')out.push({label,value:String(value)});},r=item.sourceRules||{},enchant=Number(options.enchant)||0;
  if(item.type==='parasol'){add('武器分型',item.profile+(item.boss?' · BOSS':''));if(item.shield)add('護盾吸收量',sign(item.shield));}
  add('類型',TYPES[item.type]||({weapon:'武器',armor:'防具',etcitem:'道具'}[item.kind])||'道具');
  if(item.kind==='weapon'){add('基礎傷害（小型／大型）',(item.damage||[0,0]).join('／'));add('持用方式',item.twoHand?'雙手':'單手');if(Number(r.range)>0)add('攻擊距離',r.range+' 格');if(enchant)add('強化傷害',sign(enchant));}
  if(item.kind==='armor'){add('基礎防禦 AC',item.ac||0);if(enchant)add('強化後防禦 AC',Number(item.ac||0)-enchant);}
  if(enchant)add('強化等級',sign(enchant));
  if(item.attribute){
   add('武器屬性',item.attribute.label+'屬性 '+item.attribute.level+' 階');
   add('普攻屬性傷害','+'+item.attribute.damage);
  }
  for(const [key,label]of Object.entries(ATTR)){const n=Number(item.bonuses?.[key])||0;if(n)add(label,sign(n));}
  for(const ranged of [false,true]){
   const {hit,damage}=attackModifiers(item,ranged), label=ranged?'遠距離':'近距離';
   if(hit)add(label+'命中',sign(hit));
   if(damage)add(label+'傷害',sign(damage));
  }
  const seen=new Set();for(const [key,label]of Object.entries(RULES)){const n=Number(r[key])||0;if(n&&!seen.has(label)){add(label,sign(n)+(key==='exp_point'||key==='magic_critical'?'%':''));seen.add(label);}}
  const native=options.armorData||{},elements={earth:'地屬性防禦',fire:'火屬性防禦',water:'水屬性防禦',wind:'風屬性防禦'};
  for(const [key,label]of Object.entries(elements)){const n=Number(native[key]??r['defense_'+key])||0;if(n)add(label,sign(n));}
  for(const [key,label]of Object.entries({stun:'昏迷耐性',stone:'石化耐性',sleep:'睡眠耐性',freeze:'寒冰耐性',sustain:'支撐耐性',blind:'暗黑耐性'})){const n=Number(native.control?.[key]??r['regist_'+key])||0;if(n)add(label,sign(n));}
  if(Number(native.critical))add('魔法暴擊',sign(Number(native.critical))+'%');
  if(['weapon','armor'].includes(item.kind)&&Number.isFinite(Number(r.safenchant)))add('強化安定值',item.enchantNote?item.enchantNote:Number(r.safenchant)<0?'無法強化':r.safenchant);
  if(['weapon','armor'].includes(item.kind)){
   const allowed=item.allowed||[];
   const oilParasolCanEquip=item.kind==='armor'&&root.OwnedInventory?.slotFor(item);
   const roles=oilParasolCanEquip&&!allowed.includes('油傘女')?[...allowed,'油傘女']:allowed;
   if(roles.length)add('可用職業',roles.join('／'));
  }
  if(Number.isFinite(item.weight)||isWeightlessStack(item,options.rule))add('重量',weight(item,options.rule));
  for(const effect of options.effects||[])add('效果',effect);
  if(item.kind==='etcitem'&&!(options.effects?.length)){
   const h=options.rule?.handler||'',definition=options.handler;let m;
   if(/^power\.Panacea(?:Str|Con|Dex|Int|Wis|Cha)$/.test(h))add('使用效果','對應能力永久 +1（最多服用 10 瓶，能力上限 35）');
   if((m=h.match(/^event\.(S?)Exp(\d+)(?:\s+(\d+))?/))){const pct=item.name.match(/(\d+)%/),times=item.name.match(/(\d+(?:\.\d+)?)倍/),rate=pct?Number(pct[1])/100:times?Number(times[1]):Number(m[2])/10;add('經驗倍率',rate+' 倍');add('持續時間',(Number(m[3])||(m[1]?1800:600))+' 秒');}
   else if((m=h.match(/^hp\.UserAddHp\s+(\d+)\s+(\d+)/)))add('使用效果','回復 HP '+m[1]+'～'+m[2]);
   else if(definition?.kind==='hpGaussian')add('使用效果','回復 HP 約 '+definition.base+'（有浮動）');
   else if(item.type==='material'||item.type==='gem'||item.type==='questitem'||h==='0')add('用途','製作／任務材料；實際用途依配方而定');
   else if(/^dragon.HatchlingEgg_(Green|Yellow)$/.test(h))add('使用效果','雙擊消耗 1 顆，孵化幼龍跟隨戰鬥 1 小時，佔用 6 點召喚容量。');
   else add('使用說明','使用效果依道具規則；此處僅查看屬性');
  }
  return out;
 }
 // 道具目錄用千分之一單位儲存重量，詳情與負重都用同一個換算。
 const stackableMaterialKeys=[
  40417,49014,82241,80036,80037,56148,56147,80333,70509,80328,80331,80334,
  80335,80327,86005,86006,86007,86200,82242,44150,350104,350035,350036,350037,
  350038,350070,350071,350072,350073,350074,350075,350076,350077,350078,
  39191,39320,39325,39328,42513,42531
 ].map(id=>'etcitem:'+id);
 function attackModifiers(item,ranged){
  const r=item?.sourceRules||{},bow=item?.kind==='weapon'&&['bow','singlebow'].includes(item.type);
  const hit=r.hitmodifier??r.hit_modifier??0,damage=r.dmgmodifier??r.dmg_modifier??0;
  if(ranged)return {hit:Number(r.bow_hit_modifier??(bow?hit:0)),damage:Number(r.bow_dmg_modifier??(bow?damage:0))};
  return {hit:bow?0:Number(hit),damage:bow?0:Number(damage)};
 }
 const weightOverrides=new Map([[87,30],[135,40],[40497,3.1],[40509,1.4]]);
 function isWeightlessStack(item,rule){
  return item?.kind==='etcitem'&&(rule??root.ITEM_USE_RULES?.definitions['etcitem:'+item.id])?.stackable===true;
 }
 function weight(item,rule){
  if(!item||isWeightlessStack(item,rule))return 0;
  const value=Math.max(0,Number(item.weight)||0);
  if(weightOverrides.has(item.id))return weightOverrides.get(item.id);
  if(item.kind==='armor'&&item.type==='cloak'&&item.id>=301170&&item.id<=301209&&value===10)return 10;
  if(item.kind==='etcitem'&&item.type==='potion'&&!/萬能藥/.test(item.name))return value/10000;
  return value/1000;
 }
 function weightPercent(items,attributes,adjustCapacity){
  const {str=0,con=0}=attributes||{};
  const base=Math.max(0,1500+Math.floor((str+con-18)/2)*150);
  const capacity=adjustCapacity?.(base)??base;
  const carried=items.reduce((total,entry)=>total+weight(entry.item)*(entry.count||1),0);
  return capacity>0?Math.round(100*carried/capacity):0;
 }
 return {read,weight,weightPercent,attackModifiers,stackableMaterialKeys};
});
