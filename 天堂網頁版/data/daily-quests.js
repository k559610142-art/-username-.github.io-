// 每天抽出 10 個任務，清晨 5 點重置。每完成一個給 10 鑽，全部完成給每日獎勵箱。
//  傭兵任務令牌：每日免費接取用完後，可額外接取傭兵任務。
//  任務依角色等級、日期、角色編號固定抽出（同一天同一角色永遠是同一組）。進度存在角色存檔 character.daily。
//  鑽石：本機離線版加在角色存檔（entry-flow.js saveActiveCharacter 收 takeDiamonds）；連線版走伺服器 /api/daily/claim。
//  進度來源：擊殺＝PlayerProgression.award、製作＝DBGameRules.craft、治癒藥水／食物／獎勵箱＝OwnedInventory.use、娃娃＝TdjSystems.dolls.active 計時、
//  傭兵＝LocalServerClient.act('/api/merc/hire')。都是包一層物件方法，不改原本流程。載入順序：上述系統之後。
const DailyQuests=(()=>{
 const CHEST=990101,TOKEN=990102,DIAMOND_PER=10,RESET_HOUR=5;
 const SHARK_TARGET=45160,SHARK_MAP=63;
 const EVA_STARFISH=new Set([45195,45934]),EVA_STARFISH_LABEL='擊殺 伊娃王國海底的海星';
 const CHEST_ITEMS=[
  ['etcitem:49138',20,'巧克力蛋糕'],
  ['etcitem:44104',5,'[1階] 200% 經驗藥水'],
  ['etcitem:'+TOKEN,5,'傭兵任務令牌'],
  ['etcitem:990105',2,'鑽石抽獎卷']
 ];
 // Taiwan resets at 05:00, regardless of the device's time zone.
 const dayOffset=(8-RESET_HOUR)*3600e3;
 const dayKey=()=>{const d=new Date(Date.now()+dayOffset);return d.getUTCFullYear()+'-'+(d.getUTCMonth()+1)+'-'+d.getUTCDate();};
 function currentDaily(value){
  return value?.day===dayKey()&&Array.isArray(value.tasks)&&value.tasks.length>0&&
   value.tasks.every(t=>t&&typeof t.type==='string'&&typeof t.label==='string'&&Number.isFinite(t.count)&&t.count>0&&Number.isFinite(t.progress))?value:null;
 }
 function mergeDaily(local,remote){
  local=currentDaily(local);remote=currentDaily(remote);
  if(!remote||!local)return remote||local;
  // Keep the cloud draw. Only reconcile identical objectives, never add counters or replay rewards.
  const remaining=local.tasks.slice();
  const tasks=remote.tasks.map(t=>{
   const same=p=>p.type===t.type&&p.count===t.count&&p.target===t.target&&p.zone===t.zone;
   const prior=remaining.find(p=>p.id===t.id&&same(p))||remaining.find(same);
   if(prior)remaining.splice(remaining.indexOf(prior),1);
   if(!prior)return t;
   return {...t,progress:Math.min(t.count,Math.max(t.progress,prior.progress)),done:!!(t.done||prior.done)};
  });
  return {...remote,tasks,chest:!!(remote.chest||local.chest),claimed:tasks.filter(t=>t.done).length};
 }
 function resetSession(){owner='';state=null;lastHunt=null;dollSec=0;pendingDiamonds=0;}
 const lv=()=>Number(window.activeCharacterLevel)||1;
 const playing=()=>window.gameFlowState==='playing'&&!!window.activeCharacterId&&window.OwnedInventory?.owner===window.activeCharacterId;
 let state=null,owner='',pendingDiamonds=0;
 const isBoss=spawn=>!!(spawn.boss||/BOSS/i.test((spawn.npc||islandMonsterTemplates[spawn.npcId])?.name||''));
 const excludedMap=id=>id===1700||/傲慢之塔|遺忘之島/.test(window.NATIVE_DUNGEON_MAPS?.[id]?.name||'');
 const countsAsKill=s=>!s.resident&&!s.quest&&!s.decoration&&!isBoss(s)&&
  (s.npc||islandMonsterTemplates[s.npcId])?.kind==='L1Monster';
 const eligibleSpawn=s=>countsAsKill(s)&&!excludedMap(s.mapId);
 // 固定亂數：同一天、同一角色結果相同
 function rng(seed){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);return ()=>{h=Math.imul(h^h>>>15,2246822507);h=Math.imul(h^h>>>13,3266489909);h^=h>>>16;return (h>>>0)/4294967296;};}
 const trainingMin={dream:40,forgotten:45,tower:50};
 function blockedMaps(level){
  const blocked=new Set(),allowed=new Set();
  for(const r of window.PORTABLE_TELEPORT_ROUTES||[]){
   if(level>=(r.minLevel||1)&&level<=(r.maxLevel||200))allowed.add(r.mapId);
   else blocked.add(r.mapId);
  }
  for(const map of allowed)blocked.delete(map);
  return blocked;
 }
 function huntAllowed(spawn,level,blocked){
  if(!eligibleSpawn(spawn))return false;
  const npc=spawn.npc||islandMonsterTemplates[spawn.npcId];
  if(!(npc.level>0&&npc.level<=level))return false;
  if((spawn.npcId===SHARK_TARGET||EVA_STARFISH.has(spawn.npcId))&&spawn.mapId!==SHARK_MAP)return false;
  if(level<(trainingMin[trainingZone(spawn.mapId)]||1))return false;
  return !blocked.has(spawn.mapId);
 }
 const excludedAnimals=new Set(['牛','乳牛','鴿子','鴿','牧羊犬','貓','杜賓狗','小獵犬','聖伯納犬','哈士奇']);
 function huntPool(level){
  const seen=new Map(),blocked=blockedMaps(level);
  for(const spawn of islandMonsterSpawns){
   if(spawn.mapId!==4||spawn.minion||spawn.bot||spawn.ally||spawn.count===0||!huntAllowed(spawn,level,blocked))continue;
   const npc=spawn.npc||islandMonsterTemplates[spawn.npcId];
   if(!excludedAnimals.has(npc.name)&&npc.exp!==0&&(!seen.has(npc.name)||npc.level>seen.get(npc.name).level))seen.set(npc.name,{id:spawn.npcId,name:npc.name,level:npc.level,spawn});
  }
  const all=[...seen.values()];
  let near=all.filter(m=>m.level>=level-5);
  if(near.length<4)near=all.sort((a,b)=>Math.abs(a.level-level)-Math.abs(b.level-level)||a.id-b.id).slice(0,4);
  return near.sort((a,b)=>a.id-b.id);
 }
 const huntLabel=m=>m.spawn?.mapId===4?'大陸擊殺 '+m.name:EVA_STARFISH.has(m.id)?EVA_STARFISH_LABEL:'擊殺 '+m.name;
 function goldTasks(){
  const random=rng(dayKey()+'|'+window.activeCharacterId+'|gold');
  const task=(type,label,targets)=>{
   const count=targets[Math.floor(random()*targets.length)];
   return {type,label:label+' '+count.toLocaleString('zh-TW')+' 金幣',count};
  };
  if(lv()<40){
   const amounts=lv()<20?[10000,20000]:[50000,100000];
   return [task('huntGold','打怪取得',amounts),task('sellGold','販賣道具取得',amounts)];
  }
  return [task('huntGold','打怪取得',[100000,500000]),task('sellGold','販賣道具取得',[100000,500000,1000000])];
 }
 const zones={dream:'夢幻之島',forgotten:'遺忘之島',tower:'傲慢之塔'};
 function trainingZone(map){
  if(map===303)return 'dream';
  if(map===70||map===1700)return 'forgotten';
  if(/^新?傲慢之塔\s*\d+樓/.test(window.NATIVE_DUNGEON_MAPS?.[map]?.name||''))return 'tower';
  return null;
 }
 function trainingTask(){
  const pool=Object.keys(trainingMin).filter(zone=>lv()>=trainingMin[zone]);
  if(!pool.length)return null;
  const zone=pool[Math.floor(rng(dayKey()+'|'+window.activeCharacterId+'|training')()*pool.length)];
  return {type:'training',zone,count:3600,label:zones[zone]+'練功 1 小時'};
 }
 let lastHunt=null;
 function train(map,seconds){
  const zone=trainingZone(map);
  if(zone&&Number.isFinite(seconds)&&seconds>=1)bump('training',Math.floor(seconds),t=>t.zone===zone);
 }
 function offlineTraining(map,ms,start=Date.now()-ms){
  lastHunt=null;
  const reset=Math.floor((Date.now()+dayOffset)/86400000)*86400000-dayOffset;
  train(map,(Math.min(start+ms,Date.now())-Math.max(start,reset))/1000);
 }
 function noteHunt(map){
  if(!trainingZone(map)||map!==window.activeMapId||!ensure())return;
  const now=Date.now();
  if(lastHunt&&lastHunt.owner===owner&&lastHunt.day===state.day&&lastHunt.map===map){
   const elapsed=now-lastHunt.at;
   if(elapsed>=0&&elapsed<=60000){
    const total=elapsed+lastHunt.remainder;
    const seconds=Math.floor(total/1000);
    lastHunt.at=now;lastHunt.remainder=total%1000;
    if(seconds)train(map,seconds);
    return;
   }
  }
  lastHunt={owner,day:state.day,map,at:now,remainder:0};
 }
 setInterval(()=>{
  if(lastHunt&&(!playing()||lastHunt.owner!==window.activeCharacterId||lastHunt.map!==window.activeMapId||window.CharacterActions?.dead))lastHunt=null;
 },1000);
 function generate(){
  const L=lv(),r=rng(dayKey()+'|'+window.activeCharacterId),pick=a=>a[Math.floor(r()*a.length)],pool=huntPool(L);
  const order=pool.map(m=>[r(),m]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  let hi=0;
  const hunt=()=>{const m=order[hi++];return m?{type:'hunt',target:m.id,count:30,label:huntLabel(m),mainland:true}:{type:'kill',count:30,label:'擊殺任意怪物'};};
  const killN=L<20?pick([50,100]):L<40?pick([300,500]):pick([1000,5000]);
  const tasks=[{type:'kill',count:killN,label:'累計擊殺 '+killN.toLocaleString('en-US')+' 隻怪物'},hunt(),hunt(),
   L>=20?{type:'dungeon',count:30,label:'在地監擊殺怪物'}:hunt(),
   trainingTask(),
   window.LocalServerClient?.online?{type:'merc',count:1,label:'雇用傭兵或派傭兵任務'}:hunt(),
   {type:'craft',count:1,label:'製作任意道具'},
   {type:'doll',count:30,label:'召喚魔法娃娃（分鐘）'},
   {type:'potion',count:10,label:'使用治癒藥水'},
   {type:'food',count:3,label:'吃食物'},...goldTasks()].filter(Boolean);
  const draw=rng(dayKey()+'|'+window.activeCharacterId+'|task-pool');
  const omitted=new Set();
  while(omitted.size<tasks.length-10)omitted.add(Math.floor(draw()*tasks.length));
  return {day:dayKey(),tasks:tasks.filter((_,i)=>!omitted.has(i)).map((t,i)=>({id:i,progress:0,done:false,...t})),chest:false,claimed:0};
 }
 function updateSavedHunts(){
  const level=lv(),blocked=blockedMaps(level);
  const eligible=new Map(islandMonsterSpawns.filter(s=>huntAllowed(s,level,blocked)).map(s=>[s.npcId,s.npc||islandMonsterTemplates[s.npcId]]));
  let changed=false;
  const used=new Set(state.tasks.map(t=>eligible.get(t.target)?.name));
  const random=rng(dayKey()+'|'+owner+'|replacement');
  const replacements=huntPool(level).filter(m=>!used.has(m.name));
  for(const task of state.tasks){
   if(task.type==='strong'||(!task.done&&((task.type==='training'&&lv()<trainingMin[task.zone])||(task.type==='dungeon'&&lv()<20)))){
    if(task.done)Object.assign(task,{type:'retired',label:'已完成的舊任務'});
    else{delete task.zone;Object.assign(task,trainingTask()??{type:'kill',count:50,label:'擊殺任意怪物'},{progress:0});}
    changed=true;continue;
   }
   if(task.done)continue;
   if(['hunt','drop'].includes(task.type)&&([70984,81159].includes(task.target)||excludedAnimals.has(eligible.get(task.target)?.name)||/擊殺\s*(?:乳?牛|鴿子?)\s*$/.test(task.label||''))){
    const m=replacements.splice(Math.floor(random()*replacements.length),1)[0];
    delete task.itemKey;delete task.target;
    Object.assign(task,m?{type:'hunt',target:m.id,label:huntLabel(m),mainland:true}:{type:'kill',label:'擊殺任意怪物'},
     {count:30,progress:0});
    changed=true;continue;
   }
   if(task.type==='drop'){
    const npc=eligible.get(task.target);
    if(npc)Object.assign(task,{type:'hunt',label:huntLabel({id:task.target,name:npc.name}),count:20,progress:0});
    else{
     Object.assign(task,{type:'kill',label:'擊殺任意怪物',count:20,progress:0});
     delete task.target;
    }
    delete task.itemKey;changed=true;continue;
   }
   if(task.type!=='hunt')continue;
   if(!eligible.has(task.target)){
    Object.assign(task,{type:'kill',label:'擊殺任意怪物',count:Math.max(20,task.count)});
    delete task.target;changed=true;
   }else if(EVA_STARFISH.has(task.target)&&task.label!==EVA_STARFISH_LABEL){
    task.label=EVA_STARFISH_LABEL;changed=true;
   }
  }
  if(changed)window.GameEntry?.saveActive();
 }
 function ensure(){
  if(!playing())return false;
  if(owner!==window.activeCharacterId){owner=window.activeCharacterId;const c=window.GameEntry?.characters.find(x=>x?.id===owner);state=c?.daily&&c.daily.day===dayKey()&&Array.isArray(c.daily.tasks)?c.daily:null;pendingDiamonds=0;if(state)updateSavedHunts();}
  if(!state||state.day!==dayKey()){state=generate();window.GameEntry?.saveActive();if(typeof toast==='function')toast('每日任務已更新（共 '+state.tasks.length+' 個，清晨 5 點重置）');}
  return true;
 }
 async function payDiamonds(){
  if(window.LocalServerClient?.online){try{await LocalServerClient.act('/api/daily/claim',{day:state.day});}catch(e){if(typeof toast==='function')toast('每日任務鑽石領取失敗：'+e.message);}}
  else{pendingDiamonds+=DIAMOND_PER;window.GameEntry?.saveActive();}
 }
 function bump(type,n=1,filter=()=>true){
  if(window.TmCloud?.economyEnabled)return;
  if(!ensure())return;let changed=false;
  for(const t of state.tasks){if(t.done||t.type!==type||!filter(t))continue;t.progress=Math.min(t.count,t.progress+n);changed=true;
   if(t.progress>=t.count){t.done=true;state.claimed++;if(typeof toast==='function')toast('每日任務完成：'+t.label+'，獲得 💎'+DIAMOND_PER);window.GameChat?.say?.('【每日任務】完成「'+t.label+'」，獲得鑽石 '+DIAMOND_PER,'sys');payDiamonds();}}
  if(changed&&!state.chest&&state.tasks.every(t=>t.done)){if(OwnedInventory.reward(0,[{key:'etcitem:'+CHEST,count:1}])){state.chest=true;if(typeof toast==='function')toast('每日任務全部完成！獲得「每日獎勵箱」');}}
  if(changed)window.GameEntry?.saveActive();
 }
 // 擊殺
 const award=PlayerProgression.award.bind(PlayerProgression);
 function matchesHunt(target,spawn){
  if(target===SHARK_TARGET)return spawn.mapId===SHARK_MAP&&spawn.npcId===SHARK_TARGET;
  if(EVA_STARFISH.has(target))return spawn.mapId===SHARK_MAP&&EVA_STARFISH.has(spawn.npcId);
  return target===spawn.npcId||islandMonsterTemplates[target]?.name===spawn.npc.name;
 }
 PlayerProgression.award=function(mob){
  const alreadyClaimed=mob?.reward?.claimed,ok=award(mob);
  if(!ok||alreadyClaimed)return ok;
  recordHuntGold(mob.reward.loot);
  if(!countsAsKill(mob.spawn))return ok;
  noteHunt(mob.spawn.mapId??window.activeMapId);
  bump('kill');
  if(excludedMap(mob.spawn.mapId))return ok;
  bump('hunt',1,t=>(!t.mainland||mob.spawn.mapId===4)&&matchesHunt(t.target,mob.spawn));
  if((window.activeMapId||0)!==0&&(window.activeMapId||0)!==4)bump('dungeon');

  return ok;
 };
 function recordHuntGold(loot){
  const count=loot.reduce((sum,item)=>sum+(item.key==='etcitem:40308'?item.count:0),0);
  if(count>0)bump('huntGold',count);
 }
 // 製作
 const craft=DBGameRules.craft.bind(DBGameRules);DBGameRules.craft=function(...a){const msg=craft(...a);if(msg==='製作成功。'||msg==='製作失敗。')bump('craft');return msg;};
 const craftBatch=DBGameRules.craftBatch.bind(DBGameRules);DBGameRules.craftBatch=function(...args){
  const result=craftBatch(...args);
  if(result.attempted)bump('craft',result.attempted);
  return result;
 };
 // 使用道具：治癒藥水、食物、每日獎勵箱
 const use=OwnedInventory.use.bind(OwnedInventory);
 OwnedInventory.use=function(uid){
  const e=OwnedInventory.items.find(x=>x.uid===uid);
  if(e?.item?.kind==='etcitem'&&e.item.id===CHEST){if(!playing())return false;const next=OwnedInventory.snapshot;if(!DBGameRules.takeItem(next,'etcitem:'+CHEST,1))return false;for(const [k,n] of CHEST_ITEMS)if(!DBGameRules.addItem(next,k,n)){toast('背包空間不足，請整理後再開。');return false;}if(!OwnedInventory.applyChange(next))return false;toast('打開每日獎勵箱：'+CHEST_ITEMS.map(([,count,name])=>name+'×'+count).join('、'));return true;}
  const healing=!!e&&window.NativePotions?.isHealing(e.key),food=e?.item?.type==='food',r=use(uid);
  if(r===true){if(healing)bump('potion');if(food)bump('food');}return r;
 };
 const usePotion=OwnedInventory.usePotion.bind(OwnedInventory);OwnedInventory.usePotion=function(...a){const r=usePotion(...a);if(r===true)bump('potion');return r;}; // 快捷回復藥水／自動喝水
 // 傭兵雇用成功後才計入每日任務進度。
 if(window.LocalServerClient?.act){const act=LocalServerClient.act.bind(LocalServerClient);
  LocalServerClient.act=async function(route,data){
   const r=await act(route,data);
   if(route==='/api/merc/hire')bump('merc');
   return r;};}
 // 娃娃召喚計時（每分鐘 +1）
 let dollSec=0;setInterval(()=>{if(!ensure())return;if(window.TdjSystems?.dolls?.active){dollSec++;if(dollSec>=60){dollSec=0;bump('doll');}}},1000);
 setInterval(ensure,5000);
 // 2026-11-19 使用者：重開遊戲每日任務就重置、可無限洗鑽石。原因：進入遊戲後 ensure() 最多 5 秒才跑，
 //  這段時間只要存檔（被怪打、喝水、移動…）就把「還沒讀進來的空任務」寫回存檔，蓋掉原本進度。
 //  修正：目前角色的任務還沒讀進來時，存檔沿用該角色存檔裡原本的 daily，不寫空白、也不會拿到上一個角色的任務。
 function snapshot(){
  const id=window.activeCharacterId;
  if(!id)return undefined;
  if(owner!==id||!state){const c=window.GameEntry?.characters.find(x=>x?.id===id);return c?.daily&&typeof c.daily==='object'?c.daily:undefined;}
  return state.day?JSON.parse(JSON.stringify(state)):undefined;
 }
 return {currentDaily,mergeDaily,resetSession,offlineTraining,recordHuntGold,get snapshot(){return snapshot();},takeDiamonds(){const n=pendingDiamonds;pendingDiamonds=0;return n;},
  list:()=>ensure()?state.tasks.map(t=>({...t})):[],get chest(){return !!state?.chest;},bump,countsAsKill};
})();window.DailyQuests=DailyQuests;
