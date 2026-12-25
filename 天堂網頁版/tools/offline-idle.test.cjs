const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../data',name),'utf8');
test('離線自動購買沿用補貨批次，錢不夠只結算可支應的時間',async()=>{
 const f=fixture({mapId:0,ms:300000,kills:5,npcs:{45549:{count:5,exp:10}},supplies:{'etcitem:1':10},autoBuy:['etcitem:1']},{offlineMinutes:60});
 f.c.ITEM_USE_RULES.definitions['etcitem:1']={stackable:true};
 f.c.OwnedInventory.items=[{uid:'arrow',key:'etcitem:1',count:10,item:{name:'箭矢'}},{uid:'gold',key:'etcitem:40308',count:25}];
 f.c.AssistSystem={offlineRestock:()=>[{key:'etcitem:1',name:'箭矢',count:20,cost:12}]};
 f.c.PlayerProgression.roll=()=>({experience:10,loot:[]});
 let payment;f.c.OwnedInventory.reward=(experience,loot,consume,buffs,restock)=>{payment={experience,consume,restock};return true;};
 await f.claim();
 assert.equal(payment.experience,250);
 assert.equal(payment.restock.cost,24);
 assert.equal(payment.restock.orders[0].count,40);
 assert.equal(payment.consume[0].count,10);
});
test('離線一小時只有原藥效剩餘五分鐘享有加倍經驗',async()=>{
 const f=fixture({mapId:0,ms:300000,kills:5,npcs:{45549:{count:5,exp:10}},potion:{left:300000,rate:2}},{offlineMinutes:60});
 f.c.PlayerProgression.roll=(_,options)=>({experience:10*options.potionRate,loot:[]});
 await f.claim();
 assert.equal(f.granted[0].experience,650);
});
test('離線補給耗盡會縮短狩獵，開啟自動經驗藥水才從同一筆結算扣除',async()=>{
 const f=fixture({mapId:0,ms:300000,kills:5,npcs:{45549:{count:5,exp:10}},supplies:{'etcitem:1':10},autoExp:true},{offlineMinutes:60});
 f.c.ITEM_USE_RULES.definitions['etcitem:1']={stackable:true};
 f.c.OwnedInventory.items=[
  {uid:'arrow',key:'etcitem:1',count:10,item:{name:'箭矢'}},
  {uid:'exp',key:'etcitem:2',count:2,item:{name:'經驗藥水'}}
 ];
 f.c.ItemEffects={parse:row=>row.uid==='exp'?{kind:'exp',sec:300,rate:2}:null};
 f.c.PlayerProgression.roll=(_,options)=>({experience:10*options.potionRate,loot:[]});
 let transaction;f.c.OwnedInventory.reward=(experience,loot,consume)=>{transaction={experience,consume};return true;};
 await f.claim();
 assert.equal(transaction.experience,100);
 assert.deepEqual(Array.from(transaction.consume,entry=>[entry.uid,entry.count]),[['arrow',10],['exp',1]]);
});
function fixture(record,{random=[],real=false,offlineMinutes=1}={}){
 const now=Date.parse('2026-12-06T12:00:00+08:00'),storage=new Map(),timers=[],claims=[],retries=[],rolled=[],granted=[],daily=[];
 let elapsed=0;
 const node=()=>({append(){},replaceChildren(){},setAttribute(){},classList:{add(){},remove(){}},querySelector:()=>node()});
 const c={activeCharacterId:'hero',activeCharacterLevel:72,activeMapId:record?.mapId??303,gameFlowState:'playing',worldX:0,worldY:0,
  CharacterActions:{dead:false},IslandCombat:{mode:'auto'},WorldMaps:{name:()=> '夢幻之島'},performance:{now:()=>elapsed},
  DailyQuests:{recordHuntGold(){},countsAsKill:spawn=>spawn.npc?.kind==='L1Monster'&&!spawn.boss,bump:(...args)=>daily.push(args)},
  IslandMonsters:{dreamIslandLevelRange:(map,boss)=>map===303?(boss?[70,70]:[6,70]):undefined},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  document:{addEventListener(){},querySelector:()=>node()},uiElement:()=>node(),cancelPointerGesture(){},updateReferenceHud(){},toast(){},
  setInterval:fn=>{timers.push(fn);return 1;},setTimeout:(fn,ms)=>{if(ms===1500)claims.push(fn);if(ms===15000)retries.push(fn);return 1;},clearTimeout(){},addEventListener(){},AbortController,
  fetch:async()=>({ok:true,headers:{get:()=>new Date(now).toUTCString()}}),
  OwnedInventory:{reward:(experience,loot)=>{granted.push({experience,loot});return true;}},ITEM_USE_RULES:{definitions:{}},Math:Object.create(Math)};
 c.window=c;c.Math.random=()=>random.length?random.shift():0;vm.createContext(c);
 if(real){
  c.nativeMonsterFiles=new Set();c.panel=()=>{};
  for(const name of ['monster-action-index.js','island-monster-data.js','dungeon-monster-data.js','interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','db-active-settings.js','daily-items.js','awakening.js','weapon-blessing.js','removed-items.js','db-game-rules.js','kill-reward-data.js','player-progression.js'])vm.runInContext(read(name),c,{filename:name});
 }else{
  c.INTERFACE_CATALOG={items:[{kind:"etcitem",id:1,type:"arrow",name:"箭矢"}]};
  c.islandMonsterSpawns=[{npcId:45549,mapId:303,npc:{name:'閃電球',kind:'L1Monster',level:7,exp:1}},{npcId:45642,mapId:303,boss:true,npc:{name:'[BOSS] 土精靈王',kind:'L1Monster',level:60,exp:1}}];
  c.PlayerProgression={roll:()=>({experience:1,loot:[]})};
 }
 const original=c.PlayerProgression.roll;c.PlayerProgression.roll=mob=>{rolled.push(mob);return original(mob);};
 vm.runInContext(read('offline-idle.js'),c,{filename:'offline-idle.js'});
 if(record)storage.set('offlineIdle:hero',JSON.stringify({...record,serverTime:now-offlineMinutes*60000}));
 timers[0]();return {c,rolled,granted,daily,retry:()=>retries.shift()(),setElapsed:ms=>{elapsed=ms;},tick:timers[0],claim:()=>claims[0]()};
}
const record=(levels,extra={})=>({mapId:303,name:'夢幻之島',kills:1,ms:60000,npcs:{45549:{count:1,exp:1,...(levels?{levels}:{})}},...extra});

