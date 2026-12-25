const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,'data',f),'utf8');
function start(at){
 let clock=1000,tick;const calls=[],moves=[];
 const node=()=>({append(){},set onclick(v){},textContent:'',hidden:false});
 const g={islandMonsterSpawns:[],islandMonsterTemplates:{},TELEPORTER_DATA:{routes:[]},NATIVE_NPC_DIALOGS:{html:{},actions:{}},
  document:{createElement:node,querySelector:node,activeElement:null},performance:{now:()=>clock},movementTime:()=>clock,setInterval:f=>{tick=f;},setTimeout,
  gameFlowState:'playing',activeCharacterId:'a',activeMapId:at[0],worldX:at[1],worldY:at[2],CharacterActions:{dead:false},closePanel(){},resetMovementState(){},recenter(){},
  WorldMaps:{prepare:async()=>{},activate:m=>{g.activeMapId=m;},arrived(){}},IslandMonsters:{playEffect(){}},
  OwnedInventory:{snapshot:[],applyChange:(s,{position:p})=>{g.worldX=p.x;g.worldY=p.y;moves.push([p.x,p.y]);return true;}},
  reply:{ready:true,waiting:0,team:null,match:null,members:[]},
  TmCloud:{signedIn:true,offlineOnly:false,arena:async action=>{calls.push(action);if(action==='enter')g.reply={...g.reply,match:{...g.reply.match,entered:true}};if(action==='leave')g.reply={...g.reply,match:null,members:[]};return structuredClone(g.reply);}}};
 g.window=g;vm.createContext(g);vm.runInContext(read('colosseum.js'),g);
 return {g,calls,moves,run:async(ms,times=1)=>{for(let i=0;i<times;i++){clock+=ms;tick();await new Promise(r=>setTimeout(r));}}};
}
const members=['P1','P2','P3','P4'].map((name,i)=>({name,me:!i}));
test('奇岩競技場：場外管理員已移除，場內警衛可免費離場',()=>{
 const {g}=start([4,33000,33000]),C=g.Colosseum;
 assert.deepEqual(g.islandMonsterSpawns.map(s=>s.npcId),[50008]);assert.ok(C.isInside(4,...g.islandMonsterSpawns[0].point));
 const r=g.TELEPORTER_DATA.routes;assert.equal(r.length,1);assert.equal(r[0].price,0);assert.equal(C.isInside(4,r[0].x,r[0].y),false);assert.equal(C.isInside(70,33500,32738),false);
 assert.ok(g.NATIVE_NPC_DIALOGS.html['giran-arena-out'].includes('action="'+r[0].action+'"'));
});
test('滿 4 人倒數結束才進場；離場後通知後台',async()=>{
 const s=start([4,33000,33000]);s.g.reply={...s.g.reply,match:{id:'m',seat:2,entered:false,startsIn:3000},members};
 // open() 需要畫面元件，這裡只驗證流程
 s.g.document.createElement=()=>({append(){},replaceChildren(){},setAttribute(){},addEventListener(){},showModal(){},close(){},remove(){},querySelector:()=>null,style:{}});
 await s.run(300).catch(()=>{});assert.equal(s.moves.length,0);assert.equal(s.g.Colosseum.inside,false);
 s.g.reply.match.startsIn=0;await s.run(1600,3);assert.deepEqual(s.moves,[[33500,32742]]);assert.ok(s.calls.includes('enter'));assert.equal(s.g.Colosseum.inside,true);
 assert.equal(s.g.Colosseum.hides('別人'),true);assert.equal(s.g.Colosseum.hides('P2'),false);
 s.g.worldX=33499;s.g.worldY=32766;await s.run(300,2);assert.equal(s.calls.at(-1),'leave');assert.equal(s.moves.length,1);
});
test('沒有場次卻在場內會送回場外；離線帳號不送請求',async()=>{
 const a=start([4,33500,32738]);await a.run(3100,3);assert.deepEqual(a.moves,[[33499,32766]]);
 const b=start([4,33000,33000]);b.g.TmCloud.offlineOnly=true;await b.run(3000,3);assert.equal(b.calls.length,0);
});
test('競技場接入：目錄按鈕、傭兵與假人限制、載入順序',()=>{
 const h=fs.readFileSync(path.join(root,'index.html'),'utf8');assert.ok(h.indexOf('data/colosseum.js')>h.indexOf('data/native-npc-dialogs.js'));assert.ok(h.includes('data/colosseum.css'));
 assert.ok(/'寵物欄', '🥚', 'pets'\], \['競技場', '⚔', 'arena'\]/.test(read('reference-menu.js')));
 for(const f of ['mercenary.js','npc-social.js','fake-players.js'])assert.ok(read(f).includes('window.Colosseum?.inside'),f);
});

test('場內鎖定：活動結束或倒下才能離場，斷線過久放行',async()=>{
 const s=start([4,33500,32738]),{g}=s,C=g.Colosseum,toasts=[];g.toast=t=>toasts.push(t);
 g.reply={...g.reply,match:{id:'m',seat:0,entered:true,startsIn:0},members};
 assert.equal(C.locked,false);await s.run(300,3);
 g.ArenaBattle={active:true,stale:false,state:{phase:'fight'}};
 for(const phase of ['wait','rest','fight']){g.ArenaBattle.state.phase=phase;assert.equal(C.locked,true,phase);}
 assert.equal(C.blockTravel(),true);assert.equal(C.blockTravel(),true);assert.equal(toasts.length,1,'提示不重複洗版');
 assert.equal(await C.quit(),false);assert.equal(s.moves.length,0);assert.ok(!s.calls.includes('leave'));
 g.CharacterActions.dead=true;assert.equal(C.locked,false);g.CharacterActions.dead=false;
 g.ArenaBattle.stale=true;assert.equal(C.locked,false);g.ArenaBattle.stale=false;
 g.ArenaBattle.state.phase='end';assert.equal(C.locked,false);assert.equal(C.blockTravel(),false);
 g.ArenaBattle.state.phase='fight';await C.quit(true);assert.deepEqual(s.moves,[[33499,32766]],'結算後一定送出場外');assert.equal(C.locked,false);
});
test('所有傳送途徑都檢查場內鎖定，且在扣道具或魔力之前',()=>{
 const order=(f,a,b)=>{const t=read(f),i=t.indexOf(a);assert.ok(i>=0,f);assert.ok(i<t.indexOf(b,i),f+' 順序');};
 order('teleport-scrolls.js','Colosseum?.blockTravel()','applyChange');order('tower-scrolls.js','Colosseum?.blockTravel()','OwnedInventory.snapshot');
 order('class-buffs.js','Colosseum?.blockTravel()','OwnedInventory.castCost(skill)');order('portable-teleport.js','Colosseum?.locked','OwnedInventory.snapshot');
 order('teleporter-services.js','Colosseum?.locked','applyChange');order('auto-potion.js','!window.Colosseum?.locked&&','TeleportScrolls.use');
 const a=read('assist-system.js');for(const f of ['function teleport(){if(window.Colosseum?.locked)','function escape(now){if(!state.escape||window.Colosseum?.locked','function danger(now,auto){if(!state.dangerOn||window.Colosseum?.locked'])assert.ok(a.includes(f),f);
 assert.ok(read('island-npc-ai.js').includes('ArenaBattle.settle()'));
});
