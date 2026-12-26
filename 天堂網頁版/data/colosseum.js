// 奇岩競技場（使用者 2026-12-24）：目錄「競技場」報名 → 組隊／配對滿 4 人 → 同時傳送進場。
// 視窗分成「無限大戰」與「世界 BOSS」。世界 BOSS 單人直接進場，全服共用血量（tools/supabase/tianmo-world-boss.sql）。
// 報名與配對由後台 tm_arena 管理（tools/supabase/tianmo-arena.sql）。場內不可帶傭兵與寵物（summons.js 的 parkPets）。無限大賽之後也接在這支。
window.Colosseum=(()=>{
 const bounds=[33491,32721,33519,32748],size=4,outside=[33499,32766],seats=[[33500,32738],[33504,32738],[33500,32742],[33504,32742]];
 const guard={id:50008,name:'競技場警衛',gfx:148,x:33500,y:32747,heading:4}; // 場內出口，外觀與編號照原版
 islandMonsterSpawns.push({spawnId:950000000+guard.id,zone:guard.name,count:1,npcId:guard.id,mapId:4,resident:true,group:0,point:[guard.x,guard.y],random:[0,0],bounds:[guard.x,guard.y,guard.x,guard.y],heading:guard.heading,respawn:[0,0],movement:0,npc:{...islandMonsterTemplates[guard.id],name:guard.name,gfx:guard.gfx}});
 NATIVE_NPC_DIALOGS.html['giran-arena-out']='<body><p>活動結束或倒下後，才能離開競技場。無限大戰可以按左邊戰況欄的「離開」提前離場。</p><br><a action="teleport giran-arena-out">離開競技場</a></body>';
 NATIVE_NPC_DIALOGS.actions[guard.id]={normal:'giran-arena-out',chaotic:'giran-arena-out',teleport:'',teleportA:'',currency:40308};
 TELEPORTER_DATA.routes.push({npcId:guard.id,action:'teleport giran-arena-out',name:'奇岩競技場外',x:outside[0],y:outside[1],mapId:4,heading:5,price:0});

 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const say=text=>window.GameChat?.say(text,'system');
 const playing=()=>window.gameFlowState==='playing'&&window.activeCharacterId||null;
 const online=()=>{const c=window.TmCloud;return !!c?.arena&&c.signedIn&&!c.offlineOnly;};
 const isInside=(map,x,y)=>map===4&&x>=bounds[0]&&y>=bounds[1]&&x<=bounds[2]&&y<=bounds[3];
 const inside=()=>!!playing()&&isInside(window.activeMapId||0,Math.round(worldX),Math.round(worldY));
 const errors={TM_ARENA_CODE:'找不到這個隊伍，請確認 4 位數房號。',TM_ARENA_FULL:'這個隊伍已滿 4 人。',TM_ARENA_QUEUED:'這個隊伍正在配對，請隊長先取消配對。',
  TM_ARENA_LEADER:'只有隊長可以開始配對。',TM_ARENA_DAILY:'今天的次數已用完，每天 0 點重置（台灣時間）。',TM_ARENA_BUSY:'目前無法報名，請先離開上一場。',TM_ARENA_GONE:'這一場已結束。',TM_WORLD_CLOSED:'世界 BOSS 目前沒有開放。',TM_WORLD_DAILY:'今天的世界 BOSS 次數已用完，每天 0 點重置（台灣時間）。',TM_WORLD_TEAM:'請先取消無限大戰的配對並離開隊伍。',TM_CHARACTER_DISABLED:'此角色已停用，請聯絡 GM。'};
 const errorText=e=>errors[Object.keys(errors).find(k=>String(e?.message).includes(k))]||(e?.code==='PGRST202'?'競技場報名尚未開放。':'連線失敗，請再試一次。');

 let owner=null,state=null,received=0,pollAt=0,flight=null,moving=false,retryAt=0,since=0,entered=false,dialog=null,notice='',pill=null,version=0;
 // 世界 BOSS：world＝後台狀態；room＝目前所在空間（進場成功後才有）
 let tab='endless',world=null,worldGot=0,worldAt=0,worldFlight=null,room=null,worldMissing=false,ejectAt=0;
 function reset(){owner=null;state=null;world=null;room=null;worldAt=0;worldMissing=false;ejectAt=0;tab='endless';pollAt=0;entered=false;notice='';version++;dialog?.close();drawPill();}
 const active=()=>!!(state?.team||state?.match);
 const usedUp=()=>!!state?.daily&&state.daily.used>=state.daily.limit;
 const countdown=()=>state?.match?Math.max(0,state.match.startsIn-(performance.now()-received)):0;
 function receive(result){
  const before=state;state=result;received=performance.now();
  if(state.match&&before?.match?.id!==state.match.id&&!state.match.entered){notice='';say('競技場配對成功，即將進場。');window.toast?.('競技場已滿 4 人，即將同時進場。');open();}
  if(before?.team?.queued&&!state.team&&!state.match){notice='連線中斷過久，已離開配對。';say(notice);}
  if(before?.match&&!state.match&&entered)entered=false;
  render();
 }
 // 同一時間只送一個請求；角色已變更時丟棄結果。
 async function send(action,data={}){
  while(flight)await flight.catch(()=>{});
  const who=playing(),token=version;if(!who||!online())throw Error('請登入雲端帳號。');
  const run=flight=window.TmCloud.arena(action,data,who);
  try{const result=await run;if(token===version&&who===playing())receive(result);return result;}
  finally{if(flight===run)flight=null;pollAt=performance.now()+(state?.match?(state.match.entered?15000:1500):2500);}
 }
 function blockReason(){
  if(!online())return '競技場需要登入雲端帳號。';
  if(CharacterActions.dead)return '死亡時無法報名。';
  if(window.PlayerStall?.active)return '請先收攤再報名。';
  if(room)return '請先離開世界 BOSS 戰場。';
  if(usedUp())return errors.TM_ARENA_DAILY;
  return '';
 }
 async function act(action,data){
  if(['create','join','queue'].includes(action)){const reason=blockReason();if(reason){notice=reason;render();return false;}}
  notice='處理中…';render();
  try{await send(action,data);notice='';render();return true;}catch(e){notice=errorText(e);render();return false;}
 }
 async function move(x,y){
  if(moving||window.TeleporterServices?.busy||window.DungeonPortals?.busy)return false;
  moving=true;const who=playing();
  try{
   await WorldMaps.prepare(4,x,y);if(!who||who!==playing())return false;
   const before={map:window.activeMapId||0,x:worldX,y:worldY};WorldMaps.activate(4);
   if(!OwnedInventory.applyChange(OwnedInventory.snapshot,{position:{x,y}})){WorldMaps.activate(before.map);worldX=before.x;worldY=before.y;resetMovementState();recenter();return false;}
   window.DungeonPortals?.settle();WorldMaps.arrived();IslandMonsters.playEffect(169,x,y,movementTime(),{follow:'player'});return true;
  }catch{return false;}finally{moving=false;}
 }
 async function enter(){
  retryAt=performance.now()+1500;
  if(CharacterActions.dead||window.PlayerStall?.active)return;
  const id=state.match.id,[x,y]=seats[state.match.seat]||seats[0];
  if(!inside()&&!await move(x,y))return;
  if(state?.match?.id!==id)return;
  if(typeof closePanel==='function')closePanel();
  try{await send('enter');if(!state?.match?.entered)return;entered=true;dialog?.close();say('已進入奇岩競技場。傭兵與寵物在場外等候，離場後會回來。');}
  catch(e){if(/TM_ARENA_GONE/.test(e?.message)){state=null;render();}} // 其他錯誤稍後重試
 }
 const worldSpots=[[33498,32738],[33500,32738],[33502,32738],[33504,32738],[33506,32738],[33498,32741],[33500,32741],[33502,32741],[33504,32741],[33506,32741],[33498,32744],[33500,32744],[33502,32744],[33504,32744],[33506,32744],[33496,32738],[33508,32738],[33496,32741],[33508,32741],[33508,32744]];
 async function sendWorld(action){
  while(worldFlight)await worldFlight.catch(()=>{});
  const who=playing(),token=version;if(!who||!online()||!window.TmCloud.worldBoss)throw Error('請登入雲端帳號。');
  const run=worldFlight=window.TmCloud.worldBoss(action,who);
  try{const r=await run;if(token===version&&who===playing()){world=r;worldGot=performance.now();worldMissing=false;if(!r.room&&room){room=null;}render();}return r;}
  catch(e){if(e?.code==='PGRST202'&&token===version){worldMissing=true;render();}throw e;}
  finally{if(worldFlight===run)worldFlight=null;worldAt=performance.now()+(worldMissing?60000:5000);}
 }
 async function enterWorld(){
  const reason=!online()?'競技場需要登入雲端帳號。':CharacterActions.dead?'死亡時無法進場。':window.PlayerStall?.active?'請先收攤再進場。':active()?errors.TM_WORLD_TEAM:'';
  if(reason||moving||notice==='處理中…'){if(reason){notice=reason;render();}return;}
  notice='處理中…';render();const token=version;
  try{
   const r=await sendWorld('enter');if(token!==version||!r.room)return;
   if(!inside()&&!await move(...(worldSpots[r.room.seat]||worldSpots[0]))){sendWorld('leave').catch(()=>{});notice='目前無法傳送，請稍後再試。';render();return;}
   if(token!==version)return;
   room=r.room;notice='';if(typeof closePanel==='function')closePanel();dialog?.close();say('已進入世界 BOSS 戰場。傭兵與寵物在場外等候，離場後會回來。');
  }catch(e){if(token===version){notice=errorText(e);render();}}
 }
 // 場內鎖定（使用者 2026-12-25）：活動結束或人物倒下才能離場（無限大戰另可按戰況欄的「離開」，走 ArenaBattle.askLeave）。與後台斷線超過 30 秒時放行，避免卡在場內
 function locked(){
  if(!inside()||moving||!(room||state?.match?.entered&&entered)||CharacterActions.dead)return false;
  const battle=window.ArenaBattle;return !!battle?.active&&battle.state?.phase!=='end'&&!battle.stale;
 }
 const lockText=()=>window.ArenaBattle?.state&&!ArenaBattle.state.world?'無限大戰內無法傳送，要離場請按左邊戰況欄的「離開」。':'競技場內無法傳送離開，活動結束或倒下後才能離場。';let lockNoteAt=-1e9;
 // 傳送類功能共用：鎖定時提示並回傳 true
 function blockTravel(){if(!locked())return false;const t=performance.now();if(t-lockNoteAt>3000){lockNoteAt=t;window.toast?.(lockText());}return true;}
 async function quitWorld(){
  room=null;world=world&&{...world,room:null};const was=inside();sendWorld('leave').catch(()=>{});
  if(was)await move(...outside);render();return true;
 }
 // force：戰鬥已結算（arena-battle.js），一定送出場外；通知後台失敗時由 tick 再送一次
 async function quit(force=false){
  if(force!==true&&locked()){notice=lockText();render();return false;}
  if(room)return quitWorld();
  const was=inside();
  const ok=await act('leave');if(ok&&was)entered=false;if(was&&(ok||force===true))await move(...outside);
  return ok;
 }
 // 視窗內的離場按鈕：戰鬥中倒下時先結算
 function exit(){if(locked()){if(window.ArenaBattle?.state&&!ArenaBattle.state.world){dialog?.close();ArenaBattle.askLeave();return;}notice=lockText();render();return;}if(window.ArenaBattle?.active){dialog?.close();ArenaBattle.settle();}else quit();}
 function tick(){
  const who=playing(),t=performance.now();
  if(who!==owner){reset();if(!who)return;owner=who;since=t;}
  if(!who)return;
  drawPill();
  const here=inside();
  if(online()&&!flight&&t>=pollAt&&(active()||dialog?.open||!state&&(here||t-since<20000)))send('status').catch(()=>{pollAt=performance.now()+4000;});
  if(online()&&window.TmCloud.worldBoss&&!worldFlight&&t>=worldAt&&!room&&(dialog?.open&&tab==='world'||here&&!world&&!state?.match))sendWorld('status').catch(()=>{});
  if(moving)return;
  if(room){
   if(!here){room=null;world=world&&{...world,room:null};sendWorld('leave').catch(()=>{});say('已離開世界 BOSS 戰場。');render();}
  }else if(here&&world?.room&&!state?.match&&notice!=='處理中…'&&t-worldGot<10000&&!ejectAt)room=world.room; // 場內重新登入：接回原本的空間
  else if(state?.match){
   if(state.match.entered)entered=true;
   if(entered&&!here){entered=false;state={...state,match:null,members:[]};send('leave').catch(()=>{});say('已離開競技場。');render();}
   else if(!entered&&countdown()<=0&&t>=retryAt)enter();
  }else if(here&&t>=retryAt&&(state||t-since>15000)&&(world||worldMissing||!window.TmCloud?.worldBoss||t-since>15000)){ // 沒有場次卻在場內（例如重新登入）：送回場外
   retryAt=t+3000;move(...outside).then(ok=>{if(ok)say('這一場已結束，已返回競技場外。');});
  }
  if(dialog?.open)live();
 }
 // 後台已沒有這個空間（斷線過久或換場）：送回場外，可再進場接續剩餘時間
 function worldLost(){if(!room)return;room=null;world=world&&{...world,room:null};ejectAt=performance.now();say('世界 BOSS 戰場的連線已中斷，剩餘時間內可以再次進場。');move(...outside).finally(()=>{ejectAt=0;});}
 const clock=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
 const status=()=>!state?'':state.match?(state.match.entered?'競技場進行中':'已滿 4 人，'+Math.ceil(countdown()/1000)+' 秒後進場'):state.team?.queued?'配對中 '+clock(state.team.waited*1000+performance.now()-received)+'　等待人數 '+state.waiting:state.team?(state.team.leader?'等待你開始配對':'等待隊長開始配對'):usedUp()?'今日次數已用完，每天 0 點重置':'選擇報名方式'+(state.daily?'　今日剩餘 '+(state.daily.limit-state.daily.used)+' 次':'');
 const long=ms=>{const m=Math.ceil(ms/60000);return m>=1440?Math.floor(m/1440)+' 天 '+Math.floor(m%1440/60)+' 小時':m>=60?Math.floor(m/60)+' 小時 '+m%60+' 分':m+' 分鐘';};
 // 獎勵文字：points＝傭兵點數，items＝[[道具,數量],…]
 const itemName=key=>key==='diamonds'?'鑽石':INTERFACE_CATALOG.items.find(i=>i.kind+':'+i.id===key)?.name||key;
 const prizeText=(points,items)=>[points?Number(points).toLocaleString()+' 傭兵點數':'',...(items||[]).map(([k,c])=>itemName(k)+' × '+Number(c).toLocaleString())].filter(Boolean).join('、');
 function wonText(r){const text=prizeText(r?.paid,r?.gifts);return text&&(r.gifts?.length?text+'（寶物請到信件領取）':text);}
 function prizeList(w){
  const list=el('dl','world-prizes'),line=(name,text)=>list.append(el('dt','',name),el('dd','',text||'無'));
  line('參戰獎勵',prizeText(w.points,w.prize?.all));
  for(const t of w.prize?.tiers||[])line('第 '+(t.from===t.to?t.from:t.from+'～'+t.to)+' 名加發',prizeText(t.points,t.items));
  return list;
 }
 const worldStatus=()=>{
  if(worldMissing||online()&&!window.TmCloud.worldBoss)return '世界 BOSS 尚未開放';if(!world)return online()?'讀取中…':'';
  const gone=performance.now()-worldGot;
  return {none:'目前沒有世界 BOSS',soon:'即將開放　'+long(Math.max(0,world.startsIn-gone))+'後開始',open:'世界 BOSS 開放中'+(world.endsIn!=null?'　剩餘 '+long(Math.max(0,world.endsIn-gone)):''),killed:'這次的世界 BOSS 已被擊敗',ended:'這次的世界 BOSS 已結束'}[world.state]||'';
 };
 function drawPill(){
  const show=!!owner&&!dialog?.open&&(state?.team||state?.match&&!state.match.entered);
  if(!show){if(pill)pill.hidden=true;return;}
  if(!pill){pill=el('button','arena-pill');pill.type='button';pill.onclick=open;document.querySelector('.game').append(pill);}
  pill.hidden=false;pill.textContent='競技場　'+status();
 }
 function live(){const n=dialog?.querySelector('.arena-status');if(n)n.textContent=tab==='world'?worldStatus():status();}
 const button=(text,fn,main)=>{const b=el('button','dc-button'+(main?' arena-main':''),text);b.type='button';b.disabled=notice==='處理中…';b.onclick=fn;return b;};
 function render(){
  if(!dialog?.open)return;
  const body=dialog.querySelector('.dc-body'),draft=body.querySelector('input')?.value||'',focused=document.activeElement?.matches?.('.arena-code input');body.replaceChildren();
  const tabs=el('div','arena-tabs');tabs.setAttribute('role','tablist');
  for(const [id,name]of [['endless','無限大戰'],['world','世界 BOSS']]){const b=el('button',tab===id?'on':'',name);b.type='button';b.setAttribute('role','tab');b.setAttribute('aria-selected',String(tab===id));b.onclick=()=>{if(tab===id||notice==='處理中…')return;tab=id;notice='';worldAt=0;render();};tabs.append(b);}
  body.append(tabs);
  if(tab==='world'){renderWorld(body);return;}
  const mine=active(),members=mine?state.members:[];
  body.append(el('p','arena-status',status()));
  if(state?.team){const code=el('p','arena-room');code.append('隊伍房號　',el('strong','',state.team.code),el('small','','把房號告訴朋友，就能加入你的隊伍'));body.append(code);}
  const grid=el('div','arena-seats');
  for(let i=0;i<size;i++){const m=members[i],card=el('div','arena-seat'+(m?' filled':'')+(m?.me?' me':''));card.append(el('b','',m?m.name:'等待玩家'),el('span','',m?(m.role||'')+(m.leader&&state.team?'・隊長':'')+(m.me?'・你':''):'空位'));grid.append(card);}
  body.append(grid);
  const row=el('div','arena-actions');
  if(!online())row.append(el('p','','競技場需要登入雲端帳號。'));
  else if(state?.match)row.append(button(state.match.entered?'離開競技場':'放棄進場',exit));
  else if(state?.team?.queued)row.append(button('取消配對',()=>act('cancel')),button('離開隊伍',exit));
  else if(state?.team){if(state.team.leader)row.append(button('開始配對',()=>act('queue'),true));row.append(button('離開隊伍',exit));}
  else if(!usedUp()){
   row.append(button('快速配對',()=>act('queue'),true),button('建立隊伍',()=>act('create')));
   const form=el('form','arena-code'),input=el('input');input.inputMode='numeric';input.maxLength=4;input.placeholder='4 位數房號';input.setAttribute('aria-label','隊伍房號');input.value=draft;
   const join=button('加入隊伍',null);join.type='submit';join.onclick=null;form.onsubmit=e=>{e.preventDefault();act('join',{code:input.value.trim()});};form.append(input,join);row.append(form);
   if(focused)setTimeout(()=>input.focus());
  }
  body.append(row);
  const note=el('p','dc-notice',notice);note.setAttribute('role','status');body.append(note);
  const rules=el('ul','arena-rules');for(const text of ['每個帳號每天可以打一次，台灣時間 0 點重置。第 1 關開打才計算，斷線重連回同一場不會多扣。','滿 4 人後，系統會將 4 人同時傳送進奇岩競技場。','可以一個人配對，也可以先組 2～4 人的隊伍。隊伍不會被拆開。','不能帶傭兵與假人隊友，也不能召喚寵物，寵物會留在寵物空間，離場後自動回來。','配對時可以關閉這個視窗繼續遊戲，但請讓遊戲畫面保持開啟。','4 人打同一批怪物，血量與位置同步。前 3 關各 40 隻，第 4 關 BOSS，之後循環。每過一關，怪物與 BOSS 的血量和攻擊都會再提高，沒有最後一關。第 6 關起，怪物與 BOSS 的攻擊必定命中。','每場限時 30 分鐘，從第 1 關開打算起，過關休息也計入，時間到就全員一起結算。倒下後整場無法復活，過關也不會；可以留在場內等全員倒下或時間到一起結算，也可以按「結算離場」先離開。場內倒下不扣經驗。','場內怪物給經驗。每輪前 3 關的小怪會掉寵物經驗卡 +100（3%）與 +200（1%）、武魂結晶（5%）、魔法娃娃成長藥劑（3%）、對盔甲施法的卷軸（0.5%）、對武器施法的卷軸（0.3%）。','每次擊敗 BOSS 必得寵物經驗卡 +500、金幣 10 萬～20 萬、武魂結晶 20～40 個、魔法娃娃成長藥劑 3～5 瓶，另有機率得到對盔甲施法的卷軸（30%）、對武器施法的卷軸（20%）、喚醒石（3%）、鑽石抽獎卷（1%）。','站著的玩家各自獲得，倒下時沒有。請先留背包空間。','場內不能使用瞬間移動、回家卷軸與其他傳送。還站著時可以按左邊戰況欄的「離開」提前離場，離場後無法回到同一場，次數也不會退回。'])rules.append(el('li','',text));
  body.append(rules);
 }
 function renderWorld(body){
  body.append(el('p','arena-status',worldStatus()));
  const w=world,npc=w&&islandMonsterTemplates[w.npc],n=v=>Number(v).toLocaleString();
  const row=el('div','arena-actions');
  if(!online())row.append(el('p','','競技場需要登入雲端帳號。'));
  else if(room)row.append(button('離開戰場',exit));
  else if(w?.state==='open'){
   if(w.resume)row.append(button('回到戰場',enterWorld,true));
   else if(w.daily.used>=w.daily.limit)row.append(el('p','','今日次數已用完，每天 0 點重置'));
   else row.append(button('立即進場',enterWorld,true),el('p','','今日剩餘 '+(w.daily.limit-w.daily.used)+' 次'));
  }
  else if(w?.state==='soon'){const wait=button('尚未開放',()=>{},true);wait.disabled=true;row.append(wait,el('p','','時間到後，這裡會變成「立即進場」'));}
  body.append(row);const note=el('p','dc-notice',notice);note.setAttribute('role','status');body.append(note);
  if(w&&npc&&w.state!=='none'){
   const card=el('div','world-boss'),bar=el('i'),fill=el('u');fill.style.width=Math.max(0,Math.min(100,w.hp/w.max*100))+'%';bar.append(fill);
   card.append(el('b','',npc.name.replace(/^[\[【]BOSS[\]】]\s*/i,'')),el('small','','全服共用血量'),bar,el('span','',n(w.hp)+' / '+n(w.max)));body.append(card);
   body.append(el('p','world-info','每次 '+w.minutes+' 分鐘　每天 '+w.daily.limit+' 次　BOSS 被擊敗時發獎'),prizeList(w));
  }
  if(w?.mine?.damage)body.append(el('p','world-info','你的傷害 '+n(w.mine.damage)+(w.mine.place?'　第 '+n(w.mine.place)+' 名':'')+(wonText(w.mine)?'　已獲得 '+wonText(w.mine):'')));
  if(w?.rank?.length){const list=el('ol','world-rank');for(const r of w.rank){const li=el('li');li.append(el('b','',r.name),el('span','',n(r.damage)));list.append(li);}body.append(el('h3','world-title','傷害排行'),list);}
  const rules=el('ul','arena-rules');for(const text of ['不用組隊，開放期間可以直接進場。','全服玩家一起扣同一條血，BOSS 被擊敗後這一場就結束。','進場後同空間的玩家自動組成一隊，體力回復術與生命的祝福不限距離，全隊都補得到。','為了減少卡頓，場內不顯示其他玩家的名字與傷害數字。','同一個空間最多 20 人，額滿會自動開新的空間，BOSS 血量仍然共用。','BOSS 被擊敗時，這一場打過 BOSS 的玩家都拿到參戰獎勵，傷害排行在名次內的另外加發。不在場內或已下線也會發放，寶物請到「信件」領取。','進場後開始計時並計算次數。時間內倒下離場或斷線，可以再進場接續剩餘時間。','場內不能使用瞬間移動、回家卷軸與其他傳送。活動結束或倒下後才能結算離場。','倒下 10 秒後在場內滿血復活，也可以按「結算離場」離開。場內倒下不扣經驗。','不能帶傭兵與假人隊友，也不能召喚寵物，寵物會留在寵物空間，離場後自動回來。場內怪物給經驗，不掉落道具。'])rules.append(el('li','',text));
  body.append(rules);
 }
 function open(){
  if(!playing()||dialog?.open)return;
  const box=dialog=el('dialog','diamond-commerce daily-check-in arena-window');box.setAttribute('aria-label','奇岩競技場');
  const head=el('div','dc-heading'),close=el('button','dc-close','✕');close.type='button';close.setAttribute('aria-label','關閉競技場視窗');close.onclick=()=>box.close();
  head.append(el('strong','','奇岩競技場'),close);box.append(head,el('div','dc-body'));
  box.addEventListener('close',()=>{box.remove();if(dialog===box)dialog=null;drawPill();});
  document.querySelector('.game').append(box);if(room)tab='world';else if(active())tab='endless';box.showModal();pollAt=0;worldAt=0;render();drawPill();
 }
 setInterval(tick,300);
 return {open,isInside,quit,blockTravel,get locked(){return locked();},worldLost,wonText,refresh:()=>{pollAt=0;},
  // 進場後的場次；arena-battle.js 依此開始同步
  get battle(){const m=state?.match;if(room)return inside()&&online()?{id:room.id,seat:room.seat,character:playing(),world:true}:null;return m?.entered&&entered&&inside()&&online()?{id:m.id,seat:m.seat,character:playing()}:null;},
  get inside(){return inside();},get state(){return state;},
  // 場內只顯示同一場的玩家
  hides:name=>room?inside()&&!window.ArenaBattle?.state?.players.some(p=>p.name===name):inside()&&!!state?.match&&!state.members.some(m=>m.name===name)};
})();
