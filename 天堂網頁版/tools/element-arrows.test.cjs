const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('屬性箭只保留四筆，背包及倉庫舊存檔保留屬性、數量及 UID',()=>{
 const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
 const c=vm.createContext({});c.window=c;
 for(const f of ['interface-catalog','item-use-data','db-native-catalog'])vm.runInContext(read(f),c);
 const arrows=c.INTERFACE_CATALOG.items.filter(i=>i.type==='arrow');
 assert.equal(arrows.length,13);
 assert.equal(new Set(arrows.map(i=>i.name)).size,13);
 const src=read('owned-inventory');
 vm.runInContext('const rules=ITEM_USE_RULES;'+src.slice(src.indexOf(' const isEquipmentKey='),src.indexOf(' const money=')),c);
 for(const [old,id,element] of [[67022,84080,'火'],[67023,84077,'地'],[67024,84079,'風'],[67025,84078,'水']]){
  const key='etcitem:'+id;
  assert.equal(arrows.find(i=>i.id===id).name,element+'靈的黑色米索莉箭');
  const rows=[{uid:'a',key:'etcitem:'+old,count:999},{uid:'b',key,count:12}];
  const next=c.splitLegacyEquipment(rows);
  assert.deepEqual(JSON.parse(JSON.stringify(next)),[{...rows[0],key},rows[1]]);
  assert.deepEqual(c.splitLegacyEquipment(next),next);
 }
});
