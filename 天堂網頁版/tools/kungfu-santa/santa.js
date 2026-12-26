// 功夫聖誕老人：SDF 立體造型，8 方向輸出
const BT=window.BATTLE; // battle.html：戰鬥型態
let FS=`precision highp float;uniform vec2 R;uniform float yaw,PX,GY;uniform vec3 V[14];uniform vec4 Q;uniform mat3 B;uniform vec3 BO;uniform float glow,seed;
#define FL V[0]
#define FR V[1]
#define HL V[2]
#define HR V[3]
#define EL V[4]
#define ER V[5]
#define PV V[6]
#define CH V[7]
#define SL V[8]
#define SR V[9]
#define HD V[10]
#define TIP V[11]
#define KL V[12]
#define KR V[13]
float h1(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float ns(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h1(i),h1(i+vec3(1,0,0)),f.x),mix(h1(i+vec3(0,1,0)),h1(i+vec3(1,1,0)),f.x),f.y),mix(mix(h1(i+vec3(0,0,1)),h1(i+vec3(1,0,1)),f.x),mix(h1(i+vec3(0,1,1)),h1(i+1.),f.x),f.y),f.z);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(r1,r2,h);}
float ell(vec3 p,vec3 r){float k0=length(p/r),k1=length(p/(r*r));return k0*(k0-1.)/k1;}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
vec2 un(vec2 a,vec2 b){return a.x<b.x?a:b;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
vec3 loc(vec3 p){return B*(p-BO)+BO;}
vec2 map(vec3 w){
 vec3 p=loc(w);vec2 r=vec2(1e3,0.);
 // 腿與靴
 r=un(r,vec2(min(min(cap(p,PV+vec3(.1,-.05,0),KL,.1,.085),cap(p,KL,FL+vec3(0,.12,0),.085,.07)),min(cap(p,PV+vec3(-.1,-.05,0),KR,.1,.085),cap(p,KR,FR+vec3(0,.12,0),.085,.07))),11.));r.x=max(r.x,p.y-Q.x-.03);
 float bt=min(cap(p,FL+vec3(0,.34,0)*.9,FL+vec3(0,.08,0),.1,.085),cap(p,FR+vec3(0,.34,0)*.9,FR+vec3(0,.08,0),.1,.085));
 bt=smin(bt,min(ell(p-FL-vec3(.02,.06,.09),vec3(.078,.065,.17)),ell(p-FR-vec3(-.02,.06,.09),vec3(.078,.065,.17))),.05);r=un(r,vec2(bt,3.));
 // 長袍
 float t=clamp((PV.y+.12-p.y)/(PV.y+.12-Q.x),0.,1.);vec3 hc=vec3((FL.x+FR.x)*.5,0.,(FL.z+FR.z)*.5+Q.w);
 vec3 c=mix(vec3(PV.x,0,PV.z),hc,t);vec2 rad=mix(vec2(.2,.175),vec2(Q.y,Q.z),t*(.45+.55*t));vec2 q=p.xz-c.xz;
 float an=atan(q.x,q.y);float fold=sin(an*9.+1.)*.013*t+sin(an*5.+p.y*4.)*.009*t;
 float k=length(q/rad);float rb=(k-1.)*min(rad.x,rad.y)*.86-fold;rb=max(rb,max(Q.x-p.y,p.y-PV.y-.14));
 float strip=(1.-smoothstep(.055,.072,abs(q.x-.0)))*step(0.,q.y);
 vec2 robe=vec2(rb-strip*.014,strip>.5?2.:1.);
 float hem=length(vec2((k-1.)*min(rad.x,rad.y)*.86-fold,p.y-Q.x-.02))-.05-ns(p*26.)*.016;
 r=un(r,robe);r=un(r,vec2(hem,2.));
 // 軀幹
 float to=smin(cap(p,PV,CH,.2,.215),cap(p,SL,SR,.105,.105),.12);vec3 ax=normalize(CH-PV);vec3 tp=p-PV;
 float ts=(1.-smoothstep(.055,.072,abs(p.x-mix(PV.x,CH.x,clamp(tp.y/.4,0.,1.)))))*step(PV.z,p.z);
 r=un(r,vec2(to-ts*.014,ts>.5?2.:1.));
 vec3 bp=p-PV-ax*.1;float bh=dot(bp,ax);float bl=max(length(bp-ax*bh)-.232,abs(bh)-.036)-.006;r=un(r,vec2(bl,3.));
 vec3 bk=bp-vec3(0,0,.232);float bu=max(box(bk,vec3(.062,.052,.018),.01),-box(bk,vec3(.036,.028,.05),.004));r=un(r,vec2(bu,5.));
 // 手臂
 float ar=min(smin(cap(p,SL,EL,.1,.09),cap(p,EL,HL,.09,.105),.04),smin(cap(p,SR,ER,.1,.09),cap(p,ER,HR,.09,.105),.04));r=un(r,vec2(ar,1.));
 vec3 dl=normalize(HL-EL),dr=normalize(HR-ER);
 float cu=min(ell(p-HL,vec3(.128,.115,.128)),ell(p-HR,vec3(.128,.115,.128)))-ns(p*28.)*.016;r=un(r,vec2(cu,2.));
 float ha=min(cap(p,HL+dl*.11,HL+dl*.2,.062,.052),cap(p,HR+dr*.11,HR+dr*.2,.062,.052));
 ha=smin(ha,min(cap(p,HL+dl*.13,HL+dl*.17+vec3(-.06,.05,0),.024,.02),cap(p,HR+dr*.13,HR+dr*.17+vec3(.06,.05,0),.024,.02)),.02);r=un(r,vec2(ha,4.));
 // 頭
 vec3 h=p-HD;float hd=smin(ell(h,vec3(.125,.145,.13)),length(h-vec3(0,-.02,.135))-.026,.03);r=un(r,vec2(hd,4.));
 r=un(r,vec2(min(ell(h-vec3(.05,.018,.118),vec3(.023,.016,.02)),ell(h-vec3(-.05,.018,.118),vec3(.023,.016,.02))),10.));
 float br=min(cap(h,vec3(.025,.05,.128),vec3(.085,.062,.1),.014,.012),cap(h,vec3(-.025,.05,.128),vec3(-.085,.062,.1),.014,.012));
 float be=smin(cap(h,vec3(0,-.095,.07),vec3(0,-.33,.13),.108,.042),min(cap(h,vec3(.105,-.01,.02),vec3(.055,-.13,.08),.036,.06),cap(h,vec3(-.105,-.01,.02),vec3(-.055,-.13,.08),.036,.06)),.06);
 be-=ns(vec3(h.x*46.,h.y*13.,h.z*46.))*.02;
 float mu=min(cap(h,vec3(.01,-.045,.14),vec3(.08,-.085,.115),.024,.011),cap(h,vec3(-.01,-.045,.14),vec3(-.08,-.085,.115),.024,.011));
 float hr=ell(h-vec3(0,-.03,-.05),vec3(.135,.13,.115))-ns(h*30.)*.012;r=un(r,vec2(min(min(br,mu),min(be,hr)),6.));
 vec3 ht=h-vec3(0,.1,-.012);float hat=smin(cap(ht,vec3(0,.02,0),vec3(0,.12,-.03),.142,.09),cap(ht,vec3(0,.13,-.03),TIP,.085,.035),.05);r=un(r,vec2(max(hat,-ht.y),1.));
 float bn=length(vec2(length(ht.xz*vec2(1,.98))-.137,ht.y*.8))-.04-ns(p*30.)*.014;bn=min(bn,length(ht-TIP)-.055-ns(p*32.)*.014);r=un(r,vec2(bn,2.));
 // 禮物袋
 vec3 s=p-(CH+vec3(-.1,-.12,-.33));float sk=smin(ell(s,vec3(.23,.27,.19)),ell(s-vec3(0,.2,.02),vec3(.13,.12,.12)),.1)+sin(atan(s.x,s.z)*8.)*.007;r=un(r,vec2(sk,7.));
 vec3 g=s-vec3(.05,.31,.02);g.xy=rot(.4)*g.xy;float g1=box(g,vec3(.072),.01);r=un(r,vec2(g1,min(abs(g.x),abs(g.z))<.016?5.:8.));
 g=s-vec3(-.1,.29,0.);g.xy=rot(-.5)*g.xy;g1=box(g,vec3(.06),.01);r=un(r,vec2(g1,min(abs(g.x),abs(g.z))<.014?5.:9.));
 float st=cap(p,CH+vec3(-.17,.17,.06),CH+vec3(.12,-.2,.19),.022,.022);st=min(st,cap(p,CH+vec3(-.17,.17,.06),CH+vec3(-.12,.06,-.2),.022,.022));r=un(r,vec2(st,7.));
 return r;}
vec3 nor(vec3 p){vec2 e=vec2(.0016,0);return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));}
vec3 col(float m){return m<1.5?vec3(.42,.012,.02):m<2.5?vec3(.90,.88,.84):m<3.5?vec3(.045,.04,.045):m<4.5?vec3(.80,.50,.36):m<5.5?vec3(.95,.66,.17):m<6.5?vec3(.90,.89,.87):m<7.5?vec3(.42,.27,.14):m<8.5?vec3(.06,.42,.16):m<9.5?vec3(.10,.28,.62):m<10.5?vec3(.02):vec3(.10,.08,.08);}
void main(){
 vec2 u=vec2((gl_FragCoord.x-R.x*.5)/PX,(gl_FragCoord.y-GY)/PX);
 float cp=cos(.5236),sp=sin(.5236);float cy=cos(yaw),sy=sin(yaw);
 vec3 ro=vec3(u.x,u.y*cp,-u.y*sp)*1.;ro=vec3(u.x,0,0)+vec3(0,cp,-sp)*u.y+vec3(0,sp,cp)*5.;vec3 rd=vec3(0,-sp,-cp);
 mat3 Y=mat3(cy,0,-sy,0,1,0,sy,0,cy);Y=mat3(cy,0.,sy,0.,1.,0.,-sy,0.,cy);
 ro=Y*ro;rd=Y*rd;
 float d=2.5;vec2 m;bool hit=false;for(int i=0;i<130;i++){m=map(ro+rd*d);if(m.x<.0009){hit=true;break;}d+=m.x*.75;if(d>8.)break;}
 if(!hit){float g=(ro.y+rd.y*0.)/-rd.y;vec3 p=ro+rd*g;float a=exp(-dot(p.xz-BO.xz*0.,p.xz)*5.5)*.42;gl_FragColor=vec4(0,0,0,a*step(.02,a));return;}
 vec3 p=ro+rd*d,n=nor(p);vec3 L=normalize(Y*vec3(-.55,.95,.62)),F=normalize(Y*vec3(.7,.25,.5)),K=normalize(Y*vec3(.5,.5,-.9));
 float sh=1.,t=.03;for(int i=0;i<26;i++){float h=map(p+L*t).x;sh=min(sh,9.*h/t);t+=clamp(h,.015,.1);if(sh<.02||t>1.4)break;}sh=clamp(sh,0.,1.);
 float ao=0.,sc=1.;for(int i=1;i<6;i++){float h=.028*float(i);ao+=(h-map(p+n*h).x)*sc;sc*=.75;}ao=clamp(1.-3.*ao,.0,1.);
 vec3 c=col(m.y);vec3 lp=loc(p);
 if(m.y<1.5)c*=.82+.36*ns(lp*vec3(9.,4.,9.));if(m.y>6.5&&m.y<7.5)c*=.75+.5*ns(lp*vec3(40.,40.,20.));
 if(m.y>3.5&&m.y<4.5){vec3 h=lp-HD;c=mix(c,vec3(.82,.30,.22),.55*exp(-60.*(dot(h.xy-vec2(.07,-.02),h.xy-vec2(.07,-.02))))+.55*exp(-60.*(dot(h.xy-vec2(-.07,-.02),h.xy-vec2(-.07,-.02))))+.35*exp(-900.*dot(h.xy-vec2(0,-.02),h.xy-vec2(0,-.02))));}
 if(m.y>5.5&&m.y<6.5)c*=.78+.3*ns(vec3(lp.x*60.,lp.y*12.,lp.z*60.));
 float df=max(dot(n,L),0.)*sh;vec3 li=vec3(1.25,1.16,1.02)*df+vec3(.34,.38,.48)*(.55+.45*n.y)*ao+vec3(.28,.22,.2)*max(dot(n,F),0.)*ao;
 float rim=pow(1.-max(dot(n,-rd),0.),2.6);li+=vec3(.55,.5,.5)*rim*max(dot(n,K)+.4,0.)*ao;
 c*=li;vec3 H=normalize(L-rd);float sp2=m.y>4.5&&m.y<5.5?1.6:m.y>2.5&&m.y<3.5?.35:m.y>9.5&&m.y<10.5?1.:.05;c+=sp2*vec3(1.,.9,.7)*pow(max(dot(n,H),0.),40.)*sh;
 float gl=glow*(min(exp(-9.*length(lp-HL)),1.)+exp(-9.*length(lp-HR)));c+=vec3(1.5,.75,.16)*gl;c+=glow*.35*vec3(1.,.6,.15)*rim;
 c=c/(1.+c*.25);c=pow(clamp(c,0.,1.),vec3(.52));c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.1);gl_FragColor=vec4(clamp(c,0.,1.),1.);}`;
