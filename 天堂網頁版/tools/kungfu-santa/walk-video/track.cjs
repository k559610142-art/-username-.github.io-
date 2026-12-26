const fs=require('fs'),W=360,H=640,N=W*H,k=process.argv[2],start=+process.argv[3],files=fs.readdirSync('raw').filter(f=>f.startsWith(k+'-')&&f.endsWith('.rgb')).sort();
function morph(m,r,grow){let a=Uint8Array.from(m);for(let s=0;s<r;s++){const b=Uint8Array.from(a);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x;const v=grow?1:0;if(a[i]===v)continue;if(x&&a[i-1]===v||x<W-1&&a[i+1]===v||y&&a[i-W]===v||y<H-1&&a[i+W]===v)b[i]=v;}a=b;}return a;}
const pd=(A,i,B,j)=>{const d0=A[i*3]-B[j*3],d1=A[i*3+1]-B[j*3+1],d2=A[i*3+2]-B[j*3+2];return d0*d0+d1*d1+d2*d2;};
function relax(I,U,band,m,it=70,lam=1.5){const p=new Float32Array(N);for(let i=0;i<N;i++)p[i]=band[i]?1/(1+Math.exp(-U[i])):m[i];const L=[];for(let i=0;i<N;i++)if(band[i])L.push(i);
 const w=(i,j)=>Math.exp(-pd(I,i,I,j)/900);const G=L.map(i=>[w(i,i-1),w(i,i+1),w(i,i-W),w(i,i+W)]);
 for(let t=0;t<it;t++)L.forEach((i,n)=>{const g=G[n];const s=U[i]+lam*2*(g[0]*(p[i-1]-.5)+g[1]*(p[i+1]-.5)+g[2]*(p[i-W]-.5)+g[3]*(p[i+W]-.5));p[i]=1/(1+Math.exp(-s));});return p;}
function bandOf(m,r){const a=morph(m,r,true),b=morph(m,r,false),o=new Uint8Array(N);for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;o[i]=a[i]&&!b[i]?1:0;}return o;}
function keep(p){ // 去掉小碎塊與小洞
 const m=Uint8Array.from(p,v=>v>.5?1:0);for(const [v,min] of [[1,60],[0,25]]){const seen=new Uint8Array(N);for(let s=0;s<N;s++){if(seen[s]||m[s]!==v)continue;const q=[s];seen[s]=1;for(let h=0;h<q.length;h++){const i=q[h],x=i%W;for(const j of [x?i-1:-1,x<W-1?i+1:-1,i-W,i+W])if(j>=0&&j<N&&!seen[j]&&m[j]===v){seen[j]=1;q.push(j);}}if(q.length<min)for(const i of q)m[i]=1-v;}}return m;}
function initial(I,m0){const r=6,band=bandOf(m0,r),U=new Float32Array(N),R=16;for(let i=0;i<N;i++){if(!band[i])continue;const x=i%W,y=i/W|0;const f=[],b=[];for(let v=Math.max(0,y-R);v<=Math.min(H-1,y+R);v+=1)for(let u=Math.max(0,x-R);u<=Math.min(W-1,x+R);u+=1){const j=v*W+u;if(band[j])continue;(m0[j]?f:b).push(pd(I,i,I,j));}
  const q=a=>{if(!a.length)return 9000;a.sort((x,y)=>x-y);const n=Math.min(6,a.length);let s=0;for(let k=0;k<n;k++)s+=a[k];return s/n;};U[i]=Math.max(-4,Math.min(4,(q(b)-q(f))/350))+(m0[i]?.5:-.5);}
 return keep(relax(I,U,band,m0));}
function next(I,P,mp){const band=bandOf(mp,8),U=new Float32Array(N),R=9;for(let i=0;i<N;i++){if(!band[i])continue;const x=i%W,y=i/W|0;let f=1e9,b=1e9;if(x<2||x>W-3||y<2||y>H-3){U[i]=mp[i]?2:-2;continue;}
  for(let v=Math.max(1,y-R);v<=Math.min(H-2,y+R);v++)for(let u=Math.max(1,x-R);u<=Math.min(W-2,x+R);u++){const j=v*W+u,fg=mp[j];let d=pd(I,i,P,j)*2+((u-x)**2+(v-y)**2)*4,lim=fg?f:b;if(d>=lim)continue;for(const o of [-1,1,-W,W,-W-1,-W+1,W-1,W+1]){d+=pd(I,i+o,P,j+o);if(d>=lim)break;}if(d<lim){if(fg)f=d;else b=d;}}
  U[i]=Math.max(-5,Math.min(5,(b-f)/1100));}
 return keep(relax(I,U,band,mp));}
const K=+k;
function bgc(I){const blue=(z,r0)=>{const m=new Uint8Array(N);for(let y=0;y<H;y++)for(let x=0;x<W;x++){if(!z(x*2,y*2))continue;const i=y*W+x,r=I[i*3],g=I[i*3+1],b=I[i*3+2];if(b>r+14&&b>45&&(b>g+3||b>r+40))m[i]=1;}return morph(morph(m,r0,false),r0+1,true).map((v,i)=>v&m[i]);};
 const or=(a,b)=>a.map((v,i)=>v|b[i]);
 if(K===1){const m=new Uint8Array(N);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const X=x*2,Y=y*2,i=y*W+x,r=I[i*3],g=I[i*3+1],b=I[i*3+2];if(Y<540&&X>235&&X<470)continue;if(r>140&&g>r*.84&&b<g*.62&&g-b>75)m[i]=1;}
  return or(morph(morph(m,1,false),2,true).map((v,i)=>v&m[i]),blue((x,y)=>y>850,2));}
 if(K===2)return blue((x,y)=>y>820,5);
 if(K===3)return or(blue((x,y)=>y>800,5),blue((x,y)=>x>450&&y<620&&!(y>210&&y<290&&x<480),3));
 return blue((x,y)=>x>300||y>300,2);}
const cut=(I,m)=>{const b=bgc(I);for(let i=0;i<N;i++)if(b[i])m[i]=0;return keep(Float32Array.from(morph(morph(m,1,false),1,true)));};
let P=fs.readFileSync('raw/'+files[start]),m=initial(P,Uint8Array.from(fs.readFileSync(`raw/${k}.init`),v=>v>127?1:0));m=cut(P,m);
const save=(n,m)=>fs.writeFileSync('raw/'+files[n].replace('.rgb','.mask'),Buffer.from(m.map(v=>v*255)));save(start,m);const T=Date.now();
for(let n=start+1;n<files.length;n++){const I=fs.readFileSync('raw/'+files[n]);m=cut(I,next(I,P,m));save(n,m);P=I;}console.log(k,files.length,Date.now()-T,'ms');
