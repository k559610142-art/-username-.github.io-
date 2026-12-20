'use strict';

const {execFileSync} = require('node:child_process');
const {readFile,stat} = require('node:fs/promises');
const {writeFileSync,appendFileSync,readdirSync} = require('node:fs');
const path = require('node:path');
const {createHash}=require('node:crypto');
const versionFile=path.resolve(__dirname,'../asset-versions.js');
function readVersions(){
 const old=require('node:fs').readFileSync(versionFile,'utf8');
 const versions=JSON.parse(old.slice(old.indexOf('self.TM_ASSET_VERSIONS=')+'self.TM_ASSET_VERSIONS='.length).trim().replace(/;$/,''));
 return {old,versions};
}
function saveVersions(changes){
 const {old,versions}=readVersions();
 Object.assign(versions,changes);
 writeFileSync(versionFile,old.slice(0,old.indexOf('self.TM_ASSET_VERSIONS='))+'self.TM_ASSET_VERSIONS='+JSON.stringify(versions,null,1)+';\n');
}

const root = path.resolve(__dirname,'..');
const types = {
 '.bin':'application/octet-stream','.gif':'image/gif','.jpg':'image/jpeg','.jpeg':'image/jpeg',
 '.js':'text/javascript','.json':'application/json','.m4a':'audio/mp4','.mp3':'audio/mpeg',
 '.mp4':'video/mp4','.png':'image/png','.svg':'image/svg+xml','.wav':'audio/wav','.webp':'image/webp'
};

function storageObjectKey(file){
 return file.split('/').map(part=>
  /^[A-Za-z0-9._-]+$/.test(part)&&!part.startsWith('_tmu_')
   ?part:'_tmu_'+Buffer.from(part,'utf8').toString('base64url')
 ).join('/');
}

