// Nearby characters are visual only. Combat targets for real players exist only inside the arena (arena-battle.js peers).
(()=>{
 if(!window.TmCloud?.nearby)return;
 const layer=document.createElement('div'),peers=new Map(),heard=new Map(),queue=[];
 layer.className='nearby-players';
 layer.style.cssText='position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:2';
 document.querySelector('.game').append(layer);
 const headings=['NW','N','NE','E','SE','S','SW','W'];
 const active=()=>TmCloud.signedIn&&!TmCloud.offlineOnly&&!document.hidden&&!window.ClassBuffs?.invisible?.()&&window.gameFlowState==='playing'&&window.activeCharacterId;
 const map=()=>window.activeMapId||0;
 let session,flight=false,next=0,frame=0,lastOk=0,failures=0;
 const say=text=>window.GameChat?.say(text,'sys');
 function leave(){
  const old=session;if(old?.arena)return;
  session=null;peers.clear();layer.replaceChildren();queue.length=0;heard.clear();next=failures=0;
  if(old)TmCloud.nearby(old.owner,old.id,null).catch(()=>{});
 }
 function snapshot(){
  const card=window.activeTransformCard||nativeClassAppearance();
  const look={dir:characterHeading,action:characterLastAction,weapon:activeCharacterWeapon(),gfx:card?.p?.gfx,scale:card?.renderScale};
  const pets=(window.Summons?.mobs||[]).filter(m=>m.hp>0&&m.spawn.mapId===map()&&!m.spawn.shadow).slice(0,12)
   .map(m=>({gfx:m.spawn.npc.gfx,x:Math.round(m.x),y:Math.round(m.y),dir:m.heading}));
  return {map:map(),x:Math.round(worldX),y:Math.round(worldY),look,pets,say:queue[0]};
 }
 function sprite(){
  const node=document.createElement('div');
  node.style.cssText='position:absolute;background-repeat:no-repeat;pointer-events:none';
  layer.append(node);return node;
 }
 function update(pos,x,y,t){
  if(pos.x===x&&pos.y===y)return;
  const jump=pos.x==null||Math.max(Math.abs(pos.x-x),Math.abs(pos.y-y))>9;
  pos.fromX=jump?x:pos.cx??pos.x;pos.fromY=jump?y:pos.cy??pos.y;
  pos.x=x;pos.y=y;pos.start=t;pos.duration=jump?0:Math.min(950,Math.max(350,t-(pos.last||t)));pos.last=t;
 }
 function point(p,t,view){
  const a=p.duration?Math.min(1,(t-p.start)/p.duration):1;
  p.cx=p.fromX+(p.x-p.fromX)*a;p.cy=p.fromY+(p.y-p.fromY)*a;
  const [x,y]=project(p.cx,p.cy);
  return [x*view.zoom+view.ox,y*view.zoom+view.oy,a<1];
 }
 function receive(rows,t){
  const seen=new Set();
  for(const r of rows){
   if(window.Colosseum?.hides(r?.name))continue;
   if(!r?.id||!r.name||!Number.isInteger(r.x)||!Number.isInteger(r.y))continue;
   const avatar=characterCatalog.jobs[r.role]?.[Number(r.gender)];
   if(!Object.hasOwn(fullCharacterAssets.avatars,avatar))continue;
   seen.add(r.id);
   let p=peers.get(r.id);
   if(!p){
    const box=sprite(),body=sprite(),name=sprite();
    box.append(body,name);name.style.cssText='position:absolute;white-space:nowrap;transform:translate(-50%,-100%);color:#95f6ff;font:bold 13px sans-serif;text-shadow:1px 1px 2px black,-1px -1px 2px black';
    if(session?.faint)name.style.display='none'; // 世界 BOSS 一場 20 人，不顯示其他玩家名字（使用者 2026-12-27）
    name.textContent='[真人] '+r.name;
    p={box,body,name,pets:[]};peers.set(r.id,p);
   }
   update(p,r.x,r.y,t);
   p.avatar=avatar;p.look=r.look||{};p.at=t;
   if(p.action!==p.look.action){p.action=p.look.action;p.since=t;}
   const pets=(Array.isArray(r.pets)?r.pets:[]).slice(0,12).filter(m=>Number.isInteger(m?.gfx)&&Number.isInteger(m.x)&&Number.isInteger(m.y)&&Math.max(Math.abs(m.x-r.x),Math.abs(m.y-r.y))<=30&&islandMonsterFrames[m.gfx]);
   while(p.pets.length>pets.length)p.pets.pop().node.remove();
   pets.forEach((m,i)=>{
    const pet=p.pets[i]??={node:sprite()};
    pet.gfx=m.gfx;pet.dir=Number.isInteger(m.dir)&&m.dir>=0&&m.dir<8?m.dir:5;
    update(pet,m.x,m.y,t);
   });
   for(const msg of r.messages||[]){
   if(msg?.id&&!heard.has(msg.id)){
    heard.set(msg.id,t);window.GameChat?.say('[附近] '+r.name+'：'+msg.text,'say');
   }
   }
  }
  for(const [id,p] of peers)if(!seen.has(id)){p.box.remove();for(const m of p.pets)m.node.remove();peers.delete(id)}
  for(const [id,at] of heard)if(t-at>15000)heard.delete(id);
  if(peers.size&&!frame)frame=requestAnimationFrame(drawPeers);
 }
 function drawPet(m,t,v,s){
  const [x,y,walk]=point(m,t,v),clips=islandMonsterFrames[m.gfx],prefix='d'+m.dir+'/';
  const flight=clips[prefix+'fly'],frames=flight||clips[prefix+(walk?'walk':'idle')]||clips[prefix+'idle']||clips['d0/idle'];
  if(!frames?.length){m.node.hidden=true;return}
  const f=frames[Math.floor(t/Math.max(40,frames[0][5]))%frames.length];
  const [file,fx,fy,w,h,,sx=0,sy=0,atlas]=f;
  const url=(nativeMonsterFiles.has(file)?'assets/native-monsters/':'assets/island-monsters-v2/')+file;
  const st=m.node.style;m.node.hidden=false;
  st.backgroundImage='url("'+url+'")';st.backgroundPosition=(-sx)+'px '+(-sy)+'px';st.backgroundSize=atlas?atlas+'px auto':'auto';
  st.width=w+'px';st.height=h+'px';st.transformOrigin='0 0';
  st.transform='translate('+(x+fx*s)+'px,'+(y+(fy-(flight?17:0))*s)+'px) scale('+s+')';
 }
 // 對方持續攻擊／施法時動作要循環，否則只播一次就定格；1.5 秒沒有新資料就停住
 const repeat=(p,action,elapsed,total,t)=>(action==='attack'||action==='skill')&&total>0&&t-p.at<1500?elapsed%total:elapsed;
 function drawPeers(t){
  frame=0;if(!session||!peers.size)return;
  if(!active()||session.map!==map()||session.owner!==active()){if(!session.arena)leave();return}
  frame=requestAnimationFrame(drawPeers);
  const v=getRenderedSceneView(),s=characterRenderScale();
  for(const p of peers.values()){
   const [x,y,moving]=point(p,t,v),l=p.look,dir=headings.includes(l.dir)?l.dir:'S';
   p.box.style.transform='translate('+x+'px,'+y+'px)';
   // 世界 BOSS：位置每格照跟，人物動作圖每秒最多換 20 次，降低卡頓
   if(session.faint){if(t-p.drawn<50){for(const m of p.pets)drawPet(m,t,v,s);continue;}p.drawn=t;}
   const action=moving?'walk':['attack','skill','death'].includes(p.action)?p.action:'idle';
   const elapsed=action==='idle'||moving?t:t-p.since;
   const st=p.body.style;
   let transformed=false;
   if(Number.isInteger(l.gfx)&&MonsterActions.has(l.gfx)){
    const scale=Number.isFinite(l.scale)?Math.max(.35,Math.min(2,l.scale)):1;
    transformed=MonsterActions.draw(p.body,l.gfx,dir,{clip:action,time:repeat(p,action,elapsed,MonsterActions.actionDuration?.(l.gfx,dir,action),t),phase:moving?(t%500)/500:null},s*scale);
   }
   if(transformed){st.transform='none';p.name.style.top=st.top}
   else{
    const data=fullCharacterAssets.avatars[p.avatar],weapon=data.weapons.includes(l.weapon)?l.weapon:'unarmed';
    const clip=['death','skill'].includes(action)?action:weapon+'_'+action;
    const timeline=data.timelines[clip]||data.timelines.unarmed_idle;
    const pose=fullCharacterPose(timeline,repeat(p,action,elapsed,timeline.durationMs,t),moving||action==='idle');
    const url=fullCharacterPath(p.avatar,dir,pose.clip,pose.frame);
    st.backgroundImage='url("'+url+'")';st.backgroundSize='100% 100%';st.backgroundPosition='0 0';
    st.width=data.size[0]*s+'px';st.height=data.size[1]*s+'px';st.left=-data.size[0]*s/2+'px';st.top=-data.footY*s+'px';
    const correction=characterWalkCorrection(pose,data,dir);
    st.transform='translate('+correction.x*s+'px,'+correction.y*s+'px)'+(data.mirror?.[dir]?' scaleX(-1)':'');p.name.style.top=-65*s+'px';
   }
   for(const m of p.pets)drawPet(m,t,v,s);
  }
 }
 async function tick(){
  const owner=active(),now=performance.now();
  if(session&&!session.arena&&(owner!==session.owner||session.map!==map()||window.ArenaBattle?.active))leave();
  if(!owner||window.ArenaBattle?.active)return; // 競技場改由 arena-battle.js 同步
  if(!session)session={owner,map:map(),id:crypto.randomUUID()};
  if(peers.size&&now-lastOk>6000)receive([],now);
  if(flight)return;
  // Skip the solo delay on large same-map jumps, but respect retry backoff.
  if(now<next&&(failures||session.x==null||Math.max(Math.abs(worldX-session.x),Math.abs(worldY-session.y))<8))return;
  const current=session,scene=snapshot();flight=true;
  current.x=scene.x;current.y=scene.y;
  next=now+(peers.size?650:scene.look.action==='idle'?3000:1200);
  try{
   const rows=await TmCloud.nearby(owner,current.id,scene);
   if(session!==current||owner!==active()||current.map!==map())return;
   if(scene.say)queue.shift();
   if(failures)say('附近玩家連線已恢復。');
   lastOk=performance.now();failures=0;receive(rows,lastOk);
   if(peers.size)next=Math.min(next,now+650);
  }catch{
   if(session===current){
    if(scene.say){queue.shift();say('附近訊息傳送未確認。')}else if(!failures)say('附近玩家連線暫時中斷，稍後會自動重試。');
    next=performance.now()+Math.min(30000,1000*2**Math.min(++failures,5));
   }
  }finally{flight=false}
 }
 document.addEventListener('player-chat',e=>{
  const text=String(e.detail||'').trim();
  if(!active()||window.ArenaBattle?.active||!text||/^[/"／]/.test(text))return;
  if(queue.length>=4){say('附近訊息過多，請稍後再試。');return}
  if(session&&(session.map!==map()||session.owner!==active()))leave();
  queue.push(text.slice(0,60));next=Math.min(next,lastOk+400);tick();
 });
 document.addEventListener('visibilitychange',tick);
 window.addEventListener('pagehide',()=>{if(!session?.arena)leave();});
 function arena(rows,faint=false){
  if(!rows.length){if(session?.arena){session=null;peers.forEach(p=>{p.box.remove();for(const m of p.pets)m.node.remove();});peers.clear();heard.clear();}return;}
  if(session&&!session.arena)leave();
  const owner=active();if(!owner)return;session={owner,map:map(),arena:true,faint};receive(rows,performance.now());
 }
 // 競技場點選用：某位玩家目前畫在畫面上的位置
 function where(id,view){const p=peers.get(id);return p?point(p,performance.now(),view):null;}
 window.NearbyPlayers={snapshot,arena,where};
 setInterval(tick,150);
})();