test('太快重登時會自動重查，等待期間不開始新的掛機紀錄',async()=>{
 const f=fixture(),actions=[];
 f.c.crypto={randomUUID:()=> 'receipt'};
 f.c.TmCloud={
  offlineHuntEnabled:()=>true,
  offlineHunt:async action=>{
   actions.push(action);
   if(actions.length===1)return {status:'active'};
   return {status:'ready',record:record(),ms:60000};
  },
  flush:async()=>{}
 };
 await f.claim();
 f.tick();
 assert.deepEqual(actions,['take']);
 await f.retry();
 assert.deepEqual(actions,['take','take','finish']);
 assert.equal(f.granted.length,1);
});

test('夢幻之島擊殺紀錄保留每種怪物的實際等級次數',()=>{
 const f=fixture();f.tick();for(const level of [6,6,60])f.c.OfflineIdle.onKill({spawn:{npcId:45549,npc:{level,exp:1}}});
 assert.equal(JSON.stringify(f.c.OfflineIdle.streak.npcs[45549].levels),JSON.stringify({6:2,60:1}));
 assert.equal(f.c.OfflineIdle.streak.kills,3);
});

test('掛機樣本只保留最近五分鐘，並分開統計每日任務有效擊殺',()=>{
 const f=fixture();f.tick();
 const [monster,boss]=f.c.islandMonsterSpawns;
 f.c.OfflineIdle.onKill({spawn:monster});
 f.setElapsed(60000);
 f.c.OfflineIdle.onKill({spawn:monster});
 f.c.OfflineIdle.onKill({spawn:boss});
 f.setElapsed(300001);
 const sample=f.c.OfflineIdle.streak;
 assert.equal(sample.kills,2);
 assert.equal(sample.npcs[monster.npcId].dailyCount,1);
 assert.equal(sample.npcs[boss.npcId].dailyCount,0);
});

