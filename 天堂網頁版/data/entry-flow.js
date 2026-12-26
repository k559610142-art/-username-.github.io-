// 本機帳號流程：帳密只檢查有填寫，角色存於此瀏覽器，不保存或傳送密碼。
let entryLoggedIn=false,entryAccount='',entryCharacters=Array(4).fill(null),entrySelectedSlot=-1;
const entryCards=[];
let lastCharacterTap=null;
function setEntryScreen(state){if(state!=='playing'){window.FloatingWindows?.closeAll();window.AutoSell?.close();window.AutoPotion?.close();}lastCharacterTap=null;stopMovement();cancelNavigation();if(typeof cancelPointerGesture==='function')cancelPointerGesture();window.gameFlowState=state;{const v=document.querySelector('.login-video');if(v){if(state==='login'){if(!v.ended)v.play().catch(()=>{});}else if(!v.ended)v.pause();}} // 只在登入畫面播放背景影片
window.IslandMusic?.sync();for(const [id,value] of [['login-screen','login'],['selection-screen','selection'],['creation-screen','creation']])document.querySelector('#'+id).hidden=state!==value;game.inert=state!=='playing';document.querySelector('#panel').hidden=true;}
function selectionHealth(character){
 const base=CreationRules.vitals(character.role,character.stats);
 const growth=typeof PlayerGrowth==='undefined'?null:PlayerGrowth.fromCharacter(character,base,character.level||1);
 const current=character.vitalGrowth?.level===(character.level||1);
 const hp=current&&Number.isFinite(character.maxHp)&&character.maxHp>0?character.maxHp:growth?.maxHp??base.hp;
 const mp=current&&Number.isFinite(character.maxMp)&&character.maxMp>=0?character.maxMp:growth?.maxMp??base.mp;
 return hp+' / '+mp;
}
function updateEntrySelection(){if(deleteArmed&&entryCharacters[entrySelectedSlot]?.id!==deleteArmed)disarmDelete();for(const {button,image,label,empty,index} of entryCards){const c=entryCharacters[index];button.className='character-choice'+(c?'':' empty-slot');button.setAttribute('aria-pressed',String(entrySelectedSlot===index));image.hidden=!c;empty.hidden=!!c;if(c){{const cr=CreationRules.classes[c.role],art=cr.selectionArt||cr.art?.[c.gender];image.src='assets/entry/'+(art||cr.portraits[c.gender]);image.classList.toggle('entry-art',!!art);image.classList.toggle('entry-selection-art',!!cr.selectionArt)}image.alt=c.name+' · '+c.role;label.textContent=c.name}else{image.removeAttribute('src');label.textContent='空欄位'}}const c=entryCharacters[entrySelectedSlot]||null,emptyPicked=entrySelectedSlot>=0&&entrySelectedSlot<4&&!c;document.querySelector('#entry-name').textContent=c?c.name:emptyPicked?'空欄位 '+(entrySelectedSlot+1):'尚未選擇';document.querySelector('#entry-gender').textContent=c?(c.gender?'女性':'男性'):emptyPicked?'按「建立角色」在這一格建立新角色':'請先點選上方的人物或空欄位';document.querySelector('#entry-class').textContent=c?c.role:'—';document.querySelector('#entry-level').textContent=c?'Lv. '+c.level:'—';document.querySelector('#entry-health').textContent=c?selectionHealth(c):'—';document.querySelector('#entry-region').textContent=c?(window.WorldMaps?.name(c.mapId||0)||'說話之島'):'—';document.querySelector('#entry-attributes').textContent=c?CreationRules.keys.map(k=>CreationRules.labels[k]+' '+c.stats[k]).join('　'):'';
 const elixirs=document.querySelector('#entry-elixirs');
 elixirs.textContent=c?'萬能藥已使用 '+PlayerGrowth.elixirs(c.elixirStats,c.level||1).length+'／'+PlayerGrowth.elixirLimit+' 瓶':'';
 document.querySelector('#entry-new').disabled=!emptyPicked;document.querySelector('#entry-delete').disabled=!c;{const en=document.querySelector('#entry-enter');if(en)en.disabled=!c;}document.querySelector('#selection-message').textContent=c?'按「進入遊戲」（或連點兩下角色）進入遊戲。':emptyPicked?'已選擇空欄位 '+(entrySelectedSlot+1)+'，按「建立角色」開始建立。':entryCharacters.some(Boolean)?'點選已有的角色進入遊戲，或先點選空欄位再按「建立角色」。':'目前沒有角色，請先點選一個空欄位，再按「建立角色」。';}
