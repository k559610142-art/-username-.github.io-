const fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process');
const url='https://k559610142-art.github.io/-username-.github.io-/天堂網頁版/';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'tm-auto-check-'));
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--window-size=1366,768','--no-first-run','--disable-extensions','--no-default-browser-check','--disable-background-networking','--user-data-dir='+profile,'--remote-debugging-pipe','about:blank'],{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']});
let serial=0,sid,buf='',pending=new Map(),errors=[],assets=0,failed=[],codes={};
function rpc(method,params={},sessionId=sid){return new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId:sessionId||undefined})+'\0')})}
chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{
 buf+=chunk;let n;while((n=buf.indexOf('\0'))>=0){
 const m=JSON.parse(buf.slice(0,n));buf=buf.slice(n+1);
 if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);continue}
 const p=m.params;
 if(m.method==='Runtime.exceptionThrown')errors.push(p.exceptionDetails.exception?.description?.slice(0,140));
 if(m.method==='Network.responseReceived'){
 const r=p.response;if(r.status>=400&&failed.length<8)failed.push([r.status,new URL(r.url).pathname.slice(-58)]);
 if(p.type==='Image'&&r.status===200)assets++;
 if(/(game\.html|island-combat\.js|assist-system\.js|navigation\.js|entry-updates\.json)/.test(r.url))codes[r.url.split('/').pop()]=r.status;}
 if(m.method==='Fetch.requestPaused'){
 const requestId=p.requestId;
 if(p.request.url.includes('/data/cloud-account-config.js'))rpc('Fetch.fulfillRequest',{requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/javascript'}],body:Buffer.from('window.TIANMO_CLOUD_CONFIG={enabled:false};').toString('base64')});
 else if(!['GET','OPTIONS','HEAD'].includes(p.request.method))rpc('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'});
 else rpc('Fetch.continueRequest',{requestId});
 }
 }});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function page(expression){const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description?.slice(0,290)||r.exceptionDetails.text);return r.result.value}
async function main(){
const {targetId}=await rpc('Target.createTarget',{url:'about:blank'});sid=(await rpc('Target.attachToTarget',{targetId,flatten:true})).sessionId;
await rpc('Page.enable');await rpc('Runtime.enable');await rpc('Network.enable');await rpc('Fetch.enable',{patterns:[{urlPattern:'*cloud-account-config.js*'},{urlPattern:'*supabase.co/rest/*'},{urlPattern:'*supabase.co/auth/*'}]});
const nav=await rpc('Page.navigate',{url:url+'?verify='+Date.now()});if(nav.errorText)throw Error(nav.errorText);
for(let i=0;i<100;i++){ await delay(1000);if(await page("typeof GameEntry==='object'&&typeof IslandCombat==='object'&&typeof TmCloud==='object'&&document.readyState==='complete'"))break;
 if(i===24||i===54){console.log('retry',failed);failed=[];await rpc('Page.reload',{ignoreCache:false})}
 if(i%10===4)console.log(await page("[location.pathname,document.readyState,document.body?.innerText.slice(0,90)]"))}
if(failed.some(([code,p])=>code>=500&&p.includes('.js'))){console.log('retry assets',failed);failed=[];await rpc('Page.reload',{});await delay(14000)}
console.log('site',await page("[location.href,document.title,typeof IslandCombat,window.TmCloud?.enabled]"),Object.values(codes));
console.log('release',await page("fetch('data/entry-updates.json?verify='+Date.now()).then(r=>r.json()).then(j=>j.version)"));
console.log('code',await page("Promise.all(['island-combat','assist-system','navigation'].map(async n=>{const s=[...document.scripts].find(s=>s.src.includes('/'+n+'.js?'));if(!s)return null;const b=await (await fetch(s.src)).arrayBuffer();return [n,s.src.includes('smooth1'),Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')]}))"));
console.log('local test',await page("(()=>{if(window.TmCloud?.enabled!==false)throw Error('local only');const g=GameEntry;return [g.login('autoQA','local'),g.startCreate(0),g.create({name:'移動測試',slot:0,role:'騎士',gender:0,stats:{str:18,con:18,dex:14,wis:9,int:9,cha:7}}),g.enter(),g.state,document.querySelector('#creation-message')?.textContent]})()"));
await delay(6500);
console.log('map',await page("[gameFlowState,worldX,worldY,activeMapId,IslandMonsters.around(worldX,worldY,48).length,typeof movementAnimating,document.body.innerText.slice(0,140)]"));
if(await page("gameFlowState!=='playing'"))return;
console.log('auto',await page("(()=>{window.qa={stepMax:0,gaps:[],frames:[],long:[],samples:[],t:performance.now()};new PerformanceObserver(l=>qa.long.push(...l.getEntries().map(e=>Math.round(e.duration)))).observe({type:'longtask'});function frame(t){if(qa.prev)qa.frames.push(t-qa.prev);const p=visualWorldPosition(t);if(qa.p&&qa.prev&&movementAnimating(t)){const d=Math.max(Math.abs(p.x-qa.p.x),Math.abs(p.y-qa.p.y));qa.stepMax=Math.max(qa.stepMax,d);if(d>.5)qa.gaps.push(Math.round(t-qa.prev))}qa.p=p;qa.prev=t;requestAnimationFrame(frame)}requestAnimationFrame(frame);setInterval(()=>qa.samples.push([worldX,worldY,IslandCombat.huntStatus()?.state,IslandMonsters.target?.spawn?.npc?.name,Math.round(hp)]),200);IslandCombat.setAutoRange(48);return IslandCombat.begin('auto')})()"));
for(let i=0;i<6;i++){await delay(8000);console.log('run',await page("(()=>{const a=qa.frames.splice(0).sort((a,b)=>a-b),s=qa.samples.splice(0);return {maxTileDelta:qa.stepMax.toFixed(2),jumps:qa.gaps.length,frames:a.length,p95:Math.round(a[Math.floor(a.length*.95)]),max:Math.round(a.at(-1)),over100:a.filter(x=>x>100).length,long:qa.long.splice(0).slice(0,12),tiles:new Set(s.map(x=>x.slice(0,2).join())).size,states:[...new Set(s.map(x=>x[2]))],targets:[...new Set(s.map(x=>x[3]))],last:s.at(-1)}})()"));if(await page("hp<=0"))break}
await page("IslandCombat.stop()");
}
const timeout=setTimeout(()=>{chrome.kill();process.exit(2)},220000);
main().catch(e=>console.log('error',e.message)).finally(async()=>{console.log('assets',assets,'exceptions',errors.length,errors.slice(0,3),'failed',failed);rpc('Browser.close',{},null).catch(()=>{});clearTimeout(timeout);setTimeout(()=>{chrome.kill();process.exit()},2000)});
