// 獨立瀏覽器與測試角色；不連外、不修改既有存檔或啟動遊戲資料庫。
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const fixtureConfig={role:process.argv[2]||'王族'};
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
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1280,height:900}}),url='http://127.0.0.1:'+server.address().port;
  await context.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort());
  const page=await context.newPage(),errors=[],consoleErrors=[];page.on('pageerror',e=>(console.error(e.message),errors.push(e.message)));
  page.on('console',message=>{
   if(message.type()==='error')consoleErrors.push({text:message.text(),url:message.location().url});
  });
  await context.route(/\/cloud-account\.js/,r=>r.fulfill({contentType:'application/javascript',body:'window.TmCloud={enabled:false}'}));
  await page.goto(url);page.setDefaultTimeout(15000);await page.waitForFunction(()=>window.WeaponBlessing&&window.OwnedInventory,{},{timeout:15000}).catch(async e=>{console.error('LOAD ERRORS',errors,await page.evaluate(()=>({blessing:!!window.WeaponBlessing,inventory:!!window.OwnedInventory,scripts:Array.from(document.scripts).filter(s=>s.src.includes('blessing')).map(s=>s.src)})));throw e;});
  assert(await page.evaluate(config=>{
   entryAccount='awakening-test';entryLoggedIn=true;setEntryScreen('creation');
   const stats={...CreationRules.classes[config.role].base};let remaining=75-Object.values(stats).reduce((a,b)=>a+b,0);for(const k of CreationRules.keys){const add=Math.min(20-stats[k],remaining);stats[k]+=add;remaining-=add;}
   const created=GameEntry.create({slot:0,name:'頭盔測試',role:config.role,gender:config.role==='油傘女'?1:0,stats});
   if(!created)throw Error(document.querySelector('#creation-message').textContent);return GameEntry.enter();
  },fixtureConfig),'cannot enter test character');
  await page.waitForFunction(()=>gameFlowState==='playing');

  console.log(await page.evaluate(()=>{
   const inv=OwnedInventory,api=PlayerAbilityRules,rows=inv.snapshot;
   const out=[];
   for(const [id,ids] of [[20013,[26,43]],[20014,[1,19]],[20015,[12,13,42]]]){
    const uid=inv.receive('armor',id);
    if(!uid||!inv.equip(uid))throw Error('equip '+id);
    if(ids.some(i=>!PlayerSkills.knows(i)||!PlayerSkills.supports(i))||api.helmetSkills().join()!==ids.join())throw Error('skills '+id);
    out.push([job,id,ids.map(i=>playerSkillData.skills[i].name)]);
    if(!inv.applyChange(rows)||api.helmetSkills().length)throw Error('remove '+id);
   }
   inv.receive('armor',20013);
   inv.reward(PlayerProgression.experienceForLevel(50),[]);
   mp=maxMp;
   const before=mp,ok=PlayerSkills.cast(26);
   if(!ok||mp>=before)throw Error('cast '+job+' '+before+' '+mp+' '+document.querySelector('#toast')?.textContent);
   return [out.flat(2),before,mp];
  }));
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
