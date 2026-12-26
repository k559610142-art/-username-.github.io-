// 戰鬥型態：直接把使用者的原圖（battle-art.webp，已去背 1408×1760）拆件做動作，靜止時上半身就是原圖。小腿與靴子原圖沒有，用圖中的布料和毛邊補畫。
// 座標都是原圖像素；FOOT 是兩腳之間的地面點。S 是輸出比例（2 倍圖集，遊戲內再縮一半平滑繪製）。
const SIDE=+new URLSearchParams(location.search).get('side')||0,W=760,H=SIDE?1040:800,S=.236,SS=2,OX=380,OY=SIDE?904:664,FOOT=[715,2200],CUT=1757;
// puppet.html?form=2＝「賽亞老人1」、3＝「賽亞老人2」、4＝「賽亞老人3」、5＝「終極賽亞老人」（全身圖，見 puppet-ultimate.js）：battle-artN.webp＋鬥氣層 battle-auraN.webp（key-aura.py 產生），動作表共用；form 3、4 輪廓不同，部位範圍在 parts-saiyan2／3.json；form 4 多一層身後長髮 battle-mane4.webp
const STAGE=+new URLSearchParams(location.search).get('form')||1,ULT=STAGE===5,BASE=ULT?4:STAGE,SAIYAN=STAGE>1,BARE=STAGE>2,FLAME=ULT?['#ff3a00','#ffc21a']:SAIYAN?['#ff9a00','#fff27a']:['#ff3208','#ffb52e'];
let ART,AURA,L={};
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const path=(x,p)=>{x.beginPath();for(const q of Array.isArray(p[0][0])?p:[p]){q.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();}};
const P={
 fist:[[150,500],[200,470],[250,450],[310,437],[395,458],[430,465],[480,500],[530,565],[572,660],[566,722],[530,745],[480,777],[455,800],[400,838],[300,872],[225,860],[165,828],[118,770],[92,700],[93,620],[108,560]],
 sleeve:[[0,380],[360,300],[480,310],[540,440],[592,508],[640,545],[680,592],[693,640],[697,720],[672,765],[664,800],[642,830],[612,878],[572,915],[545,985],[480,1010],[455,1050],[435,1088],[462,1155],[290,1165],[285,1030],[385,1035],[365,940],[0,965]],
 head:[[350,90],[620,90],[620,265],[700,230],[1000,230],[1112,440],[1116,600],[1085,640],[1150,700],[1142,742],[1060,775],[1012,768],[1030,795],[1097,842],[1090,865],[1025,850],[1040,888],[1075,893],[1115,937],[1060,922],[1012,945],[1022,980],[1030,1002],[1000,1058],[965,1070],[930,1106],[890,1050],[850,1000],[800,955],[787,978],[765,905],[718,868],[700,805],[692,772],[676,766],[672,702],[697,690],[692,640],[650,560],[597,512],[583,455],[700,445],[732,470],[745,430],[685,415],[560,298],[545,326],[485,305],[478,205],[350,200]],
 armL:[[1012,1157],[1090,1150],[1140,1112],[1172,1082],[1180,1020],[1260,1010],[1408,1100],[1408,1480],[1200,1480],[1085,1432],[1062,1375],[1030,1350],[1003,1292],[984,1272],[970,1230],[986,1200]],
 torso:[[655,770],[700,740],[1000,740],[1130,745],[1345,715],[1352,835],[1210,850],[1240,940],[1212,1000],[1188,1060],[1150,1110],[1090,1152],[1015,1162],[985,1232],[942,1292],[930,1300],[888,1357],[860,1390],[748,1390],[700,1354],[620,1337],[560,1312],[500,1277],[490,1200],[425,1088],[440,1040],[500,1005],[545,985],[572,915],[612,878],[642,830]],
 hips:[[290,1190],[486,1190],[494,1262],[503,1277],[560,1310],[620,1335],[700,1352],[758,1375],[750,1387],[862,1387],[890,1355],[932,1298],[934,1268],[1012,1278],[1060,1355],[1062,1440],[1250,1470],[1408,1560],[1408,CUT],[0,CUT],[0,1450],[290,1420]]
};
function piece(name,under){const c=cv(1408,1760),x=c.getContext('2d');if(under)under(x);x.save();path(x,P[name]);x.clip();x.drawImage(ART,0,0);x.restore();return c;}
const fill=(x,p,c)=>{path(x,p);x.fillStyle=c;x.fill();};
const smooth=(x,p)=>{x.beginPath();x.moveTo(...p[0]);for(let i=1;i<p.length;i++)x.bezierCurveTo(...p[i]);};
// 小腿＋毛邊＋靴子（畫在畫布 y 0＝原圖 CUT 線）；lft＝畫面左腳
function leg(lft){
 const c=cv(1408,560),x=c.getContext('2d');
 const m=lft?v=>v:v=>1428-v; // 右腿以左腿鏡射
 const pt=a=>a.map((v,i)=>i%2?v:m(v)),T=(...a)=>pt(a);
 const shape=()=>smooth(x,[lft?[74,0]:[1372,0],T(40,70,80,170,205,262),T(300,290,430,285,498,232),lft?[545,150,590,40,692,-14]:[883,150,850,40,744,-14]]);
 // 靴子
 x.lineJoin='round';x.lineCap='round';
 smooth(x,[T(232,225),T(236,290,222,330,196,372),T(140,392,92,408,96,440),T(180,458,340,456,440,440),T(462,410,462,320,482,225)]);x.closePath();x.fillStyle='#9c1a0e';x.fill();x.lineWidth=9;x.strokeStyle='#170404';x.stroke();
 x.save();x.clip();x.lineWidth=17;x.strokeStyle='#e0401c';smooth(x,[T(262,250),T(270,320,240,362,196,392)]);x.stroke();x.lineWidth=7;x.strokeStyle='#ff9a5a';smooth(x,[T(250,300),T(246,345,212,378,158,400)]);x.stroke();
 x.strokeStyle='#4a0805';x.lineWidth=7;for(const [a,b] of [[318,336],[352,372]]){smooth(x,[T(235,a),T(300,b+16,380,b+10,460,a-6)]);x.stroke();}
 x.fillStyle='#3a2620';x.fillRect(0,434,1408,60);x.restore();
 // 褲管：上緣用原圖倒影無縫接上，往下疊原圖破袖的皺褶
 x.save();shape();x.closePath();x.fillStyle='#8d0d09';x.fill();x.clip();
 x.save();x.scale(1,-1);x.drawImage(ART,0,1652,1408,105,0,-105,1408,105);x.restore();
 const t=cv(1408,320),y=t.getContext('2d');y.save();if(!lft){y.translate(1428,0);y.scale(-1,1);}y.drawImage(ART,820,1592,390,158,30,30,700,290);y.restore();y.globalCompositeOperation='destination-in';const g=y.createLinearGradient(0,40,0,130);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'#000');y.fillStyle=g;y.fillRect(0,0,1408,320);x.drawImage(t,0,0);
 // 內側陰影、外側輪廓光（和原圖一樣光從外側來）
 const s=x.createLinearGradient(m(190),0,m(620),0);s.addColorStop(0,'rgba(40,0,2,0)');s.addColorStop(.55,'rgba(40,0,2,.25)');s.addColorStop(1,'rgba(30,0,2,.75)');x.fillStyle=s;x.fillRect(0,0,1408,320);
 x.strokeStyle='#e58a58';x.lineWidth=26;smooth(x,[T(66,10),T(50,80,90,170,190,240)]);x.stroke();
 x.strokeStyle='rgba(30,0,0,.8)';x.lineWidth=7;for(const [a,b,d] of [[120,130,300],[170,185,330],[200,215,420]]){smooth(x,[T(a,b),T(a+60,b+34,d-60,b+44,d,b+20)]);x.stroke();}
 x.restore();shape();x.strokeStyle='#170404';x.lineWidth=8;x.stroke();
 // 毛邊：原圖腰下的白毛邊
 x.save();x.translate(m(355),250);x.scale(lft?.98:-.98,.92);x.rotate(.05);const f=cv(430,220),z=f.getContext('2d');path(z,[[10,20],[70,42],[130,48],[200,40],[260,15],[300,-5],[335,60],[290,110],[220,150],[150,168],[90,160],[30,130],[-5,90]].map(([a,b])=>[a+20,b+20]));z.clip();z.drawImage(ART,-355,-1500);x.drawImage(f,-190,-95);x.restore();
 return c;
}
// 鬥氣層：身體後面的空洞補上火焰，頂端淡出（原圖上緣切平）
function aura(){
 const c=cv(1408,1760),x=c.getContext('2d'),h=cv(1408,1760),y=h.getContext('2d');
 y.drawImage(ART,0,0);if(L.mane)y.drawImage(L.mane,0,0);y.globalCompositeOperation='source-in';const g=y.createLinearGradient(0,200,0,1500);g.addColorStop(0,'#ffe21c');g.addColorStop(1,'#ffc400');y.fillStyle=g;y.fillRect(0,0,1408,1480);
 y.globalCompositeOperation='destination-out';const b=y.createLinearGradient(0,1250,0,1480);b.addColorStop(0,'rgba(0,0,0,0)');b.addColorStop(1,'#000');y.fillStyle=b;y.fillRect(0,1250,1408,510);
 // 手放下後拳頭後方會露出來：那一塊不要平塗，改用另一側的火焰鏡射
 y.filter='blur(40px)';fill(y,[[0,330],[600,330],[600,760],[440,960],[0,1000]],'#000');y.filter='none';
 x.save();x.globalAlpha=.85;x.translate(1290,60);x.scale(-1,1);x.drawImage(AURA,900,250,508,1000,650,150,640,1000);x.drawImage(AURA,900,150,508,900,560,260,520,800);x.restore();
 x.globalAlpha=.8;x.filter='blur(22px)';x.drawImage(h,1408*.06,60,1408*.88,1760*.93);x.filter='none';x.globalAlpha=.75;
 for(const [s,dx] of [[.62,230],[.8,120]])x.drawImage(AURA,0,0,1408,1500,dx,1500*(1-s)*.85,1408*s,1500*s);
 x.globalAlpha=1;x.drawImage(AURA,0,0);
 x.globalCompositeOperation='destination-out';const t=x.createLinearGradient(0,0,0,230);t.addColorStop(0,'#000');t.addColorStop(.25,'rgba(0,0,0,.75)');t.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=t;x.fillRect(0,0,1408,230);
 for(const [a,b,u,v] of [[1290,0,1400,0],[90,0,8,0],[0,1480,0,1620]]){const e=x.createLinearGradient(a,b,u,v);e.addColorStop(0,'rgba(0,0,0,0)');e.addColorStop(1,'#000');x.fillStyle=e;x.fillRect(0,0,1408,1760);}
 return c;
}
// 垂放的手臂（使用者 2026-12-26：平常與倒地不可一直揮拳）：原圖只有左側有垂下的手，右側用它鏡射；上臂、前臂分開，手掌可換成放鬆的手
const UPPER=()=>BARE?[[1040,800],[1110,788],[1150,805],[1184,846],[1204,890],[1212,940],[1203,992],[1185,1034],[1192,1076],[1186,1120],[1168,1150],[1140,1178],[1110,1213],[1060,1231],[1030,1225],[1008,1202],[1040,1140],[1085,1060],[1095,1000],[1080,930],[1040,880]]:[[1030,800],[1100,772],[1150,775],[1200,820],[1222,900],[1222,1000],[1240,1060],[1190,1130],[1130,1170],[1040,1185],[1000,1170],[1040,1100],[1075,1020],[1060,920],[1030,880]];
const HANDCUT=[[1240,1232],[1206,1262],[1196,1300],[1192,1350],[1200,1400],[1222,1452],[1290,1510],[1408,1500],[1408,1190],[1300,1190]];
function hand(x){ // 放鬆微彎的手：手背＋四指＋拇指，畫法比照原圖（粗黑線、兩層陰影）
 const [sk,hi,sh]=BARE?['#dd8f55','#f6bd84','#a3582a']:STAGE===2?['#dc8f58','#f7bf88','#9c5228']:['#c98761','#e9b48c','#8c4e33'];
 x.save();x.translate(1188,1332);x.rotate(.62);x.lineJoin=x.lineCap='round';
 const seg=(pts,w)=>{for(const [c,k] of [['#1d0a05',w+13],[sk,w]]){x.strokeStyle=c;x.lineWidth=k;x.beginPath();pts.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.stroke();}x.strokeStyle=sh;x.lineWidth=w*.3;x.beginPath();pts.forEach(([a,b],i)=>i?x.lineTo(a-3,b+w*.3):x.moveTo(a,b+w*.3));x.stroke();x.strokeStyle=hi;x.lineWidth=w*.18;x.beginPath();pts.slice(0,3).forEach(([a,b],i)=>i?x.lineTo(a,b-w*.24):x.moveTo(a,b-w*.24));x.stroke();};
 seg([[92,52],[142,66],[172,86],[178,108]],30);seg([[100,22],[162,34],[198,56],[206,82]],34);seg([[102,-12],[170,-4],[212,18],[222,46]],36);seg([[96,-44],[160,-42],[202,-24],[216,2]],36);
 smooth(x,[[-26,-58],[20,-74,80,-80,112,-62],[136,-30,132,30,112,66],[70,82,10,70,-26,58]]);x.closePath();x.fillStyle=sk;x.fill();x.strokeStyle='#1d0a05';x.lineWidth=7;x.stroke();x.save();x.clip();
 x.fillStyle=sh;smooth(x,[[-26,66],[10,30,70,60,118,30],[120,60,110,90,60,96],[20,96,-10,90,-26,66]]);x.fill();x.strokeStyle=hi;x.lineWidth=9;smooth(x,[[0,-52],[40,-66,80,-66,104,-52]]);x.stroke();
 x.strokeStyle=sh;x.lineWidth=6;for(const [a,b,c] of [[30,-34,-40],[30,-6,-10],[30,22,20]]){x.beginPath();x.moveTo(a,b);x.lineTo(98,c);x.stroke();}x.restore();
 seg([[20,-50],[72,-86],[118,-92],[146,-78]],34);x.restore();
}
function hangingArms(){
 const up=cv(1408,1760),u=up.getContext('2d');u.save();path(u,UPPER());u.clip();u.drawImage(ART,0,0);u.restore();
 u.globalCompositeOperation='destination-out';u.filter='blur(16px)';fill(u,[[960,740],[1052,740],[1072,900],[1078,1010],[960,1030]],'#000');u.filter='none'; // 內側淡入胸口
 const open=cv(1408,1760),o=open.getContext('2d');o.drawImage(L.armL,0,0);o.globalCompositeOperation='destination-out';fill(o,HANDCUT,'#000');o.globalCompositeOperation='destination-over';hand2(o);
 L.armLo=open;
 const mir=src=>{const c=cv(1408,1760),x=c.getContext('2d');x.setTransform(-MIR.k,0,0,MIR.k,MIR.x+MIR.k*1120,MIR.y-MIR.k*880);x.imageSmoothingQuality='high';x.drawImage(src,0,0);return c;};
 L.upR=mir(up);L.foR=mir(L.armL);L.foRo=mir(open);
 // 右肩胸口：平常被拳頭擋住，用原圖胸肌的紋理補滿
 const t=cv(1408,1760),y=t.getContext('2d');y.drawImage(L.torsoBase,0,0);
 y.save();path(y,[[430,850],[470,800],[560,775],[680,735],[760,735],[760,930],[600,960],[560,1010],[470,1060],[440,1040],[410,950]]);y.lineWidth=9;y.strokeStyle='#1d0a05';y.globalCompositeOperation='destination-over';y.stroke();y.globalCompositeOperation='source-over';y.clip();y.fillStyle=BARE?'#c87a45':'#b5734f';y.fillRect(380,700,420,400);y.drawImage(ART,600,900,180,140,440,735,330,215);y.drawImage(ART,520,1010,110,120,400,900,170,170);y.restore();
 path(y,P.torso);y.save();y.clip();y.drawImage(ART,0,0);y.restore();L.torsoN=t;
 if(BARE){const c=cv(260,240),z=c.getContext('2d');z.drawImage(ART,636,868,130,96,0,0,260,240);z.globalCompositeOperation='destination-in';z.translate(130,120);z.scale(1,.92);const g=z.createRadialGradient(0,0,70,0,0,130);g.addColorStop(0,'#000');g.addColorStop(1,'rgba(0,0,0,0)');z.fillStyle=g;z.fillRect(-130,-140,260,280);y.save();y.globalCompositeOperation='source-atop';y.drawImage(c,410,765);y.restore();}
 if(L.mane){ // 拳頭放下後，原本被拳頭擋住的背後補上同一撮長髮
  const c=cv(1408,1760),z=c.getContext('2d');for(const [dx,dy,k] of [[215,-395,.98],[120,-235,1]]){z.save();z.beginPath();z.rect(0,dy+790,1408,700);z.clip();z.translate(dx,dy);z.scale(k,k);z.beginPath();z.rect(0,800,520,620);z.clip();z.drawImage(L.mane,0,0);z.restore();}
  z.drawImage(L.mane,0,0);L.maneN=c;}
}
const hand2=x=>{const c=cv(1408,1760);hand(c.getContext('2d'));x.drawImage(c,0,0);};
const MIR={k:1.08,x:470,y:875};
async function load(){
 ART=new Image();ART.src=SAIYAN?`battle-art${BASE}.webp`:'battle-art.webp';await ART.decode();
 if(SAIYAN){AURA=new Image();AURA.src=`battle-aura${BASE}.webp`;await AURA.decode();}
 if(BARE)Object.assign(P,await(await fetch(`parts-saiyan${BASE-1}.json`)).json());
 if(BASE===4){L.mane=new Image();L.mane.src='battle-mane4.webp';await L.mane.decode();}
 if(SAIYAN)L.aura=aura();
 L.fist=piece('fist');
 L.sleeve=piece('sleeve',x=>{if(!BARE)fill(x,[[380,900],[560,860],[600,900],[560,990],[420,1020]],'#4d0305');});
 {const x=L.sleeve.getContext('2d');x.save();x.beginPath();BARE?x.ellipse(375,640,165,130,.1,0,7):x.ellipse(335,655,205,185,.1,0,7);x.fillStyle=BARE?'#8e4a22':'#3a0204';x.fill();x.restore();}
 L.head=piece('head');L.armL=piece('armL');
 // 軀幹：手臂與鬍子後面補上皮膚暗部，動起來才不會露出空洞
 L.torso=piece('torso',x=>{fill(x,[[470,760],[700,690],[1000,700],[1080,800],[1000,1000],[600,1010],[440,1060],[430,900]],'#7d402c');fill(x,[[470,760],[690,720],[690,800],[640,880],[590,960],[520,1030],[452,1050],[440,940]],BARE?'#6b3216':'#4a0506');fill(x,[[500,1260],[940,1280],[900,1460],[560,1420]],'#6a1a12');});
 {const x=L.torso.getContext('2d');x.save();const q=P.head.map(([a,b])=>[890+(a-890)*.93,850+(b-850)*.95]);path(x,q);x.clip();x.fillStyle='#7d402c';x.fillRect(560,735,640,500);x.restore();}
 L.torsoBase=piece('torso',x=>fill(x,[[500,1260],[940,1280],[900,1460],[560,1420]],'#6a1a12'));hangingArms();{const x=L.torsoN.getContext('2d');x.save();const q=P.head.map(([a,b])=>[890+(a-890)*.93,850+(b-850)*.95]);path(x,q);x.clip();x.fillStyle='#7d402c';x.fillRect(660,735,540,500);x.restore();}
 L.hips=piece('hips');L.legL=leg(true);L.legR=leg(false);
 if(ULT)await loadUltimate();
}
// 姿勢：各部位 [dx,dy,角度(度),縮放]，以關節為中心
const PIV={fist:[380,680],sleeve:[610,800],head:[870,830],armL:[1120,1110],upR:[470,880],foR:[470,1125],torso:[740,1380],hips:[720,1757]};
const base={root:[0,0,0,1],sx:1,sy:1,torso:[0,0,0,1],head:[0,0,0,1],sleeve:[0,0,0,1],fist:[0,0,0,1],armL:[0,0,0,1],upR:[0,0,0,1],foR:[0,0,0,1],punch:0,open:0,cross:0,hips:[0,0,0,1],legL:[0,1],legR:[0,1],glow:0,film:0,shot:0,breath:0,burst:0,spin:0,shade:0,flip:0,aura:1,ghost:0};
const pose=o=>({...base,...o});
const mix=(a,b,t)=>Array.isArray(a)?a.map((v,i)=>mix(v,b[i],t)):a+(b-a)*t;
const lerp=(a,b,t)=>Object.fromEntries(Object.keys(base).map(k=>[k,mix(a[k],b[k],t)]));
const at=(x,[dx,dy,r,s],[px,py])=>{x.translate(px+dx,py+dy);x.rotate(r*Math.PI/180);x.scale(s,s);x.translate(-px,-py);};
function draw(p,n=0){
 const b=cv(W*SS,H*SS),x=b.getContext('2d');x.imageSmoothingQuality='high';
 // 本體先畫在同一層，再疊紅光
 x.save();x.scale(SS,SS);x.translate(OX,OY);x.scale(S,S);
 x.rotate(p.root[2]*Math.PI/180);x.translate(p.root[0],p.root[1]);x.scale(p.root[3]*p.sx,p.root[3]*p.sy);if(p.flip>.5)x.scale(-1,1);x.translate(-FOOT[0],-FOOT[1]);
 const layer=(n,...ch)=>{x.save();for(const k of ch)at(x,p[k],PIV[k]);x.drawImage(L[n],0,0);x.restore();};
 if(p.film>=1||p.shot>=1){const src=p.shot>=1?L.shot:L.film,i=Math.round(p.shot>=1?p.shot:p.film)-1,k=FILM.h/715,X=(i%8)*640,Y=(i>>3)*760;
  // breath：胸口與肩膀隨呼吸起伏，雙腳不動
  for(let v=0;v<760;v+=4){const up=t=>p.breath*7*Math.max(0,Math.min(1,(560-t)/330)),y0=v-up(v),y1=v+4-up(v+4),w=1+p.breath*.016*Math.exp(-(((v-250)/110)**2));x.drawImage(src,X,Y+v,640,Math.min(5,760-v),FOOT[0]-320*k*w,FOOT[1]+(y0-745)*k,640*k*w,(y1-y0+1)*k);}
 }else if(ULT)bodyUltimate(x,p,n);else{
 if(L.mane){x.save();for(const k of ['hips','torso'])at(x,p[k],PIV[k]);at(x,[p.head[0]*.5,p.head[1]*.5,p.head[2]*.5+1.2*Math.sin(n*1.6),1],[760,620]);x.drawImage(p.punch>.5?L.mane:L.maneN,0,0);x.restore();}
 for(const [n,k] of [['legL',p.legL],['legR',p.legR]]){x.save();at(x,p.hips,PIV.hips);x.translate(0,CUT);x.transform(1,0,k[0],k[1],0,0);x.drawImage(L[n],0,-1.5);x.restore();}
 const punch=p.punch>.5,open=p.open>.5;layer(punch?'torso':'torsoN','hips','torso');layer('hips','hips');layer(open?'armLo':'armL','hips','torso','armL');
 if(!punch){layer(open?'foRo':'foR','hips','torso','upR','foR');layer('upR','hips','torso','upR');}
 layer('head','hips','torso','head');if(punch){layer('sleeve','hips','torso','sleeve');layer('fist','hips','torso','sleeve','fist');}
 }
 x.restore();
 if(p.glow){x.save();x.globalCompositeOperation='source-atop';const g=x.createLinearGradient(0,OY*SS,0,120);g.addColorStop(0,`rgba(255,70,10,${.2*p.glow})`);g.addColorStop(1,`rgba(255,190,60,${.03*p.glow})`);x.fillStyle=g;x.fillRect(0,0,b.width,b.height);x.restore();}
 const o=cv(W,H),y=o.getContext('2d',{willReadFrequently:true});y.imageSmoothingQuality='high';
 // 影子
 y.save();y.translate(OX,OY);const k=1-.25*p.shade;const q=y.createRadialGradient(0,0,10,0,0,150);q.addColorStop(0,`rgba(10,6,4,${.55*k})`);q.addColorStop(.7,`rgba(10,6,4,${.32*k})`);q.addColorStop(1,'rgba(10,6,4,0)');y.scale(1,.3);y.fillStyle=q;y.fillRect(-160,-160,320,320);y.restore();
 const heat=Math.max(p.glow,SAIYAN?.6*p.aura:0);
 if(SAIYAN&&p.aura>.02){ // 原圖鬥氣與浮石：每格換一種伸縮，看起來像燃燒
  const f=n*2.4;y.save();y.globalAlpha=Math.min(1,p.aura*(.86+.14*Math.sin(f)));y.translate(OX,OY);y.scale(S*p.root[3],S*p.root[3]);y.translate(p.root[0]*.5-FOOT[0],p.root[1]-FOOT[1]);
  y.translate(720,1520);y.transform(1+.025*Math.cos(f),0,.03*Math.sin(f*1.3),1+.05*Math.sin(f)+.07*p.glow,0,0);y.translate(-720,-1520);y.drawImage(p.film&&L.auraW||L.aura,0,0);y.restore();
 }
 if(heat){ // 鬥氣：先是輪廓外的火光，再幾道往上的火舌
  y.save();y.filter=`blur(${10+6*heat}px)`;y.globalAlpha=.85*heat;const a=cv(W,H),z=a.getContext('2d');z.drawImage(b,0,0,W,H);z.globalCompositeOperation='source-in';const g=z.createLinearGradient(0,OY,0,100);g.addColorStop(0,FLAME[0]);g.addColorStop(1,FLAME[1]);z.fillStyle=g;z.fillRect(0,0,W,H);y.drawImage(a,-W*.03,-H*.045,W*1.06,H*1.06);y.restore();
 }
 y.drawImage(b,0,0,W,H);
 if(BARE&&!ULT&&p.aura>.3){ // 藍色電流：每格換位置
  let q=n*97+13;const rnd=()=>(q=(q*1103515245+12345)%2147483648)/2147483648;y.save();y.globalAlpha=p.aura;y.lineJoin='round';
  for(let i=0;i<7;i++){const side=i%2?1:-1;let a=OX+side*(55+rnd()*105),h=OY-60-rnd()*400,dx=side*rnd()*16,dy=5+rnd()*7;const pts=[[a,h]];for(let k=0;k<5;k++){a+=dx*.5+(rnd()-.5)*26;h+=dy;pts.push([a,h]);}
   for(const [w,col,bl] of [[7,'rgba(60,140,255,.8)',5],[2,'#eaf6ff',0]]){y.filter=bl?`blur(${bl}px)`:'none';y.strokeStyle=col;y.lineWidth=w;y.beginPath();pts.forEach(([u,v],k)=>k?y.lineTo(u,v):y.moveTo(u,v));y.stroke();}}
  y.restore();
 }
 if(p.spin){y.save();y.lineCap='round';for(let i=0;i<5;i++){const h=OY-60-i*88,r=150+i*9,a0=i*1.7+p.spin*2.3;y.strokeStyle=['rgba(255,255,255,.75)','rgba(255,120,60,.6)'][i%2];y.lineWidth=5-i*.4;y.beginPath();y.ellipse(OX,h,r,r*.2,0,a0,a0+2.2);y.stroke();}y.restore();}
 if(p.ghost){ // 快速連打的拳影
  const [cx,cy]=fistAt(p);y.save();y.imageSmoothingQuality='high';for(const [i,[dx,dy,k,a]] of [[-118,-64,.86,.42],[104,-92,.8,.36],[-88,78,.92,.46],[122,52,.88,.42],[8,-128,.74,.32],[30,112,.8,.36]].entries()){const j=(n*37+i*53)%29-14,s=S*1.25*k;y.save();y.globalAlpha=a*p.ghost;y.translate(cx+dx*.8+j,cy+dy*.8-j);y.scale(i%2?-s:s,s);y.drawImage(L.fist,-345,-650);y.restore();y.globalAlpha=.6*p.ghost;y.strokeStyle='#fff';y.lineWidth=2;y.beginPath();y.moveTo(cx+dx*1.25+j,cy+dy*1.25-j);y.lineTo(cx+dx*.35,cy+dy*.35);y.stroke();}y.restore();}
 if(p.burst){const [cx,cy]=fistAt(p);y.save();y.translate(cx,cy);for(let i=0;i<14;i++){const a=i*Math.PI/7+.2,r=62+(i%3)*8,l=(24+(i*7%5)*9)*p.burst;y.strokeStyle=i%2?'rgba(255,255,255,.95)':'rgba(255,196,84,.95)';y.lineWidth=i%2?3:4.5;y.beginPath();y.moveTo(Math.cos(a)*r,Math.sin(a)*r);y.lineTo(Math.cos(a)*(r+l),Math.sin(a)*(r+l));y.stroke();}y.restore();}
 return o;
}
function fistAt(p){const x=cv(1,1).getContext('2d');x.translate(OX,OY);x.scale(S,S);x.rotate(p.root[2]*Math.PI/180);x.translate(p.root[0],p.root[1]);x.scale(p.root[3]*p.sx,p.root[3]*p.sy);x.translate(-FOOT[0],-FOOT[1]);if(ULT)armSpace(x,p);for(const k of ULT?['sleeve','fist']:['hips','torso','sleeve','fist'])at(x,p[k],PIV[k]);const m=x.getTransform().transformPoint(new DOMPoint(345,640));return [p.flip>.5?2*OX-m.x:m.x,m.y];}
// 影片走路圖：高度對齊本階段站立時的頭頂到腳底
const FILM={h:0};
// 終極的火焰層去掉原本被身體蓋住的橘底（走路與側面輪廓較窄，會露出來）
function ember(src){const a=cv(src.width,src.height),x=a.getContext('2d');x.drawImage(src,0,0);const m=x.getImageData(0,0,a.width,a.height),d=m.data;for(let i=0;i<d.length;i+=4)d[i+3]*=Math.max(0,Math.min(1,(d[i+1]-128)/45));x.putImageData(m,0,0);return a;}
async function loadFilm(){const im=new Image();im.src=`walk-art${Math.max(1,STAGE-1)}.webp`;await im.decode();const c=cv(im.width,im.height);c.getContext('2d').drawImage(im,0,0);L.film=STAGE===1?whiten(c):c;if(!ULT){L.shot=new Image();L.shot.src=`pose-art${STAGE}.webp`;await L.shot.decode();}
 if(ULT)L.auraW=ember(L.aura);
 const o=draw({...STAND,aura:0,glow:0},0),d=o.getContext('2d').getImageData(0,0,W,H).data;let t=0;while(t<H){let k=0;for(let x=0;x<W;x++)if(d[(t*W+x)*4+3]>60)k++;if(k>2)break;t++;}FILM.h=(OY-t)/S;}
