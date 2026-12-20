'use strict';

const assetRoot=new URL('assets/',self.registration.scope);
const storageRoot='https://bzozxhkalyuijsrqkmto.supabase.co/storage/v1/object/public/tianmo-assets/';

function objectKey(pathname){
 return pathname.split('/').map(part=>{
  const name=decodeURIComponent(part);
  if(/^[A-Za-z0-9._-]+$/.test(name)&&!name.startsWith('_tmu_'))return name;
  const bytes=new TextEncoder().encode(name);
  return '_tmu_'+btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 }).join('/');
}

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

// Keep login available while a Pages rollout is propagating.
self.TM_ASSET_VERSIONS={};
let manifestReady=false;
try{importScripts('./asset-versions.js');manifestReady=true;}catch(error){
 console.warn('素材版本清單暫時無法載入，改用短效快取。',error.message);
}

const prefix='tm-public:'+assetRoot.pathname+':';
const pending=new Map(), reports=new Map();
const day=86400000;
let stores, nextCheck=0, checks=0;
async function openStores(){
 const names=(await caches.keys()).filter(n=>n.startsWith(prefix)).sort().reverse();
 if(!names.length)names.push(prefix+Date.now());
 return Promise.all(names.map(async name=>({name,cache:await caches.open(name)})));
}
// Last-use metadata is batched in the worker; never scan the cache on a frame.
const touches=new Map();
let dbPromise,flushJob,urgent=false;
function accessDB(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const open=indexedDB.open(prefix+'access',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('entries',{keyPath:'id'}).createIndex('used','used');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>resolve(open.result);
 });
 return dbPromise;
}
function updateAccess(db,rows,remove=false){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('entries','readwrite'),table=tx.objectStore('entries');
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
  for(const row of rows)if(remove)table.delete(row.id);else table.put(row);
 });
}
function oldest(db){
 return new Promise((resolve,reject)=>{
  const r=db.transaction('entries').objectStore('entries').index('used').getAll(null,128);
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
 });
}
async function maintain(list,db,full){
 const now=Date.now();
 if(!full&&now<nextCheck&&checks<256)return;
 checks=0;nextCheck=now+300000;
 const space=await navigator.storage?.estimate?.();
 const tight=full||space?.usage>space?.quota*.8;
 if(!tight&&!(space?.usage>512*1024*1024))return;
 const removed=[];
 // Include entries inherited from the old rotating caches without opening their bodies.
 for(const store of list){
  if(store.indexed)continue;
  const keys=await store.cache.keys();
  for(let i=0;i<keys.length;i+=128){
   const tx=db.transaction('entries','readwrite'),table=tx.objectStore('entries');
   const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
   for(const {url:key} of keys.slice(i,i+128)){
    const id=store.name+'|'+key;
    const req=table.getKey(id);
    req.onsuccess=()=>{if(req.result===undefined)table.put({id,key,name:store.name,used:0})};
   }
   await done;
  }
  store.indexed=true;
 }
 let freed=0;
 for(const row of await oldest(db)){
  if(touches.has(row.id)||now-row.used<(tight?60000:7*day))continue;
  const store=list.find(s=>s.name===row.name);
  if(store&&await store.cache.delete(row.key))freed+=row.size||0;
  removed.push(row);
  if(freed>=16*1024*1024)break;
 }
 if(removed.length)await updateAccess(db,removed,true);
}
function remember(list,store,key,size,full=false){
 if(full)urgent=true;
 else{
  const id=store.name+'|'+key;
  touches.set(id,{id,key,name:store.name,used:Date.now(),size});
 }
 if(!flushJob)flushJob=(async()=>{
  do{
   await new Promise(resolve=>setTimeout(resolve,350));
   const batch=[...touches.values()],full=urgent;
   touches.clear();urgent=false;checks+=batch.length;
   const db=await accessDB();
   if(batch.length)await updateAccess(db,batch);
   await maintain(list,db,full);
  }while(touches.size||urgent);
 })().catch(()=>{dbPromise=null;touches.clear()}).finally(()=>{flushJob=null});
 return flushJob;
}

function report(clientId,type,size){
 if(!clientId)return;
 let stats=reports.get(clientId);
 if(!stats){
  stats={source:'tm-assets',hits:0,joined:0,loads:0,saved:0,requested:0};
  reports.set(clientId,stats);
  stats.done=new Promise(resolve=>setTimeout(resolve,500)).then(async()=>{
   reports.delete(clientId);
   const {done,...data}=stats;
   (await self.clients.get(clientId))?.postMessage(data);
  }).catch(()=>{});
 }
 stats[type]++;
 stats[type==='loads'?'requested':'saved']+=size;
 return stats.done;
}

function partial(response,range){
 const total=Number(response.headers.get('Content-Length'));
 const match=/^bytes=(\d*)-(\d*)$/.exec(range);
 if(!match||!total||(!match[1]&&!match[2]))return null;
 const start=match[1]?Number(match[1]):Math.max(0,total-Number(match[2]));
 const end=match[2]&&match[1]?Math.min(total-1,Number(match[2])):total-1;
 if(start>end)return null;
 const headers=new Headers(response.headers);
 headers.set('Content-Range','bytes '+start+'-'+end+'/'+total);
 headers.set('Content-Length',String(end-start+1));
 headers.set('Accept-Ranges','bytes');
 if(start===0&&end===total-1)return new Response(response.body,{status:206,headers});
 return response.blob().then(blob=>new Response(blob.slice(start,end+1),{status:206,headers}));
}

