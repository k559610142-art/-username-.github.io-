'use strict';

if('serviceWorker' in navigator&&window.isSecureContext){
 const stats=window.TmAssetStats={hits:0,joined:0,loads:0,saved:0,requested:0};
 navigator.serviceWorker.addEventListener('message',event=>{
  if(event.data?.source!=='tm-assets'||event.source!==navigator.serviceWorker.controller)return;
  for(const key of Object.keys(stats))if(Number.isSafeInteger(event.data[key]))stats[key]+=event.data[key];
 });
 const script=new URL('../asset-storage-sw.js?v=3',document.currentScript.src);
 const controlled=!!navigator.serviceWorker.controller;
 const startedAt=performance.now();
 navigator.serviceWorker.register(script,{updateViaCache:"none"}).then(()=>{
  if(controlled)return;
  // On a first visit, subsequent requests use Storage after the worker takes control.
  // Refresh early only if necessary, before a player can interact with the login screen.
  const refresh=()=>{
   if(performance.now()-startedAt<1500&&document.readyState==='loading')location.reload();
  };
  if(navigator.serviceWorker.controller)refresh();
  else navigator.serviceWorker.addEventListener('controllerchange',refresh,{once:true});
 }).catch(error=>console.warn('素材 CDN 暫時無法啟動。',error.message));
}
