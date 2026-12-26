// 側面動作（使用者 2026-12-26 提供賽亞老人1～3 與終極的左右側身照）：puppet.html?form=2..5&side=1。
// side-artN.webp＝原圖左半邊（面向左，綠幕未去背）；部位範圍與關節在 parts-side.json，座標都是原圖像素。
// 手臂與腿沿關節切成細條彎曲（bend），手肘、膝蓋不會斷開；腳會自動踩在地面（plant）。面向右側由遊戲鏡射。
let Q,J,SL={};const BOOT={};
const isKey=(r,g,b)=>g>Math.max(r,b)+6;
function keyed(img){const c=cv(img.width,1960),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0);const m=x.getImageData(0,0,c.width,c.height),d=m.data;
 for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;let [r,g,b]=[d[i],d[i+1],d[i+2]];const a=1-Math.max(0,Math.min(1,(g-Math.max(r,b)-6)/200));if(a<.08){d[i+3]=0;continue;}d[i]=Math.min(255,Math.max(0,(r-(1-a)*30)/a));d[i+2]=Math.min(255,b/a);d[i+1]=Math.min(Math.max(d[i],d[i+2]),Math.max(0,(g-(1-a)*255)/a));d[i+3]=a*255;}
 x.putImageData(m,0,0);return c;}
// 從外緣往內清掉混進輪廓的鬥氣，遇到黑色輪廓線就停
function clean(c,deep=16){const x=c.getContext('2d',{willReadFrequently:true}),w=c.width,h=c.height,m=x.getImageData(0,0,w,h),d=m.data,seen=new Uint8Array(w*h);let st=[];
 const flame=ULT?i=>d[i+1]>.36*d[i]&&d[i+2]<95&&d[i]>170:i=>d[i+1]>.76*d[i]&&d[i+2]<.62*d[i]&&d[i]>110;
 for(let i=0;i<w*h;i++)if(!d[i*4+3]&&(d[i*4+7]||i&&d[i*4-1]||d[(i+w)*4+3]||i>=w&&d[(i-w)*4+3]))st.push(i);
 for(let k=0;k<deep;k++){const nx=[];for(const i of st)for(const j of [i-1,i+1,i-w,i+w]){if(j<0||j>=w*h||seen[j]||!d[j*4+3])continue;if(flame(j*4)||d[j*4+3]<150){seen[j]=1;d[j*4+3]=0;nx.push(j);}}st=nx;}
 x.putImageData(m,0,0);return c;}
function cutS(art,poly,raw){const c=cv(art.width,1960),x=c.getContext('2d');x.save();path(x,poly);x.clip();x.drawImage(art,0,0);x.restore();return raw?c:clean(c);}
const tint=(c,col,a)=>{const o=cv(c.width,c.height),x=o.getContext('2d');x.drawImage(c,0,0);x.globalCompositeOperation='source-atop';x.globalAlpha=a;x.fillStyle=col;x.fillRect(0,0,c.width,c.height);return o;};
// 爆衣階段沒有側身照：沿用賽亞老人1，金色鬍子與頭髮改成白色，不畫鬥氣
function whiten(c){const x=c.getContext('2d',{willReadFrequently:true}),m=x.getImageData(0,0,c.width,c.height),d=m.data;
 for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const r=d[i],g=d[i+1],b=d[i+2],k=Math.max(0,Math.min(1,(g/(r+1)-.66)/.1))*Math.min(1,Math.max(0,(r-b-12)/30));if(!k)continue;const l=Math.min(250,(r*.5+g*.5)*1.04+8);d[i]+=(l-r)*k;d[i+1]+=(l*.985-g)*k;d[i+2]+=(l*.96-b)*k;}
 x.putImageData(m,0,0);return c;}
