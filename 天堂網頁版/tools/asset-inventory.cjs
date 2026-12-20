'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const {storageObjectKey}=require('./migrate-storage-assets.cjs');
// Run node tools/asset-inventory.cjs to check the local working copy.
// Use node tools/migrate-storage-assets.cjs upload assets/... for changed files.
// Publish asset-versions.js after verification. The baseline stays outside Pages.
const root=path.resolve(__dirname,'..');
async function inventory(){
 const out={},files=fs.readdirSync(path.join(root,'assets'),{recursive:true,withFileTypes:true}).filter(e=>e.isFile()&&/\.(png|webp|gif|jpe?g|svg|js|json|bin|mp4|mp3|m4a|wav)$/i.test(e.name));
 let i=0;
 await Promise.all(Array.from({length:6},async()=>{
  while(i<files.length){
   const e=files[i++],file=path.join(e.parentPath,e.name);
   const key=storageObjectKey(path.relative(root,file).split(path.sep).join('/'));
   out[key]=createHash('sha256').update(await fs.promises.readFile(file)).digest('hex').slice(0,24);
  }
 }));
 return Object.fromEntries(Object.keys(out).sort().map(k=>[k,out[k]]));
}
// The original baseline is immutable. Only verified uploads can advance a digest.
if(require.main===module)inventory().then(data=>{
 const known={...require('./asset-baseline.json'),...require('./migrate-storage-assets.cjs').readVersions().versions};
 const changed=Object.keys(data).filter(key=>data[key]!==known[key]);
 console.log(Object.keys(data).length+' assets, '+changed.length+' new or changed');
 for(const key of changed)console.log(key);
 if(changed.length)process.exitCode=1;
});
module.exports={inventory};
