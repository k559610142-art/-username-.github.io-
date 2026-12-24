// 怪物卡片（MonsterCards）：掉落、鑲嵌、能力。
// 卡片代號：'12'＝一般卡，'12F'＝閃光，'12D'＝鑽石。
// 每張卡都有後台編號，持有人、鑲嵌位置與寄賣狀態只認後台（tianmo-monster-cards.sql）。存檔只留圖鑑紀錄與待入帳單號。
window.MonsterCards=(()=>{
 const defs=window.MONSTER_CARDS,finish=window.CARD_FINISH,byNo=new Map(defs.map(c=>[c.no,c])),byMob=new Map(defs.map(c=>[c.mob,c]));
 const tierName={N:'普通',R:'稀有',E:'英雄',B:'BOSS'},finishName={'':'一般',F:'閃光',D:'鑽石'};
 const slotOf={weapon:'武器',weapon2:'武器',armor:'盔甲',tshirt:'盔甲',pants:'盔甲',glove:'盔甲',helm:'頭盔',shield:'盾牌',cloak:'斗篷',boots:'長靴',necklace:'飾品',belt:'飾品',earring:'飾品',ring1:'飾品',ring2:'飾品',ring3:'飾品',ring4:'飾品'};
 const armorSlot={helmet:'helm',shirt:'tshirt',T:'tshirt',gloves:'glove',amulet:'necklace',ring:'ring1',ring2:'ring1',guarder:'shield'};
 const wornOrder=Object.keys(slotOf),bossLimit=3,removerCost=50;
 // 每百萬次的掉落機率：[一般卡, 特別版]
 const dropRate={N:[200,20],R:[100,10],E:[50,5],B:[5000,500]};
 const poisonDamage=10,reviveCooldown=600000;
 const clone=v=>JSON.parse(JSON.stringify(v)),empty=()=>({seen:[],claims:[],removal:null});
 function parse(id){
  const m=/^([1-9]\d{0,2})([FD]?)$/.exec(String(id)),card=m&&byNo.get(+m[1]);
  return card&&(!m[2]||finish.of(card)===m[2])?{card,finish:m[2],id:String(id)}:null;
 }
 const all=[...defs.map(c=>String(c.no)),...['F','D'].flatMap(f=>defs.filter(c=>finish.of(c)===f).map(c=>c.no+f))];
 const name=id=>{const p=parse(id);return p?p.card.name+(p.finish?finishName[p.finish]:'')+'卡':'未知卡片';};
 const bonusText=id=>{const p=parse(id);return p?.finish?finish.text(p.card,p.finish):'';};

 let owner='',state=empty(),ledger={cards:[],removers:0,ready:false},cache=null,busy=false,flushing=false;
 const limitedUntil={}; // 各類卡片達到後台每日上限後，10 分鐘再試
 const kind=id=>{const p=parse(id);return p.finish||(p.card.tier==='B'?'B':'N');};
 function clean(saved){
  const out=empty();
  if(!saved||typeof saved!=='object')return out;
  if(Array.isArray(saved.seen))out.seen=[...new Set(saved.seen.filter(id=>parse(id)))];
  if(Array.isArray(saved.claims))out.claims=saved.claims.filter(c=>c&&typeof c.id==='string'&&parse(c.card)).map(({id,card})=>({id,card}));
  if(saved.removal&&typeof saved.removal.id==='string'&&typeof saved.removal.uid==='string'&&parse(saved.removal.card))out.removal={id:saved.removal.id,uid:saved.removal.uid,card:saved.removal.card};
  return out;
 }
 function restore(id,saved){owner=id;state=clean(saved);noteSeen();touch();}
 function noteSeen(){const more=[...new Set(ledger.cards.map(c=>c.card))].filter(id=>!state.seen.includes(id));if(more.length)state={...state,seen:[...state.seen,...more]};}
 const isEmpty=s=>!s.seen.length&&!s.claims.length&&!s.removal;
 // 沒有卡片的角色不寫欄位，存檔與雲端內容維持原樣。
 function snapshot(){return isEmpty(state)?undefined:clone(state);}
 function touch(){cache=null;}

 const definition=key=>typeof INTERFACE_CATALOG==='undefined'?null:(touch.map??=new Map(INTERFACE_CATALOG.items.map(i=>[i.kind+':'+i.id,i]))).get(key);
 function category(row){
  const item=row&&(row.item||definition(row.key));
  if(!item||item.drillRate)return null;
  if(item.kind==='weapon')return '武器';
  return item.kind==='armor'?slotOf[armorSlot[item.type]||item.type]||null:null;
 }
 const online=()=>!!window.TmCloud?.signedIn&&!window.TmCloud.offlineOnly;
 const ledgerOn=uid=>ledger.ready&&online()?ledger.cards.filter(c=>c.gear===uid):[];
 function socketed(row){
  if(!row)return [];
  const slot=category(row),used=new Set(),out=[];
  for(const entry of ledgerOn(row.uid)){
   const p=parse(entry.card);
   if(!p||p.card.slot!==slot||used.has(p.card.no)||out.length>=(row.socketCount||0))continue;
   used.add(p.card.no);out.push({...p,serial:entry.id});
  }
  return out;
 }
 const has=row=>!!row&&ledgerOn(row.uid).length>0;
 const rows=()=>window.OwnedInventory?.owner===window.activeCharacterId?window.OwnedInventory?.items||[]:[];

 // 生效中的卡：同一種怪物只算一張，BOSS 卡最多 3 張，閃光／鑽石加成最多 6 張。
 function active(){
  if(cache)return cache;
  const seen=new Set(),cards=[],stats={},special={},fire=[],add=(to,k,v)=>{to[k]=(to[k]||0)+v;};
  let bosses=0,bonuses=0;
  const worn=rows().filter(r=>r.slot&&r.weaponBlessing!=='damaged').sort((a,b)=>wornOrder.indexOf(a.slot)-wornOrder.indexOf(b.slot));
  const native={hit:'hit_modifier',bowHit:'bow_hit_modifier'};
  const plain=new Set(['ac','hp','mp','hpr','mpr','str','dex','con','int','wis','cha','mr','modifier_dmg','bow_modifier_dmg','sp','reduction_dmg','defense_water','defense_fire','defense_wind','defense_earth']);
  for(const row of worn)for(const entry of socketed(row)){
   const {card}=entry;
   if(seen.has(card.no)||card.tier==='B'&&bosses>=bossLimit)continue;
   seen.add(card.no);if(card.tier==='B')bosses++;
   for(const {k,v} of card.eff){
    if(k==='fireHit')fire.push(v);
    else if(native[k]||plain.has(k))add(stats,native[k]||k,v);
    else add(special,k,v);
   }
   const extra=entry.finish&&bonuses<finish.limit;
   if(extra){
    bonuses++;
    for(const [k,v] of Object.entries(finish.get(card,entry.finish)))
     if(k==='dmg'){add(stats,'modifier_dmg',v);add(stats,'bow_modifier_dmg',v);}else add(stats,k,v);
   }
   cards.push({...entry,uid:row.uid,extra});
  }
  return cache={cards,stats,special,fire,bosses,bonuses};
 }
 const value=key=>active().special[key]||0;

 // ---- 鑲嵌規則 ----
 function wornConflict(cards,others){
  const used=new Set(others.flatMap(row=>socketed(row).map(c=>c.card.no)));
  const twice=cards.find(c=>used.has(c.card.no));
  if(twice)return '「'+twice.card.name+'卡」已鑲在身上，同一種卡片只能鑲嵌一張。';
  const count=[...others.flatMap(socketed),...cards].filter(c=>c.card.tier==='B').length;
  return cards.some(c=>c.card.tier==='B')&&count>bossLimit?'BOSS 卡全身最多鑲嵌 '+bossLimit+' 張。':'';
 }
 function equipError(next,uid){
  const target=next.find(r=>r.uid===uid);
  if(!target?.slot)return '';
  return wornConflict(socketed(target),next.filter(r=>r.slot&&r.uid!==uid));
 }
 function insertError(row,id){
  const p=parse(id),slot=category(row);
  if(!row||!p||!slot)return '找不到裝備或卡片。';
  if(row.weaponBlessing==='damaged')return '毀損的裝備無法鑲嵌。';
  if(p.card.slot!==slot)return '這張卡只能鑲在'+p.card.slot+'。';
  const placed=socketed(row);
  if(placed.length>=(row.socketCount||0))return '這件裝備沒有空的孔。';
  if(placed.some(c=>c.card.no===p.card.no))return '同一種卡片只能鑲嵌一張。';
  return row.slot?wornConflict([p],rows().filter(r=>r.slot&&r.uid!==row.uid)):'';
 }
 function gearUids(){
  const uids=new Set();
  const add=list=>{for(const r of Array.isArray(list)?list:[])if(r?.uid)uids.add(r.uid);};
  add(rows());add(window.OwnedInventory?.warehouse);
  for(const c of window.GameEntry?.characters||[])if(c&&c.id!==window.activeCharacterId)add(c.inventory);
  return uids;
 }
 // 裝備已不存在的卡片視為回到卡片冊。
 function freeCards(){const uids=gearUids();return ledger.ready&&online()?ledger.cards.filter(c=>!c.gear||!uids.has(c.gear)):[];}
 function counts(){
  const out={};
  for(const c of freeCards())out[c.card]=(out[c.card]||0)+c.count;
  return out;
 }
 // 擁有的卡：卡片冊加上已鑲在裝備上的，寄賣中的不算。
 function owned(){
  const out={};
  if(ledger.ready&&online())for(const c of ledger.cards)out[c.card]=(out[c.card]||0)+c.count;
  return out;
 }
 const seen=id=>state.seen.includes(id)||ledger.cards.some(c=>c.card===id);
 // 可寄賣的卡：每種列一張，交給後台核對。
 const sellable=()=>{const by=new Map(freeCards().map(c=>[c.card,c]));return all.filter(id=>by.has(id)).map(id=>({uid:by.get(id).id,key:lootPrefix+id,count:1}));};

 // ---- 後台 ----
 const errorText={TM_CARD_REMOVER:'沒有卡片移除道具，請到傭兵商店兌換（'+removerCost+' 傭兵點數）。',TM_CARD_GEAR:'裝備尚未同步到後台，請稍後再試。',TM_CARD_PLACED:'這張卡片已鑲在其他裝備上。',
  TM_CARD_SOCKET:'這件裝備沒有空的孔。',TM_CARD_DUPLICATE:'同一種卡片只能鑲嵌一張。',TM_CARD_GONE:'後台找不到這張卡片，請重新登入。',TM_NO_MERC_POINTS:'傭兵點數不足，需要 '+removerCost+' 點。',
  TM_TRADE_RESTRICTED:'此帳號無法使用傭兵商店。'};
 const explain=error=>errorText[Object.keys(errorText).find(k=>String(error?.message).includes(k))]||(error?.code==='PGRST202'?'卡片後台尚未開放，請等待更新。':'連線失敗，請稍後再試。');
 function installLedger(result){
  if(!result||!Array.isArray(result.cards))throw Error('TM_CARD_FORMAT');
  ledger={cards:result.cards.filter(c=>c&&typeof c.id==='string'&&parse(c.card)).map(({id,card,gear,count})=>({id,card,gear:gear||null,count:Number(count)||1})),
   removers:Number(result.removers)||0,ready:result.ready===true};
  if(window.gameFlowState==='playing')noteSeen();
  touch();refreshStats();
 }
 function resetLedger(){ledger={cards:[],removers:0,ready:false};touch();}
 // 進入角色前先讀取；讀不到就當作尚未開放，卡片不掉落也不生效。
 async function load(id){
  try{installLedger(await window.TmCloud.monsterCards('list',{},id));}
  catch{resetLedger();}
 }
 // 交易所買賣後更新；讀取失敗時保留原本內容，下一次操作仍由後台核對。
 async function reload(){
  if(!online())return;
  try{installLedger(await window.TmCloud.monsterCards('list'));notify();}catch{}
 }
 function refreshStats(){
  if(window.gameFlowState!=='playing'||window.OwnedInventory?.owner!==window.activeCharacterId)return;
  window.DBGameRules?.syncVitals();window.stats?.();syncPets();
 }
 let petStamp='';
 function syncPets(){
  const stamp=owner+'/'+value('petHp')+'/'+value('petAtk');
  if(stamp===petStamp)return;
  petStamp=stamp;
  window.Summons?.refreshBattlePets?.();
 }
 const save=()=>window.GameEntry?.saveActive?.();
 async function flushClaims(){
  if(flushing||!state.claims.length||!online()||!ledger.ready||window.gameFlowState!=='playing')return;
  flushing=true;
  const who=owner;
  try{
   for(const claim of state.claims.filter(c=>!(limitedUntil[kind(c.card)]>Date.now())).slice(0,10)){
    if(limitedUntil[kind(claim.card)]>Date.now())continue;
    const result=await window.TmCloud.monsterCards('claim',{id:claim.id,card:claim.card});
    if(owner!==who)return;
    if(result.limited){limitedUntil[kind(claim.card)]=Date.now()+600000;continue;} // 超過後台每日上限，留到之後再入帳
    installLedger(result);
    state={...state,claims:state.claims.filter(c=>c.id!==claim.id)};save();
    window.toast?.('獲得「'+name(claim.card)+'」！');
   }
  }catch{}finally{flushing=false;notify();}
 }
 const notify=()=>{window.refreshEquipmentCollection?.();window.MonsterCardsUI?.refresh();};
 async function exclusive(work){
  if(busy)return '上一個動作還在處理中。';
  busy=true;
  try{return await work()||'';}catch(error){return explain(error);}finally{busy=false;notify();}
 }
 const gear=uid=>rows().find(r=>r.uid===uid);
 // 鑲嵌。成功回傳空字串，失敗回傳原因。
 function insert(uid,id){return exclusive(async()=>{
  const row=gear(uid),error=insertError(row,id);
  if(error)return error;
  const card=freeCards().find(c=>c.card===id);
  if(!card)return '卡片冊裡沒有這張卡。';
  if(!save())return '存檔失敗，請稍後再試。';
  await window.TmCloud.flush();
  installLedger(await window.TmCloud.monsterCards('insert',{id:card.id,gear:uid}));
  window.toast?.('已鑲嵌「'+name(id)+'」。');
 });}
 // 拔卡：每次消耗 1 個後台的卡片移除道具，卡片回到卡片冊。
 function remove(uid,id){return exclusive(async()=>{
  const row=gear(uid),entry=socketed(row).find(c=>c.id===id);
  if(!entry)return '這件裝備沒有鑲這張卡。';
  if(!online())return '移除卡片需要登入雲端帳號。';
  if(!ledger.ready)return '卡片後台尚未開放，請等待更新。';
  // 中斷後重試沿用同一張單據，不會重複扣道具。
  const same=state.removal?.uid===uid&&state.removal.card===id;
  if(!same&&ledger.removers<1)return errorText.TM_CARD_REMOVER;
  const removal=same?state.removal:{id:crypto.randomUUID(),uid,card:id};
  state={...state,removal};save();
  installLedger(await window.TmCloud.monsterCards('remove',{id:entry.serial,request:removal.id,gear:uid,card:id}));
  state={...state,removal:null};save();
  window.toast?.('已取下「'+name(id)+'」，放回卡片冊。');
 });}
 const buyKey=()=>'lineage-card-remover-buy:'+window.activeCharacterId;
 async function buyRemover(){
  const request=localStorage.getItem(buyKey())||crypto.randomUUID();
  localStorage.setItem(buyKey(),request);
  try{
   const result=await window.TmCloud.monsterCards('buy',{request});
   localStorage.removeItem(buyKey());installLedger(result);notify();
   return result;
  }catch(error){
   if(/TM_NO_MERC_POINTS|TM_TRADE_RESTRICTED/.test(String(error?.message))||error?.code==='PGRST202')localStorage.removeItem(buyKey());
   throw Error(explain(error));
  }
 }

 // ---- 掉落 ----
 const lootPrefix='monster-card:',isLoot=drop=>typeof drop?.key==='string'&&drop.key.startsWith(lootPrefix);
 const wild=mob=>{const s=mob?.spawn;return !!s&&!s.resident&&!s.ally&&!s.bot&&!s.decoration&&!mob.master;};
 const cardOf=mob=>{const s=mob?.spawn;return byMob.get(s?.npc?.name||(typeof islandMonsterTemplates!=='undefined'?islandMonsterTemplates[s?.npcId]?.name:''));};
 function dropList(mob){
  const card=wild(mob)&&cardOf(mob);
  if(!card||!online()||!ledger.ready)return [];
  const [normal,special]=dropRate[card.tier];
  return [[String(card.no),normal],[card.no+finish.of(card),special]].map(([id,chance])=>({id,chance,name:name(id)}));
 }
 function roll(mob,rng=Math.random){
  return dropList(mob).filter(d=>rng()*1000000<d.chance).map(d=>({key:lootPrefix+d.id,count:1,name:d.name}));
 }
 function credit(loot){
  const next=clone(state);
  for(const drop of loot){
   const id=drop.key.slice(lootPrefix.length);
   if(!parse(id))continue;
   for(let i=0;i<drop.count;i++)next.claims.push({id:crypto.randomUUID(),card:id});
   if(!next.seen.includes(id))next.seen.push(id);
  }
  return next;
 }

 // ---- 戰鬥能力 ----
 const raceRules=[['不死',/骷髏|殭屍|食屍|幽靈|巫妖|死亡騎士|木乃伊|亡靈|吸血鬼|死神/],['龍族',/龍/],['妖魔',/妖魔|哥布林|歐吉|食人妖|地靈/],['昆蟲',/蜘蛛|蟻|蠍|蜂|蟲|蜈蚣|蠅|蟑螂/],['水族',/魚|鱷|蜥蜴|蛙|蟹|水母|鯊/],
  ['獸族',/狼|熊|虎|豹|犬|牛|鹿|豬|兔|獅|猩|鼠|鳥|鷹|羊/],['植物',/樹|花|草|蘑菇|安特/],['元素',/精靈王|屬性|高崙|火焰|冰|石像/],['惡魔',/惡魔|魔|眼/],['人形',/騎士|法師|戰士|士兵|弓箭手|刺客|將軍|巨人|人/]];
 const raceCache=new Map();
 function race(mob){
  const npc=mob?.spawn?.npc;
  if(!npc?.name)return '';
  const known=byMob.get(npc.name)?.race;
  if(known)return known;
  if(!raceCache.has(npc.name))raceCache.set(npc.name,[1,3].includes(npc.raw?.undead??npc.undead)?'不死':raceRules.find(([,r])=>r.test(npc.name))?.[0]||'');
  return raceCache.get(npc.name);
 }
 const isBoss=mob=>!!mob?.spawn?.boss||/BOSS/i.test(mob?.spawn?.npc?.name||'');
 // 角色造成的傷害（普攻與技能；寵物、持續傷害不算）
 function outgoing(mob,amount){
  if(!(amount>0)||!mob?.spawn)return amount;
  const s=active().special;
  let pct=s.allDmg||0;
  if(!mob.spawn.bot&&!mob.spawn.resident)pct+=(s['vs'+race(mob)]||0)+(s[mob.spawn.npc.size==='large'?'vsLarge':'vsSmall']||0);
  return pct?Math.floor(amount*(1+pct/100)):amount;
 }
 function strike(mob,amount,rng=Math.random){
  let total=outgoing(mob,amount);
  const critical=total>0&&rng()*100<value('crit');
  if(critical)total=Math.floor(total*1.5);
  if(total>0)for(const damage of active().fire)if(rng()*100<5)total+=damage;
  return {amount:total,critical};
 }
 function incoming(mob,amount){
  const pct=mob?.spawn&&!mob.spawn.bot?value('from'+race(mob)):0;
  return pct&&amount>0?Math.max(1,Math.floor(amount*(1-Math.min(50,pct)/100))):amount;
 }
 const poisons=new Map();
 function afterHit(mob,dealt,rng=Math.random){
  const s=active().special;
  if(!(dealt>0)||!mob?.spawn||mob.spawn.resident)return;
  const chance=key=>s[key]&&rng()*100<s[key],t=movementTime();
  if(s.drain&&hp>0&&hp<maxHp&&chance('drain')){hp=Math.min(maxHp,hp+Math.max(1,Math.min(30,Math.floor(dealt*.05))));window.stats?.();}
  if(chance('splash'))for(const other of IslandMonsters.around(mob.x,mob.y,1))
   if(other!==mob&&other.hp>0&&wild(other)&&(other.spawn.mapId||0)===(mob.spawn.mapId||0))IslandMonsters.damage(other,Math.max(1,Math.floor(dealt*.3)));
  if(!mob.hp||mob.spawn.bot)return;
  if(chance('execute')&&!isBoss(mob)){IslandMonsters.damage(mob,mob.hp);return;}
  if(chance('poison'))poisons.set(mob,{until:t+5000,next:poisons.get(mob)?.next||t+1000,who:owner});
  if(chance('slow'))window.ClassBuffs?.mark?.(mob,29,3000);
  if(!isBoss(mob)&&chance('paralyze'))mob.ready=Math.max(mob.ready||0,t+1000);
 }
 function tickPoison(){
  const t=movementTime();
  for(const [mob,d] of poisons){
   if(window.gameFlowState!=='playing'||d.who!==window.activeCharacterId||!mob.hp){poisons.delete(mob);continue;}
   if(t>=d.next&&d.next<=d.until){d.next+=1000;IslandMonsters.damage(mob,poisonDamage);}
   if(d.next>d.until)poisons.delete(mob);
  }
 }
 function onKill(){
  const s=active().special;
  if(!(hp>0)||!s.killHp&&!s.killMp)return;
  hp=Math.min(maxHp,hp+(s.killHp||0));mp=Math.min(maxMp,mp+(s.killMp||0));
 }
 const reviveAt=new Map();
 function revive(rng=Math.random){
  const chance=value('revive'),t=Date.now();
  if(!chance||t<(reviveAt.get(owner)||0)||rng()*100>=chance)return 0;
  reviveAt.set(owner,t+reviveCooldown);
  window.toast?.('「不死鳥卡」發動，原地復活！');
  return Math.max(1,Math.floor(maxHp*.3));
 }
 const scale=(amount,key)=>{const pct=value(key);return pct&&amount>0?Math.floor(amount*(1+pct/100)):amount;};
 const expRate=mob=>1+(value('expAll')+value('exp'+race(mob)))/100;
 if(typeof setInterval==='function'){setInterval(tickPoison,250);setInterval(flushClaims,20000);}
 return {defs,all,parse,name,effects:id=>{const p=parse(id);return p?[...p.card.eff.map(e=>e.t),...(p.finish?[finishName[p.finish]+'：'+bonusText(id)]:[])].join('、'):'';},bonusText,tierName,finishName,category,socketed,has,active,value,stats:()=>active().stats,equipError,insertError,
  restore,snapshot,touch,sellable,reload,get state(){return state;},install(next){state=next;touch();},
  load,resetLedger,flushClaims,insert,remove,buyRemover,counts,owned,seen,get removers(){return ledger.removers;},get ready(){return online()&&ledger.ready;},get busy(){return busy;},get pendingClaims(){return state.claims.length;},
  isLoot,roll,dropList,credit,race,outgoing,strike,incoming,afterHit,tickPoison,onKill,revive,scale,expRate,syncPets,limits:{boss:bossLimit,finish:finish.limit,removerCost}};
})();