test('離線半小時按五分鐘樣本的六倍結算，累計任務只加一般怪物且不重領',async()=>{
 const f=fixture(record(null,{sampleWindow:true,ms:900000,kills:21,npcs:{
  45549:{count:20,dailyCount:20,exp:1},45642:{count:1,dailyCount:0,exp:1}
 }}),{offlineMinutes:30});
 await f.claim();await f.claim();
 assert.equal(f.rolled.length,126);
 assert.deepEqual(f.daily,[['kill',120]]);
 assert.equal(f.granted.length,1);
});

test('雲端結算同步失敗後重試，同一張收據只發一次收益與擊殺數',async()=>{
 const f=fixture(),actions=[];
 const saved={id:'hero'};
 f.c.GameEntry={characters:[saved]};
 f.c.crypto={randomUUID:()=> 'receipt'};
 const reward=f.c.OwnedInventory.reward;
 f.c.OwnedInventory.reward=(...args)=>{
  saved.offlineHuntReceipt=f.c.OfflineIdle.grantingReceipt;
  return reward(...args);
 };
 let flushes=0;
 f.c.TmCloud={
  offlineHuntEnabled:()=>true,
  offlineHunt:async action=>{
   actions.push(action);
   return {status:'ready',record:record(null,{sampleWindow:true,ms:600000}),ms:600000};
  },
  flush:async()=>{if(++flushes===1)throw Error('network');}
 };
 await f.claim();await f.claim();
 assert.deepEqual(actions,['take','take','finish']);
 assert.deepEqual(f.daily,[['kill',2]]);
 assert.equal(f.granted.length,1);
});

test('新紀錄按實際等級比例結算，不使用角色72等或怪物原始7等',async()=>{
 const f=fixture(record({6:3,60:1},{kills:4}),{random:[0,0,0,.24,0,.74,0,.9]});await f.claim();
 assert.deepEqual(f.rolled.map(m=>m.spawn.npc.level),[6,6,6,60]);
 assert(f.rolled.every(m=>m.spawn.npc.name==='閃電球'&&m.spawn.mapId===303));
 assert.equal(f.granted.length,1);
});

test('舊紀錄缺少等級時，小怪依6～70等生成，首領固定70等並保留旗標',async()=>{
 for(const [roll,level]of [[0,6],[.999999,70]]){const f=fixture(record(),{random:[0,roll]});await f.claim();assert.equal(f.rolled[0].spawn.npc.level,level);}
 const f=fixture(record(null,{npcs:{45642:{count:1,exp:1}}}));await f.claim();assert.equal(f.rolled[0].spawn.npc.level,70);assert.equal(f.rolled[0].spawn.boss,true);
});

test('其他地圖保持原有離線發獎流程',async()=>{
 const f=fixture(record({60:1},{mapId:4}));await f.claim();
 assert.equal(JSON.stringify(f.rolled[0]),JSON.stringify({spawn:{npcId:45549,npc:{exp:1},mapId:4}}));
 assert.equal(f.granted[0].experience,1);
});

test('正式掉落規則：離線60等怪命中時可發放賦予祝福卷軸，59等不發放',async()=>{
 for(const level of [59,60]){
  const f=fixture(record({[level]:1}),{real:true});await f.claim();
  const scroll=f.granted[0].loot.find(e=>e.key==='etcitem:990201');assert.equal(scroll?.count||0,level===60?1:0);
 }
});

