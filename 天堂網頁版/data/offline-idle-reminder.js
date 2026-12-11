window.OfflineIdleReminder=(()=>{
 let reminder=null;

 function close(){reminder?.close();}

 function show(){
  if(reminder)return;
  const dialog=uiElement('dialog','offline-idle-reminder');
  dialog.setAttribute('aria-label','離線掛機提醒');
  const header=uiElement('div','offline-idle-reminder-heading');
  const dismiss=uiElement('button','','✕ 關閉');
  dismiss.type='button';
  dismiss.setAttribute('aria-label','關閉影片提醒');
  dismiss.onclick=close;
  header.append(uiElement('h2','','離線掛機提醒'),dismiss);

  const video=uiElement('video','');
  video.src='assets/interface/offline-idle-reminder.mp4?v=1';
  video.controls=true;
  video.defaultMuted=true;
  video.muted=true;
  video.playsInline=true;
  video.setAttribute('aria-label','掛機滿五分鐘提醒影片');
  dialog.append(header,video,uiElement('p','','已掛機滿 5 分鐘，可以下線。'));
  dialog.addEventListener('close',()=>{
   video.pause();
   dialog.remove();
   if(reminder===dialog)reminder=null;
  },{once:true});

  reminder=dialog;
  document.body.append(dialog);
  dialog.showModal();
  dismiss.focus();
  video.play().catch(()=>{});
 }

 const style=uiElement('style','');
 style.textContent=`
 .offline-idle-reminder{box-sizing:border-box;width:min(580px,calc(100% - 24px));max-height:calc(100dvh - 24px);
   padding:14px;border:2px solid #b5975b;border-radius:12px;background:#211910;color:#f6e6c1;
   font:15px system-ui,sans-serif;overflow:auto}
 .offline-idle-reminder::backdrop{background:#000a}
 .offline-idle-reminder-heading{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
 .offline-idle-reminder h2{font-size:18px;margin:0}
 .offline-idle-reminder button{min-height:44px;padding:6px 12px;border:1px solid #977343;border-radius:6px;
   background:#34271b;color:#ffedc4;font:inherit;cursor:pointer}
 .offline-idle-reminder video{display:block;width:100%;max-height:55dvh;aspect-ratio:16/9;object-fit:contain;border-radius:5px;background:#0b0907}
 .offline-idle-reminder p{margin:12px 0 0}
 .offline-idle-reminder button:not([hidden]):last-child{margin-inline-start:auto}
 `;
 document.head.append(style);

 return {show,close};
})();
