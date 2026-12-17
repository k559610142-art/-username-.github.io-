// 職業戰術。技能仍由等級、已學清單及共用的施法成本判定。
window.PartyJobs=(()=>{
 const self={王族:[114,115],騎士:[88,89],黑妖:[99,109,106],龍騎士:[181],幻術師:[201,211]};
 const extra={戰士:[233,234,235,236],龍騎士:[183,184,189],妖精:[132],幻術師:[217,208],法師:[4,10,17]};
 const oil=()=>OilParasolRules.skillIds;
 function skills(role){
  return role==='油傘女'?Object.values(oil()):[...(self[role]||[]),...(extra[role]||[])];
 }
 const gap=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
 const member=b=>b?.fp?.partyOwner&&b.fp.partyOwner===window.activeCharacterId&&!b.fp.hidden&&!b.fp.vanish&&b.hp>0;
 const active=(b,id,t)=>b.fp.jobUntil?.get(id)>t;
 function aura(id,target){
  const t=movementTime();
  for(const b of window.NpcSocial?.party||[]){
   if(member(b)&&b.fp.look.role==='王族'&&(b.spawn.mapId||0)===(window.activeMapId||0)&&active(b,id,t)&&
    gap(b,target||{x:worldX,y:worldY})<=8)return true;
  }
  return false;
 }
 function cast(b,target,t,ready,pay,valid){
  const f=b.fp,m=f.mercMagic,role=f.look.role,n=b.spawn.npc;
  if(!m?.skills.length||t<f.ready||t<f.jobCheck||target.spawn.bot)return false;
  f.jobCheck=t+350;
  const get=id=>m.skills.find(s=>s.id===id&&ready(b,s,t));
  function use(s){
   pay(b,s,t);f.ready=t+1000;b.action={clip:'skill',start:t,end:t+600};
   if(s.gfx)IslandMonsters.playEffect(s.gfx,b.x,b.y,t,{follow:b});
  }
  if(role==='油傘女'){
   const ids=oil(),item=f.combatProfile?.weapon?.item;
   if(!OilParasolRules.isWeapon(item))return false;
   const shield=get(ids.shield);
   if(shield&&gap(b,target)<=3){
    use(shield);
    const mastery=m.skills.some(s=>s.id===ids.shieldMastery);
    f.shield=OilParasolRules.shieldCapacity(n.level,m.wis,item,mastery);
    f.shieldEnd=t+(mastery?10000:8000);return true;
   }
   if(gap(b,target)>1||!IslandCombat.clearShot(b.x,b.y,target.x,target.y))return false;
   const sweep=get(ids.sweep);
   const others=sweep?IslandMonsters.around(b.x,b.y,1).filter(a=>a!==target&&valid(a)&&a.alert&&
    (!a.botEnemy||a.botEnemy===b)&&IslandCombat.clearShot(b.x,b.y,a.x,a.y)).slice(0,2):[];
   const s=others.length?sweep:get(ids.counter)||get(ids.slash);
   if(!s)return false;
   use(s);
   const scale=others.length?.7:s.id===ids.counter&&f.shield>0&&t<f.shieldEnd?1.25:1;
   for(const a of [target,...others]){
    const hit=FakePlayers.attackDamage(b,a);
    if(hit)IslandMonsters.botHit(a,Math.max(1,Math.floor(hit*scale)),{party:true,attacker:b});
   }
   return true;
  }
  for(const id of self[role]||[]){
   const s=get(id);if(!s||active(b,id,t))continue;
   use(s);(f.jobUntil??=new Map()).set(id,t+s.duration*1000);return true;
  }
  const curse=role==='幻術師'?get(217):role==='龍騎士'?get(183):null;
  if(curse&&gap(b,target)<=Math.max(1,curse.range)&&!target.spawn.boss&&!window.BossCombat?.is(target)&&
   !ClassBuffs.targetDebuffActive(target,curse.id)&&IslandCombat.clearShot(b.x,b.y,target.x,target.y)){
   use(curse);
   const profile={level:n.level,attributes:{int:m.intelligence}};
   if(PlayerAbilityRules.statusHits(curse,target,{profile}))ClassBuffs.mark(target,curse.id,curse.duration*1000);
   return true;
  }
  return false;
 }
 function strike(b,target,damage){
  if(!member(b)||target.spawn.bot)return damage;
  const f=b.fp,t=movementTime(),knows=id=>f.mercMagic?.skills.some(s=>s.id===id);
  if(aura(114,b))damage+=5;
  if(active(b,109,t))damage++;
  if(f.look.role==='戰士'){
   const bonus=Math.max(2,b.spawn.npc.level-43);
   if(knows(233)&&Math.random()<.17)damage+=bonus;
   if(knows(234)&&Math.random()<.02)damage+=bonus*2;
   const off=f.combatProfile?.gear.find(e=>e.slot==='weapon2');
   if(off?.item.type==='blunt'&&Math.random()<(knows(235)?.35:.2)){
    damage+=Math.max(1,Math.floor((1+Math.random()*off.item.damage[0]+(f.combatProfile.mercCombat?.meleeBonus??b.spawn.npc.level*.65))/2));
   }
  }
  return damage;
 }
 function defend(b,amount,t){
  if(!member(b)||amount<=0)return amount;
  const f=b.fp,n=b.spawn.npc;
  if(active(b,201,t)||active(b,106,t))if(Math.random()<.1)return 0;
  if(aura(115,b))amount-=4;
  if(active(b,88,t))amount-=Math.max(1,Math.trunc((n.level-50)/5)+1);
  if(active(b,181,t))amount-=5;
  if(active(b,211,t))amount-=2;
  if(active(b,99,t))amount--;
  if(f.look.role==='戰士'&&f.mercMagic?.skills.some(s=>s.id===236))amount-=Math.max(0,Math.trunc(-n.ac/10));
  amount=Math.max(1,amount);
  if(t<f.shieldEnd&&f.shield>0){
   const used=Math.min(amount,f.shield);f.shield-=used;amount-=used;
  }
  return amount;
 }
 return {skills,cast,strike,defend,aura};
})();
