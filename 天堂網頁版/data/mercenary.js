// 傭兵團（2026-11-16 使用者設計，取代選單「排行」）：規則在 mercenary-data.js，扣款與發點數在本機多人伺服器 /api/merc/*。
//  登記傭兵：把目前角色資料（名字、職業、性別、等級、HP、武器）上傳到公告板，自訂每小時鑽石價格。
//  雇用：雇主付鑽石（公會抽 20%，其餘給傭兵本人），公會另發傭兵點數給傭兵本人（時間越長越多）。
//   跟隨＝傭兵由假人 AI 操控（fake-players.js hireBot＋npc-social.js adopt），跟著你打你正在打的怪，合約到期離開；
//   任務＝每帳號同時最多三筆，領獎及自動接取在「傭兵任務」。
//  點數商店：用傭兵點數換道具（商品在 mercenary-data.js）。鑽石百貨公司的錢包旁顯示傭兵點數。
const Mercenary=(()=>{
 const R=window.MERCENARY_RULES,el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
 const button=(text,fn)=>{const b=el('button','dc-button',text);b.type='button';b.onclick=fn;return b;};
 const TABS=['傭兵公告板','登記傭兵','我的傭兵','點數商店','傭兵任務'];
 let win=null,tab=0,notice='',board=null,mine=null,busy=false,generation=0,armed=null;
 let cloudPoints=null;
 let cloudBoard=null,cloudOwner=null,missionState=null,missionOwner=null,missionLoad=0;
 let restrictedOwner=null,nextBoardCheck=0,boardRequest=0;
 const cloudEconomy=()=>!!window.TmCloud?.mercenaryEnabled;
 window.addEventListener('tianmo-wallet-changed',()=>{
  if(win&&cloudEconomy()&&!busy)loadCloudBoard();
 });
 const me=()=>window.GameEntry?.characters.find(c=>c?.id===window.activeCharacterId)||null;
 const following=new Map();
 const cloudContracts=()=>cloudOwner===window.activeCharacterId?cloudBoard?.contracts||[]:[];
 const contract=()=>cloudEconomy()?cloudContracts().find(k=>k.until>Date.now())||null:me()?.mercContract||null;
 const online=()=>!window.TmCloud?.offlineOnly&&!!window.LocalServerClient?.online;
 const fmtTime=ms=>{ms=Math.max(0,ms);const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),s=Math.floor(ms%60000/1000);return (h?h+' 小時 ':'')+(h||m?m+' 分 ':'')+(h?'':s+' 秒');};
 const itemOf=key=>INTERFACE_CATALOG.items.find(i=>i.kind+':'+i.id===key);
 function close(){generation++;armed=null;win?.remove();win=null;}
 function render(){
  if(!win)return;const c=me();win.replaceChildren();
  const head=el('div','dc-heading');head.append(el('strong','','傭兵團'));
  const gold=(window.OwnedInventory?.items||[]).reduce(
   (total,item)=>item.key==='etcitem:40308'&&!item.slot?total+item.count:total,0);
  const diamonds=window.DiamondCommerce?.balance;
  head.append(el('span','dc-wallet dc-merc-points','金幣 '+gold.toLocaleString()),
   el('span','dc-wallet','💎 鑽石 '+(diamonds?.toLocaleString()??'—')));
  if(!cloudEconomy())head.append(el('span','dc-wallet dc-merc-points','⚔ 傭兵點數 '+(c?.mercPoints||0).toLocaleString()));
  const x=button('✕',close);x.className='dc-close';x.setAttribute('aria-label','關閉傭兵團');head.append(x);win.append(head);
  const nav=el('nav','dc-tabs');for(const [i,label]of TABS.entries()){const b=button(label,()=>selectTab(i));b.classList.toggle('selected',i===tab);nav.append(b);}win.append(nav);
  const body=el('div','dc-body merc-body');win.append(body);
  if(window.TmCloud?.offlineOnly||cloudEconomy()&&restrictedOwner===window.activeCharacterId)body.append(el('p','dc-empty',window.TmCloud.tradeRestrictionMessage));
  else if(tab===3&&cloudEconomy())cloudShopView(body);
  else if(cloudEconomy())cloudMercView(body);
  else if(tab===4)missionView(body);
  else if(!online())body.append(el('div','dc-empty','傭兵團需要登入本機多人伺服器：其他玩家上傳的傭兵、鑽石與傭兵點數都由伺服器保管。'));
  else [boardView,registerView,contractView,shopView][tab](body);
  const status=el('p','dc-notice',notice);status.setAttribute('role','status');win.append(status);
 }
 function selectTab(next){
  tab=next;notice='';armed=null;render();
  if(cloudEconomy()){
   if(tab===3)loadCloudPoints();
   else if(tab===4)loadMercMission();
   else loadCloudBoard();
  }else if(tab<2||tab===4)load();
 }
 function applyCloudContract(result){
  return result?.snapshot?{...result.snapshot,id:result.contractId,playerId:result.playerId,until:Date.parse(result.endsAt),mode:'follow'}:null;
 }
 async function loadCloudBoard(){
  const id=window.activeCharacterId,request=++boardRequest;
  const current=()=>request===boardRequest&&cloudOwner===id&&window.activeCharacterId===id&&cloudEconomy();
  try{
   const result=await window.TmCloud.getMercBoard();
   if(!current())return;
   restrictedOwner=null;
   const ownCard=cloudBoard?.ownCard;
   cloudBoard={...result,ownCard:result.mine?ownCard:null,contracts:(result.contracts||[]).map(applyCloudContract).filter(Boolean)};
   if(result.mine&&win&&tab===1){
    try{
     const saved=await window.TmCloud.getMyMercRegistration();
     if(!current())return;
     cloudBoard.ownCard=saved;
    }catch(error){
     if(!current())return;
     if(error.message==='TM_TRADE_RESTRICTED')throw error;
     const needsSql=error.code==='PGRST202'||error.code==='0A000';
     cloudBoard.ownCardError=needsSql?'雲端人物卡讀取函式需要更新，請執行最新的傭兵登記人物卡 SQL。':
      '無法讀取已登記的人物卡。'+(error.code?'錯誤代碼 '+error.code+'。':'請稍後再試。');
    }
   }
  }catch(error){
   if(current()){
    if(error.message==='TM_TRADE_RESTRICTED'){restrictedOwner=id;cloudBoard=null;notice='';}
    else notice=error.message;
   }
  }
  render();
 }
 function registrationHint(parent,button){
  const error=R.registrationError(window.activeCharacterLevel,window.OwnedInventory?.items);
  button.disabled=busy||!!error;
  parent.append(el('p','merc-meta','須達 40 等並裝備主手武器。每天台灣時間 05:00 登記到期，須重新登記。登記能力由伺服器依基礎素質、穿戴與收藏計算，不含臨時增益、變身、娃娃及武魂。已成立的合約不受影響。'));
  if(error)parent.append(el('p','merc-meta',error));
  parent.append(button);
 }
 function captureSnapshot(){
  const {level,meleeBonus,meleeHitBonus,rangedBonus,rangedHitBonus}=PlayerClassStats.read();
  const equipment=OwnedInventory.snapshot.filter(row=>row.slot).map(
   ({key,slot,enchant,weaponBlessing,attributeScroll,attributeRank})=>({key,slot,enchant,weaponBlessing,attributeScroll,attributeRank}));
  const stats=Object.fromEntries(['str','dex','con','wis','cha','int'].map(key=>[key,window.playerAttributes?.[key]]));
  return {level,maxHp,maxMp,stats,equipment,combat:{ac:NativeCombatRules.armorClass(),meleeBonus,meleeHitBonus,rangedBonus,rangedHitBonus}};
 }
 function mercPortrait(contract){
  const role=CreationRules.classes[contract.role];
  const gender=role?.gender??(Number(contract.gender)===1?1:0);
  const art=role?.selectionArt||role?.art?.[gender]||role?.portraits?.[gender];
  if(!art)return null;
  const image=el('img','merc-portrait');
  image.src='assets/entry/'+art;
  image.alt=contract.role+'立繪';
  image.decoding='async';
  return image;
 }
 function mercStats(contract){
  const list=el('dl','merc-hired-stats');
  const values=[['等級',contract.level],['生命',contract.maxHp],['魔力',contract.maxMp],['防禦',contract.combat?.ac]];
  for(const [label,value] of values){
   const stat=el('div','');
   stat.append(el('dt','',label),el('dd','',Number.isFinite(value)?value.toLocaleString('zh-TW'):'—'));
   list.append(stat);
  }
  return list;
 }
 function registrationCard(snapshot){
  const card=el('article','merc-hired-card');
  const image=mercPortrait(snapshot);
  if(image)card.append(image);
  card.append(el('h3','',snapshot.name),el('p','merc-meta',snapshot.role),mercStats(snapshot));
  const grid=el('div','merc-hired-grid');
  grid.append(card);
  return grid;
 }
 async function cloudAction(action,success){
  if(busy)return;
  const id=window.activeCharacterId;
  busy=true;
  render();
  try{
   await action();
   if(id===window.activeCharacterId){notice=success;await loadCloudBoard();}
  }catch(error){
   if(id===window.activeCharacterId)notice=error.message;
  }finally{
   busy=false;
   render();
  }
 }
 function dismissCloudMercenary(contract){
  if(busy||!confirm('確定提前解散「'+contract.name+'」？已支付的雇用費不退還。'))return;
  const owner=window.activeCharacterId;
  cloudAction(async()=>{
   try{await window.TmCloud.dismissMerc(contract.id);}
   catch(error){
    if(error.code==='PGRST202')throw Error('請先部署傭兵解散 SQL。');
    if(error.message==='TM_MERC_CONTRACT')throw Error('找不到此角色的傭兵合約。');
    throw error;
   }
   if(window.activeCharacterId!==owner||cloudOwner!==owner||!cloudBoard)return;
   boardRequest++;
   if(cloudBoard.contracts.some(row=>row.id===contract.id)){
    cloudBoard.contracts=cloudBoard.contracts.filter(row=>row.id!==contract.id);
    cloudBoard.activeCount=Math.max(0,cloudBoard.activeCount-1);
   }
   const bot=following.get(contract.id);
   if(bot&&IslandMonsters.botList.includes(bot)){NpcSocial.dismiss(bot);IslandMonsters.removeAlly(bot);}
   following.delete(contract.id);
  },'已提前解散，傭兵已離開隊伍。');
 }
 function cloudMercView(body){
  if(tab===4){
   cloudMissionView(body);
   return;
  }
  if(!cloudBoard||cloudOwner!==window.activeCharacterId){body.append(el('p','dc-empty','讀取傭兵資料…'));return;}
  if(tab===2){
   const hired=cloudContracts().filter(k=>k.until>Date.now());
   if(!hired.length)body.append(el('p','merc-meta','目前沒有招募傭兵。'));
   const grid=el('div','merc-hired-grid');
   for(const k of hired){
    const card=el('article','merc-hired-card');
    const image=mercPortrait(k);
    if(image)card.append(image);
    const id=el('p','merc-meta merc-hired-id','玩家 ID '+k.playerId);
    const time=el('p','merc-meta','剩餘 '+fmtTime(k.until-Date.now()));
    time.dataset.mercEnds=String(k.until);
    const dismiss=button('提前解散',()=>dismissCloudMercenary(k));
    dismiss.disabled=busy;
    card.append(el('h3','',k.name),el('p','merc-meta',k.role),mercStats(k),id,time,dismiss);
    grid.append(card);
   }
   if(hired.length)body.append(grid);
   return;
  }
  if(tab===1){
   if(cloudBoard.mine){
    body.append(el('p','merc-meta','已登記傭兵'));
    if(cloudBoard.ownCard)body.append(registrationCard(cloudBoard.ownCard));
    else body.append(el('p','merc-meta',cloudBoard.ownCardError||'讀取已登記的人物卡…'));
   }
   const save=button(cloudBoard.mine?'更新登記資料':'登記目前角色',()=>cloudAction(
    ()=>window.TmCloud.registerMerc(captureSnapshot),'已儲存登記當下的角色資料。'));
   registrationHint(body,save);
   return;
  }
  const card=el('article','dc-product merc-card'),hours=el('select','merc-select'),cost=el('p','merc-cost');
  card.style.maxWidth='420px';
  hours.setAttribute('aria-label','招募時數');
  for(const h of R.hours){const option=el('option','',h+' 小時');option.value=h;hours.append(option);}
  const pending=window.TmCloud.pendingMercHire();
  if(pending){hours.value=pending.hours;hours.disabled=true;}
  const hire=button('招募',()=>{
   if(!pending&&hire.dataset.confirm!==hours.value){
    hire.dataset.confirm=hours.value;hire.textContent='確認招募';return;
   }
   cloudAction(async()=>{await window.TmCloud.hireMerc(Number(hours.value));tab=2;},'招募成功，傭兵分身將跟隨你。');
  });
  const update=()=>{
   hire.dataset.confirm='';
   hire.textContent=pending?'確認上次招募':'招募';
   cost.textContent='合計 '+(R.recruitGoldPerHour*Number(hours.value)).toLocaleString()+' 天幣';
  };
  hire.disabled=busy||(!pending&&(cloudBoard.activeCount>=R.followLimit||!cloudBoard.availableCount));
  hours.onchange=update;update();
  card.append(el('h3','','隨機招募傭兵'),
   el('p','merc-meta','已登記 '+cloudBoard.registeredCount+' 名｜可招募 '+cloudBoard.availableCount+' 名'),
   el('p','merc-meta','目前雇用 '+cloudBoard.activeCount+' / '+R.followLimit+' 名'),
   el('p','merc-meta','每小時 '+R.recruitGoldPerHour.toLocaleString()+' 天幣'),hours,cost,hire);
  body.append(card);
 }
 let missionDay='',nextMissionCheck=0,lastMissionReady=false;
 function missionReady(){
  const id=window.activeCharacterId;
  if(!id||window.gameFlowState!=='playing')return false;
  if(cloudEconomy()){
   return currentJobs().some(job=>job.character_id===id&&Date.parse(job.ends_at)<=Date.now());
  }
  const k=online()?contract():null;
  return (k?.mode==='mission'&&!k.claimed&&k.until<=Date.now())||!!(online()&&me()?.mercJobs?.some(j=>Date.parse(j.ends_at)<=Date.now()));
 }
 function syncMissionDot(){
  const ready=missionReady();
  if(ready===lastMissionReady)return;
  lastMissionReady=ready;
  window.dispatchEvent(new Event('tianmo-merc-mission'));
 }
 function checkMission(){
  if(!cloudEconomy()||busy||!window.activeCharacterId)return;
  if(missionOwner===window.activeCharacterId&&Date.now()<nextMissionCheck)return;
  return loadMercMission(true);
 }
 async function loadMercMission(silent=false){
  const id=window.activeCharacterId,request=++missionLoad;
  try{
   const result=await window.TmCloud.getMercMission();
   if(request!==missionLoad||window.activeCharacterId!==id)return;
   missionOwner=id;missionState=result;missionDay=R?.missionDay?.()||'';nextMissionCheck=Date.now()+30000;syncMissionDot();
  }catch(error){
   if(request!==missionLoad||window.activeCharacterId!==id)return;
   if(!silent)notice=error.message;
  }
  if(!silent||win&&tab===4)render();
 }
 async function runMercMission(action,mission,id,useToken){
  if(busy)return;
  const owner=window.activeCharacterId;
  busy=true;render();
  try{
   const cloud=cloudEconomy();
   let result;
   if(cloud)result=await window.TmCloud.actMercMission(action,mission,id,useToken);
   else{
    const legacy=id&&me()?.mercContract?.id===id;
    const response=await LocalServerClient.act(legacy?action==='claim'?'/api/merc/claim':'/api/merc/dismiss':'/api/merc/mission',{action,id,useToken});
    if(legacy)response.job=response.reward;
    result={...localState(),result:response.job};
    if(action==='claim'&&response.job?.experience&&window.activeCharacterId===owner)OwnedInventory.reward(response.job.experience,[]);
   }
   if(window.activeCharacterId!==owner)return;
   if(cloud){missionLoad++;missionOwner=owner;missionState=result;missionDay=R.missionDay();}autoError='';syncMissionDot();
   if(action==='claim'){
    const text='傭兵任務完成，'+rewardText(result.result)+'。';
    notice=text;
    window.GameChat?.say(text,'system');
    if(window.gameFlowState==='selection'){close();selectionMessage(text);}
   }else notice=action==='start'?'傭兵已出發。':action==='recover'?'已接手原角色的傭兵任務。':'已放棄傭兵任務。';
   return true;
  }catch(error){
   if(window.activeCharacterId===owner){autoError=notice=error.message;if(cloudEconomy())await loadMercMission();}
   return false;
  }finally{busy=false;render();}
 }
 const jobsOf=s=>s?.jobs??(s?.active?[s.active]:[]);
 const missionTokens=()=>(window.OwnedInventory?.items||[]).reduce((n,e)=>n+(e.key===R.missionTokenKey&&!e.slot?e.count:0),0);
 const rewardText=job=>[['experience','經驗'],['gold','金幣'],['points','傭兵點數']].filter(([k])=>job[k]>0)
  .map(([k,name])=>name+' +'+job[k].toLocaleString()).join('、');
 const autoKey=()=> 'tm-merc-auto-v1:'+(cloudEconomy()?'cloud:':'local:')+window.activeCharacterId;
 function autoEnabled(){
  try{return localStorage.getItem(autoKey())==='1';}catch{return false;}
 }
 let autoAfter=0,missionBatch=false,autoError='';
 function currentJobs(){
  return cloudEconomy()?jobsOf(missionOwner===window.activeCharacterId?missionState:null):localState().jobs;
 }
 function localState(){
  const c=me(),legacy=c?.mercContract;
  const roster=window.GameEntry?.characters.filter(Boolean)||[];
  const jobs=roster.flatMap(row=>row.mercJobs||[]);
  if(legacy?.mode==='mission'&&!legacy.claimed)jobs.unshift({...legacy,character_id:c.id,mission:legacy.missionId,ends_at:new Date(legacy.until).toISOString(),...R.missionReward(legacy.level,legacy.hours,legacy.missionId)});
  return {jobs,freeLeft:Math.max(0,R.freeMissions-roster.reduce((sum,row)=>sum+R.freeMissionsUsed(row.mercMissionDaily),0))};
 }
 function stateNow(){return cloudEconomy()?missionOwner===window.activeCharacterId?missionState:null:localState();}
 async function fillMissions(auto=false){
  if(busy||missionBatch)return;
  const owner=window.activeCharacterId,source=autoKey();
  const valid=()=>window.gameFlowState==='playing'&&owner===window.activeCharacterId&&autoKey()===source&&
   !window.TmCloud?.offlineOnly&&(!auto||autoEnabled());
  missionBatch=true;
  try{
   if(auto){
    for(const job of currentJobs()){
     if(!valid())return;
     if(job.character_id===owner&&Date.parse(job.ends_at)<=Date.now()&&!await runMercMission('claim',null,job.id,false))return;
    }
   }
   for(let i=0;i<3&&valid();i++){
    const state=stateNow();
    if(!state||!Array.isArray(state.jobs)||state.jobs.length>=3)return;
    const pending=cloudEconomy()?window.TmCloud.pendingMercMission():null;
    const paid=pending?.useToken??(state.freeLeft<=0);
    if(!pending&&paid&&missionTokens()<1)return;
    if(!await runMercMission('start',pending?.mission||'patrol',null,paid))return;
   }
  }finally{missionBatch=false;render();}
 }
 function autoTick(){
  if(!window.activeCharacterId||window.gameFlowState!=='playing'||window.TmCloud?.offlineOnly||
   (!cloudEconomy()&&!online())||busy||missionBatch||Date.now()<autoAfter||!autoEnabled())return;
  const state=stateNow();
  if(cloudEconomy()&&(!state||missionDay!==R.missionDay())){
   autoAfter=Date.now()+30000;
   loadMercMission(true).then(()=>{if(missionOwner===window.activeCharacterId&&missionDay===R.missionDay())autoAfter=0;});
   return;
  }
  if(!state?.jobs)return;
  const ready=state.jobs.some(j=>j.character_id===window.activeCharacterId&&Date.parse(j.ends_at)<=Date.now());
  if(!ready&&(state.jobs.length>=3||(!state.freeLeft&&!missionTokens())))return;
  autoAfter=Date.now()+60000;
  fillMissions(true).catch(e=>{autoError=e.message;});
 }
 function cloudMissionView(body){
  const state=stateNow();
  if(!state){body.append(el('p','dc-empty','讀取傭兵任務…'));return;}
  const pending=cloudEconomy()?window.TmCloud.pendingMercMission():null;
  const jobs=jobsOf(state),tokens=missionTokens(),slots=3-jobs.length,enabled=autoEnabled();
  body.append(el('p','merc-meta','任務 '+jobs.length+' / 3　｜　今日免費 '+state.freeLeft+' / '+R.freeMissions+'　｜　令牌 '+tokens+' 枚　｜　每日 05:00 重置'),
   el('p','dc-muted','每筆 1 小時，隨機獲得經驗、金幣或傭兵點數其中一種，各有 1/3 機率。'));
  const label=el('label','merc-meta'),toggle=el('input');toggle.type='checkbox';toggle.checked=enabled;
  toggle.onchange=()=>{
   if(toggle.checked&&!confirm('開啟後，本角色在線時會自動領獎並補滿 3 筆。免費用完後每筆消耗 1 枚任務令牌，直到令牌不足或關閉。確定開啟？')){toggle.checked=false;return;}
   try{localStorage.setItem(autoKey(),toggle.checked?'1':'0');}catch{toggle.checked=enabled;notice='無法儲存自動接取設定。';render();return;}
   autoAfter=0;autoError='';render();autoTick();
  };
  label.append(toggle,' 自動領獎並補滿 3 筆（免費用完後每筆扣 1 枚令牌）');
  const actions=el('div','merc-mission-actions');
  if(Array.isArray(state.jobs)){
   const amount=Math.min(slots,state.freeLeft+tokens);
   const paid=pending?.useToken??state.freeLeft===0;
   const one=button(pending?'確認上次接取':paid?'接取 1 筆（令牌 ×1）':'免費接取 1 筆',
    ()=>runMercMission('start',pending?.mission||'patrol',null,paid));
   one.disabled=busy||missionBatch||!slots||(!pending&&!amount);
   actions.append(one);
   if(amount>1&&!pending){
    const cost=Math.max(0,amount-state.freeLeft);
    const all=button('一次接取 '+amount+' 筆'+(cost?'（令牌 ×'+cost+'）':''),()=>fillMissions());
    all.disabled=busy||missionBatch;actions.append(all);
   }
   body.append(label,actions);
   if(enabled&&autoError)body.append(el('p','dc-muted',autoError));
   if(!pending&&slots&&!amount)body.append(el('p','dc-muted','今日免費次數已用完，等待補充任務令牌或每日重置。'));
  }else body.append(el('p','dc-muted','任務系統更新中，原有任務仍可領獎。'));
  const grid=el('div','dc-products merc-grid merc-missions');
  for(const job of jobs){
   const card=el('article','dc-product merc-card');grid.append(card);
   const mission=R.missions.find(m=>m.id===job.mission);
   card.append(el('h3','',job.slot?'傭兵任務 '+job.slot:mission?.name||'傭兵任務'),el('p','merc-meta',rewardText(job)));
   if(job.character_id!==window.activeCharacterId){
    const characters=window.GameEntry?.characters;
    if(cloudEconomy()&&Array.isArray(characters)&&!characters.some(row=>row?.id===job.character_id)){
     const recover=button('接手傭兵任務',()=>runMercMission('recover',null,job.id,false));
     recover.disabled=busy;card.append(recover);
    }else card.append(el('p','merc-meta','請切回派遣角色處理。'));
    continue;
   }
   const remaining=Date.parse(job.ends_at)-Date.now();
   const claim=button(remaining>0?'剩餘 '+fmtTime(remaining):'領取獎勵',()=>runMercMission('claim',null,job.id,false));
   claim.disabled=busy||remaining>0;claim.dataset.missionClaim=job.ends_at;
   const abandon=button('放棄',()=>{
    if(abandon.dataset.confirm!=='yes'){abandon.dataset.confirm='yes';abandon.textContent='確認放棄';return;}
    runMercMission('abandon',null,job.id,false);
   });
   abandon.disabled=busy;card.append(claim,abandon);
  }
  body.append(grid);
 }
 async function loadCloudPoints(){
  const token=generation,id=window.activeCharacterId;
  try{
   const points=await window.TmCloud.getMercShopPoints();
   if(token!==generation||id!==window.activeCharacterId||busy)return;
   cloudPoints=points;
  }catch(error){
   if(token!==generation||id!==window.activeCharacterId)return;
   notice=error.message;
  }
  render();
 }
 // 點數商店的道具格：一排 4 個，窄畫面一排 2 個。
 function shopItem(grid,{image,name,cost,note,action}){
  const card=el('article','dc-product merc-card'),art=el('img');art.alt='';art.src=image;
  card.append(art,el('h3','',name),el('span','dc-price','⚔ '+cost+' 點'));
  if(note)card.append(el('p','merc-meta',note));
  card.append(action);grid.append(card);
  return card;
 }
 function cloudShopView(body){
  const pending=window.TmCloud.pendingMercTicket(),bar=el('div','merc-shop-bar'),grid=el('div','dc-products merc-grid merc-shop-grid');
  bar.append(el('strong','',cloudPoints===null?'讀取雲端點數…':'雲端傭兵點數 '+cloudPoints.toLocaleString()));
  if(!window.TmCloud.economyEnabled){
   const recover=button('領取先前入帳的抽獎卷',()=>redeemCloudTicket(true));
   recover.disabled=busy||pending;
   bar.append(recover);
  }
  const buy=button(pending?'確認上次兌換':'兌換',()=>redeemCloudTicket());
  buy.disabled=busy||(!pending&&(cloudPoints??0)<300);
  shopItem(grid,{image:'assets/interface/items/diamond-raffle.webp',name:'鑽石抽獎卷 ×1',cost:300,action:buy});
  if(window.MonsterCards){
   const cost=MonsterCards.limits.removerCost,get=button('兌換',buyCardRemover);
   get.disabled=busy||!MonsterCards.ready||(cloudPoints??0)<cost;
   shopItem(grid,{image:MonsterCardsUI.removerIcon,name:'卡片移除道具 ×1',cost,note:MonsterCards.ready?'目前持有 '+MonsterCards.removers+' 個':'後台尚未開放',action:get})
    .title='移除裝備上的 1 張卡片，可指定要移除哪張，卡片會回到卡片冊。';
  }
  body.append(bar,grid);
 }
 async function buyCardRemover(){
  if(busy)return;
  const token=generation,id=window.activeCharacterId;
  busy=true;render();
  try{
   const result=await MonsterCards.buyRemover();
   if(token===generation&&id===window.activeCharacterId){if(Number.isFinite(result.points))cloudPoints=result.points;notice='已兌換卡片移除道具 ×1。';}
  }catch(error){if(token===generation&&id===window.activeCharacterId)notice=error.message;}
  finally{busy=false;render();}
 }
 async function redeemCloudTicket(recover=false){
  if(busy)return;
  const token=generation,id=window.activeCharacterId;
  busy=true;
  render();
  try{
   const result=await (recover?window.TmCloud.deliverMercTicketsToBag():window.TmCloud.redeemMercTicket());
   if(token===generation&&id===window.activeCharacterId){
    if(Number.isFinite(result.points))cloudPoints=result.points;
    notice=result.delivered?'鑽石抽獎卷 ×'+result.delivered+' 已送入背包。':recover?'目前沒有待領取的雲端抽獎卷。':window.TmCloud.economyEnabled?'鑽石抽獎卷 ×1 已入帳。':'已確認先前兌換，請查看背包。';
   }
  }catch(error){
   if(token===generation&&id===window.activeCharacterId)notice=error.message;
  }finally{
   busy=false;
   render();
  }
 }
 function boardView(body){
  body.append(el('p','dc-muted','雇用費用由你支付鑽石，傭兵公會抽 '+Math.round(R.feeRate*100)+'% 手續費。跟隨：傭兵跟著你打怪；任務：完成後領取隨機獎勵。'));
  if(!board){body.append(el('div','dc-empty','載入中…'));return;}
  const k=contract(),active=k&&(k.mode==='follow'?k.until>Date.now():!k.claimed);
  if(active)body.append(el('div','dc-empty','你已經雇用了 '+k.name+'，合約結束或解約後才能再雇用。'));
  if(!board.length){body.append(el('div','dc-empty','目前沒有其他玩家登記傭兵。'));return;}
  const grid=el('div','dc-products merc-grid merc-board-grid');
  for(const m of board){
   const card=el('article','dc-product merc-card');card.append(el('h3','','匿名傭兵'),el('p','merc-meta','被雇用 '+m.hires+' 次'),el('span','dc-price','💎 '+m.price+' / 小時'));
   const hours=el('select','merc-select');hours.setAttribute('aria-label','雇用時數');for(const h of R.hours){const o=el('option','',h+' 小時');o.value=h;hours.append(o);}
   const cost=el('p','merc-cost'),go=button('雇用',()=>{const h=+hours.value,total=m.price*h;if(armed!==m.id){armed=m.id;go.textContent='確認支付 💎'+total;return;}armed=null;run('/api/merc/hire',{mercId:m.id,hours:h,mode:'follow'},'已雇用 '+m.name+'。');});
   const sync=()=>{const h=+hours.value;cost.textContent='合計 💎 '+(m.price*h)+'｜傭兵本人得點數 +'+R.points(h);armed=null;go.textContent='雇用';};hours.onchange=sync;sync();
   go.disabled=busy||active;card.append(hours,cost,go);grid.append(card);
  }
  body.append(grid);
 }
 function registerView(body){
  const c=me();if(!c)return;
  body.append(el('p','dc-muted','把目前角色的資料（職業、等級、HP、武器）上傳到傭兵公告板。被雇用時由 AI 操控你的角色分身，你不用在線；雇主付的鑽石（扣除 '+Math.round(R.feeRate*100)+'% 手續費）和公會發的傭兵點數會直接進你的角色，信件會通知你。'));
  const box=el('div','merc-register');
  box.append(el('p','merc-meta','目前角色：'+c.name+'｜'+c.role+'｜Lv.'+(window.activeCharacterLevel||c.level||1)));
  if(mine)box.append(registrationCard(mine));
  if(mine)box.append(el('p','merc-meta','已登記：每小時 💎 '+mine.price+'｜等級 '+mine.level+'｜被雇用 '+mine.hires+' 次'),...(mine.busyUntil?[el('p','merc-meta','目前被雇用中（合約到 '+new Date(mine.busyUntil).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})+'），期間不會出現在公告板，也不能撤下。')]:[]));else if(board)box.append(el('p','merc-meta','尚未登記傭兵。'));
  const price=el('input','merc-input');price.type='number';price.min=R.priceMin;price.max=R.priceMax;price.value=mine?.price||R.suggestPrice(window.activeCharacterLevel||1);price.setAttribute('aria-label','每小時鑽石價格');
  const row=el('label','merc-price-row');row.append('每小時價格 💎 ',price);box.append(row);
  box.append(el('p','merc-meta','傭兵點數：1 小時 +'+R.points(1)+'、2 小時 +'+R.points(2)+'、4 小時 +'+R.points(4)+'、8 小時 +'+R.points(8)));
  const up=button(mine?'更新資料與價格':'上傳成為傭兵',()=>{
   const p=Math.round(+price.value);
   if(!(p>=R.priceMin&&p<=R.priceMax)){notice='價格要在 '+R.priceMin+'～'+R.priceMax+' 鑽石之間。';render();return;}
   const {meleeBonus,meleeHitBonus,rangedBonus,rangedHitBonus}=PlayerClassStats.read();
   const combat={ac:NativeCombatRules.armorClass(),meleeBonus,meleeHitBonus,rangedBonus,rangedHitBonus};
   run('/api/merc/register',{price:p,combat},'已上傳目前角色資料到傭兵公告板。',true);
  });
  registrationHint(box,up);
  if(mine){const off=button('撤下傭兵',()=>run('/api/merc/withdraw',{},'已從公告板撤下。',true));off.disabled=busy||!!mine.busyUntil;box.append(off);}
  body.append(box);
 }
 function contractView(body){
  const k=contract(),now=Date.now();
  if(!k){body.append(el('div','dc-empty','目前沒有雇用傭兵，到「傭兵公告板」挑一位吧。'));return;}
  const box=el('div','merc-register'),mission=R.missions.find(m=>m.id===k.missionId);
  if(k.mode==='follow'){
   const image=mercPortrait(k);
   if(image)box.append(image);
  }
  box.append(el('h3','',k.name+'｜'+k.role+'｜Lv.'+k.level),el('p','merc-meta',k.mode==='follow'?'跟隨打怪':'任務：'+(mission?.name||'')+(mission?'（'+mission.note+'）':'')),el('p','merc-meta','雇用 '+k.hours+' 小時，支付 '+(k.mode==='mission'&&k.cost===0?'傭兵任務令牌 ×1':'💎 '+k.cost)));
  if(k.mode==='follow'){box.append(mercStats(k),el('p','merc-meta',k.until>now?'剩餘 '+fmtTime(k.until-now):'合約已到期'));const end=button('提前解散',()=>{if(confirm('確定提前解散「'+k.name+'」？已支付的雇用費不退還。'))run('/api/merc/dismiss',{},'已解約，傭兵離開了。');});end.disabled=busy||k.until<=now;box.append(end);}
  else{
   const reward=R.missionReward(k.level,k.hours,k.missionId),done=k.until<=now,bar=el('div','merc-bar'),fill=el('span');fill.style.width=Math.min(100,Math.round((now-k.start)/(k.until-k.start)*100))+'%';bar.append(fill);
   box.append(bar,el('p','merc-meta',done?'任務完成！':'剩餘 '+fmtTime(k.until-now)),el('p','merc-meta','獎勵：經驗 +'+reward.experience.toLocaleString()+'、金幣 +'+reward.gold.toLocaleString()));
   const claim=button('領取獎勵',claimReward);claim.disabled=busy||!done;box.append(claim);
   const end=button('放棄任務',()=>run('/api/merc/dismiss',{},'已放棄任務。'));end.disabled=busy;box.append(end);
  }
  body.append(box);
 }
 function missionView(body){
  if(!online()){body.append(el('p','dc-muted','登入多人伺服器後即可接取任務。'));return;}
  cloudMissionView(body);
 }
 function shopView(body){
  const c=me();body.append(el('p','dc-muted','傭兵點數由傭兵公會發放：你的角色登記成傭兵並被雇用就會得到，雇用時間越長點數越多。'));
  const grid=el('div','dc-products merc-grid merc-shop-grid');
  for(const s of R.shop){const item=itemOf(s.key),card=el('article','dc-product merc-card'),img=el('img','merc-item-icon');img.alt='';if(item?.icon)img.src=item.icon;
   const buy=button('兌換',()=>run('/api/merc/shop',{itemId:s.id},'已兌換 '+(item?.name||s.key)+' × '+s.count+'。'));buy.disabled=busy||(c?.mercPoints||0)<s.cost;
   card.append(img,el('h3','',(item?.name||s.key)+' × '+s.count),el('span','dc-price','⚔ '+s.cost+' 點'),buy);grid.append(card);}
  body.append(grid);
 }
 async function load(){if(!online()||window.gameFlowState!=='playing')return;const token=generation;try{const r=await LocalServerClient.call('/api/merc/board');if(win&&token===generation){board=r.board;mine=r.mine;render();}}catch(e){if(win&&token===generation){notice=e.message;board=[];render();}}}
 async function run(route,data,ok,reload=false){if(busy||!online())return;busy=true;render();try{await LocalServerClient.act(route,data);notice=ok;}catch(e){notice=e.message;}finally{busy=false;}reopen();if(reload||tab===0||tab===4)load();}
 // act() 會重新安裝存檔並重進遊戲，視窗要重新掛回畫面
 function reopen(){if(window.gameFlowState!=='playing'){close();return;}if(!win||!document.body.contains(win)){win=null;open(tab,true);}else render();}
 async function claimReward(){if(busy)return;busy=true;render();try{const r=await LocalServerClient.act('/api/merc/claim',{});const reward=r.reward||{experience:0,gold:0};if(reward.experience&&window.OwnedInventory)OwnedInventory.reward(reward.experience,[]);notice='任務完成：經驗 +'+reward.experience.toLocaleString()+'、金幣 +'+reward.gold.toLocaleString()+'。';window.GameChat?.say('傭兵任務完成，獲得經驗 '+reward.experience.toLocaleString()+'、金幣 '+reward.gold.toLocaleString()+'。','system');}catch(e){notice=e.message;}finally{busy=false;}reopen();}
 function open(startTab=0,keepNotice=false){if(window.gameFlowState!=='playing')return;tab=startTab;if(!keepNotice)notice='';generation++;armed=null;
  if(!win){win=el('section','diamond-commerce mercenary-window');win.setAttribute('role','dialog');win.setAttribute('aria-label','傭兵團');document.querySelector('.game').append(win);}
  cloudPoints=null;render();win.querySelector('.dc-close')?.focus();if(tab===3&&cloudEconomy())loadCloudPoints();else if(tab===4&&cloudEconomy())loadMercMission();else if(cloudEconomy())loadCloudBoard();else if(tab<2||tab===4)load();}
 // ---- 跟隨型傭兵：照合約生成／維持／到期離開 ----
 function landing(){for(let i=0;i<40;i++){const r=2+Math.floor(Math.random()*3),a=Math.random()*Math.PI*2,x=Math.round(worldX+Math.cos(a)*r),y=Math.round(worldY+Math.sin(a)*r);if(TeleportScrolls.canLand(x,y)&&!IslandMonsters.occupied(x,y))return [x,y];}return null;}
 // 2026-11-18 使用者：合約到期通知雇主（跳提示＋系統訊息）；每份合約只通知一次（記在瀏覽器），離線期間到期的話下次上線通知
 function notifyExpired(k){if(!k?.id||k.until>Date.now()||k.claimed)return;const key='lineage-merc-notified:'+k.id;try{if(localStorage.getItem(key))return;localStorage.setItem(key,'1');}catch{}
  const text=k.mode==='mission'?'傭兵任務完成：'+k.name+' 的「'+(R.missions.find(m=>m.id===k.missionId)?.name||'任務')+'」，請到 傭兵團 → 我的傭兵 領取獎勵。':'傭兵合約到期：'+k.name+' 向你道別後離開了，可以到傭兵團雇用新的傭兵。';
  if(typeof toast==='function')toast(text);window.GameChat?.say(text,'system');}
 function tick(){
  autoTick();
  syncMissionDot();
  const owner=cloudEconomy()?window.activeCharacterId:null;
  if(owner!==cloudOwner){cloudOwner=owner;cloudBoard=null;restrictedOwner=null;nextBoardCheck=0;}
  if(owner&&!document.hidden&&Date.now()>=nextBoardCheck&&(nextBoardCheck===0||(win&&tab<3)||following.size)){
   nextBoardCheck=Date.now()+90000;loadCloudBoard();
  }
  if(win&&tab===2&&cloudEconomy()){
   for(const time of win.querySelectorAll('[data-merc-ends]')){
    const remaining=Number(time.dataset.mercEnds)-Date.now();
    if(remaining<=0){render();break;}
    time.textContent='剩餘 '+fmtTime(remaining);
   }
  }else if(win&&(tab===2||tab===4&&contract()?.mode==='mission'))render();
  for(const claim of win?.querySelectorAll('[data-mission-claim]')||[]){
   const remaining=Date.parse(claim.dataset.missionClaim)-Date.now();
   claim.textContent=remaining>0?'剩餘 '+fmtTime(remaining):'領取獎勵';
   claim.disabled=busy||remaining>0;
  }
  const contracts=window.TmCloud?.offlineOnly?[]:cloudEconomy()?cloudContracts():[contract()].filter(Boolean);
  if(window.gameFlowState!=='playing'||!window.FakePlayers?.hireBot||!window.NpcSocial?.adopt){following.clear();return;}
  for(const k of contracts)notifyExpired(k);
  const active=window.Colosseum?.inside?[]:contracts.filter(k=>k.mode==='follow'&&k.until>Date.now()); // 競技場內不可帶傭兵，離場後自動回來
  for(const [id,bot] of following){
   if(active.some(k=>k.id===id)&&IslandMonsters.botList.includes(bot))continue;
   if(IslandMonsters.botList.includes(bot)){NpcSocial.dismiss(bot);IslandMonsters.removeAlly(bot);}
   following.delete(id);
   if(cloudEconomy()&&contracts.some(k=>k.id===id&&k.until<=Date.now()))loadCloudBoard();
  }
  for(const k of active){
   let bot=following.get(k.id)||IslandMonsters.botList.find(b=>b.fp?.merc===k.id);
   if(!bot){
    const spot=landing();if(!spot)continue;
    bot=FakePlayers.hireBot(k,spot[0],spot[1]);if(!bot)continue;
    IslandMonsters.playEffect(169,bot.x,bot.y,movementTime());
    window.GameChat?.say('傭兵 '+k.name+' 報到，接下來 '+fmtTime(k.until-Date.now())+'跟著你行動。','system');
   }
   following.set(k.id,bot);
   if(!bot.fp.hidden&&!bot.fp.vanish&&!NpcSocial.party.includes(bot))NpcSocial.adopt(bot);
  }
 }
 const style=document.createElement('style');style.textContent='.dc-merc-points{color:#f0c674;margin-left:14px}.merc-body{overflow:auto}.merc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.merc-card{min-height:0;gap:8px}.merc-mission-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;width:100%}.merc-mission-actions button{max-width:100%;white-space:normal}.merc-card h3{margin:0;color:#f3dfa6}.merc-meta{margin:0;color:#cbb88a;font-size:14px}.merc-select,.merc-input{width:100%;min-height:36px;background:#122431;color:#eee1b8;border:1px solid #8a8c6c;box-sizing:border-box}.merc-cost{margin:0;color:#99dffc;font-size:13px}.merc-register{display:flex;flex-direction:column;gap:10px;max-width:520px}.merc-price-row{display:flex;align-items:center;gap:8px;white-space:nowrap}.merc-bar{height:12px;background:#0b1116;border:1px solid #68522e;border-radius:6px;overflow:hidden}.merc-bar span{display:block;height:100%;background:linear-gradient(90deg,#b8862f,#f0c674)}.merc-item-icon{width:40px;height:40px;object-fit:contain;image-rendering:pixelated}@media (max-width:700px){.merc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dc-merc-points{margin-left:8px}}';
 style.textContent+=`
  .mercenary-window .merc-body{container-type:inline-size}
 .merc-hired-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:12px}
 .merc-hired-card{min-width:0;padding:10px 12px 14px;text-align:center;border:1px solid #796037;border-radius:8px;background:linear-gradient(#171e21,#100f0e)}
 .merc-portrait{display:block;width:100%;height:clamp(105px,22dvh,210px);object-fit:contain;object-position:center bottom}
 .merc-hired-card h3{margin:8px 0 4px;color:#f3dfa6}
 .merc-hired-card p{margin:4px 0}
 .merc-hired-id{overflow-wrap:anywhere}
 .merc-hired-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;margin:8px 0;padding:6px 0;border-block:1px solid #59462b;text-align:center;font-size:13px}
 .merc-hired-stats dt{color:#bda580}
 .merc-hired-stats dd{margin:2px 0 0;color:#f3dfa6;font-weight:600;font-variant-numeric:tabular-nums}
  .mercenary-window :is(.merc-board-grid,.merc-shop-grid){display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}
  :is(.merc-board-grid,.merc-shop-grid) .merc-card{min-width:0}
  .merc-shop-grid .merc-card{padding:14px 8px}
  .merc-shop-grid .merc-card>img{width:64px;height:64px;image-rendering:auto}
  .merc-shop-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;margin-bottom:12px;color:#f0c674}
  .merc-board-grid .dc-button{max-width:100%;white-space:normal}
  @container (max-width:640px){
   .mercenary-window :is(.merc-board-grid,.merc-shop-grid){grid-template-columns:repeat(2,minmax(0,1fr))}
  }
 `;
 document.head.append(style);
 setInterval(tick,1500);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&win){e.preventDefault();close();}});
 return {open,close,tick,checkMission,get missions(){return currentJobs().filter(j=>j.character_id===window.activeCharacterId);},get missionReady(){return missionReady();},get contract(){return contract();}};
})();window.Mercenary=Mercenary;
