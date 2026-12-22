const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function fixture(rows,fail=false){
 const weapon={id:1,kind:'weapon',name:'長劍',type:'sword',mode:'sword',sourceRules:{hitmodifier:2,dmgmodifier:4}};
 const bow={...weapon,id:2,name:'長弓',type:'bow'};
 const armor=[['盔甲','armor'],['盾牌','shield'],['戒指','ring']].map(([name,type],index)=>({id:10+index,kind:'armor',name,type,ac:-2,sourceRules:{m_def:4}}));
 const scroll={id:40087,kind:'etcitem',name:'對武器施法的卷軸',type:'scroll'};
 const definitions={'weapon:1':{stackable:false,bless:1},'weapon:2':{stackable:false,bless:1},'etcitem:40087':{stackable:true}};
 for(const item of armor)definitions['armor:'+item.id]={stackable:false,bless:1};
 const c={INTERFACE_CATALOG:{items:[weapon,bow,...armor,scroll]},ITEM_USE_RULES:{definitions,handlers:{},maxSizeExclusive:251},
  ItemProperties:require('../data/item-properties.js'),activeCharacterId:'hero',activeCharacterLevel:60,gameFlowState:'playing',job:'騎士',hp:100,mp:50,worldX:0,worldY:0,
  CharacterActions:{available:{weapons:['unarmed','sword']},weapon:'unarmed',dead:false,reset(mode){this.weapon=mode;}},
  CreationRules:{canEquip:()=>true},characterMovementBlocked:()=>false,movementAnimating:()=>false,
  DBGameRules:{syncVitals(){},automaticSkills:(r,l,s)=>s,rows:()=>[],reduction:()=>0},
  PlayerClassStats:{read:()=>({level:60,attributes:{dex:12,wis:12},equipmentSets:{}})},
  GameEntry:{saveActive:()=>!fail},document:{querySelector:()=>({})},stats(){},toast(){},Math:Object.create(Math)};
 c.window=c;vm.createContext(c);for(const name of ['weapon-blessing.js','owned-inventory.js','native-combat-rules.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',name),'utf8'),c,{filename:name});
 c.OwnedInventory.activate(rows||[{uid:'w',key:'weapon:1',count:1,slot:'weapon',enchant:7,soul:{id:42,lv:2}},{uid:'s',key:'etcitem:990201',count:2,slot:null}]);
 return {c,bag:c.OwnedInventory,api:c.WeaponBlessing};
}
test('三等分機率邊界、每次扣一張，成功加成及前綴且禁止重複祝福',()=>{
 for(const [rng,state]of [[0,'blessed'],[1/3-Number.EPSILON,'blessed'],[1/3,undefined],[2/3-Number.EPSILON,undefined],[2/3,'damaged'],[.999999,'damaged']]){
  const {c,bag,api}=fixture();c.Math.random=()=>rng;assert.equal(api.apply('s','w'),true);
  const w=bag.items.find(e=>e.uid==='w');assert.equal(w.weaponBlessing,state);assert.equal(bag.snapshot.find(e=>e.uid==='s').count,1);
  assert.equal(w.enchant,7);assert.equal(w.soul.lv,2);
  if(state==='blessed'){assert.equal(w.item.name,'祝福的 長劍');assert.deepEqual(c.ItemProperties.attackModifiers(w.item,false),{hit:3,damage:7});assert.equal(api.apply('s','w'),false);assert.equal(bag.snapshot.find(e=>e.uid==='s').count,1);}
  else if(state==='damaged'){assert.equal(w.item.name,'長劍(毀損)');assert.equal(w.slot,null);assert.equal(c.CharacterActions.weapon,'unarmed');assert.equal(bag.use('w'),false);assert.equal(bag.equip('w'),false);assert.equal(api.apply('s','w'),false);}
  else assert.equal(w.slot,'weapon');
 }
});
test('武器抬頭依祝福、屬性、BOSS 附魔等級及精煉順序顯示',()=>{
 const {c,bag,api}=fixture([{uid:'w',key:'weapon:1',count:1,slot:'weapon',enchant:6,soul:{id:42,lv:1}},
  {uid:'s',key:'etcitem:990201',count:1,slot:null}]);
 c.TdjSystems={enchant:{soulOf:({soul})=>soul?.id===42?{lv:soul.lv,data:{boss:'惡魔'}}:null}};
 c.ItemEffects={elementInfo:entry=>entry.attributeRank?{name:'火之'}:null};
 assert.equal(bag.displayName(bag.items[0]),'LV1惡魔+6長劍');
 const next=bag.snapshot;next[0].attributeScroll='etcitem:56264';next[0].attributeRank=1;
 assert.equal(bag.applyChange(next),true);
 c.Math.random=()=>0;
 assert.equal(api.apply('s','w'),true);
 assert.equal(bag.displayName(bag.items[0]),'祝福火之LV1惡魔+6長劍');
 assert.equal(bag.items[0].item.name,'祝福的 長劍');
 assert.equal(bag.unequip('w'),true);
 assert.equal(bag.transfer('w',false,0,1),'');
 assert.equal(bag.displayName(bag.storedItems[0]),'祝福火之LV1惡魔+6長劍');
});
test('防具、盾牌與飾品三種結果、實戰 AC／MR、倉庫與重新讀入',()=>{
 for(const [id,slot] of [[10,'armor'],[11,'shield'],[12,'ring1']]){
  for(const [roll,state] of [[0,'blessed'],[.5,undefined],[.9,'damaged']]){
   const {c,bag,api}=fixture([{uid:'gear',key:'armor:'+id,count:1,slot,enchant:4},{uid:'s',key:'etcitem:990201',count:2}]);
   const before=c.NativeCombatRules.defense();
   c.Math.random=()=>roll;
   assert.equal(api.apply('s','gear'),true);
   const entry=bag.items[0],after=c.NativeCombatRules.defense();
   assert.equal(bag.items[1].count,1);
   assert.equal(entry.weaponBlessing,state);
   assert.equal(entry.enchant,4);
   assert.equal(entry.slot,state==='damaged'?null:slot);
   if(state==='blessed'){
    assert.equal(after.ac-before.ac,-1);
    assert.equal(after.mr-before.mr,3);
    assert.equal(entry.item.weaponBlessing,'blessed');
    assert.equal(api.apply('s','gear'),false);
    assert.equal(bag.unequip('gear'),true);
   }else if(state==='damaged'){
    assert.match(entry.item.name,/\(毀損\)$/);
    assert.equal(bag.use('gear'),false);
    assert.equal(bag.equip('gear'),false);
   }else{
    assert.equal(after.ac,before.ac);
    assert.equal(after.mr,before.mr);
    continue;
   }
   assert.equal(bag.transfer('gear',false,0),'');
   bag.activate(bag.snapshot,bag.warehouse);
   assert.equal(bag.storedItems[0].weaponBlessing,state);
   assert.equal(bag.transfer('gear',true,0),'');
   assert.equal(bag.items.find(row=>row.uid==='gear').weaponBlessing,state);
  }
 }
});
test('存檔失敗回復卷軸、武器狀態及穿戴',()=>{
 for(const rng of [0,.5,.9]){const {c,bag,api}=fixture(undefined,true),before=JSON.stringify(bag.snapshot);c.Math.random=()=>rng;assert.equal(api.apply('s','w'),false);assert.equal(JSON.stringify(bag.snapshot),before);assert.equal(c.CharacterActions.weapon,'sword');}
});
test('清除原生祝福，卷軸成功後保留精煉與詛咒欄位',()=>{
 for(const enchant of [0,6,9])for(const bless of [0,1,2]){
  const {c,bag,api}=fixture([{uid:'w',key:'weapon:1',count:1,slot:null,enchant,bless},{uid:'s',key:'etcitem:990201',count:1}]);
  assert.equal(api.error(bag.items[0]),'');assert.equal(bag.items[0].weaponBlessing,undefined);
  c.Math.random=()=>0;assert.equal(api.apply('s','w'),true);
  const row=bag.items[0];assert.equal(row.enchant,enchant);assert.equal(row.bless,bless===0?1:bless);assert.equal(row.weaponBlessing,'blessed');assert.equal(row.item.name,'祝福的 長劍');
 }
});
test('弓只增加遠攻，原始目錄不受污染；倉庫與重新載入保留狀態',()=>{
 for(const state of ['blessed','damaged']){
  const {c,bag}=fixture([{uid:'w',key:'weapon:2',count:1,slot:null,weaponBlessing:state}]);
  assert.equal(c.INTERFACE_CATALOG.items.find(i=>i.id===2).name,'長弓');
  if(state==='blessed'){assert.deepEqual(c.ItemProperties.attackModifiers(bag.items[0].item,true),{hit:3,damage:7});assert.deepEqual(c.ItemProperties.attackModifiers(bag.items[0].item,false),{hit:0,damage:0});}
  assert.equal(bag.transfer('w',false,0),'');assert.equal(bag.storedItems[0].weaponBlessing,state);
  assert.equal(bag.transfer('w',true,0),'');bag.activate(bag.snapshot);assert.equal(bag.items[0].weaponBlessing,state);
 }
});
test('毀損狀態不能透過直接交易重新裝備，非法狀態拒絕讀入',()=>{
 const {bag}=fixture([{uid:'w',key:'weapon:1',count:1,slot:null,weaponBlessing:'damaged'}]);
 const next=bag.snapshot;next[0].slot='weapon';assert.equal(bag.applyChange(next),false);
 assert.throws(()=>bag.activate([{uid:'w',key:'weapon:1',count:1,weaponBlessing:'invalid'}]),/祝福資料/);
});
test('不變可再嘗試；最後一張卷軸移除；無效目標及倒地不扣卷軸',()=>{
 const {c,bag,api}=fixture();c.Math.random=()=>.5;assert.equal(api.apply('s','w'),true);c.Math.random=()=>0;assert.equal(api.apply('s','w'),true);assert(!bag.snapshot.some(e=>e.uid==='s'));
 const f=fixture(),before=JSON.stringify(f.bag.snapshot);assert.equal(f.api.apply('s','s'),false);assert.equal(f.api.apply('missing','w'),false);f.c.CharacterActions.dead=true;assert.equal(f.api.apply('s','w'),false);assert.equal(JSON.stringify(f.bag.snapshot),before);
});
test('毀損修復捲只解除毀損，保留精煉、屬性、附魔與原生狀態',()=>{
 const damaged={uid:'w',key:'weapon:1',count:1,slot:null,bless:0,weaponBlessing:'damaged',enchant:7,attributeScroll:'etcitem:56261',attributeRank:3,soul:{id:42,lv:2}};
 const armor={uid:'a',key:'armor:12',count:1,slot:null,weaponBlessing:'damaged',enchant:4};
 const scroll={uid:'r',key:'etcitem:990202',count:2};
 const {bag,api}=fixture([damaged,armor,scroll]);
 assert.equal(api.repair('r','w'),true);
 assert.equal(bag.items.find(entry=>entry.uid==='r').count,1);
 assert.equal(api.repair('r','w'),false);
 assert.equal(bag.items.find(entry=>entry.uid==='r').count,1);
 assert.equal(api.repair('r','a'),true);
 assert(!bag.items.some(entry=>entry.uid==='r'));
 bag.activate(bag.snapshot);
 const restored=bag.snapshot.find(entry=>entry.uid==='w');
 const expected={...damaged,bless:1};delete expected.weaponBlessing;
 assert.deepEqual(JSON.parse(JSON.stringify(restored)),expected);
 assert.equal(bag.items.find(entry=>entry.uid==='a').enchant,4);
 assert.equal(bag.items.find(entry=>entry.uid==='w').item.name,'長劍');
 assert.equal(bag.equip('w'),true);
 assert.equal(bag.equip('a'),true);
 const failed=fixture([damaged,scroll],true),before=JSON.stringify(failed.bag.snapshot);
 assert.equal(failed.api.repair('r','w'),false);
 assert.equal(JSON.stringify(failed.bag.snapshot),before);
});
test('修復當下保留自動販賣清單內的未強化裝備',()=>{
 const {c,bag,api}=fixture([
  {uid:'w',key:'weapon:1',count:1,slot:null,weaponBlessing:'damaged'},
  {uid:'r',key:'etcitem:990202',count:1}
 ]);
 c.AutoSell={processRows:rows=>({rows:rows.filter(entry=>entry.key!=='weapon:1')})};
 assert.equal(api.repair('r','w'),true);
 assert.equal(bag.items.length,1);
 assert.equal(bag.items[0].uid,'w');
 assert.equal(bag.items[0].weaponBlessing,undefined);
});
test('油傘使用一般、祝福與批次強化可超過 +6，失敗可銷毀',()=>{
 const parasol=require('../data/oil-parasol-rules.js').weapons.find(item=>item.id===980021);
 assert.equal(parasol.sourceRules.safenchant,6);
 const c={gameFlowState:'playing',CharacterActions:{dead:false},toast(){},Math:Object.create(Math),
  ITEM_USE_RULES:{definitions:{'etcitem:40087':{bless:1},'etcitem:140087':{bless:0}}}};
 let rows=[];
 c.OwnedInventory={
  displayName(entry){return entry.item.name;},
  get items(){return rows.map(row=>({...row,item:row.uid==='p'?parasol:null}));},
  get snapshot(){return structuredClone(rows);},
  applyChange(next){rows=next;return true;}
 };
 c.window=c;vm.createContext(c);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../data/item-effects.js'),'utf8'),c);
 const setup=(scroll,enchant,count=1)=>{
  rows=[{uid:'p',key:'weapon:'+parasol.id,count:1,enchant},{uid:'s',key:'etcitem:'+scroll,count}];
 };
 setup(40087,6);c.Math.random=()=>0;
 assert.equal(c.ItemEffects.applyEnchant('s','p','weapon'),true);
 assert.equal(rows[0].enchant,7);
 setup(140087,7);const rolls=[0,.99];c.Math.random=()=>rolls.shift();
 assert.equal(c.ItemEffects.applyEnchant('s','p','weapon'),true);
 assert.equal(rows[0].enchant,9);
 setup(40087,6,3);c.Math.random=()=>0;
 assert.equal(c.ItemEffects.batchEnchant('s',['p'],9),true);
 assert.equal(rows[0].enchant,9);
 assert.equal(rows.length,1);
 setup(40087,7);c.Math.random=()=>.99;
 assert.equal(c.ItemEffects.applyEnchant('s','p','weapon'),true);
 assert.equal(rows.length,0);
});
test('武器與防具祝福跳級最多到 +15，達上限後不再消耗強化卷',()=>{
 const {c,bag}=fixture();
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../data/item-effects.js'),'utf8'),c);
 const e=c.ItemEffects;
 for(const [kind,key,code] of [['weapon','weapon:1',140087],['armor','armor:10',140074]]){
  const scrollKey='etcitem:'+code;
  const equipment={uid:'gear',key,count:1,enchant:14};
  const item=c.INTERFACE_CATALOG.items.find(item=>item.kind+':'+item.id===key);
  item.sourceRules.safenchant=15;
  let rows=[{...equipment,item},
   {uid:'roll',key:scrollKey,count:4,bless:0}];
  c.OwnedInventory={get items(){return rows;},get snapshot(){return structuredClone(rows);},
   applyChange(next){rows=next;return true;},displayName:bag.displayName};
  c.Math.random=()=>.95;
  assert.equal(e.batchEnchant('roll',['gear'],16),false);
  assert.equal(e.batchEnchant('roll',['gear'],15),true);
  assert.equal(rows[0].enchant,15);
  assert.equal(e.applyEnchant('roll','gear',kind),false);
  assert.equal(rows[1].count,3);
 }
 bag.activate([{uid:'old',key:'weapon:1',count:1,enchant:19}],[
  {uid:'stored',key:'armor:10',count:1,enchant:18},
  {uid:'ring',key:'armor:12',count:1,enchant:17}]);
 assert.equal(bag.snapshot[0].enchant,15);
 assert.deepEqual(Array.from(bag.warehouse,row=>row.enchant),[15,17]);
});
test('正式物品目錄的編號不衝突，卷軸使用專用圖示且沒有取得配方',()=>{
 const c={panel(){},document:{addEventListener(){}}};c.window=c;vm.createContext(c);
 for(const name of ['interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','db-active-settings.js','blessed-item-names.js','weapon-blessing.js','daily-items.js','removed-items.js','db-game-rules.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',name),'utf8'),c,{filename:name});
 const gear=c.INTERFACE_CATALOG.items.filter(i=>['weapon','armor'].includes(i.kind));
 for(const item of gear){
  assert(!item.blessed,item.name);
  assert.notEqual(c.ITEM_USE_RULES.definitions[item.kind+':'+item.id]?.bless,0,item.name);
 }
 assert.equal(gear.find(i=>i.id===100004).collectionBaseKey,'weapon:4');
 assert.equal(gear.find(i=>i.id===120011).collectionBaseKey,'armor:20011');
 assert.equal(c.ITEM_USE_RULES.definitions['etcitem:140087'].bless,0);
 assert.equal(c.ITEM_USE_RULES.definitions['weapon:200001'].bless,2);
 const matches=c.INTERFACE_CATALOG.items.filter(i=>i.id===c.WeaponBlessing.id);assert.equal(matches.length,1);assert.equal(matches[0].name,'賦予祝福卷軸');
 assert.equal(matches[0].icon,'assets/interface/items/weapon-blessing-scroll.png');
 assert(fs.existsSync(path.join(__dirname,'..',matches[0].icon)));
 assert(!c.DBGameRules.craftRecipes().some(r=>r.new_item===c.WeaponBlessing.id));
 const repair=c.INTERFACE_CATALOG.items.filter(i=>i.id===990202);
 assert.equal(repair.length,1);
 assert.equal(repair[0].name,'毀損修復捲');
 assert(fs.existsSync(path.join(__dirname,'..',repair[0].icon)));
 assert(!c.DBGameRules.craftRecipes().some(r=>r.new_item===990202));
});

