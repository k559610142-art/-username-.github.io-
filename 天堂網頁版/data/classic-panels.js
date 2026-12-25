// 古典框體與 3.63 物品／魔法資料。穿戴與使用僅接受角色實際持有的物品。
const interfaceCatalog=window.INTERFACE_CATALOG,previewEquipment=new Map();
const equipmentSlots=[['necklace','項鍊'],['helm','頭盔'],['earring','耳環'],['cloak','斗篷'],['armor','盔甲'],['tshirt','內衣'],['pants','脛甲'],['weapon','左手'],['belt','腰帶'],['shield','右手'],['glove','手套'],['ring1','戒指Ⅰ'],['ring2','戒指Ⅱ'],['ring3','戒指Ⅲ'],['boots','長靴'],['ring4','戒指Ⅳ'],['weapon2','第二把斧'],['talisman','護身符Ⅰ'],['talisman2','護身符Ⅱ'],['talisman3','護身符Ⅲ']];
let classicTab='bag',catalogPage=0,catalogQuery='',catalogKind='all',equipmentOwner='';
const uiElement=(tag,className,text)=>{const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=text;return e};
function itemKey(item){return item.kind+':'+item.id}
// 頭像來源：有插畫（art）的職業用插畫，四個原始職業用 entry 立繪，其他職業用創角的職業圖
function currentPortrait(){const g=characterGender?1:0,cr=window.CreationRules?.classes?.[job];if(cr?.art?.[g])return 'assets/entry/'+cr.art[g];const role={騎士:'knight',法師:'mage',王族:'royal',妖精:'elf'}[job];if(!role&&cr?.portraits?.[g])return 'assets/entry/'+cr.portraits[g];return 'assets/entry/'+(role||'knight')+'-'+(g?'f':'m')+'.png'}
function loadPreviewEquipment(){equipmentOwner=OwnedInventory.owner;previewEquipment.clear();for(const e of OwnedInventory.items)if(e.slot)previewEquipment.set(e.slot,e)}
function slotForItem(item){return OwnedInventory.slotFor(item)}
function equipPreviewItem(item){const row=OwnedInventory.items.find(e=>itemKey(e.item)===itemKey(item)&&!e.slot)||OwnedInventory.items.find(e=>itemKey(e.item)===itemKey(item));if(!row){toast('背包中沒有這個物品。');return false}return OwnedInventory.use(row.uid)}
function removePreviewItem(slot){const row=OwnedInventory.items.find(e=>e.slot===slot);return row?OwnedInventory.unequip(row.uid):false}
function previewArmorClass(){if(window.NativeCombatRules)return NativeCombatRules.armorClass();const items=OwnedInventory.items;return 10+EquipmentSets.read(items).ac+items.filter(e=>e.slot&&e.item.kind==='armor').reduce((n,e)=>n+e.item.ac-(e.enchant||0),0)}
function isBlessedEquipment(item){
 return item.weaponBlessing==='blessed'&&(item.kind==='weapon'||item.kind==='armor');
}
const blessedEquipmentIcons=new Map();
function drawBlessedEquipmentIcon(img){
 const source=img.src,canvas=document.createElement('canvas');
 const width=img.naturalWidth,height=img.naturalHeight;
 if(!width||!height)return;
 canvas.width=width+4;canvas.height=height+4;
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 for(const [x,y] of [[0,2],[1,1],[2,0],[3,1],[4,2],[3,3],[2,4],[1,3]])ctx.drawImage(img,x,y);
 ctx.globalCompositeOperation='source-in';
 const rainbow=ctx.createLinearGradient(0,canvas.height,canvas.width,0);
 const colors=['#ff5976','#ff975d','#ffe779','#86ef96','#57ddf5','#8499ff','#db79ff'];
 colors.forEach((color,index)=>rainbow.addColorStop(index/(colors.length-1),color));
 ctx.fillStyle=rainbow;ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.globalCompositeOperation='source-over';ctx.drawImage(img,2,2);
 try{
  const url=canvas.toDataURL();
  blessedEquipmentIcons.set(source,url);
  img.src=url;
 }catch{/* 原始圖無法匯出時，保留原圖。 */}
}
function itemIcon(item){
 if(!item.icon)return uiElement('span','missing-item-icon',item.name?.slice(0,1)||'◇');
 const img=uiElement('img');
 img.src=item.icon;img.alt='';img.loading='lazy';img.decoding='async';
 if(isBlessedEquipment(item)){
  const cached=blessedEquipmentIcons.get(img.src);
  if(cached)img.src=cached;
  else img.addEventListener('load',()=>drawBlessedEquipmentIcon(img),{once:true});
 }
 img.onerror=()=>img.replaceWith(uiElement('span','missing-item-icon',item.name?.slice(0,1)||'◇'));
 return img;
}
function makeClassicWindow(title){const pane=uiElement('section','classic-window'),head=uiElement('header','classic-window-header'),h=uiElement('h2','',title),close=uiElement('button','classic-close','×');close.type='button';close.setAttribute('aria-label','關閉'+title);close.onclick=closePanel;head.append(h,close);pane.append(head);return pane}
function itemNameText(tag,className,text,item){
 const node=uiElement(tag,className,text);
 if(item.unidentified)return node;
 if(item.cursed)node.classList.add('item-name-cursed');
 else if(isBlessedEquipment(item)||item.blessed&&item.type==='scroll')node.classList.add('item-name-blessed');
 return node;
}
const itemNameStyle=document.createElement('style');
itemNameStyle.textContent=`
 .item-name-cursed{color:#ff6269!important}
 .item-name-blessed{color:#ffe095!important}
 @supports (background-clip:text){
  .item-name-blessed{
   background-image:linear-gradient(105deg,#ff8585,#ffc482,#fff29a,#a9ffa5,#8df1ff,#a9b8ff,#efa8ff,#ff8585);
   background-size:260% 100%;background-clip:text;color:transparent!important;text-shadow:none!important;
   animation:blessed-item-shimmer 4.5s linear infinite alternate
  }
 }
 @keyframes blessed-item-shimmer{to{background-position:100% 50%}}
 @media (prefers-reduced-motion:reduce){.item-name-blessed{animation:none}}
`;
document.head.append(itemNameStyle);
function refreshBagItemCount(uid,count){
 for(const button of document.querySelectorAll('button[data-bag-uid]')){
  if(button.dataset.bagUid!==uid)continue;
  const label=button.getAttribute('aria-label')?.replace(/ × \d+$/, ' × '+count);
  if(label)button.setAttribute('aria-label',label);
  button.title=button.title.replace(/ × \d+/, ' × '+count);
  const badge=button.querySelector('.inventory-count');
  if(count===1)badge?.remove();
  else if(badge)badge.textContent=String(count);
 }
 for(const label of document.querySelectorAll('[data-bag-count]')){
  if(label.dataset.bagCount===uid)label.textContent='數量 '+count;
 }
}
function stoneIcon(item,img){
 if(item.kind!=='etcitem'||item.id!==window.Awakening?.id)return img;
 const frame=uiElement('span','stone-prism');
 frame.setAttribute('aria-hidden','true');
 const gem=uiElement('span','stone-gem');
 gem.style.setProperty('--stone-mask','url('+JSON.stringify(img.src)+')');
 gem.append(img);
 frame.append(uiElement('span','stone-rays'),gem,uiElement('i','stone-flare'),uiElement('b','stone-flare'),uiElement('em','stone-bolt'));
 return frame;
}
function detailItemIcon(item,entry){
 const img=itemIcon(item);
 if(img.tagName==='IMG')img.loading='eager';
 if(!window.Awakening?.equipment(entry))return stoneIcon(item,img);
 const icon=uiElement('span','aw-detail-icon');
 icon.append(img);
 Awakening.decorate(icon,entry);
 return icon;
}
function showItemDetails(item,detail,entry,bringToFront=true,origin){
 detail.replaceChildren();
 const heading=uiElement('div','classic-detail-heading'),picture=detailItemIcon(item,entry);
 heading.append(picture,itemNameText('strong','',OwnedInventory.displayName(entry),item));
 const quantity=uiElement('p','','數量 '+entry.count+(entry.slot?' · 已穿戴':''));
 quantity.dataset.bagCount=entry.uid;
 detail.append(heading,quantity);
 const equipment=item.kind==='weapon'||item.kind==='armor';
 if(item.drillRate){
  detail.append(uiElement('p','','成功率 '+item.drillRate+'% · 武器、防具、飾品增加 1 洞，最多 3 洞。失敗只消耗打洞器。'));
 }else if(equipment){
  const rows=ItemProperties.read(item,{enchant:entry.enchant,armorData:window.PLAYER_ABILITY_DATA?.armor[item.id]});
  if(item.kind==='weapon'){
   const power=DBGameRules.rows('weapon_power').find(r=>r.weapon_id===item.id);
   if(power)rows.push({label:'武器額外傷害',value:power.add_dmg_min+'～'+power.add_dmg_max});
   for(const magic of window.WeaponMagic?.descriptions(entry)||[])rows.push({label:'武器魔法',value:magic.name+' · '+magic.chance+'% 發動'});
   for(const skill of DBGameRules.rows('weapon_skill').filter(r=>r.weapon_id===item.id&&r.probability>0)){
    const low=skill.fix_damage,high=low+skill.random_damage;
    rows.push({label:'武器效果',value:DBGameRules.weaponSkillChance(skill,entry.enchant)+'% 發動 · 額外傷害 '+(high===low?low:low+'～'+high)});
   }
  }
  for(const set of EquipmentSets.definitions.filter(s=>s.keys.includes(entry.key)&&s.keys.length>1)){
   const bonus=EquipmentSets.label(set.bonus);
   rows.push({label:'所屬套裝',value:set.name+(bonus?' · '+bonus:'')});
  }
  const properties=uiElement('dl','bag-gear-properties');
  for(const {label,value} of rows)properties.append(uiElement('dt','',label),uiElement('dd','',value));
  detail.append(properties);
 }else{
  detail.append(uiElement('p','','雙擊／連點兩下使用'),uiElement('small','',item.allowed.join('／')+' · 重量 '+ItemProperties.weight(item)));
  const rule=ITEM_USE_RULES.definitions[entry.key];
  if(/^power\.Panacea/.test(rule?.handler||''))detail.append(uiElement('p','','需要 '+rule.minLevel+' 等。永久增加對應能力 1 點，最多服用 '+PlayerGrowth.elixirLimit+' 瓶，能力上限 '+PlayerGrowth.statLimit+'。'));
  if(item.bookSkill)detail.append(uiElement('p','','學習等級 '+item.minLevel+' · 使用時消耗 1 本'));
 }
 const kind=!entry.slot&&window.ItemEffects?.upgradeKind(entry.key);
 if(kind){
  const goal=uiElement('input');goal.type='number';goal.step='1';goal.required=true;goal.setAttribute('aria-label','停止強化階級');
  goal.value=String(defaultEnchantGoal(entry,kind));goal.style.width='5em';
  const label=uiElement('label','','停止階級 ');label.append(goal);
  const batch=uiElement('button','classic-use','批次強化');batch.type='button';
  batch.onclick=()=>{if(goal.reportValidity())beginBagEnchant(entry,true,goal.valueAsNumber);};
  detail.append(label,batch);
 }
 const scrollTitle=!entry.slot&&window.WeaponBlessing?.batchTitle?.(entry.key);
 if(scrollTitle){
  const button=uiElement('button','classic-use','批量'+scrollTitle);
  button.type='button';button.onclick=()=>beginBagEnchant(entry,true);detail.append(button);
 }
 if(/^talisman/.test(item.type)); // 護身符沒有鑲嵌孔
 else if(slotForItem(item)&&window.MonsterCardsUI)MonsterCardsUI.gearDetail(detail,entry);
 else if(slotForItem(item))detail.append(uiElement('p','classic-weapon-soul','鑲嵌孔：'+(entry.socketCount||0)+'/3 洞　'+'◯ '.repeat(entry.socketCount||0)));
 if(entry.awakening)detail.append(uiElement('p','classic-weapon-soul','覺醒：'+Awakening.describe(entry)));
 if(entry.weaponBlessing)detail.append(uiElement('p','classic-weapon-blessing',entry.weaponBlessing==='blessed'?'賦予祝福：'+WeaponBlessing.bonusText(item)+'（不能重複祝福）':'毀損：無法裝備或使用。'));
 const soul=window.TdjSystems?.enchant.soulLabel(entry);
 if(soul)detail.append(uiElement('p','classic-weapon-soul','BOSS 附魔：'+soul));
 const b=uiElement('button','classic-use',entry.slot?'卸下':slotForItem(item)?'穿戴':'使用');b.disabled=entry.weaponBlessing==='damaged';b.onclick=()=>kind?beginBagEnchant(entry):OwnedInventory.use(entry.uid);detail.append(b);
 if(window.DBGameRules?.canUseAllBoxes(entry)){
  const useAll=uiElement('button','classic-use','全部使用');
  useAll.type='button';
  useAll.onclick=async()=>{
   useAll.disabled=true;
   try{await DBGameRules.useAllBoxes(entry.uid);}
   finally{useAll.disabled=false;}
  };
  detail.append(useAll);
 }
 const quick=uiElement('button','classic-use','放入快捷欄');quick.onclick=()=>QuickSlots.pick({kind:'item',key:entry.key});detail.append(quick);if(['weapon','armor'].includes(item.kind)){const unlocked=OwnedInventory.hasCollection(entry.key),collect=uiElement('button','classic-use',unlocked?'已加入圖鑑':'加入圖鑑');collect.type='button';collect.disabled=unlocked||!!entry.slot;collect.onclick=async()=>{if(await OwnedInventory.collect(entry.uid)){window.BagDetails?.hide();detail.replaceChildren(uiElement('p','',item.name+' 已開圖。'));}};detail.append(uiElement('small','',unlocked?'圖鑑已開啟，收藏永久保留。':entry.slot?'請先卸下裝備，再加入圖鑑。':'消耗 1 件未穿戴道具，永久開啟對應圖鑑。'),collect);}window.BagDetails?.show(detail,entry,bringToFront,origin)}