const loadFront=load; // 鬥氣改用正面同一層：寬度一致，轉身時不會忽寬忽窄，也沒有貼紙般的直邊
async function loadSide(){
 if(SAIYAN){await loadFront();SL.wide=ULT?ember(L.aura):L.aura;}
 const all=await(await fetch('parts-side.json')).json(),img=async n=>{const i=new Image();i.src=`side-art${n}.webp`;await i.decode();return keyed(i);};
 const N=Math.max(2,STAGE);Q=all[N];J=Q.joints;const art=await img(N),art5=ULT?art:await img(5);SL.art=art;
 // 靴子：只有終極那張畫完整，其他階段共用
 {const b=cv(300,230),x=b.getContext('2d');x.translate(-170,-1450);path(x,all[5].boot);x.save();x.clip();x.drawImage(art5,0,0);x.restore();BOOT.img=b;}
 // 軀幹：被手臂擋住的側背用腹肌紋理補畫
 {const c=cv(art.width,1960),x=c.getContext('2d'),[bx,by,bw,bh]=Q.belly,[sk,dk]=Q.skin,back=Math.max(...Q.torso.map(p=>p[0]));x.save();path(x,Q.torso);x.clip();
  const g=x.createLinearGradient(J.sh[0]-130,0,back,0);g.addColorStop(0,sk);g.addColorStop(1,dk);x.fillStyle=g;x.fillRect(0,0,art.width,1960);
  x.globalAlpha=.75;x.save();x.translate(J.sh[0]-110+bw*1.25,0);x.scale(-1,1);x.drawImage(art,bx,by,bw,bh,0,J.sh[1]+40,bw*1.25,bh*1.35);x.restore();x.globalAlpha=1;
  // 背闊肌與肩胛的線條
  x.strokeStyle='rgba(50,16,6,.75)';x.lineWidth=7;x.lineCap='round';const X=J.sh[0],Y=J.sh[1];for(const q of [[[X-60,Y+70],[X-10,Y+150,X+40,Y+190,X+70,Y+150]],[[X-70,Y+150],[X-30,Y+230,X+20,Y+260,X+50,Y+230]],[[X+60,Y-60],[X+30,Y,X+50,Y+60,X+90,Y+80]]]){smooth(x,q);x.stroke();}
  const s=x.createLinearGradient(back-110,0,back,0);s.addColorStop(0,'rgba(40,10,0,0)');s.addColorStop(1,'rgba(40,10,0,.55)');x.fillStyle=s;x.fillRect(0,0,art.width,1960);
  x.save();const o=cv(art.width,1960),y=o.getContext('2d');y.drawImage(cutS(art,Q.torso),0,0);y.globalCompositeOperation='destination-out';path(y,Q.arm);y.fill();y.lineWidth=10;y.stroke();if(!ULT||1){y.globalCompositeOperation='destination-out';path(y,Q.head);y.fill();}x.drawImage(o,0,0);x.restore();x.restore();
  path(x,Q.torso);x.strokeStyle='#1d0a05';x.lineWidth=8;x.lineJoin='round';x.save();x.clip();x.stroke();x.restore();SL.torso=c;}
 SL.head=STAGE<4?clean(cutS(art,Q.head,true),34):cutS(art,Q.head,true);if(STAGE===1)SL.head=whiten(SL.head);SL.arm=cutS(art,Q.arm);
 // 腰帶與外衣：手臂擋住的地方補布料、毛邊與腰帶後段
 {const c=cutS(art,Q.hips),x=c.getContext('2d'),[a,b,w,h]=Q.cloth,[bx,by,bw,bh,b0,b1]=Q.belt;x.save();x.globalCompositeOperation='source-atop';x.save();path(x,Q.arm);x.clip();x.fillStyle='#a01510';x.fillRect(0,0,art.width,1960);const [f0,f1]=Q.fur;x.drawImage(art,a,b,w,h,f0[0]-60,f0[1]-190,w*1.6,h*1.7);
  x.globalCompositeOperation='source-over';x.lineJoin=x.lineCap='round';for(const [col,wd,j] of [['#5a4a48',50,7],['#e9e2dc',42,7],['#f4ece4',16,3]]){x.strokeStyle=col;x.lineWidth=wd;x.beginPath();for(let i=0;i<=9;i++){const t=i/9;x.lineTo(f0[0]+(f1[0]-f0[0])*t,f0[1]+(f1[1]-f0[1])*t+(i%2?j:-j));}x.stroke();}x.restore();x.restore();
  x.save();x.beginPath();x.rect(b0-4,by,b1-b0+4,bh);x.clip();for(let X=b0,i=0;X<b1;X+=bw,i++){x.save();x.translate(X-4,by);if(!(i%2)){x.translate(bw,0);x.scale(-1,1);}x.drawImage(art,bx,by,bw,bh,0,0,bw,bh);x.restore();}const g=x.createLinearGradient(b0,0,b1,0);g.addColorStop(0,'rgba(10,0,0,.25)');g.addColorStop(1,'rgba(10,0,0,.6)');x.fillStyle=g;x.fillRect(b0,by,b1-b0,bh);x.strokeStyle='#150504';x.lineWidth=6;x.strokeRect(b0-60,by,b1-b0+60,bh);x.restore();SL.hips=c;}
 // 褲子：拳頭擋住的地方用旁邊的布料補
 {const c=cv(art.width,1960),x=c.getContext('2d'),[a,b,w,h]=Q.cloth;x.save();path(x,Q.leg);x.clip();x.drawImage(clean(cutS(art,Q.leg,true)),0,0);
  x.save();path(x,Q.arm);x.clip();x.fillStyle='#8d0d09';x.fillRect(0,0,art.width,1960);for(let i=0;i<3;i++){x.save();x.translate(0,Math.min(...Q.leg.map(p=>p[1]))+i*h);if(i%2){x.translate(0,h);x.scale(1,-1);}x.drawImage(art,a,b,w,h,J.hip[0]-w*.75,0,w*1.5,h);x.restore();}x.restore();x.restore();SL.leg=c;}
 SL.armF=tint(SL.arm,ULT?'#2a0008':'#3a1406',.5);SL.legF=tint(SL.leg,'#1c0002',.5);BOOT.far=tint(BOOT.img,'#1c0002',.5);
 if(Q.mane){const c=cv(art.width,1960),x=c.getContext('2d');x.fillStyle=ULT?'#1b0d08':'#a86c08';path(x,Q.maneU);x.fill();x.save();x.clip();x.strokeStyle=ULT?'#4a2616':'#e9ae22';x.lineWidth=ULT?5:9;for(let i=0;i<26;i++){x.beginPath();x.moveTo(J.neck[0]-30+i*10,J.neck[1]-90);x.quadraticCurveTo(J.neck[0]+20+i*14,J.neck[1]+130,J.neck[0]-20+i*13,J.neck[1]+420);x.stroke();}x.restore();x.drawImage(cutS(art,Q.mane,true),0,0);SL.mane=c;}
 if(Q.tail)SL.tail=cutS(art,Q.tail);
 // 鬥氣：扣掉身體，空洞補同色火光，再疊縮小的火焰；上下切邊淡出
 {const body=cv(art.width,1960),y=body.getContext('2d');for(const n of ['mane','tail','torso','leg','hips','head','arm'])if(SL[n])y.drawImage(SL[n],0,0);
  const a=cv(art.width,1960),z=a.getContext('2d');z.drawImage(art,0,0);z.globalCompositeOperation='destination-out';z.drawImage(body,0,0);z.drawImage(body,0,0);
  // 只留火焰與電光：碎布、另一隻手腳不可留在鬥氣層
  {const m=z.getImageData(0,0,a.width,1960),d=m.data;for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const r=d[i],g=d[i+1],b=d[i+2];if(b>r*1.03&&b>130)continue;if(ULT?g>.4*r&&b<.6*r&&r>150:g>.68*r&&b<.72*r&&r>110){if(r<g*1.1)d[i]=Math.min(255,g*1.1);}else d[i+3]=0;}z.putImageData(m,0,0);if(STAGE===4){z.globalCompositeOperation='destination-out';const g=z.createLinearGradient(0,760,0,960);g.addColorStop(0,'#000');g.addColorStop(1,'rgba(0,0,0,0)');z.fillStyle=g;z.fillRect(0,0,art.width,1960);}}
  const c=cv(1000,2100),x=c.getContext('2d'),h=cv(art.width,1960),q=h.getContext('2d');const [fx,fy,fw,fh]=Q.flame;
  q.fillStyle=ULT?'#f07010':'#e8b400';q.fillRect(0,0,art.width,1960);for(let X=0,i=0;X<art.width;X+=fw*.8,i++)for(let Y=-(i%3)*fh*.3,j=0;Y<1960;Y+=fh*.9,j++){q.save();q.translate(X,Y);if(i%2){q.translate(fw,0);q.scale(-1,1);}q.drawImage(a,fx,fy,fw,fh,0,0,fw,fh);q.restore();}
  {const k=cv(art.width,1960),u=k.getContext('2d');u.filter='blur(9px)';u.drawImage(body,0,0);u.drawImage(body,0,0);q.globalCompositeOperation='destination-in';q.drawImage(k,0,0);if(STAGE===4){q.globalCompositeOperation='destination-out';const g=q.createLinearGradient(0,700,0,1000);g.addColorStop(0,'#000');g.addColorStop(1,'rgba(0,0,0,0)');q.fillStyle=g;q.fillRect(0,0,art.width,1960);}}
  x.translate(150,60);x.globalAlpha=.9;x.drawImage(h,0,0);
  x.globalAlpha=1;x.drawImage(a,0,0);x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='destination-out';
  for(const [u,v] of [[ULT?80:230,ULT?20:60],[1640,1810]]){const g=x.createLinearGradient(0,u,0,v);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,1000,2100);}
  for(const [u,v] of [[190,150],[150+art.width-40,150+art.width]]){const g=x.createLinearGradient(u,0,v,0);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,1000,2100);}
  SL.aura=c;}
}
const rad=a=>a*Math.PI/180,rot=([x,y],a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
// 沿關節彎曲：pts＝關節（由上往下），ang＝每段的絕對角度；回傳末端 [位置, 角度]
function bend(x,img,pts,ang,top,end,ramp=70,dry){
 const ax=y=>{let i=0;while(i<pts.length-2&&y>pts[i+1][1])i++;const [a,b]=[pts[i],pts[i+1]];return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);};
 const an=y=>{let v=ang[0];for(let i=1;i<ang.length;i++){const k=pts[i][1],t=Math.max(0,Math.min(1,(y-k+ramp)/(2*ramp)));v+=(ang[i]-ang[i-1])*t*t*(3-2*t);}return rad(v);};
 const [sx,sy]=pts[0],w=img?.width;let c=[sx,sy];const D=6;
 if(!dry){x.save();x.translate(sx,sy);x.rotate(an(sy));x.translate(-sx,-sy);x.drawImage(img,0,top,w,sy-top+2,0,top,w,sy-top+2);x.restore();}
 const marks={};
 for(let y=sy;y<end;y+=D){const a=an(y);if(!dry){x.save();x.translate(...c);x.rotate(a);const e=Math.abs(an(y+D)-an(y-D))*70;x.drawImage(img,0,y-2,w,D+4,-ax(y),-2-e/2,w,D+4+e);x.restore();}
  for(const [i,p] of pts.entries())if(i&&y<=p[1]&&y+D>p[1])marks[i]=[c,a];const d=rot([ax(y+D)-ax(y),D],a);c=[c[0]+d[0],c[1]+d[1]];}
 return marks;
}
// 側面姿勢：arm*＝[肩,肘,腕]、leg*＝[髖,膝,腳掌]（絕對角度，正＝往前／往上抬），lift＝離地高度
const S0={dx:0,lift:0,rot:0,torso:0,head:0,hip:0,armN:[0,0,0],armF:[8,10,10],legN:[2,-2,0],legF:[-3,-5,0],aura:1,glow:0,shade:0,orb:0,ghost:0,flash:0,down:0,plant:1};
const sp=o=>({...S0,...o});const smix=(a,b,t)=>Object.fromEntries(Object.keys(S0).map(k=>[k,mix(a[k],b[k],t)]));
const legPts=()=>[J.hip,J.kn,J.an];
function legEnd(a){const m=bend(null,null,legPts(),[a[0],a[1]],0,J.an[1]+7,70,true)[2][0],r=rad(a[2]);return Math.max(...[[-150,205],[80,205]].map(v=>m[1]+rot(v,r)[1]));}
function volume(b){const inv=(col,dx,dy,bl)=>{const c=cv(b.width,b.height),x=c.getContext('2d');x.fillStyle=col;x.fillRect(0,0,c.width,c.height);x.globalCompositeOperation='destination-out';x.drawImage(b,0,0);const o=cv(b.width,b.height),y=o.getContext('2d');y.filter=`blur(${bl}px)`;y.drawImage(c,dx,dy);y.filter='none';y.globalCompositeOperation='destination-in';y.drawImage(b,0,0);return o;};
 const lo=inv('#2a0c10',-16*SS,-5*SS,13*SS),hi=inv('#ffd9a0',7*SS,8*SS,7*SS),x=b.getContext('2d');x.save();x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='multiply';x.globalAlpha=.75;x.drawImage(lo,0,0);x.globalCompositeOperation='screen';x.globalAlpha=.28;x.drawImage(hi,0,0);x.restore();}
