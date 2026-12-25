// DEXD / DEXH transcribed from the supplied core's L1AttackList.load().
window.PlayerRangedRules=(()=>{
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 function dexBonus(value){const dex=clamp(Math.trunc(Number(value)||0),0,127);return {damage:Math.max(2,Math.floor(dex/3)),hit:dex<8?-3:dex-10};}
 function hitBonus(dex,items,sets){
  const gear=items.filter(e=>e.slot).reduce((sum,e)=>{return sum+ItemProperties.attackModifiers(e.item,true).hit+(e.slot==='weapon'&&['bow','singlebow'].includes(e.item.type)?Math.floor((e.enchant||0)/2):0);},0);
  const poly=window.activeTransformCard?.combatBonuses??window.DBGameRules?.rows('system_poly_orginal').find(r=>r.gfxId===window.activeTransformCard?.p?.gfx);
  return dexBonus(dex).hit+gear+(sets.bow_hit_modifier||0)+(poly?.addBowHit||0)+(window.ClassBuffs?.rangedHitBonus?.()||0);
 }
 // One d20 roll: level + bow hit + target AC; natural 1 misses, natural 20 hits.
 function meleeHitBonus(str,items,sets={}){const gear=items.filter(e=>e.slot).reduce((sum,e)=>{return sum+ItemProperties.attackModifiers(e.item,false).hit+(e.slot==='weapon'&&!['bow','singlebow'].includes(e.item.type)?Math.floor((e.enchant||0)/2):0);},0);const poly=window.activeTransformCard?.combatBonuses??window.DBGameRules?.rows('system_poly_orginal').find(r=>r.gfxId===window.activeTransformCard?.p?.gfx);return Math.floor((Number(str||0)-10)/2)+gear+(sets.hit_modifier||0)+(poly?.addHit||0)+(window.ClassBuffs?.meleeHitBonus?.()||0);}
 function avoidance(value,key){
  const n=Number(value)||0;
  return n-Math.min(Math.max(0,n),window.activeTransformCard?.specialBonuses?.[key]||0);
 }
 // 真人對真人（競技場）：命中擲骰沿用怪物打玩家的規則，負防禦是 1～|AC| 的隨機值，不會因高防變成固定 5%
 function peerHits(profile,bonus,mob,rng){
  const n=window.ClassBuffs?.targetNpc?.(mob)||mob.spawn.npc,ac=Number(n.ac)||0,die=1+Math.floor(rng()*20);
  if(die===1||die===20)return die===20;
  return die+Number(profile.level)+Number(bonus||0)+2>(ac>=0?10-ac:11+Math.floor(rng()*-ac));
 }
 function meleeChance(profile,mob){const n=window.ClassBuffs?.targetNpc?.(mob)||mob?.spawn?.npc||{};return clamp((Number(profile.level)+Number(profile.meleeHitBonus||0)+10+Number(n.ac||0)-avoidance(n.dodge??n.raw?.dodge,'ignoreDodge'))*5+(window.activeTransformCard?.specialBonuses?.accuracy||0)+(window.PetSkills?.teamHit()||0),5,95);}
 function meleeHits(profile,mob,rng=Math.random){if(mob?.spawn?.peer)return peerHits(profile,profile.meleeHitBonus,mob,rng);return Math.floor(rng()*20)+1>20-meleeChance(profile,mob)/5;}
 function chance(profile,mob){const n=window.ClassBuffs?.targetNpc?.(mob)||mob?.spawn?.npc||{};return clamp((Number(profile.level)+Number(profile.rangedHitBonus||0)+10+Number(n.ac||0)-avoidance(n.er??n.raw?.er,'ignoreEr'))*5+(window.activeTransformCard?.specialBonuses?.accuracy||0)+(window.PetSkills?.teamHit()||0),5,95);}
 function hits(profile,mob,rng=Math.random){if(mob?.spawn?.peer)return peerHits(profile,profile.rangedHitBonus,mob,rng);return Math.floor(rng()*20)+1>20-chance(profile,mob)/5;}
 const arrowMin=new Map([[40744,1],[40746,5],[40747,5],[40748,10],[84077,5],[84078,5],[84079,5],[84080,5]]
  .map(([id,min])=>['etcitem:'+id,min]));
 function arrowMean(key){
  const min=arrowMin.get(key);
  return min?(min+20)/2:0;
 }
 function arrowBonus(key,mob,rng=Math.random,baseDamage=0){
  const spawn=mob?.spawn,npc=spawn?.npc;
  if(!key||!mob.hp||spawn?.bot||spawn?.resident||![1,3].includes(npc?.raw?.undead??npc?.undead))return 0;
  const min=arrowMin.get(key);
  window.OfflineIdle?.onArrowHit?.(mob,arrowMean(key),baseDamage);
  return min?min+Math.floor(rng()*(21-min)):0;
 }
 return {arrowBonus,arrowMean,dexBonus,hitBonus,chance,hits,meleeHitBonus,meleeChance,meleeHits};
})();
