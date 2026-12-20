const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f),'utf8');
function fixture(store=new Map()){let fail=false;const c={Math:Object.create(Math),activeCharacterId:'hero',gameFlowState:'playing',gameCatalogData:{dolls:[]},bossEnchantData:[],DOLL_ID_ALIASES:{},localStorage:{getItem:k=>store.get(k)||null,setItem(k,v){if(fail)throw Error('quota');store.set(k,v);}},queueMicrotask(){},render(){},toast(){},flash(){},wuhunImage(){},CharacterActions:{dead:false}};c.window=c;c.AccountCollections={reserved:()=>false,save:(_,id,value)=>c.localStorage.setItem('lineage-web-tdj-systems-v1:'+id,JSON.stringify(value))};vm.createContext(c);vm.runInContext(read('tdj-systems-data.js'),c);const s=read('tdj-systems.js');vm.runInContext(s.slice(s.indexOf('  const dolls ='),s.indexOf('  const dollImage ='))+s.slice(s.indexOf('  function fusionMaterials'),s.indexOf('  function dollFusionPool'))+s.slice(s.indexOf('  function refreshSoulStats'),s.indexOf('  // 進出遊戲'))+`;this.TdjSystems={wuhun:{fuseRing,ringRecipe,fuseSoul,fusionRates:SOUL_FUSION_RATES,get:getWuhun,equip:equipWuhun,unequip:unequipWuhun,changeRings,get active(){ensure();return state.wuhun.active},tiers:WUHUN_TIERS,ringMissing:id=>(ensure(),ringMissing(wuhunById.get(+id))),get ringState(){ensure();return JSON.parse(JSON.stringify({slots:state.wuhun.ringSlots}))},owned(id){ensure();return state.wuhun.owned[id]||0}}};`,c);vm.runInContext(read('soul-rings.js'),c);return {c,api:c.TdjSystems.wuhun,r:c.SoulRings,store,set fail(v){fail=v;}};}
// 魂槽升階（2026-11-15 使用者設計）：第 i 槽獻祭第 i 階武魂、消耗不能拿回、只當門檻
const LOW=39311,LOW2=39312,MID=39301,HIGH=39291,ANCIENT=39268;
test('藍色魂環扣五個極品、一萬結晶與一個綠環，背包存檔失敗時材料保留',()=>{
 const slot='lineage-web-tdj-systems-v1:hero',second='lineage-web-tdj-systems-v1:other';
 const original=JSON.stringify({wuhun:{owned:{[HIGH]:5},rings:{1:1},ringV:2}});
 const f=fixture(new Map([[slot,original],[second,original]]));
 Object.assign(f.c,{entryCharacters:[{id:'hero'},{id:'other'}],addEventListener(){}});
 vm.runInContext(read('account-collections.js'),f.c);
 let crystals=9999,blocked=true;
 f.c.OwnedInventory={
  get items(){return [{key:'etcitem:39287',count:crystals}];},
  get snapshot(){return this.items;},
  applyChange(rows){if(blocked)return false;crystals=rows[0].count;return true;}
 };
 f.c.DBGameRules={takeItem(rows,key,count){assert.equal(key,'etcitem:39287');rows[0].count-=count;return true;}};
 const planned=[0,1,2,3,4,5].map(i=>{
  const {souls,crystals,previous}=f.api.ringRecipe(i);
  return [souls,crystals,previous];
 });
 assert.deepEqual(planned,[[3,0,0],[3,5000,0],[5,10000,1],[5,10000,2],[8,10000,3],[10,10000,5]]);
 assert.equal(f.api.fuseRing(2),false);
 crystals=10000;
 assert.equal(f.api.fuseRing(2),false);
 assert.equal(f.store.get(slot),original);
 assert.equal(f.store.get(second),original);
 assert.equal(crystals,10000);
 blocked=false;
 assert.equal(f.api.fuseRing(2),true);
 assert.equal(crystals,0);
 assert.equal(f.api.owned(HIGH),0);
 for(const key of [slot,second]){
  const {rings}=JSON.parse(f.store.get(key)).wuhun;
  assert.equal(rings[1],0);
  assert.equal(rings[2],1);
 }
});
test('下品可直接裝備；上品要先在第 1 槽獻祭下品，祭品被消耗',()=>{const f=fixture();f.api.get(LOW);assert(f.api.equip(LOW));f.api.get(MID);assert.equal(f.api.equip(MID),false);assert.deepEqual([...f.r.need(MID)],['下品']);f.api.get(LOW2);assert(f.r.offer(LOW2));assert.equal(f.api.owned(LOW2),0);assert.equal(f.r.state().slots[0],LOW2);assert(f.api.equip(MID));assert.equal(f.api.active,String(MID));});
test('不能跳槽獻祭、四神獸不能當祭品、上古要前 5 槽全滿',()=>{const f=fixture();f.api.get(MID);assert.equal(f.r.offer(MID),false);assert.equal(f.api.owned(MID),1);f.api.get(39271);assert.equal(f.r.offer(39271),false);f.api.get(ANCIENT);assert.deepEqual([...f.r.need(ANCIENT)],['下品','上品','極品','千年','萬年']);});
test('裝備中的最後一隻不能獻祭',()=>{const f=fixture();f.api.get(LOW);assert(f.api.equip(LOW));assert.equal(f.r.offer(LOW),false);f.api.get(LOW);assert(f.r.offer(LOW));assert.equal(f.api.owned(LOW),1);assert.equal(f.api.active,String(LOW));});
test('魂槽祭品不給能力，只算裝備中的武魂',()=>{const f=fixture();f.api.get(LOW);f.r.offer(LOW);assert.deepEqual(JSON.parse(JSON.stringify(f.r.bonuses())),{});f.api.get(MID);assert(f.api.equip(MID));assert.deepEqual(JSON.parse(JSON.stringify(f.r.bonuses())),JSON.parse(JSON.stringify(f.r.effects(f.r.get(MID)))));});
test('魂槽重新載入仍保留；舊版魂環退回成武魂；條件不夠的裝備會卸下',()=>{const f=fixture();f.api.get(LOW);f.r.offer(LOW);f.api.get(MID);f.api.equip(MID);const g=fixture(f.store);assert.equal(g.r.state().slots[0],LOW);assert.equal(g.api.active,String(MID));
  const store=new Map([['lineage-web-tdj-systems-v1:hero',JSON.stringify({wuhun:{owned:{[ANCIENT]:1},active:String(ANCIENT),ringOwned:{[ANCIENT]:2},ringSlots:[ANCIENT,null,null,null,null,null]}})]]);const h=fixture(store);assert.equal(h.api.owned(ANCIENT),3);assert.equal(h.r.state().slots[0],null);assert.equal(h.api.active,null);});