test('60 級以上一般怪物 0.3%、BOSS 1% 掉落一張賦予祝福卷軸',()=>{
 const c={
  panel(){},document:{addEventListener(){}},
  Math:Object.create(Math),
  Date:class extends Date{constructor(){super('2026-11-29T12:00:00+08:00');}},
  killRewardData:{drops:{},thresholds:[[1,0],[2,100]],rates:{
   weekend:true,RateDropItems:2,WeekendRateDropItems:3,RateDropAdena:1,RateXp:1
  }}
 };
 c.window=c;vm.createContext(c);
 for(const name of ['interface-catalog.js','item-use-data.js','db-native-catalog.js','giran-crafting-data.js','db-active-settings.js','blessed-item-names.js','weapon-blessing.js','daily-items.js','removed-items.js','db-game-rules.js','player-progression.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',name),'utf8'),c,{filename:name});
 }
 const monster=(level,flags={},kind='L1Monster')=>({spawn:{npcId:-1,mapId:0,npc:{name:'測試怪物',kind,level,exp:1},...flags}});
 const scrolls=mob=>c.PlayerProgression.dropInfo(mob).filter(drop=>drop.id===990201);
 for(const mob of [monster(59),monster(59,{boss:true}),monster(60,{resident:true}),monster(60,{bot:true}),monster(60,{ally:true}),monster(60,{},'L1Merchant')]){
  assert.equal(scrolls(mob).length,0);
 }
 for(const [mob,chance] of [[monster(60),3000],[monster(100,{boss:true}),10000]]){
  const rows=scrolls(mob);
  assert.equal(rows.length,1);
  assert.equal(rows[0].chance,chance);
  c.Math.random=()=>(chance-1)/1000000;
  const loot=c.PlayerProgression.roll(mob).loot.filter(drop=>drop.key==='etcitem:990201');
  assert.equal(loot.length,1);
  assert.equal(loot[0].count,1);
  c.Math.random=()=>chance/1000000;
  assert(!c.PlayerProgression.roll(mob).loot.some(drop=>drop.key==='etcitem:990201'));
 }
});