function drawSide(p,n=0){
 if(!SAIYAN)p={...p,aura:0};
 const b=cv(W*SS,H*SS),x=b.getContext('2d');x.imageSmoothingQuality='high';const K=S*Q.k,GY=J.an[1]+205;
 let {legN,legF}=p;if(p.plant&&!p.lift){const fit=(a,to)=>{let lo=0,hi=1;for(let i=0;i<8;i++){const t=(lo+hi)/2;legEnd(a.map(v=>v*t))<to?hi=t:lo=t;}return a.map(v=>v*lo);};const n0=legEnd(legN),f0=legEnd(legF);if(n0<f0-4)legN=fit(legN,f0-3);else if(f0<n0-4)legF=fit(legF,n0-3);}
 const low=Math.max(legEnd(legN),legEnd(legF)),hipY=p.down?0:GY-low;
 const world=x=>{x.translate(OX+p.dx*K,OY-p.lift*K);x.rotate(rad(p.rot));x.scale(K,K);x.translate(-Q.foot,-GY);x.translate(0,hipY);};
 const torsoAt=x=>{x.translate(...J.waist);x.rotate(rad(p.torso));x.translate(-J.waist[0],-J.waist[1]);};
 const headAt=(x,f=1)=>{x.translate(...J.neck);x.rotate(rad(p.head*f));x.translate(-J.neck[0],-J.neck[1]);};
 const armPts=[J.sh,J.el,J.wr,J.hand],tilt=p.torso;let hands=[];
 const arm=(img,a,ox,oy,al=1)=>{x.save();torsoAt(x);x.translate(ox,oy);x.globalAlpha=al;const m=bend(x,img,armPts,a.map(v=>v-tilt),Math.min(...Q.arm.map(q=>q[1]))-4,Math.max(...Q.arm.map(q=>q[1]))+4,60);const t=x.getTransform().transformPoint(new DOMPoint(...m[3][0]));hands.push([t.x/SS,t.y/SS]);x.restore();};
 const legd=(img,boot,a,ox)=>{x.save();x.translate(ox,0);const e=bend(x,img,legPts(),[a[0],a[1]],Math.min(...Q.leg.map(q=>q[1])),J.an[1]+7)[2][0];x.translate(...e);x.rotate(rad(a[2]));const s=ULT?1:1.16/Q.k*1.12;x.scale(s,s);x.drawImage(boot,-185,-15*1);x.restore();};
 x.save();x.scale(SS,SS);world(x);
 // 靴子先畫，褲管毛邊蓋在上面
 if(SL.mane){x.save();torsoAt(x);headAt(x,.6);x.translate(...J.neck);x.rotate(rad(1.5*Math.sin(n*1.57)));x.translate(-J.neck[0],-J.neck[1]);x.drawImage(SL.mane,0,0);x.restore();}
 if(SL.tail){x.save();x.translate(...J.tail);x.rotate(rad(5*Math.sin(n*.785)));x.translate(-J.tail[0],-J.tail[1]);x.drawImage(SL.tail,0,0);x.restore();}
 arm(SL.armF,p.armF,-45,6);
 legd(SL.legF,BOOT.far,legF,-22);legd(SL.leg,BOOT.img,legN,10);
 x.save();torsoAt(x);x.drawImage(SL.torso,0,0);x.restore();
 x.save();x.translate(...J.waist);x.rotate(rad(p.torso*.45));x.translate(-J.waist[0],-J.waist[1]);x.drawImage(SL.hips,0,0);x.restore();
 x.save();torsoAt(x);headAt(x);x.drawImage(SL.head,0,0);x.restore();
 if(p.ghost)for(const [k,da] of [[0,-26],[1,17],[2,-13],[3,30]])arm(k%2?SL.arm:SL.armF,p.armN.map(v=>v+da+(n%2?6:-4)),-10-k*6,8*k,.34*p.ghost);
 hands=hands.slice(0,1);arm(SL.arm,p.armN,0,0);x.restore();volume(b);
 if(p.glow){x.save();x.globalCompositeOperation='source-atop';const g=x.createLinearGradient(0,OY*SS,0,120);g.addColorStop(0,`rgba(255,70,10,${.2*p.glow})`);g.addColorStop(1,`rgba(255,190,60,${.03*p.glow})`);x.fillStyle=g;x.fillRect(0,0,b.width,b.height);x.restore();}
 const o=cv(W,H),y=o.getContext('2d',{willReadFrequently:true});y.imageSmoothingQuality='high';
 y.save();y.translate(OX+p.dx*K*.6,OY);const sm=Math.max(.45,1-p.lift/1400);const q=y.createRadialGradient(0,0,10,0,0,150);q.addColorStop(0,`rgba(10,6,4,${.55*sm})`);q.addColorStop(.7,`rgba(10,6,4,${.32*sm})`);q.addColorStop(1,'rgba(10,6,4,0)');y.scale((p.down?1.5:1)*sm,.3*sm);y.fillStyle=q;y.fillRect(-160,-160,320,320);y.restore();
 if(p.aura>.02){const f=n*2.4;y.save();y.globalAlpha=Math.min(1,p.aura*(.86+.14*Math.sin(f)));y.translate(OX+p.dx*K*.8,OY-p.lift*K);y.rotate(rad(p.rot*.5+p.torso*.15));y.scale(S*(ULT?.7:.94),S*(ULT?.97:1));y.translate(-FOOT[0],-FOOT[1]);
  y.translate(720,1520);y.transform(1+.025*Math.cos(f),0,.03*Math.sin(f*1.3),1+.05*Math.sin(f)+.07*p.glow,0,0);y.translate(-720,-1520);y.drawImage(SL.wide,0,0);y.restore();}
 const heat=Math.max(p.glow,.6*p.aura);
 if(heat){y.save();y.filter=`blur(${10+6*heat}px)`;y.globalAlpha=.8*heat;const a=cv(W,H),z=a.getContext('2d');z.drawImage(b,0,0,W,H);z.globalCompositeOperation='source-in';const g=z.createLinearGradient(0,OY,0,100);g.addColorStop(0,FLAME[0]);g.addColorStop(1,FLAME[1]);z.fillStyle=g;z.fillRect(0,0,W,H);y.drawImage(a,-W*.02,-H*.03,W*1.04,H*1.04);y.restore();}
 y.drawImage(b,0,0,W,H);p.hands=hands;
 if(BARE&&!ULT&&p.aura>.3)bolts(y,n,p.aura,p.lift*K);
 if(p.flash){const [hx,hy]=hands[1];y.save();y.translate(hx-14,hy);for(let i=0;i<14;i++){const a=i*Math.PI/7+.2,r=30+(i%3)*6,l=(24+(i*7%5)*9)*p.flash;y.strokeStyle=i%2?'rgba(255,255,255,.95)':'rgba(255,196,84,.95)';y.lineWidth=i%2?3:4.5;y.beginPath();y.moveTo(Math.cos(a)*r,Math.sin(a)*r);y.lineTo(Math.cos(a)*(r+l),Math.sin(a)*(r+l));y.stroke();}y.restore();}
 return o;
}
function bolts(y,n,alpha,up=0){let q=n*97+13;const rnd=()=>(q=(q*1103515245+12345)%2147483648)/2147483648;y.save();y.globalAlpha=alpha;y.lineJoin='round';
 for(let i=0;i<7;i++){const side=i%2?1:-1;let a=OX+side*(50+rnd()*90),h=OY-up-60-rnd()*400,dx=side*rnd()*16,dy=5+rnd()*7;const pts=[[a,h]];for(let k=0;k<5;k++){a+=dx*.5+(rnd()-.5)*26;h+=dy;pts.push([a,h]);}
  for(const [w,col,bl] of [[7,'rgba(60,140,255,.8)',5],[2,'#eaf6ff',0]]){y.filter=bl?`blur(${bl}px)`:'none';y.strokeStyle=col;y.lineWidth=w;y.beginPath();pts.forEach(([u,v],k)=>k?y.lineTo(u,v):y.moveTo(u,v));y.stroke();}}
 y.restore();}
