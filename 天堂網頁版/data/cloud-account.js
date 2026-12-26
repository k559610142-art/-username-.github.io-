// 正式帳號與四格角色名冊。雲端只接受創角資料，遊戲經濟由後續伺服器 API 管理。
const TmCloud=(()=>{
 const config=window.TIANMO_CLOUD_CONFIG||{};
 const enabled=config.enabled===true;
 if(!enabled)return {enabled:false};
 const SDK='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js';
 const prevSave=CharacterStore.save,prevLogout=GameEntry.logout||logoutLocally;
 const empty=()=>[null,null,null,null];
 const identity=({id,name,role,gender,stats})=>({id,name,role,gender,stats:Object.fromEntries(CreationRules.keys.map(k=>[k,stats[k]]))});
 const rosterOf=characters=>characters.map(c=>c?identity(c):null);
 const accountKey=()=> 'cloud-v2:'+user.id;
 const message=(selector,text)=>{const node=document.querySelector(selector);if(node)node.textContent=text;};
 const say=text=>message('#login-message',text);
 const selectionMessage=text=>message('#selection-message',text);
 const emailOf=input=>String(input||'').trim().toLowerCase();
 const validEmail=email=>email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
 const validPassword=password=>typeof password==='string'&&password.length>=8&&new TextEncoder().encode(password).length<=72;
 let sdkLoad,user=null,revision=0,acknowledged='',pending=null,saving=null,inFlight=null,timer=null,authBusy=false,recoveryOpen=false;
 let offlineOnly=false;
 const offlineOnlyMessage='此帳號已由系統永久停用網路功能，目前只能使用這台裝置的單機存檔。';
 const progressEnabled=config.progressEnabled===true;
 const checkpointEnabled=progressEnabled&&config.checkpointEnabled===true;
 const assetsEnabled=config.assetsSyncEnabled===true;
 let assetBaseline=null;
 let settlingMercMission=false;
 const mercMissionRewards=new Map();
 const mercAssetDebits=new Map();
 let verifiedVitalStamp=null;
 let assetFlight=null;
 const progressQueue=new Set();
 let progressTimer=null,progressFlight=null,enterSyncing=false;

 function sdk(){
  if(!/^https:\/\/[^/?#]+\/?$/.test(config.url||'')||!/^sb_publishable_[\w-]+$/.test(config.key||'')){
   return Promise.reject(Error('雲端登入設定尚未完成。'));
  }
  sdkLoad??=new Promise((resolve,reject)=>{
   if(window.supabase?.createClient){resolve();return;}
   const script=document.createElement('script');script.src=SDK;
   script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('登入元件載入失敗，請稍後再試。'));};
   document.head.append(script);
  }).then(()=>{
   const storageKey='tianmo-cloud-auth';
   const memory=new Map();
   const storage={
    getItem:key=>key===storageKey+'-code-verifier'?localStorage.getItem(key):memory.get(key)??null,
    setItem:(key,value)=>{if(key===storageKey+'-code-verifier')localStorage.setItem(key,value);else memory.set(key,value);},
    removeItem:key=>{if(key===storageKey+'-code-verifier')localStorage.removeItem(key);else memory.delete(key);}
   };
   return window.supabase.createClient(config.url,config.key,{auth:{storageKey,storage,persistSession:true,flowType:'pkce',autoRefreshToken:true,detectSessionInUrl:false}});
  })
    .catch(error=>{sdkLoad=null;throw error;});
  return sdkLoad;
 }
 function enterOfflineOnly(){
  if(offlineOnly)return;
  offlineOnly=true;window.MonsterCards?.resetLedger();
  user=null;pending=null;assetBaseline=null;progressQueue.clear();
  clearTimeout(timer);clearTimeout(progressTimer);progressTimer=null;
  message('.selection-bottom small',offlineOnlyMessage);
  window.Mercenary?.close();
  window.DiamondCommerce?.close();
  window.LocalServerClient?.closeLiveConnection?.();
  if(window.gameFlowState==='playing')window.toast?.(offlineOnlyMessage);
  else selectionMessage(offlineOnlyMessage);
 }
 async function rpc(name,args){
  const actor=user;
  const {data,error}=await (await sdk()).rpc(name,args);
  if(actor&&user===actor&&(error?.message==='TM_ACCOUNT_OFFLINE_ONLY'||data?.error==='TM_ACCOUNT_OFFLINE_ONLY')){
   enterOfflineOnly();
   throw Error('TM_ACCOUNT_OFFLINE_ONLY');
  }
  if(error)throw error;
  return data;
 }
 const tradeRestrictionMessage='此帳號已標記異常，鑽石交易與傭兵系統已永久停用。';
 const myTradeAccess=()=>rpc('tm_my_trade_access',{});
 function starter(character){
  const v=CreationRules.vitals(character.role,character.stats);
  return {...character,level:1,experience:0,inventory:starterInventory(character.role),hp:v.hp,mp:v.mp,
   ...(character.role==='油傘女'?{oilParasolKit:true}:{})};
 }
 function checkpointOf(character){
  const values=['mapId','x','y','hp','mp','maxHp','maxMp'];
  if(!character||!values.every(key=>Number.isSafeInteger(character[key])&&character[key]>=0))return null;
  const {level,maxHp,maxMp}=character.vitalGrowth||{};
  return {
   ...Object.fromEntries(values.map(key=>[key,character[key]])),
   vitalGrowth:Number.isInteger(level)?{level,maxHp,maxMp}:null,
   statAllocations:(character.statAllocations||[]).map(({key,level})=>({key,level})),
   elixirStats:(character.elixirStats||[]).map(({key,level})=>({key,level}))
  };
 }
 const checkpointStamp=character=>JSON.stringify(checkpointOf(character));
 function install(state){
  const key=accountKey(),roster=state?.characters;
  if(!Array.isArray(roster)||roster.length!==4||!Number.isSafeInteger(state.revision)||state.revision<0||
     roster.some(c=>c!==null&&(!c?.id||!c.name||!c.stats)))throw Error('TM_ROSTER_INCOMPLETE');
  let cached=empty(),warehouse=[];
  try{cached=CharacterStore.load(key);warehouse=CharacterStore.warehouse(key);}catch{}
  if(state.revision===0&&!roster.some(Boolean)&&cached.some(Boolean))throw Error('TM_ROSTER_INCOMPLETE');
  const characters=roster.map(c=>{
   if(!c)return null;
   const match=cached.find(row=>row?.id===c.id);
   return match?{...match,...c}:starter(c);
  });
  const saved=prevSave(key,characters,warehouse);
  revision=state.revision;
  acknowledged=JSON.stringify(rosterOf(saved));
  if(entryAccount===key){
   entryCharacters=saved;
   if(window.gameFlowState==='selection'){entrySelectedSlot=-1;updateEntrySelection();}
  }
 }
 CharacterStore.save=function(account,characters,warehouse,checkIn){
  const result=prevSave(account,characters,warehouse,checkIn);
  if(user&&account===accountKey()){
   const roster=rosterOf(result),serialized=JSON.stringify(roster);
   if(serialized!==(pending?.serialized??saving?.serialized??acknowledged)){
    pending={roster,serialized};
    clearTimeout(timer);
    timer=setTimeout(()=>flush().catch(()=>{}),0);
   }
   if(progressEnabled){
    for(const character of result){
     if(character&&(PlayerProgression.initialExperience(character)!==character.cloudProgress?.experience||
        checkpointEnabled&&checkpointStamp(character)!==(character.cloudProgress?.checkpointStamp??'null')))
      progressQueue.add(character.id);
    }
    if(progressQueue.size&&progressTimer===null){
     progressTimer=setTimeout(()=>{progressTimer=null;flush().catch(()=>{});},15000);
    }
   }
  }
  return result;
 };
 async function flush(){
  if(settlingMercMission)return;
  await flushRoster();
  if(user&&checkpointEnabled&&entryAccount===accountKey()&&window.gameFlowState==='playing'){
   const active=CharacterStore.load(accountKey()).find(row=>row?.id===window.activeCharacterId);
   const proof=vitalAssetProof(active,checkpointOf(active));
   if(proof&&proof.stamp!==verifiedVitalStamp)progressQueue.add(active.id);
  }
  await flushProgress();
  await flushAssets();
 }
 const assetKeys=id=>({
  cards:'lineage-web-transform-cards-v1:'+id,
  tdj:'lineage-web-tdj-systems-v1:'+id
 });
 const linkedSkills=new Set();
 function readAssets(row,account){
  const keys=assetKeys(row.id);
  // Per-character extension in the existing versioned asset snapshot.
  // Keep it separate from local TDJ data and account-wide collections.
  const tdj=JSON.parse(localStorage.getItem(keys.tdj)||'null');
  const dailyQuests=window.DailyQuests?.currentDaily(row.daily);
  const skills=row.skills;
  let syncSkills=false;
  if(Array.isArray(skills?.ids)){
   syncSkills=linkedSkills.has(account+':'+row.id)||!!(skills.element||skills.resets);
   if(!syncSkills&&skills.ids.length){
    const automatic=DBGameRules.automaticSkills(row.role,row.level||1).ids;
    syncSkills=skills.ids.some(id=>!automatic.includes(id));
   }
  }
  return {
   inventory:row.inventory||[],diamonds:row.diamonds||0,collection:row.collection||[],
   cards:JSON.parse(localStorage.getItem(keys.cards)||'null'),
   tdj:dailyQuests||row.monsterCards?{...tdj,...(dailyQuests?{dailyQuests}:{}),...(row.monsterCards?{monsterCards:row.monsterCards}:{})}:tdj,bossEnchant:row.bossEnchant||null,
   ...(syncSkills?{skills}:{}),
  };
 }
 function accountAssets(key,rows=CharacterStore.load(key)){
  const collection=window.AccountCollections.collection(rows);
  return {characters:Object.fromEntries(rows.filter(Boolean).map(row=>[row.id,{...readAssets(row,key),collection}])),
   warehouse:CharacterStore.warehouse(key)};
 }
 function vitalAssetProof(character,checkpoint){
  if(!user||!assetsEnabled||!assetBaseline||!checkpoint||window.gameFlowState!=='playing'||
   entryAccount!==accountKey()||character.id!==window.activeCharacterId||
   checkpoint.maxHp!==maxHp||checkpoint.maxMp!==maxMp)return null;
  const key=accountKey(),revision=Number(localStorage.getItem('lineage-cloud-assets-revision:'+key));
  if(!Number.isSafeInteger(revision)||revision<1)return null;
  const saved=JSON.parse(assetBaseline).characters[character.id];
  const current=readAssets(character,key);
  // Quest counters do not affect max HP/MP. Compare only gameplay assets.
  for(const asset of [saved,current]){
   if(asset?.tdj?.dailyQuests||asset?.tdj?.monsterCards){
    asset.tdj={...asset.tdj};
    delete asset.tdj.dailyQuests;
    delete asset.tdj.monsterCards; // 卡片冊裡未鑲嵌的卡不影響 HP／MP
    if(!Object.keys(asset.tdj).length)asset.tdj=null;
   }
  }
  const fields=['inventory','collection','tdj'];
  if(!saved||fields.some(field=>JSON.stringify(saved[field])!==JSON.stringify(current[field])))return null;
  return {revision,stamp:JSON.stringify([key,character.id,revision,checkpoint,character.experience])};
 }
 let lastGiftCheck=0, lastGiftAccount='', giftWarehouseLock=null;
 async function syncLiveGmWarehouse(key,revisionKey){
  const characterId=window.activeCharacterId,previous=localStorage.getItem(revisionKey);
  const inventory=window.OwnedInventory;
  if(previous===null||entryAccount!==key||window.gameFlowState!=='playing'||inventory?.owner!==characterId)return;
  const now=Date.now();
  if(lastGiftAccount===key&&now-lastGiftCheck<90000)return;
  lastGiftCheck=now;lastGiftAccount=key;
  const warehouse=inventory.warehouse;
  giftWarehouseLock=characterId;
  try{
   const result=await rpc('tm_sync_live_gm_warehouse',{p_character_id:characterId,p_revision:Number(previous),p_warehouse:warehouse});
   if(!result||!user||accountKey()!==key||inventory.owner!==characterId)return;
   if(inventory.validateWarehouse(result.warehouse))throw Error('雲端倉庫資料有誤。');
   const saved=prevSave(key,CharacterStore.load(key),result.warehouse);
   if(entryAccount===key)entryCharacters=saved;
   inventory.installCloudWarehouse(result.warehouse);
   localStorage.setItem(revisionKey,String(result.revision));
   if(assetBaseline!==null){
    const acknowledged=JSON.parse(assetBaseline);
    acknowledged.warehouse=CharacterStore.warehouse(key);
    assetBaseline=JSON.stringify(acknowledged);
   }
   window.dispatchEvent(new Event('tianmo-gm-warehouse-delivered'));
   window.GameChat?.say('GM 禮物已送達帳號倉庫。','system');
  }catch(error){
   if(error.code!=='PGRST202')throw error;
  }finally{giftWarehouseLock=null;}
 }
 async function syncAssets(force){
  const key=accountKey(),revisionKey='lineage-cloud-assets-revision:'+key;
  await syncLiveGmWarehouse(key,revisionKey);
  if(!user||accountKey()!==key)return;
  const payload=accountAssets(key);
  if(revision===0&&!Object.keys(payload.characters).length&&!payload.warehouse.length)return;
  const sent=JSON.stringify(payload);
  if(!force&&assetBaseline===sent)return;
  const previous=localStorage.getItem(revisionKey);
  const data=await rpc('tm_sync_beta_account_assets',{p_revision:previous===null?null:Number(previous),p_snapshot:payload});
  if(!user||accountKey()!==key)return;
  const rows=CharacterStore.load(key),latest=accountAssets(key,rows);
  const changed=JSON.stringify(latest)!==sent;
  const restoredArchive=Object.entries(data.snapshot.characters).some(([id,remote])=>{
   const local=payload.characters[id];
   return local&&((!local.cards&&remote.cards)||(!local.tdj&&remote.tdj)||(!local.collection.length&&remote.collection?.length));
  });
  const restore=data.conflict===true||(!changed&&(force||restoredArchive));
  for(const [id,asset] of Object.entries(data.snapshot.characters))
   if(asset.skills)linkedSkills.add(key+':'+id);
  if(data.conflict&&applyLiveStackCredits(key,revisionKey,data))return;
  if(restore){
   const remote=data.snapshot;
   if(data.conflict)localStorage.setItem('lineage-cloud-account-assets-backup:'+key,JSON.stringify(latest));
   let dailyDirty=false;
   const saved=prevSave(key,rows.map(row=>{
    if(!row||!Object.hasOwn(remote.characters,row.id))return row;
    const asset=remote.characters[row.id];
    const cloudDaily=asset.tdj?.dailyQuests;
    const daily=window.DailyQuests?.mergeDaily(row.daily,cloudDaily)??row.daily;
    if(daily&&JSON.stringify(daily)!==JSON.stringify(cloudDaily)&&window.DailyQuests?.currentDaily(daily))dailyDirty=true;
    return {...row,daily,inventory:asset.inventory,diamonds:asset.diamonds,collection:asset.collection,bossEnchant:asset.bossEnchant,monsterCards:asset.tdj?.monsterCards??row.monsterCards,
     ...(asset.skills?{skills:asset.skills}:{})};
   }),remote.warehouse);
   for(const row of saved){
    if(!row||!Object.hasOwn(remote.characters,row.id))continue;
    const asset=remote.characters[row.id];
    for(const [field,storageKey] of Object.entries(assetKeys(row.id))){
     if(field==='tdj'&&(asset.tdj?.dailyQuests||asset.tdj?.monsterCards)){
      const {dailyQuests,monsterCards,...systems}=asset.tdj;
      if(Object.keys(systems).length)localStorage.setItem(storageKey,JSON.stringify(systems));
      else localStorage.removeItem(storageKey);
      continue;
     }
     if(asset[field]===null)localStorage.removeItem(storageKey);
     else localStorage.setItem(storageKey,JSON.stringify(asset[field]));
    }
    window.TransformCards?.invalidateSavedState(row.id);
    window.TdjSystems?.invalidateSavedState(row.id);
   }
   assetBaseline=dailyDirty?null:JSON.stringify(accountAssets(key,saved));
   const shared=window.AccountCollections.reconcile(saved,key);
   prevSave(key,shared,remote.warehouse);
   if(shared.some(Boolean))window.AccountCollections.finishRestore(key);
   if(entryAccount===key){
    entryCharacters=shared;
    if(data.conflict&&window.gameFlowState==='playing'){
     window.DiamondCommerce?.close();
     entrySelectedSlot=saved.findIndex(row=>row?.id===window.activeCharacterId);
     setEntryScreen('selection');
     updateEntrySelection();
     selectionMessage('已讀取另一個裝置同步的裝備、背包、倉庫或技能。');
    }
   }
  }else assetBaseline=sent;
  localStorage.setItem(revisionKey,String(data.revision));
 }
 function canonicalAsset(value){
  if(Array.isArray(value))return value.map(canonicalAsset);
  if(!value||typeof value!=='object')return value;
  return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonicalAsset(value[key])]));
 }
 function applyLiveStackCredits(key,revisionKey,data){
  const activeId=window.activeCharacterId,inventory=window.OwnedInventory;
  if(!assetBaseline||window.gameFlowState!=='playing'||entryAccount!==key||inventory?.owner!==activeId)return false;
  const previous=JSON.parse(assetBaseline),after=data.snapshot;
  const keys=['etcitem:40308','etcitem:990105'];
  const debitKey=key+':'+activeId,debit=mercAssetDebits.get(debitKey);
  if(debit&&!keys.includes(debit.item))keys.push(debit.item);
  const isStack=(row,item)=>row.key===item&&!row.slot;
  const total=(bag,item)=>bag.filter(row=>isStack(row,item)).reduce((sum,row)=>sum+row.count,0);
  const equivalent=(a,b)=>JSON.stringify(canonicalAsset(a))===JSON.stringify(canonicalAsset(b));
  const withoutCredits=snapshot=>({...snapshot,characters:Object.fromEntries(
   Object.entries(snapshot.characters).map(([id,entry])=>[id,{...entry,
    inventory:entry.inventory.filter(row=>!keys.some(item=>isStack(row,item)))
   }])
  )});
  if(!equivalent(withoutCredits(previous),withoutCredits(after)))return false;
  const rows=CharacterStore.load(key),bags=new Map();
  for(const [id,entry] of Object.entries(after.characters)){
   const oldBag=previous.characters[id].inventory,newBag=entry.inventory;
   const increases=keys.map(item=>[item,total(newBag,item)-total(oldBag,item)]);
   if(increases.some(([item,count])=>count<0&&!(id===activeId&&debit?.item===item&&count>=-debit.count)))return false;
   if(!increases.some(([,count])=>count!==0)){
    if(!equivalent(oldBag,newBag))return false;
    continue;
   }
   const row=rows.find(character=>character?.id===id);
   if(!row)return false;
   const localBag=id===activeId?inventory.snapshot:structuredClone(row.inventory||[]);
   if(equivalent(localBag,oldBag)){bags.set(id,newBag);continue;}
   for(const [item,count] of increases){
    const ok=count>0?DBGameRules.addItem(localBag,item,count):count<0?DBGameRules.takeItem(localBag,item,-count):true;
    if(!ok)return true; // Retry this known mercenary delta after the local bag can accept it.
   }
   bags.set(id,localBag);
  }
  if(!bags.size)return false;
  if(bags.has(activeId)&&!inventory.applyChange(bags.get(activeId),{skipAutoSell:true}))return true;
  const updated=CharacterStore.load(key).map(row=>row&&row.id!==activeId&&bags.has(row.id)?{...row,inventory:bags.get(row.id)}:row);
  entryCharacters=prevSave(key,updated);
  localStorage.setItem(revisionKey,String(data.revision));
  assetBaseline=JSON.stringify(after);
  if(debit)mercAssetDebits.delete(debitKey);
  return true;
 }
 let shopPetDebit=false;
 async function flushAssets(force=false){
  if(shopPetDebit)return;
  if(!assetsEnabled||!user)return;
  if(assetFlight){await assetFlight;return flushAssets(force);}
  assetFlight=syncAssets(force);
  try{await assetFlight;}finally{assetFlight=null;}
 }
 async function flushRoster(){
  if(inFlight){await inFlight;if(pending)return flushRoster();return;}
  if(!user||!pending)return;
  const send=pending;
  pending=null;saving=send;
  inFlight=(async()=>{
   try{
    revision=Number(await rpc('tm_save_roster',{p_revision:revision,p_characters:send.roster}));
    acknowledged=send.serialized;
    selectionMessage('角色名冊已同步。');
   }catch(error){
    if(!user)throw error;
    pending??=send;
    if(String(error.message).includes('TM_CONFLICT')){
     const latest=await rpc('tm_load_roster');
     install(latest);
     pending=null;
     selectionMessage('另一個裝置已更新角色名冊，已載入最新資料。');
     return;
    }
    selectionMessage('角色名冊尚未同步，請確認網路後重試。');
    throw error;
   }
  })();
  try{await inFlight;}finally{inFlight=null;saving=null;}
  if(pending)return flushRoster();
 }
 async function syncCharacterProgress(id){
  const key=accountKey(),character=CharacterStore.load(key).find(row=>row?.id===id);
  if(!character)return;
  const sent=PlayerProgression.initialExperience(character);
  const sentCheckpoint=checkpointEnabled?checkpointOf(character):null;
  const proof=vitalAssetProof(character,sentCheckpoint);
  const remote=await rpc(checkpointEnabled?'tm_sync_character_checkpoint':'tm_sync_experience',{
   p_character_id:id,p_experience:sent,p_revision:character.cloudProgress?.revision??null,
   ...(checkpointEnabled?{p_checkpoint:proof?{...sentCheckpoint,vitalsAssetRevision:proof.revision}:sentCheckpoint}:{})
  });
  if(!user||accountKey()!==key)return;
  if(remote.error==='TM_CHARACTER_DISABLED'||remote.error==='TM_FORMAT'){
   if(window.gameFlowState==='playing'&&window.activeCharacterId===id){
    window.DiamondCommerce?.close();
    window.Mercenary?.close();
    entrySelectedSlot=entryCharacters.findIndex(row=>row?.id===id);
    setEntryScreen('selection');
    updateEntrySelection();
   }
   if(entryCharacters[entrySelectedSlot]?.id===id){
    selectionMessage(remote.error==='TM_CHARACTER_DISABLED'?'此角色已停用，請聯絡 GM。':'本次角色存檔未通過驗證，請聯絡 GM。');
    if(enterSyncing)throw Error(remote.error);
   }
   return;
  }
  if(!Number.isSafeInteger(remote.experience)||!Number.isSafeInteger(remote.revision)||
   remote.experience<0||remote.experience>PlayerProgression.maxExperience||remote.revision<0)
   throw Error('雲端經驗資料有誤。');
  if(proof)verifiedVitalStamp=proof.stamp;
  const current=CharacterStore.load(key),slot=current.findIndex(row=>row?.id===id);
  if(slot<0)return;
  const latest=PlayerProgression.initialExperience(current[slot]);
  const checkpointChanged=checkpointEnabled&&checkpointStamp(current[slot])!==JSON.stringify(sentCheckpoint);
  const cloudCheckpoint=checkpointEnabled?checkpointOf(remote.checkpoint):null;
  const active=entryAccount===key&&window.gameFlowState==='playing'&&window.activeCharacterId===id;
  const missionKey=key+':'+id,reward=mercMissionRewards.get(missionKey);
  const oldProgress=character.cloudProgress;
  const liveReward=active&&remote.conflict&&reward>0&&oldProgress&&remote.revision===oldProgress.revision+1&&
   remote.experience===Math.min(PlayerProgression.maxExperience,oldProgress.experience+reward)&&
   (!checkpointEnabled||JSON.stringify(cloudCheckpoint)===(oldProgress.checkpointStamp??'null'));
  if(reward)mercMissionRewards.delete(missionKey);
  if(liveReward){
   const delta=remote.experience-oldProgress.experience;
   window.activeCharacterExperience=Math.max(0,Math.min(PlayerProgression.maxExperience,window.activeCharacterExperience+delta));
   window.activeCharacterLevel=PlayerProgression.levelFor(window.activeCharacterExperience);
   PlayerGrowth.advance(window.activeCharacterLevel);
   current[slot].cloudProgress={experience:remote.experience,revision:remote.revision,
    ...(checkpointEnabled?{checkpointStamp:JSON.stringify(cloudCheckpoint)}:{})};
   entryCharacters=current;
   const skills=DBGameRules.automaticSkills(job,window.activeCharacterLevel,OwnedInventory.skills);
   if(!OwnedInventory.applyChange(OwnedInventory.snapshot,{skills,skipAutoSell:true}))saveActiveCharacter();
   return;
  }
  const experience=!remote.conflict&&latest!==sent?latest:remote.experience;
  current[slot]={
   ...current[slot],...(remote.conflict||!checkpointChanged?cloudCheckpoint:null),
   experience,experienceCurveVersion:PlayerProgression.experienceCurveVersion,
   level:PlayerProgression.levelFor(experience),cloudProgress:{experience:remote.experience,revision:remote.revision,
    ...(checkpointEnabled?{checkpointStamp:JSON.stringify(cloudCheckpoint)}:{})}
  };
  const saved=prevSave(key,current);
  if(remote.conflict)progressQueue.delete(id);
  else if(experience!==remote.experience||checkpointChanged)progressQueue.add(id);
  if(entryAccount===key){
   entryCharacters=saved;
   if(active&&remote.conflict){
    window.DiamondCommerce?.close();
    entrySelectedSlot=slot;
    setEntryScreen('selection');
   }
   if(window.gameFlowState==='selection'){
    updateEntrySelection();
    if(remote.conflict)selectionMessage('角色進度已在其他裝置更新，已讀取雲端存檔。');
   }
  }
 }
 async function flushProgress(){
  if(!progressEnabled||!user)return;
  if(progressFlight){await progressFlight;if(progressQueue.size)return flushProgress();return;}
  clearTimeout(progressTimer);progressTimer=null;
  progressFlight=(async()=>{
   for(const id of [...progressQueue]){
    progressQueue.delete(id);
    try{await syncCharacterProgress(id);}
    catch(error){if(!['TM_CHARACTER_DISABLED','TM_FORMAT'].includes(error.message))progressQueue.add(id);throw error;}
   }
  })();
  try{await progressFlight;}finally{
   progressFlight=null;
   if(progressQueue.size&&progressTimer===null&&user){
    progressTimer=setTimeout(()=>{progressTimer=null;flush().catch(()=>{});},10000);
   }
  }
 }
 function enterAfterSync(){
  if(offlineOnly)return enter();
  if(pending||inFlight||progressEnabled||assetsEnabled||config.economyEnabled===true){
   if(enterSyncing)return false;
   const slot=entrySelectedSlot,id=entryCharacters[slot]?.id;
   if(!id)return false;
   if(progressEnabled)progressQueue.add(id);
   enterSyncing=true;
   selectionMessage('正在同步角色資料…');
   rpc('tm_character_access',{p_character_id:id}).then(allowed=>{
    if(!allowed)throw Error('TM_CHARACTER_DISABLED');
    return flush();
   }).then(()=>assetsEnabled?rpc('tm_collect_gm_warehouse',{p_character_id:id}):null).then(()=>flushAssets(true)).then(()=>config.economyEnabled===true?loadGachaEconomy(id):null).then(()=>window.MonsterCards?.load(id)).then(()=>{
    if(window.gameFlowState==='selection'&&entrySelectedSlot===slot&&entryCharacters[slot]?.id===id){
     if(config.economyEnabled===true){
      window.TransformCards?.invalidateSavedState(id);
      window.TdjSystems?.invalidateSavedState(id);
     }
     enter();
     syncPresence();
    }
   }).catch(error=>{
    selectionMessage(offlineOnly?offlineOnlyMessage:error.message==='TM_CHARACTER_DISABLED'?'此角色已停用，請聯絡 GM。':error.message==='TM_FORMAT'?'本次角色存檔未通過驗證，請聯絡 GM。':'無法同步角色資料，請確認網路後重試。');
   })
    .finally(()=>{enterSyncing=false;});
   return false;
  }
  const entered=enter();
  syncPresence();
  return entered;
 }
 async function login(email,password){
  if(authBusy||recoveryOpen)return false;
  email=emailOf(email);
  if(!validEmail(email)||!password){say('請填寫有效的電子郵件與密碼。');return false;}
  authBusy=true;say('登入中…');
  try{
   const {data,error}=await (await sdk()).auth.signInWithPassword({email,password});
   if(error)throw error;
   await openAccount(data.user,email);
   return true;
  }catch(error){
   user=null;
   if(sdkLoad)await sdkLoad.then(client=>client.auth.signOut({scope:'local'})).catch(()=>{});
   say(error.message==='TM_ROSTER_INCOMPLETE'?'角色清單讀取不完整，已保留原存檔。請稍後重新登入。':
    error.message==='TM_NO_LOCAL_ROSTER'?'此帳號目前僅能單機遊玩，這台裝置沒有角色存檔。請使用原裝置。':
    error.code==='PGRST202'?'已驗證帳號，但雲端角色同步功能尚未安裝完整。':
    /not confirmed/i.test(error.message)?'請先到信箱完成驗證。':/invalid.*(credentials|login)/i.test(error.message)?'電子郵件或密碼錯誤。':'無法登入，請確認信箱已驗證、網路可用後重試。');
   return false;
  }finally{authBusy=false;}
 }
 async function openAccount(account,email){
  if(!account?.email_confirmed_at)throw Error('請先到信箱完成驗證。');
  offlineOnly=false;
  message('.selection-bottom small',cloudSelectionMessage);
  user=account;
  const key=accountKey();
  function openLocalSave(){
   enterOfflineOnly();
   if(!CharacterStore.load(key).some(Boolean))throw Error('TM_NO_LOCAL_ROSTER');
   if(!enterLoginAccount(key))throw Error('無法讀取這台裝置的單機存檔。');
   selectionMessage(offlineOnlyMessage);
  }
  try{
   try{install(await rpc('tm_load_roster'));}
   catch(error){
    if(user!==account||error.message!=='TM_ROSTER_INCOMPLETE')throw error;
    await new Promise(resolve=>setTimeout(resolve,500));
    if(user!==account)throw error;
    install(await rpc('tm_load_roster'));
   }
   if(progressEnabled){
    for(const character of CharacterStore.load(accountKey()))if(character)progressQueue.add(character.id);
    await flushProgress();
   }
   if(assetsEnabled)await flushAssets(true);
   if(document.querySelector('#login-remember')?.checked){try{localStorage.setItem(rememberedLoginAccountKey,email);}catch{}}
   if(!enterLoginAccount(accountKey()))throw Error('無法開啟角色名冊。');
  }catch(error){
   if(offlineOnly&&error.message==='TM_ACCOUNT_OFFLINE_ONLY'){openLocalSave();return;}
   user=null;
   progressQueue.clear();
   assetBaseline=null;
   clearTimeout(progressTimer);progressTimer=null;
   throw error;
  }
 }
 const presenceSession=crypto.randomUUID();
 let presenceCharacter=null,presenceAt=0,presenceFlight=null,reportDefense=true;
 function syncPresence(leaving=false){
  if(presenceFlight)return leaving?presenceFlight.then(()=>syncPresence(true)):presenceFlight;
  if(!user)return Promise.resolve();
  const id=!leaving&&!offlineOnly&&window.gameFlowState==='playing'?window.activeCharacterId:null;
  const previous=presenceCharacter;
  if(id===previous&&(!id||Date.now()-presenceAt<60000))return Promise.resolve();
  presenceCharacter=id;
  presenceAt=Date.now();
  presenceFlight=(async()=>{
   if(previous&&previous!==id)await rpc('tm_update_player_presence',{p_character:previous,p_session:presenceSession,p_online:false}).catch(()=>{});
   if(id){
    const args={p_character:id,p_session:presenceSession,p_online:true};
    if(reportDefense&&window.NativeCombatRules?.defense){
     try{
      const {ac,mr,reduction,magicReduction}=NativeCombatRules.defense();
      if([ac,mr,reduction,magicReduction].every(Number.isFinite))args.p_defense={ac,mr,reduction,magicReduction};
     }catch{/* 角色初始化中仍須回報連線。 */}
    }
    await rpc('tm_update_player_presence',args).catch(async error=>{
     if(args.p_defense&&error.code==='PGRST202'){
      reportDefense=false;delete args.p_defense;
      await rpc('tm_update_player_presence',args).catch(()=>{});
     }
    });
   }
  })().finally(()=>{presenceFlight=null;});
  return presenceFlight;
 }
 async function logout(){
  if(offlineOnly){offlineOnly=false;return prevLogout();}
  if(!user)return prevLogout();
  if(authBusy)return;
  authBusy=true;
  try{
   if((progressEnabled||assetsEnabled)&&window.gameFlowState==='playing')saveActiveCharacter();
   await flush();
   await syncPresence(true);
   const {error}=await (await sdk()).auth.signOut({scope:'local'});
   if(error)throw error;
   user=null;revision=0;acknowledged='';progressQueue.clear();mercAssetDebits.clear();assetBaseline=null;
   return prevLogout();
  }catch{window.toast?.('操作未完成，請確認網路後再登出。');}
  finally{authBusy=false;}
 }
 function css(){
  if(document.querySelector('#tm-cloud-css'))return;
  const s=document.createElement('style');s.id='tm-cloud-css';s.textContent=`
  .tm-gm-marquee{position:absolute;z-index:80;top:calc(var(--ui-top,12px) + 8px);left:50%;transform:translateX(-50%);display:flex;align-items:stretch;box-sizing:border-box;width:min(680px,calc(100% - 24px));max-width:90%;overflow:hidden;pointer-events:none;border:1px solid #ad8b4e;border-radius:6px;background:#1b1711f2;color:#ffebae;box-shadow:0 4px 14px #0009;font-size:clamp(13px,1.45vw,17px)}
  .tm-gm-marquee-label{flex:none;padding:6px 9px;background:#5d411a;color:#ffe6a2}
  .tm-gm-marquee-track{flex:1;min-width:0;overflow:hidden;padding:6px 0}
  .tm-gm-marquee-text{display:block;width:max-content;white-space:nowrap;padding:0 9px}
  .tm-gm-marquee-static .tm-gm-marquee-text{width:auto;white-space:normal;overflow-wrap:anywhere}
  .tm-cloud-mask{position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:rgba(0,0,0,.62);padding:16px}
  .tm-cloud-box{width:min(360px,100%);max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;padding:16px 18px;background:linear-gradient(#26221c,#15130f);border:1px solid #9b8150;border-radius:6px;color:#efe1bd;box-shadow:0 10px 40px #000a;font-size:14px}
  .tm-cloud-box h2{margin:0 0 10px;font-size:17px;text-align:center;color:#f4d991;letter-spacing:2px}
  .tm-cloud-box label{display:block;margin:8px 0 3px;color:#d9c79a;font-size:13px}
  .tm-cloud-row{position:relative}
  .tm-cloud-box input{width:100%;box-sizing:border-box;padding:8px 36px 8px 9px;background:#0e0d0b;border:1px solid #6d5a36;border-radius:3px;color:#fff3d4;font-size:15px}
  .tm-cloud-eye{position:absolute;right:4px;top:50%;transform:translateY(-50%);width:28px;height:28px;padding:3px;border:0;background:none;cursor:pointer;opacity:.8}
  .tm-cloud-eye[aria-pressed=true]{opacity:1;filter:drop-shadow(0 0 3px #f4d991)}
  .tm-cloud-note{margin:4px 0 0;color:#a99a78;font-size:12px;line-height:1.5}
  .tm-cloud-msg{min-height:20px;margin:10px 0 0;color:#ffb38a;font-size:13px;line-height:1.5}
  .tm-cloud-msg.ok{color:#9be3a8}
  .tm-cloud-hint{margin:10px 0 0;padding:10px;background:#0e0d0b;border:1px dashed #9b8150;border-radius:3px;color:#fff3d4;font-size:16px;word-break:break-all}
  .tm-cloud-btns{display:flex;gap:8px;margin-top:12px}
  .tm-cloud-btns button{flex:1;min-height:36px;border:1px solid #9b8150;border-radius:3px;background:linear-gradient(#4a3d26,#2a2216);color:#f0dcae;font-size:14px;cursor:pointer}
  .tm-cloud-btns button.primary{background:linear-gradient(#8a6a2c,#5a4119);color:#fff6dc}
  .tm-cloud-btns button:disabled{opacity:.5;cursor:default}
  .tm-cloud-links{display:flex;gap:8px;justify-content:center;margin-top:6px}
  .tm-cloud-links button{background:none;border:0;color:#e8cf8e;text-decoration:underline;font-size:13px;cursor:pointer;padding:4px}
  .login-video-mode .tm-cloud-links{display:none}`;
  document.head.append(s);
 }
 const EYE='<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true"><path d="M12 5C6.5 5 2.7 9.4 1.5 12c1.2 2.6 5 7 10.5 7s9.3-4.4 10.5-7C21.3 9.4 17.5 5 12 5zm0 11.5A4.5 4.5 0 1 1 12 7.5a4.5 4.5 0 0 1 0 9zm0-2.3a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z" fill="#d8c79a"/></svg>';
 function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
 function field(box,label,attrs,{eye=false,note=''}={}){
  const l=el('label','',label),row=el('div','tm-cloud-row'),input=el('input');Object.assign(input,attrs);input.id='tm-'+attrs.name;l.htmlFor=input.id;
  input.autocapitalize='none';input.spellcheck=false;input.setAttribute('autocorrect','off');row.append(input);
  if(eye){const b=el('button','tm-cloud-eye');b.type='button';b.innerHTML=EYE;b.setAttribute('aria-label','顯示密碼');b.setAttribute('aria-pressed','false');b.onclick=()=>{const show=input.type==='password';input.type=show?'text':'password';b.setAttribute('aria-pressed',String(show));b.setAttribute('aria-label',show?'隱藏密碼':'顯示密碼');};row.append(b);}
  box.append(l,row);if(note)box.append(el('p','tm-cloud-note',note));return input;
 }
 function dialog(title,onClose=()=>{}){
  css();document.querySelector('.tm-cloud-mask')?.remove();
  const mask=el('div','tm-cloud-mask'),form=el('form','tm-cloud-box');form.setAttribute('role','dialog');form.setAttribute('aria-modal','true');form.setAttribute('aria-label',title);form.noValidate=true;
  const close=()=>{if(authBusy)return;document.removeEventListener('keydown',esc);mask.remove();onClose();};
  function esc(e){if(e.key==='Escape')close();}
  form.append(el('h2','',title));mask.append(form);mask.addEventListener('pointerdown',e=>{if(e.target===mask)close();});
  document.addEventListener('keydown',esc);
  document.body.append(mask);return {form,close};
 }
 function buttons(form,list){const row=el('div','tm-cloud-btns');for(const [label,fn,primary]of list){const b=el('button',primary?'primary':'',label);b.type=primary?'submit':'button';if(!primary)b.onclick=fn;row.append(b);}form.append(row);return row;}

 function authForm(form,msg,action){
  form.onsubmit=async event=>{
   event.preventDefault();
   if(authBusy)return;
   authBusy=true;
   const controls=[...form.querySelectorAll('input, button')];
   controls.forEach(control=>{control.disabled=true;});
   msg.className='tm-cloud-msg';
   try{
    const text=await action();
    if(text){msg.className='tm-cloud-msg ok';msg.textContent=text;}
   }catch(error){msg.textContent=error.message||'操作失敗，請稍後再試。';}
   finally{authBusy=false;controls.forEach(control=>{control.disabled=false;});}
  };
 }
 function emailField(form){
  const input=field(form,'電子郵件',{name:'email',type:'email',autocomplete:'email',maxLength:254});
  const email=emailOf(document.querySelector('#login-account')?.value);
  if(validEmail(email))input.value=email;
  return input;
 }
 function passwordFields(form){
  const password=field(form,'新密碼',{name:'new-password',type:'password',autocomplete:'new-password',maxLength:72},{eye:true,note:'至少 8 個字，最多 72 個 UTF-8 位元組。'});
  const confirm=field(form,'再次輸入新密碼',{name:'confirm-password',type:'password',autocomplete:'new-password',maxLength:72},{eye:true});
  return ()=>{
   if(!validPassword(password.value))throw Error('密碼長度不符。');
   if(password.value!==confirm.value)throw Error('兩次輸入的密碼不一樣。');
   return password.value;
  };
 }
 const landing=purpose=>(config.siteUrl||location.origin+location.pathname)+'?tm_email='+purpose;
 function signupError(error){
  const messages={
   user_already_exists:'這個電子郵件已經註冊，請直接登入或使用忘記密碼。',
   email_exists:'這個電子郵件已經註冊，請直接登入或使用忘記密碼。',
   email_address_invalid:'電子郵件格式不符，請輸入可收信的信箱。',
   email_address_not_authorized:'目前的寄信服務無法寄信到這個地址。',
   weak_password:'密碼不符合安全要求，請換一組較長的密碼。',
   over_email_send_rate_limit:'寄信太頻繁，請稍後再試。',
   over_request_rate_limit:'註冊操作太頻繁，請稍後再試。',
   signup_disabled:'伺服器目前暫停註冊。'
  };
  if(messages[error.code])return messages[error.code];
  const code=/^[a-z0-9_]{1,60}$/.test(error.code||'')?error.code:null;
  return code?'註冊未完成（'+code+'）。':'連線或註冊未完成，請確認網路後再試。';
 }
 function openRegister(){
  if(authBusy||document.querySelector('.tm-cloud-mask'))return false;
  const {form,close}=dialog('註冊帳號'),email=emailField(form),password=passwordFields(form),msg=el('p','tm-cloud-msg');
  form.append(msg);buttons(form,[['關閉',close],['建立帳號',null,true]]);
  authForm(form,msg,async()=>{
   const address=emailOf(email.value);
   if(!validEmail(address))throw Error('請輸入可收信的電子郵件。');
   const client=await sdk();
   const {data,error}=await client.auth.signUp({email:address,password:password(),options:{emailRedirectTo:landing('signup')}});
   if(error)throw Error(signupError(error));
   document.querySelector('#login-account').value=address;
   if(data.session){
    try{await openAccount(data.user,address);}
    catch{
     await client.auth.signOut({scope:'local'}).catch(()=>{});
     throw Error('帳號已建立，但角色名冊未能開啟。請關閉視窗後重新登入。');
    }
    setTimeout(close,0);
    return;
   }
   return '若可註冊，驗證信會寄到這個信箱。點信中連結完成驗證後即可登入。';
  });
  email.focus();return true;
 }
 function openForgot(){
  if(authBusy||document.querySelector('.tm-cloud-mask'))return false;
  const {form,close}=dialog('忘記密碼'),email=emailField(form),msg=el('p','tm-cloud-msg');
  form.append(msg);buttons(form,[['關閉',close],['寄出重設連結',null,true]]);
  authForm(form,msg,async()=>{
   const address=emailOf(email.value);
   if(!validEmail(address))throw Error('請輸入註冊時使用的電子郵件。');
   const {error}=await (await sdk()).auth.resetPasswordForEmail(address,{redirectTo:landing('recovery')});
   if(error)throw Error('暫時無法寄出重設信，請稍後再試。');
   return '若信箱已註冊，將會收到密碼重設連結。';
  });
  email.focus();return true;
 }
 function handleEmailLink(){
  const url=new URL(location.href),params=new URLSearchParams(url.hash.slice(1));
  const token=params.get('token_hash'),type=params.get('type');
  const code=url.searchParams.get('code'),purpose=url.searchParams.get('tm_email');
  const tokenLink=token&&['email','recovery'].includes(type);
  const codeLink=code&&['signup','recovery'].includes(purpose);
  if(!tokenLink&&!codeLink)return;
  url.searchParams.delete('code');url.searchParams.delete('tm_email');
  history.replaceState(history.state,'',url.pathname+url.search);
  const reset=tokenLink?type==='recovery':purpose==='recovery';
  let verified=false,complete=false;
  recoveryOpen=true;
  const {form,close}=dialog(reset?'重設密碼':'驗證電子郵件',()=>{
   recoveryOpen=false;
   if(verified&&!complete)sdk().then(client=>client.auth.signOut({scope:'local'})).catch(()=>{});
  });
  const password=reset?passwordFields(form):null,msg=el('p','tm-cloud-msg');
  form.append(msg);buttons(form,[['關閉',close],[reset?'儲存新密碼':'確認驗證',null,true]]);
  authForm(form,msg,async()=>{
   if(complete)return '操作已完成，請關閉視窗後登入。';
   const nextPassword=password?.();
   const client=await sdk();
   if(!verified){
    const {error}=tokenLink?await client.auth.verifyOtp({token_hash:token,type}):await client.auth.exchangeCodeForSession(code);
    if(error)throw Error('連結已失效，請重新寄送。');
    verified=true;
   }
   if(reset){
    const {error}=await client.auth.updateUser({password:nextPassword});
    if(error)throw Error('無法儲存新密碼。請更換密碼或重新寄送連結。');
   }
   const {error}=await client.auth.signOut({scope:'local'});
   if(error)throw Error('無法結束認證，請稍後再試。');
   complete=true;
   return reset?'密碼已更新，請關閉視窗並以新密碼登入。':'信箱已驗證，請關閉視窗後登入。';
  });
 }
 const signedInCharacter=()=>!!user&&window.gameFlowState==='playing'&&!!window.activeCharacterId;
 function gmInboxRpc(name,args={}){
  if(!signedInCharacter()||offlineOnly)throw Error('請登入雲端帳號後查看信件。');
  return rpc(name,args);
 }
 const getGMInbox=()=>gmInboxRpc('tm_get_gm_inbox');
 let legacyInbox=false;
 async function getGMInboxSummary(){
  if(!legacyInbox){
   try{return await gmInboxRpc('tm_gm_inbox_summary');}
   catch(error){
    if(error?.code!=='PGRST202')throw error;
    legacyInbox=true;
   }
  }
  return getGMInbox();
 }
 const deleteGMInboxMessage=id=>gmInboxRpc('tm_delete_gm_inbox_message',{p_request_id:id});
 function getAccountCheckIn(){
  if(!signedInCharacter()||offlineOnly)throw Error('請登入雲端帳號後簽到。');
  return rpc('tm_get_account_check_in');
 }
 let gmMailClaimOwner=null;
 async function collectEquipment(uid,key){
  try{
   const result=await applyCloudBagReward(({p_character_id,p_assets_revision})=>rpc('tm_collect_equipment',{
    p_character_id,p_revision:p_assets_revision,p_uid:uid,p_key:key
   }));
   if(!result.collectionKey||!signedInCharacter())return false;
   window.refreshEquipmentCollection?.();
   toast('已加入圖鑑，消耗 1 件。');
   return true;
  }catch(error){
   // 伺服器尚未安裝 tianmo-collection-guard.sql：回傳 null，由背包改用本機開圖再同步。
   if(error.code==='PGRST202')return null;
   toast(({TM_COLLECTION_SYNC:'背包已變更，請重新同步。',TM_COLLECTION_ITEM:'這件裝備無法開圖。',TM_COLLECTION_DUPLICATE:'已加入圖鑑。'})[error.message]||'開圖未確認，請重新同步背包。');
   return false;
  }
 }
 async function applyCloudBagReward(receive,commit=(result,apply)=>apply()){
  if(!assetsEnabled||!signedInCharacter()||offlineOnly||gmMailClaimOwner)throw Error('目前無法領取，請確認雲端角色已同步。');
  const account=accountKey(),character=window.activeCharacterId;
  const current=()=>user&&accountKey()===account&&signedInCharacter()&&window.activeCharacterId===character;
  const revisionKey='lineage-cloud-assets-revision:'+account;
  gmMailClaimOwner=character;
  try{
   if(!saveActiveCharacter())throw Error('請先同步背包後再領取。');
   await flushAssets();
   while(assetFlight)await assetFlight;
   if(!current())throw Error('角色已變更，請重新開啟領取視窗。');
   const run=async()=>{
    const result=await receive({p_character_id:character,p_assets_revision:Number(localStorage.getItem(revisionKey))||null});
    if(result.alreadyClaimed||result.granted===false||!current())return result;
    if(Array.isArray(result.inventory)&&!commit(result,()=>OwnedInventory.applyChange(result.inventory,{skipAutoSell:true,gmMailClaim:true,...(result.collectionKey?{collection:[...new Set([...OwnedInventory.collection,result.collectionKey])]}:{})})))
     throw Error('背包已在雲端更新，請重新進入角色同步。');
    if(Number.isSafeInteger(result.diamonds)){
     const entries=CharacterStore.load(account).map(row=>row?.id===character?{...row,diamonds:result.diamonds}:row);
     const saved=prevSave(account,entries);
     if(entryAccount===account)entryCharacters=saved;
    }else if(!Array.isArray(result.inventory))
     throw Error('道具已存入雲端背包，請重新進入角色同步。');
    localStorage.setItem(revisionKey,String(result.assetsRevision));
    if(assetBaseline){
     const acknowledged=JSON.parse(assetBaseline);
     if(Number.isSafeInteger(result.diamonds))acknowledged.characters[character].diamonds=result.diamonds;
     if(Array.isArray(result.inventory))acknowledged.characters[character].inventory=result.inventory;
     if(result.petRecords)for(const asset of Object.values(acknowledged.characters))
      if(asset.tdj)asset.tdj.pets={...asset.tdj.pets,...result.petRecords};
     if(result.collectionKey)for(const asset of Object.values(acknowledged.characters))
      asset.collection=[...new Set([...asset.collection,result.collectionKey])];
     assetBaseline=JSON.stringify(acknowledged);
    }
    if(Number.isSafeInteger(result.diamonds))notifyDiamondWalletChanged(character);
    return result;
   };
   assetFlight=run();
   try{return await assetFlight;}finally{assetFlight=null;}
  }finally{gmMailClaimOwner=null;}
 }

 // 怪物卡片及卡片移除道具由後台保管（tools/supabase/tianmo-monster-cards.sql）。
 async function monsterCards(action,data={},characterId=window.activeCharacterId){
  if(!user||offlineOnly||!characterId)throw Error('請登入雲端帳號。');
  const actor=user,result=await rpc('tm_monster_cards',{p_character_id:characterId,p_action:action,p_data:data});
  if(user!==actor||window.gameFlowState==='playing'&&window.activeCharacterId!==characterId)throw Error('角色已變更。');
  return result;
 }
 async function exchange(action,data={}){
  if(!assetsEnabled||!signedInCharacter()||offlineOnly)throw Error('請登入可交易的雲端角色。');
  if(action==='list'&&window.MonsterCards?.has(window.OwnedInventory?.items.find(e=>e.uid===data.itemUid)))throw Error('這件裝備鑲有卡片，請先移除卡片再寄賣。');
  const send=args=>rpc('tm_exchange',{...args,p_action:action,p_data:data});
  try{
   if(action==='board')return await send({p_character_id:window.activeCharacterId});
   const result=await applyCloudBagReward(send);
   if(action!=='claim')await window.MonsterCards?.reload();
   return result;
  }catch(e){
   const errors={TM_TRADE_RESTRICTED:tradeRestrictionMessage,TM_EXCHANGE_LEVEL:'交易所須達 30 等。',
    TM_EXCHANGE_LIMIT:'每個帳號同時只能寄賣一筆商品。',TM_EXCHANGE_GONE:'商品已成交、到期或無法交易。',
    TM_EXCHANGE_SYNC:'背包已變更，請重新同步後再試。',TM_EXCHANGE_ITEM:'商品已變更或不可交易。',
    TM_EXCHANGE_BALANCE:'鑽石餘額將超過上限，款項仍保留。',TM_EXCHANGE_FULL:'背包空間不足，請先整理背包。',TM_NO_DIAMONDS:'鑽石不足。',TM_FORMAT:'請確認數量及售價。'};
   throw Error(errors[e.message]||(e.code==='PGRST202'?'雲端交易所尚未部署。':e.message));
  }
 }
 async function claimGMInboxMessage(id){
  try{
   return await applyCloudBagReward(args=>gmInboxRpc('tm_claim_gm_inbox_message',{...args,p_request_id:id}));
  }catch(error){
   if(error.message==='TM_MAIL_BALANCE')throw Error('鑽石餘額異常或超過上限，獎勵仍保留在信件中。');
   if(error.message==='TM_MAIL_BAG_FULL')throw Error('背包空間不足，整理後可再領取。');
   if(error.message==='TM_MAIL_SYNC')throw Error('背包版本已變更，請稍後再試。');
   if(error.message==='TM_MAIL_UNAVAILABLE')throw Error('這封信目前無法領取。');
   throw error;
  }
 }
 async function claimAccountCheckIn(){
  try{
   return await applyCloudBagReward(args=>rpc('tm_claim_account_check_in',args));
  }catch(error){
   if(error.message==='TM_CHECK_IN_BAG_FULL')throw Error('背包空間不足，整理後可再簽到。');
   if(error.message==='TM_CHECK_IN_SYNC')throw Error('背包版本已變更，請稍後再試。');
   throw error;
  }
 }
 function notifyDiamondWalletChanged(characterId){
  if(signedInCharacter()&&window.activeCharacterId===characterId)
   window.dispatchEvent(new CustomEvent('tianmo-wallet-changed',{detail:{characterId}}));
 }
 if(config.gmBroadcastsEnabled===true){
  let receiving=false,showing=false,lastPoll=0;
  const displayed=new Set();
  const queue=[];
  function showBroadcast(){
   if(showing)return;
   const stage=document.querySelector('.game');
   if(!stage){queue.length=0;return;}
   let next;
   while((next=queue.shift())){
    if(signedInCharacter()&&user===next.account&&window.activeCharacterId===next.characterId)break;
   }
   if(!next)return;
   showing=true;
   const banner=el('div','tm-gm-marquee');
   banner.setAttribute('role','status');
   banner.setAttribute('aria-atomic','true');
   const label=el('strong','tm-gm-marquee-label','GM 廣播');
   const track=el('div','tm-gm-marquee-track');
   const content=el('span','tm-gm-marquee-text');
   track.append(content);banner.append(label,track);stage.append(banner);
   content.textContent=next.message;
   const finish=()=>{banner.remove();showing=false;showBroadcast();};
   if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||!content.animate){
    banner.classList.add('tm-gm-marquee-static');
    setTimeout(finish,Math.max(5000,next.message.length*150));
    return;
   }
   const viewport=track.clientWidth,textWidth=content.offsetWidth;
   const distance=viewport+textWidth;
   content.animate([
    {transform:'translateX('+viewport+'px)'},
    {transform:'translateX(-'+textWidth+'px)'}
   ],{duration:Math.max(6500,distance*13),easing:'linear',fill:'both'}).finished.then(finish,finish);
  }
  async function pollBroadcasts(){
   if(document.hidden||receiving||!signedInCharacter()||Date.now()-lastPoll<5000)return;
   const account=user,characterId=window.activeCharacterId;
   receiving=true;lastPoll=Date.now();
   try{
    const messages=await rpc('tm_get_gm_broadcasts',{p_character_id:characterId});
    if(!signedInCharacter()||user!==account||window.activeCharacterId!==characterId)return;
    for(const entry of messages){
     if(displayed.has(entry.id)||typeof entry.message!=='string'||!entry.message.trim())continue;
     displayed.add(entry.id);
     queue.push({account,characterId,message:entry.message});
    }
    showBroadcast();
    while(displayed.size>200)displayed.delete(displayed.values().next().value);
   }catch{
    // A failed poll can be retried at the next interval.
   }finally{receiving=false;}
  }
  setInterval(pollBroadcasts,45000);
  document.addEventListener('visibilitychange',pollBroadcasts);
 }
 const offlineHuntEnabled=()=>!!user&&assetsEnabled&&progressEnabled&&!offlineOnly;
 function offlineHunt(action,id,record){
  if(!offlineHuntEnabled()||!window.activeCharacterId)throw Error('請先登入角色。');
  return rpc('tm_offline_hunt',{p_character_id:window.activeCharacterId,p_action:action,p_id:id,p_record:record||null});
 }
 const economyEnabled=()=>config.economyEnabled===true&&signedInCharacter();
 const mercenaryEnabled=()=>config.mercenaryEnabled===true&&signedInCharacter();
 let prizeOwner=null,prizeCounts=new Map();
 function rememberPrizes(account,characterId,data){
  if(!user||user.id!==account)return data;
  prizeOwner={account,characterId};
  prizeCounts=new Map(data.prizes.map(item=>[item.kind+':'+item.id,item.quantity]));
  return data;
 }
 async function loadGachaEconomy(characterId){
  const account=user.id;
  return rememberPrizes(account,characterId,await rpc('tm_get_gacha_economy',{p_character_id:characterId}));
 }
 function prizeOwned(kind,id){
  if(!user||prizeOwner?.account!==user.id||prizeOwner.characterId!==window.activeCharacterId)return 0;
  return prizeCounts.get(kind+':'+id)||0;
 }
 const pendingKey=(uid,characterId)=>'lineage-cloud-gacha:'+uid+':'+characterId;
 function pendingGacha(){
  if(!economyEnabled())return null;
  try{return JSON.parse(localStorage.getItem(pendingKey(user.id,window.activeCharacterId))||'null');}
  catch{return null;}
 }
 async function getGachaEconomy(){
  if(!economyEnabled())throw Error('雲端鑽石百貨尚未開放。');
  return loadGachaEconomy(window.activeCharacterId);
 }
 const mallPurchaseKey=()=> 'lineage-cloud-mall:'+user.id+':'+window.activeCharacterId;
 function pendingDiamondShopItem(){
  if(!economyEnabled())return null;
  try{return JSON.parse(localStorage.getItem(mallPurchaseKey())||'null')?.itemId??null;}
  catch{return null;}
 }
 async function buyDiamondShopItem(itemId){
  if(!economyEnabled()||!assetsEnabled)throw Error('雲端商城購買尚未開放。');
  const account=user.id,characterId=window.activeCharacterId;
  const key=mallPurchaseKey();
  const pending=JSON.parse(localStorage.getItem(key)||'null')||{itemId,id:crypto.randomUUID()};
  if(pending.itemId!==itemId)throw Error('請先確認上一筆購買。');
  if(!saveActiveCharacter())throw Error('目前無法儲存背包。');
  await flush();
  if(user?.id!==account||!economyEnabled()||window.activeCharacterId!==characterId)
   throw Error('角色已更換，請重新購買。');
  localStorage.setItem(key,JSON.stringify(pending));
  let receipt;
  try{
   receipt=await rpc('tm_buy_diamond_shop_item',{p_character_id:characterId,p_item_id:itemId,p_request_id:pending.id});
  }catch(error){
   const code=/\bTM_[A-Z_]+\b/.exec(error.message)?.[0];
   const messages={TM_NO_DIAMONDS:'鑽石不足。',TM_SHOP_BAG_FULL:'背包已滿。',TM_SHOP_SYNC:'請先同步背包。',TM_PACK_NOT_FOR_SALE:'GM 已暫停售賣卡片抽卡包，未扣除鑽石。',TM_FORMAT:'商品資料有誤。'};
   if(messages[code]){localStorage.removeItem(key);throw Error(messages[code]);}
   throw Error('購買結果尚未確認，請重試同一項商品。');
  }
  localStorage.removeItem(key);
  if(user?.id===account){
   notifyDiamondWalletChanged(characterId);
   await flushAssets(true).catch(()=>{});
  }
  return receipt;
 }
 // Card pack operations are replay-safe, including lost replies after commit.
 const cardPackEnabled=()=>assetsEnabled&&signedInCharacter()&&!offlineOnly;
 const packKey=action=>'lineage-cloud-card-pack:'+action+':'+user.id+':'+window.activeCharacterId;
 function packPending(action){
  if(!cardPackEnabled())return null;
  try{return JSON.parse(localStorage.getItem(packKey(action))||'null');}catch{return null;}
 }
 const cardPackStatus=()=>cardPackEnabled()?rpc('tm_card_pack_status',{p_character_id:window.activeCharacterId}):Promise.resolve(false);
 const cardPackSaleStatus=()=>cardPackEnabled()?rpc('tm_card_pack_sale_status',{p_character_id:window.activeCharacterId}):Promise.resolve(false);
 const pendingCardPackBuy=()=>packPending('buy');
 const pendingCardPackOpen=()=>packPending('open');
 async function cardPackRequest(action,uid){
  if(!cardPackEnabled())throw Error('請登入已同步背包的雲端角色。');
  const key=packKey(action),pending=packPending(action)||{id:crypto.randomUUID(),...(action==='open'?{uid}:{})};
  if(action==='open'&&!pending.uid)throw Error('背包中沒有卡片抽卡包。');
  localStorage.setItem(key,JSON.stringify(pending));
  try{
   const result=await applyCloudBagReward(args=>action==='buy'
    ?rpc('tm_buy_card_pack_beta',{...args,p_request_id:pending.id})
    :rpc('tm_open_card_pack',{...args,p_request_id:pending.id,p_item_uid:pending.uid}));
   if(action==='open'&&!window.MonsterCards?.parse(result.cardId))throw Error('TM_PACK_BAD_RESULT');
   localStorage.removeItem(key);return result;
  }catch(error){
   const code=/\bTM_[A-Z_]+\b/.exec(String(error.message))?.[0];
   const messages={TM_NO_DIAMONDS:'鑽石不足。',TM_SHOP_BAG_FULL:'背包已滿。',TM_PACK_SYNC:'背包尚未同步，請重試。',TM_PACK_NOT_FOR_SALE:'GM 已暫停售賣卡片抽卡包，未扣除鑽石。',TM_PACK_MISSING:'背包中沒有這個卡包。',TM_PACK_UNISSUED:'找不到卡包的購買或 GM 領取記錄，未消耗道具。',TM_FORMAT:'卡包資料有誤。',TM_REQUEST_MISMATCH:'卡包單據與角色不符。'};
   if(messages[code]||error.code==='PGRST202'){localStorage.removeItem(key);throw Error(messages[code]||'卡片抽卡包後台尚未部署，未扣除鑽石或道具。');}
   throw Error(action==='buy'?'購買結果尚未確認，請重試同一商品。':'開包結果尚未確認，請在鑽石商店按「確認上次開包」。');
  }
 }
 const buyCardPack=()=>cardPackRequest('buy');
 const openCardPack=uid=>cardPackRequest('open',uid);
 async function getMercShopPoints(){
  if(!mercenaryEnabled())throw Error('雲端傭兵點數商店尚未開放。');
  return rpc('tm_get_merc_shop_points',{p_character_id:window.activeCharacterId});
 }
 function cloudMercRpc(name,args={}){
  if(!mercenaryEnabled())throw Error('雲端傭兵尚未開放。');
  return rpc(name,{p_character_id:window.activeCharacterId,...args});
 }
 const dismissMerc=id=>cloudMercRpc('tm_dismiss_merc_contract',{p_contract_id:id});
 const mercHireKey=()=> 'lineage-cloud-merc-hire:'+user.id+':'+window.activeCharacterId;
 async function getMercBoard(){
  return cloudMercRpc('tm_get_random_merc_board');
 }
 function getMyMercRegistration(){return cloudMercRpc('tm_get_my_merc_registration');}
 async function registerMerc(captureSnapshot){
  const error=window.MERCENARY_RULES.registrationError(window.activeCharacterLevel,window.OwnedInventory?.items);
  if(error)throw Error(error);
  const account=accountKey(),id=window.activeCharacterId;
  linkedSkills.add(account+':'+id);
  if(!saveActiveCharacter())throw Error('請先同步角色與裝備。');
  await flush();
  if(accountKey()!==account||window.activeCharacterId!==id)throw Error('角色已變更，請重新操作。');
  try{
   await cloudMercRpc('tm_register_paid_merc',{p_hourly_price:1,p_snapshot:captureSnapshot()});
  }catch(error){
   const messages={TM_MERC_COLLECTION_REVIEW:'收藏資料需要 GM 核對，暫時無法登記傭兵。',TM_TRADE_RESTRICTED:tradeRestrictionMessage,TM_MERC_LEVEL:'角色須達 40 等才能登記傭兵。',TM_MERC_WEAPON:'請先在主手裝備武器再登記傭兵。',
    TM_MERC_SYNC:'雲端角色資料尚未同步，請稍後重試。',
    TM_MERC_INVALID_EQUIPMENT:'裝備與雲端存檔不符，或武器、防具強化值超過 +15。',
    TM_MERC_INVALID_CHARACTER:'角色等級、素質或 HP／MP 未通過驗證，無法登記傭兵。'};
   if(messages[error.message])throw Error(messages[error.message]);
   throw error;
  }
 }
 function pendingMercHire(){
  if(!mercenaryEnabled())return null;
  try{return JSON.parse(localStorage.getItem(mercHireKey()+':gold')||'null');}catch{return null;}
 }
 async function hireMerc(hours){
  const characterId=window.activeCharacterId,account=accountKey();
  if(!assetsEnabled||!saveActiveCharacter())throw Error('請先同步角色背包。');
  await flush();
  if(!mercenaryEnabled()||accountKey()!==account||window.activeCharacterId!==characterId)
   throw Error('角色已變更，請重新操作。');
  const revisionKey='lineage-cloud-assets-revision:'+account;
  const before=JSON.stringify(OwnedInventory.snapshot);
  const key=mercHireKey()+':gold';
  const pending=pendingMercHire();
  if(pending&&pending.hours!==hours)throw Error('請先確認上一筆招募。');
  const id=pending?.id||crypto.randomUUID();
  localStorage.setItem(key,JSON.stringify({hours,id}));
  try{
   const result=await cloudMercRpc('tm_hire_random_merc',{p_hours:hours,p_request_id:id,
    p_assets_revision:Number(localStorage.getItem(revisionKey))||null});
   if(pendingMercHire()?.id===id)localStorage.removeItem(key);
   if(user&&accountKey()===account&&window.activeCharacterId===characterId){
    await syncMercDebit(account,characterId,revisionKey,before,result,'etcitem:40308',result.cost??hours*window.MERCENARY_RULES.recruitGoldPerHour);
   }
   return result;
  }catch(error){
   const code=/\bTM_[A-Z_]+\b/.exec(error.message)?.[0];
   const messages={TM_TRADE_RESTRICTED:tradeRestrictionMessage,TM_NO_GOLD:'天幣不足。',TM_MERC_LIMIT:'最多同時雇用三名傭兵。',TM_MERC_UNAVAILABLE:'目前沒有可招募的傭兵。',
    TM_MERC_SYNC:'背包版本已變更，請重新招募。',TM_FORMAT:'招募資料不正確。',TM_MERC_RECIPIENT_BAG:'傭兵背包已滿，請重新招募。'};
   if(messages[code]){localStorage.removeItem(key);throw Error(messages[code]);}
   throw error;
  }
 }
 async function syncMercDebit(account,characterId,revisionKey,before,result,item,count){
  if(Array.isArray(result.inventory)&&JSON.stringify(OwnedInventory.snapshot)===before&&
     OwnedInventory.applyChange(result.inventory,{skipAutoSell:true})){
   localStorage.setItem(revisionKey,String(result.assetsRevision));
   assetBaseline=JSON.stringify(accountAssets(account));
   return;
  }
  const key=account+':'+characterId;
  if(Number.isSafeInteger(count)&&count>0)mercAssetDebits.set(key,{item,count});
  await flushAssets(true);
 }
 const missionRequestKey=()=>mercHireKey()+':mission';
 function pendingMercMission(){
  if(!mercenaryEnabled())return null;
  return JSON.parse(localStorage.getItem(missionRequestKey())||'null');
 }
 async function getMercMission(){
  const key=missionRequestKey(),pending=pendingMercMission();
  const state=await cloudMercRpc('tm_merc_mission',{p_action:'status'});
  if(pending?.id&&(state.jobs||[state.active]).some(job=>job?.id===pending.id))localStorage.removeItem(key);
  return state;
 }
 async function actMercMission(action,mission,id,useToken=false){
  const account=accountKey(),characterId=window.activeCharacterId,key=missionRequestKey();
  const revisionKey='lineage-cloud-assets-revision:'+account;
  if(!assetsEnabled||!progressEnabled)throw Error('請先啟用雲端角色與背包同步。');
  const paid=action==='start'&&useToken;
  if(paid||action==='claim'){
   if(!saveActiveCharacter())throw Error('目前無法儲存角色。');
   await flush();
  }
  if(!mercenaryEnabled()||accountKey()!==account||window.activeCharacterId!==characterId)
   throw Error('角色已變更，請重新操作。');
  const before=JSON.stringify(OwnedInventory.snapshot);
  if(action==='start'){
   const pending=pendingMercMission();
   if(pending&&pending.mission!==mission)throw Error('請先確認上一次接取結果。');
   const request=pending||{mission,id:crypto.randomUUID(),useToken};
   ({id,useToken}=request);
   localStorage.setItem(key,JSON.stringify(request));
  }
  let result;
  if(action==='claim')settlingMercMission=true;
  try{
   if(action==='recover')result=await cloudMercRpc('tm_recover_merc_mission',{p_id:id});
   else result=await cloudMercRpc('tm_merc_mission',{p_action:action,p_id:id,p_mission:mission,p_use_token:useToken,
    p_assets_revision:Number(localStorage.getItem(revisionKey))||null});
  }catch(error){
   if(action==='recover'&&error.code==='PGRST202')throw Error('傭兵任務接手功能尚未部署。');
   const code=/\bTM_[A-Z_]+\b/.exec(error.message)?.[0];
   const messages={TM_TRADE_RESTRICTED:tradeRestrictionMessage,TM_FORMAT:'任務資料有誤。',TM_MISSION_ACTIVE:'帳號已達 3 筆任務上限，請先領獎或放棄。',TM_MISSION_QUOTA:'免費次數已變更，請重新確認。',
    TM_MISSION_TOKEN:'傭兵任務令牌不足。',TM_MERC_UNAVAILABLE:'目前沒有已登記的傭兵可派遣。',
    TM_MISSION_WAIT:'任務還在進行中。',TM_MISSION_MISSING:'這項任務已結束或不屬於目前帳號。',
    TM_MISSION_BAG:'背包已滿，請整理後再領獎。',TM_MERC_SYNC:'雲端背包已變更，請同步後重試。',
    TM_MISSION_NOT_RECOVERABLE:'任務已結束，或原角色仍在名冊中。'};
   if(messages[code]){
    if(action==='start')localStorage.removeItem(key);
    if(code==='TM_MERC_SYNC'&&accountKey()===account)await flushAssets(true);
    throw Error(messages[code]);
   }
   throw Error('任務結果尚未確認，請重試同一項操作。');
  }finally{if(action==='claim')settlingMercMission=false;}
  if(action==='start')localStorage.removeItem(key);
  if(accountKey()===account&&window.activeCharacterId===characterId){
   if(action==='claim'){
    const experience=result.granted===false?0:result.result?.experience;
    if(Number.isSafeInteger(experience)&&experience>0)mercMissionRewards.set(account+':'+characterId,experience);
    if(result.result?.gold)await flushAssets(true);
    if(result.result?.experience){progressQueue.add(characterId);await flushProgress();}
   }else if(action==='start'&&useToken){
    await syncMercDebit(account,characterId,revisionKey,before,result,'etcitem:990102',1);
   }
  }
  return result;
 }
 async function getDailyWalletStatus(){
  if(!economyEnabled())throw Error('正式每日獎勵尚未開放。');
  return rpc('tm_get_daily_gameplay_status',{p_character_id:window.activeCharacterId});
 }
 async function openDailyWalletChest(day){
  if(!economyEnabled())throw Error('正式每日獎勵尚未開放。');
  return rpc('tm_open_daily_wallet_chest',{p_character_id:window.activeCharacterId,p_day:day});
 }
 const mercTicketKey=()=> 'lineage-cloud-merc-ticket:'+user.id+':'+window.activeCharacterId;
 const pendingMercTicket=()=>mercenaryEnabled()&&!!localStorage.getItem(mercTicketKey());
 async function deliverMercTicketsToBag(requestId=null){
  const account=accountKey(),id=window.activeCharacterId;
  if(!assetsEnabled||!saveActiveCharacter())throw Error('目前無法同步背包。');
  await flush();
  if(account!==accountKey()||id!==window.activeCharacterId||window.gameFlowState!=='playing'||!mercenaryEnabled())throw Error('角色已變更，請重新操作。');
  try{
   const result=await rpc('tm_deliver_merc_raffle_to_bag',{
    p_character_id:id,p_assets_revision:Number(localStorage.getItem('lineage-cloud-assets-revision:'+account))||null,p_request_id:requestId
   });
   if(account===accountKey()&&window.activeCharacterId===id&&(result.delivered||result.replayed)){
    await flushAssets(true);
    notifyDiamondWalletChanged(id);
   }
   return result;
  }catch(error){
   if(error.message==='TM_MERC_BAG_FULL')throw Error('背包已滿，請整理後再領取。');
   if(error.message==='TM_MERC_SYNC'){
    if(account===accountKey()&&id===window.activeCharacterId)await flushAssets(true);
    throw Error('背包版本已更新，請重新操作。');
   }
   if(error.code==='PGRST202')throw Error('抽獎卷入背包功能尚未部署。');
   throw error;
  }
 }
 async function redeemMercTicket(){
  if(!mercenaryEnabled())throw Error('雲端傭兵點數商店尚未開放。');
  const key=mercTicketKey(),requestId=localStorage.getItem(key)||crypto.randomUUID();
  localStorage.setItem(key,requestId);
  try{
   const result=economyEnabled()?await rpc('tm_redeem_merc_raffle_ticket',{
    p_character_id:window.activeCharacterId,p_request_id:requestId}):await deliverMercTicketsToBag(requestId);
   if(localStorage.getItem(key)===requestId)localStorage.removeItem(key);
   return result;
  }catch(error){
   if(/\bTM_NO_MERC_POINTS\b/.test(error.message)){
    if(localStorage.getItem(key)===requestId)localStorage.removeItem(key);
    throw Error('雲端傭兵點數不足。');
   }
   throw error;
  }
 }
 async function absorbShopPet(character,id,source){
  if(!user||offlineOnly||character!==window.activeCharacterId)throw Error('請登入雲端角色。');
  return rpc('tm_absorb_shop_pet',{p_character_id:character,p_target:id,p_source:source});
 }
 const petUpgradeErrors={TM_PET_INVALID:'材料或主寵狀態已變更，請重新開啟寵物欄。',TM_PET_BUSY:'寵物正在出戰或由其他角色使用。',
  TM_PET_COST:'金幣或魔法娃娃成長藥劑不足。',TM_PET_SYNC:'背包已變更，請重新進入角色同步。',TM_PET_NAME:'名稱最多 12 個字，不能使用特殊符號。',TM_PET_NOT_OWNED:'尚未取得這隻寵物。'};
 function petUpgradeError(error){
  return Error(error.code==='PGRST202'?'含商城寵物的晉級與商城寵物更名尚未在雲端開放。':petUpgradeErrors[error.message]||error.message);
 }
 // 伺服器在同一筆交易扣除材料寵物、金幣與藥劑，再回傳新背包。
 async function promoteCloudPet(id,star,sources){
  try{
   const result=await applyCloudBagReward(({p_character_id,p_assets_revision})=>rpc('tm_promote_shop_pet',{
    p_character_id,p_target:id,p_star:star,p_sources:sources,p_assets_revision}),
    (result,apply)=>TdjSystems.installPetRecords(result.petRecords,apply));
   return result.pets;
  }catch(error){throw petUpgradeError(error);}
 }
 async function useShopPetXpCard(id,key,count){
  try{
   const result=await applyCloudBagReward(({p_character_id,p_assets_revision})=>rpc('tm_use_pet_xp_card',{
    p_character_id,p_pet_id:id,p_item:key,p_count:count,p_assets_revision}));
   return result.pets;
  }catch(error){
   const text={TM_PET_BUSY:'請先收回寵物，再使用經驗卡。',TM_PET_MAX:'寵物已滿級，或使用張數超過升滿所需。',TM_PET_CARD:'寵物經驗卡數量不足。'}[error.message];
   throw text?Error(text):error.code==='PGRST202'?Error('商城寵物的經驗卡功能尚未在雲端開放。'):petUpgradeError(error);
  }
 }
 async function renameShopPet(character,id,name){
  if(!user||offlineOnly||character!==window.activeCharacterId)throw Error('請登入雲端角色。');
  try{return await rpc('tm_rename_shop_pet',{p_character_id:character,p_pet_id:id,p_name:name});}
  catch(error){throw petUpgradeError(error);}
 }
 async function shopPetState(action='list',id=null,lease=null,xp=null,characterId=window.activeCharacterId){
  if(!user||offlineOnly||!characterId)throw Error('請登入雲端角色。');
  try{
   return await rpc('tm_shop_pet_state',{p_character_id:characterId,p_action:action,p_pet_id:id,p_lease:lease,p_xp:xp});
  }catch(e){
   const messages={TM_PET_LIMIT:'寵物最多同時出戰 3 隻。',TM_PET_BUSY:'這隻寵物正由同帳號的其他角色使用。',TM_PET_COOLDOWN:'寵物仍在召喚冷卻中。',TM_PET_NOT_OWNED:'尚未取得這隻寵物。'};
   if(e.code==='PGRST202')throw Error('商城寵物雲端功能尚未部署。');
   throw Error(messages[e.message]||e.message);
  }
 }
 function pendingShopPetDraw(){
  if(!signedInCharacter())return null;
  return localStorage.getItem('lineage-shop-pet-draw:'+user.id+':'+window.activeCharacterId);
 }
 async function drawShopPet(){
  if(!signedInCharacter()||offlineOnly||!assetsEnabled||shopPetDebit)throw Error('目前無法使用雲端寵物扭蛋。');
  const actor=user.id,account=accountKey(),characterId=window.activeCharacterId;
  const key='lineage-shop-pet-draw:'+actor+':'+characterId,revisionKey='lineage-cloud-assets-revision:'+account;
  if(!saveActiveCharacter())throw Error('目前無法同步角色存檔。');
  await flush();
  if(user?.id!==actor||window.activeCharacterId!==characterId||!signedInCharacter()||shopPetDebit)throw Error('角色已變更，請重新操作。');
  const request=pendingShopPetDraw()||crypto.randomUUID();
  const revision=Number(localStorage.getItem(revisionKey)),baseline=assetBaseline&&JSON.parse(assetBaseline);
  localStorage.setItem(key,request);
  shopPetDebit=true;
  try{
   const award=await rpc('tm_draw_shop_pet_instance',{p_character_id:characterId,p_request_id:request,p_assets_revision:revision||null});
   if(user?.id===actor&&revision+1===award.assetsRevision&&baseline?.characters[characterId]?.diamonds===award.diamonds+500){
    const entries=CharacterStore.load(account).map(row=>row?.id===characterId?{...row,diamonds:Math.max(0,(row.diamonds||0)-500)}:row);
    const saved=prevSave(account,entries);
    if(entryAccount===account)entryCharacters=saved;
    baseline.characters[characterId].diamonds=award.diamonds;
    localStorage.setItem(revisionKey,String(award.assetsRevision));
    assetBaseline=JSON.stringify(baseline);
   }else if(user?.id===actor&&revision!==award.assetsRevision){
    shopPetDebit=false;
    await flushAssets(true);
   }
   localStorage.removeItem(key);
   notifyDiamondWalletChanged(characterId);
   return award;
  }catch(e){
   const messages={TM_NO_DIAMONDS:'鑽石不足，需要 500 鑽石。',TM_PET_SYNC:'雲端存檔已更新，請重新抽獎。',TM_CHARACTER:'角色已變更，請重新登入。',TM_REQUEST_MISMATCH:'抽獎請求與原角色不符。'};
   if(messages[e.message]||e.code==='PGRST202'){
    localStorage.removeItem(key);
    throw Error(messages[e.message]||'獨立寵物扭蛋尚未部署，未扣除鑽石。');
   }
   throw Error('抽獎結果尚未確認，請重試上次抽獎。系統只會扣款一次。');
  }finally{shopPetDebit=false;}
 }
 async function drawGacha(kind,count,expectedTickets){
  if(!economyEnabled())throw Error('雲端鑽石百貨尚未開放。');
  const account=user.id,characterId=window.activeCharacterId,key=pendingKey(account,characterId);
  const pending=pendingGacha()||{id:crypto.randomUUID(),kind,count,expectedTickets};
  if(pending.kind!==kind||pending.count!==count||pending.expectedTickets!==expectedTickets)
   throw Error('有一筆尚未確認的抽獎，請先確認該筆結果。');
  localStorage.setItem(key,JSON.stringify(pending));
  try{
   const data=await rpc('tm_draw_gacha',{p_character_id:characterId,p_request_id:pending.id,
    p_kind:kind,p_count:count,p_expected_tickets:expectedTickets});
   if(localStorage.getItem(key)===JSON.stringify(pending))localStorage.removeItem(key);
   notifyDiamondWalletChanged(characterId);
   return rememberPrizes(account,characterId,data);
  }catch(error){
   const code=/\bTM_[A-Z_]+\b/.exec(error.message||'')?.[0];
   const messages={
    TM_QUOTE_CHANGED:'抽獎卷數量已變更，請重新確認費用。',
    TM_NO_DIAMONDS:'雲端鑽石不足。',
    TM_CHARACTER:'角色已變更，請重新登入。',
    TM_FORMAT:'抽獎資料不正確。',
    TM_REQUEST_MISMATCH:'這筆請求與原本的抽獎不同。'
   };
   if(messages[code]){
    if(localStorage.getItem(key)===JSON.stringify(pending))localStorage.removeItem(key);
    throw Error(messages[code]);
   }
   throw Error('抽獎結果尚未確認。請使用「重試上次抽獎」，系統只會結算一次。');
  }
 }
 const loginInput=document.querySelector('#login-account'),passwordInput=document.querySelector('#login-password');
 document.querySelector('label[for="login-account"]').textContent='電子郵件';
 Object.assign(loginInput,{type:'email',maxLength:254,placeholder:'輸入已驗證的電子郵件'});
 Object.assign(passwordInput,{autocomplete:'current-password',placeholder:'輸入密碼'});
 message('.entry-note','以電子郵件和密碼登入。雲端目前同步角色名冊。');
 const assetMessage=config.economyEnabled===true
  ?'裝備、背包、倉庫與收藏會同步到雲端。鑽石由雲端錢包結算。'
  :'裝備、背包、倉庫、鑽石與收藏會同步到雲端測試存檔。';
 const cloudSelectionMessage=assetsEnabled?assetMessage:progressEnabled?'角色名冊、等級與經驗會同步到雲端。':'角色名冊會同步到雲端。此階段的遊戲進度保存在本機。';
 message('.selection-bottom small',cloudSelectionMessage);
 const form=document.querySelector('#login-form'),links=el('div','tm-cloud-links');
 css();
 for(const [label,action] of [['註冊帳號',openRegister],['忘記密碼',openForgot]]){
  const button=el('button','',label);button.type='button';button.onclick=action;links.append(button);
 }
 form.append(links);
 loginLocally=GameEntry.login=login;
 const enter=enterSelectedCharacter;
 enterSelectedCharacter=GameEntry.enter=enterAfterSync;
 GameEntry.logout=logout;
 document.querySelector('#entry-back').onclick=logout;
 if(typeof entryLogout!=='undefined')entryLogout.onclick=logout;
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return;
  if((progressEnabled||assetsEnabled)&&window.gameFlowState==='playing')saveActiveCharacter();
  flush().catch(()=>{});
 });
 if(assetsEnabled)setInterval(()=>{
  if(user&&window.gameFlowState==='playing')flush().catch(()=>{});
  if(!authBusy)syncPresence();
 },20000);
 if(checkpointEnabled)setInterval(()=>{
  if(user&&window.gameFlowState==='playing')saveActiveCharacter();
 },30000);
 setInterval(()=>{
  const actor=user;
  if(!actor||document.hidden)return;
  myTradeAccess().then(allowed=>{if(user===actor&&allowed===false)enterOfflineOnly();}).catch(()=>{});
 },120000);
 handleEmailLink();
 return {enabled:true,openRegister,openForgot,flush,get giftWarehouseSyncing(){return giftWarehouseLock!==null&&giftWarehouseLock===window.activeCharacterId;},get economyEnabled(){return economyEnabled();},
  fundingNotice(){return rpc('tm_funding_notice',{});},
  nearby(character,session,scene){
   if(!user||offlineOnly||scene&&(!signedInCharacter()||character!==window.activeCharacterId))return Promise.resolve([]);
   return rpc('tm_nearby',{p_character:character,p_session:session,p_scene:scene});
  },
  // 競技場報名與配對（tools/supabase/tianmo-arena.sql）
  arena(action,data,character){
   if(!user||offlineOnly||!signedInCharacter()||character!==window.activeCharacterId)return Promise.reject(Error('請登入雲端帳號。'));
   return rpc('tm_arena',{p_character_id:character,p_action:action,p_data:data});
  },
  arenaSync(data,character){
   if(!user||offlineOnly||character!==window.activeCharacterId)return Promise.reject(Error('請登入雲端帳號。'));
   return rpc('tm_arena_sync',{p_character_id:character,p_data:data});
  },
  // 世界 BOSS（tools/supabase/tianmo-world-boss.sql）
  worldBoss(action,character){
   if(!user||offlineOnly||!signedInCharacter()||character!==window.activeCharacterId)return Promise.reject(Error('請登入雲端帳號。'));
   return rpc('tm_world_boss',{p_character_id:character,p_action:action});
  },
  worldSync(data,character){
   if(!user||offlineOnly||character!==window.activeCharacterId)return Promise.reject(Error('請登入雲端帳號。'));
   return rpc('tm_world_sync',{p_character_id:character,p_data:data});
  },
  get gmMailClaiming(){return gmMailClaimOwner!==null&&gmMailClaimOwner===window.activeCharacterId;},
  get mercenaryEnabled(){return mercenaryEnabled();},get signedIn(){return !!user;},get offlineOnly(){return offlineOnly;},
  absorbShopPet,promoteCloudPet,useShopPetXpCard,renameShopPet,shopPetState,pendingShopPetDraw,drawShopPet,offlineHuntEnabled,offlineHunt,exchange,myTradeAccess,tradeRestrictionMessage,getGachaEconomy,pendingGacha,drawGacha,prizeOwned,getGMInbox,getGMInboxSummary,deleteGMInboxMessage,claimGMInboxMessage,getAccountCheckIn,claimAccountCheckIn,
  getMercShopPoints,pendingMercTicket,redeemMercTicket,deliverMercTicketsToBag,getDailyWalletStatus,openDailyWalletChest,
   monsterCards,get cardPackEnabled(){return cardPackEnabled();},buyCardPack,openCardPack,cardPackStatus,cardPackSaleStatus,pendingCardPackBuy,pendingCardPackOpen,collectEquipment,getMercBoard,getMyMercRegistration,registerMerc,hireMerc,dismissMerc,pendingMercHire,getMercMission,actMercMission,pendingMercMission,buyDiamondShopItem,pendingDiamondShopItem};
})();window.TmCloud=TmCloud;
