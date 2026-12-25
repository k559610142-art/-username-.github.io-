const N=34,DS=`precision highp float;uniform vec2 R;uniform float PX,GY,T,A;uniform vec4 P[${N}];uniform mat3 HB;uniform vec3 HP;
float h1(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+1.),f.x),f.y),f.z);}
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r1,r2,h);}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
vec2 map(vec3 p){float b=1e3,al=0.;vec3 q0;for(int i=0;i<${N-1};i++){vec3 a=P[i].xyz,e=P[i+1].xyz-a,pa=p-a;float h=clamp(dot(pa,e)/dot(e,e),0.,1.);float d=length(pa-e*h)-mix(P[i].w,P[i+1].w,h);if(d<b){b=d;al=float(i)+h;q0=pa-e*h;}}
 float up=smoothstep(.3,1.,normalize(q0).y);b-=up*.075*pow(abs(sin(al*3.14159*1.2)),.6);float sa=atan(q0.y,dot(q0.xz,normalize(p.xz+.001)));b-=.009*abs(sin(al*7.+sa*3.))*abs(sin(al*7.-sa*3.));
 vec2 r=vec2(b,1.);
 vec3 h=HB*(p-HP)/1.5;float s=smin(ell(h-vec3(0,.02,.02),vec3(.19,.17,.22)),ell(h-vec3(0,.02,.27),vec3(.125,.085,.2)),.1);s=smin(s,min(length(h-vec3(.07,.09,.4))-.045,length(h-vec3(-.07,.09,.4))-.045),.05);s=smin(s,min(cap(h,vec3(.06,.14,.12),vec3(.15,.19,.0),.035,.02),cap(h,vec3(-.06,.14,.12),vec3(-.15,.19,.0),.035,.02)),.03);
 float jw=cap(h,vec3(0,-.09,.02),vec3(0,-.21,.3),.08,.05);r.x=smin(r.x,s*1.5,.1);r.x=min(r.x,jw*1.5);
 float hn=min(min(cap(h,vec3(.09,.14,-.02),vec3(.2,.4,-.3),.036,.014),cap(h,vec3(.15,.28,-.16),vec3(.3,.36,-.18),.02,.008)),min(cap(h,vec3(-.09,.14,-.02),vec3(-.2,.4,-.3),.036,.014),cap(h,vec3(-.15,.28,-.16),vec3(-.3,.36,-.18),.02,.008)));hn*=1.5;if(hn<r.x)r=vec2(hn,2.);
 float mn=1e3;for(int i=0;i<7;i++){float a=float(i)*.75-2.25;vec3 d=vec3(sin(a),cos(a),0.);mn=min(mn,cap(h,d*.13+vec3(0,0,-.06),d*.36+vec3(0,.03*sin(T*9.+a*3.),-.32),.05,.006));}mn*=1.5;if(mn<r.x)r=vec2(mn,3.);
 float wh=min(cap(h,vec3(.1,.03,.38),vec3(.38,.1+.05*sin(T*8.),.42),.013,.005),cap(h,vec3(-.1,.03,.38),vec3(-.38,.1-.05*sin(T*8.),.42),.013,.005));wh*=1.5;if(wh<r.x)r=vec2(wh,3.);
 float th=min(cap(h,vec3(.07,-.02,.38),vec3(.06,-.1,.4),.018,.004),cap(h,vec3(-.07,-.02,.38),vec3(-.06,-.1,.4),.018,.004));th*=1.5;if(th<r.x)r=vec2(th,4.);
 float ey=min(length(h-vec3(.115,.095,.14))-.036,length(h-vec3(-.115,.095,.14))-.036);ey*=1.5;if(ey<r.x)r=vec2(ey,5.);return r;}
vec3 nor(vec3 p){vec2 e=vec2(.002,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
void main(){vec2 u=vec2((gl_FragCoord.x-R.x*.5)/PX,(gl_FragCoord.y-GY)/PX);float cp=.866,sp=.5;vec3 ro=vec3(u.x,0,0)+vec3(0,cp,-sp)*u.y+vec3(0,sp,cp)*6.,rd=vec3(0,-sp,-cp);
 float d=3.,mi=9.;vec2 m;bool hit=false;for(int i=0;i<110;i++){m=map(ro+rd*d);mi=min(mi,m.x);if(m.x<.002){hit=true;break;}d+=m.x*.75;if(d>9.5)break;}
 float ga=exp(-max(mi,0.)*9.)*.55+exp(-max(mi,0.)*26.)*.25;vec3 gc=vec3(1.,.62,.16);if(!hit){float a=ga*A;gl_FragColor=vec4(gc*(.85+.3*exp(-mi*20.)),a);return;}
 vec3 p=ro+rd*d,n=nor(p),L=normalize(vec3(-.5,.9,.6));float df=max(dot(n,L),0.),rim=pow(1.-max(dot(n,-rd),0.),2.);
 vec3 c=m.y<1.5?vec3(1.,.60,.12):m.y<2.5?vec3(1.,.85,.5):m.y<3.5?vec3(1.,.75,.28):m.y<4.5?vec3(1.,.98,.9):vec3(1.,.08,.02);
 vec3 o=c*(.30+.85*df)+vec3(1.,.75,.3)*rim*.75+vec3(1.,.9,.6)*pow(max(dot(n,normalize(L-rd)),0.),24.)*.8;if(m.y>4.5)o=vec3(1.,.25,.08)*1.4;o*=.86+.25*ns(p*9.+T*2.);
 float dis=smoothstep(1.-A-.15,1.-A+.15,ns(p*7.)*.9+.05);gl_FragColor=vec4(clamp(o,0.,1.),A>.99?1.:dis*A);}`;
