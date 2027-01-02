// 無限大賽（使用者 2026-12-24）：4 位真人打同一批怪物。後台 tm_arena_sync 是裁判（tools/supabase/tianmo-arena.sql）。
// 世界 BOSS（game.world）共用同一套同步，改走 tm_world_sync：血量全服共用，沒有關卡，倒下 10 秒後在場內滿血復活。
// 每隻怪物由「正被追打的玩家」的瀏覽器操作走位與攻擊，其他人照後台資料顯示；血量、死亡、過關只看後台。
window.ArenaBattle=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const GAP=300,say=text=>window.GameChat?.say(text,'system');
 const mobs=new Map(),chat=[];
 let game=null,state=null,got=0,seq=0,flight=false,next=0,lastOk=0,sent=null,hits=new Map(),marks=[],moved=new Map(),actId=Date.now()%900000,hud=null,hudBody=null,drawer=null,hudKey='',result=null,lostNote=false,downAt=0,joinedAt=0,leaving=false,exitBtn=null,asking=null;
 let letters=[],mailNo=0,reflecting=false,shield=null,shieldAt=0,healFxAt=-Infinity,hudAt=0; // 玩家互動：待送出的補血／攻擊、已收到的最大編號
 const peers=new Map(); // 座位 → 其他真人的選取用目標（畫面由 nearby-players.js 畫）
 // 世界 BOSS 普通攻擊的擴散震波：借用震裂術的圖，加快成 0.7 秒
 if(typeof NPC_EFFECT_DATA!=='undefined'&&NPC_EFFECT_DATA[1812]&&window.BossCombat?.WAVE)NPC_EFFECT_DATA[BossCombat.WAVE]={attribute:0,parts:[],directions:{'d0/idle':NPC_EFFECT_DATA[1812].directions['d0/idle'].map(f=>[...f.slice(0,5),45,...f.slice(6)])}};
 const current=()=>window.Colosseum?.battle||null;
 function clearMobs(){for(const m of mobs.values())IslandMonsters.removeAlly(m);mobs.clear();}
 function reset(){
  window.IslandMusic?.intro(null);clearMobs();for(const m of peers.values())IslandMonsters.removeAlly(m);peers.clear();letters=[];mailNo=0;state=null;sent=null;hits=new Map();marks=[];moved=new Map();chat.length=0;lastOk=0;downAt=0;next=0;lostNote=false;leaving=false;dropAsk();
  window.NearbyPlayers?.arena([]);if(hud)hud.hidden=true;hudKey='';
 }
 const pendingHp=no=>(hits.get(no)||0)+(sent?.h?.find(h=>h[0]===no)?.[1]||0);
 // 自己打出的傷害先扣在畫面上，死亡一律等後台確認。
 function hit(mob,amount){
  const no=mob.spawn.arena.no;if(!game||!mob.hp||state?.phase!=='fight'||CharacterActions.dead)return false;
  hits.set(no,Math.min(20000000,(hits.get(no)||0)+Math.max(1,Math.floor(amount))));mob.hp=Math.max(1,mob.serverHp-pendingHp(no));return true;
 }
 function mark(mob,id,ms){if(Number.isFinite(ms)&&marks.length<40)marks.push([mob.spawn.arena.no,Number(id),Math.round(Math.max(1,Math.min(60000,ms)))]);}
 const SURE_AFTER=5; // 無限大戰打完第 5 關後（第 6 關起）怪物必定命中（使用者 2026-12-26）
 function create(row){
  const [no,npcId,hp,max,x,y,dir]=row,original=islandMonsterTemplates[npcId],boss=!!state.world&&no===1;
  const base=boss&&window.SwordPalaceArena?window.SwordPalaceArena.apply(npcId,original):original;if(!base||!islandMonsterFrames[base.gfx])return null;
  const power=state.world?Number(state.power)||1:1+.15*Math.max(0,state.stage-1)/4;
  const spawn={spawnId:960000000+no,npcId,mapId:4,zone:state.world?'世界 BOSS':'無限大賽',...(boss?{boss:true}:{}),count:1,group:0,point:[x,y],random:[0,0],bounds:[33491,32721,33519,32748],heading:dir,respawn:[0,0],movement:60,arena:{no,power,sure:!state.world&&state.stage>SURE_AFTER},npc:{...base,hp:max,regeneration:base.regeneration&&{...base.regeneration,hp:0},aggressive:true}};
  const mob=IslandMonsters.addArena(spawn,x,y);mob.serverHp=hp;mob.homeX=33504;mob.homeY=32738;mobs.set(no,mob);if(boss)window.IslandMusic?.intro(base.intro||null,base.introLoop);return mob;
 }
 // 連續 BOSS（使用者 2026-12-27）：前一隻死亡後 r.wave.next 倒數（毫秒），換下一隻時編號仍是 1，所以先清掉上一隻
 const bossName=id=>(islandMonsterTemplates[id]?.name||'世界 BOSS').replace(/^[\[【]BOSS[\]】]\s*/i,'');
 function changeWave(r,before){
  const w=r.wave,old=before?.wave;if(!r.world||!w||!old)return;
  if(w.no!==old.no){const m=mobs.get(1);if(m){IslandMonsters.removeAlly(m);mobs.delete(1);}hits.delete(1);marks=marks.filter(x=>x[0]!==1);moved.delete(1);if(r.phase==='fight'){say('第 '+w.no+' 隻 BOSS「'+bossName(w.list[w.no-1])+'」出現！');window.toast?.('第 '+w.no+'／'+w.total+' 隻　'+bossName(w.list[w.no-1]));}}
  if(w.next==null||old.next!=null&&w.no===old.no||r.phase!=='fight')return;
  const id=w.list[w.no],original=islandMonsterTemplates[id],next=window.SwordPalaceArena?.apply(id,original)||original;hits.delete(1);window.IslandMusic?.intro(null);
  say('擊敗「'+bossName(w.list[w.no-1])+'」！'+Math.ceil(w.next/1000)+' 秒後出現下一隻：'+bossName(id)+'。');window.toast?.('下一隻：'+bossName(id));
  // 倒數時先下載下一隻的圖，出場時不會空白
  if(next){const frames=Object.values(islandMonsterFrames[next.gfx]||{}).flat();for(const file of new Set(frames.filter(f=>f[9]).map(f=>f[0])))IslandMonsters.warm(file,false,next.gfx);IslandMonsters.preload([...new Set(frames.filter(f=>!f[9]).map(f=>f[0]))].slice(0,12));window.DuelSkills?.preload(next);window.SwordEmperorSkills?.preload(next);}
 }
 // 變身型態（範本的 battle，可多階段、依 hp 由高到低排，例如功夫聖誕老人）：血量剩 hp% 以下換外觀。每個人都看後台血量判斷，不需另外同步；變身後不會變回來
 function battleForm(mob,fresh){
  const npc=mob.spawn.npc,forms=[].concat(npc.battle||[]).filter(f=>islandMonsterFrames[f.gfx]),rate=mob.serverHp/npc.hp*100;let to=mob.form||0;
  if(to>=forms.length)return;
  forms.forEach((f,i)=>{
   if(i<to||rate>=f.hp+15)return;const art=(mob.formArt??={})[f.gfx]??={at:0};
   if(!art.img){art.img=new Image();art.img.src=f.art;if(f.roar)CombatSound.preload(f.roar);if(f.film)fetch(f.film).then(r=>r.ok?r.blob():Promise.reject(r.status)).then(b=>{art.film=URL.createObjectURL(b);}).catch(()=>{});} // 影片整支先下載成 blob，變身當下才不會等
   for(const file of [f.sheet,f.side])if(file)IslandMonsters.warm(file,i===to,f.gfx); // 全部先下載，只有下一階段先解碼
   if(performance.now()>=art.at){art.at=performance.now()+30000;if(f.ki)window.SantaKi?.preload();}
  });
  forms.forEach((f,i)=>{if(rate<=f.hp)to=Math.max(to,i+1);}); // 一次扣很多血時直接跳到最後符合的階段
  if(to===(mob.form||0))return;
  const form=forms[to-1];mob.form=to;npc.gfx=form.gfx;mob.art=null;mob.artAt=0;IslandMonsters.releaseArt(forms.slice(0,to-1).flatMap(f=>[f.sheet,f.side]).filter(Boolean));if(fresh)return; // 進場時已經變身：不播演出
  const now=movementTime(),swap=now+420,end=swap+1200,name=npc.name.replace(/\[BOSS\]\s*/,'');mob.windup=null;IslandMonsters.cancelKi(mob);mob.morph={from:mob.lastDrawn,start:now,swap,end,gold:form.tone==='gold'};const film=mob.formArt[form.gfx].film,done=film?Math.max(end,now+form.filmMs):end;mob.action={clip:'transform',start:swap,end:done};mob.ready=Math.max(mob.ready||0,done);mob.frontUntil=film?done:end+900; // 影片演完才繼續出招；這段時間保持正面，不可一演完就瞬間轉成側面（像紙片翻面）
  form.roar?CombatSound.roar(form.roar):CombatSound.monsterAttack(mob,null,1200);say(name+'血量剩 '+form.hp+'%，'+(form.say||form.title||'進入戰鬥型態')+'！');cutIn(name,form,mob.formArt[form.gfx].img,film);
 }
 function cutIn(name,form,img,film){
  document.querySelector('.boss-cutin')?.remove();
  const box=el('div','boss-cutin'+(form.tone?' '+form.tone:'')),text=el('p');box.setAttribute('aria-hidden','true');text.append(el('b','',name),el('span','',form.title||'戰鬥型態'));
  if(film){ // 使用者的變身影片：靠右直式播放，不擋場中的 BOSS；聲音走戰鬥音效（可關、可調音量）
   const v=el('video');v.muted=v.playsInline=true;v.setAttribute('muted','');v.setAttribute('playsinline','');v.src=film;box.classList.add('film');box.append(v,text);document.querySelector('.game').append(box);
   box.style.setProperty('--film',form.filmMs+350+'ms');v.play()?.catch?.(()=>{});setTimeout(()=>{box.remove();v.removeAttribute('src');},form.filmMs+400);return;
  }
  img.alt='';box.append(img,text);document.querySelector('.game').append(box);setTimeout(()=>box.remove(),3700); // 立繪晚 1.3 秒出現（colosseum.css），先讓玩家看完場上變身
 }
 // 世界 BOSS 的招式特效圖先下載好，否則每招第一次施放看不到；每 30 秒碰一次，避免久沒用被清出記憶體
 function keepArt(mob){
  const now=performance.now();if(!mob.spawn.boss||now<(mob.artAt||0))return;mob.artAt=now+30000;
  const screen=window.NpcEffectRenderer?.preload;
  const gfxs=[...new Set([...(mob.spawn.npc.skills||[]).map(k=>k.gfx||k.spell?.gfx),window.BossCombat?.WAVE].filter(Boolean))];
  mob.art??=[...new Set(gfxs.filter(gfx=>!screen||NPC_EFFECT_DATA[gfx]?.attribute!==8).flatMap(gfx=>Object.values(NPC_EFFECT_DATA[gfx]?.directions||{}).flat().map(f=>f[0])).filter(Boolean))];
  IslandMonsters.preload(mob.art);
  // Screen-blended skills use their own bounded, shared decode queue; do not
  // also decode them into the monster sprite cache.
  if(screen)for(const gfx of gfxs)if(NPC_EFFECT_DATA[gfx]?.attribute===8)window.NpcEffectRenderer.preload(gfx,null,false);
  window.DuelSkills?.preload(mob.spawn.npc);
  window.SwordEmperorSkills?.preload(mob.spawn.npc);
 }
 // 無限大戰掉落表（使用者 2026-12-25）：[道具,機率,最少,最多]。站著的玩家各抽各的；每 4 關的第 4 關是 BOSS。世界 BOSS 不掉
 const DROPS=[
  ['etcitem:990911',.03,1,1],['etcitem:990912',.01,1,1], // 寵物經驗卡 +100、+200
  ['etcitem:39287',.05,1,3],['etcitem:60219',.03,1,1], // 武魂結晶、魔法娃娃成長藥劑
  ['etcitem:40074',.005,1,1],['etcitem:40087',.003,1,1] // 對盔甲、武器施法的卷軸
 ],BOSS_DROPS=[
  ['etcitem:990913',1,1,1],['etcitem:40308',1,100000,200000], // 寵物經驗卡 +500、金幣
  ['etcitem:39287',1,20,40],['etcitem:60219',1,3,5],
  ['etcitem:40074',.3,1,1],['etcitem:40087',.2,1,1],
  ['etcitem:990203',.03,1,1],['etcitem:990105',.01,1,1] // 喚醒石、鑽石抽獎卷
 ];
 function arenaLoot(mob){
  if(state.world)return [];
  return (Math.floor(mob.spawn.arena.no/100)%4===0?BOSS_DROPS:DROPS).filter(([,rate])=>Math.random()<rate).map(([key,,min,max])=>
   ({key,count:min+Math.floor(Math.random()*(max-min+1)),name:INTERFACE_CATALOG.items.find(i=>i.kind+':'+i.id===key)?.name||key}));
 }
 // 背包滿時先只收背包裡已有的堆疊道具，再不行就只給經驗
 function award(mob,owner=window.activeCharacterId){
  if(owner!==window.activeCharacterId)return;
  if(window.OwnedInventory?.locked){setTimeout(()=>award(mob,owner),200);return;} // 背包同步中：等解鎖再發，不當成背包已滿
  const all=mob.reward.loot;if(PlayerProgression.award(mob)||!all.length)return;
  const owned=new Set(OwnedInventory.items.map(e=>e.key));
  for(const loot of [all.filter(row=>owned.has(row.key)),[]]){
   mob.reward.loot=loot;if(!PlayerProgression.award(mob))continue;
   say('背包空間不足，未能獲得 '+all.filter(row=>!loot.includes(row)).map(row=>row.name).join('、')+'。');return;
  }
 }
 function die(mob,rewarded){
  if(!mob.hp)return;
  if(rewarded&&!CharacterActions.dead){ // 每位站著的玩家都得到經驗與無限大戰掉落；不掉落怪物原本的道具
   mob.reward??={...PlayerProgression.roll(mob),loot:arenaLoot(mob)};award(mob);
  }
  if(state?.world&&mob.spawn.arena.no===1&&mob.spawn.npc.introLoop)window.IslandMusic?.intro(null); // 循環的 BOSS 音樂在死亡時停止
  window.Summons?.killed(mob);IslandMonsters.killArena(mob);
 }
 // ---- 真人互補與互打（2026-12-25，後台 mail）。舊版 SQL 沒有 mail 時全部停用，不扣魔力 ----
 function syncPeers(r){
  const seen=new Set();
  for(const p of r.players){
   if(p.me||p.lost||!Number.isInteger(p.x)||!Number.isInteger(p.y))continue;seen.add(p.seat);let m=peers.get(p.seat);
   if(!m){
    m={spawn:{bot:true,peer:p.id,seat:p.seat,mapId:4,heading:4,respawn:[0,0],npc:{name:p.name,kind:'L1Bot',gfx:0,level:1,hp:1,mp:0,ac:10,mr:0,attack:0,ranged:1,size:'small',skills:[]}},fp:{look:{role:p.role},name:p.name},x:p.x,y:p.y,heading:4,phase:0,step:null,respawnAt:Infinity};
    peers.set(p.seat,m);IslandMonsters.addAlly(m);
   }
   const n=m.spawn.npc,now=p.down?0:Math.max(1,Number(p.hp)||1),lost=(m.netHp||0)-now;
   if(now&&lost>0&&performance.now()-(m.foughtAt??-Infinity)<2000)window.DamageNumbers?.add(m,lost,'hit'); // 顯示對方實際扣的血
   m.netHp=m.hp=now;n.hp=Math.max(now,Number(p.max)||1);n.level=Number(p.lv)||1;n.ac=Number.isFinite(p.ac)?p.ac:10;n.mr=Number(p.mr)||0;m.x=m.homeX=p.x;m.y=m.homeY=p.y;
  }
  for(const [seat,m]of peers)if(!seen.has(seat)){IslandMonsters.removeAlly(m);peers.delete(seat);}
 }
 const linked=()=>!!game&&Array.isArray(state?.mail)&&!CharacterActions.dead;
 const canHeal=mob=>linked()&&(state.phase==='fight'||state.phase==='rest')&&mob.hp>0;
 // 按下「強制攻擊」才能打真人；反擊類技能（反擊屏障等）的反彈不受此限
 const canHit=mob=>linked()&&state.phase==='fight'&&mob.hp>0&&(reflecting||!!window.ForceAttack?.on);
 function send(mob,kind,amount,skill){if(letters.length<120)letters.push([mob.spawn.seat,kind,Math.max(1,Math.min(kind==='heal'?2000:20000,Math.floor(amount))),skill||0]);}
 function hitPeer(mob,amount,skill){
  if(!canHit(mob)||!(amount>0))return false;
  send(mob,reflecting?'back':skill?'magic':'hit',amount,skill);mob.foughtAt=performance.now();mob.hp=Math.max(1,mob.hp-Math.floor(amount));return true;
 }
 function healPeer(mob,amount,skill){
  if(!canHeal(mob)||!(amount>0))return false;send(mob,'heal',amount,skill.id);mob.hp=Math.min(mob.spawn.npc.hp,mob.hp+Math.floor(amount));return true;
 }
 function healNear(skill,amount){
  // 世界 BOSS 同空間視為同一隊：不限距離與視線都補得到，只在自己身上播特效以減少卡頓（使用者 2026-12-27）
  const team=!!state?.world;let count=0;for(const m of peers.values()){
   if(!(m.hp<m.spawn.npc.hp)||!team&&(Math.max(Math.abs(m.x-worldX),Math.abs(m.y-worldY))>10||!IslandCombat.clearShot(worldX,worldY,m.x,m.y))||!healPeer(m,amount,skill))continue;
   count++;if(!team)IslandMonsters.playEffect(skill.gfx,m.x,m.y,movementTime());
  }return count;
 }
 // 別人對自己的補血與攻擊：防禦、減傷、護盾與反擊都用自己的能力計算，倒下時一律無效
 function openMail(r){
  for(const [no,seat,kind,amount,id]of r.mail||[]){
   if(!(no>mailNo))continue;mailNo=no;if(CharacterActions.dead||!(amount>0))continue;
   const gfx=typeof playerSkillData!=='undefined'?playerSkillData.skills[id]?.gfx:0;
   if(gfx&&!(r.world&&kind==='heal'&&performance.now()-healFxAt<1000)){if(kind==='heal')healFxAt=performance.now();IslandMonsters.playEffect(gfx,worldX,worldY,movementTime());} // 世界 BOSS 多人同時補血時，特效每秒最多一次
   if(kind==='heal'){hp=Math.min(maxHp,hp+(window.BossCombat?.active('heal')?Math.floor(amount/2):amount));window.stats?.();continue;}
   if(r.phase!=='fight')continue;
   const from=peers.get(seat)||{spawn:{bot:true,seat,npc:{name:r.players.find(p=>p.seat===seat)?.name||'玩家'}},x:worldX,y:worldY,hp:0},magic=kind==='magic';
   let dealt=Math.max(0,(window.NativeCombatRules?.guard(amount,magic)??amount)-(window.activeTransformCard?.specialBonuses?.pkReduction||0));
   if(dealt>0&&kind!=='back'){reflecting=true;try{dealt=window.ClassBuffs?.onHurt?.(from,dealt,magic?{type:2,id}:null)??dealt;}finally{reflecting=false;}}
   if(!(dealt>0))continue;
   CharacterActions.damage(dealt,{animate:!movementAnimating()&&!navigationPath.length});
   if(CharacterActions.dead)say('你被 '+from.spawn.npc.name+' 擊倒了。');
  }
 }
 function defense(){ // 給對方計算命中與魔法傷害用，每秒更新一次
  if(!shield||performance.now()-shieldAt>1000){const d=window.NativeCombatRules?.defense?.();shieldAt=performance.now();shield=d?{ac:Math.round(d.ac-(window.activeTransformCard?.specialBonuses?.pkAc||0)),mr:Math.round(d.mr)}:{};}
  return {...shield,lv:Number(window.activeCharacterLevel)||1};
 }
 const steps=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
 function play(mob,act,now){
   const [id,clip,order,tx,ty,swordPacket]=act;if(mob.playedAct===id)return;const first=mob.playedAct===undefined;mob.playedAct=id;if(first&&!mob.seenAct)return;
   const skill=mob.spawn.npc.skills.find(k=>k.order===order)||null,sword=window.BossCombat?.sword?.read(mob,skill,swordPacket,true),base=skill?.ms||(clip==='cast'?mob.spawn.npc.cast:0)||mob.spawn.npc.attack||1000;
   const duration=window.BossCombat?.sword?.duration(sword&&skill&&BossCombat.rage(mob)?base*.8:base,sword)??base;
   mob.action={clip:['attack','cast','special'].includes(clip)||clip===skill?.clip?clip:'attack',start:now,end:now+duration,...(sword?{sword,swordDuration:duration}:{})};CombatSound.monsterAttack(mob,skill,duration);
  if(skill?.ki&&Number.isFinite(tx)&&Number.isFinite(ty))IslandMonsters.playKi(skill.ki,mob,tx,ty,now,duration);
  const world=!!window.BossCombat?.world?.(mob);
  if(!skill&&!(world&&mob.action.clip==='attack')||!Number.isFinite(tx)||!Number.isFinite(ty))return;
  const token=game;
  // 多段技能逐段結算；其他招式維持一次命中
  for(const at of skill?.hits||[null])setTimeout(()=>{
   if(token!==game||!mob.hp)return;const full=!!window.BossCombat?.fullBattle?.(mob,skill);
   if(full&&(leaving||state?.phase!=='fight'||mobs.get(mob.spawn.arena.no)!==mob))return;
   const self=skill?.spell?.target==='none',cx=self?mob.x:tx,cy=self?mob.y:ty,t=movementTime();
   IslandMonsters.playEffect(skill?skill.gfx||skill.spell?.gfx:BossCombat.WAVE,cx,cy,t,{heading:skill?mob.heading:0,origin:{x:mob.x,y:mob.y}});
   // BOSS 範圍技：站在範圍內的每位玩家各自承受傷害；世界 BOSS 的普通攻擊也會擴散，而且障礙物擋不住
   const radius=window.BossCombat?.is(mob)&&!(skill&&BossCombat.special(skill))?BossCombat.radius(skill,mob):0;
    if(!CharacterActions.dead&&(full||radius&&Math.max(Math.abs(worldX-cx),Math.abs(worldY-cy))<=radius&&(BossCombat.sure?.(mob)||IslandCombat.clearShot(mob.x,mob.y,worldX,worldY))))IslandNpcAi.strike(mob,skill,t,true,sword,duration);
   },at!==null?duration*at:window.BossCombat?.sword?.hitDelay(duration,sword,skill?.hit||.45)??duration*(skill?.hit||.45));
 }
 function receive(r){
  const before=state,t=movementTime(),seen=new Set();state=r;got=performance.now();lastOk=got;lostNote=false;
  if(r.world){if(!before&&r.phase==='fight'){say('世界 BOSS 戰開始，全服一起扣同一條血！');say('已自動加入隊伍，體力回復術與生命的祝福可以補到全隊。');window.toast?.('世界 BOSS');}}
  else if(!before||before.stage!==r.stage){if(r.phase==='fight'){hits=new Map();marks=[];moved=new Map();clearMobs();say('第 '+r.stage+' 關開始'+(r.stage%4?'。':'，BOSS 出現！'));window.toast?.('第 '+r.stage+' 關'+(r.stage%4?'':'　BOSS'));}}
  changeWave(r,before);
  for(const row of r.mobs){
   const [no,,hp,max,x,y,dir,owner,act,fx]=row;seen.add(no);let mob=mobs.get(no);
   if(!mob){if(hp<=0)continue;mob=create(row);if(!mob)continue;if(act)mob.playedAct=act[0];mob.seenAct=true;}
   if(!mob.hp)continue;
   keepArt(mob);
   if(hp<mob.serverHp){const mine=mob.acked||0,others=mob.serverHp-hp-mine;if(others>0){if(mob.spawn.npc.gfx===window.SwordEmperorSkills?.id)mob.emperorHitAt=t;window.DamageNumbers?.add(mob,others,'hit');}}
   mob.acked=0;mob.serverHp=hp;mob.spawn.npc.hp=max;const fresh=!mob.met;mob.met=true;
   if(hp<=0){die(mob,r.stage===before?.stage);continue;}
   mob.hp=Math.max(1,hp-pendingHp(no));battleForm(mob,fresh);
    if(act)window.BossCombat?.sword?.read(mob,mob.spawn.npc.skills.find(k=>k.order===act[2])||null,act[5]);
    const own=owner===r.seat;
   if(own!==mob.own){mob.own=own;mob.windup=null;mob.allyTarget=null;if(own){mob.sentKey=null;mob.alert=true;mob.ready=Math.max(mob.ready||0,t+300);}}
   if(!own){mob.net=[x,y,dir];if(act){if(act[0]!==mob.playedAct&&!mob.step)mob.heading=dir;play(mob,act,t);}} // 先轉向再出招，否則會用上一次的面向
   else if(act&&mob.sentAct===undefined)mob.playedAct=act[0];
   for(const [id,ms]of Object.entries(fx||{}))window.ClassBuffs?.mark(mob,id,ms,true);
  }
  // 世界 BOSS 的小怪會換新編號重生；漏收死亡通知的舊怪物在這裡移除
  if(r.alive){const alive=new Set(r.alive);for(const [no,mob]of mobs)if(!alive.has(no)){if(mob.hp&&!seen.has(no)){IslandMonsters.removeAlly(mob);mobs.delete(no);}else if(!mob.hp&&!seen.has(no)&&(mob.goneAt??=got)<got-5000)mobs.delete(no);}}
  // 後台只回傳有變動的怪物；其餘依最後血量與尚未送出的傷害顯示
  for(const [no,mob]of mobs)if(!seen.has(no)&&mob.hp){mob.acked=0;mob.hp=Math.max(1,mob.serverHp-pendingHp(no));}
  if(r.phase!=='fight'&&before?.phase==='fight'){
   letters=letters.filter(q=>q[1]==='heal');
   hits=new Map();marks=[];moved=new Map();
   if(r.phase==='rest'){say('第 '+r.stage+' 關過關！8 秒後進入下一關。');}
  }
  if(r.phase==='end'&&before?.phase!=='end'){result=r.world?r:{cleared:r.cleared??r.stage-1,best:r.best,players:r.players,timeup:r.timeup};showResult();}
  // 整場限時 30 分鐘：剩 5 分鐘與 1 分鐘時提醒
  if(!r.world&&r.limit!=null&&before?.limit!=null)for(const m of [5,1])if(before.limit>m*60000&&r.limit<=m*60000)say('無限大戰剩下 '+m+' 分鐘，時間到就全員一起結算。');
  // 後台記得已倒下（例如倒下後重新整理）：這裡也倒下。離場途中不處理，避免把已復活的人再打倒
  if(!r.world&&!leaving&&(r.phase==='fight'||r.phase==='rest')&&r.players.find(p=>p.me)?.down&&CharacterActions.fall?.()){IslandNpcAi.updateRevive();say('你在這一場已經倒下，無法復活，請等待全員倒下或時間到後結算。');}
  syncPeers(r);openMail(r);
  window.NearbyPlayers?.arena(r.players.filter(p=>!p.me&&!p.lost),!!r.world);
 }
 // 由 island-monsters.js 每 0.1 秒呼叫：自己負責的怪物照原本 AI，其他人的怪物跟著後台位置走。
 // 怪物一格一隻：前方被佔住時繞到目標旁的空位；目標四周站滿就在外圈等
 function taken(mob,x,y){for(const m of mobs.values())if(m!==mob&&m.hp&&(m.step?m.step.x===x&&m.step.y===y:m.x===x&&m.y===y))return true;return false;}
 function detours(mob,tx,ty,dirs){
  const reach=(x,y)=>Math.max(Math.abs(x-tx),Math.abs(y-ty)),here=reach(mob.x,mob.y);
  if(here<=2&&dirs.every(([dx,dy])=>taken(mob,tx+dx,ty+dy)))return [];
  const ways=dirs.map(([dx,dy],way)=>({way,x:mob.x+dx,y:mob.y+dy})).filter(o=>reach(o.x,o.y)<=here&&!(mob.nav.from?.[0]===o.x&&mob.nav.from[1]===o.y))
   .sort((a,b)=>Math.hypot(a.x-tx,a.y-ty)-Math.hypot(b.x-tx,b.y-ty));
  mob.nav.from=[mob.x,mob.y];return ways.map(o=>o.way);
 }
 function advance(mob,now,think){
  if(!mob.hp)return;
  if(mob.own&&state?.phase==='fight'){
   if(performance.now()-lastOk>3000){if(mob.step&&now>=mob.step.end){mob.x=mob.step.x;mob.y=mob.step.y;mob.step=null;}mob.windup=null;return;} // 斷線時停止，避免各看各的
   const action=mob.action;think(mob,now);
    if(mob.action&&mob.action!==action){const a=mob.allyTarget;mob.sentAct=mob.playedAct=game.seat*1e6+(++actId);mob.lastAct=[mob.sentAct,mob.action.clip,mob.action.order??null,Math.round(a?.x??worldX),Math.round(a?.y??worldY)];const sword=window.BossCombat?.sword?.packet(mob,mob.action);if(sword)mob.lastAct.push(sword);moved.set(mob.spawn.arena.no,mob);}
   const [x,y]=mob.step?[mob.step.x,mob.step.y]:[mob.x,mob.y],key=x+','+y+','+mob.heading;if(key!==mob.sentKey){mob.sentKey=key;moved.set(mob.spawn.arena.no,mob);}
   return;
  }
  if(mob.step){if(now<mob.step.end)return;mob.x=mob.step.x;mob.y=mob.step.y;mob.step=null;}
  if(!mob.net)return;const [x,y,dir]=mob.net,dx=x-mob.x,dy=y-mob.y,far=Math.max(Math.abs(dx),Math.abs(dy));
  if(!far){if(!(mob.action&&now<mob.action.end))mob.heading=dir;return;}
  if(far>8){mob.x=x;mob.y=y;return;}
  const heading=steps.findIndex(([a,b])=>a===Math.sign(dx)&&b===Math.sign(dy));if(heading>=0)mob.heading=heading;
  const frames=islandMonsterFrames[mob.spawn.npc.gfx]['d'+mob.heading+'/walk'],walk=mob.spawn.npc.walk||frames?.reduce((s,f)=>s+f[5],0)||600;
  mob.step={x:mob.x+Math.sign(dx),y:mob.y+Math.sign(dy),start:now,end:now+Math.min(walk,far>1?walk/far*1.2:walk),speed:1};
 }
 function message(){
  const scene=window.NearbyPlayers?.snapshot()||{look:{},pets:[]},data={n:sent?.n||++seq,s:state?.stage||0,r:state?.rev||0,k:mailNo,
   p:{x:Math.round(worldX),y:Math.round(worldY),look:scene.look,pets:scene.pets,...defense(),hp:Math.max(0,Math.round(hp)),max:Math.round(maxHp),down:!!CharacterActions.dead,hid:!!window.ClassBuffs?.invisible?.()||document.hidden||!sceneStarted}};
  if(!sent){
   sent={n:data.n,s:data.s,h:[...hits].slice(0,40),f:marks.splice(0,40),q:letters.splice(0,24),say:chat.shift()};for(const [no]of sent.h)hits.delete(no);
  }
  data.s=sent.s;data.h=sent.h;data.f=sent.f;data.q=sent.q;if(sent.say)data.p.say=sent.say;
  data.o=[...moved.values()].filter(m=>m.own&&m.hp).slice(0,40).map(m=>[m.spawn.arena.no,m.step?m.step.x:m.x,m.step?m.step.y:m.y,m.heading,m.lastAct||null]);moved=new Map();
  return data;
 }
 async function sync(){
  flight=true;const token=game,data=message();
  try{
   const r=await window.TmCloud[token.world?'worldSync':'arenaSync'](data,token.character);if(token!==game)return;
   for(const [no,amount]of sent?.h||[]){const m=mobs.get(no);if(m)m.acked=amount;}sent=null;receive(r);next=performance.now()+GAP;
  }catch(e){
   if(token!==game)return;next=performance.now()+1000;for(const m of mobs.values())m.sentKey=null; // 位置下次重報
   if(/TM_ARENA_GONE/.test(e?.message)){if(token.world)window.Colosseum?.worldLost();else window.Colosseum?.refresh();next+=2000;}
   else if(e?.code==='PGRST202'){next+=15000;if(!lostNote)say('無限大賽尚未開放，請稍後再試。');lostNote=true;}
   else if(performance.now()-lastOk>3000&&lastOk&&!lostNote){lostNote=true;say('與競技場的連線中斷，正在重新連線。');}
  }finally{flight=false;}
 }
 function revive(){
  if(state?.world){
   if(!CharacterActions.dead){downAt=0;return;}downAt||=performance.now();
   if(state.phase==='fight'&&performance.now()-downAt>=10000&&CharacterActions.revive()){IslandNpcAi.updateRevive();downAt=0;say('你已滿血復活！');}return;
  }
  // 無限大戰倒下後不能復活（使用者 2026-12-25），等全員倒下一起結算；第 1 關開打前例外
  if(state?.phase==='rest'&&!state.stage&&CharacterActions.dead&&CharacterActions.revive(1))IslandNpcAi.updateRevive();}
 const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));const h=Math.floor(s/3600),m=Math.floor(s/60)%60,two=n=>String(n).padStart(2,'0');return (h?h+':'+two(m):m)+':'+two(s%60);};
 // 戰況欄可收到畫面左側（抽屜）；收合時把手仍顯示重點：世界 BOSS 為剩餘血量與復活倒數，無限大戰為關卡數與剩餘怪物。兩種場地各自記在這台裝置
 const shut={world:false,arena:false};for(const k of Object.keys(shut))try{shut[k]=localStorage.getItem('tianmo-'+k+'-hud')==='shut';}catch{}
 function toggleDrawer(){if(!state)return;const k=state.world?'world':'arena';shut[k]=!shut[k];try{localStorage.setItem('tianmo-'+k+'-hud',shut[k]?'shut':'open');}catch{}hudKey='';drawHud();}
 // 任務按鈕會因護盾條等往下移：戰況欄永遠排在它下面，避免標題被蓋住
 function placeHud(){
  const quest=document.querySelector('.quest-tracker'),button=quest?.querySelector?.('.qt-drawer-toggle'),top=button?.offsetHeight?Math.ceil(quest.offsetTop+button.offsetHeight+6)+'px':'0px';
  if(hud.arenaTop!==top){hud.arenaTop=top;hud.style.setProperty('--arena-top',top);}
 }
 function drawHud(){
  if(!state){if(hud)hud.hidden=true;return;}
  if(!hud){hud=el('section','arena-hud');hud.setAttribute('aria-label','無限大賽');hudBody=el('div','arena-body');drawer=el('button','arena-drawer');drawer.type='button';exitBtn=el('button','arena-leave','離開');exitBtn.type='button';exitBtn.setAttribute('aria-label','離開無限大戰');hud.append(hudBody,exitBtn,drawer);document.querySelector('.game').append(hud);
   exitBtn.addEventListener('pointerdown',e=>e.stopPropagation());exitBtn.addEventListener('click',e=>{e.stopPropagation();exitBtn.blur?.();askLeave();});
   drawer.addEventListener('pointerdown',e=>e.stopPropagation());drawer.addEventListener('click',e=>{e.stopPropagation();toggleDrawer();drawer.blur?.();});
   // 點隊友名字＝設為補血對象，再點一次切回自己（名單常重畫，所以由外框接收）
   hud.addEventListener('pointerdown',e=>{const seat=e.target.closest?.('[data-seat]')?.dataset.seat,m=peers.get(Number(seat));if(seat==null||!m?.hp)return;e.preventDefault();e.stopPropagation();IslandMonsters.setSupport(IslandMonsters.support===m?null:m);hudKey='';});}
  // 倒下時畫面中央已有「結算離場」，不重複顯示
  hud.hidden=false;exitBtn.hidden=!!state.world||state.phase==='end'||CharacterActions.dead;
  // In world battles the HUD was already limited to 2 rebuilds/sec. Skip
  // expensive layout reads, sorting and name/HP signature work in between.
  if(state.world&&hudKey&&performance.now()-hudAt<500)return;
  placeHud();const left=state.left-(performance.now()-got),alive=[...mobs.values()].filter(m=>m.hp>0).length;
  const boss=state.world&&mobs.get(1);
  const title=state.world?(state.phase==='end'?'世界 BOSS 戰結束':'世界 BOSS'+(state.wave?.total>1?' '+state.wave.no+'／'+state.wave.total:'')):state.phase==='wait'?'等待隊友進場':state.phase==='rest'?(state.stage?'第 '+state.stage+' 關過關':'準備開始'):state.phase==='end'?'挑戰結束':'第 '+state.stage+' 關';
  const rest=state.limit==null?null:state.limit-(performance.now()-got);
  const info=performance.now()-lastOk>3000?'重新連線中…':state.world?(state.phase==='end'?clock(left)+' 後離場':clock(left)):state.phase==='fight'?'剩餘怪物 '+alive+'　'+(rest!=null?'剩餘 '+clock(rest):state.spent==null?clock(left):'已打 '+clock(state.spent+performance.now()-got)):state.phase==='end'?clock(left)+' 後離場':(state.phase==='rest'&&state.stage?'下一關 ':'')+clock(left)+(rest!=null?'　剩餘 '+clock(rest):'');
  const coming=state.world&&state.phase==='fight'&&state.wave?.next!=null?'下一隻　'+bossName(state.wave.list[state.wave.no])+'　'+Math.max(0,Math.ceil((state.wave.next-(performance.now()-got))/1000))+' 秒':'';
  const pick=IslandMonsters.support?.spawn.peer?IslandMonsters.support.spawn.seat:-1;
  const key=pick+title+info+coming+(boss?boss.serverHp:'')+(CharacterActions.dead?Math.ceil(10-(performance.now()-downAt)/1000):'')+state.players.map(p=>p.name+p.damage+(p.hp||0)+p.down+p.lost).join()+hp;if(key===hudKey||state.world&&hudKey&&performance.now()-hudAt<500)return;hudKey=key;hudAt=performance.now(); // 世界 BOSS 人多，名單每 0.5 秒最多重畫一次
  const rows=(state.world?[...state.players].sort((a,b)=>!!b.me-!!a.me||b.damage-a.damage).slice(0,10):state.players).map(p=>{const row=el('div','arena-mate'+(p.me?' me':'')+(p.seat===pick?' pick':'')),down=p.me?CharacterActions.dead:p.down,now=p.me?hp:Number(p.hp)||0,max=p.me?maxHp:Number(p.max)||1,bar=el('i'),fill=el('u');fill.style.width=Math.max(0,Math.min(100,now/max*100))+'%';bar.append(fill);if(!p.me&&!p.lost&&!down)row.dataset.seat=p.seat;
   row.append(el('b','',p.name),bar,el('span','',p.lost?'斷線':down?'倒下':Number(p.damage).toLocaleString()));return row;});
  const life=[];if(coming)life.push(el('div','arena-boss arena-coming',coming));else if(boss){const line=el('div','arena-boss'),bar=el('i'),fill=el('u');fill.style.width=boss.serverHp/boss.spawn.npc.hp*100+'%';bar.append(fill);line.append(bar,el('span','',Number(boss.serverHp).toLocaleString()+' / '+Number(boss.spawn.npc.hp).toLocaleString()));life.push(line);}
  // 無限大戰：關卡數獨立一行放大，剩餘怪物與時間放在下一行
  const head=state.world?[el('strong','',title),el('em','',info)]:[el('div','arena-stage'),el('div','arena-info')];
  if(!state.world){
   head[0].append(el('strong','',title));if(state.phase==='fight'&&state.stage%4===0)head[0].append(el('span','','BOSS'));
   head[1].append(...info.split('　').map(text=>el('span',rest!=null&&rest<=60000&&text.startsWith('剩餘 ')?'arena-hurry':'',text)));
  }
  hudBody.replaceChildren(...head,...life,...rows);if(state.world)hudBody.append(el('p','arena-more','隊伍 '+state.players.filter(p=>!p.lost).length+' 人（自動組隊）'));if(state.world){if(CharacterActions.dead&&state.phase==='fight')hudBody.append(el('p','',Math.max(1,Math.ceil(10-(performance.now()-downAt)/1000))+' 秒後滿血復活；按「結算離場」就會離開。'));}else if(CharacterActions.dead&&state.phase==='fight')hudBody.append(el('p','','倒下後無法復活，全員倒下或時間到就一起結算；按「結算離場」可先離開。'));
  const closed=shut[state.world?'world':'arena'],name=state.world?'世界 BOSS 戰況':'無限大戰戰況';hud.className='arena-hud'+(closed?' shut':'');
  const down=CharacterActions.dead&&state.phase==='fight',brief=state.world?coming?'下一隻':'BOSS '+(boss?Math.ceil(boss.serverHp/boss.spawn.npc.hp*100)+'%':''):title,
   note=state.world?(down?Math.max(1,Math.ceil(10-(performance.now()-downAt)/1000))+' 秒復活':coming?coming.split('　').pop():''):down?'倒下':state.phase==='fight'?'剩 '+alive:'';
  drawer.replaceChildren(...(closed?[el('b','',brief),...(note?[el('small','',note)]:[])]:[]),el('span','',closed?'▶':'◀'));
  drawer.setAttribute('aria-expanded',String(!closed));drawer.setAttribute('aria-label',(closed?'展開':'收合')+name);
 }
 function showResult(){
  const box=el('dialog','diamond-commerce daily-check-in arena-window arena-result'),head=el('div','dc-heading'),body=el('div','dc-body');box.setAttribute('aria-label','無限大賽結果');
  const close=el('button','dc-close','✕');close.type='button';close.setAttribute('aria-label','關閉結果');close.onclick=()=>box.close();head.append(el('strong','','無限大賽結束'),close);
  body.append(el('p','arena-status',result.cleared?'通過第 '+result.cleared+' 關':'未通過第 1 關'),el('p','arena-room','個人最佳　第 '+result.best+' 關'));
  if(result.settled)head.firstChild.textContent='無限大賽結算';else if(result.timeup)head.firstChild.textContent='30 分鐘時間到';
  if(result.world){
   const n=v=>Number(v).toLocaleString(),mine=result.players.find(p=>p.me);head.firstChild.textContent=result.settled?'世界 BOSS 戰結算':'世界 BOSS 戰結束';box.setAttribute('aria-label','世界 BOSS 戰結果');
   body.replaceChildren(el('p','arena-status',{killed:result.wave?.total>1?result.wave.total+' 隻世界 BOSS 全部擊敗！':'世界 BOSS 已被擊敗！',time:'你的挑戰時間結束',closed:'這一場世界 BOSS 已結束'}[result.reason]||(result.settled?'你已倒下並離場':'挑戰結束')),
    el('p','arena-room','你的傷害　'+n(mine?.damage||0)+(result.place?'　第 '+n(result.place)+' 名':'')+(Colosseum.wonText(result)?'　獲得 '+Colosseum.wonText(result):'')));
   if(result.reason==='time'||result.settled)body.append(el('p','world-info',(result.wave?.total>1?'BOSS 之後全部被擊敗時':'BOSS 之後被擊敗時')+'，獎品會自動發放。'));
   if(!result.settled){const list=el('ol','world-rank');for(const r of result.rank||[]){const li=el('li');li.append(el('b','',r.name),el('span','',n(r.damage)));list.append(li);}
   body.append(el('h3','world-title','傷害排行　共 '+n(result.fighters)+' 人參戰'),list);}
  }
  const grid=el('div','arena-seats');if(!result.world)for(const p of [...result.players].sort((a,b)=>b.damage-a.damage)){const card=el('div','arena-seat filled'+(p.me?' me':''));card.append(el('b','',p.name),el('span','','總傷害 '+Number(p.damage).toLocaleString()));grid.append(card);}
  const row=el('div','arena-actions'),out=el('button','dc-button arena-main',result.settled?'關閉':'離開競技場'),settled=result.settled;out.type='button';out.onclick=()=>{box.close();if(!settled)leave();};row.append(out);body.append(grid,row);box.append(head,body);
  box.addEventListener('close',()=>box.remove());document.querySelector('.game').append(box);box.showModal();
 }
 function leave(){leaving=true;if(CharacterActions.dead){CharacterActions.revive();IslandNpcAi.updateRevive();}window.Colosseum?.quit(true);}
 // 倒下的玩家結算離場：先留下目前成績再送出場外。活動已結束時就是一般離場
 function settle(){
  if(!game)return false;
  if(state?.phase==='end'){document.querySelector('.arena-result')?.close();leave();return true;}
  if(state){result=state.world?{...state,settled:true}:{cleared:Math.max(0,state.phase==='rest'?state.stage:state.stage-1),best:state.best,players:state.players,settled:true};showResult();}
  leave();return true;
 }
 // 無限大戰站著也能離開（使用者 2026-12-25）：先確認再結算離場。用遊戲內視窗，確認時戰鬥與同步照常進行
 // 立即移除，不等 close 事件（畫面在背景時會延後送達）
 function dropAsk(){const box=asking;asking=null;if(box){box.close();box.remove();}}
 function askLeave(){
  if(!game||!state||state.world||asking)return false;
  if(state.phase==='end')return settle();
  const box=asking=el('dialog','diamond-commerce daily-check-in arena-window arena-ask'),head=el('div','dc-heading'),body=el('div','dc-body'),row=el('div','arena-actions'),yes=el('button','dc-button','確定離開'),no=el('button','dc-button arena-main','繼續戰鬥');
  box.setAttribute('aria-label','離開無限大戰');yes.type=no.type='button';no.onclick=dropAsk;yes.onclick=()=>{dropAsk();settle();};
  head.append(el('strong','','離開無限大戰？'));row.append(no,yes);
  body.append(el('p','arena-status','離開後無法回到這一場。'),el('p','arena-room',state.stage?'今天的次數已經使用，會以目前成績結算。隊友仍會繼續戰鬥。':'還沒開打，不會扣今天的次數。'),row);box.append(head,body);
  box.addEventListener('close',()=>{if(asking===box)dropAsk();});document.querySelector('.game').append(box);box.showModal();return true;
 }
 function tick(){
  const now=current();
  if(now?.id!==game?.id||now?.character!==game?.character){reset();game=now;if(game){seq=Date.now();joinedAt=performance.now();}}
  if(!game)return;
  revive();drawHud();if(state?.phase==='end')dropAsk();
  if(state?.phase==='end'&&performance.now()-got>state.left&&!flight){document.querySelector('.arena-result')?.close();leave();next=performance.now()+3000;return;}
  if(!flight&&performance.now()>=next)sync();
 }
 document.addEventListener('player-chat',e=>{const text=String(e.detail||'').trim();if(game&&text&&!/^[/"／]/.test(text)&&chat.length<4)chat.push(text.slice(0,60));});
 setInterval(tick,100);
 return {settle,askLeave,canHeal,canHit,hitPeer,healPeer,healNear,get peers(){return [...peers.values()];},get stale(){return !!game&&performance.now()-Math.max(lastOk,joinedAt)>30000;},taken,detours,hit,mark,advance,get active(){return !!game;},get state(){return state;},get mobs(){return [...mobs.values()];}};
})();