test('批量祝福獨立判定、重複選取只扣一次、毀損卸下',()=>{
 const {c,bag,api}=fixture([{uid:'w',key:'weapon:1',slot:'weapon',count:1,enchant:7},{uid:'a',key:'armor:10',count:1},{uid:'b',key:'armor:12',count:1},{uid:'s',key:'etcitem:990201',count:3}]);
 const rolls=[.9,.1,.5];c.Math.random=()=>rolls.shift();
 assert.equal(api.batch('s',api.key,['w','a','a','b']),true);
 assert.equal(bag.items.length,3);
 const get=id=>bag.items.find(e=>e.uid===id);
 assert.equal(get('w').slot,null);assert.equal(get('w').weaponBlessing,'damaged');
 assert.equal(get('a').weaponBlessing,'blessed');assert.equal(get('b').weaponBlessing,undefined);
});
test('批量修復保留強化，數量不足、錯誤卷軸、存檔失敗均不變更背包',()=>{
 for(const [count,fail] of [[1,false],[2,true],[2,false]]){
  const {bag,api}=fixture([{uid:'w',key:'weapon:1',count:1,weaponBlessing:'damaged',enchant:7,soul:{id:42,lv:2}},{uid:'a',key:'armor:12',count:1,weaponBlessing:'damaged'},{uid:'r',key:'etcitem:990202',count}],fail);
  const before=JSON.stringify(bag.snapshot);
  assert.equal(api.batch('r',api.key,['w']),false);
  assert.equal(api.batch('r','etcitem:990202',['a','missing']),false);
  assert.equal(JSON.stringify(bag.snapshot),before);
  const ok=count===2&&!fail;
  assert.equal(api.batch('r','etcitem:990202',new Set(['w','a'])),ok);
  if(!ok)assert.equal(JSON.stringify(bag.snapshot),before);
  else{
   assert.equal(bag.items.length,2);assert.ok(bag.items.every(e=>!e.weaponBlessing));
   const w=bag.items.find(e=>e.uid==='w');assert.equal(w.enchant,7);assert.equal(w.soul.lv,2);
  }
 }
});

