// 第五階段「終極賽亞老人」：使用者的全身圖（battle-art5.webp），待機維持原圖的雙手抱胸（cross:1）。
// 原圖沒有張開的手，出招與倒地時改用賽亞老人3 的上身與手臂，把手臂染成紅色毛皮，再接上本圖的頭、鬍子、腰帶和雙腿。
// 原圖座標 → 共用座標：x'=(x-620)*1.2+715、y'=(y-1650)*1.2+2200
const U={},UC=(x,y)=>[(x-620)*1.2+715,(y-1650)*1.2+2200],UP={head:UC(700,290),torso:UC(600,740),hips:UC(585,1000),tail:UC(905,960)},LEGY=UP.hips[1];
const uspace=x=>{x.translate(715-620*1.2,2200-1650*1.2);x.scale(1.2,1.2);};
const HANG=[691,1116,.88]; // 賽亞老人3 上身縮放後對到本圖腰部
function armSpace(x,p){at(x,p.hips,UP.hips);at(x,p.torso,UP.torso);x.translate(HANG[0],HANG[1]);x.scale(HANG[2],HANG[2]);x.translate(-740,-1390);}
// 皮膚 → 紅色毛皮：依亮度換色；keep 範圍（手掌）維持膚色
function fur(src,only,keep){
 const w=src.width,h=src.height,c=cv(w,h),x=c.getContext('2d',{willReadFrequently:true});x.save();if(only){path(x,only);x.clip();}x.drawImage(src,0,0);x.restore();
 const im=x.getImageData(0,0,w,h),d=im.data,R=[[0,18,2,6],[.42,104,5,20],[.66,178,12,38],[.86,232,32,56],[1,250,96,98]];
 for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const l=Math.min(1,(d[i]*.45+d[i+1]*.45+d[i+2]*.1)/225);let k=1;while(k<4&&l>R[k][0])k++;const a=R[k-1],b=R[k],t=(l-a[0])/(b[0]-a[0]);for(let j=0;j<3;j++)d[i+j]=a[j+1]+(b[j+1]-a[j+1])*t;}
 x.putImageData(im,0,0);const o=cv(w,h),y=o.getContext('2d');y.drawImage(src,0,0);y.drawImage(c,0,0);
 if(keep){y.save();keep(y);y.clip();y.clearRect(0,0,w,h);y.drawImage(src,0,0);y.restore();}return o;
}
// 賽亞老人3 的上身：藍色電光與黃色反光換成膚色，鬍子留下的空洞用左半邊胸腹鏡射補滿
function warm(c){const x=c.getContext('2d'),im=x.getImageData(0,0,c.width,c.height),d=im.data;for(let i=0;i<d.length;i+=4){if(!d[i+3])continue;const r=d[i],g=d[i+1],b=d[i+2];if(b>r*.8){const l=Math.min(1,(r*.4+g*.4+b*.2)/255);d[i]=235*l;d[i+1]=150*l;d[i+2]=98*l;}else if(g>r*.72)d[i+1]=r*.7;}x.putImageData(im,0,0);return c;}
function chest(src){
 const h=cv(1408,1760),z=h.getContext('2d');z.save();path(z,P.torso);z.clip();z.drawImage(ART,0,0);z.restore();z.globalCompositeOperation='destination-out';z.lineWidth=16;path(z,P.head);z.fill();z.stroke();
 const c=cv(1408,1760),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0);x.save();x.globalCompositeOperation='source-atop';path(x,P.head);x.lineWidth=14;x.fillStyle=x.strokeStyle='#d08a55';x.fill();x.stroke();x.clip();x.drawImage(h,0,0);x.translate(858*2,0);x.scale(-1,1);x.drawImage(h,0,0,858,1760,0,0,858,1760);x.restore();return warm(c);
}
async function loadUltimate(){
 const art=new Image(),fire=new Image();art.src='battle-art5.webp';fire.src='battle-aura5.webp';await art.decode();await fire.decode();
 const Q=await(await fetch('parts-ultimate.json')).json();
 const cut=(n,under)=>{const c=cv(1420,2240),x=c.getContext('2d');x.imageSmoothingQuality='high';uspace(x);if(under)under(x);x.save();path(x,Q[n]);x.clip();x.drawImage(art,0,0);x.restore();return c;};
 for(const n of ['head','tail','tailB','legL','legR','hips'])U[n]=cut(n);
 U.torso=cut('torso',x=>fill(x,[[500,400],[700,360],[760,400],[660,600],[600,720],[500,720],[490,560]],'#6d0a18'));
 U.mane=cut('mane',x=>{fill(x,[[560,240],[900,250],[985,330],[1005,560],[900,770],[500,740],[470,500],[485,350]],'#1b0d08');x.strokeStyle='#4a2616';x.lineWidth=5;for(let i=0;i<26;i++){x.beginPath();x.moveTo(560+i*13,260+i%3*20);x.quadraticCurveTo(600+i*15,480,520+i*16,730-i%4*30);x.stroke();}});
 // 抱胸時鬍子蓋住的地方留暗色即可；放開手時用染紅的手臂
 const palm=[[1240,1232],[1206,1262],[1186,1300],[1168,1400],[1168,1640],[1408,1640],[1408,1190],[1300,1190]],lefthand=x=>path(x,palm),right=x=>path(x,palm.map(([a,b])=>[MIR.x-(a-1120)*MIR.k,MIR.y+(b-880)*MIR.k]));
 U.upR=fur(L.upR);U.foR=fur(L.foR,null,right);U.foRo=fur(L.foRo,null,right);U.armL=fur(L.armL,null,lefthand);U.armLo=fur(L.armLo,null,lefthand);
 U.sleeve=fur(L.sleeve);U.fist=L.fist;
 const sides=[UPPER(),[[340,900],[470,900],[500,1010],[530,1120],[585,1220],[600,1330],[440,1330]],[[1050,1130],[1000,1130],[950,1240],[900,1330],[1050,1330]]];
 U.body=fur(chest(L.torsoN),sides);U.bodyP=fur(chest(L.torso),sides);
 // 火焰層：身體的空洞補橘色火光，上下緣淡出
 const c=cv(1420,2240),x=c.getContext('2d'),h=cv(1420,2240),y=h.getContext('2d');for(const n of ['mane','torso','hips','legL','legR','head'])y.drawImage(U[n],0,0);y.globalCompositeOperation='source-in';y.fillStyle='#ff7a10';y.fillRect(0,0,1420,2240);
 x.globalAlpha=.7;x.filter='blur(26px)';x.drawImage(h,0,0);x.filter='none';x.globalAlpha=.85;for(const [k,oy] of [[.78,250],[.55,420],[.62,120]]){x.save();uspace(x);x.drawImage(fire,150,0,1050,1400,620-525*k,oy,1050*k,1400*k*.8);x.restore();}x.globalAlpha=1;x.save();uspace(x);x.imageSmoothingQuality='high';x.drawImage(fire,0,0);x.restore();
 x.globalCompositeOperation='destination-out';for(const [a,b] of [[UC(0,110)[1],UC(0,0)[1]],[UC(0,1590)[1],UC(0,1664)[1]]]){const g=x.createLinearGradient(0,a,0,b);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'#000');x.fillStyle=g;x.fillRect(0,0,1420,2240);}
 L.aura=c;
}
function bodyUltimate(x,p,n){
 const put=(img,...ch)=>{x.save();for(const k of ch)at(x,p[k],UP[k]);x.drawImage(img,0,0);x.restore();};
 const arm=(img,...ch)=>{x.save();armSpace(x,p);for(const k of ch)at(x,p[k],PIV[k]);x.drawImage(img,0,0);x.restore();};
 const sway=Math.sin(n*Math.PI/4),f=443/780; // 腿比前幾個階段長，伸縮量按比例縮小
 x.save();at(x,p.hips,UP.hips);at(x,p.torso,UP.torso);at(x,[p.head[0]*.5,p.head[1]*.5,p.head[2]*.4+.8*sway,1],UP.head);x.drawImage(U.mane,0,0);x.restore();
 put(U.tailB,'hips');x.save();at(x,p.hips,UP.hips);at(x,[0,0,5*sway,1],UP.tail);x.drawImage(U.tail,0,0);x.restore();
 for(const [img,k] of [[U.legL,p.legL],[U.legR,p.legR]]){x.save();at(x,p.hips,UP.hips);x.translate(0,LEGY);x.transform(1,0,k[0]*f,1-(1-k[1])*f,0,0);x.drawImage(img,0,-LEGY);x.restore();}
 const cross=p.cross>.5,punch=p.punch>.5,open=p.open>.5;
 if(cross)put(U.torso,'hips','torso');else arm(punch?U.bodyP:U.body);
 put(U.hips,'hips');
 if(!cross){arm(open?U.armLo:U.armL,'armL');if(!punch){arm(open?U.foRo:U.foR,'upR','foR');arm(U.upR,'upR');}}
 put(U.head,'hips','torso','head');
 if(punch){arm(U.sleeve,'sleeve');arm(U.fist,'sleeve','fist');}
}
if(ULT){const X=(k,...l)=>A[k].forEach((f,i)=>{if(!l.length||l.includes(i))f[1]={...f[1],cross:1};});X('idle');X('attack',0,11);X('kame',0,12);X('dragon',0,8);X('cast',0,8);X('special',8);X('transform',0,8);X('death',0);}