test('正式掉落規則：舊夢幻之島紀錄仍可掉祝福卷軸，原生祝福武卷不受影響',async()=>{
 const f=fixture(record(),{real:true,random:[0,.999999]});await f.claim();
 assert.equal(f.granted[0].loot.find(e=>e.key==='etcitem:990201')?.count,1);
 const baseline=f.c.PlayerProgression.roll({spawn:{npcId:45549,mapId:303,npc:{exp:1}}}).loot.filter(e=>e.key!=='etcitem:990201');
 const actual=f.granted[0].loot.filter(e=>e.key!=='etcitem:990201');
 const totals=loot=>{const rows=new Map();for(const e of loot)rows.set(e.key,(rows.get(e.key)||0)+e.count);return [...rows].sort(([a],[b])=>a.localeCompare(b));};
 assert.deepEqual(totals(actual),totals(baseline));
 assert.equal(actual.find(e=>e.key==='etcitem:140087')?.count,1);
});

test('離線結算以入帳差額和補貨費分列收入、支出與負淨收益',async()=>{
 const f=fixture({mapId:0,ms:300000,kills:5,npcs:{45549:{count:5,exp:10}},supplies:{'etcitem:1':10},autoBuy:['etcitem:1']},{offlineMinutes:5});
 const lines=[],gold={uid:'g',key:'etcitem:40308',count:100};
 f.c.OwnedInventory.items=[gold];
 f.c.ITEM_USE_RULES.definitions['etcitem:1']={stackable:true};
 f.c.AssistSystem={offlineRestock:()=>[{key:'etcitem:1',name:'箭矢',count:20,cost:12}]};
 const el=f.c.uiElement;
 f.c.uiElement=(tag,cls,text)=>{if(tag==='p')lines.push(text);return el();};
 f.c.OwnedInventory.reward=(xp,loot,used,buffs,order,offline)=>{
  assert.equal(offline,true);
  gold.count+=7-order.cost;
  return true;
 };
 await f.claim();
 assert.equal(gold.count,95);
 assert(lines.includes('天幣收入 7，支出 12，淨收益 -5 天幣。'));
});

test('自動補貨保護補血藥水及箭矢，關閉補貨後恢復原販賣設定',()=>{
 const keys=['etcitem:40010','etcitem:40743','etcitem:40015'];
 const c={MutationObserver:class{observe(){}},document:{createElement:()=>({}),head:{append(){}}},activeCharacterId:'hero',INTERFACE_CATALOG:{items:keys.map(key=>({kind:'etcitem',id:Number(key.split(':')[1])}))},
  AUTO_SELL_DATA:{prices:{[keys[0]]:22,[keys[2]]:10},protectedItems:[]},DOLL_RESALE_PRICES:new Map(),
  AutoPotion:{offlineRestock:()=>[{key:keys[0]}]},AssistSystem:{offlineRestock:()=>[{key:keys[1]}]}};
 c.window=c;
 vm.runInNewContext(read('auto-sell.js'),c);
 c.AutoSell.activate({enabled:true,keys});
 const rows=keys.map(key=>({key,count:100}));
 for(const convert of [c.AutoSell.processRows,c.AutoSell.prepareLoot]){
  const result=convert(rows);
  assert.equal(result.total,1000);
  assert.deepEqual(Array.from(result.rows,r=>r.key),[keys[0],keys[1],'etcitem:40308']);
 }
 c.AutoPotion.offlineRestock=c.AssistSystem.offlineRestock=()=>[];
 const sold=c.AutoSell.processRows(rows);
 assert.equal(sold.total,3200);
 assert.equal(sold.rows.length,1);
});

