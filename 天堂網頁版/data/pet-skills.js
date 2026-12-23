// 寵物 MP 與星級技能。3～6 星依序習得，戰鬥中自動施放，狀態只存在本次召喚。
window.PetSkills=(()=>{
 const regen=2;
 const skills=[
  {key:'body',star:3,name:'霸体',mp:20,duration:30000,cooldown:40000,text:'30 秒內 HP 變為目前血量的 2 倍，結束時 HP 全滿。只對自身有效。'},
  {key:'dodge',star:4,name:'遊龍',mp:20,duration:30000,cooldown:40000,text:'30 秒內閃避 +50%。只對自身有效。'},
  {key:'aim',star:5,name:'神準',mp:30,duration:30000,cooldown:40000,text:'30 秒內全隊命中率 +50%。'},
  {key:'fall',star:6,name:'神隕',mp:40,duration:20000,cooldown:60000,text:'HP 降至 30% 時暴走 20 秒，每秒扣 1% HP，傷害提升 300%，對 BOSS 提升 100%。全隊同時只能 1 隻暴走。'}
 ];
 // 收回再召喚不會重置冷卻與 MP。
 const memory=new Map();
 const memoryKey=mob=>window.activeCharacterId+':'+mob.spawn.npcId;
 const learned=star=>skills.filter(skill=>skill.star<=star);
 const active=(mob,key,t=movementTime())=>(mob?.petState?.until[key]||0)>t;
 const activeNames=mob=>skills.filter(skill=>active(mob,skill.key)).map(skill=>skill.name);
 // 霸体期間的暫時血量上限，成長重算時要保留。
 const bodyMax=mob=>mob?.petState?.until.body?mob.petState.bodyMax:0;
 function begin(mob,t){
  const saved=memory.get(memoryKey(mob)),max=mob.petStats.maxMp;
  const mp=saved?Math.min(max,saved.mp+Math.max(0,Math.floor((t-saved.at)/1000))*regen):max;
  mob.petState={mp,at:t,until:{},ready:saved?.ready||{},bodyMax:0};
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
  for(const skill of skills){
   if(!state.until[skill.key]||t<state.until[skill.key])continue;
   delete state.until[skill.key];
   if(skill.key==='body'){npc.hp=stats.maxHp;mob.hp=stats.maxHp;}
  }
  if(fighting)for(const skill of learned(stats.star).reverse()){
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
  memory.set(memoryKey(mob),{mp:state.mp,at:state.at,ready:state.ready});
 }
 const evades=(mob,rng=Math.random)=>active(mob,'dodge')&&rng()<.5;
 const damage=(mob,amount,target)=>active(mob,'fall')?amount*(window.BossCombat?.is(target)?2:4):amount;
 // 神準：角色與隊友命中率加 50 個百分點，寵物命中值加 50%，召喚物加同等的 d20 命中 10。
 const teamHit=()=>(window.Summons?.battlePets||[]).some(mob=>mob.hp>0&&active(mob,'aim'))?50:0;
 function attacker(npc){
  if(!teamHit())return npc;
  return npc.petAccuracy===undefined?{...npc,hit:(npc.hit||0)+10}:{...npc,petAccuracy:Math.floor(npc.petAccuracy*1.5)};
 }
 return {skills,learned,active,activeNames,bodyMax,tick,evades,damage,teamHit,attacker};
})();
