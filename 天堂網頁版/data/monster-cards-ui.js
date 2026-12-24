// 怪物卡片畫面：卡面、裝備鑲嵌視窗、背包詳情。規則在 monster-cards.js。
window.MonsterCardsUI=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const root='assets/'; // 線上圖片直接放在 Storage 的 assets/ 之下
 let current=null,bagStamp='';
 const removerName='卡片移除道具',removerIcon='data:image/webp;base64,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';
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