const cv=document.createElement('canvas'),gl=cv.getContext('webgl',{premultipliedAlpha:false,preserveDrawingBuffer:true});
const mk=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o;};
const pr=gl.createProgram();gl.attachShader(pr,mk(gl.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));gl.attachShader(pr,mk(gl.FRAGMENT_SHADER,DS));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const la=gl.getAttribLocation(pr,'a');gl.enableVertexAttribArray(la);gl.vertexAttribPointer(la,2,gl.FLOAT,false,0,0);
const U=n=>gl.getUniformLocation(pr,n),nrm=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rnd=s=>{const v=Math.sin(s*127.1)*43758.5453;return v-Math.floor(v);};
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
const down=(src,w,h)=>{const m=canvas(w*2,h*2),y=m.getContext('2d');y.imageSmoothingQuality='high';y.drawImage(src,0,0,w*2,h*2);const o=canvas(w,h),x=o.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(m,0,0,w,h);return o;};
const ease=t=>t*t*(3-2*t);
// 金龍：從地面盤旋升起，迴轉後怒吼消散
const DR={w:320,h:360,n:18,ms:75,gy:62};
function dragon(i){const t=i/(DR.n-1),W=DR.w,H=DR.h,S=3;cv.width=W*S;cv.height=H*S;gl.viewport(0,0,cv.width,cv.height);
 const rise=ease(Math.min(1,t/.55)),head=.1+rise*1.95,turn=t*5.2,P=[];
 const at=y=>{const a=y*4.6+turn-2.75,r=.8-.12*y+.05*Math.sin(y*5+t*8);return [Math.cos(a)*r,y,Math.sin(a)*r];};
 for(let k=0;k<N;k++){const u=k/(N-1),y=head-2.5*(1-u);const p=at(y);P.push(...p,.03+.125*Math.pow(Math.sin(Math.min(1,u*1.25+.05)*Math.PI/2),1.2));}
 const e=P.slice(-4),dir=nrm([.1*Math.sin(turn),-.12,1]),hp=[e[0]*.75,e[1]+.1,e[2]*.75+.16];const rt=nrm(cross([0,1,0],dir)),up=cross(dir,rt);
 gl.uniform4fv(U('P'),P);gl.uniformMatrix3fv(U('HB'),false,[rt[0],up[0],dir[0],rt[1],up[1],dir[1],rt[2],up[2],dir[2]]);gl.uniform3f(U('HP'),...hp);gl.uniform2f(U('R'),cv.width,cv.height);gl.uniform1f(U('PX'),104*S);gl.uniform1f(U('GY'),DR.gy*S);gl.uniform1f(U('T'),t*3);gl.uniform1f(U('A'),t>.78?Math.max(0,1-(t-.78)/.24):1);
 gl.clearColor(0,0,0,0);gl.clear(16384);gl.drawArrays(gl.TRIANGLES,0,3);
 // 地面以下的龍身淡出，加上地面光圈
 const big=canvas(W*S,H*S),b=big.getContext('2d');b.drawImage(cv,0,0);b.globalCompositeOperation='destination-out';const gy=(H-DR.gy)*S,g=b.createLinearGradient(0,gy+4*S,0,gy+46*S);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'#000');b.fillStyle=g;b.fillRect(0,gy,W*S,H*S);
 b.globalCompositeOperation='destination-over';b.save();b.translate(W*S/2,gy);b.scale(1,.5);const rr=(60+75*Math.min(1,t*2.2))*S,q=b.createRadialGradient(0,0,rr*.1,0,0,rr),f=Math.sin(Math.PI*Math.min(1,t*1.02+.04));q.addColorStop(0,'rgba(255,190,70,'+.5*f+')');q.addColorStop(.7,'rgba(255,140,30,'+.28*f+')');q.addColorStop(.86,'rgba(255,225,130,'+.6*f+')');q.addColorStop(1,'rgba(255,150,40,0)');b.fillStyle=q;b.beginPath();b.arc(0,0,rr,0,7);b.fill();b.restore();
 b.globalCompositeOperation='source-over';for(let k=0;k<46;k++){const l=(rnd(k)+t*1.3)%1,a=rnd(k+50)*6.28+t*3,r=(45+75*rnd(k+99))*S,x=W*S/2+Math.cos(a)*r,y=gy+Math.sin(a)*r*.4-l*235*S*(.5+rnd(k+7)*.5);const z=(1+1.8*rnd(k+3))*S*(1-l);b.fillStyle='rgba(255,'+(200+50*rnd(k)|0)+',120,'+(.9*(1-l)*f)+')';b.beginPath();b.arc(x,y,z,0,7);b.fill();}
 return down(big,W,H);}
