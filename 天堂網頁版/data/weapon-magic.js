// 來自原始核心的 weapon_skill_in／weapon_skill_power。只在正常普攻命中時計算。
window.WeaponMagic=(()=>{
 const rules=new Map(DBGameRules.rows('weapon_skill_power').map(row=>[row.id,row]));
 const bindings=new Map(DBGameRules.rows('weapon_skill_in').map(row=>[
  row.item_id,String(row.powers).split(',').map(id=>rules.get(Number(id))).filter(Boolean)
 ]));
 const timed=new WeakMap(),poisoned=new WeakMap();
 const offhandWeapons=new Set([410335,115207]);
 let manaDrain=null;
 const random=exclusive=>exclusive>0?Math.floor(Math.random()*exclusive):0;
 const isBoss=mob=>mob.spawn.boss||/BOSS/i.test(mob.spawn.npc.name||'');
 const profileDamage=(row,physical,attributes)=>{
  const keys=['str','dex','int','wis','cha','con'].filter((_,index)=>row.power&(1<<index));
  const bonus=keys.length?Math.floor(keys.reduce((sum,key)=>sum+(attributes[key]||0),0)/keys.length/2):0;
  return row.srcdmg+physical*row.addsrcdmg/100+bonus;
 };
 const displayedChance=(row,enchant=0)=>{
  const plus=Math.max(0,enchant);
  const bonus=row.classname==='W_SK0016'
   ?plus<8?0:plus===8?20:plus===9?30:plus===10?50:plus===11?70:plus*10
   :plus*row.random2;
  return Math.min(100,(row.random1+bonus)/10);
 };
 function playEffect(gfx,x,y,options={}){
  if(gfx>0&&!IslandMonsters.playEffect(gfx,x,y,movementTime(),options)){
   IslandMonsters.playWeaponMagic(x,y,movementTime(),options);
  }
 }
 function effects(row,mob){
  if(row.gfxid1)playEffect(row.gfxid1,worldX,worldY,{follow:'player',element:row.attr});
  for(const gfx of [row.gfxid2,row.gfxid3])if(gfx)playEffect(gfx,mob.x,mob.y,{follow:mob,element:row.attr});
  for(let i=0;i<row.gfxid4_count&&row.gfxid4;i++){
   playEffect(row.gfxid4,worldX+random(7)-3,worldY+random(7)-3,{element:row.attr});
  }
 }
 function combatDamage(row,mob,raw){
  const npc=window.ClassBuffs?.targetNpc?.(mob)||mob.spawn.npc;
  const ratio=row.ac_mr===2?PlayerAbilityRules.mrFactor(npc.mr||0):1;
  const element=PlayerAbilityRules.elementalFactor({attr:row.attr},npc.elements||{});
  const reduction=row.ac_mr===1?Math.max(0,Math.floor(-(npc.ac||0)/10)):0;
  return Math.max(0,Math.floor(raw*ratio*element)-reduction);
 }
 function recover(kind,amount){
  if(amount<=0)return;
  if(kind==='hp'){const previous=hp;hp=Math.min(maxHp,hp+amount);if(hp===previous)return;}
  else{const previous=mp;mp=Math.min(maxMp,mp+amount);if(mp===previous)return;}
  stats();window.GameEntry?.saveActive();
 }
 function takeMp(mob,amount){
  const available=mob.mp??mob.spawn.npc.mp??0;
  const taken=Math.min(Math.max(0,available),Math.max(0,amount));mob.mp=available-taken;
  return taken;
 }
 function drainRoll(row,enchant){
  const base=row.type1+random(row.type2+1);
  return base+(row.type3===1?random(enchant+1):row.type3===2?enchant:0);
 }
 function pulses(mob,locks,count,delay,interval,apply){
  const owner=window.activeCharacterId,map=window.activeMapId||0,life=mob.respawnAt,now=movementTime();
  const previous=locks.get(mob);
  if(previous&&previous.owner===owner&&previous.life===life&&previous.until>now)return;
  locks.set(mob,{owner,life,until:now+delay+count*interval});
  let remaining=count;
  function tick(){
   if(window.gameFlowState!=='playing'||owner!==window.activeCharacterId||map!==(window.activeMapId||0)||
      window.CharacterActions?.dead||!mob.hp||mob.respawnAt!==life)return;
   apply();
   if(--remaining>0&&mob.hp)setTimeout(tick,interval);
  }
  setTimeout(tick,delay);
 }
 // BOSS parasols share the normal landed-hit path and monster resistances.
 const parasols=new Map([
  [980024,{name:'朱雀烈焰',attr:2,base:80}],
  [980029,{name:'滄龍汲魔',attr:4,base:50,restore:'mp',amount:10}],
  [980034,{name:'玄武守護',attr:1,base:50,restore:'shield',amount:30}],
  [980039,{name:'日月吞噬',attr:8,base:60,restore:'hp',amount:20}]
 ]);
 const parasolChance=enchant=>Math.min(15,10+Math.max(0,Math.trunc(Number(enchant)||0))*.5);
 function parasolHit(rule,mob,weapon,profile,baseDamage){
  const chance=parasolChance(weapon.enchant);
  const raw=rule.base+Math.floor((profile.attributes.dex||0)/2)+(profile.sp||0);
  const amount=combatDamage({attr:rule.attr,ac_mr:2},mob,raw);
  const activated=random(1000)<chance*10;
  // Exclude overkill from the offline sample, including a fatal ordinary hit.
  const effective=Math.min(amount,Math.max(0,mob.hp-baseDamage));
  window.OfflineIdle?.onParasolHit?.(mob,effective*chance/100,activated?effective:0);
  if(!activated)return 0;
  IslandMonsters.playWeaponMagic(mob.x,mob.y,movementTime(),{follow:mob,element:rule.attr});
  if(rule.restore==='shield')window.ClassBuffs?.restoreParasolShield?.(rule.amount);
  else if(rule.restore)recover(rule.restore,rule.amount);
  return amount;
 }
 function onHit(mob,weapon,physical,profile,baseDamage=physical){
  if(!weapon||!mob?.hp||mob.spawn.resident||mob.spawn.ally||mob.spawn.bot)return 0;
  const rule=parasols.get(weapon.item.id);
  if(rule)return parasolHit(rule,mob,weapon,profile,baseDamage);
  const enchant=Math.max(0,weapon.enchant||0),attributes=profile.attributes;
  let damage=0;
  for(const row of bindings.get(weapon.item.id)||[]){
   // 死騎劍保留既有 weapon_skill 烈炎術，避免同名魔法重複發動。
   if(row.id===19&&weapon.item.id===58)continue;
   if(row.boss_holdout&&isBoss(mob))continue;
   if(row.classname==='W_SK001'||row.classname==='W_SK0022'&&![1,3].includes(mob.spawn.npc.undead))continue;
   if(row.classname==='W_SK0016'){
    const ac=window.ClassBuffs?.targetNpc?.(mob)?.ac??mob.spawn.npc.ac??0;
    if(random(1000)<(enchant>=9?20:10)){
     window.ClassBuffs?.mark(mob,56,64000);playEffect(5889,mob.x,mob.y,{follow:mob});
    }
    if(random(1000)>=Math.max(0,displayedChance(row,enchant)*10-Math.floor(-ac/8)))continue;
   }else if(random(1000)>=displayedChance(row,enchant)*10)continue;
   const add=profileDamage(row,physical,attributes),scale=row.type3>0?row.type3/100:1;
   switch(row.classname){
    case 'W_SK002':
     pulses(mob,poisoned,10,row.type1*1000,row.type1*1000,()=>IslandMonsters.damage(mob,row.type2));
     break;
    case 'W_SK003': {
     const recovered=drainRoll(row,enchant);
     if(weapon.item.id===115207&&recovered>0&&hp<maxHp){
      IslandMonsters.playWeaponMagic(worldX,worldY,movementTime(),{follow:'player',element:2});
     }
     effects(row,mob);recover('hp',recovered);
     break;
    }
    case 'W_SK004':
    case 'W_SK009':
    case 'W_SK024':{
     const amount=row.classname==='W_SK009'?row.type1+random(row.type2)+Math.floor((attributes.int||0)/2):drainRoll(row,enchant);
     if(row.classname==='W_SK024'){
      const owner=window.activeCharacterId,life=mob.respawnAt;
      if(manaDrain?.mob!==mob||manaDrain.owner!==owner||manaDrain.life!==life)manaDrain={owner,mob,life,amount:0};
      const taken=takeMp(mob,Math.min(amount,40-manaDrain.amount));
      manaDrain.amount+=taken;
      recover('mp',taken);
     }else recover('mp',takeMp(mob,amount));
     effects(row,mob);
     break;
    }
    case 'W_SK005':
    case 'W_SK006':
    case 'W_SK007':
    case 'W_SK0010':
     pulses(mob,timed,row.type2,100,1000,()=>{
      effects(row,mob);
      if(row.classname==='W_SK005')recover('mp',takeMp(mob,row.type1+enchant*2));
      else if(row.classname==='W_SK006')recover('hp',row.type1+enchant*2);
      else IslandMonsters.damage(mob,combatDamage(row,mob,add*scale));
     });
     break;
    case 'W_SK008':
     effects(row,mob);damage+=combatDamage(row,mob,(row.type1+random(row.type2)+add)*scale);
     break;
    case 'W_SK0016':
     effects(row,mob);
     damage+=combatDamage(row,mob,Math.min(Math.max(0,mob.hp-1),(1+random((attributes.str||0)+(attributes.dex||0)))*row.type1*scale+add));
     break;
    case 'W_SK0017':
     window.ClassBuffs?.mark(mob,152,row.type3*1000);
     mob.ready=Math.max(mob.ready||0,movementTime()+row.type3*1000);mob.windup=null;
     playEffect(4184,mob.x,mob.y,{follow:mob});
     damage+=combatDamage(row,mob,(row.type1?1+random(row.type1):0)+row.type2);
     break;
    case 'W_SK0018':
    case 'W_SK0019':
     if(row.classname==='W_SK0018'){
      window.ClassBuffs?.mark(mob,64,row.type3*1000);
      effects(row,mob);
     }else{takeMp(mob,row.type3);effects(row,mob);}
     damage+=combatDamage(row,mob,(row.type1?1+random(row.type1):0)+row.type2);
     break;
    case 'W_SK0022':
     effects(row,mob);damage+=combatDamage(row,mob,mob.hp);
     break;
   }
  }
  return damage;
 }
 function descriptions(weapon){
  const rule=parasols.get(weapon.item.id);
  if(rule){
   const element={1:'地',2:'火',4:'水',8:'風'}[rule.attr];
   const extra=rule.restore?'，恢復'+rule.amount+({mp:'MP',hp:'HP',shield:'護盾'})[rule.restore]:'';
   return [{name:rule.name+'（'+element+'屬性魔法傷害 '+rule.base+'＋敏捷一半（無條件捨去）＋魔攻'+extra+'）',chance:parasolChance(weapon.enchant)}];
  }
  return (bindings.get(weapon.item.id)||[]).filter(row=>row.classname!=='W_SK001'&&!(row.id===19&&weapon.item.id===58))
   .map(row=>({name:row.gfxid2===7025?'惡魔之吻':row.note.trim(),chance:displayedChance(row,weapon.enchant)}));
 }
 return {onHit,playEffect,descriptions,supportsOffhand:weapon=>offhandWeapons.has(weapon?.item?.id)};
})();
