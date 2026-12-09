// 傭兵團（2026-11-16 使用者設計，取代選單「排行」）：規則在 mercenary-data.js，扣款與發點數在本機多人伺服器 /api/merc/*。
//  登記傭兵：把目前角色資料（名字、職業、性別、等級、HP、武器）上傳到公告板，自訂每小時鑽石價格。
//  雇用：雇主付鑽石（公會抽 20%，其餘給傭兵本人），公會另發傭兵點數給傭兵本人（時間越長越多）。
//   跟隨＝傭兵由假人 AI 操控（fake-players.js hireBot＋npc-social.js adopt），跟著你打你正在打的怪，合約到期離開；
//   任務＝傭兵不出現在畫面，時間到在「我的傭兵」領取經驗與金幣。
//  點數商店：用傭兵點數換道具（商品在 mercenary-data.js）。鑽石百貨公司的錢包旁顯示傭兵點數。
// 單機傭兵團（2026-12-09 使用者要求：正式網站沒有多人伺服器時傭兵也要能用；雲端傭兵開放後自動改走雲端）。
//  公告板＝傭兵公會的 AI 傭兵（每天換一批，等級貼近目前角色，雇用費全歸公會）＋同帳號其他角色登記的傭兵（照多人規則：公會抽 20%，其餘鑽石和傭兵點數給那個角色）。
//  資料：登記與占用狀態存 localStorage「lineage-merc-offline:帳號」；鑽石、點數、合約、每日免費次數寫在角色存檔（GameEntry.updateCharacters）。
const OfflineMerc=(()=>{
 const R=window.MERCENARY_RULES,ROLES=['騎士','妖精','法師','王族','黑妖'];
 const NAMES=['老兵葛雷','獵人艾琳','流浪劍士','灰鷹','石盾','銀箭','夜梟','赤狐','鐵拳','白楊','霜刃','黑曜'];
 const fail=text=>{throw Error(text);};
 const key=()=>'lineage-merc-offline:'+(typeof entryAccount==='string'?entryAccount:'');
 function store(){try{const s=JSON.parse(localStorage.getItem(key())||'null');return s&&typeof s==='object'?{listings:s.listings||{},busy:s.busy||{}}:{listings:{},busy:{}};}catch{return {listings:{},busy:{}};}}
 function keep(s){try{localStorage.setItem(key(),JSON.stringify(s));}catch{fail('無法儲存傭兵資料，請允許瀏覽器的本機儲存。');}}
 const roster=()=>window.GameEntry?.characters||[];
 const me=()=>roster().find(c=>c?.id===window.activeCharacterId)||null;
 const level=()=>Math.max(1,Math.min(100,window.activeCharacterLevel||me()?.level||1));
 function seeded(seed){let s=seed>>>0||1;return ()=>{s=Math.imul(s^s>>>15,2246822507)+1013904223>>>0;return s/4294967296;};}
 function hash(text){let h=2166136261;for(const ch of text)h=Math.imul(h^ch.codePointAt(0),16777619);return h>>>0;}
 function weaponFor(role,lv,rand){
  const items=window.INTERFACE_CATALOG?.items||[],bow=role==='妖精';
  const list=items.filter(i=>i.kind==='weapon'&&Array.isArray(i.damage)&&(!i.allowed||i.allowed.includes(role))&&(['bow','singlebow'].includes(i.type)===bow)).sort((a,b)=>a.damage[1]-b.damage[1]);
  if(!list.length)return [];
  const at=Math.floor(Math.min(.6,lv/100*.6+rand()*.08)*(list.length-1));
  return [{key:'weapon:'+list[at].id,slot:'weapon',enchant:Math.min(9,Math.floor(lv/12))}];
 }
 // 傭兵公會的 AI 傭兵：同一天、同一角色等級帶看到同一批
 function guild(){
  const day=R.missionDay(),lv=level(),band=Math.floor(lv/5),rand=seeded(hash(day+':'+band+':'+key())),names=NAMES.slice();
  for(let i=names.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[names[i],names[j]]=[names[j],names[i]];}
  return Array.from({length:8},(_,i)=>{
   const role=ROLES[Math.floor(rand()*ROLES.length)],l=Math.max(1,Math.min(100,band*5+Math.floor(rand()*11)-3));
   return {id:'guild:'+day+':'+band+':'+i,guild:true,owner:'guild',name:names[i]+'（公會）',role,gender:rand()<.5?0:1,level:l,
    maxHp:40+l*14+Math.floor(rand()*l*4),maxMp:10+l*4,equipment:weaponFor(role,l,rand),hires:Math.floor(rand()*40),price:R.suggestPrice(l)+Math.floor(rand()*3)};
  });
 }
 function view(id,row,now){const c=roster().find(x=>x?.id===id);return {...row.snapshot,id,owner:'self',name:(c?.name||row.snapshot.name)+'（本帳號）',price:row.price,hires:row.hires||0,updated:row.updated,busyUntil:row.busyUntil>now?row.busyUntil:0};}
 function board(s,now){
  const self=window.activeCharacterId;
  const own=Object.entries(s.listings).filter(([id,row])=>id!==self&&row.busyUntil<=now&&roster().some(c=>c?.id===id)).map(([id,row])=>view(id,row,now));
  return [...own,...guild().filter(m=>!(s.busy[m.id]>now))];
 }
 const activeContract=k=>!!k&&(k.mode==='follow'?k.until>Date.now():!k.claimed);
 // 跟伺服器一樣：跟隨合約到期就清掉；順手釋放已結束合約占用的傭兵
 function settle(s,now){
  for(const [id,until]of Object.entries(s.busy))if(until<=now)delete s.busy[id];
  const k=me()?.mercContract;
  if(k&&k.mode==='follow'&&k.until<=now){window.GameEntry.updateCharacters(list=>{const c=list.find(x=>x?.id===window.activeCharacterId);if(c)c.mercContract=null;});}
 }
 function release(s,k){if(!k?.mercId)return;if(s.listings[k.mercId]?.hiredBy===window.activeCharacterId){s.listings[k.mercId].busyUntil=0;s.listings[k.mercId].hiredBy=null;}delete s.busy[k.mercId];}
 function receive(itemKey,count){const [kind,id]=itemKey.split(':');if(!window.OwnedInventory?.receive(kind,Number(id),count))fail('背包空間不足或無法存檔，請整理背包後再試。');}
 function handle(route,input){
  if(window.gameFlowState!=='playing'||!me())fail('請先進入遊戲。');
  const now=Date.now(),s=store();settle(s,now);
  const c=me();
  if(route==='/api/merc/board'){keep(s);const mine=s.listings[c.id];return {board:board(s,now),mine:mine?view(c.id,mine,now):null};}
  if(route==='/api/merc/register'){
   const price=Math.round(Number(input.price));if(!(price>=R.priceMin&&price<=R.priceMax))fail('價格要在 '+R.priceMin+'～'+R.priceMax+' 鑽石之間。');
   const equipment=(window.OwnedInventory?.snapshot||[]).filter(e=>e.slot).map(({key,slot,enchant,weaponBlessing,attributeScroll,attributeRank})=>({key,slot,enchant,weaponBlessing,attributeScroll,attributeRank}));
   const fields=['ac','meleeBonus','meleeHitBonus','rangedBonus','rangedHitBonus'],combat=input.combat;
   const snapshot={name:c.name,role:c.role,gender:c.gender,level:level(),maxHp:Number.isSafeInteger(maxHp)?maxHp:0,maxMp:Number.isSafeInteger(maxMp)?maxMp:0,
    equipment,weapon:equipment.find(e=>e.slot==='weapon')||null,
    combat:combat&&fields.every(f=>Number.isSafeInteger(combat[f])&&Math.abs(combat[f])<=1000)?Object.fromEntries(fields.map(f=>[f,combat[f]])):null};
   const old=s.listings[c.id];s.listings[c.id]={price,snapshot,hires:old?.hires||0,updated:now,busyUntil:old?.busyUntil||0,hiredBy:old?.hiredBy||null};keep(s);return {};
  }
  if(route==='/api/merc/withdraw'){const row=s.listings[c.id];if(row&&row.busyUntil>now)fail('傭兵正在被雇用中，合約結束後才能撤下。');delete s.listings[c.id];keep(s);return {};}
  if(route==='/api/merc/hire'){
   const hours=Number(input.hours);if(!R.hours.includes(hours))fail('雇用時數不正確。');
   const mode=input.mode==='mission'?'mission':'follow',mission=mode==='mission'?R.missions.find(m=>m.id===input.missionId):null;if(mode==='mission'&&!mission)fail('請選擇任務。');
   if(activeContract(c.mercContract))fail('你已經雇用了一名傭兵，請等合約結束或解約。');
   const id=String(input.mercId||'');let merc,ownerId=null;
   if(id.startsWith('guild:')){merc=guild().find(m=>m.id===id);if(!merc)fail('這名公會傭兵今天已經換班，請重新整理公告板。');if(s.busy[id]>now)fail('這名傭兵正在執行別的合約。');}
   else{
    const row=s.listings[id];if(!row)fail('這名傭兵已經撤下。');if(id===c.id)fail('不能雇用自己的角色。');if(row.busyUntil>now)fail('這名傭兵已被雇用，請選別的傭兵。');
    if(!roster().some(x=>x?.id===id)){delete s.listings[id];keep(s);fail('傭兵角色已不存在。');}
    merc={...row.snapshot,price:row.price};ownerId=id;
   }
   const used=R.freeMissionsUsed(c.mercMissionDaily,now),payWithToken=!!mission&&used>=R.freeMissions;
   if(mission&&payWithToken!==(input.useToken===true))fail(payWithToken?'每日免令牌額度已用完，請選擇使用傭兵令牌。':'今日仍有免令牌接取額度，請選擇接取任務。');
   const cost=payWithToken?0:merc.price*hours,fee=ownerId?Math.floor(cost*R.feeRate):cost,balance=c.diamonds||0;if(balance<cost)fail('鑽石不足，需要 '+cost+' 鑽石。');
   if(payWithToken){
    const next=OwnedInventory.snapshot;if(!DBGameRules.takeItem(next,R.missionTokenKey,1))fail('每日 '+R.freeMissions+' 次免費接取已用完，需要 1 枚傭兵任務令牌。');
    if(!OwnedInventory.applyChange(next))fail('無法扣除傭兵任務令牌，請稍後再試。');
   }
   const points=R.points(hours),snap={name:merc.name,role:merc.role,gender:merc.gender,level:merc.level,maxHp:merc.maxHp,maxMp:merc.maxMp,equipment:merc.equipment||[],weapon:merc.weapon||null,combat:merc.combat||null};
   const contract={id:(crypto.randomUUID?.()||now.toString(36)+Math.random().toString(36).slice(2)),mercId:id,...snap,mode,missionId:mission?.id||null,hours,cost,start:now,until:now+hours*3600000,claimed:false};
   window.GameEntry.updateCharacters(list=>{
    const self=list.find(x=>x?.id===c.id);self.diamonds=balance-cost;self.mercContract=contract;
    if(mission&&!payWithToken)self.mercMissionDaily={day:R.missionDay(now),used:used+1};
    const owner=ownerId&&list.find(x=>x?.id===ownerId);if(owner){owner.diamonds=(owner.diamonds||0)+cost-fee;owner.mercPoints=(owner.mercPoints||0)+points;}
   });
   if(ownerId){s.listings[ownerId].busyUntil=contract.until;s.listings[ownerId].hiredBy=c.id;s.listings[ownerId].hires=(s.listings[ownerId].hires||0)+1;
    window.GameChat?.say('你的角色 '+contract.name+' 被 '+c.name+' 雇用 '+hours+' 小時：收入 '+(cost-fee)+' 鑽石（公會手續費 '+fee+'），傭兵點數 +'+points+'。','system');}
   else s.busy[id]=contract.until;
   keep(s);return {contract};
  }
  if(route==='/api/merc/dismiss'){const k=c.mercContract;if(!k)fail('目前沒有雇用傭兵。');release(s,k);window.GameEntry.updateCharacters(list=>{list.find(x=>x?.id===c.id).mercContract=null;});keep(s);return {};}
  if(route==='/api/merc/claim'){
   const k=c.mercContract;if(!k||k.mode!=='mission'||k.claimed)fail('沒有可領取的任務。');if(k.until>now)fail('任務尚未完成。');
   const reward=R.missionReward(k.level,k.hours,k.missionId);if(reward.gold)receive('etcitem:40308',reward.gold);
   release(s,k);window.GameEntry.updateCharacters(list=>{list.find(x=>x?.id===c.id).mercContract=null;});keep(s);return {reward};
  }
  if(route==='/api/merc/shop'){
   const item=R.shop.find(x=>x.id===input.itemId);if(!item)fail('商品不存在。');const points=c.mercPoints||0;if(points<item.cost)fail('傭兵點數不足。');
   receive(item.key,item.count);window.GameEntry.updateCharacters(list=>{list.find(x=>x?.id===c.id).mercPoints=points-item.cost;});return {};
  }
  fail('未知的傭兵操作。');
 }
 const run=async(route,data={})=>handle(route,data);
 return {offline:true,call:run,act:run};
})();

