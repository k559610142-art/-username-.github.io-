// NPC 與傭兵共用決策。所有時間都是毫秒，離線重播也用相同的技能門檻。
window.PartySupport=(()=>{
 const modes=['攻擊型','平衡型','輔助型','保護型'];
 const heals=[49,164,35,19,1],buffs=[43,158,42,26,48,8,149,160,204,206,209,214];
 const key=b=>'partyMode:'+JSON.stringify([window.activeCharacterId,b.fp.merc||b.spawn.npc.name,b.fp.look.role]);
 function mode(b){
  if(b.fp.modeOwner!==window.activeCharacterId){
   b.fp.modeOwner=window.activeCharacterId;
   let saved;try{saved=localStorage.getItem(key(b))}catch{}
   b.fp.mode=modes.includes(saved)?saved:b.fp.look.role==='法師'?'輔助型':['戰士','騎士'].includes(b.fp.look.role)?'保護型':'平衡型';
  }
  return b.fp.mode;
 }
 function select(b,value){
  if(!modes.includes(value)||b.fp.partyOwner!==window.activeCharacterId)return;
  mode(b);b.fp.mode=value;b.fp.supportAt=0;
  try{localStorage.setItem(key(b),value)}catch{}
 }
 function init(b,t){
  const f=b.fp,n=b.spawn.npc;
  mode(b);
  if(!f.mercMagic&&!f.merc){
   const role=f.look.role;
   const ids=new Set(Object.values(playerSkillData.books).filter(book=>book.min[role]<=n.level&&
    (!book.element||book.element==='水')).map(book=>book.skill));
   const skills=[...new Set([...heals,...buffs,...(window.PartyJobs?.skills(role)||[])])].filter(id=>ids.has(id)).map(id=>playerSkillData.skills[id]).filter(Boolean);
   if(skills.length)n.mp=20+n.level*(role==='法師'?8:5);
   f.mercMagic={role,mp:n.mp,skills,intelligence:role==='幻術師'?18:role==='法師'?16:12,mpRecoveryAt:t+5000,cooldowns:new Map(),wis:role==='法師'?16:12};
  }
  const m=f.mercMagic;
  if(m&&!m.support)m.support=m.skills.filter(s=>!s.material&&!s.materialCount&&!s.hp&&
   (heals.includes(s.id)||buffs.includes(s.id)&&s.target==='buff'&&s.duration>15));
  return m;
 }
 function choose(style,ratio,group,mp,max,skills,left,fighting){
  const urgent=ratio<.3,reserve=mp<max*.2;
  if(!max||!urgent&&reserve)return;
  const ready=id=>skills.find(s=>s.id===id&&mp>=s.mp);
  if(urgent||style!=='攻擊型'&&ratio<.75){
   const ids=ratio<.5?[35,19,1]:[19,1,35];
   if(group)ids.unshift(49,164);
   const heal=ids.map(ready).find(Boolean);
   if(heal)return heal;
  }
  if(urgent||style==='攻擊型'&&fighting)return;
  return buffs.map(ready).find(s=>s&&left(s.id)<=15000&&
   (!skills.some(x=>heals.includes(x.id))||mp-s.mp>=max*.2));
 }
 const gap=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y));
 const visible=(a,b,r)=>gap(a,b)<=r&&(a===b||IslandCombat.clearShot(a.x,a.y,b.x,b.y));
 const locks=new WeakMap();
 let playerLock=0,lockOwner;
 function tick(b,t,step,party,ready,pay){
  const f=b.fp,m=f.mercMagic;
  if(!m?.support?.length||(f.contractEnd!=null&&f.contractEnd<=Date.now())||f.hidden||f.vanish||t<f.ready||t<f.supportAt||b.hp<=0||!window.activeCharacterId||hp<=0)return false;
  f.supportAt=t+300;
  const id=window.activeCharacterId,map=window.activeMapId||0;
  if(lockOwner!==id){lockOwner=id;playerLock=0}
  const hero={x:worldX,y:worldY,hp,max:maxHp};
  const allies=[hero,...new Set([...party,...(window.Pets?.mobs||[]),...(window.Summons?.mobs||[])])];
  const ratio=a=>a.hp/(a===hero?a.max:a.spawn.npc.hp);
  const hurt=allies.filter(a=>a.hp>0&&(a===hero?t>=playerLock:
   (a.spawn.mapId||0)===map&&!a.fp?.hidden&&!a.fp?.vanish&&(!a.fp||a.fp.partyOwner===id)&&!(locks.get(a)>t))
   &&ratio(a)<.75&&gap(a,hero)<=14).sort((a,c)=>ratio(a)-ratio(c));
  let target=hurt[0];
  if(target&&hurt.includes(hero)&&ratio(hero)-ratio(target)<=.03&&!(ratio(target)<.3&&ratio(hero)>=.3))target=hero;
  const group=hurt.filter(a=>ratio(a)<.6&&visible(b,a,10)).length>=2&&visible(b,target,10);
  const style=mode(b),low=target?ratio(target):1;
  const skill=choose(style,low,group,m.mp,b.spawn.npc.mp,m.support.filter(s=>ready(b,s,t)),
   i=>ClassBuffs.partyRemaining(i),!!(f.partyTarget||IslandMonsters.target));
  if(!skill)return false;
  const healing=heals.includes(skill.id),area=[49,164].includes(skill.id);
  if(!healing)target=hero;
  if(!visible(b,target,skill.range>0?skill.range:10)){
   if(gap(b,target)>1&&step(b,target.x,target.y,t))return true;
   return false;
  }
  if(healing){
   const amount=Math.max(1,PlayerAbilityRules.magicAmount(skill,null,{healing:true,profile:{attributes:{wis:m.wis??12}}}).amount);
   for(const a of area?hurt.filter(a=>visible(b,a,10)): [target]){
    if(a===hero){hp=Math.min(maxHp,hp+(window.MonsterCards?.scale(amount,'heal')??amount));playerLock=t+900;updateReferenceHud()}
    else{a.hp=Math.min(a.spawn.npc.hp,a.hp+amount);locks.set(a,t+900);if(a.fp)a.fp.hpShow=t+3000}
    IslandMonsters.playEffect(skill.gfx,a.x,a.y,t);
   }
   const log=m.healLog??=[];
   log.push([performance.now(),low,group]);if(log.length>210)log.shift();
  }else if(!ClassBuffs.receiveParty(skill.id))return false;
  pay(b,skill,t);
  f.ready=t+1500;b.action={clip:'skill',start:t,end:t+650};
  window.GameEntry?.saveActive?.();
  return true;
 }
 // Reuse the five-minute combat sample. Kills and potion consumption already include support.
 function sample(now){
  const team=[];
  for(const b of window.NpcSocial?.party||[]){
   const f=b.fp,m=f.mercMagic;
   if((b.spawn.mapId||0)!==(window.activeMapId||0)||f.partyOwner!==window.activeCharacterId||f.hidden||f.vanish||!b.hp||!m?.support?.length)continue;
   // One compact request per 1.5 s cast slot: urgency tier plus group flag.
   const requests=(m.healLog||[]).filter(([at])=>at>now-300000&&at<=now).map(([at,r,g])=>
    Math.min(199,Math.floor((at-now+300000)/1500))*10+(r<.3?1:r<.5?2:3)+(g?4:0));
   team.push({id:key(b),style:mode(b),mp:m.mp,max:b.spawn.npc.mp,skills:m.support.map(s=>s.id),
    left:m.support.filter(s=>buffs.includes(s.id)).map(s=>[s.id,Math.ceil(ClassBuffs.partyRemaining(s.id))]),
    remaining:f.contractEnd?Math.max(0,f.contractEnd-Date.now()):null,requests});
  }
  return team.length?{support:team}:{};
 }
 function replay(record,ms){
  if(!Array.isArray(record.support)||!record.support.length)return;
  if(record.support.some(r=>!r||!Array.isArray(r.left)||!Array.isArray(r.skills)||!Array.isArray(r.requests)))return;
  const until=new Map(),team=record.support.map(row=>{
   for(const [id,left] of row.left)until.set(id,Math.max(until.get(id)||0,left));
   return {...row,skills:row.skills.map(id=>playerSkillData.skills[id]).filter(Boolean),
    requests:new Map(row.requests.map(n=>[Math.floor(n/10),n%10]))};
  });
  let healed=0,renewed=0,spent=0;
  for(let i=1;i*1500<=ms;i++){
   const t=i*1500;
   for(const m of team){
    if(m.remaining!==null&&t>m.remaining)continue;
    if(Math.floor(t/5000)>Math.floor((t-1500)/5000))m.mp=Math.min(m.max,m.mp+1);
    const code=m.requests.get((i-1)%200)||0;
    const s=choose(m.style,[1,.2,.4,.65][code%4],code>=4,m.mp,m.max,m.skills,id=>Math.max(until.get(id)||0,id===8?until.get(48)||0:0)-t,true);
    if(!s)continue;
    spent+=s.mp;m.mp-=s.mp;
    if(heals.includes(s.id))healed++;
    else{renewed++;until.set(s.id,t+s.duration*1000)}
   }
  }
  return {healed,renewed,spent,team};
 }
 function settle(summary){
  if(!summary)return '';
  for(const b of window.NpcSocial?.party||[]){
   const m=b.fp.mercMagic,row=summary.team.find(r=>r.id===key(b));
   if(m&&row&&b.fp.partyOwner===window.activeCharacterId)m.mp=Math.max(0,Math.min(b.spawn.npc.mp,row.mp));
  }
  return '隊伍輔助估算：治療 '+summary.healed+' 次、增益 '+summary.renewed+' 次，使用隊員 MP '+summary.spent+'。';
 }
 return {modes,mode,select,init,tick,sample,replay,settle};
})();