// 影格：[毫秒,時間點]＋關鍵姿勢
const key=(fr,ks)=>fr.map(([ms,t])=>{let i=0;while(i<ks.length-2&&t>=ks[i+1][0])i++;const [a,pa]=ks[i],[b,pb]=ks[i+1];let u=Math.max(0,Math.min(1,(t-a)/(b-a)));u=u*u*(3-2*u);return [ms,lerp(pa,pb,u)];});
// punch:1＝用原圖往前揮的拳頭（只有出招那幾格），其他時候兩手垂放；open:1＝手掌放鬆
const G=pose({open:1});
const pull=pose({root:[25,0,3,1],hips:[10,26,0,1],legL:[-.02,.94],legR:[.02,.94],torso:[30,0,8,1],head:[-6,6,-6,1],upR:[-6,-4,30,1],foR:[16,-10,34,1],armL:[-10,6,14,1]});
const wind={...pull,punch:1,sleeve:[50,0,10,.88],fist:[14,4,6,1.02]};
const hit=pose({punch:1,root:[-40,0,-4,1],hips:[-12,34,0,1],legL:[-.1,.92],legR:[.12,.92],torso:[-26,0,-9,1.03],head:[-8,8,3,1.03],sleeve:[-34,34,-8,1.1],fist:[-70,60,-6,1.42],armL:[26,-14,-24,.95],burst:1});
const jab={...hit,root:[-14,0,-2,1],torso:[-12,0,-5,1.01],sleeve:[-20,22,-5,1.02],fist:[-40,36,-4,1.2],burst:0};
const roar=pose({hips:[0,18,0,1],legL:[-.08,.95],legR:[.08,.95],torso:[0,-6,3,1.05],head:[14,-26,9,1.08],upR:[-14,-14,16,1.04],foR:[0,0,22,1.05],armL:[30,-16,-24,1.06],glow:1});
const crouch=pose({hips:[0,70,0,1],legL:[-.06,.8],legR:[.06,.8],torso:[-6,14,-5,.98],head:[-14,30,-9,.98],upR:[14,16,-6,.98],foR:[0,0,-34,.98],armL:[-30,6,30,.98],glow:.6});
const back=pose({hips:[0,16,0,1],legL:[-.04,.96],legR:[.05,.96],torso:[-8,0,-3,1],upR:[-6,0,14,1],foR:[0,0,26,1],armL:[8,-4,-8,1]});
const A={
 idle:Array.from({length:8},(_,i)=>{const p=Math.PI*2*i/8,s=Math.sin(p),c=Math.cos(p);return [150,pose({open:1,hips:[0,7+7*s,0,1],legL:[0,.99-.015*s],legR:[0,.99-.015*s],torso:[0,-5*s,.8*s,1+.009*c],head:[3*s,-6*s,1.6*c,1],upR:[-3*c,-6*s,-4+2*c,1],foR:[0,0,-10+3*s,1],armL:[3*c,-6*s,10+3*s,1]})];}),
 // 正面走路（使用者 2026-12-26 走路影片）：16 格＝左右各一步，直接用影片去背圖 walk-artN.webp（walk-video 工具產生）
 walk:Array.from({length:16},(_,i)=>[80,pose({film:i+1,open:1})]),
 // 快速連打（影片）：左右拳交替轟向前，拳影重疊，最後一記重拳再收手
 attack:[[60,lerp(G,pull,.6)],[60,wind],[60,{...jab,burst:.6}],[55,{...jab,flip:1,ghost:.8}],[55,{...jab,ghost:1,burst:.6}],[55,{...jab,flip:1,ghost:1}],[55,{...jab,ghost:1,burst:.8}],[90,{...wind,glow:.6}],[110,{...hit,glow:.7,burst:1.4,fist:[-80,64,-6,1.52]}],[90,{...hit,fist:[-60,52,-6,1.3],burst:.35}],[80,back],[90,lerp(back,G,.6)]],
 // 出掌：蹲低聚氣，爆發轟拳
 cast:[[110,lerp(G,crouch,.35)],[110,lerp(G,crouch,.8)],[110,{...crouch,glow:.8}],[120,{...crouch,glow:1}],[70,{...wind,glow:1}],[70,{...hit,glow:1,burst:1.5,fist:[-84,66,-6,1.58]}],[170,{...hit,glow:.8,burst:.8,fist:[-80,62,-6,1.52]}],[120,{...back,glow:.4}],[100,lerp(back,G,.6)]],
 // 旋風：整個人旋轉兩圈後高舉重拳
 special:[[90,lerp(G,crouch,.8)],...[[1,0],[.42,0],[.5,1],[1,1],[.4,1]].map(([w,f],i)=>[80,pose({sx:w,flip:f,hips:[0,20,0,1],upR:[-10,-14,44,1],foR:[0,0,20,1],armL:[40,-10,-34,1],head:[0,-6,3,1],glow:.65,spin:i+1})]),[80,{...roar,spin:6}],[150,{...roar,punch:1,sleeve:[-34,-18,12,1.12],fist:[-10,-50,12,1.26],burst:.8}],[100,lerp(G,roar,.3)]],
 // 倒地：手掌鬆開，兩手無力垂下
 death:key([[110,.02],[110,.16],[110,.3],[100,.44],[90,.58],[90,.72],[160,.86],[600,1]],[[0,G],[.2,pose({open:1,root:[20,0,4,1],torso:[20,0,9,1],head:[20,-10,16,1],upR:[0,0,22,1],foR:[0,0,18,1],armL:[20,0,-22,1]})],[.44,pose({open:1,aura:0,root:[30,0,10,1],hips:[0,90,0,1],legL:[-.1,.74],legR:[.1,.74],torso:[20,10,12,1],head:[26,0,20,1],upR:[6,10,-6,1],foR:[0,0,-16,1],armL:[0,16,22,1]})],[.72,pose({open:1,aura:0,root:[-330,300,50,.97],hips:[0,60,0,1],legL:[-.1,.8],legR:[.06,.8],torso:[10,0,10,1],head:[20,0,14,1],upR:[0,0,24,1],foR:[0,0,10,1],armL:[0,6,-10,1],shade:1})],[1,pose({open:1,aura:0,root:[-430,960,82,.97],sx:.8,hips:[0,40,0,1],legL:[-.06,.84],legR:[.04,.84],torso:[0,0,5,1],head:[10,10,10,1],upR:[0,0,-4,1],foR:[0,0,-20,1],armL:[0,10,26,1],shade:1})]]),
 transform:key([[110,.04],[110,.16],[120,.28],[90,.4],[90,.5],[140,.6],[140,.7],[140,.8],[120,.93]],[[0,G],[.3,{...crouch,glow:.8}],[.5,{...roar,root:[0,0,0,1.06]}],[.62,{...roar,root:[-8,0,-1,1.08],head:[18,-32,11,1.1]}],[.72,{...roar,root:[8,0,1,1.08]}],[.82,{...roar,root:[0,0,0,1.06]}],[1,G]])
};
// 賽亞老人3、終極的龜派氣功與龍拳（正面）；影格時間和 puppet-side.js 的 SKILL 相同，元氣彈一律用側面
if(STAGE>3){const kc={...crouch,glow:.9},push={...hit,glow:1,burst:0,fist:[-84,66,-6,1.5]};Object.assign(A,{
 kame:[[110,lerp(G,crouch,.6)],...[0,1,2,3,4].map(i=>[150,{...kc,root:[i%2*6,0,0,1],glow:.7+i*.06},i>1?1+i%2:null]),[70,{...wind,glow:1}],...[0,1,2,3].map(i=>[150,{...push,root:[-40+i%2*8,0,-4,1]},i>1?7+i%2:null]),[110,lerp(back,G,.2)],[90,lerp(back,G,.6)]],
 dragon:[[100,lerp(G,crouch,.5)],[140,{...crouch,glow:1}],[120,{...pull,glow:1}],[190,{...wind,glow:1}],[70,{...push,burst:1}],[210,{...push,burst:1.4}],[190,{...push,glow:.8,burst:.5}],[110,back],[90,lerp(back,G,.6)]]});}
