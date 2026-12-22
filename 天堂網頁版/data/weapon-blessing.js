// 賦予祝福狀態沿用武器存檔欄位，和詛咒及強化值分開保存。
window.WeaponBlessing=(()=>{
 const id=990201,key='etcitem:'+id,repairId=990202,repairKey='etcitem:'+repairId;
 const template=INTERFACE_CATALOG.items.find(i=>i.kind==='etcitem'&&i.id===40087);
 const rule=ITEM_USE_RULES.definitions['etcitem:40087'];
 if(!template||!rule)throw Error('賦予祝福卷軸缺少基礎道具資料');
 if(INTERFACE_CATALOG.items.some(i=>i.id===id||i.id===repairId))throw Error('賦予祝福或毀損修復道具編號重複');
 INTERFACE_CATALOG.items.push({...template,id,name:'賦予祝福卷軸',type:'scroll',weight:0,icon:'assets/interface/items/weapon-blessing-scroll.png',
  sourceRules:{},description:'可指定武器、防具、盾牌或飾品。成功、不變、毀損各為 1/3。武器成功時傷害 +3、命中 +1；防具與飾品成功時 AC −1、MR +3。每件限成功一次，精煉值不變。毀損時保留裝備並強制卸下，無法再使用。60 等以上的怪物有固定 0.3% 機率掉落。'});
 ITEM_USE_RULES.definitions[key]={...rule,handler:'custom.WeaponBlessing',stackable:true,useType:'normal',minLevel:0,maxLevel:0,bless:1};
 INTERFACE_CATALOG.items.push({...template,id:repairId,name:'毀損修復捲',type:'scroll',weight:0,
  icon:'assets/interface/items/damage-repair-scroll.png',sourceRules:{},description:'消耗 1 張，修復一件因賦予祝福失敗而毀損的裝備。修復只解除毀損，保留精煉、屬性強化與 BOSS 附魔。鑽石商店每張 300 鑽石，傭兵團點數商店每張 500 傭兵點數。'});
 ITEM_USE_RULES.definitions[repairKey]={...ITEM_USE_RULES.definitions[key],handler:'custom.DamageRepair'};
 const bonusText=item=>item.kind==='weapon'?'額外傷害 +3、命中 +1':'防禦 AC −1、魔防 MR +3';
 function present(item,entry){
  if(!item||!entry.weaponBlessing)return item;
  if(entry.weaponBlessing==='damaged')return {...item,name:item.name+'(毀損)'};
  if(entry.weaponBlessing!=='blessed')return item;
  const sourceRules={...item.sourceRules};
  const blessedItem={...item,name:'祝福的 '+item.name,weaponBlessing:entry.weaponBlessing,sourceRules};
  if(item.kind==='armor'){
   sourceRules.m_def=(Number(sourceRules.m_def)||0)+3;
   blessedItem.ac=(Number(item.ac)||0)-1;
   return blessedItem;
  }
  const ranged=['bow','singlebow'].includes(item.type),old=ItemProperties.attackModifiers(item,ranged);
  if(ranged){sourceRules.bow_hit_modifier=old.hit+1;sourceRules.bow_dmg_modifier=old.damage+3;}
  else{sourceRules.hitmodifier=old.hit+1;sourceRules.dmgmodifier=old.damage+3;}
  return blessedItem;
 }
 function error(entry){
  if(!['weapon','armor'].includes(entry?.item?.kind)||entry.count!==1)return '請選擇一件武器、防具或飾品。';
  if(entry.weaponBlessing==='damaged')return '裝備已毀損，無法再使用。';
  return entry.weaponBlessing==='blessed'?'這件裝備已賦予祝福，不能重複祝福。':'';
 }
 function canRepair(entry){
  return entry?.weaponBlessing==='damaged'&&!entry.slot&&entry.count===1&&['weapon','armor'].includes(entry.item?.kind);
 }

 function batchTitle(k){return k===key?'賦予祝福':k===repairKey?'毀損修復':'';}
 function eligible(k,e){return k===repairKey?canRepair(e):k===key&&!error(e);}
 function processScroll(scrollUid,k,ids,single=false){
  if(window.gameFlowState!=='playing'||CharacterActions.dead||!batchTitle(k))return false;
  const targets=[...new Set(ids)],items=new Map(OwnedInventory.items.map(e=>[e.uid,e]));
  const scroll=items.get(scrollUid),repairing=k===repairKey;
  if(!targets.length||scroll?.key!==k||scroll.slot||scroll.count<targets.length){toast('可用卷軸不足。');return false;}
  for(const uid of targets){
   if(!eligible(k,items.get(uid))){toast(repairing?'請選擇因賦予祝福失敗而毀損的裝備。':error(items.get(uid)));return false;}
  }
  const next=OwnedInventory.snapshot,rows=new Map(next.map(e=>[e.uid,e])),used=rows.get(scrollUid);
  used.count-=targets.length;
  if(!used.count)next.splice(next.indexOf(used),1);
  const totals=[0,0,0];
  for(const uid of targets){
   const row=rows.get(uid);
   if(repairing){delete row.weaponBlessing;continue;}
   const outcome=Math.floor(Math.random()*3);
   totals[outcome]++;
   if(outcome===0)row.weaponBlessing='blessed';
   else if(outcome===2){row.weaponBlessing='damaged';row.slot=null;}
  }
  if(!OwnedInventory.applyChange(next,{skipAutoSell:repairing||!single}))return false;
  if(!single)toast(repairing?'已修復 '+targets.length+' 件裝備。':'祝福成功 '+totals[0]+' 件、維持不變 '+totals[1]+' 件、毀損 '+totals[2]+' 件。');
  else if(repairing)toast('修復成功：'+OwnedInventory.displayName(OwnedInventory.items.find(e=>e.uid===targets[0]))+' 已解除毀損。');
  else{
   const row=rows.get(targets[0]),target=items.get(targets[0]),outcome=totals.indexOf(1);
   toast(outcome===0?'賦予祝福成功：'+OwnedInventory.displayName(row)+'，'+bonusText(target.item)+'。':outcome===1?'賦予祝福結果：裝備維持不變。':'賦予祝福失敗：'+target.item.name+' 已毀損，已卸下且無法再使用。');
  }
  return true;
 }
 const apply=(scroll,target)=>processScroll(scroll,key,[target],true);
 const repair=(scroll,target)=>processScroll(scroll,repairKey,[target],true);
 const batch=(scroll,k,ids)=>processScroll(scroll,k,ids);
 function use(uid){
  const scroll=OwnedInventory.items.find(e=>e.uid===uid);
  if(scroll?.key!==key&&scroll?.key!==repairKey)return null;
  if(window.gameFlowState!=='playing'||CharacterActions.dead||scroll.slot)return false;
  const repairing=scroll.key===repairKey,title=repairing?'毀損修復':'賦予祝福';
  const items=OwnedInventory.items.filter(entry=>repairing?canRepair(entry):!error(entry));
  if(!items.length){toast(repairing?'背包裡沒有可修復的毀損裝備。':'背包裡沒有可賦予祝福的裝備。');return false;}
  cancelPointerGesture({preserveNavigation:true});
  const overlay=document.querySelector('#panel'),content=document.querySelector('#panelContent');
  overlay.classList.remove('classic-panel','reference-menu-panel','game-catalog-panel','npc-shop-panel','map-overview-panel','bookmark-panel');
  overlay.classList.add('native-dialog-panel');overlay.setAttribute('aria-label',title);
  overlay.querySelector('#close').hidden=false;overlay.hidden=false;
  const dialog=uiElement('div','native-dialog enchant-scroll-dialog'),select=uiElement('select'),submit=uiElement('button','','確認'+title);
  select.setAttribute('aria-label',repairing?'選擇毀損裝備':'選擇祝福裝備');select.append(new Option('選擇裝備',''));
  for(const entry of items)select.append(new Option(OwnedInventory.displayName(entry)+(entry.slot?'（已穿戴）':''),entry.uid));
  submit.type='button';submit.disabled=true;select.onchange=()=>{submit.disabled=!select.value;};
  submit.onclick=()=>{if((repairing?repair:apply)(uid,select.value))overlay.hidden=true;};
  if(repairing)dialog.append(uiElement('p','','消耗 1 張修復捲，移除毀損狀態。原有精煉、屬性強化與 BOSS 附魔都會保留。'));
  else dialog.append(uiElement('p','','每次消耗 1 張卷軸。成功、不變、毀損各為 1/3。'),uiElement('p','','每件裝備限成功一次，精煉值不變。武器成功時傷害 +3、命中 +1；防具、盾牌與飾品成功時 AC −1、MR +3。毀損時保留裝備並強制卸下，修復前無法使用。'));
  dialog.append(select,submit);
  content.replaceChildren(uiElement('h2','',title),dialog);overlay.scrollTop=0;return true;
 }
 return {id,key,present,use,apply,repair,batchTitle,eligible,batch,error,bonusText};
})();