var deleteArmed=null,deleteTimer=0;
// 2026-11-19 使用者：手機直式按「刪除角色」沒反應（iPhone 主畫面版、Google App 內建瀏覽器都會擋 confirm，按兩次的方式也容易逾時）→ 改成遊戲內確認視窗
function disarmDelete(){deleteArmed=null;clearTimeout(deleteTimer);document.querySelector('.entry-delete-dialog')?.remove();const b=document.querySelector('#entry-delete');if(b){b.textContent='刪除角色';b.classList.remove('entry-danger');}}
function deleteSelectedCharacter(){
 const slot=entrySelectedSlot,character=entryCharacters[slot];
 if(!entryLoggedIn||window.gameFlowState!=='selection'||!character)return;
 disarmDelete();deleteArmed=character.id;
 const box=document.createElement('div');box.className='entry-delete-dialog';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');
 const card=document.createElement('div'),title=document.createElement('strong'),text=document.createElement('p'),err=document.createElement('p'),row=document.createElement('div'),ok=document.createElement('button'),no=document.createElement('button');
 title.textContent='刪除角色';text.textContent='確定要永久刪除「'+character.name+'」嗎？角色和背包都會刪除，無法復原。';err.className='entry-delete-error';
 ok.type=no.type='button';ok.className='entry-danger';ok.textContent='確定刪除';no.textContent='取消';
 no.onclick=disarmDelete;box.onclick=e=>{if(e.target===box)disarmDelete();};
 ok.onclick=()=>{const why=performCharacterDelete(slot,character.id);if(why){err.textContent=why;return;}disarmDelete();};
 row.append(no,ok);card.append(title,text,err,row);box.append(card);document.body.append(box);ok.focus();
}
function performCharacterDelete(slot,id){
 const character=entryCharacters[slot];
 if(!entryLoggedIn||window.gameFlowState!=='selection'||!character||character.id!==id)return '角色已變更，請重新選擇。';
 try{
  const next=window.AccountCollections.reconcile(entryCharacters);
  if(next.filter(Boolean).length===1)window.AccountCollections.archive(next[slot]);
  next[slot]=null;
  entryCharacters=CharacterStore.save(entryAccount,next);
 }
 catch(e){const why='無法儲存刪除結果：'+(e?.message||e);document.querySelector('#selection-message').textContent=why;return why;}
 for(const prefix of ['lineage-web-transform-cards-v1:','lineage-web-tdj-systems-v1:']){
  try{localStorage.removeItem(prefix+character.id);}catch{}
 }
 if(window.activeCharacterId===character.id){
  window.activeCharacterId=null;
  window.activeCharacterName='';
  window.OwnedInventory?.deactivate();
 }
 entrySelectedSlot=-1;
 lastCharacterTap=null;
 updateEntrySelection();
 document.querySelector('#selection-message').textContent='已刪除角色「'+character.name+'」。';
 entryCards[slot].button.focus();
}
function selectCharacterSlot(index){if(!Number.isInteger(index)||index<0||index>3||!entryLoggedIn)return false;entrySelectedSlot=index;updateEntrySelection();return true} // 2026-11-18 使用者：點空欄位先選取，再按「建立角色」才在這一格建立（避免誤觸直接進建角）
function startCharacterCreation(index){if(!entryLoggedIn||window.gameFlowState!=='selection')return false;if(index===undefined)index=entryCharacters.findIndex(c=>!c);if(!Number.isInteger(index)||index<0||index>3||entryCharacters[index])return false;CharacterCreation.open(index);setEntryScreen('creation');document.querySelector('#creation-name').focus();return true}
const rememberedLoginAccountKey='lineage.rememberedLoginAccount';
const loginAccountInput=document.querySelector('#login-account');
const loginRememberInput=document.querySelector('#login-remember');
function restoreRememberedLoginAccount(){
 let account='';
 try{account=localStorage.getItem(rememberedLoginAccountKey)||'';}catch{}
 loginAccountInput.value=account;
 loginRememberInput.checked=Boolean(account);
}
loginRememberInput.addEventListener('change',()=>{
 if(!loginRememberInput.checked){
  try{localStorage.removeItem(rememberedLoginAccountKey);}catch{}
 }
});
function loginLocally(account,password){
 // 正式站的雲端模組會接管登入。載入未完成或失敗時，不可用輸入的信箱建立本機帳號。
 if(window.TIANMO_CLOUD_CONFIG?.enabled!==false&&
    (location.protocol==='https:'||location.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname))){
  document.querySelector('#login-message').textContent='雲端登入元件尚未就緒，請稍後重試。若持續出現，請重新整理網頁。';
  return false;
 }
 if(typeof account!=='string'||!account.trim()||account.trim().length>32||typeof password!=='string'||!password){document.querySelector('#login-message').textContent='請填寫帳號與密碼。';return false}return enterLoginAccount(account.trim())}
