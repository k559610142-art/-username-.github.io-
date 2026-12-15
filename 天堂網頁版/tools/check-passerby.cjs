// 獨立瀏覽器與測試角色；不連外、不修改既有存檔或啟動遊戲資料庫。
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const fixtureConfig={role:'騎士'};
const server=http.createServer((req,res)=>{
 const rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+rel+(rel.endsWith('/')?'index.html':''));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
 res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),args:['--mute-audio']});
  const context=await browser.newContext({viewport:{width:1280,height:900}}),url='http://127.0.0.1:'+server.address().port;
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.stack?.slice(0,270)));
  await page.route('**/cloud-account-config.js*',r=>r.fulfill({contentType:'application/javascript',body:'window.TIANMO_CLOUD_CONFIG={enabled:false}'}));
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.WeaponBlessing&&window.OwnedInventory,{},{timeout:15000}).catch(async e=>{console.error('LOAD ERRORS',errors,await page.evaluate(()=>({blessing:!!window.WeaponBlessing,inventory:!!window.OwnedInventory,scripts:Array.from(document.scripts).filter(s=>s.src.includes('blessing')).map(s=>s.src)})));throw e;});
  assert(await page.evaluate(config=>{
   entryAccount='npc-test';entryLoggedIn=true;setEntryScreen('creation');
   const stats={...CreationRules.classes[config.role].base};let remaining=75-Object.values(stats).reduce((a,b)=>a+b,0);for(const k of CreationRules.keys){const add=Math.min(20-stats[k],remaining);stats[k]+=add;remaining-=add;}
   const created=GameEntry.create({slot:0,name:'路人測試',role:config.role,gender:config.role==='油傘女'?1:0,stats});
   if(!created||!GameEntry.enter())throw Error([created,gameFlowState,document.querySelector('#creation-message').textContent,document.querySelector('#selection-message').textContent].join('/'));return true;
  },fixtureConfig),'cannot enter test character');
  await page.waitForFunction(()=>gameFlowState==='playing');
  const first=new Map();
  let moved=false;
  for(let i=0;i<40;i++){
   await page.waitForTimeout(750);
   const visible=await page.evaluate(()=>{
    const v=getRenderedSceneView();
    return IslandMonsters.botList.filter(m=>{
     if(!m.lastDrawn||m.fp.stall||m.fp.red||m.fp.hidden||!m.hp||m.spawn.mapId!==(window.activeMapId||0))return false;
     const [px,py]=project(m.x,m.y),x=px*v.zoom+v.ox,y=py*v.zoom+v.oy;
     return x>0&&x<v.width&&y>40&&y<v.height;
    }).map(m=>({name:m.spawn.npc.name,x:m.x,y:m.y}));
   });
   for(const m of visible){
    const prev=first.get(m.name);
    if(!prev)first.set(m.name,m);
    else if(m.x!==prev.x||m.y!==prev.y)moved=true;
   }
   if(moved&&visible.length>=2){
    console.log('Visible passersby',visible);
    if(process.env.NPC_SCREENSHOT)await page.screenshot({path:process.env.NPC_SCREENSHOT});
    break;
   }
  }
  assert.deepEqual(errors,[]);
  assert(first.size>=2,'Expected two visible passersby');
  assert(moved,'Expected a visible passerby to walk');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
