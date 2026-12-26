// A card pack's animation is presentation-only. The server atomically consumes
// the pack and grants exactly one card, before the result is revealed.
window.CardPack=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 let busy=false,overlay=null,readyOwner=null,ready=false,saleEnabled=false,checking=null;
 const eligible=()=>!!window.TmCloud?.cardPackEnabled&&!!window.MonsterCards?.ready;
 const available=()=>eligible()&&readyOwner===window.activeCharacterId&&ready;
 const canBuy=()=>available()&&saleEnabled;
 function check(){
  if(!eligible())return Promise.resolve(false);
  const who=window.activeCharacterId;
  if(checking?.who===who)return checking.promise;
  readyOwner=who;ready=false;saleEnabled=false;
  const promise=Promise.all([window.TmCloud.cardPackStatus(),window.TmCloud.cardPackSaleStatus().catch(()=>false)]).then(([ok,sale])=>{
   if(window.activeCharacterId===who&&readyOwner===who){ready=ok===true;saleEnabled=sale===true;}
   return available();
  }).catch(()=>false).finally(()=>{if(checking?.promise===promise)checking=null;});
  checking={who,promise};return promise;
 }
 const close=()=>{if(!overlay)return;const video=overlay.querySelector('video');video?.pause();overlay.remove();overlay=null;};
 function animate(){
  close();
  const box=el('div','dc-summon card-pack-overlay'),stage=el('div','card-pack-stage'),skip=el('button','dc-summon-skip','跳過動畫 ▶');
  box.setAttribute('role','dialog');box.setAttribute('aria-label','卡片抽卡包');skip.type='button';box.append(stage,skip);document.body.append(box);overlay=box;
  let finished=false,resolveDone,timer;
  const done=new Promise(resolve=>{resolveDone=resolve;});
  const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);stage.querySelector('video')?.pause();skip.remove();resolveDone();};
  const fallback=()=>{if(finished)return;clearTimeout(timer);stage.replaceChildren(el('div','card-pack-mystery','?'));timer=setTimeout(finish,900);};
  if(window.CARD_PACK.media.video){
   const video=el('video');video.src=window.CARD_PACK.media.video;video.playsInline=true;video.preload='auto';video.onended=finish;video.onerror=fallback;stage.append(video);
   timer=setTimeout(finish,20000);video.play().catch(()=>{if(finished)return;video.muted=true;video.play().catch(fallback);});
  }else fallback();
  skip.onclick=finish;return {box,stage,done,finish};
 }
 function reveal(film,id){
  if(overlay!==film.box)return;
  const content=el('div','card-pack-result'),card=el('div','card-pack-reveal-card'),ok=el('button','dc-summon-ok','確定');
  card.append(MonsterCardsUI.face(id));ok.type='button';ok.onclick=close;
  content.append(el('h2','','獲得卡片！'),card,el('strong','',MonsterCards.name(id)),el('p','','已收入怪物卡片冊'),ok);
  film.stage.replaceChildren(content);ok.focus();
 }
 async function open(uid){
  if(busy||window.gameFlowState!=='playing'||window.CharacterActions?.dead)return false;
  const character=window.activeCharacterId,pending=window.TmCloud?.pendingCardPackOpen?.();
  if(!pending&&!window.OwnedInventory?.items.some(r=>r.uid===uid&&r.key===CARD_PACK.key&&!r.slot&&r.count>0))return false;
  busy=true;
  if(!available()&&!await check()){busy=false;window.toast?.('卡片抽卡包後台尚未開放，未消耗道具。');return false;}
  if(character!==window.activeCharacterId||window.gameFlowState!=='playing'){busy=false;return false;}
  const film=animate();
  try{
   const result=await TmCloud.openCardPack(pending?.uid||uid);
   if(!MonsterCards.parse(result.cardId))throw Error('抽卡結果尚未確認，請重新同步。');
   await MonsterCards.reload();await film.done;
   if(character!==window.activeCharacterId||window.gameFlowState!=='playing'){close();return true;}
   reveal(film,result.cardId);window.toast?.('獲得「'+MonsterCards.name(result.cardId)+'」！');
   return true;
  }catch(error){film.finish();close();window.toast?.(error.message||'開包失敗，請稍後再試。');return false;}
  finally{busy=false;}
 }
 function use(uid){if(busy)return false;void open(uid);return true;}
 return {use,open,available,canBuy,check,get busy(){return busy;}};
})();