function enterLoginAccount(account){document.querySelector('#login-password').value='';try{const characters=CharacterStore.load(account);entryAccount=account;entryCharacters=characters}catch{document.querySelector('#login-message').textContent='無法讀取本機角色存檔，請使用原瀏覽器或其他測試帳號。';return false}if(loginRememberInput.checked&&loginAccountInput.value.trim()===entryAccount){
 try{localStorage.setItem(rememberedLoginAccountKey,entryAccount);}catch{}
}entryLoggedIn=true;entrySelectedSlot=-1;window.activeCharacterId=null;window.activeCharacterName='';window.OwnedInventory?.deactivate();document.querySelector('#login-message').textContent='';updateEntrySelection();setEntryScreen('selection');entryCards[0].button.focus();return true}
function starterInventory(role){
  return DBGameRules.starter(role,[]);
}
function createLocalCharacter(draft){if(!entryLoggedIn||window.gameFlowState!=='creation')return false;let error='';const name=typeof draft?.name==='string'?draft.name.trim():'',slot=draft?.slot;if(!Number.isInteger(slot)||slot<0||slot>3||entryCharacters[slot])error='請選擇空的角色欄位。';else if(!name||Array.from(name).length>12||/\s/.test(name))error='請輸入 1～12 字且不含空白的角色名稱。';else if(entryCharacters.some(c=>c&&c.name.toLocaleLowerCase()===name.toLocaleLowerCase()))error='這個測試帳號已有相同名稱的角色。';else if(!CreationRules.validStats(draft.role,draft.stats))error='每項屬性須為 7～20 點，六項能力合計須為 75 點。';else if(!CreationRules.validGender(draft.role,draft.gender))error='此職業無法使用選擇的性別。';else if(typeof DBGameRules==='undefined'||typeof OwnedInventory==='undefined')error='遊戲資料還在載入中，請稍候幾秒再按「建立角色」。'; /* 2026-11-18 手機網路慢：資料沒載完就建角會出錯而且沒提示 */if(error){document.querySelector('#creation-message').textContent=error;return false}const v=CreationRules.vitals(draft.role,draft.stats),record={id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),name,role:draft.role,gender:draft.gender,stats:{...draft.stats},level:1,experience:0,inventory:starterInventory(draft.role),...(draft.role==='油傘女'?{oilParasolKit:true}:{}),hp:v.hp,mp:v.mp,x:island.spawn.x,y:island.spawn.y};const next=entryCharacters.slice();next[slot]=record;try{entryCharacters=CharacterStore.save(entryAccount,next)}catch{document.querySelector('#creation-message').textContent='無法儲存角色。請允許此瀏覽器的本機儲存後重試。';return false}entrySelectedSlot=slot;setEntryScreen('selection');updateEntrySelection();document.querySelector('#selection-message').textContent='角色已建立，連點兩下即可進入遊戲。';entryCards[slot].button.focus();return true}
function saveActiveCharacter(checkIn){if(window.gameFlowState!=='playing'||!entryLoggedIn||!window.activeCharacterId)return false;const index=entryCharacters.findIndex(c=>c&&c.id===window.activeCharacterId);if(index<0)return false;const next=entryCharacters.slice();next[index]={...next[index],x:worldX,y:worldY,mapId:window.activeMapId||0,autoPotion:window.AutoPotion?.snapshot||{key:null,threshold:50,enabled:false},autoSell:window.AutoSell?.snapshot||{enabled:false,keys:[]},assist:window.AssistSystem?.snapshot,hp,mp,maxHp,maxMp,potionBuffs:window.activePotionBuffs||{},summons:window.Summons?.snapshot||[],bookmarks:window.activeBookmarks||[],levelQuests:window.LevelQuests?.snapshot||[],bossEnchant:window.TdjSystems?.enchantSnapshot??next[index].bossEnchant,monsterCards:window.MonsterCards?MonsterCards.snapshot():next[index].monsterCards,daily:window.DailyQuests?.snapshot,offlineHuntReceipt:window.OfflineIdle?.grantingReceipt??next[index].offlineHuntReceipt,diamonds:(next[index].diamonds||0)+(window.DailyQuests?.takeDiamonds?.()||0),quickSlots:window.activeQuickSlots??null,quickRows:window.activeQuickRows||1,level:window.activeCharacterLevel||1,experience:window.activeCharacterExperience||0,experienceCurveVersion:PlayerProgression.experienceCurveVersion,lawful:Number(window.activeCharacterLawful)||0,vitalGrowth:window.activeVitalGrowth,statAllocations:window.activeStatAllocations,elixirStats:window.activeElixirStats,weapon:window.CharacterActions?.weapon||'unarmed',...(window.OwnedInventory?.owner===window.activeCharacterId?{inventory:OwnedInventory.snapshot,skills:OwnedInventory.skills,collection:OwnedInventory.collection}:{})};try{entryCharacters=CharacterStore.save(entryAccount,next,OwnedInventory.owner===window.activeCharacterId?OwnedInventory.warehouse:undefined,checkIn);return true}catch{return false}}
function enterSelectedCharacter(){let c=entryCharacters[entrySelectedSlot];if(!entryLoggedIn||window.gameFlowState!=='selection'||!c||!CharacterStore.valid(c))return false;const inventory=OwnedInventory.splitLegacyEquipment(c.role==='油傘女'&&Array.isArray(c.inventory)?c.inventory.map(row=>({...row})):c.inventory??[]),storage=OwnedInventory.splitLegacyEquipment(CharacterStore.warehouse(entryAccount));if(inventory===null||storage===null){document.querySelector('#selection-message').textContent='舊存檔的裝備拆開後會超過容量，原存檔已保留。';return false;}const skillError=window.PlayerSkills?.validate(c.skills);if(skillError){document.querySelector('#selection-message').textContent=skillError;return false}const oilParasolUpdate=DBGameRules.prepareOilParasolKit(c,inventory,storage);const inventoryError=window.OwnedInventory?.validate(inventory,c.role,c.level||1)||window.OwnedInventory?.validateWarehouse(storage);if(inventoryError){document.querySelector('#selection-message').textContent=inventoryError;return false}const v=CreationRules.vitals(c.role,c.stats);window.activeCharacterExperience=PlayerProgression.initialExperience(c);window.activeCharacterLawful=Number.isFinite(c.lawful)?Math.max(-32768,Math.min(32767,c.lawful)):0;window.activeCharacterLevel=PlayerProgression.levelFor(window.activeCharacterExperience);try{entryCharacters=window.AccountCollections.reconcile(entryCharacters);entryCharacters=CharacterStore.save(entryAccount,entryCharacters);window.AccountCollections.finishRestore();c=entryCharacters[entrySelectedSlot];}catch{document.querySelector('#selection-message').textContent='無法讀取帳號收藏。';return false;}window.activeCharacterId=c.id;window.TransformCards?.invalidateSavedState(c.id);window.TdjSystems?.invalidateSavedState(c.id);window.TdjSystems?.restoreEnchant(c.id,c.bossEnchant);window.MonsterCards?.restore(c.id,c.monsterCards);window.DailyQuests?.resetSession();window.activeCharacterName=c.name;window.activePotionBuffs={...(c.potionBuffs||{})};window.Summons?.restore(c.id,c.summons);window.activeBookmarks=window.Bookmarks?.validate(c.bookmarks||[])||[];window.LevelQuests?.restore(c.levelQuests);window.activeQuickSlots=c.quickSlots??null;window.activeQuickRows=Math.max(1,Math.min(3,c.quickRows||1));window.AutoSell?.activate(c.autoSell);window.AutoPotion?.activate(c.autoPotion);window.AssistSystem?.activate(c.assist);window.initialPlayerAttributes={...c.stats};window.activeElixirStats=PlayerGrowth.elixirs(c.elixirStats,window.activeCharacterLevel);window.activeStatAllocations=PlayerGrowth.allocations(c.statAllocations,window.activeCharacterLevel,c.stats,window.activeElixirStats);window.playerAttributes=PlayerGrowth.attributesWithPoints(c.stats,[...window.activeStatAllocations,...window.activeElixirStats]);job=c.role;characterGender=c.gender;characterWalkUntil=0;characterAttackUntil=0;resetMovementState();const growth=PlayerGrowth.fromCharacter(c,v,window.activeCharacterLevel);window.activeVitalGrowth=growth;maxHp=growth.maxHp;maxMp=growth.maxMp;const previousHp=c.vitalGrowth?.maxHp??v.hp,previousMp=c.vitalGrowth?.maxMp??v.mp;hp=Math.max(0,Math.min(maxHp,Number.isFinite(c.hp)?c.hp+(c.hp>0&&!growth.repairedHp?maxHp-previousHp:0):maxHp));mp=Math.max(0,Math.min(maxMp,Number.isFinite(c.mp)?c.mp+(growth.repairedMp?0:maxMp-previousMp):maxMp));if(window.OwnedInventory){OwnedInventory.activate(inventory,storage,c.skills,c.collection);const hpGrowth=growth.repairedHp?0:growth.maxHp-(c.vitalGrowth?.maxHp??v.hp),mpGrowth=growth.repairedMp?0:growth.maxMp-(c.vitalGrowth?.maxMp??v.mp);hp=Math.max(0,Math.min(maxHp,Number.isFinite(c.hp)?c.hp+(c.hp>0?hpGrowth:0):maxHp));mp=Math.max(0,Math.min(maxMp,Number.isFinite(c.mp)?c.mp+mpGrowth:maxMp));}else window.CharacterActions?.reset('unarmed');WorldMaps.activate(c.mapId||0);worldX=Number.isInteger(c.x)&&Number.isInteger(c.y)&&tile(c.x,c.y)?c.x:island.spawn.x;worldY=Number.isInteger(c.x)&&Number.isInteger(c.y)&&tile(c.x,c.y)?c.y:island.spawn.y;const restored=hp>0?window.NavigationConnectivity?.restore(worldX,worldY):null;if(restored){worldX=restored.x;worldY=restored.y;resetMovementState();}document.querySelector('#className').textContent=job;refreshCharacter();stats();setEntryScreen('playing');window.DBGameRules?.syncVitals();stats();window.NativePotions?.sync();window.QuickSlots?.render();window.TransformCards?.reconcileEquipment();if(oilParasolUpdate)Object.assign(c,oilParasolUpdate);if(oilParasolUpdate||c.statAllocations?.length>window.activeStatAllocations.length)saveActiveCharacter();schedule();toast('歡迎，'+c.name+'。已進入'+island.name+'。');return true}
function logoutLocally(){window.DiamondCommerce?.close();saveActiveCharacter();entryLoggedIn=false;entryAccount='';entryCharacters=Array(4).fill(null);entrySelectedSlot=-1;window.activeCharacterId=null;window.activeCharacterName='';document.querySelector('#login-password').value='';restoreRememberedLoginAccount();document.querySelector('#login-message').textContent='';setEntryScreen('login');document.querySelector('#login-account').focus()}
function clickCharacterSlot(index,event){
  const previous=lastCharacterTap;
  lastCharacterTap=null;
  if(!selectCharacterSlot(index)||!entryCharacters[index]||event.detail===0)return;
  const now=performance.now();
  if(previous?.index===index&&now-previous.time<=400){enterSelectedCharacter();return;}
  lastCharacterTap={index,time:now};
}
for(let index=0;index<4;index++){const button=document.createElement('button'),image=document.createElement('img'),label=document.createElement('strong'),empty=document.createElement('span');image.loading='lazy';image.decoding='async';image.hidden=true;empty.className='empty-character';empty.textContent='＋';button.type='button';button.append(image,empty,label);button.style.touchAction='manipulation';button.onclick=event=>clickCharacterSlot(index,event);button.onkeydown=event=>{if(event.key==='Enter'&&entryCharacters[index]){event.preventDefault();if(!event.repeat&&selectCharacterSlot(index))enterSelectedCharacter();}};entryCards.push({button,image,label,empty,index});document.querySelector('#character-choices').append(button)}
document.querySelector('#login-form').addEventListener('submit',event=>{event.preventDefault();loginLocally(document.querySelector('#login-account').value,document.querySelector('#login-password').value)});document.querySelector('#entry-new').onclick=()=>{if(entrySelectedSlot>=0&&!entryCharacters[entrySelectedSlot])startCharacterCreation(entrySelectedSlot);else document.querySelector('#selection-message').textContent='請先點選一個「空欄位」，再按「建立角色」。';};document.querySelector('#entry-delete').onclick=deleteSelectedCharacter;{const en=document.querySelector('#entry-enter');if(en)en.onclick=()=>enterSelectedCharacter();} // 2026-11-18 手機：連點兩下不直覺，加「進入遊戲」鈕document.querySelector('#entry-back').onclick=logoutLocally;
function returnToSelection(){if(!entryLoggedIn||window.gameFlowState!=='playing')return false;window.DiamondCommerce?.close();saveActiveCharacter();entrySelectedSlot=entryCharacters.findIndex(c=>c&&c.id===window.activeCharacterId);setEntryScreen('selection');updateEntrySelection();return true}document.querySelector('#roles').onclick=returnToSelection;
const entryLogout=document.createElement('button');entryLogout.type='button';entryLogout.className='entry-logout';entryLogout.textContent='登出';entryLogout.onclick=logoutLocally;document.querySelector('.nav').append(entryLogout);
function buyDiamondProduct(itemId){
 const product=DIAMOND_SHOP_PRODUCTS.find(item=>item.itemId===itemId);
 if(!product)throw Error('找不到商品。');
 if(itemId===window.CARD_PACK?.id)throw Error('卡片抽卡包須登入已開放的雲端卡片後台。');
 if(!spendDiamonds(product.cost,()=>OwnedInventory.receive('etcitem',itemId,product.count)))
  throw Error('背包空間不足或無法存檔，未扣鑽石。');
}
function spendDiamonds(cost,commit){
 if(window.TmCloud?.gmMailClaiming)throw Error('正在同步背包與鑽石，請稍後再試。');
 if(window.gameFlowState!=='playing'||window.LocalServerClient?.online)throw Error('請使用目前登入的角色購買。');
 const index=entryCharacters.findIndex(character=>character?.id===window.activeCharacterId);
 const character=entryCharacters[index];
 if(!character||!Number.isSafeInteger(cost)||cost<=0)throw Error('找不到目前角色或價格有誤。');
 const balance=character.diamonds||0;
 if(balance<cost)throw Error('鑽石不足。');
 entryCharacters[index]={...character,diamonds:balance-cost};
 let received=false;
 try{
  received=commit();
  return received;
 }finally{
  if(!received)entryCharacters[index]=character;
 }
}
window.GameEntry={buyDiamondProduct,spendDiamonds,login:loginLocally,selectSlot:selectCharacterSlot,startCreate:startCharacterCreation,create:createLocalCharacter,enter:enterSelectedCharacter,logout:logoutLocally,backToSelect:returnToSelection,saveActive:saveActiveCharacter,get state(){return window.gameFlowState},get characters(){return JSON.parse(JSON.stringify(entryCharacters))},get selectedSlot(){return entrySelectedSlot}};
restoreRememberedLoginAccount();
addEventListener('pagehide',()=>saveActiveCharacter());updateEntrySelection();setEntryScreen('login');document.querySelector('#login-submit').disabled=false;

