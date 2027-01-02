// Talking Island monster behaviour, driven by the server's Map 0 tables.
const IslandNpcAi = (() => {
  const distance = (x, y, tx, ty) => Math.max(Math.abs(x - tx), Math.abs(y - ty));
  const safe = (x, y) => WorldMaps.monsterSafe(window.activeMapId||0,x,y);
  // 強制攻擊：被打的常駐警衛／守護者（有血量）會生氣反擊，安全區也一樣；玩家離開範圍或死亡後消氣、走回原位（island-monsters.js advance）。
  const retaliates = mob => mob.spawn.resident && mob.spawn.npc.hp > 0 && (mob.spawn.npc.kind === 'L1Guard' || mob.spawn.npc.kind === 'L1Guardian');
  const canFight = mob => !mob.spawn.resident && mob.spawn.npc.attack > 0 || !!mob.angry && retaliates(mob);
  const calm = mob => { mob.alert = false; mob.windup = null; mob.angry = false; mob.botEnemy = null; mob.botControlUntil = 0; };
  const swing = npc => npc.attack || 1000; // 部分警衛 DB 沒有攻擊動作時間
  let owner, slowedUntil = 0, cursedUntil = 0, immuneUntil = 0, poisoned = false, poisonAt = 0, poisonUntil = 0, stoneGuardUntil=0, slowGuardUntil=0, lastControlResult=null, resistanceNoticeAt=0,stonePendingUntil=0,pendingStoneDuration=0;

  function reset(mob) {
    mob.aiOwner = owner;
    mob.alert = false;
    mob.angry = false;
    mob.windup = null;
    mob.shadowTarget = null;
    mob.botEnemy = null; mob.botControlUntil = 0;
    mob.ready = 0;
    mob.action = null;
    mob.skillUse = new Map();
    mob.mp = mob.spawn.npc.mp;
    mob.enraged=false;
  }

  function playerActive() {
    const id = window.gameFlowState === 'playing' ? window.activeCharacterId : null;
    if (id !== owner) {
      owner = id;window.BossCombat?.clear();
      slowedUntil = cursedUntil = immuneUntil = stoneGuardUntil = slowGuardUntil = 0;lastControlResult=null;stonePendingUntil=pendingStoneDuration=0;
      poisoned=false;poisonAt=poisonUntil=0;
    }
    if(id)window.BossCombat?.tick(movementTime());
    return id && !CharacterActions.dead;
  }

  function provoke(mob, nearby) {
    if (mob.aiOwner !== owner) reset(mob);
    if (playerActive() && retaliates(mob)) mob.angry = true;
    if (!playerActive() || !canFight(mob) || !mob.angry && (safe(worldX, worldY) || safe(mob.x, mob.y))) return;
    if(mob.botEnemy){mob.botEnemy=null;mob.windup=null;}
    mob.alert = true;
    const npc = mob.spawn.npc;
    for (const ally of nearby) {
      // 附近 6 格內同種類的警衛／守護者一起反擊
      if (mob.angry && ally !== mob && ally.hp && retaliates(ally) && ally.spawn.npc.kind === npc.kind && distance(mob.x, mob.y, ally.x, ally.y) <= 6) {
        if (ally.aiOwner !== owner) reset(ally);
        ally.angry = ally.alert = true;
        continue;
      }
      if (ally === mob || !ally.hp || !canFight(ally)) continue;
      if (mob.pack && ally.pack === mob.pack ||
          npc.family && ally.spawn.npc.family === npc.family && ally.spawn.npc.familyAggro &&
          distance(mob.x, mob.y, ally.x, ally.y) <= 6) {
        if (ally.aiOwner !== owner) reset(ally);
        ally.alert = true;
      }
    }
  }

  function range(skill, basicRange) {
    return skill.range || (skill.spell?.range > 0 ? skill.spell.range : basicRange);
  }

  function castRange(mob,k,basic){const r=range(k,basic);return window.BossCombat?.reach(mob,k,r)??r;}
  function supportedSpell(skill){return skill.type!==2||!skill.spell||skill.spell.damage?.some(Boolean)||[11,29,33,76].includes(skill.id);}
  function pickSkill(mob, gap, now, basicRange, ally=false) {
    const boss=window.BossCombat?.is(mob);
    return mob.spawn.npc.skills.find(skill => {
      if(skill.forms&&!skill.forms.includes(mob.spawn.npc.gfx))return false; // 只有指定變身階段才會的招式
      if(ally&&skill.type!==1&&skill.type!==3&&!(skill.type===2&&skill.spell?.damage?.some(Boolean)))return false;
      if (!(boss && BossCombat.special(skill)) && (skill.type !== 1 && (skill.type !== 2 || !skill.spell) || !supportedSpell(skill))) return false;
      if (gap > castRange(mob,skill,basicRange) || skill.triggerRange > 0 && gap > skill.triggerRange ||
          skill.triggerRange < 0 && gap > -skill.triggerRange ||
          skill.hp && mob.hp * 100 > mob.spawn.npc.hp * skill.hp ||
          (skill.spell?.mp || 0) > mob.mp) return false;
      const use = mob.skillUse.get(skill.order);
      if (use && (now < use.ready || skill.limit > 0 && use.count >= skill.limit)) return false;
      return !skill.chance || Math.random() * 100 < skill.chance;
    });
  }

  function strike(mob, skill, now, quiet = false, sword = mob.action?.sword,swordDuration=mob.action?.swordDuration) { // quiet：特效已由 arena-battle.js 播過，只算傷害
    const npc = mob.spawn.npc;
    const world=window.BossCombat?.world?.(mob);
    if(world&&!skill&&!quiet)IslandMonsters.playEffect(BossCombat.WAVE,worldX,worldY,now,{heading:0});
    if (skill && !quiet) {
      const self=window.BossCombat?.is(mob)&&skill.spell?.target==='none';
      IslandMonsters.playEffect(skill.gfx || skill.spell?.gfx, self?mob.x:worldX, self?mob.y:worldY, now, {heading:mob.heading,origin:{x:mob.x,y:mob.y}});
      IslandMonsters.playEffect(skill.spell?.gfx2, worldX, worldY, now);
    }
    if ([11,29,33,76].includes(skill?.id)) {applyNegativeStatus(mob,skill,now);return;}
    if(skill&&window.BossCombat?.is(mob)&&BossCombat.special(skill)){BossCombat.cast(mob,skill,now);return;}
    if(skill&&!supportedSpell(skill))return;
    const swordRules=window.BossCombat?.sword;
    if(swordRules?.combo(mob,skill,sword,swordDuration||mob.spawn.npc.attack||1000,
      damage=>CharacterActions.damage(damage,{animate:false,trueDamage:true}),
      ()=>!CharacterActions.dead&&window.gameFlowState==='playing'&&(window.IslandMonsters?.hasMob?.(mob)??true)))return;
    window.BossCombat?.splash(mob,skill);
    const result=NativeCombatRules.resolve(mob,skill);
    if(window.BossCombat)result.damage=BossCombat.scale(mob,skill,result.damage);
    if(swordRules)result.damage=swordRules.damage(mob,skill,result.damage,sword);
    if(result.oilEvade)IslandMonsters.playParasol('evade',worldX,worldY,now,{toward:{x:mob.x,y:mob.y}});
    if(!result.hit||result.damage<=0)return;
    const incoming=window.MonsterCards?.incoming(mob,result.damage)??result.damage,dealt=window.ClassBuffs?ClassBuffs.onHurt(mob,incoming,skill):incoming;if(dealt<=0)return;
    CharacterActions.damage(dealt, {
      animate: !movementAnimating() && !navigationPath.length && !characterMovementBlocked()
    });
    // Core L1AttackNpc poison type 1: 15% infection, 20 HP every 3000 ms; local duration capped at 30 seconds.
    if(!skill&&npc.poison===1&&Math.random()<.15*(1-Math.min(200,Math.max(0,window.NativeCombatRules?.defense?.().mr||0))/250)&&!CharacterActions.dead)infectPoison(now);
  }
  function applyNegativeStatus(mob,skill,now=movementTime()){
    if(!playerActive()||![11,33,29,76].includes(skill?.id))return false;
    if(skill.id===11){if(poisoned&&now<poisonUntil||window.ClassBuffs?.blocksNegative?.(skill))return false;const mr=Math.max(0,window.NativeCombatRules?.defense?.().mr||0),chance=Math.max(5,60-mr*.25);if(Math.random()*100>=chance)return false;const applied=infectPoison(now);lastControlResult={id:11,applied,chance,durationMs:30000};return applied;}
    advanceStone(now);
    const stone=skill.id===33,name=stone?'石化':'緩速',activeUntil=stone?cursedUntil:slowedUntil,guardUntil=stone?stoneGuardUntil:slowGuardUntil;
    if(now<activeUntil||now<guardUntil||stone&&stonePendingUntil>now){lastControlResult={id:skill.id,applied:false,reason:'guard'};return false;}
    if(window.ClassBuffs?.blocksNegative?.(skill)){lastControlResult={id:skill.id,applied:false,reason:'barrier'};return false;}
    const d=window.NativeCombatRules?.defense?.()||{},mr=Math.max(0,Number(d.mr)||0),res=Math.max(0,Number(d.status?.[stone?'stone':'sustain'])||0);
    const level=Number(window.activeCharacterLevel)||1,enemy=Number(mob?.spawn?.npc?.level)||1,chance=res>=100?0:Math.max(5,Math.min(80,Math.max(10,60+(enemy-level)*2))-mr*.25-res);
    if(Math.random()*100>=chance){lastControlResult={id:skill.id,applied:false,reason:'resisted',chance};if(now>=resistanceNoticeAt){window.toast?.('抵抗'+name);resistanceNoticeAt=now+2500;}return false;}
    if(!stone&&window.NativePotions?.cancelHaste?.()){
      lastControlResult={id:skill.id,applied:true,reason:'haste-cancelled',chance,durationMs:0,delayMs:0};
      return true;
    }
    const duration=stone?4000:Math.max(1000,(Number(skill.spell?.duration)||5)*1000);
    if(stone){stonePendingUntil=now+5000;pendingStoneDuration=duration;}else{slowedUntil=now+duration;slowGuardUntil=slowedUntil+3000;}
    lastControlResult={id:skill.id,applied:true,chance,durationMs:duration,delayMs:stone?5000:0};window.NativePotions?.sync();window.PlayerAppearance?.sync();return true;
  }
  function advanceStone(now=movementTime()){
    if(!stonePendingUntil||now<stonePendingUntil||window.activeCharacterId!==owner||CharacterActions.dead)return;
    cursedUntil=stonePendingUntil+pendingStoneDuration;stoneGuardUntil=cursedUntil+8000;stonePendingUntil=pendingStoneDuration=0;
  }
  function cureSlow(){
    const now=movementTime();
    if(window.activeCharacterId!==owner||now>=slowedUntil)return false;
    slowedUntil=0;slowGuardUntil=now+3000;
    window.NativePotions?.sync();window.PlayerAppearance?.sync();
    return true;
  }
  function cureStone(){
    const now=movementTime();advanceStone(now);if(window.activeCharacterId!==owner||!stonePendingUntil&&now>=cursedUntil)return false;
    stonePendingUntil=pendingStoneDuration=cursedUntil=0;stoneGuardUntil=now+8000;window.NativePotions?.sync();window.PlayerAppearance?.sync();return true;
  }

  function infectPoison(now=movementTime()){
    if(!playerActive())return false;if(window.ClassBuffs?.active(104))return false; /* 黑妖毒性抵抗：不會中毒 */if(poisoned&&now<poisonUntil)return false;poisoned=true;poisonAt=now+3000;poisonUntil=now+30000;
    window.NativePotions?.sync();window.PlayerAppearance?.sync();return true;
  }
  function curePoison(){poisoned=false;poisonAt=poisonUntil=0;if(window.playerItemState){delete playerItemState.poison;delete playerItemState.poisoned;}window.NativePotions?.sync();window.PlayerAppearance?.sync();}
  function poisonTick(){if(!playerActive()){if(CharacterActions.dead)stonePendingUntil=pendingStoneDuration=cursedUntil=0;return;}const now=movementTime();advanceStone(now);if(!poisoned)return;if(now>=poisonUntil){curePoison();return;}if(now<poisonAt)return;poisonAt=now+3000;CharacterActions.damage(20,{animate:false});if(CharacterActions.dead)curePoison();}
  setInterval(poisonTick,250);

  function provokeBot(mob, attacker){
    playerActive();if(mob.aiOwner!==owner)reset(mob);
    if(!mob.hp||!canFight(mob)||!attacker?.hp||!attacker.spawn.bot||attacker.fp?.hidden||safe(mob.x,mob.y)||safe(attacker.x,attacker.y)||(mob.spawn.mapId||0)!==(attacker.spawn.mapId||0))return false;
    if(mob.botEnemy!==attacker)mob.windup=null;
    mob.botEnemy=attacker;mob.alert=true;return true;
  }
  function fightBot(mob,now,steps,stepToward){
    const target=mob.botEnemy;
    if(!target?.hp||target.fp?.hidden||!canFight(mob)||(mob.spawn.mapId||0)!==(target.spawn.mapId||0)||safe(mob.x,mob.y)||safe(target.x,target.y)||distance(mob.x,mob.y,target.x,target.y)>18||distance(mob.homeX,mob.homeY,target.x,target.y)>(mob.spawn.movement||12)+2){calm(mob);return false;}
    if(mob.step||now<(mob.botControlUntil||0))return true;
    const gap=distance(mob.x,mob.y,target.x,target.y),reach=Math.max(1,mob.spawn.npc.ranged||1),clear=IslandCombat.clearShot(mob.x,mob.y,target.x,target.y);
    if(mob.windup){const hit=mob.windup;if(now>=hit.at){mob.windup=null;if(hit.bot===target&&gap<=reach&&clear)window.FakePlayers?.monsterHurt(target,Math.max(1,Math.floor((mob.spawn.npc.level||1)*.6)+1+Math.floor(Math.random()*6)),now,mob);}return true;}
    if(now<mob.ready)return true;
    if(gap&&gap<=reach&&clear){const heading=steps.findIndex(([x,y])=>x===Math.sign(target.x-mob.x)&&y===Math.sign(target.y-mob.y));if(heading>=0)mob.heading=heading;const duration=swing(mob.spawn.npc);mob.action={clip:'attack',start:now,end:now+duration};mob.windup={bot:target,at:now+duration*.45};mob.ready=now+duration;CombatSound.monsterAttack(mob,null,duration);}
    else if(!window.ClassBuffs?.rooted(mob))stepToward(mob,target.x,target.y,now);
    return true;
  }
  function beginAttack(mob,skill,now){
    const npc=mob.spawn.npc;
    const rage=window.BossCombat?.rage(mob);
    if(rage&&!mob.enraged){mob.enraged=true;window.toast?.(npc.name+" 進入狂暴！");}
    const baseDuration = (skill?.ms || (skill?.type === 2 ? npc.cast || swing(npc) : swing(npc)))*(rage&&skill&&!skill.ki ? .8 : 1);
    const sword=window.BossCombat?.sword?.begin(mob,skill),duration=window.BossCombat?.sword?.duration(baseDuration,sword)??baseDuration;
    if (skill) {
      const use = mob.skillUse.get(skill.order);
      mob.skillUse.set(skill.order, {count: (use?.count || 0) + 1, ready: now + Math.max(skill.reuse, skill.spell?.reuse || 0)});
      mob.mp -= skill.spell?.mp || 0;
    }
    mob.action = {clip: skill?.clip || (skill?.type === 2 ? 'cast' : skill?.action === 30 ? 'special' : 'attack'), start: now, end: now + duration, order: skill?.order,...(sword?{sword,swordDuration:duration}:{})};
    CombatSound.monsterAttack(mob,skill,duration);
    if(skill?.ki)IslandMonsters.playKi(skill.ki,mob,worldX,worldY,now,duration);
    return duration;
  }
  function update(mob, now, mobs, steps, stepToward) {
    if (mob.aiOwner !== owner) {
      reset(mob);
    }
    if(mob.botEnemy&&!mob.shadowTarget){fightBot(mob,now,steps,stepToward);return true;}
    if (window.Summons?.drive(mob, now, stepToward)) return true;
    if (!canFight(mob) || !playerActive() || now < immuneUntil || !mob.angry && (safe(worldX, worldY) || safe(mob.x, mob.y)) || window.ClassBuffs?.invisible()) {
      calm(mob);
      return false;
    }
    const gap = distance(mob.x, mob.y, worldX, worldY);
    const leash = mob.spawn.movement || 12;
    if (!mob.spawn.arena && (gap > 18 || distance(mob.homeX, mob.homeY, worldX, worldY) > leash + 2)) {
      calm(mob);
      return false;
    }
    const clear = gap <= (window.ClassBuffs?.vision?.(mob)??14) && IslandCombat.clearShot(mob.x, mob.y, worldX, worldY);
    if (!mob.alert && mob.spawn.npc.aggressive && gap <= 14 && clear) provoke(mob, mobs);
    if (!mob.alert) return false;
    if(gap>(window.ClassBuffs?.vision?.(mob)??14)&&window.ClassBuffs?.vision?.(mob)===1){mob.windup=null;return false;}
    if (mob.step) return true;
    // 攻擊最小距離 1 格：跟玩家同一格（重疊）時先退到旁邊空格再出手
    if (gap === 0 && !mob.windup?.skill?.hits) {
      const first = Math.floor(Math.random() * steps.length);
      for (let i = 0; i < steps.length; i++) { const [dx, dy] = steps[(first + i) % steps.length]; if (stepToward(mob, mob.x + dx * 2, mob.y + dy * 2, now)) break; }
      return true;
    }
    const npc = mob.spawn.npc, basicRange = Math.max(1, npc.ranged);
    if (mob.windup) {
      const hit = mob.windup;
      if (now >= hit.at) {
        mob.windup = null;
        // 世界 BOSS 出手後，跑開或躲到障礙物後面也會被打中
        if (window.BossCombat?.fullBattle?.(mob,hit.skill) || window.BossCombat?.sure?.(mob) || clear && gap <= hit.range) strike(mob, hit.skill, now,false,hit.sword);
        // 多段技能（skill.hits）：排入下一段，直到打完、BOSS 倒下或玩家倒下
        const next=(hit.step||0)+1,times=hit.skill?.hits;
        if(times?.[next]!==undefined&&mob.hp>0&&!CharacterActions.dead)mob.windup={...hit,step:next,at:hit.start+hit.duration*times[next]};
      }
      return true;
    }
    if (now < mob.ready) return true;
    const skill = clear && !window.ClassBuffs?.silenced(mob) ? pickSkill(mob, gap, now, basicRange) : null;
    if (clear && (skill || gap <= basicRange)) {
      const dx = Math.sign(worldX - mob.x), dy = Math.sign(worldY - mob.y);
      const heading = steps.findIndex(([x, y]) => x === dx && y === dy);
      if (heading >= 0) mob.heading = heading;
      const duration=beginAttack(mob,skill,now);
      mob.windup = {skill, start:now, duration, range: skill ? castRange(mob,skill,basicRange) : basicRange, sword:mob.action.sword,at: now + (window.BossCombat?.sword?.hitDelay(duration,mob.action.sword,skill?.hit||.45)??duration*(skill?.hit||.45))};
      mob.ready = now + duration * (window.ClassBuffs?.slowed(mob) ? 1.33 : 1);
    } else if (!window.ClassBuffs?.rooted(mob)) {
      stepToward(mob, worldX, worldY, now);
    }
    return true;
  }

  const revive = document.createElement('button');
  revive.type = 'button';
  revive.textContent = '回村復活';
  revive.hidden = true;
  revive.style.cssText = 'position:absolute;z-index:18;left:50%;top:63%;transform:translateX(-50%);background:#231d12;color:#ffedbf;border:1px solid #b8924f;border-radius:6px;padding:12px 24px';
  revive.onclick = () => {
    if (CharacterActions.dead && window.ArenaBattle?.active) { ArenaBattle.settle(); return; } // 競技場倒下：結算後送出場外
    if (!CharacterActions.dead || !CharacterActions.revive()) return;
    // Converted dungeon maps: restart at the DB getback town (dungeon-portals.js), like the home scroll.
    const dungeon = window.WorldMaps?.isDungeon(window.activeMapId || 0) && window.DungeonPortals?.homeTarget(NATIVE_DUNGEON_MAPS[window.activeMapId]);
    const spot = dungeon?.points?.[Math.floor(Math.random() * dungeon.points.length)];
    if (spot) {
      revive.hidden = true; slowedUntil = cursedUntil = 0; immuneUntil = movementTime() + 3000;
      WorldMaps.travel(dungeon.mapId, spot[0], spot[1]).then(ok => { if (ok) DungeonPortals.settle(); window.GameEntry?.saveActive(); });
      return;
    }
    worldX = island.spawn.x;
    worldY = island.spawn.y;
    resetMovementState();
    slowedUntil = cursedUntil = 0;
    immuneUntil = movementTime() + 3000;
    recenter();
    window.GameEntry?.saveActive();
    revive.hidden = true;
  };
  game.append(revive);
  return {reset, strike, pickSkill,beginAttack,castRange,playerActive, provoke, provokeBot, update, canFight,infectPoison,curePoison,cureStone,cureSlow,applyNegativeStatus,get lastControlResult(){return lastControlResult;},
    updateRevive(){revive.textContent = window.ArenaBattle?.active ? '結算離場' : '回村復活'; revive.hidden = window.gameFlowState !== 'playing' || !CharacterActions.dead;},
    cure(){window.BossCombat?.clear();cureStone();cureSlow();curePoison();},
    get negativeEffects(){
      if(window.gameFlowState!=='playing'||CharacterActions.dead||window.activeCharacterId!==owner)return [];
      const now=movementTime(),effects=window.BossCombat?.list(now)||[];advanceStone(now);
      if(now<stonePendingUntil)effects.push({id:'petrify-warning',name:'木乃伊詛咒倒數',icon:'assets/interface/skills/33.png',description:'倒數後石化；目前仍可行動，可施放聖潔之光解除。解毒藥水無效',remainingMs:stonePendingUntil-now});
      if(poisoned&&now<poisonUntil)effects.push({id:'poison',name:'中毒',icon:'assets/interface/skills/11.png',description:'每 3 秒損失 20 HP，持續 30 秒，可提前解毒',remainingMs:poisonUntil-now});
      if(now<cursedUntil)effects.push({id:'petrify',name:'石化',icon:'assets/interface/skills/33.png',description:'無法移動或行動；不刷新時間，解除後 8 秒免疫再次石化',remainingMs:cursedUntil-now});
      if(now<slowedUntil)effects.push({id:'slow',name:'緩速',icon:'assets/interface/skills/29.png',description:'移動速度降低',remainingMs:slowedUntil-now});
      return effects;
    },
    get cursed(){if(window.activeCharacterId!==owner||CharacterActions.dead)return false;advanceStone();return movementTime()<cursedUntil||!!window.BossCombat?.active('stun');},
    get pendingCurse(){return window.activeCharacterId===owner&&!CharacterActions.dead&&movementTime()<stonePendingUntil;},
    get poisoned(){return window.activeCharacterId===owner&&poisoned&&movementTime()<poisonUntil&&!CharacterActions.dead;},
    get slowed(){return window.activeCharacterId === owner && movementTime() < slowedUntil;}
  };
})();window.IslandNpcAi=IslandNpcAi;
