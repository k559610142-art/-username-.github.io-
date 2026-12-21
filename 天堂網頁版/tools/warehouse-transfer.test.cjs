const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const money = {uid:'coins',key:'etcitem:40308',count:1000};
const itemRules = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../data/item-use-data.js'),'utf8'),itemRules);
function fixture(inventory, storage = []) {
  let failSave = false;
  const rules = {
    'weapon:1': {stackable:false,bless:2},
    'etcitem:40308': {stackable:true,bless:1},
    'etcitem:2': {stackable:true,bless:1}
  };
  const context = {
    activeCharacterId:'hero',activeCharacterLevel:60,gameFlowState:'playing',job:'騎士',hp:100,mp:20,worldX:0,worldY:0,
    INTERFACE_CATALOG:{items:[{kind:'weapon',id:1,cursed:true},{kind:'etcitem',id:40308},{kind:'etcitem',id:2}]},
    ITEM_USE_RULES:{...itemRules.window.ITEM_USE_RULES,definitions:rules,handlers:{}},
    DBGameRules:{syncVitals(){},automaticSkills:(role, level, skills)=>skills},
    CharacterActions:{weapon:'unarmed',available:{weapons:['unarmed']},dead:false,reset(){}},
    GameEntry:{saveActive:()=>!failSave},
    document:{querySelector:()=>({})},stats(){},toast(){}
  };
  context.window = context;
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../data/owned-inventory.js'),'utf8'),context);
  const bag = context.OwnedInventory;
  bag.activate(inventory,storage);
  return {bag,fail:()=>{failSave=true;}};
}

test('拆分舊武器堆疊時，只有原 UID 保留強化、屬性與附魔',()=>{
  const {bag}=fixture([]);
  const weapon={uid:'old',key:'weapon:1',count:3,slot:'weapon',enchant:7,weaponBlessing:'blessed',
    attributeScroll:'etcitem:56261',attributeRank:2,soul:{id:42,lv:2}};
  const rows=bag.splitLegacyEquipment([weapon]);
  assert.equal(rows.length,3);
  assert.equal(new Set(rows.map(row=>row.uid)).size,3);
  assert.deepEqual({...rows[0]},{...weapon,count:1});
  for(const row of rows.slice(1)){
    assert.deepEqual({...row},{uid:row.uid,key:weapon.key,count:1,slot:null});
  }
  assert.equal(weapon.count,3);
});

test('裝備存入與領出保留強化、祝福狀態、鑑定、覺醒及附魔資料',()=>{
  const gear={uid:'gear',key:'weapon:1',count:1,slot:null,enchant:7,bless:1,unid:true,awakening:3,soul:{id:42,lv:2}};
  const {bag}=fixture([money,gear]);
  assert.equal(bag.transfer('gear',false,100),'');
  assert.equal(bag.storedItems[0].enchant,7);
  assert.equal(bag.transfer('gear',true,100),'');
  const restored=bag.snapshot.find(item=>item.uid==='gear');
  assert.equal(JSON.stringify(restored),JSON.stringify(gear));
  assert.equal(bag.snapshot.find(item=>item.uid==='coins').count,900);
});

test('倉庫只合併同狀態堆疊，且存檔失敗不扣取件費',()=>{
  const regular={uid:'regular',key:'etcitem:2',count:2};
  const blessed={uid:'blessed',key:'etcitem:2',count:3,bless:0};
  const {bag,fail}=fixture([money,regular],[blessed]);
  assert.equal(bag.transfer('blessed',true,100),'');
  assert.equal(bag.items.filter(item=>item.key==='etcitem:2').length,2);
  assert.equal(bag.transfer('blessed',false,100),'');
  fail();
  assert.match(bag.transfer('blessed',true,100),/未移動/);
  assert.equal(bag.items.find(item=>item.uid==='coins').count,900);
  assert.equal(bag.storedItems[0].count,3);
});

test('可部分存入堆疊，天幣獨立存取，批次失敗不會部分入庫',()=>{
  const regular={uid:'regular',key:'etcitem:2',count:12};
  const {bag}=fixture([money,regular]);
  assert.equal(bag.transfer('regular',false,0,5),'');
  assert.equal(bag.items.find(item=>item.uid==='regular').count,7);
  assert.equal(bag.storedItems[0].count,5);
  assert.notEqual(bag.storedItems[0].uid,'regular');
  assert.equal(bag.transferMoney(700,false),'');
  assert.equal(bag.transferMoney(250,true),'');
  assert.equal(bag.items.find(item=>item.key==='etcitem:40308').count,550);
  assert.equal(bag.storedItems.find(item=>item.key==='etcitem:40308').count,450);
  assert.match(bag.storeBatch(['regular','missing']),/找不到/);
  assert.equal(bag.items.find(item=>item.uid==='regular').count,7);
  assert.equal(bag.storeBatch(['regular']),'');
  assert.equal(bag.storedItems.find(item=>item.key==='etcitem:2').count,12);
  assert.equal(bag.sortWarehouse(),'');
});

const gear = (prefix,count) => Array.from({length:count},(_,i)=>({uid:prefix+i,key:'weapon:1',count:1,slot:null}));
test('背包上限 200 格，倉庫上限 300 格',()=>{
  for(const withdraw of [true,false]){
    const limit = withdraw?200:300;
    const inventory = gear('bag',withdraw?199:2);
    const storage = gear('storage',withdraw?2:299);
    const {bag} = fixture(inventory,storage);
    const prefix = withdraw?'storage':'bag';
    const destination = () => withdraw?bag.snapshot:bag.warehouse;
    const source = () => withdraw?bag.warehouse:bag.snapshot;

    assert.equal(bag.warehouseCapacity,300);
    assert.equal(bag.transfer(prefix+'0',withdraw,0),'');
    assert.equal(destination().length,limit);
    assert.match(bag.transfer(prefix+'1',withdraw,0),/欄位不足/);
    assert.equal(destination().length,limit);
    assert.equal(source()[0].uid,prefix+'1');
  }
});

test('舊背包超額時可保留和存入倉庫，超額格逐步減少後不能再取回',()=>{
  const {bag}=fixture(gear('bag',202),gear('storage',1));
  assert.equal(bag.items.length,202);
  assert.equal(bag.receive('weapon',1),false);
  assert.equal(bag.transfer('bag0',false,0),'');
  assert.equal(bag.items.length,201);
  assert.match(bag.transfer('storage0',true,0),/欄位不足/);
  assert.equal(bag.transfer('bag1',false,0),'');
  assert.equal(bag.items.length,200);
  assert.equal(bag.transfer('bag2',false,0),'');
  assert.equal(bag.transfer('storage0',true,0),'');
  assert.equal(bag.items.length,200);
});
