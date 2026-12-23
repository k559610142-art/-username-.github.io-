// 寵物 MP 與星級技能。3～6 星依序習得，戰鬥中自動施放，狀態只存在本次召喚。
window.PetSkills=(()=>{
 const regen=2;
 const skills=[
  {key:'body',star:3,name:'霸体',mp:20,duration:30000,cooldown:40000,text:'30 秒內 HP 變為目前血量的 2 倍，結束時 HP 全滿。只對自身有效。'},
  {key:'dodge',star:4,name:'遊龍',mp:20,duration:30000,cooldown:40000,text:'30 秒內閃避 +50%。只對自身有效。'},
  {key:'aim',star:5,name:'神準',mp:30,duration:30000,cooldown:40000,text:'30 秒內全隊命中率 +50%。'},
  {key:'fall',star:6,name:'神隕',mp:40,duration:20000,cooldown:60000,text:'HP 降至 30% 時暴走 20 秒，每秒扣 1% HP，傷害提升 300%，對 BOSS 提升 100%。全隊同時只能 1 隻暴走。'}
 ];
 // 補助型專用。冷卻由目前角色的所有補助型寵物共用，效果不疊加。
 const supportSkills=[
  {key:'heal',star:3,name:'回春',mp:20,duration:0,cooldown:20000,text:'任一隊員 HP 低於 70% 時，角色與出戰寵物各回復最大 HP 的 10%。'},
  {key:'guard',star:4,name:'守護',mp:30,duration:20000,cooldown:40000,text:'20 秒內角色與出戰寵物受到的傷害減少 15%。'},
  {key:'shield',star:5,name:'庇佑',mp:40,duration:10000,cooldown:60000,text:'角色 HP 低於 30% 時，給予可吸收最大 HP 20% 傷害的護盾，持續 10 秒。'},
  {key:'rebirth',star:6,name:'涅槃',mp:50,duration:0,cooldown:300000,text:'角色受到致命傷害時不會倒下，HP 回復到最大值的 30%。'}
 ];
 const teamReady=new Map();
 const readyKey=skill=>window.activeCharacterId+':'+skill.key;
 let shield=null;
 // 收回再召喚不會重置冷卻與 MP。
 const memory=new Map();
 const memoryKey=mob=>window.activeCharacterId+':'+mob.spawn.npcId;
 const setOf=type=>type==='補助型'?supportSkills:skills;
 const learned=(star,type)=>setOf(type).filter(skill=>skill.star<=star);
 const active=(mob,key,t=movementTime())=>(mob?.petState?.until[key]||0)>t;
 const activeNames=mob=>setOf(mob?.petStats?.type).filter(skill=>active(mob,skill.key)).map(skill=>skill.name);
 // 霸体期間的暫時血量上限，成長重算時要保留。
 const bodyMax=mob=>mob?.petState?.until.body?mob.petState.bodyMax:0;
 function begin(mob,t){
  const saved=memory.get(memoryKey(mob)),max=mob.petStats.maxMp;
  const mp=saved?Math.min(max,saved.mp+Math.max(0,Math.floor((t-saved.at)/1000))*regen):max;
  mob.petState={mp,at:t,until:{},ready:saved?.ready||{},bodyMax:0};
 }
 const remember=mob=>memory.set(memoryKey(mob),{mp:mob.petState.mp,at:mob.petState.at,ready:mob.petState.ready});
 const team=()=>(window.Summons?.battlePets||[]).filter(mob=>mob.hp>0&&(mob.spawn.mapId||0)===(window.activeMapId||0));
 const canSupport=(mob,skill,t)=>mob.petStats?.type==='補助型'&&mob.petStats.star>=skill.star&&mob.petState?.mp>=skill.mp&&t>=(teamReady.get(readyKey(skill))||0);
 function castSupport(mob,skill,t){
  mob.petState.mp-=skill.mp;
  // 立即生效的技能在隊伍欄顯示 2 秒。
  mob.petState.until[skill.key]=t+(skill.duration||2000);
  teamReady.set(readyKey(skill),t+skill.cooldown);
  remember(mob);
  window.IslandMonsters?.playEffect?.(169,mob.x,mob.y,t);
 }
 // 由受傷流程觸發的技能，找一隻條件符合的寵物施放。
 function reactSupport(key){
  const t=movementTime(),skill=supportSkills.find(row=>row.key===key),mob=team().find(row=>canSupport(row,skill,t));
  if(mob)castSupport(mob,skill,t);
  return mob;
 }
 function healTeam(mob,skill,t){
  const pets=team();
  if(!(hp>0)||!(hp<maxHp*.7||pets.some(pet=>pet.hp<pet.spawn.npc.hp*.7)))return;
  castSupport(mob,skill,t);
  hp=Math.min(maxHp,hp+Math.max(1,Math.floor(maxHp/10)));
  for(const pet of pets)pet.hp=Math.min(pet.spawn.npc.hp,pet.hp+Math.max(1,Math.floor(pet.petStats.maxHp/10)));
  updateReferenceHud();
  window.GameEntry?.saveActive?.();
 }
 const guarded=amount=>amount>0&&team().some(mob=>active(mob,'guard'))?Math.max(1,Math.floor(amount*.85)):amount;
 function absorb(amount){
  if(!shield||shield.owner!==window.activeCharacterId||movementTime()>=shield.until)return amount;
  const taken=Math.min(amount,shield.left);
  shield.left-=taken;
  if(!shield.left){delete shield.mob.petState?.until.shield;shield=null;}
  return amount-taken;
 }
 // 角色存活且低於 30% 時補上護盾，擋的是之後的傷害。
 function protect(){
  if(!(hp>0&&hp<maxHp*.3))return;
  const mob=reactSupport('shield');
  if(mob)shield={owner:window.activeCharacterId,mob,left:Math.max(1,Math.floor(maxHp/5)),until:mob.petState.until.shield};
 }
 // 回傳免死後的 HP，0 代表沒有寵物能施放。
 function rebirth(){
  const mob=reactSupport('rebirth');
  if(!mob)return 0;
  window.toast?.((mob.petName||mob.spawn.npc.name)+' 施放涅槃，角色免於倒下。');
  return Math.max(1,Math.floor(maxHp*.3));
 }
 function tick(mob,fighting,t=movementTime()){
  const stats=mob.petStats;
  if(!stats||!mob.hp)return;
  if(!mob.petState)begin(mob,t);
  const state=mob.petState,npc=mob.spawn.npc;
  const seconds=Math.max(0,Math.floor((t-state.at)/1000));
  if(seconds){
   state.mp=Math.min(stats.maxMp,state.mp+seconds*regen);
   const draining=Math.max(0,Math.floor((Math.min(t,state.until.fall||0)-state.at)/1000));
   // 暴走扣血最低保留 1 HP，不會自己倒下。
   if(draining)mob.hp=Math.max(1,mob.hp-draining*Math.max(1,Math.floor(stats.maxHp/100)));
   state.at+=seconds*1000;
  }
  for(const skill of setOf(stats.type)){
   if(!state.until[skill.key]||t<state.until[skill.key])continue;
   delete state.until[skill.key];
   if(skill.key==='body'){npc.hp=stats.maxHp;mob.hp=stats.maxHp;}
  }
  if(stats.type==='補助型'){
   for(const skill of learned(stats.star,stats.type)){
    if(!canSupport(mob,skill,t))continue;
    if(skill.key==='heal')healTeam(mob,skill,t);
    else if(skill.key==='guard'&&fighting)castSupport(mob,skill,t);
   }
  }else if(fighting)for(const skill of learned(stats.star).reverse()){
   if(t<(state.ready[skill.key]||0)||state.mp<skill.mp)continue;
   if(skill.key==='fall'&&(mob.hp>stats.maxHp*.3||(window.Summons?.battlePets||[]).some(other=>other!==mob&&other.hp>0&&active(other,'fall',t))))continue;
   state.mp-=skill.mp;
   state.until[skill.key]=t+skill.duration;
   state.ready[skill.key]=t+skill.cooldown;
   if(skill.key==='body'){
    mob.hp*=2;
    state.bodyMax=npc.hp=Math.max(stats.maxHp,mob.hp);
   }
   window.IslandMonsters?.playEffect?.(169,mob.x,mob.y,t);
  }
  remember(mob);
 }
 const evades=(mob,rng=Math.random)=>active(mob,'dodge')&&rng()<.5;
 const damage=(mob,amount,target)=>active(mob,'fall')?amount*(window.BossCombat?.is(target)?2:4):amount;
 // 神準：角色與隊友命中率加 50 個百分點，寵物命中值加 50%，召喚物加同等的 d20 命中 10。
 const teamHit=()=>(window.Summons?.battlePets||[]).some(mob=>mob.hp>0&&active(mob,'aim'))?50:0;
 function attacker(npc){
  if(!teamHit())return npc;
  return npc.petAccuracy===undefined?{...npc,hit:(npc.hit||0)+10}:{...npc,petAccuracy:Math.floor(npc.petAccuracy*1.5)};
 }
 return {skills,supportSkills,learned,guarded,absorb,protect,rebirth,active,activeNames,bodyMax,tick,evades,damage,teamHit,attacker};
})();
