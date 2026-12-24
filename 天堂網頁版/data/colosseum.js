// 奇岩競技場（使用者 2026-12-24）：目錄「競技場」報名 → 組隊／配對滿 4 人 → 同時傳送進場。
// 報名與配對由後台 tm_arena 管理（tools/supabase/tianmo-arena.sql）。場內不可帶傭兵，可以帶寵物。無限大賽之後也接在這支。
window.Colosseum=(()=>{
 const bounds=[33491,32721,33519,32748],size=4,outside=[33499,32766],seats=[[33500,32738],[33504,32738],[33500,32742],[33504,32742]];
 const guard={id:50008,name:'競技場警衛',gfx:148,x:33500,y:32747,heading:4}; // 場內出口，外觀與編號照原版
 islandMonsterSpawns.push({spawnId:950000000+guard.id,zone:guard.name,count:1,npcId:guard.id,mapId:4,resident:true,group:0,point:[guard.x,guard.y],random:[0,0],bounds:[guard.x,guard.y,guard.x,guard.y],heading:guard.heading,respawn:[0,0],movement:0,npc:{...islandMonsterTemplates[guard.id],name:guard.name,gfx:guard.gfx}});
 NATIVE_NPC_DIALOGS.html['giran-arena-out']='<body><p>你要離開競技場嗎？離開後無法回到這一場。</p><br><a action="teleport giran-arena-out">離開競技場</a></body>';
 NATIVE_NPC_DIALOGS.actions[guard.id]={normal:'giran-arena-out',chaotic:'giran-arena-out',teleport:'',teleportA:'',currency:40308};
 TELEPORTER_DATA.routes.push({npcId:guard.id,action:'teleport giran-arena-out',name:'奇岩競技場外',x:outside[0],y:outside[1],mapId:4,heading:5,price:0});

 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const say=text=>window.GameChat?.say(text,'system');
 const playing=()=>window.gameFlowState==='playing'&&window.activeCharacterId||null;
 const online=()=>{const c=window.TmCloud;return !!c?.arena&&c.signedIn&&!c.offlineOnly;};
 const isInside=(map,x,y)=>map===4&&x>=bounds[0]&&y>=bounds[1]&&x<=bounds[2]&&y<=bounds[3];
 const inside=()=>!!playing()&&isInside(window.activeMapId||0,Math.round(worldX),Math.round(worldY));
 const errors={TM_ARENA_CODE:'找不到這個隊伍，請確認 4 位數房號。',TM_ARENA_FULL:'這個隊伍已滿 4 人。',TM_ARENA_QUEUED:'這個隊伍正在配對，請隊長先取消配對。',
  TM_ARENA_LEADER:'只有隊長可以開始配對。',TM_ARENA_DAILY:'今天的次數已用完，每天 0 點重置（台灣時間）。',TM_ARENA_BUSY:'目前無法報名，請先離開上一場。',TM_ARENA_GONE:'這一場已結束。',TM_CHARACTER_DISABLED:'此角色已停用，請聯絡 GM。'};
 const errorText=e=>errors[Object.keys(errors).find(k=>String(e?.message).includes(k))]||(e?.code==='PGRST202'?'競技場報名尚未開放。':'連線失敗，請再試一次。');

 let owner=null,state=null,received=0,pollAt=0,flight=null,moving=false,retryAt=0,since=0,entered=false,dialog=null,notice='',pill=null,version=0;
 function reset(){owner=null;state=null;pollAt=0;entered=false;notice='';version++;dialog?.close();drawPill();}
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
  try{await send('enter');if(!state?.match?.entered)return;entered=true;dialog?.close();say('已進入奇岩競技場。傭兵在場外等候，離場後會回來。');}
  catch(e){if(/TM_ARENA_GONE/.test(e?.message)){state=null;render();}} // 其他錯誤稍後重試
 }
 async function quit(){
  const was=inside();
  const ok=await act('leave');if(ok&&was){entered=false;await move(...outside);}
  return ok;
 }
 function tick(){
  const who=playing(),t=performance.now();
  if(who!==owner){reset();if(!who)return;owner=who;since=t;}
  if(!who)return;
  drawPill();
  const here=inside();
  if(online()&&!flight&&t>=pollAt&&(active()||dialog?.open||!state&&(here||t-since<20000)))send('status').catch(()=>{pollAt=performance.now()+4000;});
  if(moving)return;
  if(state?.match){
   if(state.match.entered)entered=true;
   if(entered&&!here){entered=false;state={...state,match:null,members:[]};send('leave').catch(()=>{});say('已離開競技場。');render();}
   else if(!entered&&countdown()<=0&&t>=retryAt)enter();
  }else if(here&&t>=retryAt&&(state||t-since>15000)){ // 沒有場次卻在場內（例如重新登入）：送回場外
   retryAt=t+3000;move(...outside).then(ok=>{if(ok)say('這一場已結束，已返回競技場外。');});
  }
  if(dialog?.open)live();
 }
 const clock=ms=>{const s=Math.floor(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
 const status=()=>!state?'':state.match?(state.match.entered?'競技場進行中':'已滿 4 人，'+Math.ceil(countdown()/1000)+' 秒後進場'):state.team?.queued?'配對中 '+clock(state.team.waited*1000+performance.now()-received)+'　等待人數 '+state.waiting:state.team?(state.team.leader?'等待你開始配對':'等待隊長開始配對'):usedUp()?'今日次數已用完，每天 0 點重置':'選擇報名方式'+(state.daily?'　今日剩餘 '+(state.daily.limit-state.daily.used)+' 次':'');
 function drawPill(){
  const show=!!owner&&!dialog?.open&&(state?.team||state?.match&&!state.match.entered);
  if(!show){if(pill)pill.hidden=true;return;}
  if(!pill){pill=el('button','arena-pill');pill.type='button';pill.onclick=open;document.querySelector('.game').append(pill);}
  pill.hidden=false;pill.textContent='競技場　'+status();
 }
 function live(){const n=dialog?.querySelector('.arena-status');if(n)n.textContent=status();}
 const button=(text,fn,main)=>{const b=el('button','dc-button'+(main?' arena-main':''),text);b.type='button';b.disabled=notice==='處理中…';b.onclick=fn;return b;};
 function render(){
  if(!dialog?.open)return;
  const body=dialog.querySelector('.dc-body'),draft=body.querySelector('input')?.value||'',focused=document.activeElement?.matches?.('.arena-code input');body.replaceChildren();
  const mine=active(),members=mine?state.members:[];
  body.append(el('p','arena-status',status()));
  if(state?.team){const code=el('p','arena-room');code.append('隊伍房號　',el('strong','',state.team.code),el('small','','把房號告訴朋友，就能加入你的隊伍'));body.append(code);}
  const grid=el('div','arena-seats');
  for(let i=0;i<size;i++){const m=members[i],card=el('div','arena-seat'+(m?' filled':'')+(m?.me?' me':''));card.append(el('b','',m?m.name:'等待玩家'),el('span','',m?(m.role||'')+(m.leader&&state.team?'・隊長':'')+(m.me?'・你':''):'空位'));grid.append(card);}
  body.append(grid);
  const row=el('div','arena-actions');
  if(!online())row.append(el('p','','競技場需要登入雲端帳號。'));
  else if(state?.match)row.append(button(state.match.entered?'離開競技場':'放棄進場',quit));
  else if(state?.team?.queued)row.append(button('取消配對',()=>act('cancel')),button('離開隊伍',quit));
  else if(state?.team){if(state.team.leader)row.append(button('開始配對',()=>act('queue'),true));row.append(button('離開隊伍',quit));}
  else if(!usedUp()){
   row.append(button('快速配對',()=>act('queue'),true),button('建立隊伍',()=>act('create')));
   const form=el('form','arena-code'),input=el('input');input.inputMode='numeric';input.maxLength=4;input.placeholder='4 位數房號';input.setAttribute('aria-label','隊伍房號');input.value=draft;
   const join=button('加入隊伍',null);join.type='submit';join.onclick=null;form.onsubmit=e=>{e.preventDefault();act('join',{code:input.value.trim()});};form.append(input,join);row.append(form);
   if(focused)setTimeout(()=>input.focus());
  }
  body.append(row);
  const note=el('p','dc-notice',notice);note.setAttribute('role','status');body.append(note);
  const rules=el('ul','arena-rules');for(const text of ['每個帳號每天可以打一次，台灣時間 0 點重置。第 1 關開打才計算，斷線重連回同一場不會多扣。','滿 4 人後，系統會將 4 人同時傳送進奇岩競技場。','可以一個人配對，也可以先組 2～4 人的隊伍。隊伍不會被拆開。','不能帶傭兵與假人隊友，可以帶寵物。','配對時可以關閉這個視窗繼續遊戲，但請讓遊戲畫面保持開啟。','4 人打同一批怪物，血量與位置同步。前 3 關各 40 隻，第 4 關 BOSS，之後循環並越來越強。','倒下的隊友會在過關後復活，場內倒下不扣經驗；全員倒下或時間到就結束。','場內怪物給經驗，不掉落道具。','離場請找場內的競技場警衛。傳送離開後無法回到同一場。'])rules.append(el('li','',text));
  body.append(rules);
 }
 function open(){
  if(!playing()||dialog?.open)return;
  const box=dialog=el('dialog','diamond-commerce daily-check-in arena-window');box.setAttribute('aria-label','奇岩競技場報名');
  const head=el('div','dc-heading'),close=el('button','dc-close','✕');close.type='button';close.setAttribute('aria-label','關閉競技場視窗');close.onclick=()=>box.close();
  head.append(el('strong','','奇岩競技場'),close);box.append(head,el('div','dc-body'));
  box.addEventListener('close',()=>{box.remove();if(dialog===box)dialog=null;drawPill();});
  document.querySelector('.game').append(box);box.showModal();pollAt=0;render();drawPill();
 }
 setInterval(tick,300);
 return {open,isInside,quit,refresh:()=>{pollAt=0;},
  // 進場後的場次；arena-battle.js 依此開始同步
  get battle(){const m=state?.match;return m?.entered&&entered&&inside()&&online()?{id:m.id,seat:m.seat,character:playing()}:null;},
  get inside(){return inside();},get state(){return state;},
  // 場內只顯示同一場的玩家
  hides:name=>inside()&&!!state?.match&&!state.members.some(m=>m.name===name)};
})();
