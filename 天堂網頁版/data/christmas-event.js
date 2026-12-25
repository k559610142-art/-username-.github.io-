// 聖誕活動（使用者 2026-12-25）：歐瑞與水晶洞穴打怪掉落麋鹿之心（期間限定），歐瑞村的聖誕精靈用麋鹿之心把耶誕鈴鐺強化到 +9。
// 活動時間、掉落率、每級消耗與能力都改這裡。說明在 專案結構.txt「聖誕活動」。
window.ChristmasEvent=(()=>{
 const HEART=350101,BELL=21230,heartKey='etcitem:'+HEART,bellKey='armor:'+BELL;
 const start=Date.parse('2026-12-25T00:00:00+08:00'),end=Date.parse('2027-01-11T00:00:00+08:00'); // 台灣時間，2027-01-10 整天都算
 const chance=50000; // 每百萬次；5%，每次 1 個，不受掉落倍率影響
 const areas=[[33856,32192,33920,32738],[33920,32128,34303,32738]],caves=new Set([72,73,74]); // 歐瑞（回村範圍）、水晶洞穴 1～3 樓
 // 各級累計加成（不含鈴鐺本身能力）。防禦 AC 由遊戲原本的防具強化規則每級 −1，不寫在這裡。
 const levels=[
  {cost:0},
  {cost:10,hp:50,mp:20},
  {cost:20,hp:100,mp:40,dmg:1},
  {cost:30,hp:150,mp:60,dmg:1,sp:1,mr:2},
  {cost:50,hp:200,mp:80,dmg:2,sp:1,mr:2,dr:1},
  {cost:80,hp:250,mp:100,dmg:3,hit:1,sp:1,mr:4,dr:1},
  {cost:120,hp:300,mp:120,dmg:4,hit:2,sp:2,mr:4,dr:1},
  {cost:180,hp:350,mp:150,dmg:5,hit:3,sp:2,mr:6,dr:2},
  {cost:260,hp:420,mp:180,dmg:6,hit:4,sp:3,mr:8,dr:3},
  {cost:350,hp:500,mp:220,dmg:8,hit:6,sp:4,mr:12,dr:4}
 ],max=levels.length-1;
 const npc={id:990920,gfx:990920,name:'聖誕精靈',x:34058,y:32274,heading:4};
 const active=(now=Date.now())=>now>=start&&now<end;
 const inArea=(map,x,y)=>caves.has(map)||map===4&&areas.some(([a,b,c,d])=>x>=a&&x<=c&&y>=b&&y<=d);
 // 打倒當下的位置；掉寶預覽沒有即時位置時用生怪點。
 // 離線掛機（offline-idle.js）：killedAt＝推算的擊殺時間，eventArea＝依掛機時在活動區域內的擊殺比例決定
 function drops(mob,template,now=mob?.killedAt){
  const s=mob?.spawn;
  if(!s||template?.kind!=='L1Monster'||s.resident||s.ally||s.bot||s.quest||s.decoration||s.arena||!active(now))return [];
  if(!(mob.eventArea??inArea(s.mapId??window.activeMapId??0,mob.x??s.point?.[0],mob.y??s.point?.[1])))return [];
  return [{id:HEART,min:1,max:1,chance,fixedRate:true}];
 }
 const level=e=>Math.max(0,Math.min(max,Math.trunc(e?.enchant||0)));
 const cache=[];
 function present(item,entry){
  const n=level(entry),t=levels[n];
  if(!n||item?.kind!=='armor'||item.id!==BELL)return item;
  if(cache[n]?.from===item)return cache[n].item;
  const b=item.bonuses||{},r=item.sourceRules||{},plus=(k,v)=>(Number(r[k])||0)+(v||0);
  const out={...item,bonuses:{...b,hp:(b.hp||0)+t.hp,mp:(b.mp||0)+t.mp},sourceRules:{...r,
   dmg_modifier:plus('dmg_modifier',t.dmg),bow_dmg_modifier:plus('bow_dmg_modifier',t.dmg),
   hit_modifier:plus('hit_modifier',t.hit),bow_hit_modifier:plus('bow_hit_modifier',t.hit),
   add_sp:plus('add_sp',t.sp),m_def:plus('m_def',t.mr),damage_reduction:plus('damage_reduction',t.dr)}};
  cache[n]={from:item,item:out};
  return out;
 }
 const names=[['hp','HP'],['mp','MP'],['dmg','近／遠距離傷害'],['hit','近／遠距離命中'],['sp','魔攻 SP'],['mr','魔防 MR'],['dr','傷害減免']];
 // 從上一級升到 n 級時多出來的能力
 function gain(n){return ['防禦 AC −1',...names.map(([k,label])=>[label,(levels[n][k]||0)-(levels[n-1][k]||0)]).filter(([,v])=>v).map(([label,v])=>label+' +'+v)].join('、');}
 function total(n){return n?['防禦 AC −'+n,...names.filter(([k])=>levels[n][k]).map(([k,label])=>label+' +'+levels[n][k])].join('、'):'尚未強化';}
 const usableHeart=r=>r.key===heartKey&&!r.slot&&!r.locked;
 const hearts=()=>OwnedInventory.snapshot.filter(usableHeart).reduce((n,r)=>n+r.count,0);
 const bells=()=>OwnedInventory.items.filter(e=>e.key===bellKey);
 const nearby=()=>window.gameFlowState==='playing'&&!CharacterActions.dead&&window.activeMapId===4&&Math.max(Math.abs(worldX-npc.x),Math.abs(worldY-npc.y))<=12;
 // 成功率 100%。回傳 {ok,text}
 function enhance(uid,expected){
  const fail=text=>({ok:false,text});
  if(!nearby())return fail('請靠近歐瑞村的聖誕精靈。');
  const rows=OwnedInventory.snapshot,row=rows.find(r=>r.uid===uid);
  if(!row||row.key!==bellKey||row.count!==1)return fail('找不到這個耶誕鈴鐺，請重新選擇。');
  if(row.weaponBlessing==='damaged')return fail('請先修復毀損的耶誕鈴鐺。');
  const now=Math.trunc(row.enchant||0);
  if(now!==expected)return fail('耶誕鈴鐺的狀態已變更，請重新選擇。');
  if(now<0||now>=max)return fail('耶誕鈴鐺已達強化上限 +'+max+'。');
  let need=levels[now+1].cost;
  if(hearts()<need)return fail('麋鹿之心不足，需要 '+need+' 個。');
  for(const r of rows)if(need&&usableHeart(r)){const n=Math.min(need,r.count);r.count-=n;need-=n;}
  row.enchant=now+1;
  if(!OwnedInventory.applyChange(rows.filter(r=>r.count>0),{skipAutoSell:true}))return fail('儲存失敗，沒有消耗麋鹿之心。');
  return {ok:true,text:'強化成功，耶誕鈴鐺變成 +'+(now+1)+'。'};
 }
 if(typeof document==='undefined'||typeof islandMonsterSpawns==='undefined')return {levels,max,start,end,active,inArea,drops,present,enhance,gain,total,npc};

 const bell=INTERFACE_CATALOG.items.find(i=>i.kind==='armor'&&i.id===BELL);
 if(bell)bell.enchantNote='卷軸無效，由歐瑞村聖誕精靈強化，最高 +'+max;
 const sheet='christmas-elf-118.webp',idle=[0,1,2,3,4,5].map(i=>[sheet,-14,-100,74,118,i===0||i===3?420:180,i*76,0,456]);
 nativeMonsterFiles.add(sheet);
 islandMonsterFrames[npc.gfx]=Object.fromEntries([0,1,2,3,4,5,6,7].map(d=>['d'+d+'/idle',idle]));
 const template=islandMonsterTemplates[npc.id]={...islandMonsterTemplates[50008],name:npc.name,gfx:npc.gfx,kind:'L1Merchant'};
 islandMonsterSpawns.push({spawnId:950000000+npc.id,zone:npc.name,count:1,npcId:npc.id,mapId:4,resident:true,group:0,point:[npc.x,npc.y],random:[0,0],bounds:[npc.x,npc.y,npc.x,npc.y],heading:npc.heading,respawn:[0,0],movement:0,npc:template});
 NATIVE_NPC_DIALOGS.html['christmas-elf']='<p>聖誕快樂！帶麋鹿之心來，我就能把你的耶誕鈴鐺變得更強。</p>';
 NATIVE_NPC_DIALOGS.actions[npc.id]={normal:'christmas-elf',chaotic:'christmas-elf',teleport:'',teleportA:'',currency:40308};

 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 let choice='',notice='';
 function open(){choice='';notice='';return render();}
 function render(){
  if(!nearby()){toast('請靠近歐瑞村的聖誕精靈。');return false;}
  NativeNpcDialogs.show(npc.id,'christmas-elf');
  const host=document.querySelector('#panelContent .native-dialog');if(!host)return false;
  host.classList.add('xmas-elf');
  const art=el('img','xmas-art');art.src='assets/interface/christmas-elf.webp?v=1';art.alt='抱著禮物的聖誕精靈';host.prepend(art);
  const info=el('div','xmas-info');info.append(...[...host.children].filter(n=>n!==art));host.append(info);
  info.append(el('p','xmas-note',active()?'活動期間：即日起到 2027 年 1 月 10 日。在歐瑞與水晶洞穴打怪，有 '+chance/10000+'% 機率掉落麋鹿之心，離線掛機也能取得。':Date.now()<start?'麋鹿之心的掉落活動尚未開始。':'麋鹿之心的掉落活動已結束，手上的麋鹿之心仍可用來強化。'));
  const have=hearts(),list=bells();
  if(!list.some(e=>e.uid===choice))choice=(list.find(e=>e.slot)||list[0])?.uid||'';
  if(list.length>1){
   const pick=el('div','xmas-pick');
   for(const e of list){const b=el('button','',OwnedInventory.displayName(e,{showZero:true})+(e.slot?'（穿戴中）':''));b.type='button';b.setAttribute('aria-pressed',String(e.uid===choice));b.onclick=()=>{choice=e.uid;notice='';render();};pick.append(b);}
   info.append(pick);
  }
  const target=list.find(e=>e.uid===choice),now=target?level(target):-1;
  info.append(el('p','xmas-have','持有麋鹿之心：'+have.toLocaleString()+' 個'));
  if(!target)info.append(el('p','','你身上沒有耶誕鈴鐺。'));
  else{
   info.append(el('p','','目前 +'+now+'：'+total(now)));
   if(now>=max)info.append(el('p','xmas-have','已達強化上限 +'+max+'。'));
   else{
    const need=levels[now+1].cost,b=el('button','xmas-go','強化到 +'+(now+1)+'（麋鹿之心 '+need+' 個）');b.type='button';b.disabled=have<need;
    b.onclick=()=>{b.disabled=true;const r=enhance(target.uid,Math.trunc(target.enchant||0));notice=r.text;if(r.ok)window.GameChat?.say(r.text,'system');if(!render())return;};
    info.append(b);
    if(have<need)info.append(el('p','xmas-note','還差 '+(need-have)+' 個麋鹿之心。'));
   }
  }
  const status=el('p','xmas-status',notice);status.setAttribute('role','status');info.append(status);
  const table=el('table','xmas-table'),head=el('tr');for(const t of ['等級','麋鹿之心','新增能力']){const th=el('th','',t);th.scope='col';head.append(th);}table.append(head);
  for(let n=1;n<=max;n++){const tr=el('tr',n===now+1?'next':n<=now?'done':'');tr.append(el('td','','+'+n),el('td','',String(levels[n].cost)),el('td','',gain(n)));table.append(tr);}
  host.append(table,el('p','xmas-note','強化必定成功，能力逐級累加。'));
  return true;
 }
 document.head.append(el('style','',`.native-dialog.xmas-elf{display:grid;grid-template-columns:minmax(120px,210px) 1fr;gap:12px;align-items:start}
 .xmas-elf .xmas-art{width:100%;border:1px solid #a28b55;border-radius:6px}.xmas-elf .xmas-info p{margin:0 0 6px;line-height:1.5}
 .xmas-elf .xmas-note{font-size:14px;color:#c9c0a6}.xmas-elf .xmas-have{color:#ffe2a0}.xmas-elf .xmas-status{min-height:1.5em;color:#9be8a6}
 .xmas-elf button:disabled{opacity:.5}.xmas-elf .xmas-pick button[aria-pressed=true]{border-color:#ffe2a0!important;background:#7a2626!important}
 .xmas-elf .xmas-table,.xmas-elf>.xmas-note{grid-column:1/-1}.xmas-elf .xmas-table{width:100%;border-collapse:collapse;font-size:14px;line-height:1.4}
 .xmas-elf th,.xmas-elf td{padding:5px 8px;border-bottom:1px solid #a28b5555;text-align:left}.xmas-elf td:nth-child(-n+2),.xmas-elf th{white-space:nowrap}
 .xmas-elf tr.done{color:#8d8874}.xmas-elf tr.next{background:#7a262655;color:#ffe2a0}
 @media(max-width:520px){.native-dialog.xmas-elf{grid-template-columns:104px 1fr}}`));
 return {levels,max,start,end,active,inArea,drops,present,enhance,gain,total,npc,open};
})();
