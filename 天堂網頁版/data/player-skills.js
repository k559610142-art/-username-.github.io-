const PlayerSkills = (() => {
  const {skills,books}=playerSkillData;
  const learned=()=>OwnedInventory.owner===window.activeCharacterId?OwnedInventory.skills:{ids:[],element:''};
  const errors=message=>{document.querySelector('#log').textContent=message;return false;};
  let signature='',owner='',cooldowns=new Map();
  function validate(state){
    if(state===undefined)return null;
    if(!state||!Array.isArray(state.ids)||state.ids.some(id=>!Number.isInteger(id)||!skills[id])||
      new Set(state.ids).size!==state.ids.length||!['','地','風','水','火'].includes(state.element))return '技能存檔資料有誤。';
    return null;
  }
  function availableIds(){
    if(OwnedInventory.owner!==window.activeCharacterId)return [];
    return [...new Set([...learned().ids.filter(id=>Object.hasOwn(OilParasolRules.skills,id)===(job==='油傘女')),...(window.PlayerAbilityRules?.helmetSkills()||[])])];
  }
  function knows(id){return availableIds().includes(id);}
  function isBook(key){return !!books[key.split(':')[1]];}
  function learn(uid){
    const item=OwnedInventory.items.find(e=>e.uid===uid);
    const book=item&&books[item.item.id];
    if(!book||window.gameFlowState!=='playing'||CharacterActions.dead)return false;
    const minimum=book.min[job];
    if(minimum===undefined)return errors('目前職業無法學習這項技能。');
    if((window.activeCharacterLevel||1)<minimum)return errors('學習「'+skills[book.skill].name+'」需要 '+minimum+' 級。');
    if(learned().ids.includes(book.skill))return errors('已經學會這項技能。');
    if(book.element&&learned().element!==book.element)return errors('需要選擇'+book.element+'屬性才能學習。');
    if(characterMovementBlocked()||movementAnimating())return false;
    const ok=OwnedInventory.learnSkill(uid,book.skill);
    if(ok){signature='';syncQuickSlots();}
    return ok;
  }
  function description(id, catalogSkill){
    const skill=skills[id];
    if(!skill)return null;
    const oil=OilParasolRules.skillIds,oilSkill=Object.hasOwn(OilParasolRules.skills,id);
    const passive=!!window.ClassBuffs?.isPassive(id);
    const oilUsage={
      [oil.slash]:'選取相鄰 1 格內的怪物。',
      [oil.counter]:'選取相鄰 1 格內的怪物。',
      [oil.sweep]:'以自己為中心施放，無須先選怪物。',
      [oil.riposte]:'以自己為中心施放，無須先選怪物。有剩餘護盾時才會追加傷害。',
      [oil.twinSweep]:'先施放油傘影分身，並在分身消失前使用。',
      [oil.shield]:'對自己施放。',
      [oil.step]:'對自己施放。',
      [oil.decoy]:'直接施放，分身會出現在身旁。',
      [oil.lightfoot]:'學會後持傘時自動生效。',
      [oil.shieldMastery]:'學會後，施放張傘護身時自動生效。'
    };
    const [describedEffect,describedUsage]=playerSkillDescriptions[id]||[];
    const usage=oilUsage[id]||describedUsage||(skill.target==='attack'&&skill.range>0?'選取 '+skill.range+' 格內的目標。':'');
    const material=skill.materialCount?interfaceCatalog.items.find(item=>item.id===skill.material)?.name:'';
    return {
      effect:skill.description||describedEffect||catalogSkill?.description||'',
      usage:oilSkill&&!passive?'需裝備傘類武器。'+usage:usage,
      passive,oilSkill,
      learningLevel:oilSkill?OilParasolRules.bookItems.find(book=>book.bookSkill===id)?.minLevel:null,
      cooldown:skill.reuse>0?skill.reuse/1000:0,
      duration:skill.duration||0,
      mana:window.PlayerAbilityRules?.manaCost(skill)??skill.mp,
      hp:skill.hp||0,
      material:material?material+' ×'+skill.materialCount:''
    };
  }
  function supports(id){
    const skill=skills[id];
    // Support／debuff／passive skills of every class go to data/class-buffs.js (ClassBuffs). Here: direct damage and healing;
    // for 龍騎士／幻術師／戰士 (id ≥ 181) the DB damage field of buffs is a power value, so only target 'attack' counts.
    if(window.ClassBuffs?.handles(id))return !!skill;
    if(id>=181)return !!skill&&skill.target==='attack'&&skill.damage.some(Boolean);
    return !!skill&&(skill.damage.some(Boolean)||id===87);
  }
  const isHealing=skill=>/治癒|恢復|體力回復|生命的祝福/.test(skill.name);
  function attackArea(id){
    const skill=skills[id];
    if(!skill||!supports(id)||isHealing(skill))return null;
    if(window.ClassBuffs?.handles(id))return ClassBuffs.attackArea(id);
    const meta=window.PLAYER_ABILITY_DATA?.skills[id];
    const radius=Number(skill.area??meta?.area)||0;
    return radius>0?{radius,self:skill.target==='none'||meta?.range===-1}:null;
  }
  function areaTargets(id,mob=IslandMonsters.target,maxRadius=Infinity){
    const area=attackArea(id);
    if(!area)return [];
    if(area.parasol){
      return (ClassBuffs.parasolAreaTargets(id)||[]).filter(m=>Math.max(Math.abs(m.x-worldX),Math.abs(m.y-worldY))<=maxRadius);
    }
    if(!area.self&&(!mob?.hp||Math.max(Math.abs(mob.x-worldX),Math.abs(mob.y-worldY))>(skills[id].range>0?skills[id].range:10)||
      !IslandCombat.clearShot(worldX,worldY,mob.x,mob.y)))return [];
    const x=area.self?worldX:mob.x,y=area.self?worldY:mob.y;
    return IslandMonsters.around(x,y,Math.min(area.radius,maxRadius))
      .filter(target=>IslandCombat.clearShot(worldX,worldY,target.x,target.y));
  }
  function cast(id,options={}){
    const skill=skills[id];
    if(skill&&knows(id)&&!supports(id))return errors('「'+skill.name+'」的效果尚未實作。');
    if(skill&&window.ClassBuffs?.handles(id))return ClassBuffs.cast(id,options);
    if(!skill||!options.scroll&&!knows(id)||!supports(id)||CharacterActions.dead||window.gameFlowState!=='playing'||
      CharacterActions.skillBlocked()||!TransformCards.canCast)return false;
    const now=movementTime();
    if(owner!==window.activeCharacterId){owner=window.activeCharacterId;cooldowns.clear();}
    if(now<(cooldowns.get(id)||0))return false;
    const healing=isHealing(skill);
    if(healing&&window.GroupHealing?.isGroup(skill)&&window.LocalServerClient?.online)return GroupHealing.castOnline(skill);
    // 2026-11-20 手動施放單體治癒：有輔助目標（點隊友／召喚物／其他玩家）就補對方；範圍治癒、自動補血照舊補自己
    if(healing&&options.petTarget&&[1,19,35].includes(id))return healAlly(id,skill,options.petTarget,options,now);
    const ally=healing&&options.support&&!window.GroupHealing?.isGroup(skill)?window.ClassBuffs?.supportTarget?.(skill):null;
    if(ally===false)return false;
    if(ally)return healAlly(id,skill,ally,options,now);
    const area=attackArea(id);
    const areaVictims=area?areaTargets(id):null;
    const mob=area?.self?areaVictims[0]:IslandMonsters.target;
    if(!healing&&mob?.spawn.bot&&!window.FakePlayers?.canAttack(mob))return false;
    const range=skill.range>0?skill.range:10;
    if(!healing&&(!mob?.hp||Math.max(Math.abs(mob.x-worldX),Math.abs(mob.y-worldY))>range||
      !IslandCombat.clearShot(worldX,worldY,mob.x,mob.y)))return false;
    const result=PlayerAbilityRules.magicAmount(skill,id===87?null:mob,{healing});
    const amount=healing?window.MonsterCards?.scale(result.amount,'heal')??result.amount:result.amount;
    if(!(options.pay?options.pay():OwnedInventory.castCost(skill,healing?Math.min(maxHp,hp-skill.hp+amount):undefined)))return false;
    if(!CharacterActions.play('skill'))return false;
    window.ClassBuffs?.reveal();
    cooldowns.set(id,now+skill.reuse);
    IslandMonsters.playEffect(skill.gfx,healing||area?.self?worldX:mob.x,healing||area?.self?worldY:mob.y,now);
    if(healing)window.GroupHealing?.applyAllies(skill,amount);
    if(!healing){
      const targets=area?[...new Set([mob,...areaVictims])]:[mob];
      for(const victim of targets){if(!victim?.hp||victim.spawn.ally||victim!==mob&&victim.spawn.resident||victim.spawn.bot&&!window.FakePlayers?.canAttack(victim)||!IslandCombat.clearShot(worldX,worldY,victim.x,victim.y))continue;
       const hitResult=victim===mob?result:PlayerAbilityRules.magicAmount(skill,victim);
       window.ClassBuffs?.consumeErase?.(victim);
       if(victim!==mob)IslandMonsters.playEffect(skill.gfx,victim.x,victim.y,now);
       if(!hitResult.hit){
        victim.rangedMissUntil=now+650;
        if(!victim.spawn.bot)window.IslandNpcAi?.provoke(victim,[]);
        continue;
       }
       if(hitResult.critical)victim.magicCriticalUntil=now+650;
       victim.allyTarget=null;
       if(hitResult.amount>0)IslandMonsters.damage(victim,hitResult.amount,{magic:id});
      }
      if(id>=181&&result.hit)window.ClassBuffs?.afterCast(id,mob);
      if(id===87){if(PlayerAbilityRules.statusHits({...skill,id},mob))mob.ready=Math.max(mob.ready||0,now+skill.duration*1000);else mob.rangedMissUntil=now+650;}
    }
    return true;
  }
  function healAlly(id,skill,ally,options,now){
    const max=Number(ally.spawn.npc.hp)||ally.hp;
    if(ally.hp>=max){toast((ally.fp?.name||ally.spawn.npc.name)+' 的體力是滿的。');return false;}
    const peer=ally.spawn.peer;
    if(peer&&!window.ArenaBattle?.canHeal(ally)){toast('現在無法幫這位玩家補血。');return false;}
    const amount=PlayerAbilityRules.magicAmount(skill,null,{healing:true}).amount;
    if(!(options.pay?options.pay():OwnedInventory.castCost(skill)))return false;
    if(!CharacterActions.play('skill'))return false;
    window.ClassBuffs?.reveal();cooldowns.set(id,now+skill.reuse);
    IslandMonsters.playEffect(skill.gfx,ally.x,ally.y,now);
    if(peer){ArenaBattle.healPeer(ally,Math.max(1,amount),{...skill,id});return true;}
    ally.hp=Math.min(max,ally.hp+Math.max(1,amount));if(ally.fp)ally.fp.hpShow=now+3000;
    window.PartyHud?.refresh?.();window.GameEntry?.saveActive?.();
    return true;
  }
  function syncQuickSlots(){
    if(window.QuickSlots)return QuickSlots.render();
    const active=window.gameFlowState==='playing';
    const ids=active?availableIds():[];
    const key=[window.activeCharacterId,active,...ids].join('|');
    if(signature===key)return;
    signature=key;
    const slots=[...document.querySelectorAll('.skill-quick-group .combat-quick-slot')];
    slots.forEach((button,index)=>{
      const skill=skills[ids[index]],iconData=interfaceCatalog.skills.find(s=>s.id===skill?.id);
      button.replaceChildren(uiElement('small','quick-key','F'+(index+1)));
      button.classList.toggle('empty-quick-slot',!skill);
      button.disabled=!skill;
      button.title=skill?.name||'空技能快捷欄';
      button.setAttribute('aria-label',button.title);
      button.onclick=skill?()=>{if(supports(skill.id))cast(skill.id,{support:true,manual:true});else panel('magic');}:null;
      if(skill&&iconData?.icon){const image=document.createElement('img');image.src=iconData.icon;image.alt='';button.prepend(image);}
    });
  }
  const baseMagicPane=renderMagicPane;
  renderMagicPane=function(){
    const pane=baseMagicPane();
    const header=pane.querySelector('.classic-window-header');
    if(!availableIds().length){
      const grid=pane.querySelector('.magic-grid');
      grid?.append(uiElement('p','','尚未學習技能。'));
    }
    if(job==='妖精'&&learned().element){ // 2026-11-17：已選屬性 → 顯示目前屬性與「解除精靈力」（兩段式確認，避免誤按）
      const box=uiElement('div','elf-element-box');box.append(uiElement('span','','精靈屬性：'+learned().element+' '));
      const cost=OwnedInventory.elfResetCost(),btn=uiElement('button','','解除精靈力（'+cost.toLocaleString()+' 天幣）');btn.type='button';
      let armed=false;btn.onclick=()=>{if(!armed){armed=true;btn.textContent='確定解除？已學的屬性魔法會遺忘';return;}if(OwnedInventory.resetElfElement(false))panel('magic');};box.append(btn);
      if(OwnedInventory.hasMemoryCandle()){const c=uiElement('button','','用回憶蠟燭解除');c.type='button';let a2=false;c.onclick=()=>{if(!a2){a2=true;c.textContent='確定用回憶蠟燭解除？';return;}if(OwnedInventory.resetElfElement(true))panel('magic');};box.append(c);}
      header.after(box,uiElement('small','','解除後回到純真狀態，可重新選擇屬性；已學的屬性魔法會一併遺忘。天幣費用每解除一次加倍。'));
    }
    if(job==='妖精'&&!learned().element){
      const label=uiElement('label','','精靈屬性 ');
      const select=uiElement('select','');
      for(const [value,text] of [['','請選擇'],['地','地'],['風','風'],['水','水'],['火','火']]){
        const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);
      }
      select.disabled=(window.activeCharacterLevel||1)<30;
      select.onchange=()=>{if(!select.value)return;const ok=document.createElement('button');ok.type='button';ok.textContent='確定選擇「'+select.value+'」';ok.onclick=()=>{if(OwnedInventory.setElfElement(select.value))panel('magic');};label.querySelector('button')?.remove();label.append(ok);};
      label.append(select);
      header.after(label,uiElement('small','','30 級可選擇精靈屬性。'));
    }
    return pane;
  };
  syncQuickSlots();
  return {validate,knows,availableIds,isBook,learn,description,supports,attackArea,areaTargets,cast,syncQuickSlots};
})();
window.PlayerSkills=PlayerSkills;
