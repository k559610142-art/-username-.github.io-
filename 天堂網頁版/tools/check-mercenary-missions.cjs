// Isolated browser test. No Supabase project or real account is used.
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const p=await browser.newPage();
  p.setDefaultTimeout(8000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('http://localhost:4711/**',r=>r.fulfill({contentType:'text/html',body:'<main class="game"></main>'}));
  await p.goto('http://localhost:4711/');
  await p.addStyleTag({path:path.join(__dirname,'../data/diamond-commerce.css')});
  await p.evaluate(()=>{
   window.activeCharacterId='a';window.gameFlowState='playing';
   window.GameEntry={characters:[{id:'a'}]};
   window.OwnedInventory={items:[{key:'etcitem:990102',count:4}]};
   const state=window.fake={freeLeft:2,jobs:[]};window.calls=[];
   window.TmCloud={mercenaryEnabled:true,getMercBoard:async()=>({contracts:[]}),pendingMercMission:()=>null,
    getMercMission:async()=>structuredClone(state),
    async actMercMission(action,mission,id,token){
     calls.push([action,mission,id,token]);
     let result;
     if(action==='start'){
      if(state.jobs.length>=3||token!==(state.freeLeft===0))throw Error('quota');
      if(token)OwnedInventory.items[0].count--;else state.freeLeft--;
      result={character_id:'a',mission,id:String(calls.length),ends_at:new Date(Date.now()+3600000).toISOString(),points:10};
      state.jobs.push(result);
     }else if(action==='claim'){
      result=state.jobs.find(j=>j.id===id);
      state.jobs=state.jobs.filter(j=>j.id!==id);
     }
     return structuredClone({...state,result});
    }};
   window.confirm=()=>true;
  });
  for(const file of ['mercenary-data','mercenary'])await p.addScriptTag({path:path.join(__dirname,'../data/'+file+'.js')});
  await p.evaluate(()=>Mercenary.open(4));
  await p.getByRole('button',{name:/一次接取 3 筆/}).click();
  await p.waitForFunction(()=>Mercenary.missions.length===3);
  assert.deepEqual(await p.evaluate(()=>calls.map(x=>x[3])),[false,false,true]);
  assert.equal(await p.locator('[data-mission-claim]').count(),3);
  await p.evaluate(async()=>{
   for(const j of fake.jobs)j.ends_at=new Date(0).toISOString();
   Mercenary.open(4);
  });
  await p.waitForFunction(()=>Mercenary.missionReady);
  assert.equal(await p.getByRole('button',{name:'領取獎勵'}).count(),3);
  await p.getByRole('checkbox').check();
  await p.waitForFunction(()=>calls.length===9);
  assert.deepEqual(await p.evaluate(()=>calls.slice(3).map(x=>x[0])),['claim','claim','claim','start','start','start']);
  assert.equal(await p.evaluate(()=>OwnedInventory.items[0].count),0);
  assert.equal(await p.evaluate(()=>Mercenary.missionReady),false);
  await p.getByRole('checkbox').uncheck();
  await p.evaluate(()=>{Mercenary.close();Mercenary.open(4);});
  assert.equal(await p.getByRole('checkbox').isChecked(),false);
  assert.deepEqual(errors,[]);
  console.log('PASS three simultaneous countdowns, manual batch, auto claim, token refill, toggle persistence');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
