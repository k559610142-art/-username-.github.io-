const {test}=require('node:test'),assert=require('node:assert/strict');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright-core');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
test('素材：請求合併、跨頁快取、獨立版本、影片分段、回退與統計',async()=>{
 const calls=[];
 let version='a',origin,browser;
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,origin);
  res.setHeader('Cache-Control','max-age=0');
  if(url.pathname.startsWith('/cloud/')){
   calls.push(req.url);
   if(url.pathname.endsWith('missing.png')){res.writeHead(404);return res.end();}
   if(url.pathname.includes('/page_')){
    res.setHeader('Content-Length',120000);
    return setTimeout(()=>res.end(Buffer.alloc(120000)),25);
   }
   const text='0123456789'+(url.searchParams.get('tmv')||'');
   if(req.headers.range==='bytes=2-4'){
    res.writeHead(206,{'Content-Length':'3','Content-Range':'bytes 2-4/10'});return res.end('234');
   }
   res.setHeader('Content-Length',Buffer.byteLength(text));
   return setTimeout(()=>res.end(text),80);
  }
  if(url.pathname.startsWith('/assets/'))return res.end('fallback');
  if(url.pathname==='/'){
   res.setHeader('Content-Type','text/html');return res.end('<script src="/data/asset-storage.js"></script>');
  }
  res.setHeader('Content-Type','text/javascript');
  if(url.pathname==='/asset-storage-sw.js')return res.end(`let shift=0,pressure=false;const realNow=Date.now;Date.now=()=>realNow()+shift;
  self.addEventListener('message',e=>{shift=e.data.days*86400000;pressure=e.data.pressure;nextCheck=0;e.ports[0].postMessage(true)});`+read('asset-storage-sw.js').replace('await navigator.storage?.estimate?.()','pressure?{usage:600e6,quota:1e10}:null').replace(/const storageRoot=.*;/,"const storageRoot='"+origin+"/cloud/';"));
  if(url.pathname==='/asset-versions.js')return res.end("self.TM_ASSET_VERSIONS={'assets/icon.png':'"+version+"'};");
  if(url.pathname==='/data/asset-storage.js')return res.end(read('data/asset-storage.js'));
  res.end('');
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 origin='http://127.0.0.1:'+server.address().port;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  const page=await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.goto(origin);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const get=(file,range)=>page.evaluate(async({file,range})=>{
   const r=await fetch('/assets/'+file,{headers:range?{Range:range}:{}});
   return [r.status,await r.text(),r.headers.get('Content-Range')];
  },{file,range});
  const burst=await Promise.all(Array.from({length:12},()=>get('icon.png')));
  assert.ok(burst.every(r=>r[1]==='0123456789a'));
  assert.equal(calls.length,1);
  await page.waitForFunction(()=>TmAssetStats.joined+TmAssetStats.hits===11);
  await page.reload();
  assert.equal((await get('icon.png'))[1],'0123456789a');
  assert.equal(calls.length,1);
  assert.deepEqual(await get('login.mp4','bytes=0-'),[206,'0123456789','bytes 0-9/10']);
  await page.waitForFunction(async()=>!!await caches.match(location.origin+'/cloud/assets/login.mp4'));
  assert.deepEqual(await get('login.mp4','bytes=2-4'),[206,'234','bytes 2-4/10']);
  assert.equal(calls.length,2);
  assert.equal((await get('other.mp4','bytes=2-4'))[1],'234');
  assert.equal((await get('other.mp4'))[1],'0123456789');
  assert.equal((await get('missing.png'))[1],'fallback');
  version='b';
  await page.evaluate(async()=>{
   const updated=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(true),{once:true}));
   await (await navigator.serviceWorker.ready).update();
   return updated;
  });
  assert.equal((await get('icon.png'))[1],'0123456789b');
  assert.equal((await get('login.mp4'))[1],'0123456789');
  assert.equal(calls.length,6);
  const stress=()=>page.evaluate(async()=>{
   let i=0,frames=0,maxGap=0,previous=performance.now(),done=false;
   function frame(){const t=performance.now();maxGap=Math.max(maxGap,t-previous);previous=t;frames++;if(!done)requestAnimationFrame(frame);}
   requestAnimationFrame(frame);
   const start=performance.now();
   await Promise.all(Array.from({length:6},async()=>{
    while(i<72){
     const r=await fetch('/assets/page_'+(i++)+'.webp');
     if((await r.arrayBuffer()).byteLength!==120000)throw Error('truncated');
    }
   }));
   done=true;await new Promise(requestAnimationFrame);
   return {elapsed:Math.round(performance.now()-start),frames,maxGap:Math.round(maxGap)};
  });
  const cold=await stress();
  await page.waitForFunction(async()=>!!await caches.match(location.origin+'/cloud/assets/page_71.webp'));
  const warm=await stress();
  console.log({cold,warm,originLoads:calls.length-6});
  assert.equal(calls.length,78);
  const advance=(days,pressure=false)=>page.evaluate(({days,pressure})=>new Promise(resolve=>{
   const channel=new MessageChannel();channel.port1.onmessage=()=>resolve(true);
   navigator.serviceWorker.controller.postMessage({days,pressure},[channel.port2]);
  }),{days,pressure});
  await advance(364);
  await get('page_0.webp');
  await get('icon.png?v=redundant');
  await get('page_0.webp?v=old-release');
  assert.equal(calls.length,78);
  await advance(366);
  await get('page_0.webp');
  assert.equal(calls.length,79);
  await page.waitForTimeout(900);
  await advance(367,true);
  await get('page_0.webp');
  await page.waitForFunction(async()=>!await caches.match(location.origin+'/cloud/assets/page_71.webp'));
  await get('page_0.webp');
  assert.equal(calls.length,79);
  await get('page_71.webp');
  assert.equal(calls.length,80);
 }finally{await browser?.close();server.closeAllConnections();server.close();}
});
