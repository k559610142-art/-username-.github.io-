const monsterRespawnMinimum=mapId=>mapId===410||mapId===783?10:0;
const IslandMonsters = (() => {
  const surface=document.createElement('canvas');
  surface.className='island-monster-layer';
  surface.setAttribute('aria-hidden','true');
  surface.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  canvas.after(surface);
  const pen=surface.getContext('2d');
  const directions=['NW','N','NE','E','SE','S','SW','W'];
  const steps=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]];
  const decodedSheets=new WeakSet(),sheets=new Map(), mobs=[], taken=new Set();
  let hitboxes=[],stallMarkers=[],selected=null,lastTap=null,support=null; // support＝輔助目標（隊友／召喚物／其他玩家；null＝自己，2026-11-20）
  const stallMasks=new WeakMap();
  function stallHit(box,x,y){
    if(x<box.left||y<box.top||x>=box.left+box.width||y>=box.top+box.height)return false;
    const {sheet,sx,sy,sw,sh}=box,key=[sx,sy,sw,sh].join(',');
    let masks=stallMasks.get(sheet);if(!masks){masks=new Map();stallMasks.set(sheet,masks);}
    if(!masks.has(key)){
      const sample=document.createElement('canvas');sample.width=sw;sample.height=sh;
      const context=sample.getContext('2d',{willReadFrequently:true});
      try{
        context.drawImage(sheet,sx,sy,sw,sh,0,0,sw,sh);const pixels=context.getImageData(0,0,sw,sh).data;
        let headTop=sh;
        for(let py=0;py<sh&&headTop===sh;py++)for(let px=Math.max(0,Math.floor(sw/2)-7);px<Math.min(sw,Math.ceil(sw/2)+7);px++)if(pixels[(py*sw+px)*4+3]>32){headTop=py;break;}
        masks.set(key,{pixels,headTop});
      }
      catch{masks.set(key,null);}
    }
    const mask=masks.get(key),px=Math.floor((x-box.left)/box.width*sw),py=Math.floor((y-box.top)/box.height*sh);
    // 只接受頭部像素，身體、武器與透明空地不開攤。
    return !!mask&&Math.abs(px-sw/2)<=12&&py>=mask.headTop&&py<mask.headTop+20&&mask.pixels[(py*sw+px)*4+3]>32;
  }
  const within=(area,x,y)=>x>=area[0]&&x<=area[2]&&y>=area[1]&&y<=area[3];
  const town=gfx=>gfx===945||gfx===1094;
  const effects=[];
  // Only retire cold decoded sprites. Active frames and in-flight loads stay resident.
  const lastUse=new WeakMap();
  let nextTrim=0;
  function touch(image){lastUse.set(image,performance.now());return image}
  function trimSheets(now){
    if(now<nextTrim)return;
    nextTrim=now+10000;
    releaseArt([...bitmaps].filter(([,art])=>now-art.used>60000).map(([file])=>file));
    let bytes=0;
    const cold=[];
    for(const [key,img] of sheets){
      const size=img.naturalWidth*img.naturalHeight*4;
      bytes+=size;
      if(img.complete&&now-(lastUse.get(img)??now)>90000)cold.push([key,size,lastUse.get(img)]);
    }
    cold.sort((a,b)=>a[2]-b[2]);
    for(const [key,size] of cold){
      if(bytes<=96*1024*1024&&sheets.size<=192)break;
      sheets.delete(key);bytes-=size;
    }
  }
  // 功夫聖誕老人各階段的大圖集：在背景解碼成點陣圖，變身當下才不會卡住畫面。
  // 再切成單格小圖，每次只送一格給顯示卡。只留目前與下一階段（一張圖集約 90 MB），失敗時退回一般圖片。
  const bitmaps=new Map();
  async function cutArt(art,file,gfx,blob){
    const sheet=await createImageBitmap(blob),cuts=new Map();
    try{
      for(const f of Object.values(islandMonsterFrames[gfx]).flat()){
        const key=f[6]+','+f[7],k=f[9]?.[0]||1;if(f[0]!==file||cuts.has(key))continue;
        const x=Math.max(0,Math.floor(f[6]*k)-1),y=Math.max(0,Math.floor(f[7]*k)-1),w=Math.min(sheet.width-x,Math.ceil(f[3]*k)+3),h=Math.min(sheet.height-y,Math.ceil(f[4]*k)+3);
        cuts.set(key,{x,y,image:await createImageBitmap(sheet,x,y,w,h)});
      }
    }finally{sheet.close();}
    if(bitmaps.get(file)!==art){for(const cut of cuts.values())cut.image.close();return;}
    art.cuts=cuts;schedule();
  }
  function warm(file,decode,gfx){
    let art=bitmaps.get(file);
    if(!art){
      art={used:0};bitmaps.set(file,art);
      art.blob=typeof createImageBitmap==='function'?fetch('assets/native-monsters/'+file).then(r=>{if(!r.ok)throw Error(r.status);return r.blob();}):Promise.reject();
      art.blob.catch(()=>{art.failed=true;});
    }
    art.used=performance.now();
    if(decode&&!art.job)art.job=art.blob.then(blob=>cutArt(art,file,gfx,blob)).catch(()=>{art.failed=true;});
    return art;
  }
  function releaseArt(files){ // 等變身動作與殘影播完再釋放
    if(files.length)setTimeout(()=>{for(const file of files){const art=bitmaps.get(file);if(!art||mobs.some(mob=>mob.lastDrawn?.file===file))continue;bitmaps.delete(file);for(const cut of art.cuts?.values()||[])cut.image.close();}},4000);
  }
  function loadSheet(file){
    if(sheets.has(file))return touch(sheets.get(file));
    const image=new Image();
    image.decoding='async';
    const ready=()=>decodedSheets.add(image);
    image.onload=()=>{if(image.decode)image.decode().then(ready,ready);else ready();};
    sheets.set(file,touch(image));
    if(/^mythic-pet-hd-/.test(file))image.onerror=()=>MythicPets.useOriginalArt(file);
    const src=(typeof nativeMonsterFiles!=='undefined'&&nativeMonsterFiles.has(file)?'assets/native-monsters/':'assets/island-monsters-v2/')+file+(/^monster-(layer|death)-1820-/.test(file)?'?v=screen-body2':/^dungeon-mob-(?:1321|1571)-\d+\.png$/.test(file)?'?v=ivory-alpha1':/^dungeon-mob-2975-\d+\.png$/.test(file)?'?v=dream-ghost-body1':/^dungeon-mob-(?:2727|2752|297[2-5])-\d+\.png$/.test(file)?'?v=dream-glow1':'');
    if(file!=='island-mob-1820-0.webp'&&!/^dungeon-mob-(?:1791|2738|2741|2747|2749|4017|4024|4025|4028|4029|4030)-\d+\.png$/.test(file)){
      image.src=src;
      return image;
    }
    // 不死鳥、精靈與火炎蛋的黑底發光圖集，先轉成透明圖層再繪入怪物畫布。
    const source=new Image();
    source.onload=()=>{
      const canvas=document.createElement('canvas');
      canvas.width=source.naturalWidth;canvas.height=source.naturalHeight;
      const context=canvas.getContext('2d',{willReadFrequently:true});
      context.drawImage(source,0,0);
      const frame=context.getImageData(0,0,canvas.width,canvas.height),pixels=frame.data;
      for(let i=0;i<pixels.length;i+=4){
        if(!pixels[i+3])continue;
        const level=Math.max(pixels[i],pixels[i+1],pixels[i+2]);
        if(level<=24){pixels[i+3]=0;continue;}
        pixels[i+3]*=(level-24)/231;
        for(let channel=0;channel<3;channel++)pixels[i+channel]*=255/level;
      }
      context.putImageData(frame,0,0);
      canvas.toBlob(blob=>{
        if(!blob)return;
        const url=URL.createObjectURL(blob);
        image.onload=()=>{URL.revokeObjectURL(url);ready();};
        image.src=url;
      },'image/png');
    };
    source.src=src;
    return image;
  }
  function usable(spawn,x,y){
    // 假人（data/fake-players.js）可以走進安全區，但和一般怪物一樣不能走進牆／障礙格（阻擋旗標 128）
    if(spawn.bot){const c=tile(x,y);return !!c&&!(c&128)&&steps.some(([dx,dy])=>canTraverse(x,y,dx,dy));}
    if(spawn.resident)return !!WorldMaps.cell(spawn.mapId||0,x,y)&&steps.some(([dx,dy])=>canTraverse(x,y,dx,dy));
    const cell=tile(x,y);
    return !!cell&&!(cell&128)&&(spawn.petPreview||town(spawn.npc.gfx)||!WorldMaps.monsterSafe(spawn.mapId||0,x,y))
      &&steps.some(([dx,dy])=>canTraverse(x,y,dx,dy));
  }
  const dreamIslandLevels = Object.freeze([6, 70]);
  const dreamIslandBossLevels = Object.freeze([70, 70]);
  function dreamIslandLevelRange(mapId, boss) {
    if (mapId === 303) return boss ? dreamIslandBossLevels : dreamIslandLevels;
  }
  function dreamIslandHpAtLevel(baseHp, level) {
    return baseHp + (level - dreamIslandLevels[0]) * 10;
  }
  function rollDreamIslandLevel(spawn) {
    if (spawn.resident || spawn.bot || spawn.ally || spawn.quest || spawn.npc.kind !== 'L1Monster') return spawn;
    const range = dreamIslandLevelRange(spawn.mapId, spawn.boss);
    if (!range) return spawn;
    const [min, max] = range;
    const level = min === max ? min : min + Math.floor(Math.random() * (max - min + 1));
    const npc = {...spawn.npc, level};
    if (!spawn.boss) {
      npc.dreamIslandBaseHp ??= npc.hp;
      npc.hp = dreamIslandHpAtLevel(npc.dreamIslandBaseHp, level);
      npc.dreamIslandMagicMultiplier = 1 + (level - min) / (max - min);
    }
    return {...spawn, npc};
  }
  function addMob(spawn, region, x, y, random, pack = null) {
    spawn = rollDreamIslandLevel(spawn);
    if(spawn.npcId===45844&&!spawn.npc.mp)spawn={...spawn,npc:{...spawn.npc,mp:100}};
    const mob = {spawn,region,x,y,homeX:x,homeY:y,hp:Math.max(1,spawn.npc.hp),heading:spawn.heading%8,
      rest:500+random()*2200,phase:random()*1800,step:null,pack};
    mob.lastRegen=movementTime();mobs.push(mob);
    IslandNpcAi.reset(mob);
    if(spawn.adenPair)AdenCastleBosses.restore(mob,bossTimer(spawn),Date.now(),movementTime());
    else if(spawn.boss){const left=bossTimer(spawn)-Date.now();if(left>0){mob.hp=0;mob.respawnAt=movementTime()+left;mob.death=null;}}
    return mob;
  }
  // 2026-11-22 BOSS（spawnlist_boss，spawn.boss）：死亡時間存 localStorage，重新整理或重進遊戲不會提早重生。
  const BOSS_KEY='lineage-web-boss-respawn-v1';
  function bossTimers(){try{return JSON.parse(localStorage.getItem(BOSS_KEY)||'{}')||{};}catch{return {};}}
  function timerKey(spawn){return (spawn.mapId||0)+':'+(spawn.adenPair||spawn.spawnId);}
  function bossTimer(spawn){return bossTimers()[timerKey(spawn)]||0;}
  function saveBossTimer(spawn,until){try{const all=bossTimers(),now=Date.now();for(const k of Object.keys(all))if(all[k]<=now)delete all[k];all[timerKey(spawn)]=until;localStorage.setItem(BOSS_KEY,JSON.stringify(all));}catch{}}
  // Temporary BOSS reinforcements never respawn, grant loot or leave usable corpses.
  const minionLooks={105037:1321,45199:1039,99083:2972,200165:146,56305:1762,107037:2975,45290:3415};
  function summonMinions(parent,k,now){
    const [id,min,max]=k.summon,base=islandMonsterTemplates[id];
    if(!base||!parent.hp||parent.spawn.arena)return; // 無限大賽不召喚只存在本機的怪
    const gfx=islandMonsterFrames[base.gfx]?base.gfx:minionLooks[id];
    if(!islandMonsterFrames[gfx])return;
    const npc={...base,gfx,attack:base.attack||1600,aggressive:true};
    const spawn={npc,npcId:id,mapId:parent.spawn.mapId,heading:0,respawn:[0,0],movement:12,minion:true};
    let left=Math.min(8-mobs.filter(m=>m.master===parent&&m.hp).length,min+Math.floor(Math.random()*(max-min+1)));
    for(let r=1;r<=3&&left>0;r++)for(const [dx,dy] of steps){
      const x=parent.x+r*dx,y=parent.y+r*dy;
      if(!left||x===worldX&&y===worldY||!usable(spawn,x,y)||!IslandCombat.clearShot(parent.x,parent.y,x,y)||IslandMonsters.occupied(x,y))continue;
      const child=addMob(spawn,parent.region,x,y,Math.random);
      activeMinions.add(child);child.master=parent;child.expires=now+60000;child.alert=true;
      occupancyTick=-1;left--;
    }
  }
  const activeMinions=new Set();
  function pruneMinions(now){
    for(const m of activeMinions){
      if(m.hp&&m.master.hp&&now<m.expires)continue;
      if(selected===m)selected=null;
      activeMinions.delete(m);
      const i=mobs.indexOf(m);m.hp=0;if(i>=0)mobs.splice(i,1);occupancyTick=-1;
    }
  }
  function spawnPack(spawn, region, x, y, random, index=0) {
    const group = islandMonsterGroups[spawn.group];
    const pack = group ? {members:[],group} : null;
    const leader = addMob(spawn,region,x,y,random,pack);
    if (!pack) return;
    pack.leader = leader;
    // 魔族神殿各隊輪流使用奇偶位置的隨從，保留所有怪物種類。
    let members=group.members;
    if(spawn.mapId===410&&!spawn.boss&&(spawn.group===70||spawn.group===71)){
      members=members.filter((_,i)=>i%2===index%2);
    }
    for (const [id,count] of members) {
      const npc = islandMonsterTemplates[id];
      if (!npc || !islandMonsterFrames[npc.gfx]) continue;
      const member = {...spawn,npcId:id,npc};
      for (let i=0;i<count;i++) {
        const spot = steps.map(([dx,dy])=>[x+dx,y+dy]).find(([tx,ty])=>!taken.has(tx+','+ty)&&usable(member,tx,ty));
        const [tx,ty] = spot || [x,y];
        if (spot) taken.add(tx+','+ty);
        pack.members.push(addMob(member,region,tx,ty,random,pack));
      }
    }
  }
  // Keep village landmarks and service NPCs visible. Other residents remain in the source data.
  // 製作改在玩家身上的「製作」清單（CraftingWindow），只負責製作的 NPC 不放進地圖（使用者 2026-11-15）：有製作配方、沒有商品、不是傳送師。
  let craftOnlyNpcs=null;
  function craftOnly(id){
    if(!craftOnlyNpcs){const shops=typeof NATIVE_NPC_DIALOGS!=='undefined'?NATIVE_NPC_DIALOGS.shops:null;const set=new Set(dbActiveSettings.system_item_blend.rows.map(row=>row[1]).filter(npcId=>!shops?.[npcId]?.length&&!TELEPORTER_DATA.ids.includes(npcId)));if(!shops)return set.has(id);craftOnlyNpcs=set;}
    return craftOnlyNpcs.has(id);
  }
  const occupancy=new Set();let occupancyTick=-1;const populations=new Map(),incomingBots=new Map();let populationMap=null;
  function seedPopulation(){
  // These two DB positions belong to a different house layout. Match the supplied client indoor groups.
  const indoorServices={231:[33094,33385],262:[33097,33405]};
  for(const source of islandMonsterSpawns)if(!source.quest)seedSpawn(source,indoorServices);
  }
  // 單筆生怪；等級任務怪（spawn.quest）不在進地圖時生，由 LevelQuests 呼叫 addQuestSpawns 加入。
  function seedSpawn(source,indoorServices={}){{
    const corrected=source.resident&&source.mapId===4&&indoorServices[source.spawnId];
    const spawn=corrected?{...source,point:corrected,sourcePoint:source.point}:source;
    if((spawn.mapId||0)!==(window.activeMapId||0))return;
    // 商店村傳送師（50027）的所有出生點停止生成。
    if([50027,70089].includes(spawn.npcId))return;
    if(spawn.resident&&craftOnly(spawn.npcId))return;
    if(!islandMonsterFrames[spawn.npc.gfx])return;
    let seed=spawn.spawnId>>>0;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const [px,py]=spawn.point;
    const [rx,ry]=spawn.random;
    const region=spawn.bounds[2] ? spawn.bounds : [px-(spawn.resident?rx:Math.max(1,rx)),py-(spawn.resident?ry:Math.max(1,ry)),px+(spawn.resident?rx:Math.max(1,rx)),py+(spawn.resident?ry:Math.max(1,ry))];
    // Scale each wild spawn row for local play. spawnPack still adds its full group.
    const count=spawn.count;
    for(let i=0;i<count;i++){
      // Fixed service NPCs use the DB point even on indoor or occupied cells.
      if(spawn.resident&&rx===0&&ry===0&&!spawn.bounds[2]){taken.add(px+","+py);spawnPack(spawn,region,px,py,random);continue;}
      for(let attempt=0;attempt<120;attempt++){
        const fixed=i===0&&attempt===0&&within(region,px,py);
        const x=fixed?px:region[0]+Math.floor(random()*(region[2]-region[0]+1));
        const y=fixed?py:region[1]+Math.floor(random()*(region[3]-region[1]+1));
        const spot=x+','+y;
        if(taken.has(spot)||!usable(spawn,x,y))continue;
        taken.add(spot);
        spawnPack(spawn,region,x,y,random,i);
        break;
      }
    }
  }
  }
  function ensurePopulation(){const id=window.activeMapId||0;if(id===populationMap)return;if(populationMap!==null)populations.set(populationMap,mobs.splice(0).filter(m=>!m.spawn.ally));populationMap=id;occupancyTick=-1;taken.clear();selected=null;support=null;const previous=populations.get(id);activeMinions.clear();if(previous){mobs.push(...previous);for(const m of previous)if(m.master)activeMinions.add(m);}else seedPopulation();const incoming=incomingBots.get(id);if(incoming){for(const mob of incoming)if(!mobs.includes(mob))mobs.push(mob);incomingBots.delete(id);}}
  function transferBot(mob,mapId,x,y){
    if(!mob?.spawn.bot)return false;ensurePopulation();
    for(const list of [mobs,...populations.values(),...incomingBots.values()]){const index=list.indexOf(mob);if(index>=0)list.splice(index,1);}
    if(selected===mob)selected=null;
    mob.spawn.mapId=mapId;mob.x=mob.homeX=x;mob.y=mob.homeY=y;mob.step=null;mob.action=null;mob.fp.route=null;mob.fp.goal=null;mob.fp.target=null;occupancyTick=-1;
    if(mapId===populationMap)mobs.push(mob);
    else if(populations.has(mapId))populations.get(mapId).push(mob);
    else{if(!incomingBots.has(mapId))incomingBots.set(mapId,[]);incomingBots.get(mapId).push(mob);}
    return true;
  }
  function startStep(mob, heading, now) {
    if(window.ClassBuffs?.rooted?.(mob)||now<(mob.ready||0))return false;
    const [dx,dy] = steps[heading], x = mob.x+dx, y = mob.y+dy;
    const frames = islandMonsterFrames[mob.spawn.npc.gfx]['d'+heading+'/walk'];
    if (!frames || x===worldX&&y===worldY || !usable(mob.spawn,x,y) || !canTraverse(mob.x,mob.y,dx,dy)) return false;
    if(mob.spawn.arena&&window.ArenaBattle?.taken(mob,x,y))return false; // 場內怪物不重疊
    // 先備妥整段走路影格，避免走到一半仍用上一張圖配上下一張的位移。
    if(mob.spawn.bot){
      let ready=true;
      for(const frame of frames){const sheet=loadSheet(frame[0]);if(!decodedSheets.has(sheet))ready=false;}
      if(!ready){mob.fp.waitingForWalk=true;return false;}
      mob.fp.waitingForWalk=false;
    }
    const speed=mob.spawn.bot?(window.FakePlayers?.partySpeedFactor?.(mob,now)??1):((mob.spawn.ally&&window.ClassBuffs?.allyHasted?.(mob,now)||mob.petHasteUntil>now)?.755:1);
    const duration = (mob.spawn.npc.walk || frames.reduce((sum,frame)=>sum+frame[5],0))*(window.ClassBuffs?.slowed?.(mob)?1.33:1)*speed;
    mob.heading = heading;
    mob.step = {x,y,start:now,end:now+duration,speed};
    return true;
  }
  function stepToward(mob, tx, ty, now) {
    // 與真人點地走路使用相同尋路，保留路線，避免牆角來回轉向。
    if((mob.spawn.bot||mob.spawn.arena)&&typeof findWalkingPath==='function'){ // 競技場怪物也用尋路，才能繞過場中石碑
      const f=mob.fp||(mob.nav??={}),key=tx+','+ty;
      if(f.routeKey!==key){f.route=null;f.routeKey=key;f.routeRetry=0;}
      if(!f.route?.length){
        if(now<(f.routeRetry||0))return false;
        f.route=findWalkingPath(mob.x,mob.y,tx,ty,{maxNodes:384});
        if(!f.route?.length){f.routeRetry=now+(mob.spawn.arena?500:1500);return false;}
      }
      const next=f.route[0],heading=steps.findIndex(([dx,dy])=>mob.x+dx===next[0]&&mob.y+dy===next[1]);
      if(heading>=0&&startStep(mob,heading,now)){f.route.shift();return true;}
      if(f.waitingForWalk)return true; // 圖片準備期間保留目的地及路線。
      if(mob.spawn.arena&&heading>=0&&window.ArenaBattle?.detours(mob,tx,ty,steps).some(way=>startStep(mob,way,now))){f.route=null;return true;}
      f.route=null;f.routeRetry=now+350;return false;
    }
    const distance = (x,y)=>Math.hypot(x-tx,y-ty);
    const options = steps.map(([dx,dy],heading)=>({heading,dist:distance(mob.x+dx,mob.y+dy)}))
      .filter(option=>option.dist<distance(mob.x,mob.y))
      .sort((a,b)=>a.dist-b.dist);
    return options.some(({heading})=>startStep(mob,heading,now));
  }
  // 無限大賽的怪物一律經過同步，畫面重畫與背景更新都走這裡
  function advance(mob,now){if(mob.spawn.arena)window.ArenaBattle?.advance(mob,now,advanceMob);else advanceMob(mob,now);}
  function advanceMob(mob,now){
    if(mob.spawn.peer)return; // 競技場真人：位置由同步決定
    const regen=mob.spawn.npc.regeneration;if(regen&&mob.hp>0){const last=mob.regenTimes??={hp:now,mp:now};for(const key of ['hp','mp']){const ms=regen[key+'Ms'];if(ms>0&&regen[key]>0&&now-last[key]>=ms){const ticks=Math.floor((now-last[key])/ms);last[key]+=ticks*ms;mob[key]=Math.min(mob.spawn.npc[key],(mob[key]||0)+ticks*regen[key]);}}}

    let stepEnd=0;
    if(mob.step&&now>=mob.step.end){
      stepEnd=mob.step.end;mob.x=mob.step.x;mob.y=mob.step.y;mob.step=null;
      mob.rest=now+1400+Math.random()*2300;
    }
    // 假人連續走路：下一步從上一步結束的時間點接著算，不會每格停一下
    // 2026-11-19 手機 lag：假玩家的 AI 原本每一格畫面（60 次/秒）都重算，佔畫怪物層約四成；改成每 0.1 秒想一次，剛走完一格時立刻接下一步（走路不會頓）。
    if(mob.spawn.bot){if(!stepEnd&&now<(mob.fpThinkAt||0))return;mob.fpThinkAt=now+100;window.FakePlayers?.update(mob,stepEnd&&now-stepEnd<250?stepEnd:now,stepToward);return;}
    if(mob.spawn.ally){window.Summons?.update(mob,now,stepToward);return;}    if(!mob.spawn.decoration&&IslandNpcAi.update(mob,now,mobs,steps,stepToward))return;
    // 消氣的常駐 NPC（被強制攻擊追出去的警衛）走回原位
    if(mob.spawn.resident){if(!mob.step&&now>=mob.rest&&(mob.x!==mob.homeX||mob.y!==mob.homeY)&&!stepToward(mob,mob.homeX,mob.homeY,now))mob.rest=now+1000;return;}
    if(mob.step||now<mob.rest)return;
    const leader=mob.pack?.leader;
    const home=leader&&leader!==mob&&leader.hp?[leader.x,leader.y]:[mob.homeX,mob.homeY];
    if(Math.max(Math.abs(mob.x-home[0]),Math.abs(mob.y-home[1]))>3){
      if(!stepToward(mob,...home,now))mob.rest=now+1000;
      return;
    }
    const clips=islandMonsterFrames[mob.spawn.npc.gfx];
    if(!mob.step&&now>=mob.rest&&clips['d'+mob.heading+'/walk']){
      const first=Math.floor(Math.random()*steps.length);
      for(let i=0;i<steps.length;i++){
        const heading=(first+i)%steps.length,[dx,dy]=steps[heading],x=mob.x+dx,y=mob.y+dy;
        if(!within(mob.region,x,y)||Math.max(Math.abs(x-mob.homeX),Math.abs(y-mob.homeY))>3
           ||x===worldX&&y===worldY||!usable(mob.spawn,x,y)||!canTraverse(mob.x,mob.y,dx,dy))continue;
        if(startStep(mob,heading,now))break;
      }
      if(!mob.step)mob.rest=now+1600;
    }
  }
  function spriteFrame(mob,now,phase){
    const clips=islandMonsterFrames[mob.spawn.npc.gfx];let prefix='d'+mob.heading+'/';
    if(mob.frontUntil>now&&mob.hp&&!mob.step&&!(mob.action&&now<mob.action.end))prefix=mob.heading>0&&mob.heading<5?'d1/':'d5/'; // 變身演完前維持正面
    if(mob.death&&!mob.hp){
      const frames=clips[prefix+'death']||clips['d0/death'];
      if(frames){let elapsed=Math.max(0,now-mob.death.start),index=0;while(index<frames.length-1&&elapsed>=frames[index][5])elapsed-=frames[index++][5];return [now>=mob.death.end?(frames.findLast(f=>f[3]>1&&f[4]>1)||frames[index]):frames[index],[0,0]];}
    }
    const action=mob.action&&now<mob.action.end?mob.action:null;
    const flight=clips[prefix+'fly'];
    if(flight&&(mob.step||!action)){
      const beat=((now+mob.phase)/(flight.length*flight[0][5]))%1;
      return [flight[Math.floor(beat*flight.length)],[0,0]];
    }
    const frames=clips[prefix+(mob.step?'walk':action?.clip||'idle')]||
      (action&&clips[prefix+'attack'])||clips[prefix+'idle']||clips['d0/idle'];
    const total=frames.reduce((sum,frame)=>sum+frame[5],0);
    // 功夫聖誕老人的走路是 16 格（左右各一步）：走兩格地圖播完一輪，不會小碎步
    const film=mob.step&&frames.length===16&&frames[0][0].startsWith('kungfu-santa-');
    if(film&&mob.strideStep!==mob.step){mob.strideStep=mob.step;mob.stride=mob.stride?0:1;}
    let time=film?(mob.stride+Math.min(.999,phase))*total/2:mob.step?Math.min(.999,phase)*total:action?
      Math.max(0,Math.min(.999,(now-action.start)/(action.end-action.start)))*total:(now+mob.phase)%total,index=0;
    while(index<frames.length-1&&time>=frames[index][5])time-=frames[index++][5];
    // 人物 PNG 內含位移，必須沿用真人的影格與位移抵消，否則每格會滑回原點。
    if(mob.spawn.bot&&mob.step&&mob.fp.look.avatar){
      const look=mob.fp.look,data=window.CHARACTER_ACTION_ASSETS.avatars[look.avatar];
      // Oil Parasol uses a foot-anchored atlas, not directional character PNGs.
      if(!data)return [frames[index],[0,0]];
      const heading=directions[mob.heading],clip=look.weapon+'_walk',count=data.directions[heading][clip];
      const speed=mob.step.speed||1;
      const frame=look.walkProfile?walkFrameIndex((now-mob.step.start)/speed,(mob.step.end-mob.step.start)/speed,count,look.walkProfile):data.timelines[clip].frames[index].frame;
      const selected=frames.find(f=>f[0].endsWith('_'+frame+'.png'))||frames[index];
      const correction=characterWalkCorrection({clip,frame},data,heading);
      return [selected,[-correction.x,-correction.y]];
    }
    const correction=mob.step&&!film?MonsterActions.walkOffset(frames,directions[mob.heading],index):[0,0];
    return [frames[index],correction];
  }
  // 2026-11-19 手機 lag：原本每格畫面都把整張地圖的怪（說話之島約 1700 隻）掃一遍；改成每 0.25 秒挑出畫面範圍內（含外圍）的怪，
  //  每格只掃這份名單。人物走超過 4 格、地圖或怪物數量改變、視野變大時立刻重挑；隱藏中的假人照舊每格處理（等牠回來）。
  let candList=[],candAt=0,candR=0,candLen=-1,candMap=-1,candX=0,candY=0;
  function drawCandidates(view){
    const zoom=view.zoom||1,R=Math.ceil(((view.width/2+120)/24+(view.height+160)/12)/zoom/2)+4,map=window.activeMapId||0,t=performance.now();
    if(t<candAt&&candMap===map&&candLen===mobs.length&&R<=candR&&Math.max(Math.abs(worldX-candX),Math.abs(worldY-candY))<=4)return candList;
    candAt=t+250;candMap=map;candLen=mobs.length;candR=R+6;candX=worldX;candY=worldY;
    const near=(x,y)=>Math.max(Math.abs(worldX-x),Math.abs(worldY-y))<=candR+4;
    candList=mobs.filter(m=>(m.spawn.mapId||0)===map&&(m.spawn.bot&&m.fp?.hidden||near(m.x,m.y)||near(m.homeX,m.homeY)||m.step&&near(m.step.x,m.step.y)));
    return candList;
  }
  function respawnMob(mob){
    mob.hp=mob.spawn.npc.hp;mob.x=mob.homeX;mob.y=mob.homeY;
    IslandNpcAi.reset(mob);mob.reward=null;mob.death=null;
  }
  // A scheduled scene repaint and the idle animation loop can share one display frame.
  let paintedAt,paintedView;
  function draw(view,now){
    const stamp=globalThis.document?.timeline?.currentTime;
    if(stamp!=null&&paintedAt===stamp&&paintedView===view)return;
    paintedAt=stamp;paintedView=view;
    ensurePopulation();pruneMinions(now);
    const playing=window.gameFlowState==='playing'&&sceneStarted;
    surface.hidden=!playing;
    window.GiranNoticeBoard?.draw(view,playing);
    hitboxes=[];
    stallMarkers=[];
    IslandNpcAi.playerActive();
    IslandNpcAi.updateRevive();
    if(!playing){selected=null;effects.length=0;return;}
    if(!view.width||!view.height)return;
    const dpr=(window.renderDpr||Math.min(devicePixelRatio||1,2)),w=Math.round(view.width*dpr),h=Math.round(view.height*dpr);
    if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
    pen.setTransform(dpr,0,0,dpr,0,0);
    pen.clearRect(0,0,view.width,view.height);
    pen.imageSmoothingEnabled=false;
    const scale=characterRenderScale();
    drawIllusionCubes(view,now,scale);
    const visible=[];
    for(const mob of drawCandidates(view)){
      if((mob.spawn.mapId||0)!==(window.activeMapId||0))continue;
      if(mob.spawn.bot&&mob.fp?.hidden){advance(mob,now);continue;}
      if(!mob.hp){
        if(now<mob.respawnAt){
          if(mob.death&&now<mob.death.until){const [px,py]=project(mob.death.x,mob.death.y);visible.push([mob,px*view.zoom+view.ox,py*view.zoom+view.oy,0]);}
          continue;
        }
        if(mob.spawn.adenPair)AdenCastleBosses.revive(mobs,respawnMob);
        else respawnMob(mob);
      }
      if(mob.spawn.peer){const at=window.NearbyPlayers?.where(mob.spawn.peer,view);if(at)visible.push([mob,at[0],at[1],0]);continue;}
      const nearby=Math.max(Math.abs(worldX-mob.x),Math.abs(worldY-mob.y))<=22;
      if(nearby)advance(mob,now);
      const [px,py]=project(mob.x,mob.y),sx=px*view.zoom+view.ox,sy=py*view.zoom+view.oy;
      if(sx<-120||sx>view.width+120||sy<-120||sy>view.height+160)continue;
      if(!nearby)advance(mob,now);
      const phase=mob.step?Math.max(0,Math.min(1,(now-mob.step.start)/(mob.step.end-mob.step.start))):0;
      const [x,y]=mob.step?project(mob.x+(mob.step.x-mob.x)*phase,mob.y+(mob.step.y-mob.y)*phase):project(mob.x,mob.y);
      visible.push([mob,x*view.zoom+view.ox,y*view.zoom+view.oy,phase]);
    }
    for(const [mob,x,y,phase] of visible.sort((a,b)=>a[2]-b[2])){
      if(mob.spawn.peer){drawPeer(mob,x,y,scale,now);continue;}
      let [[file,fx,fy,sw,sh,,sx,sy,,hd],[cx,cy]]=spriteFrame(mob,now,phase); // hd＝[圖集倍率, 是否左右鏡射]（功夫聖誕老人戰鬥型態）
      // 變身前段先留住舊造型蓄氣，強光中再換成新造型
      const morph=mob.morph&&now<mob.morph.end&&mob.hp?mob.morph:null;
      const art=hd?warm(file,true,mob.spawn.npc.gfx):null;
      let cut=art?.cuts?.get(sx+','+sy),sheet=art&&!art.failed?cut?.image:loadSheet(file);
      if(!sheet||morph?.from&&now<morph.swap||!cut&&(!sheet.complete||!sheet.naturalWidth||!decodedSheets.has(sheet))){if(!mob.lastDrawn)continue;({file,sheet,cut,fx,fy,sw,sh,sx,sy,cx,cy,hd}=mob.lastDrawn);}
      else mob.lastDrawn={file,sheet,cut,fx,fy,sw,sh,sx,sy,cx,cy,hd};
      const density=hd?hd[0]:mob.spawn.petPreview?MythicPets.density(file):1;
      const spriteScale=scale*(mob.spawn.shadow?window.OilParasolAppearance.renderScale:mob.fp?.look?.renderScale??1);
      const flight=mob.hp&&mob.spawn.petPreview&&islandMonsterFrames[mob.spawn.npc.gfx]['d'+mob.heading+'/fly'];
      let lift=0;
      if(flight){
        const beat=(now+mob.phase)*2*Math.PI/(flight.length*flight[0][5]);
        lift=(17-3*Math.cos(beat-.65))*spriteScale;
        pen.save();
        pen.fillStyle='rgba(22,14,5,.32)';
        pen.beginPath();pen.ellipse(x,y,14*spriteScale,4*spriteScale,0,0,2*Math.PI);pen.fill();
        pen.restore();
      }
      const left=x+(fx-cx)*spriteScale,top=y+(fy-cy)*spriteScale-lift;
      const width=sw*spriteScale,height=sh*spriteScale;
      if(mob.hp&&!mob.spawn.decoration)hitboxes.push({mob,left,top,width,height,sheet,sx:sx||0,sy:sy||0,sw,sh});
      if(mob===support&&mob.hp){
        pen.beginPath();pen.ellipse(x,y,Math.max(14,width*.4),7,0,0,Math.PI*2);
        pen.strokeStyle='#6fe3a0';pen.lineWidth=2;pen.stroke();
      }
      if(mob===selected){
        pen.beginPath();pen.ellipse(x,y,Math.max(12,width*.36),6,0,0,Math.PI*2);
        pen.strokeStyle='#f0bc65';pen.lineWidth=2;pen.stroke();
      }
      if(mob.spawn.shadow){pen.save();pen.globalAlpha=.66;pen.filter='grayscale(1) sepia(1) hue-rotate(190deg) saturate(2)';}
      let strikeX=0,strikeY=0;
      if(mob.spawn.petPreview&&mob.action?.clip==='attack'&&now<mob.action.end){
        const progress=Math.max(0,(now-mob.action.start)/(mob.action.end-mob.action.start));
        const distance=progress<.35?-4*Math.sin(progress/.35*Math.PI):12*Math.sin((progress-.35)/.65*Math.PI);
        const [dx,dy]=steps[mob.heading],[px,py]=project(mob.x+dx,mob.y+dy),[ox,oy]=project(mob.x,mob.y);
        const length=Math.hypot(px-ox,py-oy)||1;
        strikeX=(px-ox)/length*distance*spriteScale;
        strikeY=(py-oy)/length*distance*spriteScale;
      }
      if(density>1){ // 商城寵物 2 倍圖集：平滑縮放才不會出現鋸齒
        pen.imageSmoothingEnabled=true;pen.imageSmoothingQuality='high';
        if(hd?.[1]){pen.save();pen.translate(2*left+width,0);pen.scale(-1,1);}
        pen.drawImage(sheet,sx*density-(cut?.x||0),sy*density-(cut?.y||0),sw*density,sh*density,left+strikeX,top+strikeY,width,height);
        if(hd?.[1])pen.restore();
        pen.imageSmoothingEnabled=false;
      }else pen.drawImage(sheet,sx,sy,sw,sh,left+strikeX,top+strikeY,width,height); // 紅名只有名字紅色，身體不染色（使用者 2026-11-14）
      if(mob.spawn.shadow)pen.restore();
      if(morph)window.SantaKi?.morph(pen,morph,now,x,y,width,height);
      if(mob.spawn.petPreview&&mob.action?.clip==='cast'&&now<mob.action.end){
        const [tx,ty]=project(mob.action.target.x,mob.action.target.y);
        MythicPets.paintCast(pen,mob.action,now,x,y-lift,tx*view.zoom+view.ox,ty*view.zoom+view.oy,spriteScale);
      }
      const impactAge=now-(mob.petImpactAt??-Infinity);
      if(impactAge>=0&&impactAge<240){
        const radius=(8+impactAge/18)*spriteScale,centerY=y-Math.min(23,height*.4);
        pen.save();
        pen.globalAlpha=1-impactAge/240;
        pen.strokeStyle='#ffdc96';pen.lineWidth=Math.max(1,2.5*spriteScale);
        pen.beginPath();
        pen.moveTo(x-radius,centerY+radius*.48);pen.lineTo(x+radius,centerY-radius*.48);
        pen.moveTo(x-radius*.55,centerY-radius*.62);pen.lineTo(x+radius*.55,centerY+radius*.62);
        pen.stroke();pen.restore();
      }
      const vx=mob.death&&!mob.hp?mob.death.x:mob.step?mob.x+(mob.step.x-mob.x)*phase:mob.x,vy=mob.death&&!mob.hp?mob.death.y:mob.step?mob.y+(mob.step.y-mob.y)*phase:mob.y;window.NativeWorld?.paintEntity(pen,view,vx,vy,{left,top,width,height});
      mob.screenHead=[left+width/2,top,now];
      if(!mob.hp||mob.spawn.decoration)continue; // 屍體不顯示名牌、血條，也不能被點選。
      if(now<Math.max(mob.magicCriticalUntil||0,mob.weaponStrikeUntil||0)){pen.save();pen.font='bold 13px sans-serif';pen.textAlign='center';pen.lineWidth=3;pen.strokeStyle='#181818';pen.fillStyle='#ffd05c';const label=now<(mob.weaponStrikeUntil||0)?mob.weaponStrike:'CRITICAL';pen.strokeText(label,left+width/2,top-38);pen.fillText(label,left+width/2,top-38);pen.restore();}
      if(now<(mob.rangedMissUntil||0)){pen.save();pen.font='bold 13px sans-serif';pen.textAlign='center';pen.lineWidth=3;pen.strokeStyle='#181818';pen.fillStyle='#eee5ca';pen.strokeText('MISS',left+width/2,top-38);pen.fillText('MISS',left+width/2,top-38);pen.restore();}
      if(mob===support&&mob!==selected){
        const meter=Math.max(42,Math.min(84,width)),max=Number(mob.spawn.npc.hp)||1;
        pen.fillStyle='#17241b';pen.fillRect(left+(width-meter)/2-1,top-21,meter+2,7);
        pen.fillStyle='#3fae62';pen.fillRect(left+(width-meter)/2,top-20,meter*Math.min(1,mob.hp/max),5);
        pen.font='10px sans-serif';pen.textAlign='center';pen.fillStyle='#e6ffe9';
        pen.fillText(mob.hp+' / '+max,left+width/2,top-23);
      }
      if(mob===selected){
        const meter=Math.max(42,Math.min(84,width));
        pen.fillStyle='#241b17';pen.fillRect(left+(width-meter)/2-1,top-21,meter+2,7);
        pen.fillStyle='#b73834';pen.fillRect(left+(width-meter)/2,top-20,meter*mob.hp/mob.spawn.npc.hp,5);
        pen.font='10px sans-serif';pen.textAlign='center';pen.fillStyle='#fff2dd';
        pen.fillText(mob.hp+' / '+mob.spawn.npc.hp,left+width/2,top-23);
      }
      pen.font='12px sans-serif';
      pen.textAlign='center';
      pen.lineWidth=3;
      pen.strokeStyle='#171510';
      pen.fillStyle=town(mob.spawn.npc.gfx)?'#ebdcb6':'#ffdd9a';
      const name=(mob.petLabel||mob.spawn.npc.name.replace('^',' · '))+(window.MonsterPetCollars?.eligiblePet(mob.spawn)?' 🥚':'');
      if(mob.spawn.bot){
        const labelTop=window.FakePlayers?.label(pen,mob,left+width/2,top-5,now);
        if(mob.fp?.stall&&Number.isFinite(labelTop)){
          stallMarkers.push({mob,x:left+width/2,y:labelTop-19});
        }
        continue;
      }
      pen.strokeText(name,left+width/2,top-5);
      pen.fillText(name,left+width/2,top-5);
    }
    window.FakePlayers?.drawShots(pen,view,now);
    for(const marker of stallMarkers){
      const {x,y}=marker;
      pen.save();
      pen.fillStyle='#2a2013';
      pen.strokeStyle='#e6bd65';
      pen.lineWidth=2;
      pen.beginPath();
      pen.roundRect(x-17,y-14,34,28,6);
      pen.fill();
      pen.stroke();
      pen.fillStyle='#ffe39d';
      pen.beginPath();
      pen.moveTo(x-8,y-3);
      pen.lineTo(x+8,y-3);
      pen.lineTo(x,y+6);
      pen.closePath();
      pen.fill();
      pen.restore();
    }
    drawKi(view,now,scale);
    for(let i=effects.length-1;i>=0;i--){
      const effect=effects[i];
      if(effect.failed||effect.owner&&effect.owner!==window.activeCharacterId||(effect.weaponMagic||effect.parasol||effect.ki)&&effect.map!==(window.activeMapId||0)){effects.splice(i,1);continue;}
      if(effect.waiting)continue;
      const elapsed=now-effect.start;
      if(elapsed>=effect.duration){effects.splice(i,1);continue;}
      if(effect.ki)continue;
      const followed=effect.follow==='player'?visualWorldPosition(now):effect.follow;
      if(followed?.fp?.hidden){effects.splice(i,1);continue;}
      const phase=followed?.step?Math.max(0,Math.min(1,(now-followed.step.start)/(followed.step.end-followed.step.start))):0;
      const [px,py]=project(followed?.step?followed.x+(followed.step.x-followed.x)*phase:followed?.x??effect.x,followed?.step?followed.y+(followed.step.y-followed.y)*phase:followed?.y??effect.y);
      if(effect.parasol){
        const [tx,ty]=effect.toward?project(effect.toward.x,effect.toward.y):[px+1,py];
        OilParasolEffects.draw(pen,effect,elapsed,px*view.zoom+view.ox,py*view.zoom+view.oy,scale,Math.atan2(ty-py,tx-px));
        continue;
      }
      if(effect.weaponMagic){drawWeaponMagic(pen,effect,elapsed,px*view.zoom+view.ox,py*view.zoom+view.oy,scale);continue;}
      if(effect.nativeScreen&&window.NpcEffectRenderer){NpcEffectRenderer.draw(pen,effect,elapsed,px*view.zoom+view.ox,py*view.zoom+view.oy,scale);continue;}
      let remaining=elapsed;
      const frame=effect.frames.find(f=>(remaining-=f[5])<0)||effect.frames.at(-1);
      const [file,fx,fy,sw,sh,,sx,sy]=frame;
      if(!file||!sw||!sh)continue;
      if(!sheets.has(file)){const img=new Image();img.decoding='async';img.onload=()=>{const ready=()=>decodedSheets.add(img);if(img.decode)img.decode().then(ready,ready);else ready()};img.src=(typeof nativeMonsterFiles!=='undefined'&&nativeMonsterFiles.has(file)?'assets/native-monsters/':'assets/island-monsters-v2/')+file;sheets.set(file,img);}
      const image=touch(sheets.get(file));
      if(image.complete&&image.naturalWidth&&decodedSheets.has(image)){pen.save();pen.globalCompositeOperation=effect.attribute===8?'screen':effect.attribute===128?'multiply':'source-over';pen.drawImage(image,sx||0,sy||0,sw,sh,px*view.zoom+view.ox+fx*scale,py*view.zoom+view.oy+fy*scale,sw*scale,sh*scale);pen.restore();}
    }
    // 傷害數字：怪物用這一幀畫的頭頂位置；玩家用目前位置往上約一個身高
    window.DamageNumbers?.draw(pen,now,(target,t)=>{if(target==='player'){const p=visualWorldPosition(t),[x,y]=project(p.x,p.y);return [x*view.zoom+view.ox,y*view.zoom+view.oy-62*scale];}const h=target?.screenHead;return h&&t-h[2]<200?h:null;});
  }
  // 競技場真人：人物由 nearby-players.js 畫，這裡只負責點選範圍、選取圈與血條
  function drawPeer(mob,x,y,scale,now){
    const width=40*scale,height=64*scale,left=x-width/2,top=y-height+4;
    hitboxes.push({mob,left,top,width,height});mob.screenHead=[x,top,now];
    if(now<(mob.rangedMissUntil||0)){pen.font='bold 13px sans-serif';pen.textAlign='center';pen.lineWidth=3;pen.strokeStyle='#181818';pen.fillStyle='#eee5ca';pen.strokeText('MISS',x,top-34);pen.fillText('MISS',x,top-34);}
    if(mob!==support&&mob!==selected)return;
    const heal=mob===support,max=Number(mob.spawn.npc.hp)||1,meter=56,bar=top-30;
    pen.beginPath();pen.ellipse(x,y,Math.max(14,width*.4),7,0,0,Math.PI*2);pen.strokeStyle=heal?'#6fe3a0':'#f0bc65';pen.lineWidth=2;pen.stroke();
    pen.fillStyle='#17241b';pen.fillRect(x-meter/2-1,bar-1,meter+2,7);pen.fillStyle=heal?'#3fae62':'#b73834';pen.fillRect(x-meter/2,bar,meter*Math.min(1,mob.hp/max),5);
    pen.font='10px sans-serif';pen.textAlign='center';pen.fillStyle='#fff2dd';pen.fillText(mob.hp+' / '+max,x,bar-4);
  }
  const illusionCubeColors={205:[255,119,60],210:[236,192,91],215:[155,146,255],220:[104,232,175]};
  function drawIllusionCubes(view,now,scale){
    for(const field of window.ClassBuffs?.visibleIllusionCubes(now)||[]){
      const [px,py]=project(field.x,field.y),[a]=project(field.x+field.r,field.y+field.r);
      const [,b]=project(field.x-field.r,field.y+field.r);
      const color=illusionCubeColors[field.id].join(','),rx=(a-px)*view.zoom,ry=(b-py)*view.zoom;
      const pulse=Math.max(0,1-Math.max(0,now-field.next+4000)/700);
      pen.save();pen.translate(px*view.zoom+view.ox,py*view.zoom+view.oy);
      pen.beginPath();pen.moveTo(0,-ry);pen.lineTo(rx,0);pen.lineTo(0,ry);pen.lineTo(-rx,0);pen.closePath();
      pen.fillStyle='rgba('+color+','+(.08+.08*pulse)+')';pen.fill();
      pen.strokeStyle='rgba('+color+','+(.65+.25*pulse)+')';pen.lineWidth=1.5;pen.stroke();
      pen.scale(scale,scale);pen.translate(0,-14);
      pen.beginPath();pen.moveTo(0,-13);pen.lineTo(12,-7);pen.lineTo(12,5);pen.lineTo(0,11);pen.lineTo(-12,5);pen.lineTo(-12,-7);pen.closePath();
      pen.fillStyle='rgba('+color+',.55)';pen.fill();pen.stroke();
      pen.beginPath();pen.moveTo(-12,-7);pen.lineTo(0,-1);pen.lineTo(12,-7);pen.moveTo(0,-1);pen.lineTo(0,11);pen.stroke();
      pen.restore();
    }
  }
  const weaponMagicColors={1:'#ffe38d',2:'#ff855b',4:'#a2e4ff',8:'#a8ffbd'};
  function playParasol(kind,x,y,now,{follow,toward}={}){
    const duration=window.OilParasolEffects?.duration(kind);
    if(!duration||!window.activeCharacterId)return;
    effects.push({parasol:kind,x,y,follow,toward,start:now,duration,owner:window.activeCharacterId,map:window.activeMapId||0});
  }
  // 功夫聖誕老人的龍拳／龜派氣功／元氣彈（santa-ki-effects.js）：從 BOSS 畫到目標，畫在人物上層
  function cancelKi(mob){for(let i=effects.length;i--;)if(effects[i].ki&&effects[i].mob===mob)effects.splice(i,1);} // 招式被變身中斷
  function playKi(kind,mob,tx,ty,now,cast){
    if(!window.SantaKi?.kinds.includes(kind)||!window.activeCharacterId)return;
    effects.push({ki:kind,mob,x:mob.x,y:mob.y,to:[tx,ty],heading:mob.heading,cast,start:now,duration:SantaKi.duration(cast),owner:window.activeCharacterId,map:window.activeMapId||0});
  }
  function drawKi(view,now,scale){
    for(const effect of effects)if(effect.ki&&now>=effect.start&&now<effect.start+effect.duration&&effect.map===(window.activeMapId||0)){
      const at=(x,y)=>{const [px,py]=project(x,y);return [px*view.zoom+view.ox,py*view.zoom+view.oy];};
      const [x,y]=at(effect.x,effect.y);if(!effect.view||effect.view[0]!==x||effect.view[1]!==y){effect.view=[x,y];effect.route=null;} // 鏡頭移動時重算路線
      SantaKi.draw(pen,effect,now-effect.start,x,y,...at(...effect.to),scale);
    }
  }
  function playWeaponMagic(x,y,now,{follow,element}={}){
    effects.push({weaponMagic:true,color:weaponMagicColors[element]||'#d6a3ff',x,y,follow,start:now,
      owner:window.activeCharacterId,map:window.activeMapId||0,duration:460});
  }
  function drawWeaponMagic(pen,effect,elapsed,x,y,scale){
    const t=Math.max(0,elapsed/effect.duration),radius=12+25*t;
    pen.save();
    pen.translate(x,y-21*scale);pen.scale(scale,scale);
    pen.globalAlpha=Math.max(0,1-t);pen.strokeStyle=effect.color;pen.lineWidth=2;
    pen.beginPath();pen.ellipse(0,8+8*t,radius,radius*.47,0,0,2*Math.PI);pen.stroke();
    pen.strokeStyle='#fff4ff';
    for(let i=0;i<5;i++){
      const angle=i*2*Math.PI/5+t,dx=Math.cos(angle),dy=Math.sin(angle);
      pen.beginPath();pen.moveTo(dx*(radius-7),dy*(radius-7));pen.lineTo(dx*(radius+6),dy*(radius+6));pen.stroke();
    }
    pen.restore();
  }
  function playEffect(gfx,x,y,now,options={}){
    const visited=options.visited||new Set();if(visited.has(gfx))return;visited.add(gfx);
    // 2026-11-20 有 8 方向的技能特效（光箭等，skill-effect-data.js）：沒指定方向就用玩家→目標的方向（天堂 heading 0＝北，順時針）
    if(options.heading===undefined&&(x!==worldX||y!==worldY)){const dx=Math.sign(x-worldX),dy=Math.sign(y-worldY);options={...options,heading:[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]].findIndex(([a,b])=>a===dx&&b===dy)};}
    const native=typeof NPC_EFFECT_DATA!=='undefined'&&NPC_EFFECT_DATA[gfx],frames=native?.directions['d'+(options.heading||0)+'/idle']||native?.directions['d0/idle']||islandMonsterFrames[gfx]?.['d0/idle'];
    if(frames){const effect={gfx,heading:options.heading||0,nativeScreen:native?.attribute===8,frames,attribute:native?.attribute||0,x,y,start:now,follow:options.follow,owner:window.activeCharacterId,duration:frames.reduce((sum,f)=>sum+f[5],0)};effects.push(effect);
      if(effect.nativeScreen&&window.NpcEffectRenderer?.preload){effect.waiting=true;NpcEffectRenderer.preload(gfx).then(ready=>{effect.failed=!ready;effect.waiting=false;effect.start=movementTime();schedule();});}
    }
    let played=!!frames;
    for(const child of native?.attribute===8?[]:native?.parts||[])if(playEffect(child,x,y,now,{...options,visited}))played=true;
    return played;
  }
  function selectAt({x,y}){
    let markerHit=null, closest=Infinity;
    for(const marker of stallMarkers){
      const dx=x-marker.x,dy=y-marker.y;
      if(!marker.mob.hp||!marker.mob.fp?.stall||
        (marker.mob.spawn.mapId||0)!==(window.activeMapId||0)||Math.abs(dx)>22||Math.abs(dy)>22)continue;
      const distance=dx*dx+dy*dy;
      if(distance<closest){markerHit=marker;closest=distance;}
    }
    if(markerHit){
      lastTap=null;
      window.FakePlayers?.openStall(markerHit.mob);
      return true;
    }
    // 沒開強制攻擊時，怪物優先於重疊的真人玩家，避免想打怪卻選到人
    const inside=box=>box.mob.fp?.stall?stallHit(box,x,y):x>=box.left-4&&x<=box.left+box.width+4&&y>=box.top-4&&y<=box.top+box.height+4;
    const hit=!window.ForceAttack?.on&&hitboxes.findLast(box=>!box.mob.spawn.peer&&inside(box))||hitboxes.findLast(inside);
    if(hit?.mob?.spawn.bot&&hit.mob.fp?.stall){lastTap=null;window.FakePlayers?.openStall(hit.mob);return true;}
    // 2026-11-20 點到友方（召喚物、寵物、隊友、不能攻擊的其他玩家）＝設為輔助目標：治癒／增益改放在對方身上，按 SELF 切回自己
    const friend=hit?.mob&&(hit.mob.spawn.ally||hit.mob.spawn.bot&&!window.FakePlayers?.canAttack(hit.mob))?hit.mob:null;
    if(friend){lastTap=null;setSupport(friend);return true;}
    const next=hit?.mob||null;
    // 強制攻擊開啟：點到的目標（含 NPC、守衛）直接攻擊。
    if(next&&window.ForceAttack?.on){lastTap=null;if(next!==selected){selected=next;redrawSoon();}return 'attack';}
    if(next?.spawn.resident){
      selected=null;
      lastTap=null;
      IslandNpcServices.open(next.spawn.npcId);
      return true;
    }
    const now=movementTime();
    if(next&&lastTap?.mob===next&&now-lastTap.time<=420){
      lastTap=null;return 'attack';
    }
    lastTap=next?{mob:next,time:now}:null;
    if(next!==selected){selected=next;redrawSoon();}
    return !!hit;
  }
  function nearest(range,eligible=()=>true){
    return mobs.filter(m=>(m.spawn.mapId||0)===(window.activeMapId||0)&&m.hp&&!m.spawn.decoration&&!m.spawn.resident&&!m.spawn.ally&&!m.spawn.bot&&!town(m.spawn.npc.gfx)&&Math.max(Math.abs(m.x-worldX),Math.abs(m.y-worldY))<=range&&eligible(m))
      .sort((a,b)=>Math.hypot(a.x-worldX,a.y-worldY)-Math.hypot(b.x-worldX,b.y-worldY))[0];
  }
  // 2026-11-19 iPhone 地監打怪每隔幾秒頓 70～100ms：打中／擊殺／換目標時原本「立刻」整層重畫怪物（含牆壁遮擋），
  //  同一格畫面內等於多畫 2～3 次。改成交給下一格畫面：沒在走時 monsterFrame 每格都會畫，走路中由場景排程一起畫。
  function visibleInViewport(mob){
    const rendered=getRenderedSceneView();
    // 背景掛機仍會移動，但瀏覽器可能暫停繪製，鏡頭需以目前人物位置推算。
    const view=document.hidden&&rendered?sceneViewAt(rendered.width,rendered.height):rendered;
    if(!mob?.hp||mob.spawn.decoration||(mob.spawn.mapId||0)!==(window.activeMapId||0)||!view)return false;
    const step=mob.step;
    const phase=step?Math.max(0,Math.min(1,(movementTime()-step.start)/(step.end-step.start))):0;
    const [px,py]=step?project(mob.x+(step.x-mob.x)*phase,mob.y+(step.y-mob.y)*phase):project(mob.x,mob.y);
    const x=px*view.zoom+view.ox,y=py*view.zoom+view.oy;
    const frame=mob.lastDrawn,scale=characterRenderScale()*(mob.fp?.look?.renderScale??1);
    const left=x+((frame?.fx||0)-(frame?.cx||0))*scale,top=y+((frame?.fy||0)-(frame?.cy||0))*scale;
    return left<view.width&&top<view.height&&left+(frame?.sw||1)*scale>0&&top+(frame?.sh||1)*scale>0;
  }
  function redrawSoon(){if(typeof movementAnimating==='function'&&movementAnimating()&&typeof schedule==='function')schedule();}
  function setTarget(mob){if(mob?.spawn.decoration)mob=null;if(selected===mob)return;selected=mob;redrawSoon();}
  function supportOk(mob){return !!mob&&!mob.spawn.decoration&&mob.hp>0&&mobs.includes(mob)&&(mob.spawn.mapId||0)===(window.activeMapId||0)&&!mob.fp?.hidden&&!mob.fp?.vanish;}
  function setSupport(mob){if(mob&&!supportOk(mob))mob=null;const changed=support!==mob;support=mob;redrawSoon();if(changed)window.toast?.(mob?'輔助目標：'+(mob.fp?.name||mob.spawn.npc.name)+'（治癒／增益會放在對方身上，按 SELF 切回自己）':'輔助目標：自己');return true;}
  function markDead(mob,at=movementTime(),respawnAt=null){
    if(mob.petGrowthAttackers)globalThis.Summons?.growPets?.(mob); // 傭兵、隊友收尾時，寵物也有經驗
    globalThis.ClassBuffs?.clearTarget?.(mob);
    const frames=islandMonsterFrames[mob.spawn.npc.gfx]?.['d'+mob.heading+'/death']||islandMonsterFrames[mob.spawn.npc.gfx]?.['d0/death'];
    const duration=frames?.reduce((sum,f)=>sum+f[5],0)||0;
    const phase=mob.step?Math.max(0,Math.min(1,(at-mob.step.start)/(mob.step.end-mob.step.start))):0;
    const x=mob.x+(mob.step?mob.step.x-mob.x:0)*phase,y=mob.y+(mob.step?mob.step.y-mob.y:0)*phase;
    const [min,max]=mob.spawn.respawn;
    const minimum=monsterRespawnMinimum(mob.spawn.mapId)*1000;
    mob.respawnAt=Math.max(respawnAt??at+1000*(Math.min(min,max)+Math.random()*Math.abs(max-min)),at+minimum,at+duration+1500);
    mob.death=frames?{start:at,end:at+duration,until:Math.min(mob.respawnAt,at+duration+12000),x,y}:null;
    if(mob.spawn.adenPair)saveBossTimer(mob.spawn,AdenCastleBosses.defeated(mob,mobs,Date.now(),at));
    else if(mob.spawn.boss)saveBossTimer(mob.spawn,Date.now()+(mob.respawnAt-at));
    if(frames)for(const frame of frames)loadSheet(frame[0]);
    mob.hp=0;mob.step=null;mob.action=null;mob.windup=null;if(selected===mob)selected=null;
  }
  // 2026-11-21 傷害數字（damage-numbers.js）：暴擊標記（magicCriticalUntil）只讓第一個數字變金色
  function damageNumber(mob,amount,weaponStrike){if(!window.DamageNumbers)return;const t=movementTime(),crit=t<(mob.magicCriticalUntil||0)&&mob.magicCriticalUntil!==mob.critNumberAt;if(crit)mob.critNumberAt=mob.magicCriticalUntil;DamageNumbers.add(mob,amount,weaponStrike?'weaponStrike':crit?'crit':'hit');}
  function damage(mob,amount,{weaponStrike,magic}={}){
    if(!mob?.hp||mob.spawn.decoration||!Number.isFinite(amount)||amount<=0)return;if(mob.enchantVuln?.until>movementTime())amount*=1+mob.enchantVuln.pct/100; /* BOSS 附魔：傑尼斯女王蛛毒易傷 */amount=Math.floor(amount);if(!amount)return;
    if(mob.spawn.arena){if(window.ArenaBattle?.hit(mob,amount)){IslandCombat.recordAttack?.(mob);damageNumber(mob,amount,weaponStrike);CombatSound.monsterHit(mob);redrawSoon();}return;} // 無限大賽：扣血由後台決定
    if(mob.spawn.peer){if(window.ArenaBattle?.hitPeer(mob,amount,magic))CombatSound.monsterHit(mob);redrawSoon();return;} // 競技場真人：數字等對方實際扣血後顯示
    if(mob.spawn.bot){const before=mob.hp;window.FakePlayers?.hurt(mob,amount);if(mob.hp<before)damageNumber(mob,before-mob.hp,weaponStrike);redrawSoon();return;}
    // 商人、傳送師等 DB 沒有血量的常駐 NPC 不會受傷（強制攻擊只會揮空）；守衛、稻草人等有血量的照常扣血。
    if(mob.spawn.resident&&!(mob.spawn.npc.hp>0)){CombatSound.monsterHit(mob);return;}
    IslandNpcAi.provoke(mob,mobs);
    if(amount>=mob.hp&&!mob.spawn.resident&&!mob.master&&!PlayerProgression.award(mob))return;
    if(typeof IslandCombat!=='undefined')IslandCombat.recordAttack?.(mob);
    damageNumber(mob,Math.min(amount,mob.hp),weaponStrike);mob.hp=Math.max(0,mob.hp-amount);
    CombatSound.monsterHit(mob);
    if(!mob.hp){
      if(mob.master)mob.respawnAt=Infinity;
      else {window.Summons?.killed(mob);markDead(mob);}
      if(mob.pack?.leader===mob&&mob.pack.group.removeWithLeader){
        for(const member of mob.pack.members)if(member.hp)markDead(member,movementTime(),mob.respawnAt);
      }
      if(selected===mob)selected=null;
    }
    redrawSoon();
  }
  function updateBackground(now){
    ensurePopulation();pruneMinions(now);
    if(window.gameFlowState!=='playing'||!sceneStarted){BossNotices.update(mobs,now,false);return;}
    IslandNpcAi.playerActive();
    for(const mob of mobs){
      if((mob.spawn.mapId||0)!==(window.activeMapId||0))continue;
      if(mob.spawn.arena){advance(mob,now);continue;}
      if(!mob.hp){if(mob.spawn.ally||now<mob.respawnAt)continue;if(mob.spawn.adenPair)AdenCastleBosses.revive(mobs,respawnMob);else{mob.spawn=rollDreamIslandLevel(mob.spawn);respawnMob(mob);}}
      if(Math.max(Math.abs(worldX-mob.x),Math.abs(worldY-mob.y))<=Math.max(22,window.IslandCombat?.autoRange||22))advance(mob,now);
    }
    trimSheets(performance.now());
    BossNotices.update(mobs,now,true);
  }
  // 等級任務（data/level-quests.js）：目前地圖加入／移除任務怪
  function addQuestSpawns(list){ensurePopulation();for(const spawn of list)if(!mobs.some(m=>m.spawn===spawn))seedSpawn(spawn);}
  function removeQuestSpawns(keep){ensurePopulation();for(let i=mobs.length-1;i>=0;i--)if(mobs[i].spawn.quest&&!keep(mobs[i].spawn)){if(selected===mobs[i])selected=null;mobs.splice(i,1);}}
  return {summonMinions,addArena:(spawn,x,y)=>{ensurePopulation();const mob=addMob(spawn,spawn.bounds,x,y,Math.random);occupancyTick=-1;return mob;},killArena:mob=>{markDead(mob,movementTime(),Infinity);redrawSoon();},visibleInViewport,dreamIslandLevelRange,dreamIslandHpAtLevel,setSupport,get support(){if(support&&!supportOk(support))support=null;return support;},get all(){ensurePopulation();return mobs.filter(m=>!m.spawn.decoration);},addQuestSpawns,removeQuestSpawns,get residentPositions(){ensurePopulation();return mobs.filter(m=>m.spawn.resident).map(m=>({id:m.spawn.npcId,spawnId:m.spawn.spawnId,x:m.x,y:m.y,point:[...m.spawn.point],sourcePoint:[...(m.spawn.sourcePoint||m.spawn.point)],random:[...m.spawn.random]}))},get audit(){return {mapId:populationMap,spawned:mobs.length,sourceRows:islandMonsterSpawns.length,fullCounts:true}},occupied:(x,y)=>{ensurePopulation();const tick=Math.floor(movementTime()/50);if(tick!==occupancyTick){occupancyTick=tick;occupancy.clear();for(const m of mobs)if(m.hp&&!m.spawn.decoration){occupancy.add(m.x+","+m.y);if(m.step)occupancy.add(m.step.x+","+m.step.y)}}return occupancy.has(x+","+y)},around:(x,y,r)=>{ensurePopulation();return mobs.filter(m=>m.hp&&!m.spawn.decoration&&!m.spawn.resident&&!m.spawn.ally&&!m.spawn.bot&&(m.spawn.mapId||0)===(window.activeMapId||0)&&Math.max(Math.abs(m.x-x),Math.abs(m.y-y))<=r)},addAlly:(mob)=>{ensurePopulation();if(!mobs.includes(mob))mobs.push(mob);return mob;},removeAlly:(mob)=>{for(const list of [mobs,...populations.values(),...incomingBots.values()]){const i=list.indexOf(mob);if(i>=0)list.splice(i,1);}if(selected===mob)selected=null;},hasMob:(mob)=>mobs.includes(mob),
    preload(files){for(const f of files)loadSheet(f);},warm,releaseArt,
    botHit(mob,amount,options={}){if(options.attacker)amount=window.ClassBuffs?.allyOut?.(options.attacker,amount)??amount;if(!mob?.hp||mob.spawn.decoration||mob.spawn.resident||mob.spawn.ally||mob.spawn.bot)return false;if(mob.spawn.arena){if(!window.ArenaBattle?.hit(mob,amount))return false;CombatSound.monsterHit(mob);return true;}if(options.party&&amount>=mob.hp&&!PlayerProgression.award(mob))return false;mob.hp=Math.max(0,mob.hp-amount);CombatSound.monsterHit(mob);if(mob.hp&&options.attacker)IslandNpcAi.provokeBot(mob,options.attacker);
     if(!mob.hp)markDead(mob);return true;},
    transferBot,get botList(){ensurePopulation();const result=new Set();for(const list of [mobs,...populations.values(),...incomingBots.values()])for(const mob of list)if(mob.spawn.bot&&!mob.spawn.peer)result.add(mob);return [...result];},updateBackground,draw,selectAt,nearest,setTarget,damage,playEffect,playKi,cancelKi,playParasol,playWeaponMagic,serviceNearby:(id,range)=>mobs.some(m=>(m.spawn.mapId||0)===(window.activeMapId||0)&&m.spawn.resident&&m.spawn.npcId===id&&Math.max(Math.abs(m.x-worldX),Math.abs(m.y-worldY))<=range),get target(){return selected;}};
})();
const drawIslandScene=draw;
draw=function(now=movementTime()){
  drawIslandScene(now);
  IslandMonsters.draw(getRenderedSceneView(),now);
};
// 角色沒在走時，怪物／假人圖層每個畫面幀都重畫（原本 80ms 一次，假人走路看起來卡卡的）
(function monsterFrame(){requestAnimationFrame(monsterFrame);if(!document.hidden&&!movementAnimating())IslandMonsters.draw(getRenderedSceneView(),movementTime());})();

// AI runs independently of repainting and character animation.
setInterval(()=>IslandMonsters.updateBackground(movementTime()),100);
