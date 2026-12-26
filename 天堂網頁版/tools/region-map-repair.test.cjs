const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
const source=fs.readFileSync(path.join(root,'data/region-map-repair.js'),'utf8'),ctx={window:{}};
vm.createContext(ctx);vm.runInContext(source,ctx);const repair=ctx.window.RegionMapRepair;
test('Map 475 repair is restricted to the two affected pages and exact malformed group IDs',()=>{
 assert.equal(repair.targets('475/page_4_1.webp'),true);
 assert.equal(repair.targets('475/page_5_1.webp'),true);
 assert.equal(repair.targets('475/page_5_0.webp'),false);
 assert.equal(repair.targets('474/page_5_1.webp'),false);
 assert.equal(repair.brokenGroup(475,'475:32768,32832:239'),true);
 assert.equal(repair.brokenGroup(475,'475:32768,32832:248'),false);
 assert.equal(repair.brokenGroup(475,'475:32704,32832:239'),false);
 assert.equal(repair.brokenGroup(474,'475:32768,32832:239'),false);
});
test('Both damaged page rectangles have complete existing local and Storage-baseline tile sources',()=>{
 const manifest=read('assets/native-world/manifest-atlas64.json'),map=manifest.maps[475],chunks=map.chunks.map(e=>read('assets/native-world/475/'+e[2]+'.json')),baseline=read('tools/asset-baseline.json');
 for(const [file,rect]of Object.entries(repair.rectangles)){
  const plan=repair.plan(map,chunks,rect);assert.ok(plan.rows.length>0);
  const pages=new Set([...plan.needed].map(id=>Math.floor(id/manifest.atlasTiles)));
  for(const page of pages){const file='assets/native-world/'+manifest.atlas[page];assert.ok(fs.existsSync(path.join(root,file)),file);assert.ok(baseline[file],file);}
  assert.ok(plan.rows.every(r=>r.x+rect.x<rect.right&&r.x+rect.x+64>rect.left&&r.y+rect.y<rect.bottom&&r.y+rect.y+64>rect.top),file);
 }
});
test('Filtering malformed decorations preserves the floor and normal object order',()=>{
 const map={startX:32768,startY:32832,width:64},c={x:32768,y:32832,floor:[1],extra:[0,0,2],groups:[[239,[0,0,3,3]],[248,[0,0,9,4]],[250,[0,0,5,5]]]},rect={x:0,y:0,left:0,top:0,right:1024,bottom:1024};
 assert.deepEqual(Array.from(repair.plan(map,[c],rect).rows,r=>r.t),[1,2,5,4]);
});
