window.GMInbox=(()=>{
 const el=(tag,cls,text)=>uiElement(tag,cls,text);
 const formatDate=new Intl.DateTimeFormat('zh-TW',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Taipei'});
 let dialog=null,reload=null;
 let pending=false,sequence=0;
 let checkedAccount=null,checkedAt=0,checking=false,messageIds=[],hasUnread=false;
 const seenKey=account=>'lineage-gm-inbox-seen:'+account;
 function seen(account){
  try{return new Set(JSON.parse(localStorage.getItem(seenKey(account))||'[]'));}
  catch{return new Set();}
 }
 function updateUnread(account,messages,read=false){
  if(entryAccount!==account)return;
  checkedAccount=account;
  pending=messages.some(mail=>mail.claimable);
  messageIds=messages.map(mail=>mail.id);
  const previous=seen(account);
  if(read){
   try{localStorage.setItem(seenKey(account),JSON.stringify([...new Set([...messageIds,...previous])].slice(0,200)));}catch{}
  }
  hasUnread=pending||!read&&messageIds.some(id=>!previous.has(id));
  window.dispatchEvent(new Event('tianmo-mail-unread'));
 }
 async function checkUnread(force=false){
  if(window.gameFlowState!=='playing'||!window.TmCloud?.signedIn||window.TmCloud.offlineOnly||document.hidden){
   if(checkedAccount!==null&&(window.gameFlowState!=='playing'||window.TmCloud?.offlineOnly||!window.TmCloud?.signedIn)){
    checkedAccount=null;messageIds=[];hasUnread=false;
    window.dispatchEvent(new Event('tianmo-mail-unread'));
   }
   return;
  }
  const account=entryAccount;
  if(checking||dialog?.open||!force&&checkedAccount===account&&Date.now()-checkedAt<60000)return;
  const token=++sequence;
  checking=true;
  if(checkedAccount!==account){messageIds=[];hasUnread=false;}
  checkedAccount=account;checkedAt=Date.now();
  try{
   const messages=await window.TmCloud.getGMInboxSummary();
   if(token===sequence&&window.gameFlowState==='playing')updateUnread(account,messages);
  }catch{}finally{checking=false;}
 }
 function open(){
  if(window.gameFlowState!=='playing'||dialog?.open)return;
  const box=el('dialog','diamond-commerce daily-check-in');
  box.setAttribute('aria-label','信件');
  const head=el('div','dc-heading'),close=el('button','dc-close','✕');
  close.type='button';close.setAttribute('aria-label','關閉信件');close.onclick=()=>box.close();
  head.append(el('strong','','信件'),close);
  const body=el('div','dc-body'),list=el('div','dc-products');
  list.style.gridTemplateColumns='minmax(0,1fr)';
  const refresh=el('button','dc-button','重新整理');
  refresh.type='button';
  const status=el('p','dc-notice');status.setAttribute('role','status');
  body.append(refresh,status,list);
  box.append(head,body);
  dialog=box;game.append(box);box.showModal();
  const account=entryAccount;
  async function removeMail(mail,card,button){
   if(!box.open||entryAccount!==account||refresh.disabled||button.disabled)return;
   if(!window.confirm('確定刪除這封信件？'))return;
   button.disabled=refresh.disabled=true;
   status.textContent='刪除信件中…';
   try{
    await window.TmCloud.deleteGMInboxMessage(mail.id);
    if(box.open&&entryAccount===account){
     card.remove();
     status.textContent=list.children.length?'已刪除信件。':'目前沒有信件。';
    }
   }catch(error){
    if(box.open&&entryAccount===account)status.textContent=error.code==='PGRST202'?'信件刪除功能尚未部署。':'刪除失敗，請再試一次。';
   }finally{button.disabled=refresh.disabled=false;}
  }
  async function claimMail(mail,button){
   if(!box.open||entryAccount!==account||refresh.disabled||button.disabled)return;
   button.disabled=refresh.disabled=true;
   status.textContent='獎勵領取中…';
   let message;
   try{
    await window.TmCloud.claimGMInboxMessage(mail.id);
   }catch(error){
    message=error.code==='PGRST202'?'信件領取功能尚未部署。':error.message||'領取失敗，請再試一次。';
   }finally{button.disabled=refresh.disabled=false;}
   if(!box.open||entryAccount!==account)return;
   if(message){status.textContent=message;return;}
   await load();
  }
  async function load(){
   if(!box.open||refresh.disabled)return;
   if(!window.TmCloud?.signedIn||window.TmCloud.offlineOnly){
    status.textContent='請登入雲端帳號後查看信件。';
    return;
   }
   ++sequence;
   refresh.disabled=true;status.textContent='讀取信件中…';
   try{
    const messages=await window.TmCloud.getGMInbox();
    if(!box.open||entryAccount!==account)return;
    checkedAt=Date.now();
    updateUnread(account,messages,true);
    list.replaceChildren();
    for(const mail of messages){
     const diamond=mail.itemKey==='diamonds';
     const item=INTERFACE_CATALOG.items.find(row=>row.kind+':'+row.id===mail.itemKey);
     const card=el('article','dc-product');
     card.style.cssText='min-height:0;align-items:flex-start;text-align:left;gap:5px;padding:12px;overflow-wrap:anywhere';
     const time=Date.parse(mail.sentAt);
     card.append(el('h3','','GM 道具通知'),
      el('span','',(diamond?'鑽石':(mail.enchant>0?'+'+mail.enchant+' ':'')+(item?.name||mail.itemKey))+' × '+BigInt(mail.quantity).toLocaleString('zh-TW')),
      el('span','dc-muted',diamond?(mail.claimable?'可領取至目前角色的鑽石餘額':'鑽石已領取'):mail.claimable?'可領取至目前角色的背包':mail.claimed?'已領取至背包':mail.delivered?'已送達帳號倉庫':'等待送入帳號倉庫'));
     if(mail.claimable)card.append(el('span','dc-muted','依可用容量領取，未領完的數量會保留在信件中。'));
     if(mail.reason)card.append(el('span','','發放原因：'+mail.reason));
     if(Number.isFinite(time))card.append(el('small','',formatDate.format(time)));
     const action=el('button','dc-button',mail.claimable?(diamond?'領取鑽石':'領取到背包'):'刪除信件');
     action.type='button';
     action.onclick=mail.claimable?()=>claimMail(mail,action):()=>removeMail(mail,card,action);
     card.append(action);
     list.append(card);
    }
    status.textContent=messages.length?'':'目前沒有信件。';
   }catch(error){
    if(box.open&&entryAccount===account)status.textContent=error.code==='PGRST202'?'信件功能尚未部署。':'信件無法讀取，請重新整理。';
   }finally{refresh.disabled=false;}
  }
  refresh.onclick=reload=load;
  box.addEventListener('close',()=>{
   box.remove();
   if(dialog===box){dialog=null;reload=null;}
  },{once:true});
  load();
 }
 window.addEventListener('tianmo-gm-warehouse-delivered',()=>{
  if(reload)reload();else{checkedAt=0;checkUnread();}
 });
 window.addEventListener('storage',event=>{
  if(event.key!==seenKey(entryAccount)||checkedAccount!==entryAccount)return;
  const previous=seen(entryAccount);
  hasUnread=pending||messageIds.some(id=>!previous.has(id));
  window.dispatchEvent(new Event('tianmo-mail-unread'));
 });
 document.addEventListener('visibilitychange',()=>checkUnread(true));
 // Local timer only. Account changes need a prompt first check.
 setInterval(checkUnread,5000);
 return {open,checkUnread,get unread(){return checkedAccount===entryAccount&&hasUnread;}};
})();
