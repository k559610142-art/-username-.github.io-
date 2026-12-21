window.GiranNoticeBoard=(()=>{
 const style=document.createElement('style');
 style.textContent=`
 #giran-board{position:absolute;left:0;top:0;z-index:3;width:106px;height:96px;padding:0;background:transparent;border:0;cursor:pointer;transform-origin:bottom center;touch-action:manipulation}
 #giran-board strong{position:absolute;top:0;left:0;right:0;border:1px solid #baa47b;border-radius:6px;background:#181921ee;color:#ffe39d;font:bold 16px/24px sans-serif;text-shadow:1px 1px #000}
 #giran-board span{position:absolute;inset:30px 8px 19px;display:flex;justify-content:space-evenly;background:linear-gradient(#956338,#684125);border:2px solid #442816;border-top:6px solid #54321c;box-shadow:0 2px 4px #21170caa}
 #giran-board:before,#giran-board:after{content:"";position:absolute;bottom:0;left:20px;width:7px;height:28px;background:#684123;border:2px solid #402411}
 #giran-board:after{left:auto;right:20px;z-index:-1}
 #giran-board i{width:30px;height:32px;margin-top:3px;background:radial-gradient(circle at 50% 3px,#ac311b 2px,transparent 3px),repeating-linear-gradient(#927850 0 2px,transparent 2px 6px) center 9px/21px 19px no-repeat,#f6e3b6;box-shadow:1px 2px 2px #392314}
 #giran-board:hover{filter:brightness(1.18)}
 #giran-funds{box-sizing:border-box;width:min(490px,94vw);max-height:90dvh;overflow:auto;margin:auto;padding:18px;border:2px solid #b78a48;border-radius:14px;background:linear-gradient(#2a2119,#17130f);color:#f6ebd5;font:17px/1.55 sans-serif;box-shadow:0 8px 40px #0009;overflow-wrap:anywhere}
 #giran-funds::backdrop{background:#08070599}
 #giran-funds[open]{display:flex;flex-direction:column;overflow:hidden}
 #giran-funds .funds-content{min-height:0;overflow-y:auto;overscroll-behavior:contain}
 #giran-funds .funds-title{display:flex;flex:none;gap:8px;align-items:center;justify-content:space-between;color:#ffd47c;font-size:23px;font-weight:bold}
 #giran-funds button{background:#682718;border:1px solid #edc077;color:#ffe3a6;border-radius:10px;flex:none;min-width:82px;height:44px;padding:0 10px;font:bold 17px/1 sans-serif;cursor:pointer}
 #giran-funds article{display:grid;grid-template-columns:1fr 1.2fr;gap:12px;margin:16px 0}
 #giran-funds section{border:1px solid #614e35;border-radius:12px;padding:14px;background:#211c15;white-space:pre-line;user-select:text}
 #giran-funds section:first-child{grid-column:1/-1}
 #giran-funds b{display:block;margin-bottom:10px;color:#efc56e}
 #giran-funds footer{color:#bda98a;font-size:14px;white-space:pre-line}
 @media(max-width:420px){#giran-funds article{grid-template-columns:1fr}}
 `;
 document.head.append(style);
 const board=document.createElement('button'),dialog=document.createElement('dialog');
 board.id='giran-board';board.type='button';board.hidden=true;
 board.innerHTML='<strong>遊戲告示牌</strong><span><i></i><i></i></span>';
 dialog.id='giran-funds';dialog.setAttribute('aria-label','遊戲告示牌');
 dialog.innerHTML='<div class="funds-title">📋 遊戲告示牌<button type="button" aria-label="關閉">關閉 ×</button></div><div class="funds-content"><article></article><footer></footer></div>';
 document.querySelector('.game').append(board,dialog);
 for(const el of [board,dialog])for(const type of ['pointerdown','mousedown','touchstart','dblclick','wheel','keydown'])
  el.addEventListener(type,e=>e.stopPropagation());
 dialog.querySelector('button').onclick=()=>dialog.close();
 dialog.onclick=e=>e.stopPropagation();
 function render(f){
  const cards=dialog.querySelector('article');
  cards.replaceChildren();
  function card(label,value){
   const section=document.createElement('section'),title=document.createElement('b');
   title.textContent=label;
   section.append(title,String(value??'').trim()||'尚未公布');
   cards.append(section);
  }
  card('🤝 贊助人',f.sponsors?.join('、'));
  card('💰 目前遊戲經費',f.balance);
  card('📜 開支',f.expenses?.join('\n'));
  dialog.querySelector('footer').textContent=[f.message,f.updatedAt&&'更新日期 '+f.updatedAt].filter(Boolean).join('\n');
 }
 let generation=0,timer;
 const money=n=>'NT$ '+n.toLocaleString('zh-TW');
 async function refresh(id){
  if(id!==generation||!dialog.open||!window.TmCloud?.signedIn||window.TmCloud.offlineOnly)return;
  try{
   const f=await window.TmCloud.fundingNotice();
   if(id!==generation||!dialog.open)return;
   if(f)render({...f,balance:money(f.balance),expenses:f.expenses.map(r=>r.name+'　'+money(r.amount)),
    updatedAt:new Date(f.updatedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei'})});
   else render(window.ServerFunding);
  }catch{
   if(id!==generation||!dialog.open)return;
   dialog.querySelector('footer').textContent='暫時無法同步，顯示內容可能不是最新資料。';
  }
  if(id===generation&&dialog.open)timer=setTimeout(()=>refresh(id),30000);
 }
 dialog.onclose=()=>{if(!dialog.open){generation++;clearTimeout(timer);}};
 board.onclick=e=>{
  e.stopPropagation();
  clearTimeout(timer);
  render(window.ServerFunding||{});
  dialog.showModal();
  refresh(++generation);
 };
 let last='';
 function draw(view,playing){
  const active=playing&&window.activeMapId===4;
  window.AwakeningWorkshop?.draw(view,active);
  if(!active&&dialog.open)dialog.close();
  if(active&&view.width&&view.height){
   const [px,py]=project(33438,32799),x=px*view.zoom+view.ox,y=py*view.zoom+view.oy;
   if(x>-80&&x<view.width+80&&y>0&&y<view.height+150){
    const transform='translate3d('+(x-53)+'px,'+(y-96)+'px,0) scale('+Math.min(1.5,Math.max(.75,view.zoom))+')';
    if(last!==transform)board.style.transform=last=transform;
    if(board.hidden)board.hidden=false;
    return;
   }
  }
  if(!board.hidden)board.hidden=true;
 }
 return {draw};
})();
