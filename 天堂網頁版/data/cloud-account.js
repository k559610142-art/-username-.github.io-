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
 const progressEnabled=config.progressEnabled===true;
 const checkpointEnabled=progressEnabled&&config.checkpointEnabled===true;
 const assetsEnabled=config.assetsSyncEnabled===true&&config.economyEnabled!==true;
 let assetBaseline=null;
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
 async function rpc(name,args){
  const {data,error}=await (await sdk()).rpc(name,args);
  if(error)throw error;
  return data;
 }
 function starter(character){
  const v=CreationRules.vitals(character.role,character.stats);
  return {...character,level:1,experience:0,inventory:starterInventory(character.role),hp:v.hp,mp:v.mp,
   ...(character.role==='油傘女'?{oilParasolKit:true}:{})};
 }
 function checkpointOf(character){
  const values=['mapId','x','y','hp','mp','maxHp','maxMp'];
  if(!character||!values.every(key=>Number.isSafeInteger(character[key])&&character[key]>=0))return null;
  const {level,maxHp,maxMp}=character.vitalGrowth||{};
  // 2026-12-09 修正：伺服器拒收 hp＞maxHp、mp＞maxMp 或超過 7 位數的座標狀態（TM_FORMAT），
  //  卸下加血裝備、變身結束等情況存到的 hp 可能暫時高於上限，整個帳號就會一直「同步失敗」而無法登入。
  const cap=value=>Math.min(9999999,value);
  const fixed=Object.fromEntries(values.map(key=>[key,cap(character[key])]));
  fixed.hp=Math.min(fixed.hp,fixed.maxHp);fixed.mp=Math.min(fixed.mp,fixed.maxMp);
  return {
   ...fixed,
   vitalGrowth:Number.isInteger(level)?{level,maxHp,maxMp}:null,
   statAllocations:(character.statAllocations||[]).map(({key,level})=>({key,level})),
   elixirStats:(character.elixirStats||[]).map(({key,level})=>({key,level}))
  };
 }
 const checkpointStamp=character=>JSON.stringify(checkpointOf(character));
 // 2026-12-09 修正角色遺失：
 //  舊版 install 只照雲端名冊重建本機存檔，名冊還沒上傳成功（斷線、登入過期、衝突）的新角色會被直接覆蓋掉；
 //  本機存檔讀取失敗時還會用空白倉庫覆蓋原檔。現在：
 //  ① 記住雲端確認過的角色 ID；本機有、雲端沒有、也從沒被雲端確認過的角色＝尚未上傳，保留並重新上傳。
 //  ② 雲端確認過卻不在名冊（另一台裝置刪除）或放不回欄位的角色，整筆存進備份，不直接丟掉。
 //  ③ 本機存檔讀不出來時中止登入，不覆蓋原檔。
 const knownKey=key=>'lineage-cloud-roster-known:'+key;
 const backupKey=key=>'lineage-cloud-roster-backup:'+key;
 function knownIds(key){try{const ids=JSON.parse(localStorage.getItem(knownKey(key))||'null');return Array.isArray(ids)?new Set(ids):null;}catch{return null;}}
 function rememberIds(key,roster){try{localStorage.setItem(knownKey(key),JSON.stringify(roster.filter(Boolean).map(c=>c.id)));}catch{}}
 function backupCharacters(key,rows){
  if(!rows.length)return;
  try{
   const list=JSON.parse(localStorage.getItem(backupKey(key))||'[]');
   for(const row of rows)list.push({savedAt:new Date().toISOString(),character:row});
   localStorage.setItem(backupKey(key),JSON.stringify(list.slice(-20)));
  }catch{}
 }
 // 本機沒有存檔、只用新手資料補出來的角色。帶著它們的資產快照不能用目前版本號覆蓋雲端，否則雲端裝備會被新手背包蓋掉。
 const starterIds=new Set();
 function install(state){
  const key=accountKey(),roster=state.characters||empty();
  let cached=empty(),warehouse=[];
  try{cached=CharacterStore.load(key);warehouse=CharacterStore.warehouse(key);}
  catch(error){
   if(localStorage.getItem('lineage-web-characters-v1:'+encodeURIComponent(key))!==null)
    throw Error('本機角色存檔讀取失敗，已停止同步以免覆蓋。請回報作者，不要清除瀏覽器資料。');
  }
  const characters=roster.map(c=>{
   if(!c)return null;
   const match=cached.find(row=>row?.id===c.id);
   if(!match)starterIds.add(c.id);
   return match?{...match,...c}:starter(c);
  });
  const known=knownIds(key),lost=[];let kept=0;
  cached.forEach((row,slot)=>{
   if(!row||characters.some(c=>c?.id===row.id))return;
   const deletedElsewhere=known?.has(row.id);
   const nameTaken=characters.some(c=>c&&c.name.toLocaleLowerCase()===row.name.toLocaleLowerCase());
   const target=characters[slot]===null?slot:characters.indexOf(null);
   if(deletedElsewhere||nameTaken||target<0){lost.push(row);return;}
   characters[target]=row;kept++;
  });
  backupCharacters(key,lost);
  const saved=prevSave(key,characters,warehouse);
  revision=Number(state.revision)||0;
  rememberIds(key,roster);
  acknowledged=JSON.stringify(rosterOf(roster));
  const local=rosterOf(saved),serialized=JSON.stringify(local);
  pending=serialized!==acknowledged?{roster:local,serialized}:null;
  if(pending){clearTimeout(timer);timer=setTimeout(()=>flush().catch(()=>{}),0);}
  if(kept)selectionMessage('有 '+kept+' 個角色尚未同步到雲端，正在重新上傳。');
  else if(lost.length)selectionMessage('有 '+lost.length+' 個角色已不在雲端名冊，本機資料已另存備份。');
  if(entryAccount===key){
   entryCharacters=saved;
   if(window.gameFlowState==='selection'){entrySelectedSlot=-1;updateEntrySelection();}
  }
 }
 CharacterStore.save=function(account,characters,warehouse){
  const result=prevSave(account,characters,warehouse);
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
     progressTimer=setTimeout(()=>{progressTimer=null;flush().catch(()=>{});},3000);
    }
   }
  }
  return result;
 };
 async function flush(){
  await flushRoster();
  await flushProgress();
  await flushAssets();
 }
 const assetKeys=id=>({
  cards:'lineage-web-transform-cards-v1:'+id,
  tdj:'lineage-web-tdj-systems-v1:'+id
 });
 function readAssets(row){
  const keys=assetKeys(row.id);
  return {
   inventory:row.inventory||[],diamonds:row.diamonds||0,collection:row.collection||[],
   cards:JSON.parse(localStorage.getItem(keys.cards)||'null'),
   tdj:JSON.parse(localStorage.getItem(keys.tdj)||'null'),bossEnchant:row.bossEnchant||null
  };
 }
 function accountAssets(key,rows=CharacterStore.load(key)){
  return {characters:Object.fromEntries(rows.filter(Boolean).map(row=>[row.id,readAssets(row)])),
   warehouse:CharacterStore.warehouse(key)};
 }
 async function syncAssets(force){
  const key=accountKey(),payload=accountAssets(key);
  if(revision===0&&!Object.keys(payload.characters).length&&!payload.warehouse.length)return;
  const sent=JSON.stringify(payload);
  if(!force&&assetBaseline===sent)return;
  const revisionKey='lineage-cloud-assets-revision:'+key;
  const previous=localStorage.getItem(revisionKey);
  const placeholder=Object.keys(payload.characters).some(id=>starterIds.has(id));
  // 有補出來的新手角色時不帶版本號：雲端已有資料就回傳雲端版本（conflict）並讀回，不會被新手背包覆蓋。
  const data=await rpc('tm_sync_beta_account_assets',{p_revision:previous===null||placeholder?null:Number(previous),p_snapshot:payload});
  if(placeholder)starterIds.clear();
  if(!user||accountKey()!==key)return;
  const rows=CharacterStore.load(key),latest=accountAssets(key,rows);
  const changed=JSON.stringify(latest)!==sent;
  const restore=data.conflict===true||(!changed&&force);
  if(restore){
   const remote=data.snapshot;
   if(data.conflict)localStorage.setItem('lineage-cloud-account-assets-backup:'+key,JSON.stringify(latest));
   const saved=prevSave(key,rows.map(row=>{
    if(!row||!Object.hasOwn(remote.characters,row.id))return row;
    const asset=remote.characters[row.id];
    return {...row,inventory:asset.inventory,diamonds:asset.diamonds,collection:asset.collection,bossEnchant:asset.bossEnchant};
   }),remote.warehouse);
   for(const row of saved){
    if(!row||!Object.hasOwn(remote.characters,row.id))continue;
    const asset=remote.characters[row.id];
    for(const [field,storageKey] of Object.entries(assetKeys(row.id))){
     if(asset[field]===null)localStorage.removeItem(storageKey);
     else localStorage.setItem(storageKey,JSON.stringify(asset[field]));
    }
    window.TransformCards?.invalidateSavedState(row.id);
    window.TdjSystems?.invalidateSavedState(row.id);
   }
   assetBaseline=JSON.stringify(accountAssets(key,saved));
   if(entryAccount===key){
    entryCharacters=saved;
    if(data.conflict&&window.gameFlowState==='playing'){
     window.DiamondCommerce?.close();
     entrySelectedSlot=saved.findIndex(row=>row?.id===window.activeCharacterId);
     setEntryScreen('selection');
     updateEntrySelection();
     selectionMessage('另一個裝置已更新裝備、背包或倉庫，已讀取雲端存檔。');
    }
   }
  }else assetBaseline=sent;
  localStorage.setItem(revisionKey,String(data.revision));
 }
 async function flushAssets(force=false){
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
    rememberIds(accountKey(),send.roster);
    selectionMessage('角色名冊已同步。');
   }catch(error){
    pending??=send;
    if(String(error.message).includes('TM_CONFLICT')){
     const latest=await rpc('tm_load_roster');
     pending=null;
     install(latest); // 本機尚未上傳的角色會保留並重新排入上傳（install 會設定 pending）
     if(!pending)selectionMessage('另一個裝置已更新角色名冊，已載入最新資料。');
     return;
    }
    selectionMessage('角色名冊尚未同步，請確認網路後重試。');
    // 失敗後自動重試，不必等玩家下一次操作
    clearTimeout(timer);timer=setTimeout(()=>flush().catch(()=>{}),15000);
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
  const remote=await rpc(checkpointEnabled?'tm_sync_character_checkpoint':'tm_sync_experience',{
   p_character_id:id,p_experience:sent,p_revision:character.cloudProgress?.revision??null,
   ...(checkpointEnabled?{p_checkpoint:sentCheckpoint}:{})
  });
  if(!user||accountKey()!==key)return;
  if(!Number.isSafeInteger(remote.experience)||!Number.isSafeInteger(remote.revision)||
   remote.experience<0||remote.experience>PlayerProgression.maxExperience||remote.revision<0)
   throw Error('雲端經驗資料有誤。');
  const current=CharacterStore.load(key),slot=current.findIndex(row=>row?.id===id);
  if(slot<0)return;
  const latest=PlayerProgression.initialExperience(current[slot]);
  const checkpointChanged=checkpointEnabled&&checkpointStamp(current[slot])!==JSON.stringify(sentCheckpoint);
  const cloudCheckpoint=checkpointEnabled?checkpointOf(remote.checkpoint):null;
  const active=entryAccount===key&&window.gameFlowState==='playing'&&window.activeCharacterId===id;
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
    catch(error){progressQueue.add(id);throw error;}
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
  if(pending||inFlight||progressEnabled||assetsEnabled||config.economyEnabled===true){
   if(enterSyncing)return false;
   const slot=entrySelectedSlot,id=entryCharacters[slot]?.id;
   if(!id)return false;
   if(progressEnabled)progressQueue.add(id);
   enterSyncing=true;
   selectionMessage('正在同步角色資料…');
   flush().then(()=>flushAssets(true)).then(()=>config.economyEnabled===true?loadGachaEconomy(id):null).then(()=>{
    if(window.gameFlowState==='selection'&&entrySelectedSlot===slot&&entryCharacters[slot]?.id===id){
     if(config.economyEnabled===true){
      window.TransformCards?.invalidateSavedState(id);
      window.TdjSystems?.invalidateSavedState(id);
     }
     enter();
    }
   }).catch(()=>{selectionMessage('無法同步角色資料，請確認網路後重試。');})
    .finally(()=>{enterSyncing=false;});
   return false;
  }
  return enter();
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
   say(/not confirmed/i.test(error.message)?'請先到信箱完成驗證。':/invalid.*(credentials|login)/i.test(error.message)?'電子郵件或密碼錯誤。':'無法登入，請確認信箱已驗證、網路可用後重試。');
   return false;
  }finally{authBusy=false;}
 }
 async function openAccount(account,email){
  if(!account?.email_confirmed_at)throw Error('請先到信箱完成驗證。');
  user=account;
  try{
   install(await rpc('tm_load_roster'));
   // 先把保留下來的未同步角色上傳；名冊沒有的角色，經驗與資產同步都會被伺服器拒絕（TM_CHARACTER）。
   if(pending){clearTimeout(timer);await flushRoster();}
   // 經驗／位置或資產同步失敗時仍讓玩家看到角色名冊；進入角色前（enterAfterSync）會再同步一次，失敗才擋。
   if(progressEnabled){
    for(const character of CharacterStore.load(accountKey()))if(character)progressQueue.add(character.id);
    await flushProgress().catch(()=>{selectionMessage('部分角色進度尚未同步，進入遊戲前會再試一次。');});
   }
   if(assetsEnabled)await flushAssets(true).catch(()=>{selectionMessage('裝備與背包尚未同步，進入遊戲前會再試一次。');});
   if(document.querySelector('#login-remember')?.checked){try{localStorage.setItem(rememberedLoginAccountKey,email);}catch{}}
   if(!enterLoginAccount(accountKey()))throw Error('無法開啟角色名冊。');
  }catch(error){
   user=null;
   progressQueue.clear();
   assetBaseline=null;
   clearTimeout(progressTimer);progressTimer=null;
   throw error;
  }
 }
 async function logout(){
  if(!user)return prevLogout();
  if(authBusy)return;
  authBusy=true;
  try{
   if((progressEnabled||assetsEnabled)&&window.gameFlowState==='playing')saveActiveCharacter();
   await flush();
   const {error}=await (await sdk()).auth.signOut({scope:'local'});
   if(error)throw error;
   user=null;revision=0;acknowledged='';pending=null;progressQueue.clear();assetBaseline=null;starterIds.clear();
   return prevLogout();
  }catch{window.toast?.('操作未完成，請確認網路後再登出。');}
  finally{authBusy=false;}
 }
 function css(){
  if(document.querySelector('#tm-cloud-css'))return;
  const s=document.createElement('style');s.id='tm-cloud-css';s.textContent=`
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
 const economyEnabled=()=>config.economyEnabled===true&&!!user&&window.gameFlowState==='playing'&&!!window.activeCharacterId;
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
 async function getMercShopPoints(){
  if(!economyEnabled())throw Error('雲端傭兵點數商店尚未開放。');
  return rpc('tm_get_merc_shop_points',{p_character_id:window.activeCharacterId});
 }
 function cloudMercRpc(name,args={}){
  if(!economyEnabled())throw Error('雲端傭兵尚未開放。');
  return rpc(name,{p_character_id:window.activeCharacterId,...args});
 }
 const mercHireKey=()=> 'lineage-cloud-merc-hire:'+user.id+':'+window.activeCharacterId;
 async function getMercBoard(){
  const key=mercHireKey();
  const result=await cloudMercRpc('tm_get_paid_merc_board');
  const pending=JSON.parse(localStorage.getItem(key)||'null');
  if(pending&&pending.id===result.contract?.contractId)localStorage.removeItem(key);
  return result;
 }
 const registerMerc=(price,snapshot)=>cloudMercRpc('tm_register_paid_merc',{p_hourly_price:price,p_snapshot:snapshot});
 async function hireMerc(merc,hours){
  const key=mercHireKey();
  const quote=JSON.stringify([merc.owner,merc.id,hours,merc.price]);
  const pending=JSON.parse(localStorage.getItem(key)||'null');
  if(pending&&pending.quote!==quote)throw Error('請先重試上一筆相同傭兵和時數的招募。');
  const id=pending?.id||crypto.randomUUID();
  localStorage.setItem(key,JSON.stringify({quote,id}));
  try{
   const result=await cloudMercRpc('tm_hire_paid_merc',{p_merc_user_id:merc.owner,p_merc_character_id:merc.id,
    p_hours:hours,p_hourly_price:merc.price,p_request_id:id});
   if(JSON.parse(localStorage.getItem(key)||'null')?.id===id)localStorage.removeItem(key);
   return result;
  }catch(error){
   if(/\bTM_(NO_DIAMONDS|QUOTE_CHANGED|MERC_BUSY|MERC_UNAVAILABLE|FORMAT)\b/.test(error.message))
    localStorage.removeItem(key);
   throw error;
  }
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
 const pendingMercTicket=()=>economyEnabled()&&!!localStorage.getItem(mercTicketKey());
 async function redeemMercTicket(){
  if(!economyEnabled())throw Error('雲端傭兵點數商店尚未開放。');
  const key=mercTicketKey(),requestId=localStorage.getItem(key)||crypto.randomUUID();
  localStorage.setItem(key,requestId);
  try{
   const result=await rpc('tm_redeem_merc_raffle_ticket',{
    p_character_id:window.activeCharacterId,p_request_id:requestId});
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
 message('.selection-bottom small',assetsEnabled?'裝備、背包、倉庫、鑽石與收藏會同步到雲端測試存檔。':progressEnabled?'角色名冊、等級與經驗會同步到雲端。':'角色名冊會同步到雲端。此階段的遊戲進度保存在本機。');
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
 },8000);
 if(checkpointEnabled)setInterval(()=>{
  if(user&&window.gameFlowState==='playing')saveActiveCharacter();
 },10000);
 handleEmailLink();
 return {enabled:true,openRegister,openForgot,flush,get economyEnabled(){return economyEnabled();},getGachaEconomy,pendingGacha,drawGacha,prizeOwned,
  getMercShopPoints,pendingMercTicket,redeemMercTicket,getDailyWalletStatus,openDailyWalletChest,
  getMercBoard,registerMerc,hireMerc};
})();window.TmCloud=TmCloud;
