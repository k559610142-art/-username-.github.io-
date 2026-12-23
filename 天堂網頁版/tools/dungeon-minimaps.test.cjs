const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('每張地監與島嶼地圖都有小地圖縮圖',()=>{
 const c={};c.window=c;
 for(const file of ['native-dungeon-maps','dungeon-minimaps'])vm.runInNewContext(fs.readFileSync(__dirname+'/../data/'+file+'.js','utf8'),c);
 const missing=Object.values(c.NATIVE_DUNGEON_MAPS).filter(map=>!(c.DUNGEON_MINIMAPS[map.id]?.[2]>0)).map(map=>map.id+' '+map.name);
 assert.deepEqual(missing,[]);
});