// 正面待機、變身、旋風（使用者 2026-12-26：拼接的手與肩膀不協調）：改用變身影片去背的完整身體 pose-artN.webp；普攻等其餘動作沒有正面影片，用側面圖集
const STAND={...A.idle[0][1]};
if(!ULT&&!SIDE){const seq=l=>{const seen={};return l.map(([ms,q],i)=>{const k=JSON.stringify(q);if(seen[k]!=null)return [ms,pose(q),seen[k]];seen[k]=i;return [ms,pose(q)];});};
 const rep=(l,n)=>Array.from({length:n},()=>l).flat(),I=[7,7,12][Math.min(2,STAGE-2)]??7,shot=(ms,...l)=>l.map(k=>[ms,{shot:k+1,glow:.35}]);
 A.idle=Array.from({length:8},(_,i)=>[150,pose({film:I,breath:.5-.5*Math.cos(Math.PI*2*i/8)})]);
 const rest=(ms,n)=>Array.from({length:n},(_,i)=>[ms,{film:I,breath:.5-.5*Math.cos(Math.PI*2*i/8)}]);
 const spinRow={1:[0,1,2,3,4,5],2:[7,8,9,10,11,12],3:[6,7,8,9,10,11],4:[8,9,10,11,12,13]}[STAGE];
 // 時間軸跟右側變身影片（換身後到結束）對齊
 A.transform=seq({1:()=>[...shot(110,0,1,2,3,4,5,4,3,2,1),...rest(140,4)],
  2:()=>[...shot(170,0,1,2,3,4,5,6),...shot(130,5,6,5,6),...rest(155,4)],
  3:()=>[...shot(200,0,1,2),...shot(150,3,4,5),...rep(shot(110,6,7,8,9,10,11),2),...rep(shot(110,12,13),4),...rest(150,4)],
  4:()=>[...shot(200,0,1,2),...shot(150,3,4,5),...rep(shot(110,6,7),2),...rep(shot(110,8,9,10,11,12,13,14,15,16),2),...rest(170,4)]}[STAGE]());
 A.special=[90,80,80,80,80,80,80,150,100].map((ms,i)=>[ms,pose({shot:spinRow[i%6]+1,glow:.6,spin:i+1})]);
}
function board(scale=.5){const rows=Object.entries(A),w=460*scale,h=W*scale,o=cv(w*9,h*rows.length),x=o.getContext('2d');x.imageSmoothingQuality='high';x.fillStyle='#6b6654';x.fillRect(0,0,o.width,o.height);rows.forEach(([,f],r)=>f.forEach(([,p],i)=>x.drawImage(draw(p,i),150,0,460,H,i*w,r*h,w,h)));return o;}