test('儲存失敗不消耗祭品、不改變魂槽',()=>{const f=fixture();f.api.get(LOW);f.fail=true;assert.equal(f.r.offer(LOW),false);assert.equal(f.api.owned(LOW),1);assert.equal(f.r.state().slots[0],null);});

function visuals(){const c={window:{}};vm.createContext(c);vm.runInContext(read('soul-ring-visuals.js'),c);return c.window.SoulRingVisuals;}
test('金龍只在六槽全滿且裝備四神獸時啟動',()=>{const v=visuals(),slots=[1,2,3,4,5,6];assert.equal(v.dragonEnabled(slots,'四神獸'),true);assert.equal(v.dragonEnabled(slots,'上古'),false);assert.equal(v.dragonEnabled(slots,null),false);for(let i=0;i<6;i++){const partial=slots.slice();partial[i]=null;assert.equal(v.dragonEnabled(partial,'四神獸'),false);}});
test('空槽、缺槽與稀疏陣列均不啟動金龍',()=>{const v=visuals();for(const slots of [[],Array(6),[1,2,3,4,5],null])assert.equal(v.dragonEnabled(slots,'四神獸'),false);});
test('白環最下、紅環最上，維持原本六層高度與尺寸',()=>{const {layout}=visuals();assert.equal(layout.length,6);assert.equal(layout[0].rise,0);assert.equal(layout[5].rise,36);for(let i=1;i<6;i++){assert(layout[i].rise>layout[i-1].rise);assert(layout[i].radius>layout[i-1].radius);}});

test('四神獸只顯示魂環與金龍，其餘武魂仍顯示虛影',()=>{const v=visuals();assert.equal(v.showPhantom('四神獸'),false);assert.equal(v.showPhantom('上古'),true);assert.equal(v.showPhantom('下品'),true);});

