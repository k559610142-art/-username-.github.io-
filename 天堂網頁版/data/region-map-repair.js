// Map 475: bypass the malformed decorative object groups in the two affected
// region pages. Compose only their damaged rectangles from existing terrain
// sources; leave every other pixel, collision cell and map unchanged.
window.RegionMapRepair=(()=>{
 const base='assets/native-world/',bad=new Set([236,238,239,240,241,242,243,245,246,247,256,257,258,260,263,264,265,266,267,268,269,270,271,277,278,279,291]);
 const rectangles={'475/page_4_1.webp':{x:4096,y:1024,left:4968,top:1380,right:5120,bottom:1780},'475/page_5_1.webp':{x:5120,y:1024,left:5120,top:1212,right:5584,bottom:1756}};
 const broken=(id,gx,gy,gid)=>id===475&&gx===32768&&gy===32832&&bad.has(gid);
 const brokenGroup=(id,group)=>{const match=/^475:32768,32832:(\d+)$/.exec(group);return id===475&&!!match&&bad.has(Number(match[1]));};
 const targets=file=>Object.hasOwn(rectangles,file);
 function plan(map,chunks,rect){
  const floors=[],objects=[],needed=new Set();
  const add=(c,x,y,t,depth=null)=>{const a=c.x-map.startX,b=c.y-map.startY,px=(a+b+x-Math.floor(x/2)+y)*24,py=(b-a+map.width+y-Math.floor(x/2))*12-12;
   if(px>=rect.right||px+64<=rect.left||py>=rect.bottom||py+64<=rect.top)return;
   const row={x:px-rect.x,y:py-rect.y,t,depth};(depth===null?floors:objects).push(row);needed.add(t);
  };
  for(const c of chunks){
   for(let i=0;i<c.floor.length;i++)add(c,i%128,Math.floor(i/128),c.floor[i]);
   for(let i=0;i<c.extra.length;i+=3)add(c,c.extra[i],c.extra[i+1],c.extra[i+2]);
   for(const [gid,pieces]of c.groups){if(broken(475,c.x,c.y,gid))continue;for(let i=0;i<pieces.length;i+=4)add(c,pieces[i],pieces[i+1],pieces[i+3],pieces[i+2]);}
  }
  objects.sort((a,b)=>a.depth-b.depth);return {rows:[...floors,...objects],needed};
 }
 let sourcePromise=null;
 async function read(file){const res=await fetch(base+file);if(!res.ok)throw Error('Map repair source unavailable: '+file);return res.json();}
 function sources(){return sourcePromise||=read('manifest-atlas64.json').then(async manifest=>{const map=manifest.maps[475];return {manifest,map,chunks:await Promise.all(map.chunks.map(e=>read('475/'+e[2]+'.json')))};}).catch(error=>{sourcePromise=null;throw error;});}
 const atlases=new Map();
 function atlas(file){if(!atlases.has(file)){const promise=new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Map repair atlas unavailable: '+file));img.src=base+file;});atlases.set(file,promise);promise.catch(()=>atlases.delete(file));}return atlases.get(file);}
 function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
 function mix(pen,src,row,box){const l=Math.max(row.x,box.left),t=Math.max(row.y,box.top),r=Math.min(row.x+64,box.right),b=Math.min(row.y+64,box.bottom);if(l>=r||t>=b)return;
  const pixels=pen.getImageData(l,t,r-l,b-t),d=pixels.data;
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){const q=((y-row.y)*64+x-row.x)*4;if(!src[q+3])continue;const i=((y-t)*(r-l)+x-l)*4,back=(Math.round(d[i]*31/255)<<10)|(Math.round(d[i+1]*31/255)<<5)|Math.round(d[i+2]*31/255),fg=(Math.round(src[q]*31/255)<<10)|(Math.round(src[q+1]*31/255)<<5)|Math.round(src[q+2]*31/255),color=(back+65535-fg)&32767;d[i]=(color>>10&31)*255/31;d[i+1]=(color>>5&31)*255/31;d[i+2]=(color&31)*255/31;}
  pen.putImageData(pixels,l,t);
 }
 async function repair(file,original){
  if(!targets(file))return original;
  const rect=rectangles[file],{manifest,map,chunks}=await sources(),{rows,needed}=plan(map,chunks,rect),per=manifest.atlasTiles||64,cols=manifest.atlasColumns||8,blends=new Set(manifest.blendTiles||[]),pages=[...new Set([...needed].map(t=>Math.floor(t/per)))],loaded=new Map();
  let cursor=0;await Promise.all(Array.from({length:Math.min(6,pages.length)},async()=>{while(cursor<pages.length){const page=pages[cursor++];loaded.set(page,await atlas(manifest.atlas[page]));}}));
  const result=canvas(original.naturalWidth,original.naturalHeight),pen=result.getContext('2d',{willReadFrequently:true}),sample=canvas(64,64).getContext('2d',{willReadFrequently:true}),box={left:rect.left-rect.x,top:rect.top-rect.y,right:rect.right-rect.x,bottom:rect.bottom-rect.y};
  pen.drawImage(original,0,0);pen.save();pen.beginPath();pen.rect(box.left,box.top,box.right-box.left,box.bottom-box.top);pen.clip();pen.fillStyle='#101b17';pen.fillRect(box.left,box.top,box.right-box.left,box.bottom-box.top);pen.imageSmoothingEnabled=false;
  for(const row of rows){const img=loaded.get(Math.floor(row.t/per)),slot=row.t%per,sx=slot%cols*64,sy=Math.floor(slot/cols)*64;
   if(blends.has(row.t)){sample.clearRect(0,0,64,64);sample.drawImage(img,sx,sy,64,64,0,0,64,64);mix(pen,sample.getImageData(0,0,64,64).data,row,box);}
   else pen.drawImage(img,sx,sy,64,64,row.x,row.y,64,64);
  }
  pen.restore();return result;
 }
 return {targets,brokenGroup,plan,repair,rectangles};
})();