// 陰陽氣環：紅藍雙環繞行
const RG={w:290,h:210,n:14,ms:65,gy:60};
function ring(i){const t=i/(RG.n-1),S=3,W=RG.w,H=RG.h,c=canvas(W*S,H*S),x=c.getContext('2d'),f=Math.sin(Math.PI*Math.min(1,.06+t*.98));x.translate(W*S/2,(H-RG.gy)*S);x.globalCompositeOperation='lighter';x.lineCap='round';
 for(const [k,col,core]of [[0,'255,45,35','255,190,170'],[1,'50,120,255','190,225,255']])for(let j=0;j<2;j++){const R=(64+48*ease(Math.min(1,t*1.4))+j*12)*S,a0=t*11+k*Math.PI+j*.6,y0=-(26+j*34+14*Math.sin(t*6+k*3))*S,til=(k?-.16:.16)+j*.1;const M=40;for(const [w,cc,al]of [[24,col,.16],[13,col,.38],[5,core,.95]])for(let m=0;m<M;m++){const u=m/M,a=a0-u*3.1,b=a-3.1/M*1.15;x.strokeStyle='rgba('+cc+','+al*f*(1-u)*(1-u*.3)+')';x.lineWidth=w*S*(1-u*.75);x.beginPath();x.moveTo(Math.cos(a)*R,y0+Math.sin(a)*R*.42+Math.cos(a)*R*til);x.lineTo(Math.cos(b)*R,y0+Math.sin(b)*R*.42+Math.cos(b)*R*til);x.stroke();}}
 for(let k=0;k<40;k++){const a=rnd(k)*6.28+t*5,r=(40+95*rnd(k+9)*Math.min(1,.4+t))*S,l=(rnd(k+5)+t)%1;x.fillStyle=k%2?'rgba(120,180,255,'+.8*f*(1-l)+')':'rgba(255,120,90,'+.8*f*(1-l)+')';x.beginPath();x.arc(Math.cos(a)*r,Math.sin(a)*r*.42-l*85*S,(1+1.4*rnd(k+2))*S,0,7);x.fill();}return down(c,W,H);}
// 禮物雨：禮物從天而降，落地爆出星光
const GF={w:430,h:380,n:22,ms:70,gy:112};
function gift(x,px,py,s,rot,col,rib){const f=(a,b,h)=>{const c=Math.cos(rot),d=Math.sin(rot),X=a*c-b*d,Y=a*d+b*c;return [px+X*s,py+Y*s*.5-h*s*.87];};const face=(p,fill)=>{x.fillStyle=fill;x.beginPath();p.forEach((q,i)=>i?x.lineTo(...q):x.moveTo(...q));x.closePath();x.fill();};const sh=(c,k)=>'rgb('+c.map(v=>Math.min(255,v*k)|0)+')';
 const C=[[-1,-1],[1,-1],[1,1],[-1,1]];const side=C.map((a,i)=>[a,C[(i+1)%4]]).map(([a,b])=>({a,b,y:f((a[0]+b[0])/2,(a[1]+b[1])/2,0)[1]})).sort((p,q)=>p.y-q.y).slice(2);
 for(const {a,b}of side){const m=f((a[0]+b[0])/2,(a[1]+b[1])/2,0)[0]-px,k=.62+.28*(m<0?1:.3),L=(u)=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u];face([f(...a,0),f(...b,0),f(...b,1.7),f(...a,1.7)],sh(col,k));face([f(...L(.38),0),f(...L(.62),0),f(...L(.62),1.7),f(...L(.38),1.7)],sh(rib,k+.1));}
 face(C.map(a=>f(...a,1.7)),sh(col,1.12));face([[-.24,-1],[.24,-1],[.24,1],[-.24,1]].map(a=>f(...a,1.7)),sh(rib,1.15));face([[-1,-.24],[1,-.24],[1,.24],[-1,.24]].map(a=>f(...a,1.7)),sh(rib,1.15));
 const [bx,by]=f(0,0,1.72);x.fillStyle=sh(rib,1.25);x.strokeStyle=sh(rib,.6);x.lineWidth=s*.07;for(const q of [-1,1]){x.beginPath();x.ellipse(bx+q*s*.38,by-s*.24,s*.4,s*.22,-q*.5,0,7);x.fill();x.stroke();}}
