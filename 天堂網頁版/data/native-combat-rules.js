// Baseline formulas transcribed from this game's L1AttackNpc, L1AttackMode and CalcStat.
const NativeCombatRules=(()=>{
 const integer=(n,fallback=0)=>Number.isFinite(n)?Math.trunc(n):fallback;
 const rand=(n,rng)=>Math.floor(rng()*Math.max(1,n));
 function poly(){return window.activeTransformCard?.combatBonuses||DBGameRules.rows('system_poly_orginal').find(r=>r.gfxId===window.activeTransformCard?.p?.gfx)||{};}
 function vitals(){const gear=OwnedInventory.items.filter(e=>e.slot),sets=EquipmentSets.read(gear),p=poly();return {baseHp:window.activeVitalGrowth?.maxHp||0,baseMp:window.activeVitalGrowth?.maxMp||0,gearHp:gear.reduce((n,e)=>n+(e.item.bonuses?.hp||0),0),gearMp:gear.reduce((n,e)=>n+(e.item.bonuses?.mp||0),0),setHp:sets.hp||0,setMp:sets.mp||0,polyHp:p.addMaxHP||0,polyMp:p.addMaxMP||0};}
 function armorClass(){const profile=PlayerClassStats.read(),dex=profile.attributes.dex||0,divisor=dex<10?8:dex<13?7:dex<16?6:dex<18?5:4;return 10-Math.trunc(profile.level/divisor)+(profile.equipmentSets.ac||0)+OwnedInventory.items.filter(e=>e.slot&&e.item.kind==='armor').reduce((n,e)=>n+(e.item.ac||0)-integer(e.enchant),0)+(poly().addAc||0)+(window.playerItemState?.acModifier||0)+(window.ClassBuffs?.ac()||0)+(window.DollEffects?.ac()||0)+(window.SoulRings?.bonuses().ac||0);}
 function defense(){const p=PlayerClassStats.read(),wis=p.attributes.wis||0,mrWis=wis<15?0:wis<17?3:wis===17?6:wis===18?10:wis===19?15:wis===20?21:wis===21?28:wis===22?37:wis===23?47:50,extra=poly();return {status:window.PlayerAbilityRules?.statusResistances(OwnedInventory.items)||{},elements:window.PlayerAbilityRules?.resistances(OwnedInventory.items,p.equipmentSets)||{},ac:armorClass(),role:job,oilDodge:window.ClassBuffs?.oilDodgeBonus()||0,dodge:(window.MonsterCards?.value('dodge')||0)+(window.playerItemState?.dodge||0)+(window.ClassBuffs?.dodge()||0),reduction:Math.max(0,DBGameRules.reduction()+(extra.reduction_dmg||0)),magicReduction:Math.max(0,DBGameRules.reduction()-(window.SoulRings?.bonuses().reduction||0)+(window.SoulRings?.bonuses().magicReduction||0)+(extra.reduction_magic_dmg||0)),mr:Math.max(0,Math.trunc(p.level/2)+mrWis+({王族:10,妖精:25,法師:15}[job]||0)+(window.ClassBuffs?.mr()||0)+(window.DollEffects?.mr()||0)+(window.SoulRings?.bonuses().mr||0)+OwnedInventory.items.filter(e=>e.slot).reduce((n,e)=>n+(e.item.sourceRules?.m_def||0),0)+(p.equipmentSets.mr||0)+(extra.addMr||0))};}
 function soak(def,rng){const cap=Math.max(0,Math.trunc(Math.max(0,10-def.ac)/({騎士:2,妖精:3,王族:5,法師:5}[def.role]||5)));return cap?rand(cap,rng)+Math.max(1,cap>>3):0;}
 // 真人打來的傷害扣掉自己的防禦與減傷（魔法的魔防已由施法者計算）
 function guard(raw,magic,def=defense(),rng=Math.random){return Math.max(0,Math.trunc(magic?raw-(def.magicReduction||0):raw-soak(def,rng)-(def.reduction||0)-(window.DollEffects?.chanceReduction()||0)));}
 // sure：世界 BOSS 與無限大戰第 6 關起必定命中（不看防禦與迴避），傷害至少是防禦前的一成
 const floor=(raw,sure)=>sure?Math.max(1,Math.ceil(raw*.1)):0;
 function physical(npc,def=defense(),rng=Math.random,skill=null,sure=false){
  const level=Math.max(1,integer(npc.level,1));
  const hitRate=level+5+integer(npc.hit),die=rand(20,rng)+1;
  const dodge=Math.max(0,def.dodge||0),defendDie=def.ac>=0?10-def.ac:11+rand(-def.ac,rng);
  const attackDie=die+(npc.petAccuracy??hitRate)-3-dodge;
  const hit=sure||(npc.petAccuracy===undefined
   ?attackDie>hitRate+19||attackDie>hitRate&&attackDie>defendDie
   :die>1&&attackDie>defendDie);
  if(!hit){
   const withoutOil=die+hitRate-3-Math.max(0,(def.dodge||0)-(def.oilDodge||0));
   const oilEvade=def.oilDodge>0&&(withoutOil>hitRate+19||withoutOil>hitRate&&withoutOil>defendDie);
   return {hit:false,damage:0,critical:false,acDefense:0,oilEvade};
  }
  const strength=Math.max(0,integer(npc.str)),strDamage=strength<10?2:Math.floor(strength/2)-2;
  const levelFloor=Math.ceil(level/2);
  let raw=npc.petAttack??(levelFloor+rand(level-levelFloor+1,rng)+strDamage);
  const pet=npc.petAttack!==undefined;
  const critical=rand(100,rng)<(pet?(npc.petCriticalRate??5):15);
  if(critical)raw=Math.floor(raw*(pet?1.5:2));
  raw+=integer(npc.dmgup);raw=Math.trunc(raw*(skill?.leverage||10)/10);
  const acDefense=soak(def,rng);
  return {hit:true,damage:Math.max(floor(raw,sure),Math.trunc(raw-acDefense-(def.reduction||0)-(window.DollEffects?.chanceReduction()||0))),critical,acDefense,raw};
 }
 function magical(npc,skill,def=defense(),rng=Math.random,sure=false){const [base,sides,dice]=skill?.spell?.damage||[0,0,0];let raw=base;for(let i=0;i<dice&&sides;i++)raw+=1+rand(sides,rng);if(!raw)raw=Math.max(1,Math.floor((npc.str+npc.level)/10));raw*=(npc.magicMultiplier??1)*(npc.dreamIslandMagicMultiplier??1);const least=floor(raw*(skill?.leverage||10)/10,sure);raw=Math.max(0,raw-(def.magicReduction||0));const factor=def.mr<100?1-Math.floor(def.mr/2)*.01:.6-Math.floor(def.mr/10)*.01;return {hit:true,damage:Math.max(least,Math.trunc(raw*Math.max(0,factor)*(window.PlayerAbilityRules?.elementalFactor(skill,def.elements)||1)*(skill?.leverage||10)/10)),magic:true};}
 let lastResult=null;function resolve(mob,skill){const npc=window.ClassBuffs?.targetNpc?.(mob)||mob.spawn.npc,sure=!!window.BossCombat?.sure?.(mob);return lastResult=skill?.type===2?magical(npc,skill,undefined,undefined,sure):physical(npc,undefined,undefined,skill,sure);}
 return {guard,armorClass,defense,vitals,physical,magical,resolve,get lastResult(){return lastResult;}};
})();window.NativeCombatRules=NativeCombatRules;
