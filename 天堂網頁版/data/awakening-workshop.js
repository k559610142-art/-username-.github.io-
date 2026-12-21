// 奇岩廣場的固定服務 NPC。僅進入附近時投影，未開啟工坊不建立預覽。
window.AwakeningWorkshop=(()=>{
 const A=Awakening,game=document.querySelector('.game');
 const npc=document.createElement('button'),dialog=document.createElement('dialog');
 npc.id='aw-npc';npc.hidden=true;npc.type='button';
 npc.innerHTML='<span>喚醒師</span><img alt="" loading="lazy" src="assets/interface/awakener-giran.png">';
 dialog.id='aw-dialog';dialog.setAttribute('aria-label','奇岩覺醒工坊');
 game.append(npc,dialog);
 for(const el of [npc,dialog])for(const type of ['pointerdown','mousedown','touchstart','dblclick','wheel','keydown','click'])
  el.addEventListener(type,e=>e.stopPropagation());
 function render(selected='',message=''){
  const owner=OwnedInventory.owner,items=OwnedInventory.items,gear=items.filter(A.equipment);
  const stones=items.reduce((sum,e)=>sum+(e.key===A.key?e.count:0),0);
  dialog.innerHTML='<div class="aw-header"><strong>奇岩 · 覺醒工坊</strong><button type="button">關閉 ×</button></div>'+
   '<img class="aw-art" src="assets/interface/awakener-giran-art.png" alt="奇岩喚醒師"><select aria-label="選擇武器或防具"></select><div class="aw-card"></div>'+
   '<small>每次消耗喚醒石 × 1。強化 +6 以上（含 +6）才能覺醒。四種結果各 25%，重新覺醒會覆蓋舊效果，可能降階。</small>'+
   '<div class="aw-list"></div><footer><span><img class="aw-stone" src="'+A.icon+'" alt="">喚醒石 × '+stones+'</span><button id="aw-submit">覺醒</button></footer><output aria-live="polite"></output>';
  const find=s=>dialog.querySelector(s),select=find('select'),submit=find('#aw-submit'),out=find('output');
  const stone=find('.aw-stone'),holder=stone.parentNode;
  holder.prepend(stoneIcon({kind:'etcitem',id:A.id},stone));
  find('div.aw-header button').onclick=()=>dialog.close();
  gear.forEach((e,i)=>select.add(new Option((i+1)+'. '+OwnedInventory.displayName(e,{showZero:true})+(e.slot?'（穿戴中）':''),e.uid)));
  if(gear.some(e=>e.uid===selected))select.value=selected;
  function update(){
   const e=gear.find(i=>i.uid===select.value),card=find('.aw-card'),list=find('.aw-list');
   card.replaceChildren();list.replaceChildren();out.textContent='';
   submit.disabled=true;
   if(!e){card.textContent='背包中沒有武器或防具。';return;}
   const icon=document.createElement('div');icon.append(itemIcon(e.item));A.decorate(icon,e);
   card.append(icon,document.createTextNode(A.describe(e)+'　目前強化 '+((e.enchant||0)>=0?'+':'')+(e.enchant||0)+' / 需求 +6'));
   A.tiers.slice(1).forEach((t,i)=>{const line=document.createElement('div');line.textContent=A.describe(e,i+1);line.style.color=t.color;list.append(line)});
   const err=A.reason(e)||(!stones?'缺少喚醒石。':'');
   out.textContent=err;submit.disabled=!!err;submit.textContent=e.awakening?'重新覺醒':'覺醒';
   submit.onclick=()=>{
    if(submit.disabled)return;
    if(!confirm('消耗 1 顆喚醒石，覺醒「'+OwnedInventory.displayName(e,{showZero:true})+'」？'+(e.awakening?'原有覺醒將被覆蓋，可能降階。':'')))return;
    submit.disabled=true;
    render(e.uid,A.commit(e.uid,e.awakening||0,owner));
   };
  }
  select.onchange=update;update();if(message)out.textContent=message;
 }
 dialog.onclose=()=>{if(!dialog.open)dialog.replaceChildren()};
 npc.onclick=()=>{
  if(!A.nearby()){toast('請靠近喚醒師（33459, 32791）。');return}
  cancelPointerGesture({preserveNavigation:false});
  render();dialog.showModal();
 };
 // 只在有裝備動畫的視窗內短測。低幀率時保留靜態底色和光暈，重開視窗再評估。
 const sampled=new WeakSet();
 game.addEventListener('animationstart',event=>{
  if(!/^(aw-|stone-)/.test(event.animationName))return;
  const panel=event.target.closest('.floating-game-window,#aw-dialog');
  if(!panel||sampled.has(panel))return;
  sampled.add(panel);
  let start=0,count=0;
  function sample(t){
   if(!panel.isConnected||panel===dialog&&!dialog.open)return;
   if(!start)start=t;
   else count++;
   if(t-start<1800){requestAnimationFrame(sample);return}
   if(count*1000/(t-start)<40)panel.classList.add('aw-static');
  }
  requestAnimationFrame(sample);
 });
 dialog.addEventListener('close',()=>{sampled.delete(dialog);dialog.classList.remove('aw-static')});
 let last='';
 function draw(view,active){
  if(dialog.open&&(!active||!A.nearby()))dialog.close();
  if(active&&Math.abs(worldX-A.x)<50&&Math.abs(worldY-A.y)<50){
   const [px,py]=project(A.x,A.y),x=px*view.zoom+view.ox,y=py*view.zoom+view.oy;
   if(x>-80&&x<view.width+80&&y>0&&y<view.height+150){
    const transform='translate3d('+(x-48)+'px,'+(y-126)+'px,0) scale('+Math.min(1.5,Math.max(.75,view.zoom))+')';
    if(last!==transform)npc.style.transform=last=transform;
    if(npc.hidden)npc.hidden=false;
    return;
   }
  }
  if(!npc.hidden)npc.hidden=true;
 }
 return {draw};
})();