const skey=(fr,ks)=>fr.map(([ms,t])=>{let i=0;while(i<ks.length-2&&t>=ks[i+1][0])i++;const [a,pa]=ks[i],[b,pb]=ks[i+1];let u=Math.max(0,Math.min(1,(t-a)/(b-a)));u=u*u*(3-2*u);return [ms,smix(pa,pb,u)];});
// 站姿：前後腳站開、膝微彎、前手握拳在腰前、後手收在身側（使用者 2026-12-26：筆直站著像紙片）
const R0=sp({torso:6,head:-5,armN:[-15,26,26],armF:[24,72,72],legN:[-18,-30,0],legF:[27,4,0]});
// 架式：前後腳站開、膝微彎、兩拳收在胸前
const guard=sp({torso:6,head:-4,armN:[34,118,118],armF:[52,128,128],legN:[-20,-32,0],legF:[30,4,0]});
const jabN=sp({dx:-30,torso:14,head:-10,armN:[82,84,84],armF:[30,132,132],legN:[-30,-40,-8],legF:[40,8,0],flash:1});
const jabF=sp({dx:-20,torso:4,head:-4,armN:[8,112,112],armF:[84,86,86],legN:[-20,-32,0],legF:[34,6,0]});
const windS=sp({dx:26,torso:-12,head:6,armN:[-48,58,58],armF:[60,96,96],legN:[-14,-34,0],legF:[34,-6,0],glow:.6});
const heavy=sp({dx:-70,torso:22,head:-16,armN:[88,88,88],armF:[-34,60,60],legN:[-38,-46,-14],legF:[52,8,0],flash:1.5,glow:.8});
// 龜派氣功：側身低蹲、雙手收在腰後聚氣 → 雙掌推出
const kameC=sp({dx:20,torso:14,head:-10,armN:[-42,34,34],armF:[-6,20,20],legN:[-34,-48,-6],legF:[46,0,0],glow:.8,orb:1});
const kameF=sp({dx:-34,torso:16,head:-12,armN:[80,84,84],armF:[84,88,88],legN:[-40,-48,-10],legF:[52,8,0],glow:1,orb:2});
const squat=sp({torso:26,head:-14,armN:[-30,-10,-10],armF:[-20,0,0],legN:[46,-46,0],legF:[56,-40,0],glow:.8});
const fly=sp({lift:170,torso:-6,head:14,armN:[20,40,40],armF:[172,178,178],legN:[14,-34,-24],legF:[-6,-22,-26],glow:1});
const flyC=sp({...fly,lift:225,head:20,armN:[168,176,176],armF:[176,182,182]});
const throwS=sp({lift:220,torso:20,head:-16,armN:[64,58,58],armF:[78,72,72],legN:[-18,-44,-30],legF:[22,-18,-20],glow:1});
const land=sp({torso:34,head:-24,armN:[14,2,2],armF:[44,96,96],legN:[-14,-84,-34],legF:[70,-4,0],glow:.4});
const SA={
 idle:Array.from({length:8},(_,i)=>{const p=Math.PI*2*i/8,s=Math.sin(p),c=Math.cos(p),u=1+.09*s;return [150,sp({...R0,torso:6+1.6*s,head:-5+1.4*c,armN:[-15-2.5*s,26+4*s,26+4*s],armF:[24+2.5*s,72+4*s,72+4*s],legN:[-18*u,-30*u,0],legF:[27*u,4,0]})];}),
 // 走路（使用者 2026-12-26：手臂要自然擺動，不可兩手都往前像殭屍）：手腳交叉，往後擺時手要到身後；腳跟著地 → 承重 → 蹬地 → 抬膝；16 格＝左右各一步，跟正面同節奏
 walk:Array.from({length:16},(_,i)=>{const LEG=[[27,20,12],[17,5,0],[4,-4,0],[-10,-15,-3],[-21,-33,-22],[-3,-58,-34],[21,-34,-12],[32,7,6]],leg=t=>{const k=Math.floor(t),f=t-k,q=[-1,0,1,2].map(j=>LEG[(k+j+16)%8]);return q[1].map((v,j)=>{const a=q[0][j],c=q[2][j],d=q[3][j];return v+.5*f*(c-a+f*(2*a-5*v+4*c-d+f*(3*(v-c)+d-a)));});},c=Math.cos(Math.PI*2*i/16),arm=v=>{const u=-4+31*v,e=u+13+9*v;return [u,e,e];};return [80,sp({plant:0,torso:4,head:-3+1.2*Math.cos(Math.PI*4*i/16),armN:arm(-c),armF:arm(c),legN:leg(i/2),legF:leg(i/2+4)})];}),
 // 快速連打（影片）：左右拳交替，拳影重疊，最後一記重拳
 attack:[[60,smix(R0,guard,.7)],[60,jabF],[60,{...jabN,flash:.7}],[55,{...jabF,ghost:1}],[55,{...jabN,ghost:1,flash:.8}],[55,{...jabF,ghost:1,dx:-34}],[55,{...jabN,ghost:1,flash:1}],[90,windS],[110,heavy],[90,{...heavy,dx:-62,flash:.4}],[80,guard],[90,smix(guard,R0,.6)]],
 cast:[[110,smix(R0,squat,.5)],[110,{...squat,glow:.9}],[120,{...windS,glow:1}],[90,windS],[80,{...heavy,glow:1}],[150,{...heavy,glow:.8,flash:.8}],[120,guard],[100,smix(guard,R0,.6)]],
 death:skey([[110,.04],[110,.18],[100,.32],[90,.46],[90,.6],[90,.74],[160,.88],[600,1]],[[0,R0],[.25,sp({dx:20,torso:-16,head:-14,armN:[34,50,50],armF:[46,60,60],legN:[6,-14,0],legF:[14,-10,0],aura:.6})],[.5,sp({plant:0,dx:-60,rot:16,torso:-6,head:-16,armN:[60,80,80],armF:[74,96,96],legN:[30,-40,-20],legF:[44,-34,-10],aura:.1})],[.75,sp({plant:0,dx:-420,rot:52,torso:-4,head:-14,armN:[60,76,76],armF:[84,96,96],legN:[34,-20,-10],legF:[46,-24,0],aura:0,lift:90})],[1,sp({plant:0,down:1,dx:-900,rot:86,lift:210,torso:-2,head:-4,armN:[8,4,4],armF:[24,34,34],legN:[8,-6,-8],legF:[14,-12,-6],aura:0,shade:1})]])
};
// 賽亞老人3 起才有的三招
const SKILL={
 kame:[[110,smix(R0,kameC,.6)],...[0,1,2,3,4].map(i=>[150,{...kameC,dx:20+(i%2)*5,glow:.7+i*.06},i>1?1+i%2:null]),[70,smix(kameC,kameF,.6)],...[0,1,2,3].map(i=>[150,{...kameF,dx:-34+(i%2)*7},i>1?7+i%2:null]),[110,smix(kameF,guard,.6)],[90,smix(guard,R0,.6)]],
 dragon:[[100,smix(R0,squat,.5)],[140,{...squat,glow:1}],[120,smix(squat,windS,.8)],[190,{...windS,glow:1}],[70,{...heavy,glow:1}],[210,{...heavy,glow:1,flash:1}],[190,{...heavy,glow:.8,flash:.4,dx:-62}],[110,guard],[90,smix(guard,R0,.6)]],
 spirit:[[90,smix(R0,squat,.6)],[110,squat],[80,{...smix(squat,fly,.5),lift:90}],[110,fly],[150,{...flyC,lift:205}],[150,flyC],[150,flyC,4],[150,flyC,5],[90,{...flyC,torso:-18}],[90,throwS],[170,{...throwS,lift:200}],[90,{...throwS,lift:100,armN:[30,40,40],armF:[40,60,60]}],[190,land],[120,smix(land,R0,.6)]]
};
if(SIDE){load=loadSide;draw=drawSide;for(const k in A)delete A[k];Object.assign(A,SA,STAGE>3?SKILL:{});}
