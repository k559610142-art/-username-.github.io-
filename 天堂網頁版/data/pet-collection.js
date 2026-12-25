window.PetCollection=(()=>{
 let panel=null,refresh=null;
 const el=(tag,cls,text)=>uiElement(tag,cls,text);
 let manager=null;
 function openSummons(onClose){
  if(manager?.open||window.gameFlowState!=='playing')return;
  const owner=window.activeCharacterId;
  const box=manager=el('dialog','diamond-commerce daily-check-in');
  box.setAttribute('aria-label','召喚物管理');
  const heading=el('div','dc-heading'),close=el('button','dc-close','✕');
  close.type='button';close.setAttribute('aria-label','關閉召喚物管理');close.onclick=()=>box.close();
  heading.append(el('strong','','召喚物管理'),close);
  const body=el('div','dc-body'),list=el('div'),notice=el('p','dc-notice');
  notice.setAttribute('role','status');
  const labels={attack:'攻擊',follow:'跟隨',stay:'待命',release:'解除召喚'};
  function controls(mob){
   const bar=el('div');
   bar.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:6px 0';
   const buttons=[];
   for(const [mode,label] of Object.entries(labels)){
    const button=el('button','dc-button',(mob?'':'全部')+label);
    button.type='button';button.style.cssText='width:auto;flex:1 0 auto;font-size:14px;padding:6px 10px';
    if(mode==='release')button.style.color='#ffb499';
    button.onclick=()=>{
     if(owner!==window.activeCharacterId)return;
     if(mode==='release'&&!confirm('確定解除'+(mob?'「'+mob.spawn.npc.name+'」':'全部召喚物')+'？解除後會關閉自動召喚。'))return;
     const ok=Summons.command(mode,mob);
     notice.textContent=!ok?'操作未完成，請確認召喚物狀態或存檔連線。':mode==='release'?'已解除召喚。要恢復自動召喚，請至輔助系統 → 召喚重新開啟。':'已切換為'+label+'。';
     refreshList();
    };
    buttons.push([mode,button]);bar.append(button);
   }
   return {bar,update(rows){
    for(const [mode,b] of buttons){
     b.disabled=!rows.length;
     if(mode==='release')continue;
     const selected=rows.length>0&&rows.every(a=>(a.mob.summonMode||'attack')===mode);
     b.setAttribute('aria-pressed',String(selected));
     b.style.boxShadow=selected?'inset 0 0 0 2px #ffd574':'';
    }
   }};
  }
  const all=controls(null),space=el('div','dc-notice');
  space.style.cssText='padding:8px 12px;background:#1c1914;border:1px solid #73562c;border-radius:6px;line-height:1.7;white-space:pre-line';
  let cards=[];
  function refreshList(){
   const rows=Summons.managed(),c=Summons.capacity();
   space.textContent='魅力已用 '+c.spent+' / '+c.maxCha+'（含額外 6 點）　剩餘 '+c.free+' 點\n'+
    '寵物 '+c.pets+' / '+c.petLimit+'　召喚物 '+c.summons+' / '+c.summonLimit+'　合計 '+c.total+' / '+c.totalLimit+
    '\n剩餘空間　寵物 '+c.petSlots+' 格　召喚物 '+c.summonSlots+' 格　合計 '+c.available+' 格（仍需足夠魅力）';
   all.update(rows);
   if(cards.length!==rows.length||rows.some((a,i)=>cards[i]?.a!==a)){
    list.replaceChildren();
    cards=rows.map((a,i)=>{
     const card=el('article'),name=el('strong','',a.mob.spawn.npc.name+' #'+(i+1)),status=el('div'),actions=controls(a.mob);
     card.style.cssText='padding:12px;margin:10px 0;border:1px solid #73562c;border-radius:6px;background:#101820;color:#ffe6ac';
     status.style.cssText='font-size:15px;margin:6px 0;color:#cfdfbd';
     card.append(name,status,actions.bar);list.append(card);
     return {a,status,actions};
    });
   }
   empty.hidden=!!rows.length;
   for(const {a,status,actions} of cards){
    const seconds=Math.max(0,Math.ceil((a.until-movementTime())/1000));
    const left=Number.isFinite(seconds)?Math.floor(seconds/60)+'分 '+String(seconds%60).padStart(2,'0')+'秒':'無時限';
    status.textContent='HP '+a.mob.hp+' / '+a.mob.spawn.npc.hp+'　剩餘 '+left+'　'+labels[a.mob.summonMode||'attack'];
    actions.update([a]);
   }
  }
  const empty=el('p','dc-muted','目前沒有召喚物。');
  body.append(space,all.bar,el('p','dc-muted','攻擊會優先攻擊目前目標。跟隨只移動，待命停在原地。換地圖或離隊太遠時會回到身邊。'),notice,empty,list);
  box.append(heading,body);game.append(box);refreshList();box.showModal();
  const timer=setInterval(()=>{
   if(owner!==window.activeCharacterId||window.gameFlowState!=='playing'){box.close();return;}
   refreshList();
  },500);
  box.addEventListener('close',()=>{clearInterval(timer);box.remove();manager=null;onClose?.();},{once:true});
 }
 const starText=star=>'★'.repeat(star||0);
 // 晉級視窗：勾選材料、核對費用，最後再確認一次。
 function openPromotion({pet,label,materials,promote}){
  const M=MonsterPetCollars,owner=window.activeCharacterId;
  const star=M.starOf(pet.profile),rule=M.promotions[star],level=M.starCaps[star];
  const box=el('dialog','diamond-commerce daily-check-in');
  box.setAttribute('aria-label','寵物晉級');
  const heading=el('div','dc-heading'),close=el('button','dc-close','✕');
  close.type='button';close.setAttribute('aria-label','關閉寵物晉級');close.onclick=()=>box.close();
  heading.append(el('strong','','寵物晉級'),close);
  const body=el('div','dc-body'),notice=el('p','dc-notice'),list=el('div','pet-materials');
  notice.setAttribute('role','status');
  const before=M.calculateStats(pet,pet.profile,pet.npcId);
  const after=M.calculateStats(pet,{...pet.profile,star:star+1},pet.npcId);
  const learned=window.PetSkills?.learned(star+1,after.type).find(skill=>skill.star===star+1);
  const bag=OwnedInventory.snapshot,gold=M.held(bag,M.goldKey),potions=M.held(bag,M.potionKey);
  const affordable=gold>=rule.gold&&potions>=rule.potions;
  const looks=el('div','pet-looks');
  if(pet.shop&&star===0)looks.append(MythicPets.portrait(pet.id,'目前樣貌'),el('strong','','→'),MythicPets.portrait(pet.id,'1 星樣貌',1));
  body.append(el('h3','',label(pet)+'　'+star+' 星 → '+(star+1)+' 星'),looks,
   el('p','','最大 HP '+before.maxHp+' → '+after.maxHp+' ／ 普攻 '+before.physicalAttack+' → '+after.physicalAttack+' ／ 命中 '+before.accuracy+' → '+after.accuracy),
   el('p','dc-muted','等級、經驗與資質保留，等級上限 '+after.maxLevel+'。'+(learned?'習得「'+learned.name+'」：'+learned.text:'')));
  if(rule.gold)body.append(el('p',affordable?'':'pet-lacking','金幣 '+gold.toLocaleString()+'／'+rule.gold.toLocaleString()+'　魔法娃娃成長藥劑 '+potions.toLocaleString()+'／'+rule.potions.toLocaleString()+'（計算背包內數量）'));
  const need=(star?star+' 星 ':'')+'Lv.'+level+(rule.minAptitude?'、資質 '+rule.minAptitude+' 以上':'')+'的寵物';
  const count=el('p',''),go=el('button','dc-button','確認晉級');
  const selected=new Set();
  let busy=false;
  const update=()=>{
   count.textContent='選擇材料 '+selected.size+'／'+rule.count+'（'+need+'，項圈與商城寵物皆可）';
   go.disabled=busy||!affordable||selected.size!==rule.count;
   for(const input of list.querySelectorAll('input'))input.disabled=busy||!input.checked&&selected.size>=rule.count;
  };
  for(const other of materials){
   const row=el('label',''),input=el('input'),stats=M.calculateStats(other,other.profile,other.npcId);
   input.type='checkbox';
   input.onchange=()=>{if(input.checked)selected.add(other.npcId);else selected.delete(other.npcId);update();};
   row.append(input,el('span','',label(other)+(other.shop?'（商城）':'')+' '+starText(stats.star)+' Lv.'+stats.level+' 資質 '+stats.aptitude));
   list.append(row);
  }
  if(!materials.length)list.append(el('p','dc-muted','目前沒有符合條件的材料。出戰中、使用中的寵物不會列出。'));
  go.type='button';
  go.onclick=async()=>{
   if(busy||selected.size!==rule.count||owner!==window.activeCharacterId)return;
   const names=materials.filter(other=>selected.has(other.npcId)).map(other=>label(other)+'（'+(other.shop?'商城，':'')+'資質 '+other.profile.aptitude+'）').join('、');
   if(!confirm('確定將「'+label(pet)+'」晉級為 '+(star+1)+' 星嗎？\n永久消耗：'+names+(rule.gold?'\n金幣 '+rule.gold.toLocaleString()+'、魔法娃娃成長藥劑 '+rule.potions+' 瓶':'')+'\n消耗的寵物無法復原。'))return;
   busy=true;update();notice.textContent='晉級中…';
   try{
    if(!await promote([...selected]))throw Error('晉級未完成，請確認材料未出戰且背包可存檔。');
    toast(label(pet)+' 晉級為 '+(star+1)+' 星！');box.close();
   }catch(error){busy=false;notice.textContent=error.message||'晉級未完成。';update();}
  };
  body.append(count,list,go,notice);box.append(heading,body);game.append(box);update();box.showModal();
  const timer=setInterval(()=>{if(owner!==window.activeCharacterId||window.gameFlowState!=='playing')box.close();},500);
  box.addEventListener('close',()=>{clearInterval(timer);box.remove();},{once:true});
 }
 // 經驗卡視窗：選種類與張數，寵物須已收回。
 function openXpCards({pet,label,current,use}){
  const M=MonsterPetCollars,owner=window.activeCharacterId;
  const box=el('dialog','diamond-commerce daily-check-in');
  box.setAttribute('aria-label','使用寵物經驗卡');
  const heading=el('div','dc-heading'),close=el('button','dc-close','✕');
  close.type='button';close.setAttribute('aria-label','關閉寵物經驗卡');close.onclick=()=>box.close();
  heading.append(el('strong','','寵物經驗卡'),close);
  const body=el('div','dc-body'),status=el('p',''),notice=el('p','dc-notice'),list=el('div','pet-materials');
  notice.setAttribute('role','status');notice.hidden=true;
  const say=text=>{notice.textContent=text;notice.hidden=false;};
  let busy=false;
  const rows=[...M.xpCards.values()].map(card=>{
   const row=el('div','pet-xp-card'),image=el('img'),count=el('input'),all=el('button','dc-button','最多'),go=el('button','dc-button','使用');
   const held=el('span','');
   image.src=card.icon;image.alt='';
   count.type='number';count.min='1';count.step='1';count.value='1';count.inputMode='numeric';count.setAttribute('aria-label',card.name+' 使用張數');
   all.type=go.type='button';all.setAttribute('aria-label',card.name+' 最多張數');go.setAttribute('aria-label','使用 '+card.name);
   const limit=()=>{const profile=current();return profile?Math.min(M.held(OwnedInventory.snapshot,card.key),M.xpCardLimit(profile,card.key)):0;};
   all.onclick=()=>{count.value=String(Math.max(1,limit()));};
   go.onclick=async()=>{
    const n=Number(count.value),max=limit(),before=current();
    if(busy||owner!==window.activeCharacterId||!before)return;
    if(!Number.isSafeInteger(n)||n<1||n>max){say('張數請輸入 1～'+max+'。');return;}
    const gain=Math.min(card.amount*n,M.maxXpOf(before)-before.xp),level=M.calculateStats(pet,before,pet.npcId).level;
    if(!confirm('對「'+label(pet)+'」使用 '+card.name+' '+n+' 張？\n獲得經驗 '+gain.toLocaleString()+(gain<card.amount*n?'（已達等級上限，多出的 '+(card.amount*n-gain)+' 經驗不會保留）':'')+'。'))return;
    busy=true;update();
    try{
     if(!await use(card.key,n))throw Error('未能使用，請確認寵物已收回且背包可存檔。');
     const after=M.calculateStats(pet,current(),pet.npcId).level;
     say('經驗 +'+gain.toLocaleString()+(after>level?'，升到 Lv.'+after+'！':'。'));count.value='1';
    }catch(error){say(error.message||'未能使用。');}
    finally{busy=false;update();}
   };
   row.append(image,held,count,all,go);list.append(row);
   return ()=>{
    const max=limit();
    held.textContent=card.name+'　持有 '+M.held(OwnedInventory.snapshot,card.key).toLocaleString();
    count.max=String(Math.max(1,max));count.disabled=all.disabled=go.disabled=busy||!max;
   };
  });
  function update(){
   const profile=current();
   if(!profile){box.close();return;}
   const stats=M.calculateStats(pet,profile,pet.npcId);
   status.textContent='Lv.'+stats.level+'　'+(stats.required?'經驗 '+stats.progress.toLocaleString()+'／'+stats.required.toLocaleString():'已達目前星級的最高等級');
   for(const refreshRow of rows)refreshRow();
  }
  body.append(el('h3','',label(pet)),status,list,notice);box.append(heading,body);game.append(box);update();box.showModal();
  const timer=setInterval(()=>{if(owner!==window.activeCharacterId||window.gameFlowState!=='playing')box.close();},500);
  box.addEventListener('close',()=>{clearInterval(timer);box.remove();},{once:true});
 }
 let typeFilter='';
 function open(){
  if(window.gameFlowState!=='playing'||panel?.open)return;
  const owner=window.activeCharacterId;
  const box=el('dialog','diamond-commerce daily-check-in');
  box.setAttribute('aria-label','寵物欄');
  const heading=el('div','dc-heading'),close=el('button','dc-close','✕');
  close.type='button';close.setAttribute('aria-label','關閉寵物欄');close.onclick=()=>box.close();
  const manage=el('button','dc-button','召喚物管理');
  manage.type='button';manage.onclick=()=>openSummons();
  manage.style.cssText='width:auto;flex:none;margin:0 auto 0 10px;font-size:clamp(13px,2vw,18px);padding:5px 12px';
  heading.append(el('strong','','寵物欄'),manage,close);
  const body=el('div','dc-body'),list=el('div','dc-products');
  const result=el('p','dc-notice');
  result.setAttribute('role','status');result.hidden=true;
  function report(message){
   result.textContent=message;result.hidden=false;
   result.scrollIntoView?.({block:'nearest'});
  }
  const updateButtons=[];
  let loading=Boolean(window.TmCloud?.signedIn),shopError='',busy=false;
  const render=()=>{
   updateButtons.length=0;
   const ids=new Set([...MonsterPetCollars.byNpc.keys(),...TdjSystems.petIds]);
   const pets=[...ids].filter(id=>Summons.registeredPet(id)).map(id=>({
    ...MonsterPetCollars.template(id),npcId:id,profile:TdjSystems.petProfile(id)||{aptitude:50,xp:0}
   }));
   for(const profile of Summons.shopPets)pets.push({...MythicPets.template(profile.id),npcId:profile.id,profile,shop:true});
   const team=AssistSystem.snapshot.petTeam;
   const active=id=>Summons.activePetIds().includes(id);
   const reserved=p=>p.shop?p.profile.characterId&&p.profile.characterId!==window.activeCharacterId:AccountCollections.reserved('pets',p.npcId);
   const label=p=>p.profile.name||p.name;
   // 出戰寵物排最前面：已召喚 → 已勾選出戰（含冷卻中）→ 其他，同組維持原順序
   const rank=p=>active(p.npcId)?0:team.includes(p.npcId)?1:2;
   pets.sort((a,b)=>rank(a)-rank(b));
   list.replaceChildren();
   if(loading)list.append(el('p','dc-muted','讀取商城寵物中…'));
   if(shopError){
    const retry=el('button','dc-button','重新讀取商城寵物');retry.type='button';retry.onclick=load;
    list.append(el('p','dc-muted',shopError),retry);
   }
   if(!pets.length&&!loading&&!shopError)list.append(el('p','dc-empty','尚未登記寵物。使用背包裡的寵物項圈即可登記。'));
   for(const pet of pets){
    const stats=pet.shop?MythicPets.stats(pet.npcId,pet.profile):
     MonsterPetCollars.stats(pet.npcId,pet.profile);
    if(typeFilter&&stats.type!==typeFilter)continue;
    const card=el('article','dc-product'),action=el('button','dc-button');
    action.type='button';
    const updateButton=()=>{
     const profile=pet.profile;
     const cooldown=pet.shop?MonsterPetCollars.remainingCooldown(profile):Summons.petCooldown(pet.npcId);
     const remaining=Math.ceil(cooldown/1000);
     const deployed=active(pet.npcId),taken=reserved(pet);
     const time=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
     const label=remaining?'冷卻中 '+time:taken?'使用中':deployed?'收回':'召喚';
     action.disabled=Boolean(busy||remaining||taken);
     if(action.textContent===label)return;
     action.textContent=label;
     action.setAttribute('aria-label',label+' '+(pet.profile.name||pet.name));
    };
    updateButtons.push(updateButton);
    updateButton();
    action.onclick=async()=>{
     if(!pet.shop){if(Summons.toggleRegisteredPet(pet.npcId))render();return;}
     busy=true;updateButton();
     try{await Summons.toggleShopPet(pet.npcId);}
     catch(error){toast(error.message);await load();}
     finally{busy=false;if(box.open)render();}
    };
    const labels=(hp,attack,hit)=>'最大 HP +'+hp+' ／ 普攻 +'+attack+' ／ 命中 +'+hit;
    card.style.gap='6px';
    const title=el('h3','pet-title',label(pet)+(pet.shop?'（商城）':''));
    if(stats.star){
     const stars=el('span','pet-stars',starText(stats.star));
     stars.setAttribute('role','img');stars.setAttribute('aria-label',stats.star+' 星');
     title.append(stars);
    }
    card.append(MythicPets.portrait(pet.shop?pet.id:MonsterPetCollars.species(pet.npcId),pet.name,stats.star),title,el('p','', 'Lv.'+stats.level+'　資質 '+stats.aptitude+'／100　'+stats.type),
     el('p','', (stats.required?'經驗 '+stats.progress+'／'+stats.required:'已達最高等級')+'　成長倍率 '+(stats.multiplier*100).toFixed(1).replace(/\.0$/,'')+'%'),
     el('p','', '最大 HP '+stats.maxHp+' ／ 普攻 '+stats.physicalAttack+' ／ 命中 '+stats.accuracy+' ／ 最大 MP '+stats.maxMp),
     el('p','dc-muted','升級累計 '+labels(stats.hp,stats.attack,stats.hit)));
    if(stats.next)card.append(el('p','dc-muted','下次升級 '+labels(...stats.next)));
    for(const skill of window.PetSkills?.learned(stats.star,stats.type)||[]){
     const line=el('p','pet-skill',skill.name+'（MP '+skill.mp+'・冷卻 '+skill.cooldown/1000+' 秒）'+skill.text);
     card.append(line);
    }
    for(const line of card.querySelectorAll("p,h3"))line.style.margin="2px 0";
    const check=el('input'),deploy=el('label','',' 出戰');
    check.type='checkbox';check.checked=team.includes(pet.npcId);check.disabled=busy||!!reserved(pet)&&!check.checked;
    check.setAttribute('aria-label',label(pet)+' 出戰');
    check.onchange=async()=>{
     if(!AssistSystem.selectPet(pet.npcId,check.checked)){check.checked=!check.checked;return;}
     if(!check.checked&&active(pet.npcId)){
      busy=true;
      try{
       if(pet.shop)await Summons.toggleShopPet(pet.npcId,null,true);
       else Summons.toggleRegisteredPet(pet.npcId);
      }catch(error){toast(error.message);}
      finally{busy=false;}
     }else if(check.checked&&!active(pet.npcId)&&Summons.petSpaceError())toast(Summons.petSpaceError()+' 空間足夠時會自動召喚。');
     if(box.open)render();
    };
    deploy.prepend(check);
    const absorb=el('button','dc-button','吸收資質'),sources=el('select');
    absorb.type='button';
    sources.style.cssText='max-width:100%;color:#ffe2a2;background:#22170e;padding:5px';
    sources.setAttribute('aria-label',label(pet)+' 吸收來源');
    for(const other of pets){
     if(other.id!==pet.id||other.profile.aptitude<=pet.profile.aptitude||reserved(other)||other.profile.characterId||active(other.npcId)||team.includes(other.npcId))continue;
     const level=MonsterPetCollars.calculateStats(other,other.profile,other.npcId).level;
     sources.add(new Option(label(other)+(other.profile.star?' '+starText(other.profile.star):'')+' Lv.'+level+' 資質 '+other.profile.aptitude,other.npcId));
    }
    absorb.disabled=busy||!!reserved(pet)||!sources.length;
    absorb.onclick=async()=>{
     const source=pets.find(p=>p.npcId===Number(sources.value));
     if(!source||busy||!confirm('消耗 '+sources.selectedOptions[0].text+'，將 '+label(pet)+' 資質從 '+pet.profile.aptitude+' 提升至 '+source.profile.aptitude+'？主寵保留等級與經驗，來源寵物會永久消失。'))return;
     busy=true;render();
     try{
      const ok=pet.shop?await Summons.absorbShopPet(pet.npcId,source.npcId):TdjSystems.absorbPet(pet.npcId,source.npcId);
      if(!ok)throw Error();
      Summons.refreshPetGrowth(pet.npcId);toast('已吸收資質，主寵等級與經驗保留。');
     }catch{toast('吸收失敗，請確認來源寵物未出戰且資質較高。');}
     finally{busy=false;if(box.open)render();}
    };
    const rename=el('button','dc-button','更名');
    rename.type='button';rename.disabled=busy||!!reserved(pet);
    rename.setAttribute('aria-label','更名 '+label(pet));
    rename.onclick=async()=>{
     if(busy||owner!==window.activeCharacterId)return;
     const value=prompt('輸入寵物名字（最多 12 個字，留空恢復原名「'+pet.name+'」）',pet.profile.name||'');
     if(value===null)return;
     const name=MonsterPetCollars.cleanName(value);
     if(name===null){report('名稱最多 12 個字，不能使用特殊符號。');return;}
     if(name===(pet.profile.name||''))return;
     busy=true;render();
     try{
      if(!(pet.shop?await Summons.renameShopPet(pet.npcId,name):TdjSystems.renamePet(pet.npcId,name)))throw Error('更名未完成，請確認存檔狀態。');
      if(!pet.shop)Summons.refreshPetGrowth(pet.npcId);
      report('已更名為「'+(name||pet.name)+'」。');
     }catch(error){report(error.message);}
     finally{busy=false;if(box.open)render();}
    };
    const promote=el('button','dc-button','晉級');
    const top=stats.star>=MonsterPetCollars.maxStar;
    promote.type='button';promote.disabled=busy||!!reserved(pet)||!MonsterPetCollars.canPromote(pet.profile);
    promote.textContent=top?'已達最高 '+stats.star+' 星':MonsterPetCollars.canPromote(pet.profile)?'晉級為 '+(stats.star+1)+' 星':'Lv.'+stats.maxLevel+' 可晉級';
    promote.setAttribute('aria-label',label(pet)+' '+promote.textContent);
    promote.onclick=()=>openPromotion({pet,label,
     materials:pets.filter(other=>other!==pet&&MonsterPetCollars.canSacrifice(pet.profile,other.profile)&&
      !reserved(other)&&!other.profile.characterId&&!active(other.npcId)&&!team.includes(other.npcId)),
     promote:async sources=>{
      const cloud=pet.shop||pets.some(other=>other.shop&&sources.includes(other.npcId));
      busy=true;render();
      try{
       const ok=cloud?await Summons.promoteCloudPet(pet.npcId,stats.star,sources):TdjSystems.promotePet(pet.npcId,sources);
       if(ok&&!pet.shop)Summons.refreshPetGrowth(pet.npcId);
       return ok;
      }catch(error){
       // 回應中斷時重讀雲端結果，避免畫面停在舊星級。
       if(cloud)await load();
       throw error;
      }finally{busy=false;if(box.open)render();}
     }});
    const feed=el('button','dc-button'),out=active(pet.npcId)||pet.shop&&!!pet.profile.characterId;
    feed.type='button';feed.textContent=!stats.required?'已滿級':out?'收回後可用經驗卡':'使用經驗卡';
    feed.disabled=busy||!stats.required||out||!!reserved(pet);
    feed.setAttribute('aria-label',label(pet)+' '+feed.textContent);
    feed.onclick=()=>openXpCards({pet,label,
     current:()=>pet.shop?Summons.shopPets.find(row=>row.id===pet.npcId):Summons.registeredPet(pet.npcId)?TdjSystems.petProfile(pet.npcId)||{aptitude:50,xp:0}:null,
     use:async(key,count)=>{
      busy=true;render();
      try{return pet.shop?await Summons.useShopPetXpCard(pet.npcId,key,count):TdjSystems.usePetXpCard(pet.npcId,key,count);}
      catch(error){if(pet.shop)await load();throw error;} // 回應中斷時重讀雲端結果
      finally{busy=false;if(box.open)render();}
     }});
    card.append(deploy,action,feed,promote,rename);
    if(pet.shop&&pet.profile.characterId===window.activeCharacterId&&!active(pet.npcId)){
     const recall=el('button','dc-button','解除雲端出戰');
     recall.type='button';recall.disabled=busy;
     recall.onclick=async()=>{
      if(busy)return;
      busy=true;
      try{await Summons.toggleShopPet(pet.npcId,null,true);}
      catch(error){toast(error.message);}
      finally{busy=false;if(box.open)render();}
     };
     card.append(recall);
    }
    if(sources.length)card.append(sources);
    else card.append(el('small','dc-muted','需有同種、資質較高且未出戰的寵物'));
    const release=el('button','dc-button','放生');
    release.type='button';
    release.disabled=busy;
    release.setAttribute('aria-label','放生 '+label(pet));
    release.onclick=async()=>{
     if(busy||!box.open||owner!==window.activeCharacterId||window.gameFlowState!=='playing')return;
     if(reserved(pet)||active(pet.npcId)||AssistSystem.snapshot.petTeam.includes(pet.npcId)||pet.shop&&pet.profile.characterId){
      report('請先取消出戰並收回寵物，解除使用後才能放生。');return;
     }
     const name=label(pet)+(pet.shop?'（商城）':'');
     if(!confirm('確定要放生「'+name+'」嗎？\n'+(stats.star?stats.star+' 星　':'')+'Lv.'+stats.level+'　資質 '+stats.aptitude+'／100\n放生後寵物將永久消失，無法復原。'))return;
     busy=true;render();
     try{
      const ok=pet.shop?await Summons.releaseShopPet(pet.npcId):TdjSystems.releasePet(pet.npcId);
      if(owner===window.activeCharacterId){
       const removed=pet.shop?!Summons.shopPets.some(p=>p.id===pet.npcId):!Summons.registeredPet(pet.npcId);
       report(ok&&removed?'已放生「'+name+'」（Lv.'+stats.level+'，資質 '+stats.aptitude+'）。':'未能放生「'+name+'」，請確認出戰與存檔狀態。');
      }
     }catch(error){
      if(owner===window.activeCharacterId){
       report(error.message==='TM_FORMAT'?'商城放生尚未在雲端開放，寵物已保留。':error.message?.includes('使用')?error.message:'無法確認放生結果，請重新開啟寵物欄查看。');
      }
     }finally{busy=false;if(box.open)render();}
    };
    card.append(absorb,release);
    list.append(card);
   }
  };
  async function load(){
   loading=true;shopError='';if(box.open)render();
   try{await Summons.loadShopPets();}
   catch(error){shopError=error.message;}
   finally{loading=false;if(box.open)render();}
  }
  const filter=el('div','pet-types');
  for(const [value,text] of [['','全部'],['戰鬥型','戰鬥型'],['補助型','補助型']]){
   const button=el('button','dc-button',text);
   button.type='button';button.setAttribute('aria-pressed',String(typeFilter===value));
   button.onclick=()=>{
    typeFilter=value;
    for(const other of filter.children)other.setAttribute('aria-pressed',String(other===button));
    render();
   };
   filter.append(button);
  }
  body.append(result,el('p','dc-notice','最多出戰 3 隻，每隻占用 6 點魅力。勾選出戰會啟用自動召喚，取消勾選會收回該隻寵物。'),filter,list);box.append(heading,body);game.append(box);panel=box;
  refresh=render;
  const timer=setInterval(()=>{
   if(window.gameFlowState!=='playing'||owner!==window.activeCharacterId){box.close();return;}
   for(const update of updateButtons)update();
  },250);
  box.addEventListener('close',()=>{
   clearInterval(timer);
   box.remove();
   if(panel===box){panel=null;refresh=null;}
  },{once:true});
  render();box.showModal();
  if(loading)load();
 }
 return {open,openSummons,refresh:()=>refresh?.()};
})();
