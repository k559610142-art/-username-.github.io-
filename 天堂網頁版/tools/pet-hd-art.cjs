// 由原始大圖重做商城寵物的 2 倍圖集與卡片圖。
// 用法：node tools/pet-hd-art.cjs <原圖資料夾> [連接埠]，再以瀏覽器開啟 http://127.0.0.1:<連接埠>/
// 原圖資料夾內為 s1～s8.png（6×8 格）與 m1～m8.png（10×8 格），編號對應 mythic-pets.js 的寵物順序。
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const [source,port=8799]=process.argv.slice(2);
if(!source)throw Error('請提供原圖資料夾');
const output=path.resolve(__dirname,'../assets/native-monsters');
const page=`<!doctype html><meta charset="utf-8"><title>製作中</title><script>
const W=88,H=78,D=2,COLUMNS=16,PORTRAIT=256;
const load=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src});
const canvasOf=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
// 以連通區塊歸屬影格：跨格的尾巴、羽毛留給原主，鄰格碎片與雜點不混入。
async function cells(src,columns){
 const image=await load(src),w=image.naturalWidth,h=image.naturalHeight,sheet=canvasOf(w,h),pen=sheet.getContext('2d',{willReadFrequently:true});
 pen.drawImage(image,0,0);
 const pixels=pen.getImageData(0,0,w,h),a=pixels.data,label=new Int32Array(w*h),stack=new Int32Array(w*h),parts=[null];
 for(let at=0;at<w*h;at++){
  if(label[at]||a[at*4+3]<48)continue;
  const id=parts.length;let top=0,n=0,cx=0,cy=0,l=w,r=0;stack[top++]=at;label[at]=id;
  while(top){const p=stack[--top],x=p%w,y=(p-x)/w;n++;cx+=x;cy+=y;l=Math.min(l,x);r=Math.max(r,x);
   for(let dy=-1;dy<2;dy++)for(let dx=-1;dx<2;dx++){const u=x+dx,v=y+dy,q=v*w+u;if(u<0||v<0||u>=w||v>=h||label[q]||a[q*4+3]<48)continue;label[q]=id;stack[top++]=q;}}
  parts.push({n,cx:cx/n,cy:cy/n,span:r-l+1});
 }
 const cw=w/columns,ch=h/8,rows=[];
 for(let row=0;row<8;row++){rows.push([]);for(let col=0;col<columns;col++){
  const inside=p=>Math.floor(p.cx/cw)===col&&Math.floor(p.cy/ch)===row;
  // 兩隻相連時無法分離，只取格內範圍。
  const joined=p=>p.span>cw*1.35;
  const main=Math.max(0,...parts.filter(p=>p&&inside(p)&&!joined(p)).map(p=>p.n));
  const x0=Math.max(0,Math.floor((col-.35)*cw)),x1=Math.min(w,Math.ceil((col+1.35)*cw)),y0=Math.max(0,Math.floor((row-.35)*ch)),y1=Math.min(h,Math.ceil((row+1.35)*ch));
  const cut=canvasOf(x1-x0,y1-y0),cp=cut.getContext('2d'),part=cp.createImageData(cut.width,cut.height);
  let l=1e9,t=1e9,r=-1,b=-1;
  const owns=(x,y)=>{const id=label[y*w+x];if(!id)return false;const p=parts[id];
   if(joined(p))return x>=col*cw&&x<(col+1)*cw&&y>=row*ch&&y<(row+1)*ch;
   return inside(p)&&p.n>=Math.max(24,main*.004);};
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const q=(y*w+x)*4;if(!a[q+3])continue;
   let keep=owns(x,y);
   // 半透明邊緣跟著相鄰的本體保留。
   if(!keep&&!label[y*w+x])for(let k=0;k<25&&!keep;k++){const u=x+k%5-2,v=y+(k/5|0)-2;if(u>=0&&v>=0&&u<w&&v<h)keep=owns(u,v);}
   if(!keep)continue;
   part.data.set(a.subarray(q,q+4),((y-y0)*cut.width+x-x0)*4);
   if(a[q+3]>=48){l=Math.min(l,x-x0);t=Math.min(t,y-y0);r=Math.max(r,x-x0);b=Math.max(b,y-y0);}
  }
  if(r-l<cw*.25||b-t<ch*.25)throw Error(src+' 缺少影格 '+row+'/'+col);
  cp.putImageData(part,0,0);rows[row].push({cut,l,t,w:r-l+1,h:b-t+1});
 }}
 return rows;
}
async function save(canvas,name,quality){
 const blob=await new Promise(ok=>canvas.toBlob(ok,'image/webp',quality));
 const response=await fetch('/save/'+name,{method:'POST',body:blob});if(!response.ok)throw Error(await response.text());
 return name+' '+canvas.width+'x'+canvas.height+' '+blob.size;
}
(async()=>{
 const log=[],cards=canvasOf(PORTRAIT*8,PORTRAIT),card=cards.getContext('2d');card.imageSmoothingQuality='high';
 for(let index=0;index<8;index++){
  const atlas=canvasOf(W*D*COLUMNS,H*D*8),pen=atlas.getContext('2d');pen.imageSmoothingQuality='high';
  const groups=[await cells('/art/s'+(index+1)+'.png',6),await cells('/art/m'+(index+1)+'.png',10)];
  for(const [group,rows] of groups.entries()){
   const scale=Math.min(67/Math.max(...rows.map(c=>c[0].w)),53/Math.max(...rows.map(c=>c[0].h)));
   rows.forEach((row,r)=>row.forEach(({cut,l,t,w,h},c)=>{
    const ratio=Math.min(scale,82/w,66/h)*D,x=(group*6+c)*W*D,y=r*H*D;
    pen.save();pen.beginPath();pen.rect(x,y,W*D,H*D);pen.clip();
    // 舊圖集的影格由 (12,21) 起取 88×78，腳底在 (56,89)。
    pen.translate(x+44*D,y+68*D);if(index===5&&r===0)pen.scale(-1,1);
    pen.drawImage(cut,-(l+w/2)*ratio,-(t+h)*ratio,cut.width*ratio,cut.height*ratio);pen.restore();
   }));
  }
  const {cut,l,t,w,h}=groups[0][4][0],ratio=Math.min(236/w,236/h);
  card.drawImage(cut,l,t,w,h,index*PORTRAIT+(PORTRAIT-w*ratio)/2,(PORTRAIT-h*ratio)/2,w*ratio,h*ratio);
  log.push(await save(atlas,'mythic-pet-hd-'+(index+1)+'.webp',.82));
 }
 log.push(await save(cards,'mythic-pet-cards.webp',.92));
 document.body.textContent=log.join(' | ');document.title='完成';
})().catch(error=>{document.body.textContent=document.title='失敗 '+error.message});
</script><body>製作中`;
http.createServer(async(req,res)=>{
 try{
  const art=/^\/art\/([sm][1-8]\.png)$/.exec(req.url),name=/^\/save\/(mythic-pet-(?:hd-[1-8]|cards)\.webp)$/.exec(req.url);
  if(req.url==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(page);}
  if(art){res.setHeader('Content-Type','image/png');return res.end(fs.readFileSync(path.join(source,art[1])));}
  if(name&&req.method==='POST'){
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const data=Buffer.concat(chunks);if(data.toString('ascii',8,12)!=='WEBP')throw Error('不是 WebP');
   fs.writeFileSync(path.join(output,name[1]),data);return res.end('OK');
  }
  res.statusCode=404;res.end();
 }catch(error){res.statusCode=500;res.end(error.message);}
}).listen(Number(port),'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'));
