// Generate immutable server rules from the same equipment data as the game.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const ctx={console};ctx.window=ctx;vm.createContext(ctx);
const run=file=>vm.runInContext(read(file),ctx,{filename:file});
for(const [,file] of read('gm.html').matchAll(/src="(data\/[\w-]+\.js)\?/g)){
 if(file==='data/gm-admin.js')break;
 run(file);
}
for(const file of ['blessed-item-names','item-properties','equipment-sets'])run('data/'+file+'.js');
const gear={},sets=vm.runInContext('EquipmentSets.definitions',ctx);
for(const item of vm.runInContext('INTERFACE_CATALOG.items',ctx)){
 if(!['weapon','armor'].includes(item.kind)||item.drillRate)continue;
 const key=item.kind+':'+item.id;
 const alias=item.collectionBaseKey||(item.cursed?item.kind+':'+(item.id-200000):key);
 const b=item.bonuses||{},m=ctx.ItemProperties.attackModifiers(item,false),r=ctx.ItemProperties.attackModifiers(item,true);
 const slot=item.kind==='weapon'?'weapon':({helmet:'helm',shirt:'tshirt',T:'tshirt',gloves:'glove',amulet:'necklace',ring:'ring1',ring2:'ring1',guarder:'shield'}[item.type]||item.type);
 gear[key]=Object.fromEntries(Object.entries({slot,alias:alias!==key?alias:null,ac:item.ac,str:b.str,dex:b.dex,hp:b.hp,mp:b.mp,
  melee:m.damage,hit:m.hit,bowDamage:r.damage,bowHit:r.hit,bow:['bow','singlebow'].includes(item.type),oil:item.type==='parasol',
  axe:item.kind==='weapon'&&!item.twoHand&&item.name.includes('斧')}).filter(([,v])=>v));
}
const catalog={gear,sets:sets.map(s=>[s.keys,s.keys.map(k=>gear[k]?.alias||k),s.bonus,!s.collectionOnly&&s.name!=='冒險者配對']),
 tiers:ctx.Awakening.tiers.map(({ac,hp,damage,hit})=>({ac,hp,damage,hit}))};
const template=read('tools/supabase/collection-guard.sql.in');
const sql=template.replace('__CATALOG__',()=>JSON.stringify(catalog));
if(require.main===module)fs.writeFileSync(path.join(__dirname,'supabase/tianmo-collection-guard.sql'),sql);
module.exports={sql,catalog};
