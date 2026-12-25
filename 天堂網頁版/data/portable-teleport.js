// Portable paid travel; destination images load before a single inventory/position save.
window.PortableTeleport=(()=>{
 const routes=window.PORTABLE_TELEPORT_ROUTES||[],byId=new Map(routes.map(r=>[r.id,r]));
 const categories=[['village','村莊'],['field','外圍'],['island','島嶼'],['tower','高塔'],['dungeon','地監']];
 // 2026-11-22 島嶼／高塔／地監依 route.group 分組：點分組才列出樓層（只有一層的直接進詳細頁）
 let win=null,body=null,notice=null,tab='village',query='',selected=null,group=null,busy=false,session=0;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
 const button=(text,fn,cls='pt-button')=>{const n=el('button',cls,text);n.type='button';n.onclick=fn;return n;};
 const quick=button('',()=>{if(typeof closePanel==='function')closePanel();open();},'pt-quick');
 quick.setAttribute('aria-label','隨身傳送');quick.title='隨身傳送';
 const icon=el('img');icon.src='assets/interface/reference-skin/memory.png';icon.alt='';icon.draggable=false;
 quick.append(icon,el('span','','隨身傳送'));document.querySelector('.game').append(quick);
 const syncQuick=()=>{quick.hidden=window.gameFlowState!=='playing';};syncQuick();setInterval(syncQuick,500);
 const gold=()=>OwnedInventory.snapshot.filter(e=>e.key==='etcitem:40308'&&!e.slot).reduce((n,e)=>n+e.count,0);
 const keyIndex=(rows,route)=>rows.findIndex(e=>e.key===route.requiredItem.key&&!e.slot&&e.count>0);
 const missingKey=route=>route.requiredItem&&keyIndex(OwnedInventory.snapshot,route)<0;
 const keyMessage=route=>'背包需要 '+route.requiredItem.name+' 才能傳送。';
 function blocked(){
  if(window.gameFlowState!=='playing'||!window.activeCharacterId)return '請先進入遊戲。';
  if(CharacterActions.dead)return '死亡時無法傳送。';
  if(window.PlayerStall?.active)return '請先收攤再傳送。';
  if(window.Colosseum?.locked)return '競技場內無法傳送，活動結束或倒下後才能離場。';
  const state=window.playerItemState||{};
  if(window.IslandNpcAi?.cursed||state.teleportBlocked||state.rooted||state.paralyzed)return '目前狀態無法傳送。';
  const id=window.activeMapId||0,rules=(typeof TeleportMapRules!=='undefined'?TeleportMapRules[id]:null)||window.NATIVE_DUNGEON_MAPS?.[id]?.rules;
  if(!rules?.escapable||!rules.usableItem)return '目前地圖禁止隨身傳送。';
  return '';
 }
 function nearEntrance(mapId,x,y){
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   if(window.DungeonPortals?.portalAt(mapId,x+dx,y+dy)||window.NativeCollision?.isEntrance(mapId,x+dx,y+dy))return true;
  }
  return false;
 }
 function landing(route){
  for(let radius=0;radius<=8;radius++)for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
   if(Math.max(Math.abs(dx),Math.abs(dy))!==radius)continue;const x=route.x+dx,y=route.y+dy,t=WorldMaps.cell(route.mapId,x,y);
   if(!t||(t&128)||nearEntrance(route.mapId,x,y))continue;if(route.mapId===(window.activeMapId||0)&&IslandMonsters.occupied(x,y))continue;
   if(![[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>{const result=window.NativeCollision?.canTraverse(x,y,a,b,route.mapId);return result===undefined||result===null?!!(t&15):result;}))continue;
   return {x,y};
  }return null;
 }
 const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s·()【】\[\]－_-]/g,'').replace(/臺/g,'台').replace(/的/g,'').replace(/進衛兵/g,'近衛兵').replace(/(\d+)f/g,'$1樓');
 let liveIndex=null,building=false;
 function* buildIndex(){
  const index=new Map(),byMap=new Map(),sources=new Map(),loot=new Map();
  for(const r of routes){
   if(!byMap.has(r.mapId))byMap.set(r.mapId,[]);
   byMap.get(r.mapId).push(r);
   index.set(r,{monsters:new Set(),drops:new Set(),ids:new Map()});
  }
  for(const spawn of islandMonsterSpawns){
   const map=spawn.mapId||0,npc=spawn.npc||(typeof islandMonsterTemplates!=='undefined'?islandMonsterTemplates[spawn.npcId]:null);
   if(spawn.resident||spawn.ally||spawn.bot||spawn.decoration||npc?.kind!=='L1Monster'||!npc.name||!WorldMaps.has(map))continue;
   const point=spawn.point,targets=(byMap.get(map)||[]).filter(r=>map!==0&&map!==4||point&&Math.max(Math.abs(point[0]-r.x),Math.abs(point[1]-r.y))<=55);
   const key=[map,spawn.npcId,npc.name,!!spawn.boss,!!spawn.adenPair,!!spawn.quest].join('|');
   // Mainland drops can depend on the spawn coordinates.
   const lootKey=map===4?key+'|'+point:key;
   if(!loot.has(lootKey)){
    const drops=PlayerProgression.dropInfo({spawn:{...spawn,mapId:map,npc},x:point?.[0],y:point?.[1]});
    loot.set(lootKey,drops.filter(d=>d.chance>0&&d.max>0&&d.name));
   }
   if(!targets.length){
    const sourceKey=key+'|'+loot.get(lootKey).map(d=>d.id).join(',');
    if(!sources.has(sourceKey))sources.set(sourceKey,{map,point,name:npc.name,id:spawn.npcId,drops:loot.get(lootKey)});
   }
   for(const r of targets){
    const data=index.get(r);
    data.monsters.add(npc.name);data.ids.set(String(spawn.npcId),npc.name);
    for(const d of loot.get(lootKey)){
     data.drops.add(d.name);data.ids.set(String(d.id),d.name);
    }
   }
   yield;
  }
  for(const [route,data] of index){
   data.monsters=[...data.monsters];data.drops=[...data.drops];
   data.tokens=[route.name,route.group,WorldMaps.name(route.mapId),...data.monsters,...data.drops].map(normalize);yield;
  }
  index.sources=[];
  for(const s of sources.values()){
   index.sources.push({...s,tokens:[s.name,WorldMaps.name(s.map),...s.drops.map(d=>d.name)].map(normalize)});
   yield;
  }
  return index;
 }
 function prepareIndex(){
  if(building||liveIndex||typeof islandMonsterSpawns==='undefined'||!window.PlayerProgression?.dropInfo)return;
  building=true;
  const work=buildIndex();
  function step(){
   const until=performance.now()+4;
   do{
    const result=work.next();
    if(result.done){
     liveIndex=result.value;building=false;
     if(win&&(selected||query.trim())){const top=body.scrollTop;render();body.scrollTop=top}
     return;
    }
   }while(performance.now()<until);
   setTimeout(step,16);
  }
  setTimeout(step,0);
 }
 function routeDrops(route){return liveIndex?.get(route)?.drops??[...new Set([...(window.DBGameRules?.supplementalDropNames(route.mapId,route.x,route.y)||[]),...route.drops])];}
 function matches(route,text){
  const q=normalize(text),data=liveIndex?.get(route);
  return !q||data?.ids.has(q)||(data?.tokens||[route.name,route.group,...route.monsters,...routeDrops(route)].map(normalize)).some(s=>s.includes(q));
 }
 let oilBookLocations;
 function showOilBookResults(text){
  const q=text.trim().normalize('NFKC').toLowerCase().replace(/[()\s]/g,'');
  if(!q||typeof OilParasolRules==='undefined')return false;
  const books=OilParasolRules.bookItems.filter(book=>book.name.normalize('NFKC').toLowerCase().replace(/[()\s]/g,'').includes(q));
  if(!books.length)return false;
  if(!oilBookLocations){
   oilBookLocations=new Map(OilParasolRules.bookItems.map(book=>[book.id,new Map()]));
   for(const spawn of islandMonsterSpawns){
    const mapId=spawn.mapId||0;
    if(spawn.resident||spawn.ally||spawn.bot||!WorldMaps.has(mapId))continue;
    const npc=spawn.npc||islandMonsterTemplates[spawn.npcId];
    if(npc?.kind!=='L1Monster')continue;
    for(const drop of killRewardData.drops[spawn.npcId]||[]){
     const locations=oilBookLocations.get(drop.id);
     if(!locations||drop.chance<=0||drop.max<=0)continue;
     const key=mapId+':'+spawn.npcId;
     if(!locations.has(key))locations.set(key,{mapId,name:npc.name,point:spawn.point});
    }
   }
  }
  body.append(el('h3','pt-group-title','油傘秘笈掉落地點'));
  for(const book of books){
   const locations=[...oilBookLocations.get(book.id).values()].sort((a,b)=>a.mapId-b.mapId);
   const result=el('details','pt-book-result');
   result.open=books.length===1;
   result.append(el('summary','',book.name+' · '+locations.length+' 處'));
   for(const {mapId,name,point} of locations){
    result.append(el('p','pt-monster',WorldMaps.name(mapId)+' · '+name+(point?'（'+point.join(', ')+'）':'')));
   }
   if(!locations.length)result.append(el('p','pt-muted','目前沒有已登錄的怪物掉落。'));
   body.append(result);
  }
  return true;
 }
 async function travel(id){
  if(busy)return {ok:false,message:'正在準備傳送，請稍候。'};const route=byId.get(Number(id));if(!route)return {ok:false,message:'找不到傳送地點。'};
  let error=blocked();if(error)return {ok:false,message:error};const level=Number(window.activeCharacterLevel)||1;
  if(level<route.minLevel||level>route.maxLevel)return {ok:false,message:'此地點限制 Lv.'+route.minLevel+'～'+route.maxLevel+'。'};
  if(missingKey(route))return {ok:false,message:keyMessage(route)};
  if(gold()<route.price)return {ok:false,message:'天幣不足，需要 '+route.price.toLocaleString()+' 天幣。'};
  if(typeof stopMovement==='function')stopMovement();if(typeof cancelNavigation==='function')cancelNavigation();window.IslandCombat?.stop();
  const owner=window.activeCharacterId,before={mapId:window.activeMapId||0,x:worldX,y:worldY},token=session;
  busy=true;let switched=false;render('正在讀取目的地…');
  try{
   const portals=window.DungeonPortals;
   if(portals&&!portals.ready){
    await portals.loaded;
    if(route.category==='dungeon'&&!portals.ready)return {ok:false,message:'樓梯資料未載入，未扣除天幣。'};
   }
   const point=landing(route);if(!point)return {ok:false,message:'目的地沒有可用落點，未扣除天幣。'};
   await WorldMaps.prepare(route.mapId,point.x,point.y);
   if(token!==session||owner!==window.activeCharacterId||(window.activeMapId||0)!==before.mapId||worldX!==before.x||worldY!==before.y)return {ok:false,message:'角色或位置已變更，傳送取消，未扣除天幣。'};
   error=blocked();if(error)return {ok:false,message:error};const spot=landing(route);if(!spot||spot.x!==point.x||spot.y!==point.y)return {ok:false,message:'落點已變更，請重新傳送。'};
   const next=OwnedInventory.snapshot;
   if(route.requiredItem){
    const index=keyIndex(next,route);
    if(index<0)return {ok:false,message:keyMessage(route)};
    next[index].count--;
    if(!next[index].count)next.splice(index,1);
   }
   let cost=route.price;for(let i=next.length-1;i>=0&&cost;i--){const row=next[i];if(row.key!=='etcitem:40308'||row.slot)continue;const amount=Math.min(cost,row.count);cost-=amount;row.count-=amount;if(!row.count)next.splice(i,1);}if(cost)return {ok:false,message:'天幣不足，傳送取消。'};
   if(!WorldMaps.activate(route.mapId))return {ok:false,message:'目的地目前無法開啟，未扣除天幣。'};switched=true;
   if(!OwnedInventory.applyChange(next,{position:point})){WorldMaps.activate(before.mapId);worldX=before.x;worldY=before.y;resetMovementState();recenter();switched=false;return {ok:false,message:'儲存失敗，傳送與扣款已取消。'};}switched=false;
   window.DungeonPortals?.settle();WorldMaps.arrived();IslandMonsters.playEffect(169,point.x,point.y,movementTime(),{follow:'player'});close();return {ok:true,price:route.price,mapId:route.mapId,...point};
  }catch(error){if(switched){WorldMaps.activate(before.mapId);worldX=before.x;worldY=before.y;resetMovementState();recenter();}return {ok:false,message:error.message||'讀取失敗，未扣除天幣。'};}finally{busy=false;if(win)render();}
 }
 function render(message=''){
  if(!win)return;notice.textContent=message;body.replaceChildren();win.querySelector('.pt-wallet').textContent='天幣 '+gold().toLocaleString();
  for(const b of win.querySelectorAll('[data-category]')){b.setAttribute('aria-selected',String(b.dataset.category===tab));b.disabled=busy;}
  if(selected){
   const route=selected;body.append(button(group?'‹ 返回 '+group:'‹ 返回地點列表',()=>{selected=null;render();}));body.append(el('h3','',route.name),el('p','pt-muted',WorldMaps.name(route.mapId)+' · '+route.x+', '+route.y));
   const dreamLevels=IslandMonsters.dreamIslandLevelRange(route.mapId,false);
   if(dreamLevels)body.append(el('p','', '小怪隨機 Lv.'+dreamLevels.join('～')+' · BOSS 固定 Lv.'+IslandMonsters.dreamIslandLevelRange(route.mapId,true)[0]));
   else if(route.levels)body.append(el('p','', '附近怪物 Lv.'+route.levels.join('～')));
   if(route.minLevel>1||route.maxLevel<100)body.append(el('p','', '進入等級 Lv.'+route.minLevel+'～'+route.maxLevel));
   if(route.requiredItem)body.append(el('p','', '傳送成功時消耗 '+route.requiredItem.name+' ×1'+(missingKey(route)?'（背包未持有）':'')));
   const go=button(busy?'讀取目的地中…':route.price?'傳送 · '+route.price.toLocaleString()+' 天幣':'傳送',async()=>{const result=await travel(route.id);if(win&&!result.ok)render(result.message);},'pt-button pt-go');go.disabled=busy||!!blocked()||!!missingKey(route)||gold()<route.price;body.append(go);
   const monsters=liveIndex?.get(route)?.monsters??route.monsters;
   if(route.category==='island'&&route.monsterDetails?.length){body.append(el('h4','',dreamLevels?'怪物配置':'原始怪物配置'));for(const m of route.monsterDetails){const levels=IslandMonsters.dreamIslandLevelRange(route.mapId,m.name.startsWith('[BOSS]'));const randomLevel=levels&&levels[0]!==levels[1];const level=randomLevel?levels.join('～'):levels?.[0]??m.level;const hp=randomLevel?levels.map(value=>IslandMonsters.dreamIslandHpAtLevel(m.hp,value).toLocaleString()).join('～'):m.hp.toLocaleString();body.append(el('p','pt-monster',m.name+' · Lv.'+level+' · HP '+hp+' · '+m.count+' 隻 · 重生 '+[...new Set(m.respawn.map(seconds=>Math.max(monsterRespawnMinimum(route.mapId),seconds)))].join('～')+' 秒'));}}
   body.append(el('p','pt-muted',monsters.length?'怪物：'+monsters.join('、'):'村莊／傳送據點'));
   body.append(el('h4','','掉落物'));const drops=el('div','pt-drops'),q=normalize(query),available=routeDrops(route),filtered=available.filter(n=>normalize(n).includes(q)||liveIndex?.get(route)?.ids.get(q)===n),shown=q&&filtered.length?filtered:available;for(const name of shown)drops.append(el('span','',name));if(!shown.length)drops.append(el('p','pt-muted','此據點附近沒有已登錄的怪物掉落。'));body.append(drops);return;
  }
  const foundBooks=showOilBookResults(query);
  const q=normalize(query);
  const visible=routes.filter(r=>q?matches(r,query):r.category===tab&&(!group||r.group===group));
  if(q)body.append(el('p','pt-muted',building?'正在核對怪物與掉落資料…':'全部分類 · '+visible.length+' 個傳送點'));
  if(group&&!query.trim()){body.append(button('‹ 返回'+(categories.find(c=>c[0]===tab)?.[1]||'')+'列表',()=>{group=null;render();}));body.append(el('h3','pt-group-title',group));}
  else if(!query.trim()){
   const groups=new Map();for(const r of visible){const k=r.group||'#'+r.id;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);}
   if([...groups.values()].some(list=>list.length>1||list[0].group)){
    for(const list of groups.values()){
     if(list.length===1){const route=list[0],row=button('',()=>{selected=route;render();},'pt-route'),left=el('span','pt-destination');left.append(el('strong','',route.name),el('small','',route.levels?'Lv.'+route.levels.join('～'):route.category==='village'?'村莊／據點':'傳送據點'));row.append(left,el('span','pt-cost','◆ '+route.price.toLocaleString()),el('span','pt-arrow','›'));row.disabled=busy;body.append(row);continue;}
     const lv=list.flatMap(r=>r.levels||[]),prices=list.map(r=>r.price),row=button('',()=>{group=list[0].group;render();},'pt-route pt-group'),left=el('span','pt-destination');
     left.append(el('strong','',list[0].group),el('small','',list.length+(list.every(r=>/樓|dF/.test(r.name))?' 層':' 處')+(lv.length?' · Lv.'+Math.min(...lv)+'～'+Math.max(...lv):'')));
     row.append(left,el('span','pt-cost','◆ '+Math.min(...prices).toLocaleString()+(Math.max(...prices)>Math.min(...prices)?'～':'')),el('span','pt-arrow','›'));row.disabled=busy;body.append(row);
    }
    if(!visible.length)body.append(el('p','pt-empty','此分類沒有符合條件的地點。'));return;
   }
  }
  for(const route of visible){const row=button('',()=>{selected=route;render();},'pt-route'),left=el('span','pt-destination');left.append(el('strong','',route.name),el('small','',route.levels?'Lv.'+route.levels.join('～'):route.category==='village'?'村莊／據點':'傳送據點'));
   if(q&&liveIndex){
    const data=liveIndex.get(route);
    const hit=data.ids.get(q)||[...data.monsters,...data.drops].find(name=>normalize(name).includes(q));
    if(hit)left.append(el('small','',hit));
   }
   row.append(left,el('span','pt-cost','◆ '+route.price.toLocaleString()),el('span','pt-arrow','›'));row.disabled=busy;body.append(row);}
  const distant=q&&liveIndex?liveIndex.sources.filter(s=>String(s.id)===q||s.drops.some(d=>String(d.id)===q)||s.tokens.some(t=>t.includes(q))):[];
  if(distant.length){
   body.append(el('h4','','其他怪物位置（無附近傳送點）'));
   for(const s of distant){
    const items=s.drops.filter(d=>normalize(d.name).includes(q)||String(d.id)===q).map(d=>d.name);
    body.append(el('p','pt-monster',WorldMaps.name(s.map)+' · '+s.name+(s.point?'（'+s.point.join(', ')+'）':'')+(items.length?' · '+items.join('、'):' ')));
   }
  }
  if(!visible.length&&!foundBooks&&!distant.length&&!building)body.append(el('p','pt-empty','查無符合條件的地點。'));
 }
 function close(){session++;win?.remove();win=body=notice=null;}
 function open(){
  if(window.gameFlowState!=='playing')return;session++;if(win){render();return;}win=el('section','portable-teleport');win.setAttribute('role','dialog');win.setAttribute('aria-label','隨身傳送');
  prepareIndex();
  const head=el('div','pt-head');head.append(el('h2','','狩獵場'),button('✕',close,'pt-close'));head.lastChild.setAttribute('aria-label','關閉隨身傳送');
  const search=el('input','pt-search');search.type='search';search.placeholder='搜尋掉落物、怪物、地點或編號';search.setAttribute('aria-label',search.placeholder);search.value=query;search.oninput=()=>{query=search.value;selected=null;if(query.trim())group=null;render();};
  const tabs=el('div','pt-tabs');tabs.setAttribute('role','tablist');for(const [key,label]of categories){const b=button(label,()=>{tab=key;selected=null;group=null;query=search.value='';render();});b.dataset.category=key;b.setAttribute('role','tab');tabs.append(b);}
  body=el('div','pt-body');notice=el('p','pt-notice');notice.setAttribute('role','status');win.append(head,search,tabs,body,el('div','pt-wallet'),notice);document.querySelector('.game').append(win);selected=null;render();head.lastChild.focus();
 }
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&win){e.preventDefault();close();}});
  return {open,close,travel,matches,destination(id){const route=byId.get(Number(id));return route?landing(route):null;},get routes(){return routes;},get busy(){return busy;}};
})();