self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if((request.method!=='GET'&&request.method!=='HEAD')||url.origin!==assetRoot.origin
  ||!url.pathname.startsWith(assetRoot.pathname))return;
 const sourcePath='assets/'+url.pathname.slice(assetRoot.pathname.length);
 let object;
 try{object=objectKey(sourcePath);}catch{return;}
 const version=self.TM_ASSET_VERSIONS[object];
 // The baseline uses the original path. Only verified overrides need a digest.
 // Reuse v3 entries without confusing two different published digests.
 if(version)url.searchParams.set('tmv',version);
 const legacy=storageRoot+object+url.search;
 if(manifestReady)url.searchParams.delete('v');
 const storageUrl=storageRoot+object+url.search;
 const work=[];
 const task=serve(request,storageUrl,legacy,event.clientId,work);
 event.respondWith(task);
 event.waitUntil(task.catch(()=>{}).then(()=>Promise.allSettled(work)));
});

async function serve(request,key,legacy,client,work){
 const range=request.headers.get('Range');
 const eligible=request.method==='GET'&&request.cache!=='no-store'&&
  /\.(?:js|webp|png|gif|jpg|jpeg|mp4|mp3|m4a|wav|svg|json|bin)$/i.test(new URL(request.url).pathname);
 const bypass=request.cache==='reload';
 let list,response,type='loads';
 if(eligible){
  try{
   list=await (stores??=openStores());
   if(!bypass)for(const store of list){
    let lookup=key,cached=await store.cache.match(key);
    if(!cached&&legacy&&legacy!==key){lookup=legacy;cached=await store.cache.match(legacy);}
    if(cached&&Date.now()-Number(cached.headers.get('X-Tm-Time'))<(manifestReady?365:1)*day){
     response=cached;type='hits';
     work.push(remember(list,store,lookup,Number(cached.headers.get('Content-Length'))));break;
    }
   }
  }catch{stores=null;list=null;}
 }
 if(!response&&eligible&&(!range||range==='bytes=0-'||pending.has(key+(bypass?'#reload':'')))){
  const id=key+(bypass?'#reload':'');
  let flight=pending.get(id);
  if(flight)type='joined';
  else{
   let writing,maintenance;
   flight=fetchAsset(request,key,true).then(result=>{
    const headers=new Headers(result.headers);
    const size=Number(headers.get('Content-Length'));
    // Responses with unknown length (e.g. compressed JSON) can still be streamed to Cache Storage.
    if(list&&result.status===200&&headers.has('X-Tianmo-Asset-Source')&&
      !/no-store|private/i.test(headers.get('Cache-Control')||'')&&result.body&&size>=0){
     headers.set('X-Tm-Time',String(Date.now()));
     const stored=new Response(result.clone().body,{headers});
     writing=list[0].cache.put(key,stored).then(()=>{maintenance=remember(list,list[0],key,size);},e=>{
      if(e.name==='QuotaExceededError')maintenance=remember(list,list[0],key,size,true);
     }).catch(()=>{});
    }
    return result;
   });
   pending.set(id,flight);
   const cleanup=()=>{if(pending.get(id)===flight)pending.delete(id);};
   // Keep the shared response cloneable until persistence finishes.
   work.push(flight.then(async result=>{
    await writing;
    cleanup();
    await Promise.resolve(); // let queued readers clone before releasing the unused branch
    result.body?.cancel().catch(()=>{});
    await maintenance;
   },cleanup));
  }
  const original=await flight;
  response=original.clone();
 }
 if(response&&range&&response.status===200)response=await partial(response,range);
 if(!response){response=await fetchAsset(request,key,false);type='loads';}
 if(request.method==='GET'&&response.ok)work.push(report(client,type,Number(response.headers.get('Content-Length'))||0));
 return response;
}

async function fetchAsset(request,storageUrl,whole){
 let cloud;
 try{
  const headers=new Headers();
  const range=whole?null:request.headers.get('Range');
  if(range)headers.set('Range',range);

  const options={credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)};
  cloud=await fetch(storageUrl,{
   cache:request.cache==='only-if-cached'?'default':request.cache,
   ...options,method:request.method,headers
  });
  if(cloud.ok){
   const responseHeaders=new Headers(cloud.headers);
   if(cloud.status===206&&!responseHeaders.has('Content-Range')){
    // Storage returns Content-Range but does not expose it to cross-origin reads.
    const metadata=await fetch(storageUrl,{...options,method:'HEAD'});
    const total=Number(metadata.headers.get('Content-Length'));
    const count=Number(responseHeaders.get('Content-Length'));
    const requested=/^bytes=(\d*)-(\d*)$/.exec(range||'');
    if(!metadata.ok||!requested||!Number.isSafeInteger(total)||!Number.isSafeInteger(count)||count<1||count>total)
     throw Error('Unavailable asset range metadata.');
    const first=requested[1]?Number(requested[1]):total-count;
    if(!Number.isSafeInteger(first)||first<0||first+count>total)throw Error('Invalid asset range.');
    responseHeaders.set('Content-Range','bytes '+first+'-'+(first+count-1)+'/'+total);
    responseHeaders.set('Accept-Ranges','bytes');
   }
   if(responseHeaders.has('Content-Encoding')){
    responseHeaders.delete('Content-Encoding');
    responseHeaders.delete('Content-Length');
   }
   responseHeaders.set('X-Tianmo-Asset-Source','supabase');
   return new Response(cloud.body,{status:cloud.status,statusText:cloud.statusText,headers:responseHeaders});
  }
  await cloud.body?.cancel();
 }catch{
  // Keep the local copy as a fallback during migration.
  await cloud?.body?.cancel().catch(()=>{});
 }
 return fetch(request);
}
