const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('商城寵物 0 星用原造型、1 星起用 2 倍新造型，新圖讀不到時改回原造型',()=>{
 const ctx={location:{hostname:'x'}};ctx.window=ctx;
 const M=vm.runInNewContext(fs.readFileSync(__dirname+'/../data/mythic-pets.js','utf8')+';MythicPets',ctx);
 const plain=value=>JSON.parse(JSON.stringify(value));
 const check=(art,w,h,ox,oy,sheet)=>{for(const [name,frames] of Object.entries(art.frames))for(const [file,dx,dy,sw,sh,,sx,sy,atlas] of frames){
  assert.equal(file,art.file);assert.deepEqual([dx,dy,sw,sh],[-44,-69,88,78]);assert.equal(atlas,sheet);
  assert.equal(sy,Number(name[1])*h+oy);assert.equal((sx-ox)%w,0);assert.ok(sx>=0&&sx+sw<=sheet&&sy+sh<=h*8);
 }};
 M.pets.forEach((pet,index)=>{
  const hd='mythic-pet-hd-'+(index+1)+'.webp',old='mythic-pet-motion-'+(index+1)+'.webp';
  assert.equal(M.gfxOf(pet.id,0),pet.id);
  for(const star of [1,6])assert.equal(M.gfxOf(1000000+index+1,star),pet.id+10);
  assert.equal(pet.file,old);assert.equal(M.density(old),1);check(pet,112,112,12,21,1792);
  assert.equal(pet.star.file,hd);assert.equal(M.density(hd),2);check(pet.star,88,78,0,0,1408);
  const poses=pet.star.frames['d0/idle'];
  assert.equal(M.useOriginalArt(hd),old);assert.equal(pet.star.frames['d0/idle'],poses);
  assert.deepEqual(plain(pet.star.frames),plain(pet.frames));
  assert.equal(M.useOriginalArt(hd),null);
 });
});