const star=(x,X,Y,r,a,c)=>{x.fillStyle='rgba('+c+','+a+')';x.beginPath();for(let i=0;i<8;i++){const q=i*Math.PI/4,z=i%2?r*.22:r;x.lineTo(X+Math.cos(q)*z,Y+Math.sin(q)*z);}x.closePath();x.fill();};
function gifts(i){const t=i/(GF.n-1),S=2.5,W=GF.w,H=GF.h,c=canvas(W*S,H*S),x=c.getContext('2d');const cols=[[205,30,40],[25,130,60],[40,95,200],[225,165,35],[150,45,170]],ribs=[[250,205,80],[245,70,60],[245,240,235],[205,30,40],[250,210,90]];
 const L=Array.from({length:17},(_,k)=>{const a=rnd(k*3+1)*6.28,r=Math.sqrt(rnd(k*3+2))*.96;return {k,gx:W/2+Math.cos(a)*r*172,gy:H-GF.gy+Math.sin(a)*r*84,at:.24+.5*rnd(k*3+3),s:11+7*rnd(k+40)};}).sort((a,b)=>a.gy-b.gy);
 for(const g of L){const d=t-g.at,X=g.gx*S,Y=g.gy*S;if(d<0){if(d>-.24){const h=Math.pow(-d/.24,1.0)*270;x.fillStyle='rgba(0,0,0,'+.35*(1+d/.24)+')';x.beginPath();x.ellipse(X,Y,g.s*1.2*S,g.s*.6*S,0,0,7);x.fill();if(Y-h*S>10*S)gift(x,X,Y-h*S,g.s*S,g.k+t*7,cols[g.k%5],ribs[g.k%5]);}}
  else if(d<.24){const u=d/.24;x.save();x.globalCompositeOperation='lighter';const r=(16+34*u)*S,q=x.createRadialGradient(X,Y-6*S,0,X,Y-6*S,r);q.addColorStop(0,'rgba(255,240,190,'+.95*(1-u)+')');q.addColorStop(.4,'rgba(255,180,70,'+.6*(1-u)+')');q.addColorStop(1,'rgba(255,90,30,0)');x.fillStyle=q;x.beginPath();x.arc(X,Y-6*S,r,0,7);x.fill();x.restore();
   for(let j=0;j<9;j++){const a=j/9*6.28+g.k,z=(12+40*ease(u))*S*(.6+.6*rnd(j+g.k));star(x,X+Math.cos(a)*z,Y-10*S+Math.sin(a)*z*.6-Math.sin(u*3.14)*20*S+u*u*14*S,(3+4*rnd(j*7+g.k))*S*(1-u*.7),1-u,j%3?'255,225,110':j%2?'255,120,110':'150,230,255');}}}
 const f=Math.sin(Math.PI*Math.min(1,t+.02));for(let k=0;k<70;k++){const X=rnd(k+300)*W,Y=((rnd(k+400)+t*.9)%1)*(H-60);x.fillStyle='rgba(255,255,255,'+.75*f+')';x.beginPath();x.arc(X*S,Y*S,(.8+1.3*rnd(k))*S,0,7);x.fill();}return down(c,W,H);}
function show(list){const x=out.getContext('2d');const r=list.length;out.width=1400;out.height=list.reduce((a,[f,o])=>a+o.h*.72,0);x.fillStyle='#6b6654';x.fillRect(0,0,out.width,out.height);let y=0;for(const [f,o]of list){const k=Math.floor(1400/(o.w*.72));for(let i=0;i<k;i++)x.drawImage(f(Math.round((i+.5)*o.n/k)),i*o.w*.72,y,o.w*.72,o.h*.72);y+=o.h*.72;}out.style.width='100%';}