test('五個同階可混合種類，成功產出隨機下一階，既有魂環不變',()=>{const f=fixture();for(let i=0;i<3;i++)f.api.get(LOW);for(let i=0;i<2;i++)f.api.get(LOW2);f.c.Math.random=()=>0;const result=f.api.fuseSoul(0);assert.equal(result.success,true);assert.equal(f.api.owned(LOW)+f.api.owned(LOW2),0);assert.equal(f.r.get(result.reward).tier,'上品');assert.equal(f.api.owned(result.reward),1);assert.deepEqual([...f.r.state().slots],Array(6).fill(null));const g=fixture(f.store);assert.equal(g.api.owned(result.reward),1);});
test('失敗確實消耗五個、數量不足與裝備中的武魂不會被扣',()=>{const f=fixture();for(let i=0;i<5;i++)f.api.get(LOW);f.api.equip(LOW);assert.equal(f.api.fuseSoul(0),false);assert.equal(f.api.owned(LOW),5);f.api.get(LOW);f.c.Math.random=()=>.999;assert.equal(f.api.fuseSoul(0).success,false);assert.equal(f.api.owned(LOW),1);assert.equal(f.api.active,String(LOW));});
test('融合存檔失敗完全回復，最高階與無效階級禁止融合',()=>{const f=fixture();for(let i=0;i<5;i++)f.api.get(LOW);f.c.Math.random=()=>0;f.fail=true;assert.equal(f.api.fuseSoul(0),false);assert.equal(f.api.owned(LOW),5);for(const t of [6,-1,.5,NaN,'0'])assert.equal(f.api.fuseSoul(t),false);});
test('六階機率邊界正確，產物只會落在下一階',()=>{for(let t=0;t<6;t++){for(const success of [true,false]){const f=fixture(),tier=f.api.tiers[t],id=vm.runInContext('wuhunData',f.c).find(w=>w.tier===tier).id;for(let i=0;i<5;i++)f.api.get(id);f.c.Math.random=()=>f.api.fusionRates[t]/100+(success?-.000001:0);const result=f.api.fuseSoul(t);assert.equal(result.success,success);assert.equal(f.api.owned(id),0);if(success)assert.equal(f.r.get(result.reward).tier,f.api.tiers[t+1]);}}});

test('手選武魂只扣所選數量，超選或使用中資料會重新驗證',()=>{const f=fixture();for(let i=0;i<6;i++)f.api.get(LOW);for(let i=0;i<5;i++)f.api.get(LOW2);f.api.equip(LOW2);assert.equal(f.api.fuseSoul(0,Array(5).fill(LOW2)),false);f.c.Math.random=()=>0;assert.equal(f.api.fuseSoul(0,[LOW,LOW2,LOW2,LOW2,LOW2]).success,true);assert.equal(f.api.owned(LOW),5);assert.equal(f.api.owned(LOW2),1);});

test('全部武魂效果可換算，抗魔與 AC 正確進入戰鬥防禦，卸下後復原',()=>{
 const c={job:'騎士',TdjSystems:{wuhun:{}},OwnedInventory:{items:[]},
  DBGameRules:{rows:()=>[],reduction:()=>0},
  PlayerClassStats:{read:()=>({level:50,attributes:{dex:15,wis:12},equipmentSets:{}})}};
 c.window=c;vm.createContext(c);
 for(const file of ['tdj-systems-data','soul-rings','native-combat-rules'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',file+'.js'),'utf8'),c);
 const souls=vm.runInContext('wuhunData',c);
 for(const w of souls)for(const fx of w.fx){
  const values=Object.values(c.SoulRings.effects({fx:[fx]}));
  assert.deepEqual(values,[Number(fx.match(/[+-][0-9.]+$/)[0])],w.name+fx);
 }
 const defense=()=>c.NativeCombatRules.defense(),base=defense();
 for(const [name,mr,ac] of [['冰之侍女',1,0],['海洋飛龍',10,0],['屠夫',20,0],['屍王',0,-5]]){
  c.TdjSystems.wuhun.active=String(souls.find(w=>w.core===name).id);
  assert.equal(defense().mr-base.mr,mr,name);
  assert.equal(defense().ac-base.ac,ac,name);
  c.TdjSystems.wuhun.active=null;
  assert.deepEqual(defense(),base);
 }
});