if(BT){const a=FS.indexOf('vec2 map(vec3 w){'),b=FS.indexOf('vec3 nor(vec3 p)');FS=FS.slice(0,a)+BT.map+FS.slice(b);
 FS=FS.replace(':vec3(.10,.08,.08);}',':m<11.5?vec3(.10,.08,.08):m<12.5?vec3(.30,.02,.03):vec3(.93,.92,.88);}').replace(' float df=max(dot(n,L)',()=>BT.shade+' float df=max(dot(n,L)').replace('c=c/(1.+c*.25);','c*=mix(.25,1.,smoothstep(.05,.32,dot(n,-rd)));c=c/(1.+c*.25);');}
const Z=BT?.Z||1.4,SS=BT?3:4,W=300*Z,H=Math.round(260*Z),GYp=90*Z,PXU=66*Z; // Z＝人物大小倍率
const cv=document.createElement('canvas');cv.width=W*SS;cv.height=H*SS;const gl=cv.getContext('webgl',{premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false});
const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o;};
const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr));gl.useProgram(pr);
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.bindAttribLocation(pr,0,'a');gl.vertexAttribPointer(gl.getAttribLocation(pr,'a'),2,gl.FLOAT,false,0,0);
const U=n=>gl.getUniformLocation(pr,n);
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,s)=>a.map(v=>v*s),len=a=>Math.hypot(...a),mix=(a,b,t)=>Array.isArray(a)?a.map((v,i)=>v+(b[i]-v)*t):a+(b-a)*t;
const ry=(p,a)=>[p[0]*Math.cos(a)+p[2]*Math.sin(a),p[1],-p[0]*Math.sin(a)+p[2]*Math.cos(a)];
// 姿勢：L＝角色左手側（+x）。hl/hr 為手腕位置（相對胸口），fl/fr 為腳，tw 上身扭轉，lean 前傾
const base={fl:[.24,0,.06],fr:[-.24,0,-.06],hl:[.12,.02,.34],hr:[-.22,-.12,.26],y:0,tw:0,lean:.03,side:0,yaw:0,fall:0,tip:[.13,.13,-.12],glow:0,hem:.32,up:0,...BT?.pose};
function joints(a,b,l,pole){const d=sub(b,a),D=len(d),m=mix(a,b,.5),h=Math.sqrt(Math.max(.0004,l*l-D*D/4));const u=mul(d,1/(D||1));let p=sub(pole,mul(u,pole[0]*u[0]+pole[1]*u[1]+pole[2]*u[2]));p=mul(p,1/(len(p)||1));return add(m,mul(p,Math.min(h,.26)));}
function pose(o={}){return {...base,...o};}
function lerp(a,b,t){const r={};for(const k in a)r[k]=mix(a[k],b[k],t);return r;}
const SW=BT?.shoulder||.235,SEG=BT?.seg||.28,RE=BT?.reach||.5;
function setup(s){
 const PV=[(s.fl[0]+s.fr[0])*.18+s.side*.4,.86-s.y,(s.fl[2]+s.fr[2])*.2],CH=add(PV,[s.side*.5,.4,s.lean*1.2]);
 const sl=add(CH,ry([SW,.1,0],s.tw)),sr=add(CH,ry([-SW,.1,0],s.tw));const lim=(sh,h)=>{const d=sub(h,sh),D=len(d);return D>RE?add(sh,mul(d,RE/D)):h;};
 const hl=lim(sl,add(CH,ry(s.hl,s.tw))),hr=lim(sr,add(CH,ry(s.hr,s.tw)));
 const HD=add(CH,[s.side*.2,.375,.03+s.lean*.5]);
 const kn=(f,x)=>joints(add(PV,[x,-.05,0]),add(f,[0,.12,0]),.42,[x*1.5,0,1]);
 const spread=Math.abs(s.fl[0]-s.fr[0]),dep=Math.abs(s.fl[2]-s.fr[2]);
 const V=[s.fl,s.fr,hl,hr,joints(sl,hl,SEG,[1,-1.1,-.5]),joints(sr,hr,SEG,[-1,-1.1,-.5]),PV,CH,sl,sr,HD,s.tip,kn(s.fl,.1),kn(s.fr,-.1)];
 gl.uniform3fv(U('V'),V.flat());gl.uniform4f(U('Q'),s.hem,Math.min(.5,.27+spread*.3),Math.min(.46,.25+dep*.34),0);gl.uniform1f(U('glow'),s.glow);
 // 倒下：繞腳後方向後仰
 const a=-s.fall,c=Math.cos(a),n=Math.sin(a);gl.uniformMatrix3fv(U('B'),false,[1,0,0,0,c,n,0,-n,c]);gl.uniform3f(U('BO'),0,.16,-.05);
}
function render(s,heading){setup(s);gl.viewport(0,0,cv.width,cv.height);gl.uniform2f(U('R'),cv.width,cv.height);gl.uniform1f(U('PX'),PXU*SS);gl.uniform1f(U('GY'),GYp*SS);gl.uniform1f(U('yaw'),((5-heading)*Math.PI/4+s.yaw));gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.TRIANGLES,0,3);
 const o=document.createElement('canvas');o.width=W;o.height=H;const x=o.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';const h=document.createElement('canvas');h.width=W*2;h.height=H*2;const y=h.getContext('2d');y.imageSmoothingQuality='high';y.drawImage(cv,0,0,W*2,H*2);x.drawImage(h,0,0,W,H);return o;}

