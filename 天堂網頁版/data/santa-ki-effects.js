// 功夫聖誕老人（賽亞老人3、終極）的三招特效：dragon 龍拳、kame 龜派氣功、spirit 元氣彈。
// 由 island-monsters.js 的 playKi 播放：從出招開始畫到爆炸結束，e＝動作進度（0～1），和 tools/kungfu-santa 的動作影格同步。
// 金龍素材取自使用者影片（tools/kungfu-santa/ki-dragon.py），光球、光束與爆炸用畫布繪製。
window.SantaKi=(()=>{
 const TAIL=700,FIRE={kame:.5,dragon:.45,spirit:.62},HIT={kame:.58,dragon:.62,spirit:.78},glows=new Map();
 let art=null;
 function preload(){if(!art){art=new Image();art.decoding='async';art.src='assets/skill-effects/kungfu-santa-ki-dragon.webp?v=1';}return art;}
 // 圓形光暈先畫成小圖重複使用，手機不必每格重算漸層
 function glow(color){
  let c=glows.get(color);if(c)return c;c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,`rgba(255,255,255,1)`);g.addColorStop(.28,`rgba(${color},.95)`);g.addColorStop(.6,`rgba(${color},.35)`);g.addColorStop(1,`rgba(${color},0)`);x.fillStyle=g;x.fillRect(0,0,128,128);glows.set(color,c);return c;
 }
 const BLUE='70,170,255',CYAN='150,235,255',GOLD='255,190,40',clamp=v=>Math.max(0,Math.min(1,v)),part=(e,a,b)=>clamp((e-a)/(b-a)),smooth=t=>t*t*(3-2*t),rnd=n=>{const v=Math.sin(n*127.1)*43758.5453;return v-Math.floor(v);};
 // 變身：舊造型蓄氣發光（start～swap）→ 強光中換成新造型 → 衝擊波散開（swap～end）
 function morph(pen,m,now,x,y,w,h){
  const color=m.gold?GOLD:'255,120,70',up=clamp((now-m.start)/(m.swap-m.start)),out=clamp((now-m.swap)/620),cy=y-h*.5,s=h/150;if(out>=1)return;
  const power=now<m.swap?up*up:(1-out)*(1-out);
  pen.save();pen.globalCompositeOperation='lighter';
  ball(pen,x,cy,h*(.45+.5*power),color,power);ball(pen,x,cy,h*(.2+.5*power),'255,255,255',power);
  pen.strokeStyle=`rgb(${color})`;
  if(now<m.swap)for(let i=0;i<14;i++){const q=(up*1.6+rnd(i))%1,a=rnd(i+9)*6.283,d=(1-q)*h*.8;ball(pen,x+Math.cos(a)*d,cy+Math.sin(a)*d*.8,(2+4*q)*s,color,q*up);}
  else for(let i=0;i<2;i++){const q=clamp(out*1.25-i*.2);if(!q)continue;pen.globalAlpha=(1-q)*.9;pen.lineWidth=(6-4*q)*s;pen.beginPath();pen.ellipse(x,y,h*(.25+1.1*q),h*(.1+.45*q),0,0,7);pen.stroke();}
  pen.restore();
 }
 function ball(pen,x,y,r,color,alpha=1){pen.globalAlpha=alpha;pen.drawImage(glow(color),x-r,y-r,r*2,r*2);pen.globalAlpha=1;}
 function bolt(pen,x,y,a,len,seed,w=1.4){pen.beginPath();pen.moveTo(x,y);for(let i=1;i<6;i++){const d=len*i/5,j=(rnd(seed+i)-.5)*len*.32;pen.lineTo(x+Math.cos(a)*d-Math.sin(a)*j,y+Math.sin(a)*d+Math.cos(a)*j);}pen.lineWidth=w;pen.stroke();}
 // 出招手的位置（腳底為原點、1 倍大小）：八個方向的出招都用側身圖
 function hand(kind,heading,fired){
  const right=heading>0&&heading<5?1:-1;
  if(kind==='spirit')return [-5*right,-238];
  return fired?[52*right,-133]:[-6*right,-92];
 }
 function boom(pen,x,y,t,s,size,color,edge){
  if(t<=0||t>=1)return;const grow=1-(1-t)**3,fade=1-t;pen.save();
  pen.globalAlpha=.4*fade;pen.fillStyle='#120d0c';pen.beginPath();pen.ellipse(x,y,size*.62*s*grow,size*.28*s*grow,0,0,7);pen.fill();
  pen.globalCompositeOperation='lighter';ball(pen,x,y-size*.18*s,size*s*(.45+.75*grow),color,fade);ball(pen,x,y-size*.2*s,size*s*(.3+.4*grow),edge,fade*fade);
  pen.lineCap='round';for(const [k,w]of [[1,7],[.72,4]]){pen.globalAlpha=fade*.9;pen.strokeStyle=`rgb(${edge})`;pen.lineWidth=w*s*fade+.5;pen.beginPath();pen.ellipse(x,y,size*1.15*k*s*grow,size*.52*k*s*grow,0,0,7);pen.stroke();}
  for(let i=0;i<14;i++){const a=i*.449+rnd(i)*.3,r0=size*s*(.2+grow*.55),r1=r0+size*s*.45*fade*(.5+rnd(i+9));pen.globalAlpha=fade;pen.lineWidth=(i%3?2:3.5)*s;pen.strokeStyle=i%2?'#fff':`rgb(${edge})`;pen.beginPath();pen.moveTo(x+Math.cos(a)*r0,y-size*.15*s+Math.sin(a)*r0*.7);pen.lineTo(x+Math.cos(a)*r1,y-size*.15*s+Math.sin(a)*r1*.7);pen.stroke();}
  pen.globalCompositeOperation='source-over'; // 飛起的碎石
  for(let i=0;i<12;i++){const a=rnd(i+40)*6.283,d=size*s*(.3+rnd(i+3)*.9)*grow,h=size*s*(1.1+rnd(i+7))*t*(1-t)*2.4,q=(2+rnd(i+20)*5)*s;pen.globalAlpha=Math.min(1,fade*2);pen.fillStyle=i%2?'#6b6470':'#48434c';pen.save();pen.translate(x+Math.cos(a)*d,y+Math.sin(a)*d*.45-h);pen.rotate(a+t*8);pen.fillRect(-q/2,-q/2,q,q*.8);pen.restore();}
  pen.restore();
 }
 function kame(pen,e,ms,x,y,tx,ty,s,h){
  const [cx,cy]=hand('kame',h,false),[fx,fy]=hand('kame',h,true),charge=part(e,.06,FIRE.kame);pen.save();pen.globalCompositeOperation='lighter';
  if(e<FIRE.kame){
   const X=x+cx*s,Y=y+cy*s,r=(4+17*smooth(charge))*s*(1+.08*Math.sin(ms/28));ball(pen,X,Y,r*2.6,BLUE,.75);ball(pen,X,Y,r*1.35,CYAN);
   pen.strokeStyle=`rgb(${CYAN})`;for(let i=0;i<3;i++){const q=(ms/520+i/3)%1;pen.globalAlpha=(1-q)*charge;pen.lineWidth=2*s;pen.beginPath();pen.ellipse(X,Y,r*(4-3*q),r*(4-3*q)*(.55+.4*Math.abs(Math.sin(i+ms/700))),ms/600+i,0,7);pen.stroke();}
   pen.globalAlpha=charge;for(let i=0;i<4;i++)bolt(pen,X,Y,rnd(i+Math.floor(ms/70)*7)*6.283,r*3.2,i*11+Math.floor(ms/70),1.5*s);
   for(let i=0;i<12;i++){const q=(ms/600+rnd(i))%1,a=rnd(i+5)*6.283,d=(1-q)*70*s;ball(pen,X+Math.cos(a)*d,Y+Math.sin(a)*d,(1+3*q)*s,CYAN,charge*q);}
  }else{
   const X=x+fx*s,Y=y+fy*s,TX=tx,TY=ty-34*s,len=Math.hypot(TX-X,TY-Y),a=Math.atan2(TY-Y,TX-X),go=part(e,FIRE.kame,HIT.kame),off=part(e,.84,.98),L=len*go,w=(24+5*Math.sin(ms/22))*s*(1-off);
   if(off<1){
    pen.save();pen.translate(X,Y);pen.rotate(a);pen.lineCap='round';
    // 外層藍光 → 青色 → 白色光芯，往前逐漸變粗
    for(const [k,col,al]of [[2.5,BLUE,.20],[1.75,BLUE,.42],[1.15,CYAN,.75]]){pen.globalAlpha=al;pen.fillStyle=`rgb(${col})`;pen.beginPath();pen.moveTo(0,-w*k*.55);pen.lineTo(L,-w*k);pen.arc(L,0,w*k,-1.57,1.57);pen.lineTo(0,w*k*.55);pen.closePath();pen.fill();}
    pen.globalCompositeOperation='source-over';pen.globalAlpha=.96;pen.fillStyle='#fff';pen.beginPath();pen.moveTo(0,-w*.36);pen.lineTo(L,-w*.68);pen.arc(L,0,w*.68,-1.57,1.57);pen.lineTo(0,w*.36);pen.closePath();pen.fill();
    pen.globalCompositeOperation='lighter';for(let i=0;i<16;i++){const q=(ms/260+rnd(i))%1,v=(rnd(i+30)-.5)*2.6*w;pen.globalAlpha=.8*(1-Math.abs(q-.5));pen.strokeStyle=i%3?`rgb(${CYAN})`:'#fff';pen.lineWidth=(1+rnd(i)*2)*s;pen.beginPath();pen.moveTo(L*q,v*(.5+.5*q));pen.lineTo(Math.min(L,L*q+46*s),v*(.5+.6*q));pen.stroke();}
    pen.strokeStyle=`rgb(${CYAN})`;pen.globalAlpha=.9;for(let i=0;i<3;i++){const n=Math.floor(ms/60)*5+i;pen.beginPath();for(let k=0;k<=9;k++)pen[k?'lineTo':'moveTo'](L*k/9,(rnd(n+k)-.5)*w*3.4*(.4+.6*k/9));pen.lineWidth=1.6*s;pen.stroke();}
    pen.restore();ball(pen,X,Y,w*3,CYAN,.95);ball(pen,X+Math.cos(a)*L,Y+Math.sin(a)*L,w*(3.4+.4*Math.sin(ms/31)),CYAN,.95);
   }
  }
  pen.restore();
 }
 // 金龍的路線：繞著身體盤旋上升，再撲向目標、掠過後往上飛走
 function route(x,y,tx,ty,s){
  const p=[],R=78*s,dir=tx<x?-1:1;for(let i=0;i<=90;i++){const u=i/90,a=u*Math.PI*3.5+(dir>0?Math.PI:0);p.push([x+Math.cos(a)*R*(1-.25*u)*dir,y-(12+205*u)*s+Math.sin(a)*R*.34,u>.94?1:.3+.7*clamp((Math.sin(a)+.45)/.5)]);}
  const turn=p.length-1,[ax,ay]=p[turn],bx=tx,by=ty-38*s,[kx,ky]=p[turn-3],kl=Math.hypot(ax-kx,ay-ky)||1,mx=ax+(ax-kx)/kl*110*s,my=ay+(ay-ky)/kl*110*s-30*s,nx=bx-dir*70*s,ny=by-60*s; // 沿盤旋方向順順轉出去再俯衝
  for(let i=1;i<=60;i++){const t=i/60,q=1-t;p.push([q*q*q*ax+3*q*q*t*mx+3*q*t*t*nx+t*t*t*bx,q*q*q*ay+3*q*q*t*my+3*q*t*t*ny+t*t*t*by,1]);}
  const hit=p.length-1,[c,d]=p[hit-4],ex=bx-c||dir,ey=by-d,m=Math.hypot(ex,ey)||1;for(let i=1;i<=50;i++){const t=i/50;p.push([bx+ex/m*t*190*s,by+ey/m*t*60*s-t*t*190*s,1]);}
  const sum=[0];for(let i=1;i<p.length;i++)sum.push(sum[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));return {p,sum,turn:sum[turn],hit:sum[hit],end:sum.at(-1),dir};
 }
 function along(r,d){let a=0,b=r.sum.length-1;d=Math.max(0,Math.min(r.end,d));while(b-a>1){const m=(a+b)>>1;r.sum[m]<=d?a=m:b=m;}const t=(d-r.sum[a])/((r.sum[b]-r.sum[a])||1),[p,q]=[r.p[a],r.p[b]];return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,Math.atan2(q[1]-p[1],q[0]-p[0]),p[2]];}
 function dragon(pen,e,ms,x,y,tx,ty,s,h,effect){
  const img=preload(),[fx,fy]=hand('dragon',h,true),X=x+fx*s,Y=y+fy*s;pen.save();
  if(e<.72){pen.globalCompositeOperation='lighter';const c=part(e,.05,.4)*(1-part(e,.6,.72));ball(pen,X,Y,(26+10*Math.sin(ms/30))*s*c+1,GOLD,c);pen.globalAlpha=.55*c;pen.strokeStyle=`rgb(${GOLD})`;pen.lineWidth=3*s;pen.beginPath();pen.ellipse(x,y,86*s,34*s,0,0,7);pen.stroke();}
  if(img.complete&&img.naturalWidth&&e>.05&&e<1.12){
   const r=effect.route??=route(x,y,tx,ty,s),head=e<FIRE.dragon?r.turn*smooth(part(e,.05,FIRE.dragon)):e<HIT.dragon?r.turn+(r.hit-r.turn)*part(e,FIRE.dragon,HIT.dragon):r.hit+(r.end-r.hit)*part(e,HIT.dragon,.95),gone=1-part(e,.86,1.1),L=Math.min(470*s,head),step=7*s,k=.5*s,flip=r.dir<0?-1:1;
   pen.imageSmoothingEnabled=true;pen.globalCompositeOperation='source-over';
   for(let d=L;d>14*s;d-=step){const [px,py,a,al]=along(r,head-d),thin=Math.min(1,(1-d/(L+1))*1.7+.12)*(head<60*s?head/(60*s):1),wave=Math.sin(d/(26*s)-ms/70)*3*s,sx=350+(Math.max(0,head-d)/k*1.0+6000)%820;pen.save();pen.globalAlpha=al*gone;pen.translate(px,py+wave);pen.rotate(a);pen.scale(k,k*thin*1.12*flip);pen.drawImage(img,Math.min(sx,1175),0,15,100,-5,-58,step/k+12,100);pen.restore();}
   const [px,py,a,al]=along(r,head),hk=.3*s*Math.min(1,.35+head/(120*s));pen.save();pen.globalAlpha=Math.max(al,.6)*gone;pen.translate(px,py);pen.rotate(a);pen.scale(hk,hk*flip);pen.rotate(-.2);pen.drawImage(img,0,0,343,600,-110,-290,343,600);pen.restore();
   pen.globalCompositeOperation='lighter';ball(pen,px,py,64*s,GOLD,.32*gone);for(let i=0;i<14;i++){const [qx,qy]=along(r,head-L*rnd(i+Math.floor(ms/90)));ball(pen,qx+(rnd(i+ms)-.5)*46*s,qy+(rnd(i+3+ms)-.5)*46*s,(2+rnd(i)*3)*s,GOLD,gone);}
  }
  pen.restore();
 }
 function spirit(pen,e,ms,x,y,tx,ty,s,h){
  const [cx,cy]=hand('spirit',h),grow=smooth(part(e,.2,.58)),r=(7+48*grow)*s;pen.save();pen.globalCompositeOperation='lighter';
  if(e>.18&&e<HIT.spirit){
   const t=part(e,FIRE.spirit,HIT.spirit),top=r*1.15+6,over=Math.max(0,top-(y+cy*s-r*.92)),X0=x+cx*s+Math.min(over,70*s)*(h>0&&h<5?1:-1),Y0=Math.max(top,y+cy*s-r*.92),X=X0+(tx-X0)*t,Y=Y0+(ty-r*.5-Y0)*t*t*(.6+.4*t);
   pen.globalCompositeOperation='source-over';pen.globalAlpha=.92;const g=pen.createRadialGradient(X-r*.25,Y-r*.3,r*.05,X,Y,r);g.addColorStop(0,'#fff');g.addColorStop(.45,'#bdf0ff');g.addColorStop(.8,'#4aa8ff');g.addColorStop(1,'rgba(40,110,255,.75)');pen.fillStyle=g;pen.beginPath();pen.arc(X,Y,r,0,7);pen.fill();
   pen.globalCompositeOperation='lighter';ball(pen,X,Y,r*2.1*(1+.04*Math.sin(ms/40)),BLUE,.7);
   pen.strokeStyle='rgba(225,250,255,.8)';for(let i=0;i<5;i++){pen.globalAlpha=.55;pen.lineWidth=1.5*s;pen.beginPath();pen.ellipse(X,Y,r*.94,r*Math.abs(Math.sin(ms/500+i*.63)),i*.7+ms/900,0,7);pen.stroke();}
   pen.globalAlpha=.9;pen.strokeStyle=`rgb(${CYAN})`;for(let i=0;i<5;i++){const a=rnd(i+Math.floor(ms/80)*5)*6.283;bolt(pen,X+Math.cos(a)*r*.8,Y+Math.sin(a)*r*.8,a,r*.75,i*13+Math.floor(ms/80),1.6*s);}
   // 四面八方聚集而來的元氣
   if(!t)for(let i=0;i<26;i++){const q=(ms/900+rnd(i))%1,a=rnd(i+5)*6.283,d=(1-q)*190*s+r;ball(pen,X+Math.cos(a)*d,Y+Math.sin(a)*d*.8,(1.5+3*q)*s,CYAN,q);}
  } // 頭頂超出畫面時，光球往目標側下移，保持看得到
  pen.restore();
 }
 const DRAW={kame,dragon,spirit},SIZE={kame:[92,BLUE,CYAN],dragon:[100,'255,130,20','255,225,120'],spirit:[190,BLUE,'205,245,255']};
 function draw(pen,effect,elapsed,x,y,tx,ty,scale){
  const e=elapsed/effect.cast;pen.save();DRAW[effect.ki](pen,e,elapsed,x,y,tx,ty,scale,effect.heading,effect);
  const after=elapsed-HIT[effect.ki]*effect.cast,[size,color,edge]=SIZE[effect.ki];boom(pen,tx,ty,after/900,scale,size,color,edge);
  if(effect.ki==='kame')boom(pen,tx,ty,(after-330)/800,scale,size*.8,color,edge);pen.restore();
 }
 return {draw,morph,preload,duration:cast=>cast+TAIL,kinds:Object.keys(DRAW),HIT};
})();