test('寵物只計冷卻後的有效離線時間，未出戰不發放，經驗不超過上限',async()=>{
 for(const [petId,delay,xp,expected] of [[45034,599999,0,100],[45034,0,0,120],[45034,3600000,0,0],[45034,0,12249,1],[null,0,0,0]]){
  const f=fixture({petId,petDelay:delay,mapId:0,ms:300000,kills:10,npcs:{45549:{count:10,exp:1}}},{offlineMinutes:60});
  let gained=0;
  f.c.MonsterPetCollars={maxXpOf:()=>12250,template:()=>({name:'牧羊犬'}),stats:()=>({maxLevel:50})};
  f.c.Summons={registeredPet:id=>id===45034,refreshPetGrowth(){}};
  f.c.TdjSystems={petProfile:()=>({xp}),creditPetTeam([{id,gain:n}],commit){
   assert.equal(id,45034);
   if(!commit())return false;
   gained+=n;
   return true;
  }};
  await f.claim();
  assert.equal(gained,expected);
  assert.equal(f.granted.length,1);
 }
});

test('同種寵物用個體編號各自計算冷卻，離線最多三隻且不重複發放',async()=>{
 const pets=[45034,-145034,-245034,-345034].map((petId,i)=>({petId,petDelay:i*600000}));
 const f=fixture({pets,mapId:0,ms:300000,kills:10,npcs:{45549:{count:10,exp:1}}},{offlineMinutes:60});
 const earned=[];
 f.c.MonsterPetCollars={maxXpOf:()=>12250,template:()=>({name:'牧羊犬'}),stats:()=>({maxLevel:50})};
 f.c.Summons={registeredPet:()=>true,refreshPetGrowth(){}};
 f.c.TdjSystems={petProfile:()=>({xp:0}),creditPetTeam(gains,commit){
  if(!commit())return false;
  for(const {id,gain} of gains)earned.push([id,gain]);
  return true;
 }};
 await f.claim();
 assert.deepEqual(earned,[[45034,120],[-145034,100],[-245034,80]]);
 assert.equal(f.granted.length,1);
});

test('離線沿用線上實績，換箭及自動補給只修正不死系傷害差額',async()=>{
 for(const [start,stock,buy,expected] of [[0,40743,40743,10],[12.5,40746,40746,10],[0,40746,40746,15],[12.5,40743,40743,5],[0,40743,40746,12]]){
  const f=fixture({mapId:0,ms:300000,kills:10,npcs:{45549:{count:10,exp:1,arrowHits:40,arrowMeanSum:start*40,arrowHp:1000,arrowKills:10}},supplies:{['etcitem:'+stock]:40},autoBuy:['etcitem:'+buy]},{offlineMinutes:5});
  const c=f.c;
  vm.runInContext(read('player-ranged-rules.js'),c);
  for(const id of [40743,40746]){
   c.INTERFACE_CATALOG.items.push({kind:'etcitem',id,type:'arrow'});
   c.ITEM_USE_RULES.definitions['etcitem:'+id]={stackable:true};
  }
  c.OwnedInventory.items=[{uid:'arrows',key:'etcitem:'+stock,count:20},{uid:'gold',key:'etcitem:40308',count:100}];
  c.AssistSystem={offlineRestock:()=>[{key:'etcitem:'+buy,name:'箭',count:20,cost:10}]};
  await f.claim();
  assert.equal(f.rolled.length,expected);
 }
});