let lastInventoryTap=null,suppressInventoryDblClickUntil=-Infinity;
let bagEnchant=null;
function activeBagEnchant(){
 if(bagEnchant&&(bagEnchant.owner!==window.activeCharacterId||!OwnedInventory.items.some(e=>e.uid===bagEnchant.scroll.uid&&!e.slot)))bagEnchant=null;
 return bagEnchant;
}
function refreshBagEnchant(){
 if(window.FloatingWindows)FloatingWindows.refreshInventory();
 else panel('bag');
}
function defaultEnchantGoal(entry,kind){
 if(entry.bless===2||entry.key==='etcitem:240074'||entry.key==='etcitem:240087')return -1;
 return kind==='attribute'?5:kind==='meisterEarring'?8:6;
}
function beginBagEnchant(entry,batch=false,goal){
 const scrollTitle=batch&&window.WeaponBlessing?.batchTitle?.(entry.key);
 const kind=scrollTitle||window.ItemEffects?.upgradeKind(entry.key);
 if(!kind||entry.slot)return OwnedInventory.use(entry.uid);
 if(window.gameFlowState!=='playing'||CharacterActions.dead||InventoryTools.selecting)return false;
 if(scrollTitle){
  if(!OwnedInventory.items.some(e=>WeaponBlessing.eligible(entry.key,e))){toast('沒有可'+scrollTitle+'的裝備。');return false;}
 }else if(!OwnedInventory.items.some(target=>!ItemEffects.upgradeError(entry,target))){toast('背包沒有可用這張卷軸強化的裝備。');return false;}
 bagEnchant={owner:window.activeCharacterId,scroll:entry,scrollTitle,kind,batch,goal:goal??defaultEnchantGoal(entry,kind),selected:new Set()};
 lastInventoryTap=null;
 catalogKind='all';catalogQuery='';catalogPage=0;
 window.BagDetails?.hide();
 refreshBagEnchant();
 return true;
}
function makeBagEnchantBar(mode,refresh){
 const bar=uiElement('div','bag-enchant-bar');
 if(!mode?.batch){bar.hidden=true;return bar;}
 const prompt=uiElement('p','',mode.scrollTitle?'批量'+mode.scrollTitle+' · 每件消耗 1 張。'+(mode.scrollTitle==='賦予祝福'?'成功、不變、毀損各 1/3。毀損會自動卸下。':'僅顯示毀損裝備，修復保留原有強化。'):'批量強化 · 僅顯示可強化裝備。超過安定值可能使裝備消失。');
 prompt.setAttribute('role','status');bar.append(prompt);
 const actions=uiElement('div','bag-enchant-actions');
 const cancel=uiElement('button','','取消');cancel.type='button';
 cancel.onclick=()=>{bagEnchant=null;refresh();};
 if(mode.scrollTitle){
  const submit=uiElement('button'),stock=uiElement('span');
  submit.type='button';bar.append(stock);actions.append(submit);
  bar.updateSelection=()=>{
   const count=mode.selected.size,available=OwnedInventory.items.find(e=>e.uid===mode.scroll.uid)?.count||0;
   stock.textContent='需 '+count+' 張／持有 '+available+' 張'+(count>available?'（不足）':'');
   submit.disabled=!count||count>available;
   submit.textContent='確認'+mode.scrollTitle+'（'+count+' 件）';
  };
  bar.updateSelection();
  submit.onclick=()=>{
   if(activeBagEnchant()!==mode||submit.disabled)return;
   if(WeaponBlessing.batch(mode.scroll.uid,mode.scroll.key,mode.selected)){bagEnchant=null;refreshBagEnchant();}
  };
 }else if(mode.batch){
  const goal=uiElement('input');goal.type='number';goal.step='1';goal.required=true;goal.value=mode.goal;
  goal.setAttribute('aria-label','停止強化階級');
  if(mode.kind==='attribute'||mode.kind==='meisterEarring'){goal.min='1';goal.max=mode.kind==='attribute'?'5':'8';}
  if(mode.kind==='weapon'||mode.kind==='armor')goal.max=String(ItemEffects.maxEquipmentEnchant);
  const label=uiElement('label','','停止階級 ');label.append(goal);bar.append(label);
  goal.oninput=()=>{mode.goal=goal.value;};
  const submit=uiElement('button','','確認強化（'+mode.selected.size+' 件）');
  submit.type='button';submit.disabled=!mode.selected.size;
  submit.onclick=()=>{
   if(!goal.reportValidity()||!Number.isSafeInteger(goal.valueAsNumber))return;
   if(ItemEffects.batchEnchant(mode.scroll.uid,mode.selected,goal.valueAsNumber)){bagEnchant=null;refreshBagEnchant();}
  };
  actions.append(submit);
  bar.updateSelection=()=>{submit.disabled=!mode.selected.size;submit.textContent='確認強化（'+mode.selected.size+' 件）';};
 }
 actions.append(cancel);bar.append(actions);return bar;
}
const bagEnchantStyle=document.createElement('style');
bagEnchantStyle.textContent='.bag-enchant-bar{padding:8px;border:1px solid #a68d58;border-radius:5px;background:#202a2b;color:#f5e6bd;font:13px/1.4 system-ui;flex:none;box-sizing:border-box}.bag-enchant-bar[hidden]{display:none}.bag-enchant-bar p{margin:0 0 5px}.bag-enchant-bar label{display:flex;gap:6px;align-items:center;margin:0 0 5px}.bag-enchant-bar input{width:5em;padding:3px;color:#f5e6bd;background:#111a1c;border:1px solid #a68d58}.bag-enchant-actions{display:flex;gap:6px}.bag-enchant-actions button{padding:3px 8px;min-height:30px;border:1px solid #a68d58;border-radius:3px;background:#343b30;color:#f5e6bd}.bag-enchant-actions button:disabled{opacity:.5}.bag-enchant-batch .qy-bag-main{flex:1;min-height:0}.bag-enchant-active .qy-bf-tool,.bag-enchant-active .qy-bf-delete{display:none!important}.bag-enchant-mark{position:absolute;right:2px;top:1px;color:#fff1bb;background:#514327;border-radius:3px;padding:0 3px;font-size:12px;line-height:1.35;pointer-events:none}';
document.head.append(bagEnchantStyle);
function bindOwnedItemButton(button,entry,detail){
 window.QuickSlots?.bindSource(button,{kind:'item',key:entry.key});
 let press=null;button.onclick=()=>{
  const current=OwnedInventory.items.find(item=>item.uid===entry.uid);
  if(current)showItemDetails(current.item,detail,current,true,button.closest('.inventory-window'));
 };
 button.ondblclick=event=>{event?.preventDefault();if(movementTime()<suppressInventoryDblClickUntil)return;lastInventoryTap=null;beginBagEnchant(entry)};
 button.onpointerdown=e=>{if(e.pointerType==='touch'||e.pointerType==='pen')press={id:e.pointerId,x:e.clientX,y:e.clientY}};
 button.onpointercancel=()=>{press=null;lastInventoryTap=null};
 button.onpointerup=e=>{if(!press||press.id!==e.pointerId||!['touch','pen'].includes(e.pointerType))return;const moved=Math.hypot(e.clientX-press.x,e.clientY-press.y);press=null;if(moved>12){lastInventoryTap=null;return}const now=movementTime();if(lastInventoryTap?.uid===entry.uid&&now-lastInventoryTap.at<=350){e.preventDefault();lastInventoryTap=null;suppressInventoryDblClickUntil=now+500;beginBagEnchant(entry)}else lastInventoryTap={uid:entry.uid,at:now}};
}
function renderEquipmentPane(){
 const pane=makeClassicWindow('裝備'),sheet=uiElement('div','equipment-sheet');const portraitRef=document.createElement('img');portraitRef.src=currentPortrait();sheet.style.setProperty('--equipment-portrait','url("'+portraitRef.src+'")');
 for(const [slot,label] of equipmentSlots){const b=uiElement('button','equipment-slot'),entry=previewEquipment.get(slot),item=entry?.item,name=entry?OwnedInventory.displayName(entry):'';b.type='button';b.setAttribute('aria-label',label+(item?'：'+name+'，點擊卸下':'：空'));b.title=item?name+'（點擊卸下）':label;if(item){b.append(itemIcon(item));window.Awakening?.decorate(b,entry);
   if(b.matches('[data-aw],.aw-element,.aw-boss')){
    const rim=uiElement('span','gear-rim');
    rim.setAttribute('aria-hidden','true');
    b.style.setProperty('--aw-phase',-performance.now()+'ms');
    b.append(rim);
   }
   const value=entry.enchant||0;
   const badge=uiElement('span','gear-refine',(value>=0?'+':'')+value);
   badge.setAttribute('aria-hidden','true');
   b.append(badge);
  }else b.append(uiElement('span','slot-symbol',label));b.onclick=()=>{if(item){removePreviewItem(slot)}else toast(label+'欄位：取得裝備後可從背包穿戴。')};sheet.append(b)}
 const ac=uiElement('div','equipment-ac','Armor Class　'+previewArmorClass()),note=uiElement('p','classic-note','雙擊背包裝備穿戴／卸下');const summary=uiElement('div','equipment-summary'),status=uiElement('button','equipment-status-button','狀態');status.type='button';status.setAttribute('aria-label','開啟人物狀態');status.onclick=()=>panel('status');summary.append(ac,status);pane.append(sheet,summary,note);return pane;
}
// 背包每頁格數；character-bag-panels.js 改成整頁捲動
let inventoryPageSize=24;
function catalogMatches(){return OwnedInventory.items.filter(e=>(catalogKind==='all'||e.item.kind===catalogKind)&&(!catalogQuery||e.item.name.includes(catalogQuery)||OwnedInventory.displayName(e).includes(catalogQuery)||String(e.item.id)===catalogQuery))}
function renderInventoryPane(){
 const pane=makeClassicWindow('背包'),filter=uiElement('div','classic-filter'),query=uiElement('input'),select=uiElement('select');query.type='search';query.placeholder='搜尋持有物品';query.value=catalogQuery;query.setAttribute('aria-label','搜尋持有物品');for(const [value,label] of [['all','全部'],['weapon','武器'],['armor','防具'],['etcitem','道具']]){const o=uiElement('option','',label);o.value=value;select.append(o)}select.value=catalogKind;
 const scroll=uiElement('div','classic-grid-scroll'),grid=uiElement('div','classic-item-grid'),detail=uiElement('div','classic-item-detail'),pager=uiElement('div','classic-pager'),prev=uiElement('button','','‹'),next=uiElement('button','','›'),count=uiElement('span');prev.setAttribute('aria-label','上一頁背包');next.setAttribute('aria-label','下一頁背包');
 const tools=InventoryTools.mount(pane,refresh);
 let enchantBar;
 function refresh(){
  const mode=activeBagEnchant();
  pane.classList.toggle('bag-enchant-active',!!mode);
  pane.classList.toggle('bag-enchant-batch',!!mode?.batch);
  const nextBar=makeBagEnchantBar(mode,refreshBagEnchant);
  if(enchantBar)enchantBar.replaceWith(nextBar);else pane.prepend(nextBar);
  enchantBar=nextBar;
  const rows=catalogMatches(),pages=Math.max(1,Math.ceil(rows.length/inventoryPageSize));catalogPage=Math.max(0,Math.min(catalogPage,pages-1));grid.replaceChildren();const page=rows.slice(catalogPage*inventoryPageSize,catalogPage*inventoryPageSize+inventoryPageSize);for(const entry of page){const item=entry.item,b=uiElement('button','item-slot');b.type='button';b.dataset.bagUid=entry.uid;b.title=OwnedInventory.displayName(entry)+' × '+entry.count;b.setAttribute('aria-label',b.title);b.append(stoneIcon(item,itemIcon(item)));window.Awakening?.decorate(b,entry);if(entry.count>1)b.append(uiElement('span','inventory-count',String(entry.count)));if(entry.slot)b.append(uiElement('span','equipped-mark','E'));
  if(entry.enchant&&(item.kind==='weapon'||item.kind==='armor')){
   const mark=uiElement('span','inventory-enchant',(entry.enchant>0?'+':'')+entry.enchant);
   mark.setAttribute('aria-hidden','true');
   b.append(mark);
  }
  if(mode){
   const error=mode.scrollTitle?(WeaponBlessing.eligible(mode.scroll.key,entry)?'':'不適用'):ItemEffects.upgradeError(mode.scroll,entry);
   b.disabled=!!error;
   if(error)b.title+=' · '+error;
   else if(mode.batch){
    const mark=uiElement('span','bag-enchant-mark');
    const update=()=>{const chosen=mode.selected.has(entry.uid);b.setAttribute('aria-pressed',String(chosen));mark.textContent=chosen?'✓':'□';};
    b.append(mark);update();
    b.onclick=()=>{if(mode.selected.has(entry.uid))mode.selected.delete(entry.uid);else mode.selected.add(entry.uid);update();enchantBar.updateSelection();};
   }else{
    b.onclick=()=>{if(ItemEffects.applyEnchant(mode.scroll.uid,entry.uid,mode.kind)){bagEnchant=null;refreshBagEnchant();}};
   }
   b.ondblclick=e=>e.preventDefault();
  }else if(InventoryTools.selecting){b.disabled=!InventoryTools.canDiscard(entry.uid);b.classList.toggle('delete-selected',InventoryTools.selected.has(entry.uid));b.setAttribute('aria-pressed',String(InventoryTools.selected.has(entry.uid)));b.onclick=()=>{InventoryTools.toggle(entry.uid);refresh()};b.ondblclick=e=>e.preventDefault();}else bindOwnedItemButton(b,entry,detail);grid.append(b)}const cardTool=!mode&&!InventoryTools.selecting&&catalogPage===0&&window.MonsterCardsUI?.bagTile(catalogKind,catalogQuery);if(cardTool)grid.prepend(cardTool);for(let i=page.length+(cardTool?1:0);i<24;i++){const blank=uiElement('div','item-slot empty');blank.setAttribute('aria-hidden','true');grid.append(blank)}count.textContent=(catalogPage+1)+' / '+pages+'　'+rows.length+' 格';prev.disabled=catalogPage===0;next.disabled=catalogPage>=pages-1;InventoryTools.update()}
 query.oninput=()=>{catalogQuery=query.value.trim();catalogPage=0;refresh()};select.onchange=()=>{catalogKind=select.value;catalogPage=0;refresh()};prev.onclick=()=>{catalogPage--;refresh()};next.onclick=()=>{catalogPage++;refresh()};filter.append(query,select);scroll.append(grid);pager.append(prev,count,next);detail.append(uiElement('p','',OwnedInventory.items.length?'單擊查看，雙擊使用；拖曳至快捷欄可設定快捷鍵。':'背包是空的。取得道具後會出現在這裡。'));pane.append(filter,scroll,pager,detail,tools);refresh();return pane;
}
function statusVital(key,text){const row=uiElement('p','',text);row.dataset.playerVital=key;return row}
function renderStatusPane(){const profile=PlayerClassStats.read();const pane=makeClassicWindow('人物狀態'),name=uiElement('h3','status-name',window.activeCharacterName||job),statsGrid=uiElement('div','classic-stats-grid');pane.classList.add('status-window');for(const [key,label] of [['str','力量'],['dex','敏捷'],['con','體質'],['int','智力'],['wis','精神'],['cha','魅力']]){const row=uiElement('div');row.append(uiElement('span','',label),uiElement('strong','',String(profile.attributes[key]??'—')));statsGrid.append(row)}pane.append(name,uiElement('p','',job+' · Lv. '+profile.level),statsGrid,statusVital('hp','生命　'+hp+' / '+maxHp),statusVital('mp','魔力　'+mp+' / '+maxMp),uiElement('p','','基礎 HP／MP　'+(window.activeVitalGrowth?.maxHp??maxHp)+' ／ '+(window.activeVitalGrowth?.maxMp??maxMp)),uiElement('p','','額外 HP／MP　'+(maxHp-(window.activeVitalGrowth?.maxHp??maxHp))+' ／ '+(maxMp-(window.activeVitalGrowth?.maxMp??maxMp))),uiElement('p','','裝備 HP／MP　'+(window.NativeCombatRules?.vitals().gearHp||0)+' ／ '+(window.NativeCombatRules?.vitals().gearMp||0)),uiElement('p','','套裝 HP／MP　'+(window.NativeCombatRules?.vitals().setHp||0)+' ／ '+(window.NativeCombatRules?.vitals().setMp||0)),uiElement('p','','變身 HP／MP　'+(window.NativeCombatRules?.vitals().polyHp||0)+' ／ '+(window.NativeCombatRules?.vitals().polyMp||0)),uiElement('p','','初始體質／精神　'+playerAttributes.con+' ／ '+playerAttributes.wis),uiElement('p','','總防禦 AC　'+previewArmorClass()),uiElement('p','','魔法防禦 MR　'+(window.NativeCombatRules?.defense().mr||0)),uiElement('p','','自然回血　'+profile.hpRecoveryText),uiElement('p','','自然回魔　'+profile.mpRecoveryText),uiElement('p','','職業傷害加成　近 '+profile.meleeBonus+' ／ 遠 '+profile.rangedBonus),uiElement('p','','武器傷害（小型／大型）　'+(profile.weapon?.damage.join('／')??'空手')),uiElement('p','','套裝加成　'+(profile.equipmentSets.active.length?profile.equipmentSets.active.join('、')+'（'+EquipmentSets.label(profile.equipmentSets)+'）':'未生效')),uiElement('p','classic-note','屬性含已穿戴裝備；武器傷害為原始武器資料。'));return pane}
function renderMagicPane(){
 const pane=makeClassicWindow('魔法'),query=uiElement('input','magic-search'),scroll=uiElement('div','classic-grid-scroll');
 const grid=uiElement('div','classic-item-grid magic-grid'),detail=uiElement('section','classic-item-detail');
 pane.classList.add('magic-window');
 query.type='search';query.placeholder='搜尋魔法';query.setAttribute('aria-label','搜尋魔法');
 detail.setAttribute('aria-label','技能說明');
 function show(skill,info){
  detail.replaceChildren(uiElement('strong','',skill.name),uiElement('small','',info?.oilSkill?'學習等級 '+info.learningLevel:'技能階級 '+skill.level));
  if(info?.effect)detail.append(uiElement('p','skill-effect',info.effect));
  if(info?.usage)detail.append(uiElement('p','skill-usage',info.usage));
  const facts=[];
  if(info?.passive)facts.push('被動技能');
  else{
   const mana=info?.mana??skill.mp;
   facts.push('消耗 '+mana+' MP'+(info?.hp?'、'+info.hp+' HP':''));
   if(info?.material)facts.push('材料 '+info.material);
   if(info?.duration)facts.push('持續 '+info.duration+' 秒');
   if(info?.cooldown)facts.push('冷卻 '+info.cooldown+' 秒');
  }
  detail.append(uiElement('p','skill-facts',facts.join(' · ')));
  const available=PlayerSkills.supports(skill.id);
  const cast=uiElement('button','classic-use',info?.passive?'被動技能':'施放技能');
  cast.disabled=!!info?.passive||!available;
  cast.onclick=()=>{if(PlayerSkills.cast(skill.id,{support:true,manual:true}))closePanel();};
  const quick=uiElement('button','classic-use','放入快捷欄');
  quick.onclick=()=>QuickSlots.pick({kind:'skill',id:skill.id});
  detail.append(cast,quick);
  if(!info?.passive&&!available)detail.append(uiElement('small','','此技能的效果尚待接入。'));
 }
 function refresh(){
  grid.replaceChildren();
  const filter=query.value.trim();
  for(const skill of interfaceCatalog.skills){
   if(!PlayerSkills.knows(skill.id)||!skill.name||skill.name==='NULL')continue;
   const info=PlayerSkills.description(skill.id,skill);
   if(filter&&!skill.name.includes(filter)&&!info?.effect.includes(filter)&&!info?.usage.includes(filter))continue;
   const button=uiElement('button','item-slot');
   button.title=info?.effect?skill.name+'：'+info.effect:skill.name;
   button.setAttribute('aria-label',skill.name);
   window.QuickSlots?.bindSource(button,{kind:'skill',id:skill.id});
   button.append(itemIcon(skill));
   button.onclick=()=>show(skill,info);
   grid.append(button);
  }
 }
 query.oninput=refresh;
 scroll.append(grid);
 detail.append(uiElement('p','','點選技能圖示查看說明。'));
 pane.append(query,scroll,detail);
 refresh();
 return pane;
}
const priorClassicPanel=panel;
panel=function(type){
 if(!['bag','equipment','status','magic'].includes(type)){document.querySelector('#close').hidden=false;document.querySelector('#panel').classList.remove('classic-panel');document.querySelector('#panel').setAttribute('aria-label','遊戲選單');return priorClassicPanel(type)}
 lastInventoryTap=null;cancelPointerGesture({preserveNavigation:true});loadPreviewEquipment();previous=document.activeElement;classicTab=type;const overlay=document.querySelector('#panel'),content=document.querySelector('#panelContent');overlay.hidden=false;overlay.classList.add('classic-panel');overlay.setAttribute('aria-label','人物裝備與道具');content.replaceChildren();
 const dock=uiElement('div','classic-panel-dock');dock.dataset.tab=type;const pane=type==='bag'?renderInventoryPane():type==='equipment'?renderEquipmentPane():type==='status'?renderStatusPane():renderMagicPane();if(type==='bag')pane.classList.add('inventory-window');if(type==='equipment')pane.classList.add('equipment-window');dock.append(pane);content.append(dock);if(type==='equipment')fitEquipmentPane();if(type==='bag')InventoryTools.fit();document.querySelector('#close').hidden=true;pane.querySelector('.classic-close').focus();
};
window.ClassicPanels={equip:equipPreviewItem,remove:removePreviewItem,slotFor:slotForItem,get equipment(){return OwnedInventory.items.filter(e=>e.slot).map(e=>({slot:e.slot,key:e.key}))},get ac(){return previewArmorClass()},get matches(){return catalogMatches().length}};

function fitEquipmentPane(){const pane=document.querySelector('.equipment-window');if(!pane||pane.closest('.floating-game-window'))return;const top=document.querySelector('#panel').getBoundingClientRect().top,bottom=Math.min(game.getBoundingClientRect().bottom-12,shortcuts.getBoundingClientRect().top-8);pane.style.boxSizing='border-box';pane.style.maxHeight=Math.max(100,bottom-top)+'px';}
new ResizeObserver(fitEquipmentPane).observe(game);
