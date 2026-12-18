const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function fixture(rows,fail=false){
 const c={
  ItemProperties:require('../data/item-properties.js'),activeCharacterId:'hero',activeCharacterLevel:60,gameFlowState:'playing',job:'騎士',hp:100,mp:50,worldX:0,worldY:0,
  CharacterActions:{available:{weapons:['unarmed','sword']},weapon:'unarmed',dead:false,reset(mode){this.weapon=mode;}},
  CreationRules:{canEquip:()=>true},characterMovementBlocked:()=>false,movementAnimating:()=>false,
  DBGameRules:{syncVitals(){},automaticSkills:(r,l,s)=>s,rows:()=>[],reduction:()=>0},
  PlayerClassStats:{read:()=>({level:60,attributes:{dex:12,wis:12},equipmentSets:{}})},
  GameEntry:{saveActive:()=>!fail},document:{querySelector:()=>({})},stats(){},toast(){},Math:Object.create(Math)};
 c.window=c;vm.createContext(c);for(const name of ['interface-catalog.js','item-use-data.js','db-native-catalog.js','blessed-item-names.js','weapon-blessing.js','owned-inventory.js','item-effects.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',name),'utf8'),c,{filename:name});

 c.OwnedInventory.activate(rows);
 return c.OwnedInventory;
}
const row=(uid,key,extra={})=>({uid,key,count:1,slot:null,...extra});
const scroll=row('s','etcitem:40119',{count:2});
test('解咒包含穿戴、背包、未鑑定裝備和飾品，保留強化及穿戴狀態',()=>{
 const bag=fixture([scroll,row('w','weapon:200041',{slot:'weapon',enchant:7}),row('a','armor:220154',{unid:true}),row('r','armor:220293'),row('t','etcitem:240100')]);
 assert.equal(bag.unequip('w'),false);
 assert.equal(bag.use('s'),true);
 const get=id=>bag.items.find(e=>e.uid===id);
 for(const id of ['w','a','r'])assert.equal(get(id).bless,1);
 assert.equal(get('s').count,1);
 assert.equal(get('t').key,'etcitem:240100');
 assert.equal(get('w').enchant,7);
 assert.equal(get('w').slot,'weapon');
 assert.equal(get('a').unid,undefined);
 assert.equal(get('a').item.name,'金屬盔甲');
 assert.equal(bag.unequip('w'),true);
});
test('沒有裝備時處理瞬移卷軸，無目標不再扣除',()=>{
 const bag=fixture([scroll,row('t','etcitem:240100',{count:3}),row('n','etcitem:40100')]);
 assert.equal(bag.use('s'),true);
 assert.equal(bag.items.find(e=>e.uid==='n').count,4);
 assert.equal(bag.use('s'),false);
 assert.equal(bag.items.find(e=>e.uid==='s').count,1);
});
test('儲存失敗時不扣卷也不解除詛咒',()=>{
 const bag=fixture([scroll,row('a','armor:220154')],true);
 const before=bag.snapshot;
 assert.equal(bag.use('s'),false);
 assert.deepEqual(bag.snapshot,before);
});