const Mercenary=(()=>{
 const R=window.MERCENARY_RULES,el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
 const button=(text,fn)=>{const b=el('button','dc-button',text);b.type='button';b.onclick=fn;return b;};
 const TABS=['傭兵公告板','登記傭兵','我的傭兵','點數商店','傭兵任務'];
 let win=null,tab=0,notice='',board=null,mine=null,busy=false,generation=0,bot=null,armed=null;
 let cloudPoints=null;
 let cloudBoard=null,cloudOwner=null;
 const cloudEconomy=()=>!!window.TmCloud?.economyEnabled;
 const me=()=>window.GameEntry?.characters.find(c=>c?.id===window.activeCharacterId)||null;
 const contract=()=>cloudEconomy()?(cloudOwner===window.activeCharacterId?cloudBoard?.contract||null:null):me()?.mercContract||null;
 const online=()=>!!window.LocalServerClient?.online;
 // 沒有本機多人伺服器、雲端傭兵也沒開時，改用瀏覽器內的單機傭兵團（OfflineMerc，規則照 local-test-server.cjs 的 /api/merc/*）。
 const api=()=>online()?window.LocalServerClient:OfflineMerc;
 const ready=()=>online()||window.gameFlowState==='playing';
 const fmtTime=ms=>{ms=Math.max(0,ms);const h=Math.floor(ms/3600000),m=Math.floor(ms%3600000/60000),s=Math.floor(ms%60000/1000);return (h?h+' 小時 ':'')+(h||m?m+' 分 ':'')+(h?'':s+' 秒');};
 const itemOf=key=>INTERFACE_CATALOG.items.find(i=>i.kind+':'+i.id===key);
 function close(){generation++;armed=null;win?.remove();win=null;}
 function render(){
  if(!win)return;const c=me();win.replaceChildren();
  const head=el('div','dc-heading');head.append(el('strong','','傭兵團'));
  if(!cloudEconomy())head.append(el('span','dc-wallet','💎 鑽石 '+(c?.diamonds||0).toLocaleString()),el('span','dc-wallet dc-merc-points','⚔ 傭兵點數 '+(c?.mercPoints||0).toLocaleString()));
  const x=button('✕',close);x.className='dc-close';x.setAttribute('aria-label','關閉傭兵團');head.append(x);win.append(head);
  const nav=el('nav','dc-tabs');for(const [i,label]of TABS.entries()){const b=button(label,()=>{tab=i;notice='';armed=null;render();if(i===3&&cloudEconomy())loadCloudPoints();else if(i<2||i===4)load();});b.classList.toggle('selected',i===tab);nav.append(b);}win.append(nav);
  const body=el('div','dc-body merc-body');win.append(body);
  if(tab===3&&cloudEconomy())cloudShopView(body);
  else if(cloudEconomy())cloudMercView(body);
  else{
   if(!online())body.append(el('p','dc-muted merc-offline','單機模式：公告板有傭兵公會的 AI 傭兵（每天換一批）和你帳號裡已登記的其他角色。多人傭兵開放後會自動切換。'));
   [boardView,registerView,contractView,shopView,missionView][tab](body);
  }
  const status=el('p','dc-notice',notice);status.setAttribute('role','status');win.append(status);
 }
 function applyCloudContract(result){
  return result?.snapshot?{...result.snapshot,id:result.contractId,until:Date.parse(result.endsAt),mode:'follow'}:null;
 }
 async function loadCloudBoard(){
  const id=window.activeCharacterId;
  try{
   const result=await window.TmCloud.getMercBoard();
   if(cloudOwner!==id||window.activeCharacterId!==id||!cloudEconomy())return;
   cloudBoard={...result,contract:applyCloudContract(result.contract)};
  }catch(error){
   if(cloudOwner===id&&window.activeCharacterId===id)notice=error.message;
  }
  render();
 }
 function captureSnapshot(){
  const {level,meleeBonus,meleeHitBonus,rangedBonus,rangedHitBonus}=PlayerClassStats.read();
  const equipment=OwnedInventory.snapshot.filter(row=>row.slot).map(
   ({key,slot,enchant,weaponBlessing,attributeScroll,attributeRank})=>({key,slot,enchant,weaponBlessing,attributeScroll,attributeRank}));
  return {level,maxHp,maxMp,equipment,combat:{ac:NativeCombatRules.armorClass(),meleeBonus,meleeHitBonus,rangedBonus,rangedHitBonus}};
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
 function cloudMercView(body){
  if(tab===4){body.append(el('p','dc-empty','雲端傭兵目前提供限時跟隨招募。'));return;}
  if(!cloudBoard||cloudOwner!==window.activeCharacterId){body.append(el('p','dc-empty','讀取傭兵資料…'));return;}
  if(tab===2){
   const hired=contract();
   body.append(el('p','merc-meta',hired?hired.name+'｜Lv.'+hired.level+'｜剩餘 '+fmtTime(hired.until-Date.now()):'目前沒有招募傭兵。'));
   return;
  }
  if(tab===1){
   const price=el('input','merc-input');
   price.type='number';price.min=R.priceMin;price.max=R.priceMax;price.value=cloudBoard.mine??R.suggestPrice(window.activeCharacterLevel||1);
   price.setAttribute('aria-label','每小時鑽石價格');
   const save=button('登記目前角色',()=>{
    if(!price.checkValidity()||!price.value){price.reportValidity();return;}
    cloudAction(()=>window.TmCloud.registerMerc(Number(price.value),captureSnapshot()),'已儲存登記當下的角色資料。');
   });
   save.disabled=busy;
   body.append(el('p','merc-meta','每小時鑽石價格'),price,save);
   return;
  }
  if(!cloudBoard.board.length){body.append(el('p','dc-empty','目前沒有可招募的傭兵。'));return;}
  for(const merc of cloudBoard.board){
   const card=el('article','dc-product merc-card'),hours=el('select','merc-select');
   hours.setAttribute('aria-label','招募時數');
   for(const h of R.hours){const option=el('option','',h+' 小時');option.value=h;hours.append(option);}
   const hire=button('招募',()=>{
    if(hire.dataset.confirm!==hours.value){
     hire.dataset.confirm=hours.value;hire.textContent='確認支付 💎'+merc.price*Number(hours.value);return;
    }
    cloudAction(()=>window.TmCloud.hireMerc(merc,Number(hours.value)),'招募成功，傭兵分身將跟隨你。');
   });
   hours.onchange=()=>{hire.dataset.confirm='';hire.textContent='招募';};
   hire.disabled=busy||!!contract();
   card.append(el('h3','',merc.name),el('p','merc-meta',merc.role+'｜Lv.'+merc.level+'｜每小時 💎 '+merc.price),hours,hire);
   body.append(card);
  }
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
 function cloudShopView(body){
  const pending=window.TmCloud.pendingMercTicket();
  const card=el('article','dc-product merc-card');
  const buy=button(pending?'確認上次兌換':'兌換',redeemCloudTicket);
  buy.disabled=busy||(!pending&&(cloudPoints??0)<300);
  card.append(el('h3','','鑽石抽獎卷 ×1'),el('p','merc-meta','300 傭兵點數'),
   el('p','merc-meta',cloudPoints===null?'讀取雲端點數…':'雲端傭兵點數 '+cloudPoints.toLocaleString()),buy);
  body.append(card);
 }
 async function redeemCloudTicket(){
  if(busy)return;
  const token=generation,id=window.activeCharacterId;
  busy=true;
  render();
  try{
   const result=await window.TmCloud.redeemMercTicket();
   if(token===generation&&id===window.activeCharacterId){
    cloudPoints=result.points;
    notice='鑽石抽獎卷 ×1 已入帳。';
   }
  }catch(error){
   if(token===generation&&id===window.activeCharacterId)notice=error.message;
  }finally{
   busy=false;
   render();
  }
 }
 function boardView(body){
  body.append(el('p','dc-muted','雇用費用由你支付鑽石，傭兵公會抽 '+Math.round(R.feeRate*100)+'% 手續費。跟隨：傭兵跟著你打怪；任務：時間到領經驗與金幣。'));
  if(!board){body.append(el('div','dc-empty','載入中…'));return;}
  const k=contract(),active=k&&(k.mode==='follow'?k.until>Date.now():!k.claimed);
  if(active)body.append(el('div','dc-empty','你已經雇用了 '+k.name+'，合約結束或解約後才能再雇用。'));
  if(!board.length){body.append(el('div','dc-empty','目前沒有其他玩家登記傭兵。'));return;}
  const grid=el('div','dc-products merc-grid');
  for(const m of board){
   const card=el('article','dc-product merc-card');card.append(el('h3','',m.name),el('p','merc-meta',m.role+'｜Lv.'+m.level+(m.maxHp?'｜HP '+m.maxHp:'')),el('p','merc-meta','被雇用 '+m.hires+' 次'),el('span','dc-price','💎 '+m.price+' / 小時'));
   const hours=el('select','merc-select');hours.setAttribute('aria-label','雇用時數');for(const h of R.hours){const o=el('option','',h+' 小時');o.value=h;hours.append(o);}
   const mode=el('select','merc-select');mode.setAttribute('aria-label','雇用方式');for(const [v,l]of [['follow','跟隨打怪'],...R.missions.map(t=>['mission:'+t.id,'任務：'+t.name])]){const o=el('option','',l);o.value=v;mode.append(o);}
   const cost=el('p','merc-cost'),go=button('雇用',()=>{const h=+hours.value,total=m.price*h;if(armed!==m.id){armed=m.id;go.textContent='確認支付 💎'+total;return;}armed=null;const [kind,mission]=mode.value.split(':');run('/api/merc/hire',{mercId:m.id,hours:h,mode:kind,missionId:mission||null},'已雇用 '+m.name+'。');});
   const sync=()=>{const h=+hours.value;cost.textContent='合計 💎 '+(m.price*h)+'｜傭兵本人得點數 +'+R.points(h);armed=null;go.textContent='雇用';};hours.onchange=sync;mode.onchange=sync;sync();
   go.disabled=busy||active;card.append(hours,mode,cost,go);grid.append(card);
  }
  body.append(grid);
 }
 function registerView(body){
  const c=me();if(!c)return;
  body.append(el('p','dc-muted',online()?'把目前角色的資料（職業、等級、HP、武器）上傳到傭兵公告板。被雇用時由 AI 操控你的角色分身，你不用在線；雇主付的鑽石（扣除 '+Math.round(R.feeRate*100)+'% 手續費）和公會發的傭兵點數會直接進你的角色，信件會通知你。'
   :'單機模式：登記後，同帳號的其他角色可以在公告板雇用這個角色的分身。雇主付的鑽石（扣除 '+Math.round(R.feeRate*100)+'% 手續費）和公會發的傭兵點數會直接進這個角色。多人傭兵開放後，請再登記一次才會出現在其他玩家的公告板。'));
  const box=el('div','merc-register');
  box.append(el('p','merc-meta','目前角色：'+c.name+'｜'+c.role+'｜Lv.'+(window.activeCharacterLevel||c.level||1)));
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
  up.disabled=busy;box.append(up);
  if(mine){const off=button('撤下傭兵',()=>run('/api/merc/withdraw',{},'已從公告板撤下。',true));off.disabled=busy||!!mine.busyUntil;box.append(off);}
  body.append(box);
 }
 function contractView(body){
  const k=contract(),now=Date.now();
  if(!k){body.append(el('div','dc-empty','目前沒有雇用傭兵，到「傭兵公告板」挑一位吧。'));return;}
  const box=el('div','merc-register'),mission=R.missions.find(m=>m.id===k.missionId);
  box.append(el('h3','',k.name+'｜'+k.role+'｜Lv.'+k.level),el('p','merc-meta',k.mode==='follow'?'跟隨打怪':'任務：'+(mission?.name||'')+(mission?'（'+mission.note+'）':'')),el('p','merc-meta','雇用 '+k.hours+' 小時，支付 '+(k.mode==='mission'&&k.cost===0?'傭兵任務令牌 ×1':'💎 '+k.cost)));
  if(k.mode==='follow'){box.append(el('p','merc-meta',k.until>now?'剩餘 '+fmtTime(k.until-now):'合約已到期'));const end=button('解約',()=>run('/api/merc/dismiss',{},'已解約，傭兵離開了。'));end.disabled=busy;box.append(end);}
  else{
   const reward=R.missionReward(k.level,k.hours,k.missionId),done=k.until<=now,bar=el('div','merc-bar'),fill=el('span');fill.style.width=Math.min(100,Math.round((now-k.start)/(k.until-k.start)*100))+'%';bar.append(fill);
   box.append(bar,el('p','merc-meta',done?'任務完成！':'剩餘 '+fmtTime(k.until-now)),el('p','merc-meta','獎勵：經驗 +'+reward.experience.toLocaleString()+'、金幣 +'+reward.gold.toLocaleString()));
   const claim=button('領取獎勵',claimReward);claim.disabled=busy||!done;box.append(claim);
   const end=button('放棄任務',()=>run('/api/merc/dismiss',{},'已放棄任務。'));end.disabled=busy;box.append(end);
  }
  body.append(box);
 }
 function missionView(body){
  const k=contract(),active=!!(k&&(k.mode==='follow'?k.until>Date.now():!k.claimed)),tokens=()=> (window.OwnedInventory?.items||[]).filter(e=>e.key===R.missionTokenKey&&!e.slot).reduce((n,e)=>n+e.count,0);
  const freeLeft=()=>R.freeMissions-R.freeMissionsUsed(me()?.mercMissionDaily);
  const needsToken=()=>freeLeft()<=0;
  const payment=(merc,hours)=>needsToken()?'傭兵任務令牌 ×1':merc?'💎 '+merc.price*hours:'依傭兵與派遣時數計算';
  body.append(el('h2','','可接傭兵任務'),el('p','dc-muted','每天前 '+R.freeMissions+' 次接取免令牌，臺灣時間 05:00 重置。額外接取每次只消耗 1 枚傭兵任務令牌。完成後可在「我的傭兵」領獎。'));
  if(active){body.append(el('p','merc-meta','目前已有傭兵合約，完成或解約後才能接取下一個任務。'));if(k.mode==='mission')contractView(body);}
  const grid=el('div','dc-products merc-grid merc-missions');
  for(const mission of R.missions){
   const card=el('article','dc-product merc-card'),merc=el('select','merc-select'),hours=el('select','merc-select');merc.setAttribute('aria-label',mission.name+'的傭兵');hours.setAttribute('aria-label',mission.name+'的任務時數');
   for(const m of board||[]){const opt=el('option','',m.name+'｜Lv.'+m.level+'｜💎'+m.price+'/小時');opt.value=m.id;merc.append(opt);}
   if(!merc.options.length){const opt=el('option','',ready()?(board?'目前沒有可雇用傭兵':'載入傭兵中…'):'登入後選擇傭兵');opt.value='';merc.append(opt);}
   for(const h of R.hours){const opt=el('option','',h+' 小時');opt.value=h;hours.append(opt);}
   const reward=el('p','merc-meta'),cost=el('p','merc-cost'),reason=el('p','merc-meta');
   const selected=()=>board?.find(m=>String(m.id)===merc.value);
   const enoughDiamonds=(m,h)=>(me()?.diamonds||0)>=m.price*h;
   const canTake=useToken=>ready()&&!busy&&!active&&!!selected()&&needsToken()===useToken&&(useToken?tokens()>0:enoughDiamonds(selected(),Number(hours.value)));
   function accept(useToken){
    if(!canTake(useToken)){sync();return;}
    const m=selected(),h=Number(hours.value),key='mission:'+mission.id+':'+m.id+':'+h+':'+useToken;
    if(armed!==key){
     sync();
     armed=key;
     (useToken?useTokenButton:take).textContent='確認支付 '+payment(m,h);
     return;
    }
    armed=null;
    run('/api/merc/hire',{mercId:m.id,hours:h,mode:'mission',missionId:mission.id,useToken},'已接取「'+mission.name+'」，由 '+m.name+' 執行。',true);
   }
   const take=button('接取任務',()=>accept(false));
   const useTokenButton=button('使用傭兵令牌',()=>accept(true));
   const actions=el('div','merc-mission-actions');actions.append(take,useTokenButton);
   const sync=()=>{armed=null;take.textContent='接取任務';useTokenButton.textContent='使用傭兵令牌';const m=selected(),h=Number(hours.value);if(m){const r=R.missionReward(m.level,h,mission.id);reward.textContent='獎勵：經驗 +'+r.experience.toLocaleString()+'、金幣 +'+r.gold.toLocaleString();}else reward.textContent='獎勵依傭兵等級與派遣時數計算';
    cost.textContent='費用：'+payment(m,h);
    reason.textContent=!ready()?'請先進入遊戲':active?'已有進行中的傭兵合約':!m?(board?'目前沒有可雇用傭兵':'正在載入傭兵'):needsToken()?(tokens()>0?'可額外接取｜持有令牌 '+tokens()+' 枚':'免費接取已用完，缺少傭兵任務令牌'):!enoughDiamonds(m,h)?'鑽石不足':'今日免費接取剩餘 '+freeLeft()+'／'+R.freeMissions+' 次';take.disabled=!canTake(false);useTokenButton.disabled=!canTake(true);merc.disabled=hours.disabled=!ready()||busy||active;};
   merc.onchange=hours.onchange=sync;sync();card.append(el('h3','',mission.name),el('p','merc-meta',mission.note),merc,hours,reward,cost,reason,actions);grid.append(card);
  }
  body.append(grid);
 }
 function shopView(body){
  const c=me();body.append(el('p','dc-muted','傭兵點數由傭兵公會發放：你的角色登記成傭兵並被雇用就會得到，雇用時間越長點數越多。'));
  const grid=el('div','dc-products merc-grid');
  for(const s of R.shop){const item=itemOf(s.key),card=el('article','dc-product merc-card'),img=el('img','merc-item-icon');img.alt='';if(item?.icon)img.src=item.icon;
   const buy=button('兌換',()=>run('/api/merc/shop',{itemId:s.id},'已兌換 '+(item?.name||s.key)+' × '+s.count+'。'));buy.disabled=busy||(c?.mercPoints||0)<s.cost;
   card.append(img,el('h3','',(item?.name||s.key)+' × '+s.count),el('span','dc-price','⚔ '+s.cost+' 點'),buy);grid.append(card);}
  body.append(grid);
 }
 async function load(){if(cloudEconomy()||window.gameFlowState!=='playing')return;const token=generation;try{const r=await api().call('/api/merc/board');if(win&&token===generation){board=r.board;mine=r.mine;render();}}catch(e){if(win&&token===generation){notice=e.message;board=[];render();}}}
 async function run(route,data,ok,reload=false){if(busy)return;busy=true;render();try{await api().act(route,data);notice=ok;}catch(e){notice=e.message;}finally{busy=false;}reopen();if(reload||tab===0||tab===4)load();}
 // act() 會重新安裝存檔並重進遊戲，視窗要重新掛回畫面
 function reopen(){if(window.gameFlowState!=='playing'){close();return;}if(!win||!document.body.contains(win)){win=null;open(tab,true);}else render();}
 async function claimReward(){if(busy)return;busy=true;render();try{const r=await api().act('/api/merc/claim',{});const reward=r.reward||{experience:0,gold:0};if(reward.experience&&window.OwnedInventory)OwnedInventory.reward(reward.experience,[]);notice='任務完成：經驗 +'+reward.experience.toLocaleString()+'、金幣 +'+reward.gold.toLocaleString()+'。';window.GameChat?.say('傭兵任務完成，獲得經驗 '+reward.experience.toLocaleString()+'、金幣 '+reward.gold.toLocaleString()+'。','system');}catch(e){notice=e.message;}finally{busy=false;}reopen();}
 function open(startTab=0,keepNotice=false){if(window.gameFlowState!=='playing')return;tab=startTab;if(!keepNotice)notice='';generation++;armed=null;
  if(!win){win=el('section','diamond-commerce mercenary-window');win.setAttribute('role','dialog');win.setAttribute('aria-label','傭兵團');document.querySelector('.game').append(win);}
  cloudPoints=null;render();win.querySelector('.dc-close')?.focus();if(tab===3&&cloudEconomy())loadCloudPoints();else if(tab<2||tab===4)load();}
 // ---- 跟隨型傭兵：照合約生成／維持／到期離開 ----
 function landing(){for(let i=0;i<40;i++){const r=2+Math.floor(Math.random()*3),a=Math.random()*Math.PI*2,x=Math.round(worldX+Math.cos(a)*r),y=Math.round(worldY+Math.sin(a)*r);if(TeleportScrolls.canLand(x,y)&&!IslandMonsters.occupied(x,y))return [x,y];}return null;}
 function release(text){if(!bot)return;window.NpcSocial?.dismiss(bot);IslandMonsters.removeAlly(bot);bot=null;if(text)window.GameChat?.say(text,'system');}
 // 2026-11-18 使用者：合約到期通知雇主（跳提示＋系統訊息）；每份合約只通知一次（記在瀏覽器），離線期間到期的話下次上線通知
 function notifyExpired(){const k=contract();if(!k?.id||k.until>Date.now()||k.claimed)return;const key='lineage-merc-notified:'+k.id;try{if(localStorage.getItem(key))return;localStorage.setItem(key,'1');}catch{}
  const text=k.mode==='mission'?'傭兵任務完成：'+k.name+' 的「'+(R.missions.find(m=>m.id===k.missionId)?.name||'任務')+'」，請到 傭兵團 → 我的傭兵 領取獎勵。':'傭兵合約到期：'+k.name+' 向你道別後離開了，可以到傭兵團雇用新的傭兵。';
  if(typeof toast==='function')toast(text);window.GameChat?.say(text,'system');}
 function tick(){
  const owner=cloudEconomy()?window.activeCharacterId:null;
  if(owner!==cloudOwner){cloudOwner=owner;cloudBoard=null;if(owner)loadCloudBoard();}
  if(win&&(tab===2||tab===4&&contract()?.mode==='mission'))render();
  if(window.gameFlowState==='playing')notifyExpired();
  if(window.gameFlowState!=='playing'||!window.FakePlayers?.hireBot||!window.NpcSocial?.adopt){bot=null;return;}
  const k=contract();
  if(!k||k.mode!=='follow'||k.until<=Date.now()){if(bot&&bot.fp?.merc)release(null);return;}
  if(bot&&(bot.fp?.merc!==k.id||!IslandMonsters.botList.includes(bot)))bot=null;
  if(!bot){bot=IslandMonsters.botList.find(b=>b.fp?.merc===k.id)||null;
   if(!bot){const spot=landing();if(!spot)return;bot=FakePlayers.hireBot(k,spot[0],spot[1]);if(!bot)return;IslandMonsters.playEffect(169,bot.x,bot.y,movementTime());window.GameChat?.say('傭兵 '+k.name+' 報到，接下來 '+fmtTime(k.until-Date.now())+'跟著你行動。','system');}}
  if(bot.fp.hidden||bot.fp.vanish)return;
  if(!NpcSocial.party.includes(bot))NpcSocial.adopt(bot);
 }
 const style=document.createElement('style');style.textContent='.dc-merc-points{color:#f0c674;margin-left:14px}.merc-body{overflow:auto}.merc-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.merc-card{min-height:0;gap:8px}.merc-mission-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;width:100%}.merc-mission-actions button{max-width:100%;white-space:normal}.merc-card h3{margin:0;color:#f3dfa6}.merc-meta{margin:0;color:#cbb88a;font-size:14px}.merc-select,.merc-input{width:100%;min-height:36px;background:#122431;color:#eee1b8;border:1px solid #8a8c6c;box-sizing:border-box}.merc-cost{margin:0;color:#99dffc;font-size:13px}.merc-register{display:flex;flex-direction:column;gap:10px;max-width:520px}.merc-price-row{display:flex;align-items:center;gap:8px;white-space:nowrap}.merc-bar{height:12px;background:#0b1116;border:1px solid #68522e;border-radius:6px;overflow:hidden}.merc-bar span{display:block;height:100%;background:linear-gradient(90deg,#b8862f,#f0c674)}.merc-item-icon{width:40px;height:40px;object-fit:contain;image-rendering:pixelated}@media (max-width:700px){.merc-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dc-merc-points{margin-left:8px}}';document.head.append(style);
 setInterval(tick,1500);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&win){e.preventDefault();close();}});
 return {open,close,tick,get contract(){return contract();}};
})();window.Mercenary=Mercenary;
