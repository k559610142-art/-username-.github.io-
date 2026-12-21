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
   const created=GameEntry.create({slot:0,name:'喚醒測試',role:config.role,gender:config.role==='油傘女'?1:0,stats});
   if(!created)throw Error(document.querySelector('#creation-message').textContent);return GameEntry.enter();
  },fixtureConfig),'cannot enter test character');
  await page.waitForFunction(()=>gameFlowState==='playing');
  const gear=await page.evaluate(()=>{
   const inv=OwnedInventory,A=Awakening;
   const drop=PlayerProgression.dropInfo({spawn:{npcId:999999,mapId:4,npc:{name:'測試怪',kind:'L1Monster'}}}).find(d=>d.id===A.id);
   if(!drop||drop.chance!==50)throw Error('drop '+JSON.stringify(drop));
   if(DBGameRules.extraDrops({spawn:{npcId:999999,resident:true,npc:{name:'測試',kind:'L1Monster'}}}).some(d=>d.id===A.id))throw Error('resident');
   inv.receive('etcitem',A.id,2);inv.receive('weapon',1,1);inv.receive('armor',20001,1);
   if(inv.items.find(e=>e.key===A.key)?.item.icon!==A.icon)throw Error('stone icon');
   const equipment=['weapon:1','armor:20001'].map(k=>inv.items.find(e=>e.key===k));
   const [w,a]=equipment;
   if(!w||!a||!A.reason(w))throw Error('fixtures '+JSON.stringify(equipment));
   const rows=inv.snapshot;
   for(const e of equipment){
    const r=rows.find(i=>i.uid===e.uid);r.enchant=6;delete r.unid;
    for(const enchant of [5,6,7])if(!!A.reason({...e,unid:false,enchant})!==(enchant<6))throw Error('threshold '+e.key);
   }
   if(!inv.applyChange(rows))throw Error('inventory');
   const bad=structuredClone(rows);bad.find(x=>x.uid===w.uid).awakening=5;
   if(!inv.validate(bad))throw Error('invalid rank');
   const btn=document.createElement('button'),colors=new Set();
   for(let i=0;i<=6;i++){
    A.decorate(btn,{...w,enchant:A.safe(w)+i});colors.add(btn.style.getPropertyValue('--plate'));
   }
   if(colors.size!==6)throw Error('plate');
   const fx=document.createElement('button');
   A.decorate(fx,{...w,soul:{lv:3},attributeRank:3,awakening:4});
   if(!fx.matches('.aw-inlay.aw-boss[data-aw="4"]')||!fx.style.getPropertyValue('--element'))throw Error('effects');
   for(const e of equipment)for(let n=1;n<=4;n++){
    const t=A.tiers[n],p=A.present(e.item,n);
    if(e===a){
     if(p.ac!==(e.item.ac||0)+t.ac||p.bonuses.hp!==(e.item.bonuses.hp||0)+t.hp)throw Error('armor');
    }else{
     const old=ItemProperties.attackModifiers(e.item,false),m=ItemProperties.attackModifiers(p,false);
     if(m.hit!==old.hit+t.hit||m.damage!==old.damage+t.damage)throw Error('weapon');
    }
   }
   WorldMaps.activate(4);worldX=33441;worldY=32799;
   if(A.nearby())throw Error('old location');
   worldX=33459;worldY=32791;WorldMaps.arrived();
   if(!A.nearby())throw Error('new location');
   const originalSave=GameEntry.saveActive,before=JSON.stringify(inv.snapshot);
   try{
    GameEntry.saveActive=()=>false;
    if(!A.commit(w.uid,0,inv.owner).includes('儲存失敗')||JSON.stringify(inv.snapshot)!==before)throw Error('rollback');
   }finally{GameEntry.saveActive=originalSave}
   const random=Math.random;
   try{
    const mob={spawn:{npcId:999999,mapId:4,npc:{name:'測試怪',kind:'L1Monster',exp:1,level:1}}};
    for(const value of [49,50]){
     Math.random=()=>value/1000000;
     const stone=PlayerProgression.roll(mob).loot.find(e=>e.key===A.key);
     if((stone?.count||0)!==(value===49?1:0))throw Error('drop boundary '+value);
    }
   }finally{Math.random=random}
   console.log('PASS rollback + drop boundary');
   return equipment.map(e=>e.uid);
  });
  await page.evaluate(()=>panel('bag'));
  const stone=page.locator('.item-slot:has(.stone-prism)').first();
  await stone.click();
  const verifyStone=async selector=>page.locator(selector).first().evaluate(node=>{
   const names=['.stone-rays','.stone-bolt','.stone-gem','.stone-flare'].map(s=>getComputedStyle(node.querySelector(s)).animationName);
   const box=node.getBoundingClientRect(),img=node.querySelector('img').getBoundingClientRect();
   if(Math.abs(img.x+img.width/2-box.x-box.width/2)>2||Math.abs(img.y+img.height/2-box.y-box.height/2)>2)throw Error('off-center stone');
   if(!node.offsetWidth||!node.offsetHeight||names.join()!=='stone-sun,stone-bolt,stone-flip,stone-glint')throw Error(selectorInfo());
   function selectorInfo(){return JSON.stringify([names,node.offsetWidth,node.offsetHeight]);}
  });
  await verifyStone('.item-slot .stone-prism');
  await verifyStone('.classic-detail-heading .stone-prism');
  await page.emulateMedia({reducedMotion:'reduce'});
  assert(await stone.evaluate(n=>getComputedStyle(n.querySelector('.stone-gem')).animationName==='none'&&getComputedStyle(n.querySelector('.stone-bolt')).display==='none'));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.evaluate(()=>{BagDetails.hide();FloatingWindows.closeAll()});
  page.on('dialog',d=>d.accept());
  await page.locator('#aw-npc').click();
  await page.waitForFunction(()=>['#aw-npc img','#aw-dialog .aw-art','#aw-dialog .aw-stone'].every(s=>document.querySelector(s)?.naturalWidth>0));
  await verifyStone('#aw-dialog .stone-prism');
  console.log('stone FX PASS');
  for(const uid of gear){
   await page.selectOption('#aw-dialog select',uid);
   console.log(await page.innerText('#aw-dialog output'));
   await page.click('#aw-submit');
   console.log(await page.innerText('#aw-dialog output'));
   assert.match(await page.innerText('#aw-dialog output'),/覺醒完成/);
  }
  assert(await page.isDisabled('#aw-submit'));
  await page.click('#aw-dialog .aw-header button');
  assert(await page.evaluate(()=>!OwnedInventory.items.some(i=>i.key===Awakening.key)));
  await page.reload({waitUntil:'domcontentloaded',timeout:45000});
  assert(await page.evaluate(()=>GameEntry.login('awakening-test','local-test')&&GameEntry.selectSlot(0)&&GameEntry.enter()));
  assert(await page.evaluate(ids=>ids.every(uid=>OwnedInventory.items.some(e=>e.uid===uid&&e.awakening>0)),gear));
  assert(await page.evaluate(uid=>{
   const rows=OwnedInventory.snapshot;
   for(const e of rows)if(e.slot==='weapon')e.slot=null;
   for(const e of rows)if(e.awakening)e.awakening=4;
   Object.assign(rows.find(e=>e.uid===uid),{slot:'weapon',soul:{id:42,lv:5},attributeScroll:'etcitem:56264',attributeRank:5,weaponBlessing:'blessed'});
   if(!OwnedInventory.applyChange(rows))throw Error('equip');
   panel('equipment');
   const slot=document.querySelector('.equipment-slot.aw-slot[data-aw]');
   const ok=slot&&slot.style.getPropertyValue('--kick')&&getComputedStyle(slot,'::before').backgroundImage.includes('gradient');
   // Keep equipment open without a bag window to expose stale preview snapshots.
   const inv=OwnedInventory;
   for(const id of [20163,20187])inv.receive('armor',id,1);
   const body=document.querySelector('.qy-char .qy-body');
   body.scrollTop=50;
   const top=body.scrollTop;
   const check=(label,expected)=>{
    const button=body.querySelector('[aria-label^="'+label+'："]');
    if(!button||!button.getAttribute('aria-label').includes(expected)||!!button.querySelector('img')!==(expected!=='空'))
     throw Error(label+' expected '+expected+' got '+button?.getAttribute('aria-label'));
    if(!!button.querySelector('.gear-refine')!==(expected!=='空'))throw Error('stale badge');
    if(body.scrollTop!==top)throw Error('scroll reset');
   };
   const put=id=>{
    const entry=inv.items.find(e=>e.key==='armor:'+id);
    if(!entry||!inv.equip(entry.uid))throw Error('equip '+id);
    return entry.uid;
   };
   const assertFx=box=>{
    const b=box.querySelector('.aw-inlay.aw-boss');
    if(!b||getComputedStyle(b,'::before').animationName!=='aw-pulse'||getComputedStyle(b,'::after').animationName!=='aw-shine')throw Error('missing boss effect');
   };
   assertFx(body);
   const badge=body.querySelector('.aw-boss .gear-refine'),rim=body.querySelector('.aw-boss .gear-rim');
   if(badge?.textContent!==('+'+inv.items.find(e=>e.uid===uid).enchant)||!badge.offsetWidth||!rim?.offsetWidth||getComputedStyle(badge).position!=='absolute')throw Error('gear badge or rim');
   const updated=inv.snapshot;updated.find(e=>e.uid===uid).enchant=8;
   if(!inv.applyChange(updated)||body.querySelector('.aw-boss .gear-refine')?.textContent!=='+8')throw Error('gear refresh');
   if(getComputedStyle(body.querySelector('.aw-element')).outlineColor!=='rgb(255, 88, 36)')throw Error('fire aura');
   const detail=document.createElement('div');document.body.append(detail);
   const weapon=inv.items.find(e=>e.uid===uid);
   const icon=document.createElement('div');icon.className='classic-detail-heading';detail.append(icon);
   icon.append(detailItemIcon(weapon.item,weapon));detail.classList.add('aw-static');
   assertFx(detail);detail.remove();
   const helm=put(20001);check('頭盔','皮帽子');
   const steel=put(20163);check('手套','鋼鐵手套');
   if(!inv.unequip(steel))throw Error('remove steel');check('手套','空');
   const gloves=put(20187);check('手套','力量手套');
   if(!inv.unequip(helm)||!inv.unequip(gloves))throw Error('unequip');
   check('頭盔','空');check('手套','空');
   console.log('PASS live equipment');
   FloatingWindows.closeAll();return ok;
  },gear[0]),'equipment panel styles');
  await page.evaluate(()=>panel('bag'));
  console.log('bag',await page.locator('.aw-slot[data-aw]').count());
  assert(await page.locator('.aw-slot[data-aw]').count()>=2);
  await page.waitForTimeout(2100);
  console.log(await page.evaluate(async()=>{
   const frames=()=>new Promise(resolve=>{let times=[],last;function frame(t){if(last)times.push(t-last);last=t;if(times.length===120)resolve([Math.round(120000/times.reduce((s,n)=>s+n)),Math.round(Math.max(...times))]);else requestAnimationFrame(frame)}requestAnimationFrame(frame)});
   await frames();
   const off=document.createElement('style');off.textContent='.aw-slot img,.aw-slot:after,.aw-slot:before{animation:none!important;filter:none!important}';document.head.append(off);
   const baseline=await frames();off.remove();
   const active=await frames(),animations=()=>document.getAnimations().filter(a=>a.animationName?.startsWith('aw-')).length;
   const num=animations(),reduced=!!document.querySelector('.aw-static'),active2=await frames();document.head.append(off);const baseline2=await frames();off.remove();FloatingWindows.closeAll();const closed=await frames();
   if(animations()||(!num&&!reduced))throw Error('animation lifecycle');
   return {baseline,active,active2,baseline2,reduced,num,closed,after:animations()};
  }));
  await page.evaluate(()=>{OwnedInventory.receive('etcitem',40074,10);panel('bag')});
  for(const [width,height] of [[1280,900],[390,844],[844,390]]){
   await page.setViewportSize({width,height});
   await page.waitForTimeout(300);
   const result=await page.evaluate(()=>{
    const q=s=>document.querySelector(s),rect=s=>q(s).getBoundingClientRect();
    const normal=rect('.qy-bag .item-slot').width;
    beginBagEnchant(OwnedInventory.items.find(e=>e.key==='etcitem:40074'),true);
    const cell=q('.bag-enchant-batch .item-slot:not(:disabled):not(.empty)');
    const size=cell.getBoundingClientRect(),win=rect('.bag-enchant-batch'),list=rect('.bag-enchant-batch .classic-grid-scroll');
    cell.click();
    const selected=!q('.bag-enchant-actions button').disabled;
    q('.bag-enchant-actions button:last-child').click();
    return [normal,size.width,size.height,list.height,win.width,win.height,selected,!q('.bag-enchant-batch'),win.right<=innerWidth+1&&win.bottom<=innerHeight+1];
   });
   console.log(width,result);
   assert(result[1]>result[0]&&result[2]>0&&result[3]>=result[2]&&result.slice(6).every(Boolean));
  }
  console.log('sockets',await page.evaluate(()=>{
   const inv=OwnedInventory,db=DBGameRules,old=inv.snapshot,random=Math.random;
   try{
    if(!inv.applyChange([]))throw Error('reset fixture');
    const recipe=db.craftRecipes().find(r=>r.rnd>=100&&!r.checkClass&&!(r.checkLevel>1)&&r.new_item_counts===1&&
      INTERFACE_CATALOG.items.some(i=>i.id==r.new_item&&['weapon','armor'].includes(i.kind))&&
      db.craftMaterials(r).every(m=>m.key?.startsWith('etcitem:')&&!m.enchant));
    if(!recipe)throw Error('craft fixture');
    for(const m of db.craftMaterials(recipe))inv.receive('etcitem',+m.key.split(':')[1],m.count*3);
    const rolls=[0,0,0,0,.5,.999];Math.random=()=>rolls.shift()??.5;
    const result=db.craftBatch(recipe.npcid,recipe.id,true,3);
    const crafted=inv.snapshot.filter(e=>e.key.endsWith(':'+recipe.new_item));
    if(crafted.map(e=>e.socketCount).join()!=='1,2,3')throw Error(JSON.stringify([result,crafted]));
    for(const offline of [false,true]){
     if(!inv.reward(0,[{key:'weapon:1',count:2},{key:'armor:20001',count:1},{key:Awakening.key,count:1}],null,undefined,null,offline))throw Error('loot');
    }
    const rows=JSON.parse(JSON.stringify(inv.snapshot));
    if(!inv.applyChange(rows)||inv.snapshot.filter(e=>e.socketCount).length!==9||
       inv.snapshot.some(e=>e.key.startsWith('etcitem:')&&e.socketCount!==undefined))throw Error('loot sockets');
    return [recipe.note,inv.snapshot.map(e=>e.socketCount)];
   }finally{Math.random=random;inv.applyChange(old);}
  }));
  console.log('drills',await page.evaluate(async()=>{
   const inv=OwnedInventory,old=inv.snapshot,random=Math.random,save=GameEntry.saveActive;
   const attempt=async(id,key,holes,roll,expected,saveFails=false)=>{
    const gear={uid:'test-gear',key,count:1,enchant:7,awakening:2,slot:key==='armor:20279'?'ring1':null,...(holes?{socketCount:holes}:{})};
    const tool={uid:'test-tool',key:'armor:'+id,count:1,slot:null};
    if(!inv.applyChange([gear,tool]))throw Error('fixture '+key+' '+document.querySelector('#toast')?.textContent);
    const before=inv.snapshot;
    const opened=inv.use(tool.uid);
    const dialog=document.querySelector('#gear-drill');
    if(holes===3){
     if(opened||dialog||JSON.stringify(before)!==JSON.stringify(inv.snapshot))throw Error('full');
     return;
    }
    const select=dialog.querySelector('select');
    if(select.options.length!==2||select.options[1].value!==gear.uid)throw Error('selection');
    select.value=gear.uid;select.dispatchEvent(new Event('change'));
    if(saveFails)GameEntry.saveActive=()=>false;
    Math.random=()=>roll;
    try{dialog.querySelector('button:last-child').click();}
    finally{Math.random=random;GameEntry.saveActive=save;}
    const desired=saveFails?before:[{...before[0],...(expected?{socketCount:expected}:{})}];
    if(JSON.stringify(inv.snapshot)!==JSON.stringify(desired))throw Error('drill '+id+' '+JSON.stringify(inv.snapshot));
    if(dialog.isConnected)await new Promise(resolve=>dialog.addEventListener('close',resolve,{once:true}));
   };
   try{
    for(const [i,p] of [5,10,15,20,100].entries()){
     await attempt(37001+i,'weapon:1',0,(p-.01)/100,1);
     if(p<100)await attempt(37001+i,'armor:20001',1,p/100,1);
    }
    await attempt(37005,'armor:20279',2,.99,3);
    await attempt(37005,'armor:20279',3,.99,3);
    await attempt(37005,'armor:20001',1,.99,1,true);
    return 'PASS';
   }finally{inv.applyChange(old);}
  }));
  await page.evaluate(()=>{
   const inv=OwnedInventory,old=inv.snapshot;
   const loot=Array.from({length:5},(_,i)=>({key:'armor:'+(37001+i),count:2}));
   try{
    inv.applyChange([]);
    if(!inv.reward(0,loot)||!inv.reward(0,loot,null,undefined,null,true))throw Error('drill rewards');
    const rows=inv.splitLegacyEquipment(inv.snapshot);
    if(rows.length!==5||rows.some(e=>e.count!==4||e.socketCount||!ExchangeItems.has(e.key)||!inv.canDiscard(e.uid)))throw Error(JSON.stringify(rows));
    const origX=worldX,origY=worldY;
    const spawn=islandMonsterSpawns.find(s=>s.mapId===window.activeMapId&&s.point&&!s.resident&&!s.ally&&!s.bot&&!s.decoration&&s.npc?.kind==='L1Monster');
    if(!spawn)throw Error('area spawn');
    try{
     [worldX,worldY]=spawn.point;
     const drops=AreaLoot.snapshot().treasures;
     if(inv.items.some(e=>!drops.some(d=>d.name===e.item.name)))throw Error('area drills');
    }finally{worldX=origX;worldY=origY;}
   }finally{inv.applyChange(old);}
   PortableTeleport.open();
  });
  await page.waitForFunction(()=>PortableTeleport.routes.some(r=>PortableTeleport.matches(r,'37005')),null,{timeout:60000});
  assert(await page.evaluate(()=>{
   const ok=['初級','中級','高級','特級','完美'].every((n,i)=>PortableTeleport.routes.some(r=>PortableTeleport.matches(r,n+'打洞器')&&PortableTeleport.matches(r,String(37001+i))));
   PortableTeleport.close();return ok;
  }));
  console.log('drill stacks, exchange selector, area loot, teleport PASS');
  assert.deepEqual(errors,[]);
  console.log('PASS');
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
