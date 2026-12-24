// 怪物卡片畫面：卡面、裝備鑲嵌視窗、背包詳情。規則在 monster-cards.js。
window.MonsterCardsUI=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const root='assets/'; // 線上圖片直接放在 Storage 的 assets/ 之下
 let current=null,bagStamp='';
 const removerName='卡片移除道具',removerIcon='data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMjggMTI4Ij48ZGVmcz48cmFkaWFsR3JhZGllbnQgaWQ9ImEiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iIzdmZTlmZiIvPjxzdG9wIG9mZnNldD0iLjQ1IiBzdG9wLWNvbG9yPSIjMmE4ZmQwIiBzdG9wLW9wYWNpdHk9Ii43Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMGEyYTUwIiBzdG9wLW9wYWNpdHk9IjAiLz48L3JhZGlhbEdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBpZD0iZyIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjEiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iI2ZmZjNiOCIvPjxzdG9wIG9mZnNldD0iLjQiIHN0b3AtY29sb3I9IiNlMmFiM2MiLz48c3RvcCBvZmZzZXQ9Ii43IiBzdG9wLWNvbG9yPSIjOGE1MzE1Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjZjNjZjcyIi8+PC9saW5lYXJHcmFkaWVudD48bGluZWFyR3JhZGllbnQgaWQ9ImMiIHgxPSIwIiB5MT0iMCIgeDI9IjAiIHkyPSIxIj48c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiM3YjNmYzQiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMxZDEyNDAiLz48L2xpbmVhckdyYWRpZW50PjxsaW5lYXJHcmFkaWVudCBpZD0icyIgeDE9IjAiIHkxPSIwIiB4Mj0iMSIgeTI9IjAiPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iIzVkNmI3YyIvPjxzdG9wIG9mZnNldD0iLjUiIHN0b3AtY29sb3I9IiNlZWY0ZmEiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiM0YTU2NjYiLz48L2xpbmVhckdyYWRpZW50PjwvZGVmcz48ZWxsaXBzZSBjeD0iNjQiIGN5PSI5OCIgcng9IjU0IiByeT0iMjYiIGZpbGw9InVybCgjYSkiLz48cGF0aCBkPSJNMjIgMTAwbDEyLTEwaDYwbDEyIDEwLTEyIDEzSDM0eiIgZmlsbD0iIzJiMzMzZSIgc3Ryb2tlPSJ1cmwoI2cpIiBzdHJva2Utd2lkdGg9IjQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48cGF0aCBkPSJNMzYgOTdoNTZsNSA0LTUgNUgzNmwtNS01eiIgZmlsbD0iIzA2MTIxZiIgc3Ryb2tlPSIjNThjZGY1IiBzdHJva2Utd2lkdGg9IjEuNSIvPjxwYXRoIGQ9Ik00MiAxMDBMMzYgNDRoNTZsLTYgNTZ6IiBmaWxsPSIjOGZlZmZmIiBvcGFjaXR5PSIuMjgiLz48ZyB0cmFuc2Zvcm09InJvdGF0ZSgtNyA2NCA2MikiPjxyZWN0IHg9IjQxIiB5PSIzNCIgd2lkdGg9IjQ2IiBoZWlnaHQ9IjYyIiByeD0iNSIgZmlsbD0idXJsKCNnKSIgc3Ryb2tlPSIjM2EyMTA4IiBzdHJva2Utd2lkdGg9IjIiLz48cmVjdCB4PSI0NiIgeT0iMzkiIHdpZHRoPSIzNiIgaGVpZ2h0PSI1MiIgcng9IjIiIGZpbGw9InVybCgjYykiIHN0cm9rZT0iIzNhMjEwOCIvPjxwYXRoIGQ9Ik02NCA0N2wxMSAxNi0xMSAxOC0xMS0xOHoiIGZpbGw9IiM1ZmUwZmYiIHN0cm9rZT0iI2U5ZmRmZiIgc3Ryb2tlLXdpZHRoPSIxLjUiLz48cGF0aCBkPSJNNjQgNDd2MzRNNTMgNjNoMjIiIHN0cm9rZT0iI2U5ZmRmZiIgc3Ryb2tlLXdpZHRoPSIxIiBvcGFjaXR5PSIuOCIvPjxwYXRoIGQ9Ik02NCA0N2wtMTEgMTZoMTF6IiBmaWxsPSIjZmZmIiBvcGFjaXR5PSIuNSIvPjwvZz48cGF0aCBkPSJNNjAgOEMzNiAxMiAyNCAyOCAyNyA0N2wxMiA4IDUtNy02LTZjLTEtMTEgOC0yMCAyNC0yM3oiIGZpbGw9InVybCgjcykiIHN0cm9rZT0iIzFhMjIyYyIgc3Ryb2tlLXdpZHRoPSIyLjUiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48cGF0aCBkPSJNNjggOGMyNCA0IDM2IDIwIDMzIDM5bC0xMiA2LTUtNyA2LTVjMS0xMS04LTE5LTI0LTIyeiIgZmlsbD0idXJsKCNzKSIgc3Ryb2tlPSIjMWEyMjJjIiBzdHJva2Utd2lkdGg9IjIuNSIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPjxjaXJjbGUgY3g9IjY0IiBjeT0iMTQiIHI9IjEwIiBmaWxsPSJ1cmwoI2cpIiBzdHJva2U9IiMzYTIxMDgiIHN0cm9rZS13aWR0aD0iMi41Ii8+PGNpcmNsZSBjeD0iNjQiIGN5PSIxNCIgcj0iNC41IiBmaWxsPSIjZTgzNjRmIiBzdHJva2U9IiNmZmQzYzgiLz48cGF0aCBkPSJNMTggNjBsMiA2IDYgMi02IDItMiA2LTItNi02LTIgNi0yek0xMDggNjZsMiA1IDUgMi01IDItMiA1LTItNS01LTIgNS0yeiIgZmlsbD0iI2ZmZiIvPjwvc3ZnPg==';
 const icon=()=>{const n=el('img','mc-remover-icon');n.alt='';n.src=removerIcon;return n;};
 const gearWithCards=()=>OwnedInventory.items.filter(r=>MonsterCards.socketed(r).length);
 function face(id){
  const p=MonsterCards.parse(id);
  if(!p)return el('span','',MonsterCards.name(id));
  const {card,finish}=p,slot=el('span','mc-slot'),node=el('span','mc-card mc-'+card.tier+(finish?' mc-'+finish:''));
  const art=el('img','mc-art');art.alt='';art.loading='lazy';art.decoding='async';art.src=root+'card-'+card.no+'.webp';
  art.onerror=()=>{art.onerror=null;art.src=root+card.no+'.webp';}; // 新圖未上傳時用舊圖
  const frame=el('span','mc-frame');frame.style.backgroundImage='url("'+root+'frame-'+(finish||card.tier)+'.webp")';
  const text=el('span','mc-text'),meta=el('span','mc-meta');
  meta.append(el('b','',MonsterCards.tierName[card.tier]+(finish?'・'+MonsterCards.finishName[finish]:'')),'　'+card.slot+'　'+card.race);
  text.append(meta,...card.eff.map(e=>el('span','mc-effect',e.t)));
  if(finish)text.append(el('span','mc-effect mc-bonus',MonsterCards.finishName[finish]+'：'+MonsterCards.bonusText(id).replace(/ /g,'\u00a0')));
  if(card.eff.length+(finish?1:0)>=4||finish&&card.eff.reduce((n,e)=>n+Math.ceil(e.t.length/15),0)>=2)text.classList.add('mc-dense');
  node.append(art,el('span','mc-shine'),frame,el('span','mc-name',card.name),text);
  slot.append(node);
  return slot;
 }
 const effects=MonsterCards.effects;
 function close(){current?.dialog.close();}
 // 移除視窗：指定裝備，或列出所有鑲有卡片的裝備。
 function openRemover(uid){
  if(window.gameFlowState!=='playing')return false;
  return show({mode:'remove',uid:uid||null});
 }
 function open(uid){
  const row=OwnedInventory.items.find(r=>r.uid===uid);
  if(!row||!row.socketCount||!MonsterCards.category(row))return false;
  return show({uid});
 }
 function show(view){
  close();
  if(typeof cancelPointerGesture==='function')cancelPointerGesture({preserveNavigation:true});
  const dialog=el('dialog','mc-dialog');dialog.id='monster-card-sockets';dialog.setAttribute('aria-label',view.mode?'移除卡片':'卡片鑲嵌');
  current={dialog,...view,owner:window.activeCharacterId,pick:null,confirm:null,notice:'',working:false};
  dialog.onclose=()=>{dialog.remove();if(current?.dialog===dialog)current=null;};
  document.body.append(dialog);render();dialog.showModal();
  return true;
 }
 async function run(work){
  const view=current;
  if(!view||view.working)return;
  view.working=true;view.notice='處理中…';render();
  const error=await work();
  view.working=false;view.notice=error;view.confirm=null;
  if(!error)view.pick=null;
  if(current===view)render();
 }
 // 一張已鑲的卡與「移除卡片」按鈕，按兩次才會消耗道具。
 function placedCard(view,row,entry){
  const box=el('div','mc-socket'),key=row.uid+'/'+entry.id,sure=view.confirm===key,pending=MonsterCards.state.removal;
  const button=el('button','',sure?'確認移除':'移除卡片');button.type='button';
  button.disabled=view.working||!MonsterCards.removers&&!(pending?.uid===row.uid&&pending.card===entry.id);
  button.setAttribute('aria-label',(sure?'確認移除':'移除')+MonsterCards.name(entry.id));
  button.onclick=()=>{if(!sure){view.confirm=key;view.notice='移除「'+MonsterCards.name(entry.id)+'」會消耗 1 個'+removerName+'，卡片會回到卡片冊。';render();return;}run(()=>MonsterCards.remove(row.uid,entry.id));};
  box.append(face(entry.id),button);
  return box;
 }
 function removerLine(){
  const line=el('p','mc-remover-line');
  line.append(icon(),el('span','',removerName+'：'+MonsterCards.removers+' 個'+(MonsterCards.removers?'':'。請到傭兵商店用 '+MonsterCards.limits.removerCost+' 傭兵點數兌換。')));
  return line;
 }
 function renderRemover(view){
  const {dialog}=view,scroll=dialog.scrollTop,rows=gearWithCards().filter(r=>!view.uid||r.uid===view.uid);
  const notice=el('p','mc-notice',view.notice),exit=el('button','','關閉'),actions=el('div','mc-actions');
  notice.setAttribute('role','status');exit.type='button';exit.onclick=close;actions.append(notice,exit);
  const list=rows.map(row=>{
   const part=el('section','mc-gear'),sockets=el('div','mc-sockets');
   sockets.append(...MonsterCards.socketed(row).map(entry=>placedCard(view,row,entry)));
   part.append(el('h3','',OwnedInventory.displayName(row)+(row.slot?'（穿戴中）':'')),sockets);
   return part;
  });
  if(!list.length)list.push(el('p','',view.uid?'這件裝備沒有鑲卡片。':'目前沒有鑲著卡片的武器或裝備。'));
  dialog.replaceChildren(el('h2','','移除卡片'),el('p','','選擇要取下的卡片。每取下 1 張消耗 1 個道具，卡片會回到卡片冊。'),removerLine(),...list,actions);
  dialog.scrollTop=scroll;
 }
 // 數量或鑲嵌內容改變時，同步背包格子與裝備介紹。
 function refresh(){
  render();
  const stamp=window.activeCharacterId+'/'+MonsterCards.removers+'/'+gearWithCards().map(r=>r.uid+MonsterCards.socketed(r).map(c=>c.id)).join();
  if(stamp===bagStamp)return;
  bagStamp=stamp;window.FloatingWindows?.refreshInventory();
 }
 // 背包裡的道具格。數量記在後台，不佔背包格數。
 function bagTile(kind,query){
  if(!MonsterCards.ready||!MonsterCards.removers||!['all','etcitem'].includes(kind)||query&&!removerName.includes(query))return null;
  const b=el('button','item-slot');b.type='button';b.dataset.cardRemover='1';b.title=removerName+' × '+MonsterCards.removers+'：點選後選擇要移除的卡片';b.setAttribute('aria-label',b.title);
  b.append(icon());if(MonsterCards.removers>1)b.append(el('span','inventory-count',String(MonsterCards.removers)));
  b.onclick=()=>openRemover();
  return b;
 }
 function render(){
  const view=current;
  if(!view)return;
  if(view.mode){
   if(view.owner!==window.activeCharacterId||window.gameFlowState!=='playing')return close();
   return renderRemover(view);
  }
  const row=OwnedInventory.items.find(r=>r.uid===view.uid);
  if(!row||view.owner!==window.activeCharacterId||window.gameFlowState!=='playing')return close();
  const {dialog}=view,placed=MonsterCards.socketed(row),category=MonsterCards.category(row),counts=MonsterCards.counts();
  const scroll=dialog.querySelector('.mc-owned')?.scrollTop||0;
  const sockets=el('div','mc-sockets');
  for(let i=0;i<row.socketCount;i++){
   if(placed[i]){sockets.append(placedCard(view,row,placed[i]));continue;}
   const box=el('div','mc-socket');box.append(el('div','mc-hole','空孔'));
   sockets.append(box);
  }
  const owned=el('div','mc-owned');
  const list=MonsterCards.all.filter(id=>counts[id]&&MonsterCards.parse(id).card.slot===category);
  for(const id of list){
   const pick=el('button','mc-pick');pick.type='button';pick.setAttribute('aria-pressed',String(view.pick===id));pick.disabled=view.working;
   const info=el('span');info.append(el('strong','',MonsterCards.name(id)+' × '+counts[id]),el('small','',effects(id)));pick.append(face(id),info);pick.setAttribute('aria-label',MonsterCards.name(id)+'，'+effects(id));
   pick.onclick=()=>{view.pick=id;view.confirm=null;view.notice=MonsterCards.insertError(row,id)||MonsterCards.name(id)+'：'+effects(id);render();};
   owned.append(pick);
  }
  if(!list.length)owned.append(el('p','','卡片冊裡沒有可以鑲在'+category+'的卡片。擊敗怪物有機會掉落。'));
  const insert=el('button','','鑲嵌這張卡'),exit=el('button','','關閉'),actions=el('div','mc-actions');
  insert.type=exit.type='button';
  insert.disabled=view.working||!view.pick||!!MonsterCards.insertError(row,view.pick);
  insert.onclick=()=>run(()=>MonsterCards.insert(view.uid,view.pick));
  exit.onclick=close;
  const notice=el('p','mc-notice',view.notice);notice.setAttribute('role','status');actions.append(notice,insert,exit);
  dialog.replaceChildren(el('h2','',OwnedInventory.displayName(row)),el('p','','可鑲'+category+'卡，'+placed.length+'／'+row.socketCount+' 孔。同一種卡片全身只能鑲一張，BOSS 卡最多 '+MonsterCards.limits.boss+' 張。'),
   sockets,removerLine(),el('h3','','可鑲嵌的卡片'),owned,actions);
  dialog.querySelector('.mc-owned').scrollTop=scroll;
 }
 // 背包／裝備詳情的鑲嵌區
 function gearDetail(detail,entry){
  const placed=MonsterCards.socketed(entry),total=entry.socketCount||0;
  detail.append(el('p','classic-weapon-soul mc-gear-line','鑲嵌孔：'+total+'/3 洞　'+'◆ '.repeat(placed.length)+'◯ '.repeat(Math.max(0,total-placed.length))));
  for(const card of placed)detail.append(el('p','classic-weapon-soul mc-gear-line',MonsterCards.name(card.id)+'：'+effects(card.id)));
  if(!total||!MonsterCards.category(entry))return;
  if(placed.length){
   const off=el('button','classic-use',MonsterCards.removers?'移除卡片':'移除卡片（需移除道具）');off.type='button';off.disabled=!MonsterCards.removers&&!MonsterCards.state.removal;
   off.onclick=()=>openRemover(entry.uid);detail.append(off);
  }
  const button=el('button','classic-use','鑲嵌卡片');button.type='button';button.onclick=()=>open(entry.uid);detail.append(button);
 }
 // 卡片收藏頁
 const rows=()=>MonsterCards.all.map(id=>{const p=MonsterCards.parse(id);return {cardId:id,id:'No.'+p.card.no,name:MonsterCards.name(id),
  search:[p.card.name,p.card.slot,p.card.race,MonsterCards.tierName[p.card.tier],MonsterCards.finishName[p.finish]+'卡',effects(id)].join(' ')};});
 function tile(node,row){
  const got=MonsterCards.seen(row.cardId),n=MonsterCards.counts()[row.cardId]||0,worn=(MonsterCards.owned()[row.cardId]||0)-n;
  node.classList.add('mc-tile',got?'collection-unlocked':'collection-locked');node.classList.toggle('mc-locked',!got);
  node.setAttribute('aria-label',row.name+(got?'，已收集':'，未收集'));
  node.append(face(row.cardId),el('strong','',row.name),el('small','',got?[n?'持有 '+n:'',worn?'已鑲嵌 '+worn:''].filter(Boolean).join('・')||'已收集':'未收集'));
 }
 function detail(node,row){
  const {card,finish}=MonsterCards.parse(row.cardId),got=MonsterCards.seen(row.cardId),n=MonsterCards.counts()[row.cardId]||0;
  const picture=el('div','mc-detail');picture.append(face(row.cardId));
  node.append(picture,el('strong','',effects(row.cardId)),el('p','',(got?'已收集':'未收集')+'　卡片冊持有 '+n+' 張'),
   el('p','','鑲嵌部位：'+card.slot),el('p','','取得方式：擊敗「'+card.name+'」有機會掉落'));
  if(finish)node.append(el('small','','閃光與鑽石的加成，全身合計最多算 '+MonsterCards.limits.finish+' 張。'));
  if(!MonsterCards.ready)node.append(el('p','','卡片由後台保管，後台開放並登入雲端帳號後才會掉落。'));
  else if(n){const sell=el('button','mc-sell','用鑽石寄賣');sell.type='button';sell.onclick=()=>{closePanel();DiamondCommerce.open('exchange','monster-card:'+row.cardId);};node.append(sell);}
  node.append(el('small','','收藏本身不增加能力，鑲在裝備上才會生效。從背包點選有孔的裝備，再按「鑲嵌卡片」。'));
 }
 return {face,effects,open,close,refresh,openRemover,bagTile,removerIcon,gearDetail,rows,tile,detail};
})();
