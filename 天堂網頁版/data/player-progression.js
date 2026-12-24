const PlayerProgression = (() => {
  const {drops,thresholds,rates}=killRewardData;
  const catalog=new Map(INTERFACE_CATALOG.items.map(item=>[item.id,item]));
  const maximum=thresholds.at(-1)[1]-1;
  function levelFor(value){
    let result=1;
    for(const [level,required]of thresholds){
      if(value<required)break;
      result=level;
    }
    return result;
  }
  const experienceCurveVersion=2;
  function initialExperience(character){
    if(Number.isSafeInteger(character.experience)&&character.experience>=0){
      const experience=character.experience;
      const legacyLevel49=thresholds[48][1];
      if(character.experienceCurveVersion===experienceCurveVersion||experience<legacyLevel49){
        return Math.min(maximum,experience);
      }
      // 舊版從 49 級開始每級固定 36,065,092。保留當時等級與該級進度。
      const legacyStep=36065092;
      const rank=Math.min(thresholds.length-2,48+Math.floor((experience-legacyLevel49)/legacyStep));
      const legacyProgress=Math.min(legacyStep-1,experience-legacyLevel49-(rank-48)*legacyStep);
      const floor=thresholds[rank][1],span=thresholds[rank+1][1]-floor;
      return floor+Number(BigInt(legacyProgress)*BigInt(span)/BigInt(legacyStep));
    }
    return thresholds.find(([level])=>level===(character.level||1))?.[1]||0;
  }
  function applyDeathPenalty(){
    if(window.ArenaBattle?.active)return 0; // 競技場內倒下不扣經驗
    const experience=window.activeCharacterExperience;
    if(!Number.isSafeInteger(experience)||experience<=0)return 0;
    const index=levelFor(experience)-1;
    const floor=thresholds[index][1],next=thresholds[index+1]?.[1];
    if(next===undefined)return 0;
    const lost=Math.min(experience-floor,Math.floor((next-floor)*0.05));
    window.activeCharacterExperience=experience-lost;
    return lost;
  }
  function percentage(){
    const value=window.activeCharacterExperience||0,level=levelFor(value);
    const minimum=thresholds.find(([number])=>number===level)?.[1]||0;
    const next=thresholds.find(([number])=>number===level+1)?.[1];
    return next?Math.max(0,Math.min(99.99,(value-minimum)/(next-minimum)*100)):100;
  }
  function weekend(){
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Taipei',weekday:'short',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date());
    const day=parts.find(p=>p.type==='weekday').value,hour=+parts.find(p=>p.type==='hour').value;
    return day==='Sat'||day==='Sun'||day==='Fri'&&hour>=19||day==='Mon'&&hour<7;
  }
  function dropAllowedOnMap(mob,id){
    if(DBGameRules.isBossWeaponDrop?.(id)&&!DBGameRules.matchingWeaponBoss(id,mob.spawn))return false;
    const map=mob.spawn.mapId??window.activeMapId??0;
    return map!==1700||(id!==56466&&(id<67005||id>67012));
  }
  function dropGroups(mob){
    const native=drops[mob.spawn.npcId]||[];
    const regional=DBGameRules.extraDrops(mob);
    if(mob.spawn.adenPair)return AdenCastleBosses.drops(mob.spawn,native,regional);
    const map=mob.spawn.mapId??window.activeMapId??0;
    // Dream Island's regional gold is a fallback for monsters without a native gold drop.
    const hasNativeGold=map===303&&native.some(drop=>drop.id===40308&&drop.chance>0&&Math.max(drop.min,drop.max)>0);
    return [['monster',native],['region',hasNativeGold?regional.filter(drop=>drop.id!==40308):regional]];
  }
  function dropChance(mob,drop,weekendActive){
    const map=mob.spawn.mapId??window.activeMapId??0;
    if(map>=101&&map<=110&&drop.id>=40397&&drop.id<=40400&&drop.chance>0)
      return {baseChance:50000,chance:weekendActive?80000:50000};
    const multiplier=drop.fixedRate||drop.id===40308?1:rates.RateDropItems*(weekendActive?rates.WeekendRateDropItems:1);
    return {baseChance:drop.chance,chance:Math.min(1000000,drop.chance*multiplier)};
  }
  function dropInfo(mob){
    const result=[],weekendActive=rates.weekend&&weekend();
    const adenaRate=weekendActive?(rates.WeekendRateDropAdena??rates.RateDropAdena):rates.RateDropAdena;
    for(const [source,list]of dropGroups(mob))for(const drop of list){
      if(!dropAllowedOnMap(mob,drop.id)||drop.id===39288||/娃娃/.test(catalog.get(drop.id)?.name||'')||(typeof REMOVED_ITEM_IDS!=='undefined'&&REMOVED_ITEM_IDS.has(drop.id))||(typeof DROP_ONLY_REMOVED_IDS!=='undefined'&&DROP_ONLY_REMOVED_IDS.has(drop.id)))continue;
      const item=catalog.get(drop.id);if(!item||!(drop.chance>0))continue;const coin=drop.id===40308;
      result.push({id:drop.id,key:item.kind+':'+item.id,name:item.name,icon:item.icon,source,...dropChance(mob,drop,weekendActive),min:Math.floor(Math.min(drop.min,drop.max)*(coin?adenaRate:1)),max:Math.floor(Math.max(drop.min,drop.max)*(coin?adenaRate:1))});
    }return result;
  }
  function roll(mob,{potionRate=window.ItemEffects?.expRate()||1}={}){
    const loot=[],weekendActive=rates.weekend&&weekend();
    const adenaRate=weekendActive?(rates.WeekendRateDropAdena??rates.RateDropAdena):rates.RateDropAdena;
    const xpRate=weekendActive?(rates.WeekendRateXp??rates.RateXp):rates.RateXp;
    for(const [,list]of dropGroups(mob))for(const drop of list){
      if(!dropAllowedOnMap(mob,drop.id)||drop.id===39288||/娃娃/.test(catalog.get(drop.id)?.name||'')||(typeof REMOVED_ITEM_IDS!=='undefined'&&REMOVED_ITEM_IDS.has(drop.id))||(typeof DROP_ONLY_REMOVED_IDS!=='undefined'&&DROP_ONLY_REMOVED_IDS.has(drop.id)))continue;
      const item=catalog.get(drop.id);
      if(!item)throw Error('掉落道具不存在：'+drop.id);
      const coin=drop.id===40308;
      if(Math.random()*1000000>=dropChance(mob,drop,weekendActive).chance)continue;
      const low=Math.min(drop.min,drop.max),high=Math.max(drop.min,drop.max);
      const count=Math.floor((low+Math.floor(Math.random()*(high-low+1)))*(coin?adenaRate*(1+(window.MonsterCards?.value('gold')||0)/100):1));
      if(count>0){
        const rolled=catalog.get(window.MonsterPetCollars?.rollItem(item.id))||item;
        loot.push({key:rolled.kind+':'+rolled.id,count,name:rolled.name});
      }
    }
    loot.push(...DBGameRules.killRewards(mob)); loot.push(...(window.TdjSystems?.dolls.potionDrop(mob)||[])); loot.push(...(window.TowerScrolls?.drop(mob)||[])); // 傲慢之塔卷軸／傳送符 // 2026-11-22 魔法娃娃成長藥劑：BOSS 必掉 1～3、一般怪 0.3%
    if(window.MonsterCards)loot.push(...MonsterCards.roll(mob)); // 怪物卡片
    return {experience:Math.max(0,Math.floor(mob.spawn.npc.exp*(window.MonsterCards?.expRate(mob)??1)*xpRate*DBGameRules.xpMultiplier(window.activeCharacterLevel)*potionRate*(1+(window.SoulRings?.bonuses().exp||0)/100))),loot};
  }
  function award(mob){
    if(window.gameFlowState!=='playing'||CharacterActions.dead||OwnedInventory.owner!==window.activeCharacterId)return false;
    if(!mob?.spawn||mob.spawn.resident||mob.spawn.ally||mob.spawn.bot)return false;
    const reward=mob.reward??=roll(mob),before=window.activeCharacterLevel;
    if(reward.claimed)return true;
    // 正義值：打死 lawful 為負的怪（邪惡怪物）加回絕對值（DB npc.lawful，例：骷髏 −12 → +12、巴風特 −500 → +500），上限 32767；先加再存檔，獎勵失敗就退回
    const lawfulBefore=Number(window.activeCharacterLawful)||0,lawfulGain=Math.max(0,-(Number(mob.spawn.npc.raw?.lawful)||0));
    if(lawfulGain)window.activeCharacterLawful=Math.min(32767,lawfulBefore+lawfulGain);
    if(!OwnedInventory.reward(reward.experience,reward.loot)){
      window.activeCharacterLawful=lawfulBefore;
      IslandCombat.stop();
      document.querySelector('#log').textContent='獎勵尚未領取，請確認背包空間及本機存檔可用後再擊殺。';
      return false;
    }
    if(!mob.spawn.arena){window.MonsterCards?.onKill();window.MonsterCards?.flushClaims();}
    reward.claimed=true; // 同一條生命只發一次；儲存失敗仍可用原獎勵重試。
    if(!mob.spawn.arena)window.OfflineIdle?.onKill(mob); // 離線掛機：記錄掛機地圖的擊殺速度與怪物比例（offline-idle.js）
    const text=['擊殺 '+mob.spawn.npc.name,'經驗 +'+reward.experience,...(window.activeCharacterLawful>lawfulBefore?['正義 +'+(window.activeCharacterLawful-lawfulBefore)]:[]),...reward.loot.map(item=>item.name+' × '+item.count)];
    if(window.activeCharacterLevel>before)text.push('升至 Lv. '+window.activeCharacterLevel);
    document.querySelector('#log').textContent=text.join(' · ');
    updateReferenceHud();
    return true;
  }
  return {roll,experienceForLevel:level=>thresholds.find(row=>row[0]===level)?.[1]??null,levelFor,initialExperience,experienceCurveVersion,percentage,applyDeathPenalty,award,dropInfo,get maxExperience(){return maximum;}};
})();
window.PlayerProgression=PlayerProgression;
