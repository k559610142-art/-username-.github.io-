// 2026-11-20 離線掛機（使用者規則）：
//  1. 在同一張地圖開 AUTO 掛機連續滿 5 分鐘，才以這張地圖記錄（中途關 AUTO、換地圖、死亡就重算；之後關 AUTO 也會清掉紀錄）。
//  2. 離線前、回來後各跟伺服器拿一次時間（HEAD 本站網頁讀回應的 Date 標頭，不看手機／電腦時鐘），兩個時間相減＝離線時間，最多 12 小時。
//     「離線前」＝掛機中每 60 秒、以及切到背景時更新一次伺服器時間；關掉網頁後最後一次更新就是離線開始。
//  3. 沒網路（拿不到伺服器時間）就不能領，可重試或放棄。
//  4. 獎勵：用這次在該地圖實際的擊殺速度（隻／分）× 離線分鐘數，依實際打到的怪物比例，每隻照原本擊殺規則擲經驗與掉落（PlayerProgression.roll）。
//     背包放不下時先放經驗＋可堆疊道具，再放不下就只給經驗。
//  5. 手機把網頁丟到背景被系統暫停（遊戲沒在跑）也算離線：回到畫面時若距離上次伺服器時間超過 2 分鐘，就發那段時間的獎勵。
// 紀錄放 localStorage offlineIdle:角色 id（不改角色存檔結構）。
const OfflineIdle=(()=>{
 const QUALIFY_MS=5*60000,MAX_MS=12*3600000,BEAT_MS=60000,MIN_GAP_MS=2*60000;
 let streak=null,owner=null,pending=false,beating=false,lastBeat=0,grantingReceipt=null,claimRetry=null;
 const cloud=()=>window.TmCloud?.offlineHuntEnabled?.();
 const cloudCall=(action,id,record)=>window.TmCloud.offlineHunt(action,id,record);
 const store=id=>'offlineIdle:'+(id||window.activeCharacterId||'');
 function load(id){try{const r=JSON.parse(localStorage.getItem(store(id))||'null');return r&&typeof r==='object'?r:null}catch{return null}}
 function save(r){try{r?localStorage.setItem(store(),JSON.stringify(r)):localStorage.removeItem(store())}catch{}}
 const mapId=()=>window.activeMapId||0;
 const auto=()=>window.gameFlowState==='playing'&&!CharacterActions.dead&&IslandCombat.mode==='auto';
 function mapName(id,x,y){
  const dungeon=window.WorldMaps?.name?.(id);if(dungeon&&id!==0&&id!==4)return dungeon;
  const labels=(typeof MAP_REGION_LABELS!=='undefined'&&MAP_REGION_LABELS[id])||[];let best=null,d=Infinity;
  for(const l of labels){const n=Math.hypot(l.x-x,l.y-y);if(n<d){d=n;best=l}}return (d<=60&&best?.name)||(id===0?'說話之島':id===4?'亞丁大陸':'地圖 '+id);
 }
 // 伺服器時間：讀本站回應的 Date 標頭（GitHub Pages／本機伺服器都有），抓不到就丟錯
 async function serverTime(){
  const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),8000);
  try{const r=await fetch('index.html?serverTime='+Date.now(),{method:'HEAD',cache:'no-store',signal:ctrl.signal});const v=Date.parse(r.headers.get('Date')||'');if(!r.ok||!Number.isFinite(v))throw Error('no date');return v}
  finally{clearTimeout(t)}
 }
 function sample(current,now=performance.now()){
  const cutoff=now-QUALIFY_MS;
  while(current.events.length&&current.events[0].at<=cutoff)current.events.shift();
  const npcs={};
  for(const {id,exp,level,daily,arrows,parasol,xmas} of current.events){
   const entry=npcs[id]??={count:0,exp,dailyCount:0};
   entry.count++;
   if(parasol){
    entry.parasolDelta=(entry.parasolDelta||0)+parasol.delta/parasol.hp;
    entry.parasolKills=(entry.parasolKills||0)+1;
    entry.parasolHits=(entry.parasolHits||0)+parasol.hits;
   }
   if(arrows){
    entry.arrowHits=(entry.arrowHits||0)+arrows.hits;
    entry.arrowMeanSum=(entry.arrowMeanSum||0)+arrows.sum;
    entry.arrowHp=(entry.arrowHp||0)+arrows.hp;
    entry.arrowKills=(entry.arrowKills||0)+1;
   }
   if(daily)entry.dailyCount++;
   if(xmas)entry.xmas=(entry.xmas||0)+1; // 聖誕活動區域內的擊殺數（歐瑞在大陸地圖上，只看地圖編號分不出來）
   if(current.mapId===303&&Number.isInteger(level)&&level>=6&&level<=70){
    entry.levels??={};
    entry.levels[level]=(entry.levels[level]||0)+1;
   }
  }
  current.supplies=(current.supplies||[]).filter(row=>row.at>cutoff);
  const supplies={};
  for(const {key,count} of current.supplies)supplies[key]=(supplies[key]||0)+count;
  const buffs=window.activePotionBuffs;
  const potion={left:Math.max(0,(Number(buffs?.exp)||0)-Date.now()),rate:Number(buffs?.expRate)||1};
  // 保存兩個補血欄位實際開啟的商品。空陣列代表已關閉，不能用登入裝置的設定覆蓋。
  const healingKeys=[...new Set((window.AutoPotion?.offlineRestock?.()||[]).map(offer=>offer.key))];
  const autoBuy=[...new Set([...(window.AssistSystem?.offlineRestock?.()||[]).map(offer=>offer.key),...healingKeys])];
  const pet=window.AssistSystem?.offlinePet?.();
  return {...window.PartySupport?.sample(now),...pet,at:Date.now(),kills:current.events.length,npcs,sampleWindow:true,supplies,potion,autoBuy,healingKeys,autoExp:!!window.AssistSystem?.snapshot?.expAuto};
 }
 function onSupply(key,count){
  if(streak&&auto()&&streak.mapId===mapId()&&Number.isSafeInteger(count)&&count>0){
   const at=performance.now(), supplies=streak.supplies??=[];
   while(supplies.length&&supplies[0].at<=at-QUALIFY_MS)supplies.shift();
   supplies.push({key,count,at});
  }
 }
 // 擊殺紀錄（player-progression.js award 成功後呼叫）
 // The real sample includes recovery, shield absorption and potion spending.
 // Replace only the random part of damage with its mean, never add it twice.
 function onParasolHit(mob,expected,actual){
  if(!streak||!auto()||mapId()!==streak.mapId||!(mob.spawn.npc.hp>0))return;
  const targets=streak.parasolTargets??=new WeakMap();
  let p=targets.get(mob);
  if(!p||p.life!==mob.respawnAt){
   p={life:mob.respawnAt,delta:0,hits:0,hp:mob.spawn.npc.hp};
   targets.set(mob,p);
  }
  p.delta+=expected-actual;p.hits++;
 }
 function adjustParasolSample(record){
  let kills=record.kills;
  const npcs={...record.npcs};
  for(const [id,n] of Object.entries(npcs)){
   if(!Number.isFinite(n.parasolDelta)||!n.parasolDelta||!(n.parasolKills>0&&n.parasolKills<=n.count&&n.parasolHits>=n.parasolKills))continue;
   const change=Math.max(-n.parasolKills,Math.min(n.parasolDelta,n.parasolHits-n.parasolKills));
   const count=n.count+change;
   npcs[id]={...n,count,dailyCount:(n.dailyCount||0)*count/n.count};
   kills+=change;
  }
  return {...record,kills,npcs};
 }
 function onArrowHit(mob,mean,baseDamage){
  if(!streak||!auto()||mapId()!==streak.mapId||!(mob.spawn.npc.hp>0))return;
  const targets=streak.arrowTargets??=new WeakMap();
  let stats=targets.get(mob);
  if(!stats||mob.hp===mob.spawn.npc.hp){
   stats={hits:0,sum:0,base:0,hp:mob.spawn.npc.hp};
   targets.set(mob,stats);
  }
  stats.hits++;stats.sum+=mean;stats.base+=Math.max(1,baseDamage);
  stats.hp=Math.max(stats.hp,stats.base+stats.sum);
 }
 function onKill(mob){
  if(!streak||!auto()||mapId()!==streak.mapId)return;
  const {npcId:id,npc}=mob.spawn;
  const parasol=streak.parasolTargets?.get(mob);
  streak.parasolTargets?.delete(mob);
  const arrows=streak.arrowTargets?.get(mob);
  streak.arrowTargets?.delete(mob);
  streak.events.push({at:performance.now(),id,arrows,parasol,exp:npc.exp||0,level:npc.level,daily:window.DailyQuests?.countsAsKill(mob.spawn),
   xmas:!!window.ChristmasEvent?.inArea(streak.mapId,mob.x,mob.y)});
 }
 async function beat(force=false){
  if(pending||beating||!streak||(!cloud()&&!streak.qualified))return;
  if(!force&&performance.now()-lastBeat<BEAT_MS)return;
  if(cloud()){
   if(document.hidden&&!force)return;
   const current=streak;
   if(!auto()||mapId()!==current.mapId)return;
   beating=true;lastBeat=performance.now();
   try{
    current.id??=crypto.randomUUID();
    if(!current.started){
     const status=(await cloudCall('start',current.id)).status;
     if(status!=='ok')return;
     current.started=true;
     current.cloudStart=performance.now();
    }
    if(streak!==current||window.activeCharacterId!==owner||!auto())return;
    const record={mapId:current.mapId,...sample(current)};
    const serverWindowReady=performance.now()-current.cloudStart>=QUALIFY_MS;
    const result=await cloudCall('beat',current.id,record);
    if(result.status==='stale'&&streak===current)streak=null;
    if(result.status==='ok'&&streak===current&&record.kills&&serverWindowReady)confirmSaved(current);
   }catch{}finally{beating=false;}
   return;
  }
  beating=true;lastBeat=performance.now();
  const current=streak;
  try{const now=await serverTime();if(streak!==current||window.activeCharacterId!==owner||!auto()||mapId()!==current.mapId)return;
   const record={mapId:current.mapId,name:current.name,serverTime:now,ms:QUALIFY_MS,...sample(current)};
   save(record);
   if(record.kills&&load(owner)?.serverTime===now)confirmSaved(current);
  }catch{}finally{beating=false}
 }
 function confirmSaved(current){
  if(current.saved)return;
  current.saved=true;
  if(window.OfflineIdleReminder)window.OfflineIdleReminder.show();
  else toast('掛機紀錄已儲存，可以下線。');
 }
 function tick(){
  const active=window.gameFlowState==='playing'?window.activeCharacterId:null;
  if(active!==owner){owner=active;streak=null;claimRetry=null;window.OfflineIdleReminder?.close();if(active)setTimeout(()=>claim(active),1500);return}
  if(!active||pending||claimRetry)return;
  if(!auto()||streak&&streak.mapId!==mapId()){if(cloud()&&streak?.id)cloudCall('stop',streak.id).catch(()=>{});
   else if(streak?.qualified)save(null);
   streak=null;return}
  if(!streak){streak={mapId:mapId(),name:mapName(mapId(),worldX,worldY),start:performance.now(),events:[],qualified:false};if(cloud())beat(true);return}
  const started=cloud()?streak.cloudStart:streak.start;
  if(!streak.qualified&&started!==undefined&&performance.now()-started>=QUALIFY_MS){
   streak.qualified=true;
   beat(true);
  }
  else beat();
 }
 function offlineMonster(record,npcId,entry){
  const source=typeof islandMonsterSpawns!=='undefined'?islandMonsterSpawns.find(s=>(s.mapId??0)===record.mapId&&s.npcId===npcId&&!s.resident&&!s.ally&&!s.bot&&!s.decoration):null;
  const npc=source?.npc||(typeof islandMonsterTemplates!=='undefined'?islandMonsterTemplates[npcId]:null)||{};
  const boss=!!source?.boss||/BOSS/i.test(npc.name||'');
  if(record.mapId!==303)return ()=>({spawn:{npcId,...(boss?{boss:true}:{}),npc:{...npc,exp:entry.exp},mapId:record.mapId}});
  const [min,max]=IslandMonsters.dreamIslandLevelRange(303,boss);
  const levels=Object.entries(entry.levels||{}).map(([level,count])=>[Number(level),count])
   .filter(([level,count])=>Number.isInteger(level)&&level>=min&&level<=max&&Number.isSafeInteger(count)&&count>0);
  const total=levels.reduce((sum,[,count])=>sum+count,0);
  return ()=>{
   // 新紀錄依實際擊殺等級比例；舊紀錄沒有等級時，沿用夢幻之島的隨機生成範圍。
   let level=min;
   if(total){let roll=Math.random()*total;for(const [value,count]of levels){roll-=count;if(roll<0){level=value;break;}}}
   else if(max>min)level=min+Math.floor(Math.random()*(max-min+1));
   return {spawn:{...source,npcId,mapId:303,npc:{...npc,exp:entry.exp,level}}};
  };
 }
 const sampleDuration=record=>record.sampleWindow?Math.min(QUALIFY_MS,record.ms):record.ms;
 function dailySampleCount(record){
  let count=0;
  for(const [id,entry] of Object.entries(record.npcs||{})){
   if(Number.isFinite(entry.dailyCount)&&entry.dailyCount>=0&&entry.dailyCount<=entry.count){
    count+=entry.dailyCount;
    continue;
   }
   const spawn=typeof islandMonsterSpawns!=='undefined'?islandMonsterSpawns.find(s=>s.mapId===record.mapId&&s.npcId===+id):null;
   if(window.DailyQuests?.countsAsKill(spawn||{npcId:+id}))count+=entry.count;
  }
  return count;
 }
 function suppliesFor(record,ms,duration){
  const rows=(OwnedInventory.items||[]).filter(row=>!row.slot).map(row=>({...row,available:row.count}));
  const spent=new Map();
  const use=(row,count)=>{
   row.available-=count;
   spent.set(row.uid,(spent.get(row.uid)||0)+count);
  };
  const items=new Map(INTERFACE_CATALOG.items.map(item=>[item.kind+':'+item.id,item]));
  const isArrow=key=>items.get(key)?.type==='arrow';
  const healingName=key=>window.NativePotions?.isHealing(key)?items.get(key)?.name:null;
  const assistOffers=window.AssistSystem?.offlineRestock?.()||[];
  const enabled=new Set(Array.isArray(record.autoBuy)?record.autoBuy:[]);
  const offers=new Map(assistOffers.filter(offer=>enabled.has(offer.key))
   .map(offer=>[offer.key,offer]));
  // 只用遊戲商店現價。舊版把補血與其他補給合併記錄，更早的版本只存角色設定。
  const liveHealing=window.AutoPotion?.offlineRestock?.()||[];
  const shopHealing=window.AssistSystem?.healingOffers?.()||[];
  const savedHealing=Array.isArray(record.healingKeys)?record.healingKeys:[...enabled].filter(healingName);
  const chosen=new Set(Array.isArray(record.healingKeys)||savedHealing.length?savedHealing:liveHealing.map(o=>o.key));
  const healingOffers=new Map();
  for(const offer of [...shopHealing,...liveHealing]){
   const name=healingName(offer.key);
   if(!name||!chosen.has(offer.key)||healingOffers.has(name))continue;
   healingOffers.set(name,{...offer,name});
  }
  const arrowOffer=assistOffers.find(offer=>isArrow(offer.key));
  const supplies=new Map();
  for(const [key,count] of Object.entries(record.supplies||{})){
   if(!Number.isSafeInteger(count)||count<=0||!window.ITEM_USE_RULES?.definitions?.[key]?.stackable||
    window.ItemEffects?.parse({key,item:items.get(key)})?.kind==='exp')continue;
   const arrow=isArrow(key),healing=healingName(key),group=arrow?'arrow':healing?'healing:'+healing:key;
   if(!supplies.has(group)){
    const inventory=rows.filter(row=>row.key===key||(arrow&&isArrow(row.key))||(healing&&healingName(row.key)===healing));
    supplies.set(group,{name:arrow?'箭矢':items.get(key)?.name||key,count:0,inventory,
     reason:healing&&!healingOffers.has(healing)?(shopHealing.some(o=>healingName(o.key)===healing)?'未啟用自動補貨':'商店無此藥水'):'',
     available:inventory.reduce((sum,row)=>sum+row.available,0),offer:arrow?arrowOffer:healing?healingOffers.get(healing):offers.get(key),
     essential:arrow||!!healing});
   }
   supplies.get(group).count+=count;
  }
  const required=[...supplies.values()].filter(row=>row.essential);
  const optional=[...supplies.values()].filter(row=>!row.essential);
  const money=rows.find(row=>row.key==='etcitem:40308')?.available||0;
  function purchasePlan(time,includeOptional=false){
   let cost=0;
   const stock=[],orders=[];
   for(const {count,available,offer,essential} of includeOptional?[...required,...optional]:required){
    if(!offer)continue;
    const used=Math.floor(count*time/duration+1e-8);
    const missing=Math.max(0,Math.ceil(count*time/duration-1e-8)-available);
    if(!missing)continue;
    const batches=Math.ceil(missing/offer.count),quantity=batches*offer.count;
    if(!essential&&cost+batches*offer.cost>money)continue;
    const remaining=quantity-Math.max(0,used-available);
    if(remaining)stock.push({key:offer.key,count:remaining});
    orders.push({name:offer.name,count:quantity});
    cost+=batches*offer.cost;
   }
   return {cost,stock,orders};
  }
  const stockedMs=Math.floor(required.reduce((time,{count,available,offer})=>offer?time:Math.min(time,available*duration/count),ms));
  let low=0,high=stockedMs;
  while(low<high){
   const candidate=Math.floor((low+high+1)/2);
   if(purchasePlan(candidate).cost<=money)low=candidate;
   else high=candidate-1;
  }
  const huntingMs=low,restock=purchasePlan(huntingMs,true);
  const shortage=huntingMs===ms?'':huntingMs<stockedMs?'天幣不足以購買補給':
   required.filter(({count,available,offer})=>!offer&&Math.floor(available*duration/count)===stockedMs)
    .map(({name,reason})=>name+'不足'+(reason?'（'+reason+'）':'')).join('、');
  let arrowCount=0,arrowSum=0;
  function addArrows(key,n){
   arrowCount+=n;
   arrowSum+=n*(window.PlayerRangedRules?.arrowMean(key)||0);
  }
  for(const [group,{inventory,count,available,offer}] of supplies){
   const used=Math.floor(count*huntingMs/duration+1e-8);
   if(group==='arrow'&&offer&&used>available)addArrows(offer.key,used-available);
   let remaining=Math.min(available,used);
   for(const row of inventory){
    if(!remaining)break;
    if(!row.available)continue;
    const amount=Math.min(remaining,row.available);use(row,amount);remaining-=amount;
    if(group==='arrow')addArrows(row.key,amount);
   }
  }
  const left=Math.min(MAX_MS,Math.max(0,Number(record.potion?.left)||0));
  const rate=Math.min(20,Math.max(1,Number(record.potion?.rate)||1));
  const auto=record.autoExp===true?rows.map(row=>({row,potion:window.ItemEffects?.parse(row)}))
   .filter(({potion})=>potion?.kind==='exp'&&potion.rate>1&&potion.sec>=1).sort((a,b)=>b.potion.rate-a.potion.rate):[];
  const segments=[{end:left,rate}];
  let end=left,latest=null;
  // Consume an XP potion only when it can affect at least one sampled kill.
  const killRate=record.kills/duration;
  while(end<huntingMs&&Math.floor(end*killRate)<Math.floor(huntingMs*killRate)){
   const choice=auto.find(({row})=>row.available>0);
   if(!choice)break;
   const {row,potion}=choice;use(row,1);
   end+=potion.sec*1000;segments.push({end,rate:potion.rate});latest=choice;
  }
  const potionBuffs=latest&&end>ms?{...window.activePotionBuffs,exp:Date.now()+end-ms,
   expRate:latest.potion.rate,expIcon:latest.row.item?.icon||''}:undefined;
  const consume=[...spent].map(([uid,count])=>({uid,count}));
  const names=consume.map(({uid,count})=>({name:rows.find(row=>row.uid===uid).item?.name||uid,count}));
  return {huntingMs,segments,consume,names,potionBuffs,restock,shortage,arrowMean:arrowCount?arrowSum/arrowCount:null};
 }
 // The sample already includes online arrow damage. Only model the difference
 // when arrows consumed from the bag or restock have a different average bonus.
 function adjustArrowSample(record,mean){
  if(mean==null)return record;
  const npcs={...record.npcs};
  let kills=record.kills;
  for(const [id,n] of Object.entries(npcs)){
   if(!(n.arrowHp>0&&n.arrowKills>0&&n.arrowKills<=n.count&&n.arrowHits>=n.arrowKills))continue;
   const delta=(mean*n.arrowHits-n.arrowMeanSum)/n.arrowHp;
   if(!Number.isFinite(delta)||!delta)continue;
   // A hit cannot kill more than one target. Leave unrelated kills unchanged.
   const changed=Math.min(n.arrowHits,n.arrowKills*Math.max(0,1+delta));
   const count=n.count-n.arrowKills+changed;
   npcs[id]={...n,count,dailyCount:n.dailyCount*count/n.count};
   kills+=count-n.count;
  }
  return {...record,kills,npcs};
 }
 function simulate(record,ms){
  const duration=sampleDuration(record);
  const supplies=duration>0?suppliesFor(record,ms,duration):{huntingMs:0,segments:[],consume:[],names:[]};
  const {huntingMs,segments}=supplies;
  // 期間限定掉落看離線當時，不看領取時：離線開始時間＋擊殺進度
  const since=record.serverTime??record.at??Date.now()-ms;
  const areaShare=Object.fromEntries(Object.entries(record.npcs||{}).filter(([,n])=>n.xmas>0&&n.count>0).map(([id,n])=>[id,Math.min(1,n.xmas/n.count)]));
  record=adjustParasolSample(adjustArrowSample(record,supplies.arrowMean));
  const kills=duration>0?Math.floor(record.kills*huntingMs/duration):0;
  const dailyKills=duration>0?Math.min(kills,Math.floor(dailySampleCount(record)*huntingMs/duration)):0;
  const pool=Object.entries(record.npcs||{}).filter(([,n])=>n.count>0).map(([id,n])=>({count:n.count,share:areaShare[id],mob:offlineMonster(record,+id,n)})),total=pool.reduce((s,n)=>s+n.count,0);
  let experience=0;const loot=new Map();
  let segment=0;
  for(let i=0;i<kills&&total;i++){
   let r=Math.random()*total,pick=pool[0];for(const p of pool){r-=p.count;if(r<0){pick=p;break}}
   const at=(i+1)*duration/record.kills;
   while(segment<segments.length&&at>segments[segment].end)segment++;
   const mob=pick.mob();if(window.ChristmasEvent)mob.killedAt=since+at;if(pick.share)mob.eventArea=Math.random()<pick.share;
   const res=PlayerProgression.roll(mob,{potionRate:segments[segment]?.rate??1});
   experience+=res.experience;for(const d of res.loot){const o=loot.get(d.key)||{key:d.key,count:0,name:d.name};o.count+=d.count;loot.set(d.key,o)}
  }
  const gains=[],shopKills={},seen=new Set();
  for(const {petId:id,petDelay} of (record.pets||[record]).slice(0,3)){
   if(!id||seen.has(id))continue;
   seen.add(id);
   const delay=Math.max(0,Number(petDelay)||0);
   const count=duration>0?Math.floor(record.kills*Math.max(0,huntingMs-delay)/duration):0;
   if(window.MythicPets?.template(id)){shopKills[id]=count;continue;}
   if(!window.Summons?.registeredPet(id))continue;
   const gain=Math.min(count,MonsterPetCollars.maxXpOf(TdjSystems.petProfile(id))-(TdjSystems.petProfile(id)?.xp||0));
   if(gain>0)gains.push({id,gain});
  }
  return {support:window.PartySupport?.replay(record,huntingMs),gains,shopKills,kills,dailyKills,experience,loot:[...loot.values()],...supplies};
 }
 function grant(result){
  const stack=key=>ITEM_USE_RULES.definitions[key]?.stackable;
  const tries=[result.loot,result.loot.filter(d=>stack(d.key)),[]];
  const restock=result.restock?.orders.length?result.restock:undefined;
  const balance=()=>OwnedInventory.items?.find(e=>e.key==='etcitem:40308')?.count||0;
  const before=balance();
  const commit=loot=>OwnedInventory.reward(result.experience,loot,result.consume,result.potionBuffs,restock,true);
  for(const loot of tries)if(result.gains.length?TdjSystems.creditPetTeam(result.gains,()=>commit(loot)):commit(loot)){
   for(const {id} of result.gains)Summons.refreshPetGrowth(id);
   const net=balance()-before,expense=restock?.cost||0;
   return {loot,dropped:result.loot.length-loot.length,net,expense,income:net+expense};
  }
  return null;
 }
 function petLine(result){
  const line=window.PartySupport?.settle(result.support);
  return [...(line?[uiElement('p','',line)]:[]),...result.gains.map(({id,gain})=>uiElement('p','',(TdjSystems.petProfile(id)?.name||MonsterPetCollars.template(id).name)+' 經驗 +'+gain.toLocaleString()+'（最高 '+MonsterPetCollars.stats(id,TdjSystems.petProfile(id)).maxLevel+' 級）'))];
 }
 function incomeLine({income,expense,net}){
  return uiElement('p','','天幣收入 '+income.toLocaleString()+'，支出 '+expense.toLocaleString()+'，淨收益 '+net.toLocaleString()+' 天幣。');
 }
 function restockLine(result){
  if(!result.restock?.orders.length)return [];
  return [uiElement('p','','自動購買：'+result.restock.orders.map(row=>row.name+' × '+row.count).join('、')+'，花費 '+result.restock.cost.toLocaleString()+' 天幣。')];
 }
 const fmt=ms=>{const m=Math.floor(ms/60000);return (m>=60?Math.floor(m/60)+' 小時 ':'')+(m%60)+' 分鐘'};
 function panel(title,nodes){
  const overlay=document.querySelector('#panel'),content=document.querySelector('#panelContent');
  cancelPointerGesture({preserveNavigation:true});overlay.classList.remove('classic-panel','reference-menu-panel','game-catalog-panel','npc-shop-panel','map-overview-panel');overlay.classList.add('native-dialog-panel');
  overlay.setAttribute('aria-label',title);overlay.querySelector('#close').hidden=false;overlay.hidden=false;
  const host=uiElement('div','native-dialog');host.append(...nodes);content.replaceChildren(uiElement('h2','',title),host);overlay.scrollTop=0;
 }
 const btn=(label,fn)=>{const b=uiElement('button','',label);b.type='button';b.onclick=fn;return b};
 // 進遊戲（或從背景回來）時結算；resume＝遊戲中被暫停後回來，結算後繼續記錄
 async function claim(id,resume=false){
  if(cloud())return claimCloud(id,resume);
  if(pending||id!==window.activeCharacterId||window.gameFlowState!=='playing')return;
  const record=load(id);if(!record)return;
  pending=true;
  let now;
  try{now=await serverTime()}catch{
   if(resume){pending=false;return} // 背景回來時沒網路：先不動紀錄，下次再算
   panel('離線掛機獎勵',[uiElement('p','','無法連線到伺服器取得時間，沒有網路連線就不能領取離線掛機獎勵。'),btn('重試',()=>{pending=false;claim(id)}),btn('放棄獎勵',()=>{save(null);pending=false;document.querySelector('#panel').hidden=true})]);
   return;
  }
  if(id!==window.activeCharacterId){pending=false;return}
  const gap=now-record.serverTime;
  if(resume&&gap<MIN_GAP_MS){pending=false;return}
  const ms=Math.max(0,Math.min(MAX_MS,gap));
  if(ms<60000||!record.kills){pending=false;if(resume)save({...record,serverTime:now});else save(null);return}
  const result=simulate(record,ms),before=window.activeCharacterLevel,got=grant(result);
  pending=false;
  if(!got){panel('離線掛機獎勵',[uiElement('p','','獎勵尚未領取，請確認背包與存檔後再試。'),btn('重試',()=>claim(id,resume))]);return}
  save(resume?{...record,serverTime:now,potion:{left:Math.max(0,(Number(window.activePotionBuffs?.exp)||0)-Date.now()),rate:Number(window.activePotionBuffs?.expRate)||1}}:null);
  if(result.kills>0)window.DailyQuests?.offlineTraining?.(record.mapId,result.huntingMs,record.serverTime);
  if(result.dailyKills>0)window.DailyQuests?.bump('kill',result.dailyKills);
  window.DailyQuests?.recordHuntGold(got.loot);
  const lines=[uiElement('p','','掛機地圖：'+record.name),uiElement('p','','離線時間：'+fmt(ms)+(gap>MAX_MS?'（最多計算 12 小時）':'')),uiElement('p','','擊殺：'+result.kills.toLocaleString()+' 隻（依掛機時每分鐘 '+(record.kills/sampleDuration(record)*60000).toFixed(1)+' 隻）'),uiElement('p','','經驗 +'+result.experience.toLocaleString()+(window.activeCharacterLevel>before?'　升至 Lv. '+window.activeCharacterLevel:''))];
  if(got.loot.length)lines.push(uiElement('p','','道具：'+got.loot.map(d=>d.name+' × '+d.count.toLocaleString()).join('、')));else if(!result.loot.length)lines.push(uiElement('p','','道具：沒有掉落'));
  if(got.dropped)lines.push(uiElement('p','','背包放不下，有 '+got.dropped+' 種道具沒有領到。'));
  if(result.huntingMs<ms)lines.push(uiElement('p','',(result.shortage||'補給不足')+'，有效狩獵時間 '+fmt(result.huntingMs)+'。'));
  if(result.names.length)lines.push(uiElement('p','','消耗：'+result.names.map(row=>row.name+' × '+row.count).join('、')));
  lines.push(...petLine(result),...restockLine(result),incomeLine(got));
  panel('離線掛機獎勵',lines);updateReferenceHud?.();
 }
 async function claimCloud(id,resume,retries=4){
  if(pending||id!==window.activeCharacterId||window.gameFlowState!=='playing')return;
  const key='offlineIdleClaim:'+id;
  let request=localStorage.getItem(key),got;
  pending=true;
  try{
   request??=crypto.randomUUID();
   localStorage.setItem(key,request);
   const result=await cloudCall('take',request);
   if(id!==window.activeCharacterId||window.gameFlowState!=='playing')return;
   if(result.status!=='ready'){
    localStorage.removeItem(key);
    if(result.status==='active'&&!resume&&retries>0){
     const token={};
     claimRetry=token;
     setTimeout(()=>{
      if(claimRetry!==token)return;
      claimRetry=null;
      return claimCloud(id,false,retries-1);
     },15000);
    }else if(result.status==='active'&&!resume){
     toast('這個角色仍有掛機連線，請關閉原裝置的遊戲後再進入。');
    }
    if(result.status==='pending'&&!resume)toast('這段掛機收益正在另一個瀏覽器結算。');
    return;
   }
   const saved=window.GameEntry?.characters.find(row=>row?.id===id);
   if(saved?.offlineHuntReceipt!==request){
    const record=result.record,ms=result.ms,reward=simulate(record,ms);
    if(Object.keys(reward.shopKills).length)localStorage.setItem(key+':pet',JSON.stringify({request,kills:reward.shopKills}));
    grantingReceipt=request;
    try{got=grant(reward);}finally{grantingReceipt=null;}
    if(!got){
     await cloudCall('release',request);
     localStorage.removeItem(key);
     panel('離線掛機獎勵',[uiElement('p','','收益已保留，請整理背包或確認存檔後再試。'),btn('重試',()=>claimCloud(id,resume))]);
     return;
    }
    if(reward.kills>0)window.DailyQuests?.offlineTraining?.(record.mapId,reward.huntingMs,Date.now()-ms);
    if(reward.dailyKills>0)window.DailyQuests?.bump('kill',reward.dailyKills);
    window.DailyQuests?.recordHuntGold(got.loot);
    panel('離線掛機獎勵',[
     uiElement('p','','掛機地圖：'+(WorldMaps.name(record.mapId)||'地圖 '+record.mapId)),
     uiElement('p','','離線時間：'+fmt(ms)),
     uiElement('p','','擊殺 '+reward.kills.toLocaleString()+' 隻，經驗 +'+reward.experience.toLocaleString()),
     ...(reward.huntingMs<ms?[uiElement('p','',(reward.shortage||'補給不足')+'，有效狩獵時間 '+fmt(reward.huntingMs)+'。')]:[]),
     ...(reward.names.length?[uiElement('p','','消耗：'+reward.names.map(row=>row.name+' × '+row.count).join('、'))]:[]),
     ...petLine(reward),...restockLine(reward),incomeLine(got),
     uiElement('p','','道具：'+(got.loot.map(row=>row.name+' × '+row.count.toLocaleString()).join('、')||'沒有掉落'))
    ]);
   }
   await window.TmCloud.flush();
   if(id!==window.activeCharacterId||window.gameFlowState!=='playing')return;
   const shop=(result.record.pets||[result.record]).some(p=>window.MythicPets?.template(p.petId));
   const award=shop?JSON.parse(localStorage.getItem(key+':pet')||'null'):null;
   const finished=await cloudCall('finish',request,award?.request===request?{petKills:award.kills}:null);
   localStorage.removeItem(key+':pet');
   if(shop&&id===window.activeCharacterId&&window.gameFlowState==='playing'){
    if(Number.isInteger(finished?.petGain)){
     toast('商城寵物離線經驗合計 +'+finished.petGain.toLocaleString()+'（最高 50 級）');
     window.Summons?.loadShopPets().catch(()=>{});
    }else toast('商城寵物離線經驗尚未開放。');
   }
   localStorage.removeItem(key);
   streak=null;
  }catch(error){
   if(!resume&&id===window.activeCharacterId){
    const message=error.code==='PGRST202'?'雲端掛機紀錄尚未部署。':'掛機收益尚未完成同步，請重試。';
    panel('離線掛機獎勵',[uiElement('p','',message),btn('重試',()=>claimCloud(id,resume))]);
   }
  }finally{pending=false;}
 }
 setInterval(tick,1000);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)beat(true);else if(window.gameFlowState==='playing'&&streak?.qualified)claim(window.activeCharacterId,true)});
 window.addEventListener('pagehide',()=>beat(true));
 return {onKill,onParasolHit,onArrowHit,onSupply,serverTime,get grantingReceipt(){return grantingReceipt;},get record(){return load()},get streak(){
  return streak&&{...sample(streak),mapId:streak.mapId,name:streak.name,qualified:streak.qualified,elapsed:performance.now()-streak.start};
 }};
})();window.OfflineIdle=OfflineIdle;