function lakeTrial({gold=3591978,selected,live=[],legacy=false}={}){
 const {c}=fixture(null);
 const strong='etcitem:40011',ultimate='etcitem:40012',arrow='etcitem:40746';
 const doses=[{key:strong,name:'強力治癒藥水',count:100,cost:18500},{key:ultimate,name:'終極治癒藥水',count:100,cost:41600}];
 c.INTERFACE_CATALOG.items=doses.map(({key,name})=>({kind:'etcitem',id:+key.split(':')[1],name,type:'potion'}));
 c.INTERFACE_CATALOG.items.push({kind:'etcitem',id:40746,type:'arrow',name:'米索莉箭'});
 for(const key of [strong,ultimate,arrow])c.ITEM_USE_RULES.definitions[key]={stackable:true};
 c.NativePotions={isHealing:key=>key===strong||key===ultimate};
 c.AssistSystem={healingOffers:()=>doses,offlineRestock:()=>[{key:arrow,name:'米索莉箭',count:2000,cost:8000}]};
 c.AutoPotion={offlineRestock:()=>doses.filter((_,i)=>live.includes(i))};
 c.OwnedInventory.items=[{uid:'s',key:strong,count:95},{uid:'u',key:ultimate,count:90},{uid:'g',key:'etcitem:40308',count:gold}];
 const source=read('offline-idle.js');
 vm.runInContext(source.slice(source.indexOf(' function suppliesFor('),source.indexOf(' function adjustArrowSample(')),c);
 c.MAX_MS=12*3600000;
 const record={autoBuy:[arrow,...(selected||[])],supplies:{[strong]:63,[ultimate]:60,[arrow]:92}};
 if(!legacy)record.healingKeys=selected??[strong,ultimate];
 return c.suppliesFor(record,502*60000,300000);
}
test('地底湖離線 502 分鐘，登入裝置缺少補血設定仍依兩欄記錄補貨，扣款不超過本金',()=>{
 const r=lakeTrial();
 assert.equal(Math.floor(r.huntingMs/60000),490);
 assert.equal(r.restock.cost,3581300);
 assert.match(r.shortage,/天幣不足/);
 assert(r.restock.cost<=3591978);
 assert.deepEqual(Array.from(r.restock.orders,o=>o.name),['強力治癒藥水','終極治癒藥水','米索莉箭']);
 const full=lakeTrial({gold:5000000});
 assert.equal(full.huntingMs,502*60000);
 assert.equal(full.restock.cost,6300*185+6000*416+10000*4);
 assert.equal(lakeTrial({legacy:true,selected:['etcitem:40011','etcitem:40012']}).huntingMs,r.huntingMs);
 assert.equal(lakeTrial({legacy:true,live:[0,1]}).huntingMs,r.huntingMs);
});
test('下線時關閉補貨的藥水不扣款，登入裝置的設定不覆蓋',()=>{
 const r=lakeTrial({selected:['etcitem:40011'],live:[0,1]});
 assert.equal(r.huntingMs,450000);
 assert.match(r.shortage,/終極治癒藥水不足.*未啟用/);
 assert(!r.restock.orders.some(o=>o.name==='終極治癒藥水'));
});

test('離線傘魔法以命中期望值取代實際發動值，不重複加成',async()=>{
 const f=fixture();f.tick();
 const mob={spawn:{...f.c.islandMonsterSpawns[0],npc:{hp:100,exp:1}}};
 f.c.OfflineIdle.onParasolHit(mob,5,0);
 f.c.OfflineIdle.onParasolHit(mob,5,0);
 f.c.OfflineIdle.onKill(mob);
 const n=f.c.OfflineIdle.streak.npcs[mob.spawn.npcId];
 assert.equal(n.parasolDelta,.1);assert.equal(n.parasolHits,2);
 for(const [delta,expected] of [[.1,11],[0,10],[-.2,8]]){
  const run=fixture(record(null,{npcs:{45549:{...n,parasolDelta:delta}}}),{offlineMinutes:10});
  await run.claim();assert.equal(run.rolled.length,expected);
 }
});

