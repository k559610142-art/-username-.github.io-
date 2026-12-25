// Summons, tamed monsters, zombies and elementals that follow the player and fight the player's target.
// Rules from Server_Game_2.jar skill/skillmode:
//  SUMMON_MONSTER (召喚術, no 召喚控制戒指): level < 32 → 81210, then one step every 4 levels up to 81228 (≥ 52); each costs 6,
//   room = CHA + 6. LESSER_ELEMENTAL／GREATER_ELEMENTAL (召喚屬性精靈／召喚強力屬性精靈): by elf element
//   地 45306／81053, 火 45303／81050, 水 45304／81051, 風 45305／81052, cost 7. 迷魅術 tames a tamable monster (DB npc.tamable)
//   not above the player's level, cost 6. 造屍術 raises a monster killed within 20 s nearby, cost 6. 釋放元素 releases them all.
// Allies live in IslandMonsters' list with spawn.ally (drawn like monsters, never targeted, never respawn) and move with the
// player between maps. Monsters do not attack allies in this web version; allies last 1 hour (summons／elementals) or until
// released. Damage uses NativeCombatRules.physical against the target's AC; kills give the player the usual rewards.
const Summons=(()=>{
 const SUMMON_IDS=[81210,81213,81216,81219,81222,81225,81228];
 const ELEMENTAL={地:[45306,81053],火:[45303,81050],水:[45304,81051],風:[45305,81052]};
 const LIFE=3600*1000;
 const hatchlings={'etcitem:42531':97023,'etcitem:42513':97022};
 const HATCHLING_COST=6;
 // 召喚控制戒指 (armor 20284／120284): SUMMON_MONSTER.start(pc, choice) — 31 choices, minimum level and cost per summon;
 // count = (CHA + 6 − used) ÷ cost, limited by remaining summon slots.
 const RING_IDS=Array.from({length:31},(_,i)=>81210+i);
 const RING_LEVEL=[28,28,28,32,32,32,36,36,36,40,40,40,44,44,44,48,48,48,52,52,52,56,56,56,60,60,60,64,68,72,72];
 const RING_COST=[8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,8,10,10,10,12,12,12,20,42,42,50];
 const normalId=()=>SUMMON_IDS[Math.min(SUMMON_IDS.length-1,Math.max(0,Math.floor(((window.activeCharacterLevel||1)-28)/4)))];
 const option=i=>i===-1?{id:normalId(),cost:6,level:0}:{id:RING_IDS[i],cost:RING_COST[i],level:RING_LEVEL[i]};
 let quantity=5,lastQuantity=5;
 let chosen=null,lastChosen=null; // lastChosen：上次在召喚控制戒指選單手選的（輔助系統自動召喚用）
 function summonTemplate(id){
  const npc=islandMonsterTemplates[id];
  return id===81240&&npc?{...npc,gfx:3049}:npc;
 }
 const hasRing=()=>OwnedInventory.items.some(e=>e.slot&&(e.key==='armor:20284'||e.key==='armor:120284'));
 function openMenu(){
  const overlay=document.querySelector('#panel'),content=document.querySelector('#panelContent');
  cancelPointerGesture({preserveNavigation:true});
  overlay.classList.remove('classic-panel','reference-menu-panel','game-catalog-panel','npc-shop-panel','map-overview-panel');
  overlay.setAttribute('aria-label','召喚術');overlay.querySelector('#close').hidden=false;overlay.hidden=false;
  const lv=window.activeCharacterLevel||1,free=room();
  const heading=uiElement('h2','','召喚術 · 選擇召喚獸'),intro=uiElement('p','summon-menu-intro','可用魅力 '+free+'（魅力＋6－已佔用）。選好後會立刻施放召喚術。'),list=uiElement('div','summon-menu');
  const label=uiElement('label','summon-menu-intro','本次最多召喚 '),limit=uiElement('select','');
  for(let n=1;n<=5;n++)limit.append(new Option(n+' 隻',String(n)));
  limit.value=String(lastQuantity);label.append(limit);
  function renderChoices(){
   list.replaceChildren();
   for(let i=-1;i<RING_IDS.length;i++){
    const {id,cost,level}=option(i),npc=summonTemplate(id);if(!npc)continue;
    const n=Math.min(summonCount(cost),Number(limit.value));
    const why=lv<level?'需要 '+level+' 級':!islandMonsterFrames[npc.gfx]?'沒有圖':!capacity().summonSlots?'召喚物已滿':!n?'魅力不足':'';
    const b=uiElement('button','',(i===-1?'普通召喚 · ':'')+npc.name+'　Lv.'+npc.level+'　體力 '+npc.hp+'　每隻魅力 '+cost+(why?'　（'+why+'）':'　× '+n));
    b.type='button';b.disabled=!!why;
    b.onclick=()=>{
     chosen=lastChosen=i;quantity=lastQuantity=Number(limit.value);
     closePanel();if(!PlayerSkills.cast(51))chosen=null;
    };
    list.append(b);
   }
  }
  limit.onchange=renderChoices;renderChoices();
  content.replaceChildren(heading,intro,label,list);overlay.scrollTop=0;
 }
 const menuStyle=document.createElement('style');menuStyle.textContent='.summon-menu{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}.summon-menu button{min-height:46px;padding:10px;text-align:left;background:#24342a;border:1px solid #a28b55;color:#f0dfb7;font-size:15px}.summon-menu button:disabled{opacity:.5}.summon-menu-intro{font-size:15px;line-height:1.7}';document.head.append(menuStyle);
 let owner=null,allies=[],pending=null;const corpses=[],previewProfiles=new Map();
 let shopOwner=null,shopPets=[],shopFlight=Promise.resolve();
 const now=()=>movementTime();
 function shopOperation(task){
  const character=window.activeCharacterId;
  const run=shopFlight.then(()=>task(character));
  shopFlight=run.catch(()=>{});
  return run;
 }
 function installShopPets(character,rows){
  if(window.gameFlowState!=='playing'||window.activeCharacterId!==character)return false;
  shopOwner=character;shopPets=rows.filter(row=>MythicPets.template(row.id));
  for(const active of allies.filter(a=>a.kind==='shopPet')){
   const profile=shopPets.find(row=>row.id===active.mob.spawn.npcId&&row.lease===active.mob.shopProfile.lease);
   if(profile){active.mob.shopProfile=profile;applyPetGrowth(active.mob);}
   else release(a=>a===active);
  }
  window.PetCollection?.refresh();
  return true;
 }
 function shopPetRpc(character,action,id,lease,xp){
  return window.TmCloud.shopPetState(action,id,lease,xp,character);
 }
 const shopDeathKey=(id,pet)=>'lineage-shop-pet-death:'+id+(pet?':'+pet:'');
 async function settleShopPetDeaths(){
  for(const row of window.GameEntry.characters){
   if(!row)continue;
   const prefix=shopDeathKey(row.id);
   for(const key of Object.keys(localStorage).filter(k=>k===prefix||k.startsWith(prefix+':'))){
   const raw=localStorage.getItem(key);
   if(!raw)continue;
   const {id,lease}=JSON.parse(raw);
   await shopPetRpc(row.id,'death',id,lease);
   if(localStorage.getItem(key)===raw)localStorage.removeItem(key);
   }
  }
 }
 function loadShopPets(){
  if(!window.TmCloud?.signedIn)return Promise.resolve();
  return shopOperation(async character=>{
   if(window.activeCharacterId!==character||window.gameFlowState!=='playing')return;
   await settleShopPetDeaths();
   installShopPets(character,await shopPetRpc(character,'list'));
  });
 }
 function toggleShopPet(id,autoCheck=null,recallOnly=false){
  return shopOperation(async character=>{
   if(!window.TmCloud?.signedIn||window.activeCharacterId!==character||window.gameFlowState!=='playing')return false;
   if(CharacterActions.dead)return false;
   tick();
   await settleShopPetDeaths();
   const saved=shopPets.find(row=>row.id===id);
   if(!saved)return false;
   if(autoCheck&&(!autoCheck()||allies.some(a=>a.kind==='shopPet'&&a.mob.spawn.npcId===id)))return false;
   if(saved.characterId===character&&(recallOnly||allies.some(a=>a.kind==='shopPet'&&a.mob.spawn.npcId===id))){
    const recalled=installShopPets(character,await shopPetRpc(character,'recall',id,saved.lease));
    if(recalled)window.AssistSystem?.rememberPet?.(id,true);
    return recalled;
   }
   if(recallOnly)return false;
   if(petSpaceError())throw Error(petSpaceError());
   MythicPets.register();
   const lease=crypto.randomUUID();
   const rows=await shopPetRpc(character,'summon',id,lease);
   const profile=rows.find(row=>row.id===id&&row.lease===lease);
   if(!installShopPets(character,rows)||!profile)return false;
   if((!autoCheck||autoCheck())&&create(id,worldX,worldY,0,'shopPet',undefined,undefined,{shopProfile:profile})){
    window.AssistSystem?.rememberPet?.(id);
    return true;
   }
   installShopPets(character,await shopPetRpc(character,'recall',id,lease));
   throw Error('寵物外觀未能載入，請重試。');
  });
 }
 function recordShopPet(mob,action){
  const character=mob.shopProfile.characterId,lease=mob.shopProfile.lease,id=mob.spawn.npcId;
  const deathKey=action==='death'?shopDeathKey(character,id):null;
  const deathRecord=JSON.stringify({id,lease});
  if(deathKey)try{localStorage.setItem(deathKey,deathRecord);}catch{/* The live request can still save the cooldown. */}
  shopOperation(async()=>{
   const xp=mob.shopProfile.xp;
   if(action==='gain'&&xp>=MonsterPetCollars.maxXpOf(mob.shopProfile))return;
   let rows;
   try{rows=await shopPetRpc(character,action,id,lease,xp);}
   catch{rows=await shopPetRpc(character,action,id,lease,xp);}
   if(deathKey&&localStorage.getItem(deathKey)===deathRecord)localStorage.removeItem(deathKey);
   const saved=rows.find(row=>row.id===id&&row.lease===lease);
   if(saved)mob.shopProfile=saved;
   installShopPets(character,rows);
  }).catch(error=>toast(error.message));
 }
 const dist=(a,b,x,y)=>Math.max(Math.abs(a-x),Math.abs(b-y));
 const cha=()=>PlayerClassStats.read().attributes.cha||0;
 const used=()=>allies.reduce((n,a)=>n+a.cost,0);
 const room=()=>cha()+6-used();
 const petCost=6,petLimit=3,summonLimit=5,totalLimit=8;
 const managedKinds=new Set(['summon','elemental','tame','zombie','hatchling']);
 function capacity(){
  const pets=activePetIds().length,summons=allies.filter(a=>managedKinds.has(a.kind)).length;
  const total=pets+summons,available=Math.max(0,totalLimit-total);
  const maxCha=cha()+6,spent=used(),free=Math.max(0,maxCha-spent);
  return {pets,summons,total,available,maxCha,spent,free,petLimit,summonLimit,totalLimit,
   petSlots:arenaBan()?0:Math.max(0,Math.min(available,petLimit-pets)),
   summonSlots:Math.max(0,Math.min(available,summonLimit-summons))};
 }
 // 競技場（無限大戰、世界 BOSS）內寵物一律留在寵物空間；進場前出戰的寵物記在 parked，離場後自動回來
 const petKinds=new Set(['collar','shopPet','pet','petReference']),arenaBan=()=>!!window.Colosseum?.inside;
 let parked=[];
 function back(p,shopProfile=null){
  const ally=create(p.id,worldX,worldY,0,p.kind,undefined,undefined,{quiet:true,shopProfile});
  if(ally&&p.hp)ally.mob.hp=Math.min(ally.mob.spawn.npc.hp,p.hp);
  return ally;
 }
 function parkPets(){
  if(arenaBan()){
   if(!allies.some(a=>petKinds.has(a.kind)))return;
   for(const {kind,mob} of allies)if((kind==='collar'||kind==='shopPet')&&mob.hp)parked.push({kind,id:mob.spawn.npcId,hp:mob.hp,lease:mob.shopProfile?.lease});
   release(a=>petKinds.has(a.kind));toast('競技場內不能召喚寵物，離場後會自動回來。');window.PetCollection?.refresh();
  }else if(parked.length&&!CharacterActions.dead){
   parked=parked.filter(p=>{
    if(allies.some(a=>a.kind===p.kind&&a.mob.spawn.npcId===p.id))return false;
    if(p.kind==='collar')return window.TdjSystems?.petActives.includes(p.id)&&!petCooldown(p.id)&&registeredPet(p.id)&&!window.AccountCollections.reserved('pets',p.id)&&!back(p);
    const profile=shopOwner===owner&&shopPets.find(row=>row.id===p.id&&row.lease===p.lease);
    return !!profile&&!back(p,profile);
   });
   window.PetCollection?.refresh();
  }
 }
 function petSpaceError(){
  if(arenaBan())return '競技場內不能召喚寵物，離場後會自動回來。';
  const c=capacity();
  if(!c.petSlots)return '寵物最多同時出戰 3 隻。';
  if(c.free<petCost)return '魅力不足，每隻寵物需要 6 點魅力。';
  return '';
 }
 function freePetSlots(){
  const c=capacity();
  return Math.min(c.petSlots,Math.floor(c.free/petCost));
 }
 function summonCount(cost){
  const c=capacity();
  return Math.min(c.summonSlots,Math.floor(c.free/cost));
 }
 function spot(x,y){
  for(let r=1;r<=3;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){const tx=x+dx,ty=y+dy;if(Math.max(Math.abs(dx),Math.abs(dy))!==r)continue;
   const t=tile(tx,ty);if(t&&!(t&128)&&!IslandMonsters.occupied(tx,ty)&&!allies.some(a=>a.mob.x===tx&&a.mob.y===ty)&&!(tx===worldX&&ty===worldY))return [tx,ty];}
  return [x,y];
 }
 function create(npcId,x,y,cost,kind,hp,shadow,{quiet=false,shopProfile=null}={}){
  if(petKinds.has(kind)&&arenaBan())return null;
  if(kind==='collar'||kind==='shopPet'){
   if(petSpaceError())return null;
   cost=petCost;
  }
  if(managedKinds.has(kind)&&(!Number.isSafeInteger(cost)||cost<6||!summonCount(cost)))return null;
  const species=kind==='collar'?MonsterPetCollars.species(npcId):kind==='shopPet'?MythicPets.species(npcId):npcId;
  const template=shadow?.npc||summonTemplate(species);
  if(!template||!islandMonsterFrames[template.gfx])return null;
  const growing=kind==='collar'||kind==='pet'||kind==='shopPet';
  const npc=growing?{...template,dmgup:0}:template;
  const [sx,sy]=shadow?[x,y]:spot(x,y);
  const spawn={mapId:window.activeMapId||0,spawnId:-npcId,zone:'召喚',count:1,npcId,group:0,point:[sx,sy],random:[0,0],bounds:[0,0,0,0],heading:0,respawn:[0,0],movement:0,npc,ally:true};
  if(shadow)spawn.shadow=true;
  if(kind==='pet'||kind==='shopPet')spawn.petPreview=true;
  const mob={spawn,region:[sx,sy,sx,sy],x:sx,y:sy,homeX:sx,homeY:sy,hp:Math.min(npc.hp,hp||npc.hp),mp:npc.mp,heading:4,rest:0,phase:Math.random()*1800,step:null,pack:null};
  mob.lastRegen=now();IslandNpcAi.reset(mob);mob.ready=0;
  if(kind==='pet'){
   const key=window.activeCharacterId+':'+npcId;
   if(!previewProfiles.has(key))previewProfiles.set(key,MythicPets.rollProfile());
   mob.previewProfile=previewProfiles.get(key);
  }
  if(shopProfile)mob.shopProfile=shopProfile;
  if(growing)applyPetGrowth(mob);
  if(spawn.petPreview)mob.petSkillReady=now()+1600;
  IslandMonsters.addAlly(mob);
  const a={mob,cost,kind,until:kind==='collar'||kind==='shopPet'||kind==='zombie'?Infinity:now()+(shadow?.duration??LIFE)};allies.push(a);
  if(!quiet)IslandMonsters.playEffect(169,sx,sy,now());
  return a;
 }
 function managed(){
  if(owner!==window.activeCharacterId||window.gameFlowState!=='playing')return [];
  const t=now();
  return allies.filter(a=>managedKinds.has(a.kind)&&a.mob.hp>0&&a.until>t);
 }
 function command(mode,one=null){
  const targets=managed().filter(a=>!one||one===a.mob);
  if(!targets.length)return false;
  if(mode==='release'){
   // Save the reduced roster and the AUTO switch together before removing world entities.
   const previous=allies;
   allies=allies.filter(a=>!targets.includes(a));
   let saved=false;
   try{saved=window.AssistSystem?.pauseSummons();}finally{if(!saved)allies=previous;}
   if(!saved)return false;
   for(const {mob} of targets){
    IslandMonsters.removeAlly(mob);
    IslandMonsters.playEffect(169,mob.x,mob.y,now());
   }
   window.toast?.('已解除召喚，自動召喚已關閉。');
   return true;
  }
  if(!['attack','follow','stay'].includes(mode))return false;
  for(const {mob} of targets){
   mob.summonMode=mode;
   if(mode!=='attack')mob.action=null;
   if(mode==='stay')mob.step=null;
  }
  return true;
 }
 function release(filter=()=>true){for(const a of allies.filter(filter)){IslandMonsters.removeAlly(a.mob);IslandMonsters.playEffect(169,a.mob.x,a.mob.y,now());}allies=allies.filter(a=>!filter(a));}
 function registeredPet(npcId){
  const profile=window.TdjSystems.petProfile(npcId);
  if(profile?.absorbed)return false;
  if(npcId<0)return !!profile;
  const key=MonsterPetCollars.byNpc.get(npcId)?.key;
  return !!key&&(OwnedInventory.collection.includes(key)||window.GameEntry?.characters?.some(row=>row?.collection?.includes(key)));
 }
 function applyPetGrowth(mob){
  const id=mob.spawn.npcId,npc=mob.spawn.npc;
  const profile=mob.shopProfile||mob.previewProfile;
  const base=profile?MythicPets.stats(id,profile):MonsterPetCollars.stats(id,window.TdjSystems.petProfile(id));
  const boost=(value,key)=>window.MonsterCards?.scale(value,key)??value;
  const stats={...base,maxHp:boost(base.maxHp,'petHp'),physicalAttack:boost(base.physicalAttack,'petAtk')};
  const gainedHp=stats.maxHp-(mob.petStats?.maxHp??npc.hp);
  npc.hp=Math.max(stats.maxHp,window.PetSkills?.bodyMax(mob)||0);
  mob.hp=Math.max(1,Math.min(npc.hp,mob.hp+gainedHp));
  npc.petAttack=stats.physicalAttack;
  npc.petCriticalRate=stats.criticalRate;
  npc.petAccuracy=stats.accuracy;
  npc.level=stats.level;
  if(profile)npc.gfx=MythicPets.gfxOf(id,stats.star);
  mob.petStats=stats;
  mob.petName=(profile||window.TdjSystems.petProfile(id))?.name||npc.name;
  mob.petLabel=mob.petName+(stats.star?' ★'+stats.star:'');
 }
 function useCollar(uid,key){
  const pet=MonsterPetCollars.byKey.get(key);
  if(!pet)return null;
  if(window.gameFlowState!=='playing'||CharacterActions.dead||OwnedInventory.owner!==window.activeCharacterId||
   !OwnedInventory.items.some(item=>item.uid===uid&&item.key===key&&!item.slot))return false;
  if(!OwnedInventory.registerPetCollar(uid,key))return false;
  toast('已登記 '+pet.name+'，資質 '+pet.aptitude+'。');
  return true;
 }
 function refreshPetGrowth(id){
  const ally=allies.find(a=>a.kind==='collar'&&a.mob.spawn.npcId===id);
  if(ally)applyPetGrowth(ally.mob);
  window.PetCollection?.refresh();
 }
 function refreshBattlePets(){for(const {mob} of allies)if(mob.petStats)applyPetGrowth(mob);}
 function petCooldown(npcId){
  return MonsterPetCollars.remainingCooldown(window.TdjSystems?.petProfile(npcId));
 }
 function toggleRegisteredPet(npcId){
  if(window.gameFlowState!=='playing'||CharacterActions.dead||OwnedInventory.owner!==window.activeCharacterId||!registeredPet(npcId))return false;
  tick();
  const current=allies.find(ally=>ally.kind==='collar'&&ally.mob.spawn.npcId===npcId);
  const pet=MonsterPetCollars.template(npcId);
  if(current?.mob.spawn.npcId===npcId){
   if(!window.TdjSystems.setPetActive(npcId,false))return false;
   release(ally=>ally===current);window.AssistSystem?.rememberPet?.(npcId,true);toast('已收回 '+(current.mob.petName||pet.name)+'。');return true;
  }

  if(petCooldown(npcId)){toast('寵物仍在召喚冷卻中。');return false;}
  if(window.AccountCollections.reserved('pets',npcId)){toast('此寵物正被同帳號的其他角色使用。');return false;}
  if(petSpaceError()){toast(petSpaceError());return false;}
  const ally=create(npcId,worldX,worldY,0,'collar',undefined,undefined,{quiet:true});
  if(!ally){toast('寵物無法召喚。');return false;}
  if(!window.TdjSystems.setPetActive(npcId)){release(other=>other===ally);toast('寵物狀態儲存失敗。');return false;}

  IslandMonsters.playEffect(169,ally.mob.x,ally.mob.y,now());
  window.AssistSystem?.rememberPet?.(npcId);
  toast('已召喚寵物 '+(ally.mob.petName||pet.name)+'。');
  return true;
 }
 function hatch(uid,key){
  const npcId=hatchlings[key];
  if(!npcId)return null;
  if(window.gameFlowState!=='playing'||CharacterActions.dead||OwnedInventory.owner!==window.activeCharacterId)return false;
  tick();
  const next=OwnedInventory.snapshot,index=next.findIndex(entry=>entry.uid===uid&&entry.key===key&&!entry.slot);
  if(index<0)return false;
  if(!summonCount(HATCHLING_COST)){toast('召喚空間不足，幼龍蛋未消耗。');return false;}
  const hatchling=create(npcId,worldX,worldY,HATCHLING_COST,'hatchling',undefined,undefined,{quiet:true});
  if(!hatchling){toast('幼龍無法出現，幼龍蛋未消耗。');return false;}
  if(--next[index].count===0)next.splice(index,1);
  if(!OwnedInventory.applyChange(next,{skipAutoSell:true})){
   IslandMonsters.removeAlly(hatchling.mob);
   allies=allies.filter(ally=>ally!==hatchling);
   return false;
  }
  IslandMonsters.playEffect(169,hatchling.mob.x,hatchling.mob.y,now());
  toast('成功孵化 '+hatchling.mob.spawn.npc.name+'，跟隨你戰鬥 1 小時。');
  return true;
 }
 function activeShadow(){
  if(owner!==window.activeCharacterId||window.gameFlowState!=='playing'||CharacterActions.dead)return null;
  return allies.find(a=>a.kind==='shadow'&&a.mob.hp&&a.until>now()&&a.mob.spawn.mapId===(window.activeMapId||0))?.mob||null;
 }
 function summonMythicPet(id,{reference=false}={}){
  if(window.gameFlowState!=='playing'||CharacterActions.dead||!window.activeCharacterId)return null;
  if(!reference){
   if(!MythicPets.byId.has(id))return null;
   if(MonsterPetCollars.remainingCooldown(previewProfiles.get(window.activeCharacterId+':'+id))){
    toast('寵物仍在召喚冷卻中。');return null;
   }
   MythicPets.register();
  }
  const npc=summonTemplate(id);
  if(!npc||!islandMonsterFrames[npc.gfx])return null;
  tick();
  const active=allies.find(a=>(a.kind==='pet'||a.kind==='petReference')&&a.mob.spawn.npcId===id);
  if(active)return active.mob;
  const pet=create(id,worldX,worldY,0,reference?'petReference':'pet',undefined,undefined,{quiet:true});
  if(!pet)return null;
  release(a=>(a.kind==='pet'||a.kind==='petReference')&&a!==pet);
  return pet.mob;
 }
 function previewPet(id){
  if(!['localhost','127.0.0.1'].includes(window.location.hostname))return null;
  return summonMythicPet(id,{reference:[45267,97022].includes(id)});
 }
 function prepareShadow(skill){
  const appearance=window.OilParasolAppearance;
  const [x,y]=spot(worldX,worldY);
  if(!appearance||!islandMonsterFrames[appearance.p.gfx]||x===worldX&&y===worldY)return null;
  return ()=>{
   tick();
   release(a=>a.kind==='shadow');
   const profile=PlayerClassStats.read(),cap=Math.max(1,Math.floor(maxHp/2));
   const npc={gfx:appearance.p.gfx,name:'油傘影分身',kind:'L1Monster',level:profile.level,hp:cap,mp:0,ac:NativeCombatRules.armorClass()};
   const {mob:shadow}=create(npc.gfx,x,y,0,'shadow',cap,{npc,duration:skill.duration*1000});
   IslandMonsters.playParasol('shadow',x,y,now(),{follow:shadow});
   const map=window.activeMapId||0;
   if(WorldMaps.monsterSafe(map,x,y))return;
   IslandNpcAi.playerActive();
   const nearby=IslandMonsters.around(worldX,worldY,skill.range).filter(m=>
    m.spawn.npc.kind==='L1Monster'&&!m.spawn.boss&&!/BOSS/i.test(m.spawn.npc.name)&&
    IslandNpcAi.canFight(m)&&!WorldMaps.monsterSafe(map,m.x,m.y)&&IslandCombat.clearShot(x,y,m.x,m.y));
   nearby.sort((a,b)=>dist(a.x,a.y,worldX,worldY)-dist(b.x,b.y,worldX,worldY));
   for(const mob of nearby.slice(0,4)){
    IslandNpcAi.provoke(mob,[]);
    mob.shadowTarget=shadow;mob.windup=null;mob.botEnemy=null;mob.alert=true;
   }
  };
 }

 // ---- skills (called by ClassBuffs before paying the cost; return an error text or a function that does the work) ----
 function protectedBoss(spawn){
  return !!spawn.minion||!!spawn.boss||(!spawn.bot&&/BOSS/i.test(spawn.npc.name||''));
 }
 function prepare(kind,skill){
  if(['summon','elemental','greater','tame','zombie'].includes(kind)&&!capacity().summonSlots)return '召喚物最多同時出戰 5 隻。';
  if(kind==='summon'&&hasRing()){
   // 召喚控制戒指: choose from the list first (no cost yet); the chosen entry is used by the next cast.
   if(chosen===null){openMenu();return {menu:true};}
   const {id,cost,level}=option(chosen);chosen=null;
   if((window.activeCharacterLevel||1)<level)return '等級不足，無法召喚。';
   const n=Math.min(quantity,summonCount(cost));quantity=5;
   if(n<1)return '魅力不足，無法再召喚。';
   const npc=summonTemplate(id);
   if(!npc||!islandMonsterFrames[npc.gfx])return '這種召喚獸目前沒有圖，無法召喚。';
   return ()=>{for(let k=0;k<n;k++)create(id,worldX,worldY,cost,'summon');};
  }
  if(kind==='summon'){
   const id=normalId();
   const n=summonCount(6);if(n<1)return '魅力不足，無法再召喚。';
   return ()=>{for(let k=0;k<n;k++)create(id,worldX,worldY,6,'summon');};
  }
  if(kind==='elemental'||kind==='greater'){
   const element=OwnedInventory.skills.element;const ids=ELEMENTAL[element];if(!ids)return '需要先選擇妖精屬性。';
   if(room()<7)return '魅力不足，無法再召喚。';
   return ()=>{create(ids[kind==='greater'?1:0],worldX,worldY,7,'elemental');};
  }
  if(kind==='tame'){
   const mob=IslandMonsters.target;if(!mob?.hp||dist(mob.x,mob.y,worldX,worldY)>(skill.range>0?skill.range:3))return '請先選擇範圍內的目標。';
   if(protectedBoss(mob.spawn))return '迷魅術對 BOSS 無效。';
   const npc=mob.spawn.npc;if(!(npc.raw?.tamable)||npc.level>(window.activeCharacterLevel||1))return '這隻怪物無法馴服。';
   if(room()<6)return '魅力不足，無法再馴服。';
   return ()=>{const hp=mob.hp;mob.hp=0;mob.step=null;const [mn,mx]=mob.spawn.respawn;mob.respawnAt=now()+1000*Math.max(monsterRespawnMinimum(mob.spawn.mapId),Math.min(mn,mx)+Math.random()*Math.abs(mx-mn));IslandMonsters.setTarget(null);create(mob.spawn.npcId,mob.x,mob.y,6,'tame',hp);};
  }
  if(kind==='zombie'){
   const t=now(),c=corpses.find(c=>t-c.time<20000&&c.mapId===(window.activeMapId||0)&&dist(c.x,c.y,worldX,worldY)<=5);
   if(!c)return '附近沒有可以造屍的屍體（20 秒內被打倒的怪物）。';
   if(room()<6)return '魅力不足，無法再召喚。';
   return ()=>{corpses.splice(corpses.indexOf(c),1);create(c.npcId,c.x,c.y,6,'zombie');};
  }
  if(kind==='release'){if(!managed().length)return '目前沒有召喚的對象。';return ()=>command('release');}
  return '不支援的召喚。';
 }
 function killed(mob){
  if(mob.spawn.ally){
   const ally=allies.find(a=>a.mob===mob);
   if(!ally)return;
   allies.splice(allies.indexOf(ally),1);
   IslandMonsters.removeAlly(mob);
   if(ally.kind==='collar'||ally.kind==='shopPet')window.AssistSystem?.rememberPet?.(mob.spawn.npcId,true);
   if(ally.kind==='collar'){
    if(!window.TdjSystems?.markPetDead(mob.spawn.npcId))toast('寵物狀態儲存失敗。');
    window.PetCollection?.refresh();
   }else if(mob.shopProfile)recordShopPet(mob,'death');
   else if(mob.previewProfile){
    mob.previewProfile.cooldownUntil=Date.now()+MonsterPetCollars.deathCooldownMs;
   }
   return;
  }
  growPets(mob);
  if(mob.spawn.resident||protectedBoss(mob.spawn)||mob.spawn.npc.raw?.cant_resurrect)return;
  corpses.unshift({npcId:mob.spawn.npcId,x:mob.x,y:mob.y,mapId:window.activeMapId||0,time:now()});corpses.length=Math.min(corpses.length,8);
 }
 // 怪物死亡時，有打到牠且還活著的出戰寵物各得 1 經驗，不論最後一擊是誰（island-monsters.js markDead 也會呼叫；名單用過即清，不會重複給）
 function growPets(mob){
  if(!mob.petGrowthAttackers)return;
  for(const ally of allies){
   if(mob.spawn.resident||mob.spawn.npc.kind!=='L1Monster'||!mob.petGrowthAttackers?.has(ally.mob)||!ally.mob.hp||!ally.mob.petStats)continue;
   const pet=ally.mob,previous=pet.petStats.level;
   let grew=false;
   if(pet.shopProfile)recordShopPet(pet,'gain');
   else if(pet.previewProfile){
    if(pet.previewProfile.xp<MonsterPetCollars.maxXpOf(pet.previewProfile)){pet.previewProfile.xp++;grew=true;}
   }else grew=window.TdjSystems.updatePet(pet.spawn.npcId,null,()=>window.GameEntry.saveActive());
   if(grew){
    applyPetGrowth(pet);
    const level=pet.petStats.level;
    if(level>previous)toast(pet.petName+' 升到 '+level+' 級。');
   }
  }
  delete mob.petGrowthAttackers;
 }

 // ---- ally AI (called from IslandMonsters.advance for spawn.ally) ----
 function enemyFor(mob){
  const t=window.ClassBuffs?.focusTarget?.()||IslandMonsters.target;
  if(t?.hp&&!t.spawn.ally&&dist(t.x,t.y,worldX,worldY)<=12)return t;
  return IslandMonsters.around(worldX,worldY,6).filter(m=>m.alert||m.windup||m.allyTarget).sort((a,b)=>dist(a.x,a.y,mob.x,mob.y)-dist(b.x,b.y,mob.x,mob.y))[0]||null;
 }
 // Straight step when nothing is in the way; otherwise follow the player's path finder (navigation.js findWalkingPath),
 // re-planned at most every 600 ms or when the goal moves, so walls do not make the ally swing back and forth.
 function moveToward(mob,tx,ty,t,stepToward){
  if(IslandCombat.clearShot(mob.x,mob.y,tx,ty)&&stepToward(mob,tx,ty,t)){mob.path=null;return true;}
  if(!mob.path||mob.pathGoal!==tx+','+ty&&t>=(mob.pathAt||0)){
   mob.pathAt=t+600;mob.pathGoal=tx+','+ty;
   mob.path=typeof findWalkingPath==='function'?findWalkingPath(mob.x,mob.y,tx,ty):null;
  }
  while(mob.path?.length&&mob.path[0][0]===mob.x&&mob.path[0][1]===mob.y)mob.path.shift();
  const next=mob.path?.[0];
  if(next&&stepToward(mob,next[0],next[1],t))return true;
  mob.path=null;return false;
 }
 function faceEnemy(mob,target){
  const dx=Math.sign(target.x-mob.x),dy=Math.sign(target.y-mob.y);
  const heading=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]].findIndex(([x,y])=>x===dx&&y===dy);
  if(heading>=0)mob.heading=heading;
 }
 function castPetSkill(mob,target,skill,t){
  faceEnemy(mob,target);
  const action={clip:'cast',start:t,end:t+1200,skill,target,released:false};
  mob.action=action;
  mob.ready=action.end;
  mob.petSkillReady=t+6500;
  setTimeout(()=>{
   if(!mob.hp||!target.hp||mob.action!==action||!allies.some(a=>a.mob===mob)||
      !IslandMonsters.hasMob(target)||mob.spawn.mapId!==target.spawn.mapId||
      dist(target.x,target.y,mob.x,mob.y)>skill.range||!IslandCombat.clearShot(mob.x,mob.y,target.x,target.y))return;
   action.released=true;
   if(!target.spawn.resident&&!target.allyTarget)target.allyTarget=mob;
   const before=target.hp;
   const base=window.ClassBuffs?.allyOut?.(mob,skill.damage)??skill.damage,damage=window.PetSkills?.damage(mob,base,target)??base;
   if(damage>0&&mob.petStats)(target.petGrowthAttackers??=new Set()).add(mob);
   IslandMonsters.damage(target,damage);
   if(target.hp<before)mob.lastPetSkillHit={name:skill.name,damage:before-target.hp};
  },600);
 }
 function update(mob,t,stepToward){
  if(mob.spawn.shadow)return;
  if(!mob.hp||mob.step)return;
  if(mob.summonMode==='stay')return;
  const npc=mob.spawn.npc,enemy=mob.summonMode==='follow'?null:enemyFor(mob);
  const target=mob.spawn.petPreview&&(enemy?.spawn.bot||enemy?.spawn.resident)?null:enemy;
  if(target){
   if(mob.action?.clip==='cast'&&t<mob.action.end)return;
   const skill=mob.spawn.petPreview&&npc.petSkill;
   if(skill&&t>=mob.petSkillReady&&t>=(mob.ready||0)&&!target.spawn.bot&&
      dist(target.x,target.y,mob.x,mob.y)<=skill.range&&IslandCombat.clearShot(mob.x,mob.y,target.x,target.y)){
    castPetSkill(mob,target,skill,t);return;
   }
   const range=Math.max(1,npc.ranged||1);
   if(dist(target.x,target.y,mob.x,mob.y)<=range&&IslandCombat.clearShot(mob.x,mob.y,target.x,target.y)){
    if(t<(mob.ready||0))return;
    faceEnemy(mob,target);
    const duration=(npc.attack||1000)*((window.ClassBuffs?.allyHasted?.(mob,t)??mob.petHasteUntil>t)?.755:1);mob.action={clip:'attack',start:t,end:t+duration};mob.ready=t+duration;
    const r=NativeCombatRules.physical(window.PetSkills?.attacker(npc)??npc,{ac:target.spawn.npc.ac||0,dodge:0,reduction:0,role:''});
    setTimeout(()=>{
     if(mob.summonMode==='stay'||mob.summonMode==='follow'||!target.hp||!mob.hp||!allies.some(a=>a.mob===mob))return;
     if(!target.spawn.resident&&!target.allyTarget)target.allyTarget=mob;
     if(r.hit&&r.damage>0){
      const before=target.hp;
      const base=window.ClassBuffs?.allyOut?.(mob,r.damage)??r.damage,damage=window.PetSkills?.damage(mob,base,target)??base;
      if(damage>0&&mob.petStats)(target.petGrowthAttackers??=new Set()).add(mob);
      IslandMonsters.damage(target,damage);
      if(mob.spawn.petPreview&&target.hp<before)target.petImpactAt=now();
     }
    },duration*.45);
    return;
   }
   moveToward(mob,target.x,target.y,t,stepToward);return;
  }
  if(dist(mob.x,mob.y,worldX,worldY)>2)moveToward(mob,worldX,worldY,t,stepToward);
 }
 // ---- monsters fighting back (called first in IslandNpcAi.update) ----
 // A monster hit by an ally attacks that ally (same NativeCombatRules.physical) until the ally dies, leaves 12 cells or the
 // player hits the monster (ClassBuffs.onHit／player-skills clear allyTarget). Returns true while it handles the monster.
 function drive(mob,t,stepToward){
  if(mob.shadowTarget&&mob.shadowTarget!==activeShadow())mob.shadowTarget=null;
  const a=mob.shadowTarget||mob.allyTarget;
  if(!a)return false;
  if(!a.hp||!allies.some(x=>x.mob===a)||dist(a.x,a.y,mob.x,mob.y)>12||mob.spawn.resident){mob.allyTarget=null;return false;}
  if(!mob.hp)return true;
  mob.alert=true;
  if(mob.step||t<(mob.ready||0))return true;
  const npc=mob.spawn.npc,range=Math.max(1,npc.ranged||1);
  const gap=dist(a.x,a.y,mob.x,mob.y);
  const skill=window.BossCombat?.is(mob)&&!window.ClassBuffs?.silenced(mob)?IslandNpcAi.pickSkill(mob,gap,t,range,true):null;
  if((skill||gap<=range)&&IslandCombat.clearShot(mob.x,mob.y,a.x,a.y)){
   const dx=Math.sign(a.x-mob.x),dy=Math.sign(a.y-mob.y);const h=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]].findIndex(([x,y])=>x===dx&&y===dy);if(h>=0)mob.heading=h;
   if(skill){
    const duration=IslandNpcAi.beginAttack(mob,skill,t);
    mob.ready=t+duration*(window.ClassBuffs?.slowed(mob)?1.33:1);
    const ownerId=window.activeCharacterId;
    setTimeout(()=>{
     if(!mob.hp||!a.hp||window.activeCharacterId!==ownerId||!allies.some(x=>x.mob===a)||!IslandMonsters.hasMob(mob)||
        dist(a.x,a.y,mob.x,mob.y)>IslandNpcAi.castRange(mob,skill,range)||!IslandCombat.clearShot(mob.x,mob.y,a.x,a.y))return;
     if(skill.type===3){IslandMonsters.summonMinions(mob,skill,now());return;}
     IslandMonsters.playEffect(skill.gfx||skill.spell?.gfx,a.x,a.y,now());
     BossCombat.splash(mob,skill,a);
    },duration*.45);
    return true;
   }
   const duration=npc.attack||1000;mob.action={clip:'attack',start:t,end:t+duration};mob.ready=t+duration*(window.ClassBuffs?.slowed(mob)?1.33:1);
   const r=NativeCombatRules.physical(npc,{ac:a.spawn.npc.ac||0,dodge:0,reduction:0,role:''});
   if(window.BossCombat)r.damage=BossCombat.scale(mob,null,r.damage);
   setTimeout(()=>{if(mob.hp&&a.hp&&(!a.spawn.shadow||activeShadow()===a)&&r.hit&&r.damage>0)hurt(a,r.damage);},duration*.45);
   return true;
  }
  if(!window.ClassBuffs?.rooted(mob))moveToward(mob,a.x,a.y,t,stepToward);
  return true;
 }
 function hurt(mob,amount){
  if(window.PetSkills?.evades(mob))return;
  amount=window.ClassBuffs?.allyIn?.(mob,amount)??amount;
  if(mob.petStats)amount=window.PetSkills?.guarded(amount)??amount;
  if(!(amount>0))return;
  mob.hp=Math.max(0,mob.hp-amount);window.CombatSound?.monsterHit?.(mob);
  if(!mob.hp){IslandMonsters.playEffect(169,mob.x,mob.y,now());window.toast?.((mob.petName||mob.spawn.npc.name)+' 倒下了。');killed(mob);}
 }

 // ---- follow the player across maps, expire, reset per character ----
 function tick(){
  const current=window.gameFlowState==='playing'?window.activeCharacterId:null;
  if(current!==owner){release();owner=current;corpses.length=0;parked=[];
   // Saved allies (entry-flow saveActiveCharacter → character.summons) come back next to the player.
   if(pending&&pending.id===current){for(const s of pending.list){
    if(!managedKinds.has(s.kind)||s.left===0)continue;
    const a=create(s.npcId,worldX,worldY,s.cost,s.kind,s.hp);if(a&&s.left!=null)a.until=now()+s.left;
   }}
   pending=null;
   if(current&&arenaBan())parked=(window.TdjSystems?.petActives||[]).filter(Boolean).map(id=>({kind:'collar',id})); // 在場內重新登入
   for(const pet of window.TdjSystems?.petActives||[])
   if(current&&!CharacterActions.dead&&pet&&!petCooldown(pet)&&registeredPet(pet)&&!window.AccountCollections.reserved('pets',pet))create(pet,worldX,worldY,0,'collar',undefined,undefined,{quiet:true});
  }
  if(!current)return;
  parkPets();
  const t=now();
  const shadowExpired=a=>a.kind==='shadow'&&(CharacterActions.dead||a.mob.spawn.mapId!==(window.activeMapId||0)||t>=a.until||!a.mob.hp);
  if(allies.some(shadowExpired))release(shadowExpired);
  for(const a of allies){
   const m=a.mob;if(!m.hp)continue;
   const lost=!IslandMonsters.hasMob(m)||(m.spawn.mapId||0)!==(window.activeMapId||0)||dist(m.x,m.y,worldX,worldY)>16;
   if(lost&&a.kind!=='shadow'){const [x,y]=spot(worldX,worldY);m.spawn.mapId=window.activeMapId||0;m.x=m.homeX=x;m.y=m.homeY=y;m.step=null;IslandMonsters.addAlly(m);}
  }
  const expired=a=>t>=a.until||!a.mob.hp||a.kind==='collar'&&!window.TdjSystems?.petActives.includes(a.mob.spawn.npcId);
  if(allies.some(expired))release(expired);
  for(const {kind,mob} of allies){
   if(kind!=='collar'&&kind!=='shopPet')continue;
   window.PetSkills?.tick(mob,mob.spawn.mapId===(window.activeMapId||0)&&!!enemyFor(mob),t);
  }
 }
 setInterval(tick,500);
 function snapshot(){const t=now();return allies.filter(a=>a.kind!=='shadow'&&a.kind!=='pet'&&a.kind!=='petReference'&&a.kind!=='shopPet'&&a.mob.hp).map(a=>({npcId:a.mob.spawn.npcId,hp:a.mob.hp,cost:a.cost,kind:a.kind,left:a.until===Infinity?null:Math.max(0,Math.round(a.until-t))}));}
 function restore(id,list){pending=Array.isArray(list)&&list.length?{id,list:list.filter(s=>s&&Number.isInteger(s.npcId)&&islandMonsterTemplates[s.npcId]&&s.hp>0).slice(0,12)}:null;}
 function releaseShopPet(id){
  return shopOperation(async character=>{
   if(character!==window.activeCharacterId||window.gameFlowState!=='playing'||shopOwner!==character||
      AssistSystem.snapshot.petTeam.includes(id)||activePetIds().includes(id)||
      !shopPets.some(p=>p.id===id&&!p.characterId))return false;
   let failure;
   try{await shopPetRpc(character,'release',id);}
   catch(error){failure=error;}
   // 回應中斷時只重讀，不重送刪除指令。
   const rows=await shopPetRpc(character,'list');
   if(failure&&rows.some(p=>p.id===id)){
    installShopPets(character,rows);
    throw failure;
   }
   return installShopPets(character,rows)&&!rows.some(p=>p.id===id);
  });
 }
 function absorbShopPet(id,source){
  return shopOperation(async character=>{
   if(character!==window.activeCharacterId)return false;
   const rows=await window.TmCloud.absorbShopPet(character,id,source);
   return installShopPets(character,rows);
  });
 }
 // 主寵或材料含商城寵物時，由伺服器一次扣除兩種寵物與費用。
 function promoteCloudPet(id,star,sources){
  return shopOperation(async character=>{
   if(character!==window.activeCharacterId)return false;
   return installShopPets(character,await window.TmCloud.promoteCloudPet(id,star,sources));
  });
 }
 function useShopPetXpCard(id,key,count){
  return shopOperation(async character=>{
   if(character!==window.activeCharacterId||activePetIds().includes(id))return false;
   return installShopPets(character,await window.TmCloud.useShopPetXpCard(id,key,count));
  });
 }
 function renameShopPet(id,name){
  return shopOperation(async character=>{
   if(character!==window.activeCharacterId)return false;
   return installShopPets(character,await window.TmCloud.renameShopPet(character,id,name));
  });
 }
 const activePetIds=()=>allies.filter(a=>a.kind==='collar'||a.kind==='shopPet').map(a=>a.mob.spawn.npcId);
 return {capacity,managed,command,hurt,get healingSummons(){return allies.filter(a=>['summon','elemental','tame','hatchling','zombie'].includes(a.kind)).map(a=>a.mob);},
 get battlePets(){return allies.filter(a=>a.kind==='collar'||a.kind==='shopPet').map(a=>a.mob);},petSpaceError,freePetSlots,releaseShopPet,absorbShopPet,promoteCloudPet,useShopPetXpCard,renameShopPet,activePetIds,refreshPetGrowth,refreshBattlePets,loadShopPets,toggleShopPet,get shopPets(){return shopOwner===window.activeCharacterId?shopPets:[];},
 get activeShopPet(){return allies.find(a=>a.kind==='shopPet')?.mob.spawn.npcId??null;},hatch,useCollar,registeredPet,petCooldown,toggleRegisteredPet,get activeRegisteredPet(){return allies.find(a=>a.kind==='collar')?.mob.spawn.npcId??null;},previewPet,prepare,prepareShadow,activeShadow,update,drive,killed,growPets,restore,get snapshot(){return owner===window.activeCharacterId?snapshot().filter(a=>a.kind!=='collar'):[];},release:()=>release(),get hudMobs(){return owner===window.activeCharacterId?allies.map(a=>a.mob):[];},get mobs(){return allies.map(a=>a.mob);},get list(){return allies.map(a=>({name:a.mob.spawn.npc.name,hp:a.mob.hp,kind:a.kind}))},get room(){return room();},hasRing:()=>hasRing(),useLast(){if(lastChosen===null)return false;chosen=lastChosen;quantity=lastQuantity;return true;},get lastName(){return lastChosen===null?null:lastChosen===-1?'普通召喚':islandMonsterTemplates[RING_IDS[lastChosen]]?.name||null;}};
})();window.Summons=Summons;
