const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
test('倒數最後一刻重生的怪優先於卷軸',()=>{
 const {start,c,step,list,a}=setup();list.length=0;start();step(2900);
 list.push(a);step(100);assert.equal(c.selected,a);assert.equal(c.OwnedInventory.items[0].count,6);
});
test('48 格直線追怪重用路線，長路不被十秒計時中斷',()=>{
 const {c,a,list,start,step}=setup();list.pop();a.x=48;
 let checks=0;c.canTraverse=()=>{checks++;return true};
 c.startAutoNavigation=path=>{c.navigationPath=path;return true};
 start();assert.equal(c.selected,a);assert.equal(c.navigationPath.length,47);assert.ok(checks<=50);
 for(let i=0;i<14;i++){
  [c.worldX,c.worldY]=c.navigationPath.shift();assert.equal(step(1000),'追怪中');assert.equal(c.selected,a);
 }
 assert.equal(step(5000),'重新索敵');
});
test('繞牆分幀搜尋，不能穿越牆面或傳送點，停止 AUTO 後不再選怪',()=>{
 for(const stop of [false,true]){
  const {c,a,list,start,step}=setup();list.pop();a.x=12;
  const frames=[];let ms=0;c.performance.now=()=>ms++;
  c.requestAnimationFrame=f=>frames.push(f);
  c.canTraverse=(x,y,dx,dy)=>x+dx!==5||y+dy===4||y+dy===1;
  c.autoPortalStep=(x,y,nx,ny)=>!(nx===5&&ny===1);
  c.startAutoNavigation=path=>{c.navigationPath=path;return true};
  start();assert.ok(frames.length);assert.equal(c.selected,undefined);
  if(stop)c.combat.stop();
  for(let i=0;i<300&&frames.length;i++)frames.shift()();
  assert.equal(frames.length,0);step(100);
  if(stop){assert.equal(c.selected,undefined);assert.equal(c.navigationPath.length,0)}
  else{assert.equal(c.selected,a);assert.ok(c.navigationPath.some(([x,y])=>x===5&&y===4))}
 }
});
test('不可達的優先目標不會蓋過可達的普通目標',()=>{
 const {c,a,b,start}=setup();a.x=2;b.x=8;
 c.canTraverse=(x,y,dx)=>x+dx!==5;
 c.AssistSystem.prefer=()=>m=>m===b;start();assert.equal(c.selected,a);
});
test('大地圖追擊只配置局部尋路空間',()=>{
 const {c}=setup();let cells=0;
 c.island={width:4096,height:4096,startX:0,startY:0};c.worldX=2000;c.worldY=2000;
 c.Int32Array=class extends Int32Array{constructor(n){super(n);cells=n}};
 c.startAutoNavigation=path=>{c.navigationPath=path;return true};
 const src=read('navigation');vm.runInContext(src.slice(src.indexOf('function navigateToAny(')),c);
 assert.ok(c.navigateToAny([[2010,2000]],49));assert.equal(c.navigationPath.length,10);assert.equal(cells,99*99);
});
function setup(){
 let now=10000;
 const noop=()=>{},mob=x=>({hp:100,x,y:0,spawn:{npc:{}}}),a=mob(25),b=mob(30),list=[a,b];
 const c={setInterval:noop,activeCharacterId:'hero',activeCharacterLevel:40,gameFlowState:'playing',worldX:0,worldY:0,job:'騎士',
  owner:'hero',idleSince:0,lastTp:0,state:{noMobTp:true,noMobSec:3,tpScrollType:'auto'},performance:{now:()=>now},movementTime:()=>now,
  TransformCards:{canAttack:()=>true},CharacterActions:{attackBlocked:()=>false,reset:noop},IslandNpcAi:{},autoPortalStep:()=>true,
  navigationPath:[],movementAnimating:()=>false,navigationDirections:[[1,0],[0,1],[-1,0],[0,-1]],canTraverse:()=>true,tile:()=>1,
  navigateToAny:()=>{c.navigationPath.push(1);return true},cancelNavigation:()=>{c.navigationPath.length=0},
  AssistSystem:{tick:noop,skip:()=>false,noMobDelay:3000},island:{startX:0,startY:0,width:10,height:10},TeleportMapRules:{0:{}},
  IslandMonsters:{nearest:(range,ok)=>list.find(m=>m.hp&&Math.abs(m.x-c.worldX)<=range&&ok(m)),setTarget:m=>c.selected=m,
   playEffect:noop,occupied:()=>false,visibleInViewport:()=>false},
  OwnedInventory:{owner:'hero',items:[{uid:1,key:'etcitem:40100',count:6,item:{}}],get snapshot(){return structuredClone(this.items)},
   applyChange(next,{position}){this.items=next;c.worldX=position.x;c.worldY=position.y;return true}},
  cancelPointerGesture:noop,stopMovement:noop,resetMovementState:noop,recenter:noop,refreshCharacter:noop,updateTargetControls:noop};
 c.window=c;vm.createContext(c);
 for(const f of ['item-use-data','island-combat','teleport-scrolls'])vm.runInContext(read(f),c,{filename:f});
 const src=read('assist-system');
 vm.runInContext(src.slice(src.indexOf(' const owned='),src.indexOf(' function teleport(){'))+
  src.split('\n').find(s=>s.includes('function teleport(){'))+';this.combat=IslandCombat;',c);
 c.combat.setAutoRange(48);
 return {c,a,b,list,start:()=>c.combat.begin('auto'),step(ms){now+=ms;c.combat.tick();c.idleTeleport(now,c.combat.mode==='auto');return c.huntMessage(now)}};
}
test('停步五秒先改追其他怪，不消耗卷軸',()=>{
 const {start,c,step,a,b}=setup();start();step(4900);assert.equal(c.selected,a);
 assert.equal(step(100),'重新索敵');assert.equal(c.selected,b);assert.equal(step(3000),'追怪中');assert.equal(c.OwnedInventory.items[0].count,6);
});
test('持續移動但十秒無法出手，無替代目標才倒數，用一張後繼續 AUTO',()=>{
 const {start,c,step,list}=setup();list.pop();start();
 for(let i=0;i<10;i++){c.worldX++;step(1000)}
 assert.equal(c.selected,null);assert.equal(step(2000),'準備瞬移 1 秒');
 assert.equal(c.OwnedInventory.items[0].count,6);step(1000);assert.equal(c.OwnedInventory.items[0].count,5);
 assert.equal(c.combat.mode,'auto');step(100);assert.equal(c.OwnedInventory.items[0].count,5);
});
test('記憶座標、停用、無卷軸與停止 AUTO 不瞬移',()=>{
 const {start,c,step,list}=setup();list.length=0;c.state.huntPoint={x:0,y:0,mapId:0};start();
 assert.equal(step(4000),'記憶座標限制瞬移');c.state.huntPoint=null;c.state.noMobTp=false;
 assert.equal(step(5000),'索敵中');assert.equal(c.OwnedInventory.items[0].count,6);
 c.state.noMobTp=true;c.OwnedInventory.items=[];assert.equal(step(4000),'缺少瞬移卷軸');
 c.combat.stop();assert.equal(step(5000),'');
});
test('弓手追畫面外的怪不能當成沒怪，攻擊會重設計時',()=>{
 const {start,c,step,a}=setup();c.OwnedInventory.equippedWeaponType='bow';start();
 for(let i=0;i<14;i++){c.worldX++;if(i===7)c.combat.recordAttack(a);assert.equal(step(1000),'追怪中')}
 assert.equal(c.OwnedInventory.items[0].count,6);
});

test('普攻未壓低一般怪物血量 30 秒重新索敵，進度與首領受保護',()=>{
 for(const kind of ['stuck','boss','damage']){
  const {start,c,step,a,b}=setup();a.hp=50;if(kind==='boss')a.spawn.boss=true;
  start();
  for(let i=0;i<30;i++){if(i===20&&kind==='damage')a.hp--;c.combat.recordAttack(a);step(1000)}
  assert.equal(c.selected,kind==='stuck'?b:a);
 }
});
