const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
test('倒數最後一刻重生的怪優先於卷軸',()=>{
 const {start,c,step,list,a}=setup();list.length=0;start();step(2900);
 list.push(a);step(100);assert.equal(c.selected,a);assert.equal(c.OwnedInventory.items[0].count,6);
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
