const IslandCombat=(()=>{
  let mode=null,target=null,pending=null,owner=null,followUp=null,retaliation=null;
  const huntLimit=40;
  let returningToPoint=false,returnPointKey='',returnRetryAt=0;
  let autoNoticeAt=-Infinity;
  const insideHuntPoint=(point,x,y)=>!point||Math.max(Math.abs(point.x-x),Math.abs(point.y-y))<=huntLimit;
  let autoScanRange=32;
  try{const saved=Number(localStorage.getItem('lineage-auto-range'));if(saved>=12&&saved<=48)autoScanRange=saved;}catch{}
  function setAutoRange(value){
    autoScanRange=Math.max(12,Math.min(48,Math.round(value)));
    try{localStorage.setItem('lineage-auto-range',String(autoScanRange));}catch{}
  }
  let retryAfter=new WeakMap(),watch=null,emptyAt=null,autoState='',reselectUntil=0;
  function resetWatch(){
    scan=null;routePlan=null;verifiedAt=-Infinity;
    watch=null;emptyAt=null;autoState='';reselectUntil=0;retryAfter=new WeakMap();
  }
  function abandon(now){
    const wait=window.AssistSystem?.noMobDelay||0;
    retryAfter.set(target,now+Math.max(12000,wait+2000));
    scan=null;routePlan=null;
    watch=null;target=null;retaliation=null;noTargetUntil=0;reselectUntil=now+1200;
    IslandMonsters.setTarget(null);cancelNavigation();
  }
  function trackTarget(now){
    emptyAt=null;
    if(watch?.mob!==target)watch={mob:target,x:worldX,y:worldY,moved:now,attack:now,chasing:false};
    // Swinging resets the chase timer even if the target never loses health.
    if(watch.firstSwing!=null){
      if(target.hp<watch.lowHp){watch.lowHp=target.hp;watch.firstSwing=now;}
      else if(now-watch.firstSwing>=30000&&!target.spawn?.boss&&!target.spawn?.bot&&!/BOSS/i.test(target.spawn?.npc?.name||'')){
        abandon(now);return;
      }
    }
    if(worldX!==watch.x||worldY!==watch.y){
      // 正常長途追怪仍沿著路徑前進，不要在第十秒突然取消並折返。
      if(navigationPath.length&&navigationPath.length<watch.remaining)watch.attack=now;
      watch.remaining=navigationPath.length;
      watch.x=worldX;watch.y=worldY;watch.moved=now;
    }
    if((watch.chasing&&now-watch.moved>=5000)||now-watch.attack>=10000)abandon(now);
  }
  function recordAttack(mob){
    if(watch?.mob!==mob)return;
    watch.attack=watch.moved=movementTime();watch.chasing=false;autoState='戰鬥中';
    if(watch.firstSwing==null){watch.firstSwing=watch.attack;watch.lowHp=mob.hp;}
  }
  function restartIdle(){
    if(emptyAt!==null)emptyAt=movementTime();
  }
  function confirmEmpty(){
    if(mode!=='auto'||emptyAt===null||target?.hp||pending||CharacterActions.attackBlocked())return false;
    // 只允許倒數到期後完成的空場搜尋使用卷軸，避免輔助計時器重入戰鬥迴圈。
    return !scan&&verifiedAt>=emptyAt+(window.AssistSystem?.noMobDelay||0)&&movementTime()-verifiedAt<500;
  }
  function huntStatus(){
    if(mode!=='auto')return null;
    const now=movementTime();
    return {emptyAt,state:now<reselectUntil?'重新索敵':autoState||'索敵中'};
  }
  const panelOpen=()=>!document.querySelector('#panel').hidden;
  const distance=(x,y)=>Math.max(Math.abs(worldX-x),Math.abs(worldY-y));
  const ranged=()=>['bow','singlebow'].includes(OwnedInventory.equippedWeaponType);
  const bowTargetVisible=mob=>IslandMonsters.visibleInViewport(mob);
  function attackRange(){
    const weapon=OwnedInventory.items.find(e=>e.slot==='weapon')?.item;
    if(!weapon)return 1;
    const source=originalWeaponRanges[weapon.id];
    return ranged()?(source>0?source:15):Math.max(1,source||1);
  }
  function stop(){
    resetWatch();
    if(mode&&navigationPath.length)cancelNavigation();
    mode=null;target=null;retaliation=null;returningToPoint=false;returnPointKey='';returnRetryAt=0;
  }
  function begin(kind,mob){
    if(window.gameFlowState!=='playing'||CharacterActions.dead)return false;
    if(window.PlayerStall?.active){toast('擺攤中不能戰鬥，請先收攤。');return false;}
    if(kind!=='auto'&&!TransformCards.canAttack())return false;
    if(kind!=='auto'&&!mob?.hp)return false;
    if(mob?.hp&&ranged()&&!bowTargetVisible(mob))return false;
    if(mob?.spawn.bot&&!window.FakePlayers?.canAttack(mob))return false;
    if(owner!==window.activeCharacterId){owner=window.activeCharacterId;pending=null;followUp=null;}
    stop();mode=kind;target=mob||null;autoNoticeAt=-Infinity;noTargetUntil=0;tick();return true;
  }
  function canRetaliate(mob){
    return mode==='auto'&&!!retaliation&&retaliation.mob===mob&&owner===window.activeCharacterId&&
      !!window.AssistSystem?.retaliateRed&&movementTime()<retaliation.until&&
      mob.fp?.red&&mob.fp.pk&&!mob.fp.retreatUntil&&mob.fp.enemyId===owner&&distance(mob.x,mob.y)<=14&&(!ranged()||bowTargetVisible(mob));
  }
  function retaliateAgainst(mob){
    if(mode!=='auto'||!window.AssistSystem?.retaliateRed||!mob?.fp?.red||
      mob.fp.enemyId!==owner||!mob.fp.pk||CharacterActions.dead||!window.FakePlayers?.canFight(mob)||ranged()&&!bowTargetVisible(mob))return false;
    retaliation={mob,until:movementTime()+8000};
    if(target!==mob){
      cancelNavigation();
      target=mob;
      IslandMonsters.setTarget(mob);
    }
    return true;
  }
  function finishRetaliation(mob){
    if(retaliation?.mob!==mob)return false;
    retaliation=null;
    if(target===mob){
      cancelNavigation();
      target=null;
      IslandMonsters.setTarget(null);
    }
    return true;
  }
  function walkTo(mob,range,approach=false){
    if(movementAnimating()||navigationPath.length)return true;
    const plan=routePlan;routePlan=null;
    if(plan?.e.mob===mob&&plan.cx===worldX&&plan.cy===worldY&&plan.e.x===mob.x&&plan.e.y===mob.y&&
       plan.e.visible===!approach&&typeof startAutoNavigation==='function'){
      const point=window.AssistSystem?.huntPoint;
      return startAutoNavigation(plan.route,(x,y,nx,ny)=>insideHuntPoint(point,nx,ny)&&autoPortalStep(x,y,nx,ny));
    }
    const candidates=[];
    for(let dx=-range;dx<=range;dx++)for(let dy=-range;dy<=range;dy++){
      if(!dx&&!dy)continue;
      const x=mob.x+dx,y=mob.y+dy;
      if(approach&&x===worldX&&y===worldY)continue;
      if(tile(x,y)&&!(tile(x,y)&128)&&clearShot(x,y,mob.x,mob.y))candidates.push([x,y]);
    }
    candidates.sort((a,b)=>distance(...a)-distance(...b));
    const point=window.AssistSystem?.huntPoint;
    const allowStep=mode==='auto'?(x,y,nx,ny)=>insideHuntPoint(point,nx,ny)&&autoPortalStep(x,y,nx,ny):null;
    return navigateToAny(candidates,Math.max(24,autoScanRange+range),allowStep);
  }
  // 先看能直接出手的目標。需要繞路才搜尋，每次只展開下一層可走格。
  let noTargetUntil=0,scan=null,routePlan=null,verifiedAt=-Infinity;
  function* searchTargets(r,ok,first){
    const bow=ranged(),range=attackRange(),list=[],cx=worldX,cy=worldY;
    const point=mode==='auto'?window.AssistSystem?.huntPoint:null;
    IslandMonsters.nearest(r,mob=>{
      if(ok(mob)){
        const visible=!bow||bowTargetVisible(mob);
        list.push({mob,x:mob.x,y:mob.y,reach:visible?range:1,visible,
          rank:(visible?0:2)+(first?.(mob)?0:1),dist:(mob.x-cx)**2+(mob.y-cy)**2});
      }
      return false;
    });
    if(!list.length)return null;
    list.sort((a,b)=>a.rank-b.rank||a.dist-b.dist);
    const bestRank=list[0].rank;
    for(const e of list){
      if(e.rank!==bestRank)break;
      if(e.visible&&distance(e.x,e.y)<=range&&clearShot(cx,cy,e.x,e.y))return {e};
    }
    // 若直線可走且達到最少步數的下界，直接採用這條路徑。
    let direct=null,lower=Infinity;
    for(const e of list){
      if(e.rank!==bestRank)break;
      const cost=Math.max(0,distance(e.x,e.y)-e.reach);
      if(cost<lower){direct=e;lower=cost;}
    }
    if(lower>0){
      const route=[];let x=cx,y=cy;
      while(route.length<lower){
        const dx=Math.sign(direct.x-x),dy=Math.sign(direct.y-y);
        if(!canTraverse(x,y,dx,dy)||mode==='auto'&&(!insideHuntPoint(point,x+dx,y+dy)||!autoPortalStep(x,y,x+dx,y+dy)))break;
        x+=dx;y+=dy;route.push([x,y]);
      }
      if(route.length===lower&&clearShot(x,y,direct.x,direct.y))return {e:direct,route,cx,cy};
    }
    const radius=r+range+2,size=radius*2+1,start=radius*size+radius;
    const prev=new Int32Array(size*size).fill(-1),queue=new Int32Array(size*size);
    let head=0,tail=1,best=null,deadline=performance.now()+3;
    queue[0]=start;prev[start]=start;
    while(head<tail){
      const end=tail;
      let found=null;
      while(head<end){
        if((head&31)===0&&performance.now()>=deadline){
          yield;deadline=performance.now()+3;
        }
        const i=queue[head++],x=cx+i%size-radius,y=cy+Math.floor(i/size)-radius;
        for(const e of list){
          if(best&&e.rank>=best.e.rank)break;
          if(found&&(e.rank>found.e.rank||e.rank===found.e.rank&&e.dist>=found.e.dist))break;
          if(!e.visible&&i===start||e.x===x&&e.y===y||
            Math.max(Math.abs(e.x-x),Math.abs(e.y-y))>e.reach)continue;
          if(clearShot(x,y,e.x,e.y)){found={e,i};break;}
        }
        if(found?.e.rank===bestRank)continue;
        for(const [dx,dy] of navigationDirections){
          const nx=x+dx,ny=y+dy,j=i+dy*size+dx;
          if(Math.abs(nx-cx)>radius||Math.abs(ny-cy)>radius||prev[j]!==-1||
             !canTraverse(x,y,dx,dy)||mode==='auto'&&(!insideHuntPoint(point,nx,ny)||!autoPortalStep(x,y,nx,ny)))continue;
          prev[j]=i;queue[tail++]=j;
        }
      }
      if(found)best=found;
      if(best?.e.rank===bestRank)break;
    }
    if(!best)return null;
    const route=[];
    for(let i=best.i;i!==start;i=prev[i])route.push([cx+i%size-radius,cy+Math.floor(i/size)-radius]);
    return {e:best.e,route:route.reverse(),cx,cy};
  }
  function pickAutoTarget(r,ok,first){
    const search=searchTargets(r,ok,first);
    let result=search.next();while(!result.done)result=search.next();
    return result.value?.e.mob||null;
  }
  function resumeSearch(job){
    if(scan!==job)return;
    if(mode!=='auto'||window.gameFlowState!=='playing'||target?.hp||CharacterActions.dead||owner!==window.activeCharacterId||
       job.map!==(window.activeMapId||0)||job.x!==worldX||job.y!==worldY){scan=null;return;}
    const part=job.search.next();
    if(part.done){job.result=part.value;return;}
    requestAnimationFrame(()=>resumeSearch(job));
  }
  function acquire(r,ok,first,point){
    const key=[r,attackRange(),ranged(),point?.x,point?.y,worldX,worldY,window.activeMapId].join('/');
    if(scan?.key!==key){
      scan={key,x:worldX,y:worldY,map:window.activeMapId||0,search:searchTargets(r,ok,first)};
      resumeSearch(scan);
    }
    if(scan?.result===undefined)return;
    const result=scan.result;scan=null;
    if(!result)return null;
    const e=result.e,m=e.mob;
    if(!m.hp||!ok(m)||Math.max(Math.abs(m.x-worldX),Math.abs(m.y-worldY))>r||
       IslandMonsters.hasMob&&!IslandMonsters.hasMob(m))return;
    if(result.route?.length&&m.x===e.x&&m.y===e.y)routePlan=result;
    return m;
  }
  function clearShot(x,y,tx,ty){
    while(x!==tx||y!==ty){
      const dx=Math.sign(tx-x),dy=Math.sign(ty-y);
      if(!canTraverse(x,y,dx,dy))return false;
      x+=dx;y+=dy;
    }
    return true;
  }
  function normalPhysicalDamage(profile,mob,bow,weaponMax,equippedWeapon){
    const meleeElf=job==='妖精'&&!bow, buffs=window.ClassBuffs;
    const soulOfFlame=meleeElf&&profile.weapon&&buffs?.active?.(175);
    const type=profile.weapon?.type;
    const darkElfWeapon=job==='黑妖'&&!bow&&(type==='claw'||type==='edoryu');
    const max=soulOfFlame||darkElfWeapon?Math.max(1,profile.weapon.damage?.[mob.spawn.npc.size==='large'?1:0]??weaponMax):weaponMax;
    const rate=darkElfWeapon?Number(profile.weapon.sourceRules?.double_dmg_chance)||0:0;
    const proc=rate>0&&Math.random()*100<rate;
    const roll=soulOfFlame||proc&&type==='claw'?max:1+Math.floor(Math.random()*max);
    const bonus=bow?profile.rangedBonus:profile.meleeBonus;
    let amount=roll+bonus;
    if(proc&&type==='edoryu'){
      // The normal bonus already includes weapon damage and enchant. Add just the second weapon portion.
      amount+=roll+ItemProperties.attackModifiers(profile.weapon,false).damage+(equippedWeapon?.enchant||0);
    }
    const boostedPhysical=(meleeElf&&buffs?.active?.(171))||(job==='黑妖'&&!bow&&buffs?.active?.(102));
    if(boostedPhysical&&Math.random()<.33)amount=Math.floor(amount*1.5);
    if(job==='黑妖'&&!bow&&buffs?.active?.(105)&&Math.random()<.2)amount*=2;
    const hit=window.TransformCombat?.physical(amount,mob,bow);
    if(hit?.critical)return {amount:hit.amount,weaponStrike:'爆擊'};
    return {amount:hit?.amount??amount,weaponStrike:proc?(type==='claw'?'爆擊':'雙擊'):null};
  }
  function hit(mob,interrupt=false){
    if(mob?.spawn.bot&&!window.FakePlayers?.canAttack(mob)){stop();return false;}
    const bow=ranged(),range=attackRange();
    if(!TransformCards.canAttack()){stop();return false;}
    if(!mob?.hp||bow&&!bowTargetVisible(mob)||distance(mob.x,mob.y)>range||!clearShot(worldX,worldY,mob.x,mob.y))return false;
    if(bow&&!OwnedInventory.items.some(e=>e.item.type==='arrow'&&e.count)){
      stop();toast('箭矢不足。');return false;
    }
    if(CharacterActions.attackBlocked())return false;
    // 走路時座標一開始就算到下一格；走到一半就出手會被拉回上一格，變成隔 2 格打到。先停下後續路徑、走完這一格再攻擊。
    if(movementAnimating()){if(interrupt)cancelNavigation();return false;}
    const dx=Math.sign(mob.x-worldX),dy=Math.sign(mob.y-worldY);
    if(dx||dy){
      characterHeading=characterHeadingForStep(dx,dy);
      refreshCharacter();
    }
    if(!CharacterActions.play('attack',{interruptMovement:interrupt}))return false;
    const arrowKey=bow&&OwnedInventory.consumeArrow();
    if(bow&&!arrowKey){stop();return false;}
    const profile=PlayerClassStats.read();
    const weaponMax=Math.max(1,OilParasolRules.isWeapon(profile.weapon)?OilParasolRules.baseDamage(profile.weapon,mob):(profile.weapon?.damage[0]||2));
    const kiringku=profile.weapon?.type==='kiringku';
    const landed=kiringku?Math.random()*100<PlayerAbilityRules.magicDamageChance(profile,mob):
      bow?PlayerRangedRules.hits(profile,mob):PlayerRangedRules.meleeHits(profile,mob);
    const equippedWeapon=OwnedInventory.items.find(e=>e.slot==='weapon');
    const elementalDamage=landed?window.ItemEffects?.elementalHit(equippedWeapon,mob)||0:0;
    const strike=landed?(kiringku
      ? {amount:PlayerAbilityRules.kiringkuDamage(profile,mob,DBGameRules.damageBonus(false))}
      : normalPhysicalDamage(profile,mob,bow,weaponMax,equippedWeapon)):null;
    const rawDamage=strike?strike.amount+DBGameRules.weaponProc(mob)+(window.ClassBuffs?.onHit(mob,bow)||0)+(window.DollEffects?.onHit(mob)||0)+elementalDamage:0;
    const cardStrike=rawDamage?window.MonsterCards?.strike(mob,rawDamage):null,damage=cardStrike?.amount??rawDamage;
    // 2026-11-17 戰士副手斧（右手 weapon2）：近戰命中時 20% 機率追擊（學會迅猛雙斧 235 → 35%），
    //  只有觸發時才用副手斧攻擊，傷害＝副手斧照普攻公式算的一半；粉碎／狂暴在追擊上也能觸發。
    let offhand=null;const off=landed&&!bow&&typeof job!=='undefined'&&job==='戰士'&&window.OwnedInventory?.items?.find(e=>e.slot==='weapon2');
    if(off&&Math.random()<(OwnedInventory.skills?.ids?.includes(235)?.35:.2)){
      const offMax=Math.max(1,off.item.damage?.[0]||2);
      const physical=Math.max(1,Math.floor((1+Math.floor(Math.random()*offMax)+profile.meleeBonus+(window.ClassBuffs?.onHit(mob,false)||0))/2));
      offhand={weapon:off,physical,damage:physical+(window.ItemEffects?.elementalHit(off,mob)||0)};
    }
    pending={mob,damage,landed,bow,arrowKey,offhand,weapon:equippedWeapon,profile,physicalDamage:strike?.amount,weaponStrike:strike?.weaponStrike||(cardStrike?.critical?'爆擊':undefined),at:movementTime()+characterActionState.duration*.4};
    return true;
  }
  function handleHuntReturn(point){
    const key=point?point.mapId+':'+point.x+','+point.y:'';
    if(key!==returnPointKey){
      if(returningToPoint)cancelNavigation();
      returningToPoint=false;returnRetryAt=0;returnPointKey=key;
    }
    if(!point)return false;
    if(!returningToPoint&&insideHuntPoint(point,worldX,worldY))return false;
    if(!returningToPoint){
      returningToPoint=true;target=null;retaliation=null;IslandMonsters.setTarget(null);cancelNavigation();
    }
    if(worldX===point.x&&worldY===point.y){returningToPoint=false;return false;}
    if(movementAnimating()||navigationPath.length||movementTime()<returnRetryAt)return true;
    if(!startAutoNavigation(findWalkingPath(worldX,worldY,point.x,point.y,{allowStep:autoPortalStep,maxNodes:16000}),autoPortalStep)){
      returnRetryAt=movementTime()+3000;
      autoNotice('AUTO 無法走回掛機地點，請重新設定掛機地點。');
    }
    return true;
  }
  function autoNotice(message){
    const now=performance.now();
    if(now-autoNoticeAt<10000)return;
    autoNoticeAt=now;
    toast(message);
  }
  function tick(){
    const id=window.gameFlowState==='playing'?window.activeCharacterId:null;
    if(id!==owner){owner=id;stop();pending=null;followUp=null;}
    if(!id||CharacterActions.dead){stop();pending=null;followUp=null;return;}
    if(retaliation&&(!canRetaliate(retaliation.mob)||!window.FakePlayers?.canFight(retaliation.mob)))finishRetaliation(retaliation.mob);
    // 副手斧的武器效果跟隨追擊結算，與主手分開。
    if(followUp&&movementTime()>=followUp.at){
      const {mob,weapon,damage,physical,profile}=followUp;
      followUp=null;
      if(mob.hp){
        const magic=window.WeaponMagic?.supportsOffhand(weapon)?WeaponMagic.onHit(mob,weapon,physical,profile):0;
        const extra=weapon.item.id===115207?DBGameRules.weaponProc(mob,weapon):0;
        IslandMonsters.damage(mob,damage+magic+extra);
      }
    }
    if(pending?.bow&&movementTime()>=pending.at&&!bowTargetVisible(pending.mob))pending=null;
    if(pending&&movementTime()>=pending.at){
      if(pending.landed&&(!pending.mob.spawn.bot||window.FakePlayers?.canAttack(pending.mob))){
        const {mob,damage,offhand,weaponStrike,weapon,profile,physicalDamage}=pending;
        const beforeHp=mob.hp;
        const proc=beforeHp&&(!mob.spawn.resident||mob.spawn.npc.hp>0)
          ? window.TdjSystems?.rollEnchantProc(mob,damage) : null;
        const magic=window.WeaponMagic?.onHit(mob,weapon,physicalDamage,profile,damage+(proc?.damage||0))||0;
        const baseDamage=damage+magic+(proc?.damage||0);
        const arrowDamage=pending.arrowKey?PlayerRangedRules.arrowBonus(pending.arrowKey,mob,Math.random,baseDamage):0;
        IslandMonsters.damage(mob,baseDamage+arrowDamage,{weaponStrike});
        if(mob.hp<beforeHp)window.ClassBuffs?.rechargeOilShield(weapon?.item,beforeHp-mob.hp);
        if(weaponStrike&&mob.hp<beforeHp){mob.weaponStrike=weaponStrike;mob.weaponStrikeUntil=movementTime()+650;}
        if(proc&&mob.hp<beforeHp)window.TdjSystems.applyEnchantProc(proc);
        window.MonsterCards?.afterHit(mob,beforeHp-mob.hp);
        if(offhand)followUp={mob,...offhand,profile,at:movementTime()+180};
      }
      else if(!pending.landed&&pending.mob.hp){pending.mob.rangedMissUntil=movementTime()+650;if(!pending.mob.spawn.bot)window.IslandNpcAi?.provoke(pending.mob,[]);}
      pending=null;
      // 2026-11-19 手機：擊殺結算（經驗、掉寶、存檔、介面）和「找下一隻怪」擠在同一格會頓一下，找怪延到下一個節拍（0.1 秒）
      if(!target?.hp&&mode==='auto')return;
    }
    if(mode==='auto'&&!target?.hp){watch=null;autoState='索敵中';}
    if(mode&&!TransformCards.canAttack()){
      emptyAt=null;watch=null;autoState='等待武器或箭矢';
      if(mode!=='auto'){stop();return;}
      if(navigationPath.length)cancelNavigation();
      window.AssistSystem?.tick();
      if(!TransformCards.canAttack()){
        autoNotice(ranged()&&!OwnedInventory.items.some(e=>e.item.type==='arrow'&&e.count>0)
          ?'AUTO 等待箭矢補給，請確認背包或自動購買箭矢設定。':'AUTO 無法使用目前武器攻擊，請確認變身與武器是否相容。');
        return;
      }
    }
    if(!mode||pending)return;
    if(mode==='auto'&&target?.hp){scan=null;trackTarget(movementTime());}
    if(CharacterActions.attackBlocked())return;
    const huntPoint=mode==='auto'?window.AssistSystem?.huntPoint:null;
    if(mode==='auto'&&handleHuntReturn(huntPoint)){watch=null;emptyAt=null;autoState='返回記憶座標';return;}
    if(target&&(!insideHuntPoint(huntPoint,target.x,target.y)||mode!=='auto'&&ranged()&&!bowTargetVisible(target))){target=null;IslandMonsters.setTarget(null);cancelNavigation();}
    if(!target?.hp){
      if(mode!=='auto'){stop();return;}
      const delay=window.AssistSystem?.noMobDelay;
      const due=delay&&emptyAt!==null&&verifiedAt<emptyAt+delay&&movementTime()>=emptyAt+delay;
      if(!due&&performance.now()<noTargetUntil)return;
      {const r=Math.max(autoScanRange,attackRange()),ok=mob=>insideHuntPoint(huntPoint,mob.x,mob.y)&&!(retryAfter.get(mob)>movementTime())&&!window.AssistSystem?.skip(mob),first=window.AssistSystem?.prefer?.(); // 名單「優先打」先找（2026-11-18）
      const picked=acquire(r,ok,first,huntPoint);
      if(picked===undefined)return;
      target=picked;} // 輔助系統怪物名單：不打／瞬移的怪不主動找
      if(!target){
        verifiedAt=movementTime();
        if(emptyAt===null){emptyAt=verifiedAt;IslandMonsters.setTarget(null);}
        autoState='索敵中';noTargetUntil=performance.now()+500;return;
      }
      trackTarget(movementTime());
    }
    if(mode==='auto'&&ranged()&&!bowTargetVisible(target)){
      watch.chasing=true;autoState='追怪中';
      IslandMonsters.setTarget(null);
      if(!walkTo(target,1,true)){
        abandon(movementTime());
      }
      return;
    }
    if(mode==='auto')IslandMonsters.setTarget(target);
    if(target?.spawn.bot&&!window.FakePlayers?.canAttack(target)){stop();return;}
    // 在下一次普攻或追怪前，先讓掛機輔助使用已就緒的技能。
    if(mode==='auto'&&!movementAnimating()&&window.AssistSystem){
      const nextTarget=target;
      window.AssistSystem.tick();
      if(mode!=='auto'||target!==nextTarget||!target?.hp||CharacterActions.attackBlocked()||movementAnimating())return;
    }
    const range=attackRange();
    if(distance(target.x,target.y)<=range&&clearShot(worldX,worldY,target.x,target.y)){
      if(watch){watch.chasing=false;watch.moved=movementTime();autoState='等待攻擊';}
      if(hit(target,true)&&mode==='auto')recordAttack(target);
      if(mode==='once')stop();
    }else {
      if(watch){watch.chasing=true;autoState='追怪中';}
      if(walkTo(target,range))return;
      if(mode==='auto')abandon(movementTime());else stop();
    }
  }
  function attack(){
    const mob=IslandMonsters.target;
    if(mode==='auto'){if(mob?.hp&&mob!==target)begin('auto',mob);return true;} // 2026-11-20 掛機中按攻擊不解除掛機，只改打選中的怪
    if(mob?.hp)return begin('once',mob);
    CharacterActions.play('attack',{interruptMovement:true});
  }
  setInterval(tick,100);
  function resetAfterTeleport(){const auto=mode==='auto';stop();pending=null;followUp=null;noTargetUntil=0;IslandMonsters.setTarget(null);if(auto)mode='auto';}
  return {resetAfterTeleport,recordAttack,huntStatus,restartIdle,confirmEmpty,tick,begin,stop,attack,canRetaliate,retaliateAgainst,finishRetaliation,clearShot,setAutoRange,pickAutoTarget,get autoRange(){return autoScanRange},get range(){return attackRange()},get mode(){return mode}};
})();
