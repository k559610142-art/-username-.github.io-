// 獨立瀏覽器與測試角色；不連外、不修改既有存檔或啟動遊戲資料庫。
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');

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

  await context.route('**/cloud-account-config.js*',r=>r.fulfill({contentType:'application/javascript',body:"window.TIANMO_CLOUD_CONFIG={enabled:true,url:'https://test.invalid',key:'sb_publishable_fixture'}"}));
  await page.addInitScript(()=>{
   window.replies=[];
   window.supabase={createClient:()=>({
    auth:{signInWithPassword:async()=>({data:{user:{id:'fixture',email_confirmed_at:'yes'}}}),signOut:async()=>{}},
    rpc:async name=>{if(name!=='tm_load_roster')throw Error(name);return {data:replies.shift()};}
   })};
  });
  await page.goto(url);
  assert(await page.evaluate(async()=>{
   const key='cloud-v2:fixture',role='王族',stats={...CreationRules.classes[role].base};
   let left=75-Object.values(stats).reduce((a,b)=>a+b,0);
   for(const k of CreationRules.keys){const n=Math.min(20-stats[k],left);stats[k]+=n;left-=n;}
   const valid={revision:1,characters:[{name:'測試角色',id:'test1',role,gender:0,stats},null,null,null]};
   const empty={revision:0,characters:Array(4).fill(null)};
   const login=()=>GameEntry.login('test@example.com','fixture');
   replies.push({},{});if(await login()||entryLoggedIn||replies.length)throw Error('invalid response');
   replies.push(empty);if(!await login()||entryCharacters.some(Boolean))throw Error('new');
   await GameEntry.logout();
   replies.push({},valid);if(!await login()||entryCharacters[0]?.name!=='測試角色')throw Error('retry '+document.querySelector('#login-message').textContent);
   await GameEntry.logout();
   replies.push(empty,empty);if(await login()||CharacterStore.load(key)[0]?.name!=='測試角色')throw Error('cache');
   return true;
  }));
  await context.route('**/cloud-account.js*',r=>r.fulfill({contentType:'application/javascript',body:'window.TmCloud={enabled:false}'}));
  await context.route('https://game.invalid/**',r=>r.request().url().includes('/cloud-account')?r.fallback():r.fulfill({path:path.join(root,decodeURIComponent(new URL(r.request().url()).pathname).slice(1)||'index.html')}));
  await page.goto('https://game.invalid/index.html',{waitUntil:'domcontentloaded'});
  assert(await page.evaluate(()=>{
   document.querySelector('#login-account').value='test@example.com';
   document.querySelector('#login-password').value='fixture';
   document.querySelector('#login-form').dispatchEvent(new Event('submit',{cancelable:true}));
   return !entryLoggedIn&&document.querySelector('#login-message').textContent.includes('尚未就緒');
  }));
  assert.deepEqual(errors,[]);
  console.log('PASS roster login');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