// 動作表：每格 [毫秒, 姿勢]
const key=(frames,ks)=>frames.map(([ms,t])=>{let i=0;while(i<ks.length-2&&t>=ks[i+1][0])i++;const [a,pa]=ks[i],[b,pb]=ks[i+1];let u=Math.max(0,Math.min(1,(t-a)/(b-a)));u=u*u*(3-2*u);return [ms,lerp(pa,pb,u)];});
const seqN=(n,ms)=>Array.from({length:n},(_,i)=>[ms,i/n]);
const guard=pose();
const A={
 idle:Array.from({length:8},(_,i)=>{const p=Math.PI*2*i/8,s=Math.sin(p);return [170,pose({y:.012+.012*s,hl:[.12,.02+.02*s,.34],hr:[-.22,-.12+.025*Math.cos(p),.26],tip:[.13+.015*s,.13,-.12]})];}),
 walk:Array.from({length:8},(_,i)=>{const p=Math.PI*2*i/8,s=Math.sin(p),c=Math.cos(p);return [80,pose({fl:[.13,Math.max(0,c)*.13,.27*s],fr:[-.13,Math.max(0,-c)*.13,-.27*s],y:.02+.025*Math.abs(s),lean:.09,tw:-.18*s,hl:[.26,-.16,.12-.2*s],hr:[-.26,-.16,.12+.2*s],tip:[.12,.12,-.15-.02*s]})];}),
 // 連環掌：左收右推，再換手
 attack:key([[90,0],[80,.18],[70,.36],[90,.5],[80,.68],[80,.82],[100,.94]],[[0,guard],[.2,pose({y:.07,tw:-.55,hl:[.2,.05,.38],hr:[-.3,-.05,-.02],fl:[.22,0,.2],fr:[-.22,0,-.2]})],[.42,pose({y:.1,tw:.6,lean:.13,hr:[-.1,.1,.52],hl:[.28,-.1,.02],fl:[.2,0,.3],fr:[-.22,0,-.26]})],[.62,pose({y:.06,tw:.25,lean:.08,hr:[-.16,.05,.3],hl:[.26,0,.1],fl:[.2,0,.28],fr:[-.22,0,-.22]})],[.84,pose({y:.1,tw:-.5,lean:.13,hl:[.1,.1,.52],hr:[-.28,-.1,.02],fl:[.2,0,.3],fr:[-.22,0,-.26]})],[1,guard]]),
 // 降龍掌：運氣、下沉、雙掌推出
 cast:key([[110,0],[110,.16],[110,.3],[120,.44],[70,.56],[70,.64],[170,.72],[120,.84],[100,.95]],[[0,guard],[.2,pose({y:.03,hl:[.42,.28,.12],hr:[-.42,.28,.12],glow:.25})],[.46,pose({y:.15,lean:-.02,tw:-.4,hl:[-.02,-.04,.26],hr:[-.2,-.24,.2],glow:.9,fl:[.3,0,.14],fr:[-.3,0,-.14]})],[.64,pose({y:.16,lean:.17,hl:[.12,.1,.56],hr:[-.12,.1,.56],glow:1,fl:[.24,0,.34],fr:[-.26,0,-.28]})],[.8,pose({y:.15,lean:.16,hl:[.13,.1,.55],hr:[-.13,.1,.55],glow:.8,fl:[.24,0,.34],fr:[-.26,0,-.28]})],[1,guard]]),
 // 陰陽旋風：雙臂展開轉一圈，最後高舉
 special:key([[90,0],[80,.12],[80,.24],[80,.36],[80,.48],[80,.6],[80,.7],[150,.82],[100,.95]],[[0,guard],[.12,pose({y:.1,tw:-.6,hl:[.1,.05,.35],hr:[-.3,0,.05],glow:.2})],[.4,pose({y:.04,yaw:Math.PI,hl:[.58,.12,.1],hr:[-.58,.12,-.1],glow:.5,tip:[.22,.1,-.1]})],[.7,pose({y:.04,yaw:Math.PI*2,hl:[.5,.3,.08],hr:[-.5,.3,-.05],glow:.6,tip:[.22,.1,-.1]})],[.85,pose({y:.02,yaw:Math.PI*2,hl:[.32,.55,.12],hr:[-.32,.55,.12],glow:.9,fl:[.28,0,.04],fr:[-.28,0,-.04]})],[1,{...guard,yaw:Math.PI*2}]]),
 death:key([[110,0],[110,.18],[110,.34],[100,.5],[90,.64],[90,.78],[160,.9],[600,1]],[[0,guard],[.2,pose({y:.06,lean:-.1,tw:.3,hl:[.4,.2,.2],hr:[-.4,.15,.2]})],[.42,pose({y:.12,lean:-.12,fall:.35,hl:[.5,.25,.12],hr:[-.5,.25,.1],fl:[.2,.03,.16],fr:[-.2,0,.05]})],[.75,pose({y:.05,fall:1.2,hl:[.5,.3,.12],hr:[-.5,.25,.12],fl:[.2,.06,.1],fr:[-.2,0,.05]})],[.9,pose({y:0,fall:1.42,hl:[.52,.2,.02],hr:[-.52,.15,.02],fl:[.2,.03,.06],fr:[-.2,0,.02]})],[1,pose({y:0,fall:1.42,hl:[.52,.2,.0],hr:[-.52,.15,.0],fl:[.2,0,.04],fr:[-.2,0,.02]})]])
};
if(BT){
 A.idle=Array.from({length:8},(_,i)=>{const p=Math.PI*2*i/8,s=Math.sin(p),b=BT.pose;return [150,pose({y:b.y+.018*s,hl:add(b.hl,[0,.025*s,0]),hr:add(b.hr,[0,.025*Math.cos(p),0]),tip:[.16+.03*s,.1+.02*Math.cos(p),-.14]})];});
 A.walk=Array.from({length:8},(_,i)=>{const p=Math.PI*2*i/8,s=Math.sin(p),c=Math.cos(p);return [80,pose({fl:[.18,Math.max(0,c)*.15,.32*s],fr:[-.18,Math.max(0,-c)*.15,-.32*s],y:.05+.03*Math.abs(s),lean:.16,tw:-.25*s,hl:[.48,-.18,.16-.26*s],hr:[-.48,-.18,.16+.26*s],tip:[.12,.08,-.2]})];});
 // 重拳：右拳直轟（同參考圖），再換左勾拳
 A.attack=key([[90,0],[80,.18],[70,.36],[90,.5],[80,.68],[80,.82],[100,.94]],[[0,guard],[.2,pose({y:.12,tw:-.75,hl:[.35,.02,.42],hr:[-.45,-.02,-.2],fl:[.28,0,.24],fr:[-.28,0,-.24]})],[.42,pose({y:.12,tw:.5,lean:.2,hr:[-.3,.12,.8],hl:[.52,-.22,-.12],fl:[.26,0,.36],fr:[-.28,0,-.32]})],[.62,pose({y:.1,tw:.2,lean:.12,hr:[-.38,.05,.4],hl:[.5,-.1,.0],fl:[.26,0,.3],fr:[-.28,0,-.26]})],[.84,pose({y:.12,tw:-.5,lean:.2,hl:[.3,.12,.8],hr:[-.52,-.2,-.1],fl:[.26,0,.36],fr:[-.28,0,-.32]})],[1,guard]]);
 A.cast=key([[110,0],[110,.16],[110,.3],[120,.44],[70,.56],[70,.64],[170,.72],[120,.84],[100,.95]],[[0,guard],[.2,pose({y:.05,hl:[.66,.26,.1],hr:[-.66,.26,.1],glow:.25})],[.46,pose({y:.2,lean:-.02,tw:-.55,hl:[.3,-.1,.1],hr:[-.5,-.25,-.05],glow:.9,fl:[.34,0,.18],fr:[-.34,0,-.18]})],[.64,pose({y:.18,lean:.22,hl:[.2,.12,.72],hr:[-.2,.12,.72],glow:1,fl:[.28,0,.38],fr:[-.3,0,-.34]})],[.8,pose({y:.17,lean:.2,hl:[.22,.12,.7],hr:[-.22,.12,.7],glow:.8,fl:[.28,0,.38],fr:[-.3,0,-.34]})],[1,guard]]);
 // 變身：蓄力蹲低、怒吼張臂
 A.transform=key([[110,0],[110,.14],[120,.28],[90,.4],[90,.5],[140,.6],[140,.7],[140,.8],[120,.92]],[[0,guard],[.3,pose({y:.2,lean:.2,hl:[.2,-.2,.3],hr:[-.2,-.2,.3],glow:.5})],[.5,pose({y:.02,lean:-.1,hl:[.72,.02,.06],hr:[-.72,.02,.06],glow:1,fl:[.36,0,.06],fr:[-.36,0,-.06],tip:[.1,.24,-.1]})],[.8,pose({y:.05,lean:-.08,hl:[.68,-.06,.14],hr:[-.68,-.06,.14],glow:1,fl:[.36,0,.06],fr:[-.36,0,-.06],tip:[.14,.22,-.12]})],[1,guard]]);
}
function board(h,scale=1){const rows=Object.entries(A),x=out.getContext('2d');out.width=9*150*scale;out.height=rows.length*165*scale;x.fillStyle='#6b6654';x.fillRect(0,0,out.width,out.height);rows.forEach(([n,f],r)=>f.forEach(([,p],i)=>x.drawImage(render(p,h),75*Z,19*Z,150*Z,165*Z,i*150*scale,r*165*scale,150*scale,165*scale)));out.style.width='100%';}