test('兩種卷軸批量面板可勾選、限制張數並確認',()=>{
 for(const repair of [false,true]){
  const key=repair?'etcitem:990202':'etcitem:990201';
  const {c,bag}=fixture([{uid:'w',key:'weapon:1',count:1,...(repair?{weaponBlessing:'damaged'}:{})},{uid:'s',key,count:1}]);
  c.uiElement=(tag,cls,textContent)=>({tag,cls,textContent,children:[],append(...nodes){this.children.push(...nodes)},setAttribute(){}});
  c.InventoryTools={selecting:false};c.FloatingWindows={refreshInventory(){}};
  const src=fs.readFileSync(path.join(__dirname,'../data/classic-panels.js'),'utf8');
  vm.runInContext(src.slice(src.indexOf('let lastInventoryTap='),src.indexOf('const bagEnchantStyle=')),c);
  assert.equal(c.beginBagEnchant(bag.items.find(e=>e.uid==='s'),true),true);
  const mode=c.activeBagEnchant(),bar=c.makeBagEnchantBar(mode,()=>{}),submit=bar.children.at(-1).children[0];
  assert.ok(submit.disabled);mode.selected.add('w');bar.updateSelection();assert.equal(submit.disabled,false);
  mode.selected.add('other');bar.updateSelection();assert.ok(submit.disabled);
  mode.selected.delete('other');bar.updateSelection();submit.onclick();
  assert.equal(c.activeBagEnchant(),null);assert.equal(bag.items.length,1);
 }
});