async function main(){
 const mode=process.argv[2]||'inventory';
 if(!['inventory','upload','verify'].includes(mode))throw Error('Use inventory, upload or verify.');
 const pirate=process.argv[3]==='--pirate-island';
 const tracked=pirate?[]:execFileSync('git',['ls-files','-z','--','assets/'],{cwd:root,maxBuffer:32*1024*1024})
  .toString('utf8').split('\0').filter(Boolean);
 const all=pirate?await pirateAssets():tracked.length>2?tracked:readdirSync(path.join(root,'assets'),{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile()).map(entry=>path.relative(root,path.join(entry.parentPath,entry.name)).split(path.sep).join('/'));
 const eligible=all.filter(file=>Object.hasOwn(types,path.extname(file).toLowerCase()));
 const selected=process.argv.slice(pirate?4:3);
 if(selected.some(file=>!eligible.includes(file)))throw Error('Use asset paths relative to the game folder.');
 const files=selected.length?[...new Set(selected)]:eligible;
 const excluded=all.length-eligible.length;
 if(mode==='inventory'){
  const groups={};
  for(const file of files){
   const ext=path.extname(file).toLowerCase();
   const group=groups[ext]??={files:0,bytes:0};
   group.files++;
   group.bytes+=(await stat(path.join(root,file))).size;
  }
  console.table(groups);
  console.log(files.length+' assets, '+excluded+' excluded files.');
  return;
 }

 const origin=new URL(process.env.TIANMO_STORAGE_URL||'');
 const bucket=process.env.TIANMO_STORAGE_BUCKET;
 const key=process.env.TIANMO_STORAGE_SERVER_KEY;
 if(origin.protocol!=='https:'||!bucket||!/^[-a-z0-9]+$/.test(bucket)||mode==='upload'&&!key)
  throw Error('Set the HTTPS project URL, destination bucket and server key in the local environment.');
 const changes={};
 const known={...require('./asset-baseline.json'),...readVersions().versions};
 let cursor=0,checked=0,failures=0,skipped=0,stop=false;
 const report=mode==='verify'?process.env.TIANMO_STORAGE_VERIFY_REPORT:null;
 const workers=mode==='verify'?Math.min(64,Math.max(1,parseInt(process.env.TIANMO_STORAGE_VERIFY_WORKERS,10)||8)):8;
 if(report)writeFileSync(report,'');
 console.log(mode+': '+files.length+' files in '+bucket);
 async function isAccessible(url,size){
  for(let attempt=0;;attempt++){
   try{
    const response=await fetch(url,{
     method:'HEAD',headers:{'Accept-Encoding':'identity'},signal:AbortSignal.timeout(15000),redirect:'error'
    });
    if(response.status===429||response.status>=500)throw Error('HTTP '+response.status);
    return response.ok&&Number(response.headers.get('content-length')??-1)===size;
   }catch(error){
    if(attempt>=2)throw error;
    await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)+Math.random()*300));
   }
  }
 }
 async function processFiles(){
  while(cursor<files.length&&!stop){
   const file=files[cursor++];
   try{
    const object=storageObjectKey(file);
    const publicUrl=new URL('/storage/v1/object/public/'+bucket+'/'+object,origin);
    const payload=await readFile(path.join(root,file));
    const expected=payload.length;
    const digest=createHash('sha256').update(payload).digest('hex').slice(0,24);
    const changed=known[object]!==digest;
    // Explicitly selected uploads can replace updated content of the same size.
    if(!changed&&!(mode==='upload'&&selected.length)&&await isAccessible(publicUrl,expected)){
     skipped++;
    }else if(mode==='upload'){
     const target=new URL('/storage/v1/object/'+bucket+'/'+object,origin);

     const headers={apikey:key,'Content-Type':types[path.extname(file).toLowerCase()],
      'Cache-Control':'max-age=3600','x-upsert':'true'};
     if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
     const upload=await fetch(target,{method:'POST',headers,body:payload,signal:AbortSignal.timeout(30000),redirect:'error'});
     if(!upload.ok){
      const response=await upload.json().catch(()=>null);
      const code=response?.code||response?.error;
      if([400,401,403].includes(upload.status)){
       stop=true;
       const reason=String(response?.message||'').replaceAll(key,'[hidden]').replace(/[a-zA-Z0-9_.-]{24,}/g,'[hidden]');
       console.error(reason.slice(0,180));
      }
      throw Error('upload HTTP '+upload.status+(/^[A-Za-z0-9 _-]{1,60}$/.test(code||'')?' ('+code+')':''));
     }
     await upload.body?.cancel();

     publicUrl.searchParams.set('tmv',digest);
     const check=await fetch(publicUrl,{redirect:'error',signal:AbortSignal.timeout(60000)});
     if(!check.ok||createHash('sha256').update(new Uint8Array(await check.arrayBuffer())).digest('hex').slice(0,24)!==digest)
      throw Error('public content verification failed');
     changes[object]=digest;
    }else{
     throw Error(changed?'local version differs from published index':'missing public object or byte count mismatch');
    }
    checked++;
   }catch(error){
    failures++;
    if(failures<=30)console.error(file+': '+error.message);
    if(report)appendFileSync(report,JSON.stringify({file,error:error.message})+'\n');
   }
   if((checked+failures)%250===0)console.log(checked+' / '+files.length+' accessible, '+skipped+' already present, '+failures+' failed');
  }
 }
 await Promise.all(Array.from({length:workers},processFiles));
 if(Object.keys(changes).length)saveVersions(changes);
 console.log(checked+' / '+files.length+' publicly accessible, '+skipped+' already present, '+failures+' failed, '+excluded+' excluded.');
 if(stop)console.error('Upload stopped after an authorization error.');
 if(failures||stop)process.exitCode=1;
}
async function pirateAssets(){
 const files=[];
 for(const id of [440,480,441,442,443,444]){
  const dir='assets/region-background/'+id+'/';
  const entries=readdirSync(path.join(root,dir));
  if(!entries.includes('map.json.js'))throw Error('Finalize map '+id+' first');
  for(const name of entries)if(/^(map|state_[\d_-]+)\.json(\.js)?$|^(page|cover)_[a-z0-9_,-]+\.webp$/.test(name))files.push(dir+name);
  files.push('assets/native-world/'+id+'/minimap.png');
 }
 const source=await readFile(path.join(root,'data/dungeon-monster-data.js'),'utf8');
 const blocks=source.split('// Incremental native map monsters: 440,480,441,442,443,444').slice(1);
 const sprites=new Set(blocks.flatMap(s=>s.split('// Incremental native map monsters:')[0].match(/dungeon-mob-\d+-\d+\.png/g)||[]));
 if(!sprites.size)throw Error('No pirate sprites found');
 return files.concat([...sprites].map(name=>'assets/native-monsters/'+name));
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});
module.exports={storageObjectKey,readVersions};