// 輸出 2 倍圖集：座標都寫成 1 倍值（遊戲讀圖時再乘 2），只存原圖朝向，另一側由遊戲鏡射
async function gen(name){
 if(!SIDE)await loadFilm();
 const cells=[];for(const [n,f] of Object.entries(A).filter(([n])=>SIDE||['idle','walk','transform','special'].includes(n)))for(const [i,[ms,p,same]] of f.entries()){if(same!=null){cells.push({n,ms,same:cells[cells.length-i+same]});continue;}const c=draw(p,i),d=c.getContext('2d').getImageData(0,0,W,H).data;let a=W,b=H,e=0,g=0;for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(d[(y*W+x)*4+3]>5){if(x<a)a=x;if(x>e)e=x;if(y<b)b=y;if(y>g)g=y;}
  a&=~1;b&=~1;cells.push({n,ms,c,x:a,y:b,w:(e-a+2)&~1,h:(g-b+2)&~1,edge:!a||!b||e===W-1||g===H-1});}
 let X=0,Y=0,R=0;for(const r of cells.filter(r=>r.c).sort((p,q)=>q.h-p.h)){if(X+r.w>4096){X=0;Y+=R+2;R=0;}r.sx=X;r.sy=Y;X+=r.w+2;R=Math.max(R,r.h);}
 const s=cv(4096,Y+R),x=s.getContext('2d');for(const r of cells)if(r.c)x.drawImage(r.c,r.x,r.y,r.w,r.h,r.sx,r.sy,r.w,r.h);
 const blob=await new Promise(k=>s.toBlob(k,'image/webp',SAIYAN?.8:.86)),clips={};for(const {n,ms,same,...o} of cells){const r=same||o;(clips[n]??=[]).push([(r.x-OX)/2,(r.y-OY)/2,r.w/2,r.h/2,ms,r.sx/2,r.sy/2]);}
 await fetch('/'+name,{method:'POST',body:blob});await fetch('/'+name+'.json',{method:'POST',body:JSON.stringify(clips)});return [s.width,s.height,blob.size,'edge '+cells.filter(r=>r.edge).map(r=>r.n)];
}