const entryUpdatesButton = document.querySelector('#entry-updates');
const entryUpdatesDialog = document.querySelector('#entry-updates-dialog');
const entryUpdatesStatus = document.querySelector('#entry-updates-status');
const entryUpdatesTitle = document.querySelector('#entry-updates-title');
const entryUpdatesVersion = document.querySelector('#entry-updates-version');
let entryUpdatesRequest = 0;
const entryUpdatesList = document.querySelector('#entry-updates-list');

entryUpdatesButton.addEventListener('click', async () => {
 entryUpdatesDialog.showModal();
 const request = ++entryUpdatesRequest;
 entryUpdatesStatus.textContent = '載入更新內容中…';
 try {
  const response = await fetch('data/entry-updates.json', {cache:'no-store'});
  if(!response.ok)throw Error('更新內容載入失敗');
  const {version,notes} = await response.json();
  if(request!==entryUpdatesRequest)return;
  if(typeof version!=='string'||!version.trim())throw Error('版本號格式有誤');
  if(!Array.isArray(notes)||!notes.length||notes.some(note=>typeof note!=='string'||!note.trim()))throw Error('更新內容格式有誤');
  entryUpdatesList.replaceChildren(...notes.map(note=>{
   const row=document.createElement('li');
   row.textContent=note;
   return row;
  }));
  entryUpdatesTitle.textContent = '更新內容 · '+version;
  entryUpdatesVersion.textContent = '本次更新 · '+version;
  entryUpdatesVersion.hidden = false;
  entryUpdatesList.parentElement.scrollTop = 0;
  entryUpdatesStatus.textContent = '';
 }catch{
  if(request!==entryUpdatesRequest)return;
  entryUpdatesStatus.textContent = entryUpdatesList.childElementCount
   ? '暫時無法確認最新內容，目前顯示上次成功載入的版本。'
   : '暫時無法載入更新內容，請關閉後再試一次。';
 }
});