test('五種打洞器：一般怪與 BOSS 的實際離線掉落、線上預覽與排除居民',async()=>{
 for(const boss of [false,true]){
  const id=boss?45642:45549;
  const f=fixture(record(null,{mapId:4,npcs:{[id]:{count:1,exp:1}}}),{real:true});
  const spawn={npcId:id,mapId:4,boss,npc:{name:'測試怪',kind:'L1Monster',level:10,exp:1}};
  vm.runInContext('islandMonsterSpawns',f.c).unshift(spawn);
  const drills=list=>Array.from(list).filter(d=>/^armor:3700[1-5]$/.test(d.key));
  const info=s=>drills(f.c.PlayerProgression.dropInfo({spawn:s}));
  assert.deepEqual(info(spawn).map(d=>d.chance),boss?[30000,20000,10000,5000,1000]:[500,300,100,50,10]);
  assert.ok(info(spawn).every(d=>d.min===1&&d.max===1&&d.name.endsWith('打洞器')));
  assert.equal(info({...spawn,resident:true}).length,0);
  await f.claim();
  assert.equal(!!f.rolled[0].spawn.boss,boss);
  assert.deepEqual(drills(f.granted[0].loot).map(d=>d.count),[1,1,1,1,1]);
 }
});

test('聖誕活動：離線掛機依歐瑞區域內的擊殺比例與離線當時掉落麋鹿之心',async()=>{
 const load=f=>{const doc=f.c.document;f.c.document=undefined;vm.runInContext(read('christmas-event.js'),f.c);f.c.document=doc;};
 // 記錄：同一種怪物在歐瑞內外的擊殺分開計
 const live=fixture();load(live);live.c.activeMapId=4;live.tick();
 for(const [x,y] of [[34122,32415],[34122,32415],[33500,32740]])live.c.OfflineIdle.onKill({x,y,spawn:{npcId:45549,npc:{level:7,exp:1}}});
 const kept=live.c.OfflineIdle.streak;assert.equal(kept.npcs[45549].xmas,2);assert.equal(kept.npcs[45549].count,3);assert.ok(Math.abs(kept.at-Date.now())<5000);
 // 結算：測試時鐘是 12/06，把活動時間對到離線時段
 const run=async(npc,mapId,random)=>{const f=fixture({mapId,name:'x',kills:4,ms:60000,npcs:{45549:{count:4,exp:1,...npc}}},{random});load(f);await f.claim();return f.rolled;};
 const all=await run({xmas:4},4);assert.equal(all.length,4);assert.ok(all.every(m=>m.eventArea===true));
 const base=Date.parse('2026-12-06T11:59:00+08:00');assert.deepEqual(all.map(m=>m.killedAt-base),[15000,30000,45000,60000]);
 const half=await run({xmas:2},4,[0,.4,0,.6,0,.1,0,.9]);assert.deepEqual(half.map(m=>m.eventArea),[true,false,true,false]);
 assert.ok((await run({},4)).every(m=>m.eventArea===undefined));
 // 真實掉落表：活動期間才有，歐瑞要有區域紀錄，水晶洞穴只看地圖
 const real=async(mapId,npc,from)=>{const f=fixture({mapId,name:'x',kills:3,ms:60000,npcs:{45549:{count:3,exp:1,...npc}}},{real:true,random:Array(20000).fill(.04)});load(f);
  f.c.ChristmasEvent={...f.c.ChristmasEvent,drops:((d,shift)=>(mob,t)=>d(mob,t,mob.killedAt+shift))(f.c.ChristmasEvent.drops,from-Date.parse('2026-12-06T11:59:00+08:00'))};
  await f.claim();return f.granted[0].loot.find(d=>d.key==='etcitem:350101')?.count||0;};
 const on=Date.parse('2026-12-26T00:00:00+08:00'),last=Date.parse('2027-01-10T23:59:15+08:00');
 assert.equal(await real(4,{xmas:3},on),3);assert.equal(await real(4,{},on),0);assert.equal(await real(72,{},on),3);assert.equal(await real(71,{},on),0);
 assert.equal(await real(72,{},last),2,'活動結束後的擊殺不掉');assert.equal(await real(72,{},on-3*86400000),0);
});
