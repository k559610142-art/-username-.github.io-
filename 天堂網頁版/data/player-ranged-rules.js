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
 function meleeChance(profile,mob){const n=window.ClassBuffs?.targetNpc?.(mob)||mob?.spawn?.npc||{};return clamp((Number(profile.level)+Number(profile.meleeHitBonus||0)+10+Number(n.ac||0)-avoidance(n.dodge??n.raw?.dodge,'ignoreDodge'))*5+(window.activeTransformCard?.specialBonuses?.accuracy||0),5,95);}
 function meleeHits(profile,mob,rng=Math.random){return Math.floor(rng()*20)+1>20-meleeChance(profile,mob)/5;}
 function chance(profile,mob){const n=window.ClassBuffs?.targetNpc?.(mob)||mob?.spawn?.npc||{};return clamp((Number(profile.level)+Number(profile.rangedHitBonus||0)+10+Number(n.ac||0)-avoidance(n.er??n.raw?.er,'ignoreEr'))*5+(window.activeTransformCard?.specialBonuses?.accuracy||0),5,95);}
 function hits(profile,mob,rng=Math.random){return Math.floor(rng()*20)+1>20-chance(profile,mob)/5;}
 return {dexBonus,hitBonus,chance,hits,meleeHitBonus,meleeChance,meleeHits};
})();
