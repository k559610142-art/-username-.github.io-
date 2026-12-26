// 功夫聖誕老人「戰鬥型態」：沿用 santa.js 的骨架與光影，只換造型與姿勢（battle.html 先載入本檔）
window.BATTLE={Z:1.6,shoulder:.34,seg:.32,reach:.6,
map:`vec2 map(vec3 w){
 vec3 p=loc(w);vec2 r=vec2(1e3,0.);
 // 紅長褲與靴
 float fo=sin(p.y*46.+p.x*9.+p.z*7.)*.005+sin(p.y*23.+p.x*17.)*.006;
 float lg=min(smin(cap(p,PV+vec3(.1,-.04,0),KL,.155,.135),cap(p,KL,FL+vec3(0,.24,0),.135,.1),.05),smin(cap(p,PV+vec3(-.1,-.04,0),KR,.155,.135),cap(p,KR,FR+vec3(0,.24,0),.135,.1),.05))+fo;
 r=un(r,vec2(lg,1.));
 float bt=min(cap(p,FL+vec3(0,.27,0),FL+vec3(0,.08,0),.105,.09),cap(p,FR+vec3(0,.27,0),FR+vec3(0,.08,0),.105,.09));
 bt=smin(bt,min(ell(p-FL-vec3(.02,.065,.09),vec3(.088,.072,.18)),ell(p-FR-vec3(-.02,.065,.09),vec3(.088,.072,.18))),.05);r=un(r,vec2(bt,3.));
 vec3 fl=p-FL-vec3(0,.28,0),fr=p-FR-vec3(0,.28,0);float ff=min(length(vec2(length(fl.xz)-.1,fl.y))-.034,length(vec2(length(fr.xz)-.1,fr.y))-.034)-ns(p*28.)*.018;r=un(r,vec2(ff,2.));
 // 身體座標：胸口跟著肩膀扭轉，腰部只轉一半
 vec3 X=normalize(SL-SR),Z=normalize(cross(X,vec3(0,1,0))),Yv=normalize(CH-PV);vec3 c=p-CH;vec3 q=vec3(dot(c,X),dot(c,Yv),dot(c,Z));
 vec3 X2=normalize(X+vec3(1.,0,0)),Z2=normalize(cross(X2,vec3(0,1,0)));vec3 e=p-PV;vec3 a=vec3(dot(e,X2),dot(e,Yv),dot(e,Z2));vec3 qa=vec3(abs(q.x),q.yz),aa=vec3(abs(a.x),a.yz);
 // 腰帶上下的破布外套下擺：前方敞開，外緣白毛
 float an=atan(a.x,a.z);float jag=ns(vec3(an*5.,2.,1.))*.09+abs(sin(an*7.))*.035;float dn=clamp((.06-a.y)/.3,0.,1.);
 float open=smoothstep(.1,.32,abs(an));float rad=.215+dn*.13+sin(an*10.)*.012*dn;float sk=abs(length(a.xz*vec2(1.,1.1))-rad)-.016;sk=max(sk,max(a.y-.07,-.2+jag*.5-a.y-(1.-open)*.0));sk=max(sk,(.26+dn*.22-abs(an))*.2);r=un(r,vec2(sk*.7,1.));
 float hy=-.2+jag*.5;float hm=length(vec2(length(a.xz*vec2(1.,1.1))-.215-.13*.9,a.y-hy))-.036-ns(p*24.)*.026;hm=max(hm,(.42-abs(an))*.25);r=un(r,vec2(hm*.7,2.));
 float up=clamp((a.y-.09)/.14,0.,1.);float ra=abs(length(a.xz*vec2(1.,1.12))-.205-up*.1)-.011;float tj=.12+ns(vec3(an*6.,7.,3.))*.11*(.4+.6*abs(sin(an*4.)));ra=max(ra,max(.08-a.y,a.y-tj));ra=max(ra,(.35-abs(an))*.2);r=un(r,vec2(ra*.6,1.));
 float bl=max(length(a.xz*vec2(1.,1.1))-.222,abs(a.y-.07)-.042)-.007;r=un(r,vec2(bl,3.));
 vec3 bk=a-vec3(0,.07,.21);float bu=min(max(box(bk,vec3(.078,.066,.02),.012),-box(bk,vec3(.055,.043,.06),.004)),min(min(box(bk,vec3(.006,.036,.012),.003),box(bk,vec3(.04,.006,.012),.003)),min(box(vec3(rot(.785)*bk.xy,bk.z),vec3(.005,.033,.012),.003),box(vec3(rot(-.785)*bk.xy,bk.z),vec3(.005,.033,.012),.003))));r=un(r,vec2(bu,5.));
 // 肌肉軀幹
 float to=smin(ell(a-vec3(0,.17,0),vec3(.185,.2,.145)),ell(q-vec3(0,-.02,-.01),vec3(.3,.22,.185)),.1);
 to=smin(to,ell(qa-vec3(.225,-.07,-.03),vec3(.09,.21,.13)),.05);
 to=smin(to,cap(q,vec3(-.2,.14,-.03),vec3(.2,.14,-.03),.085,.085),.09);to=smin(to,cap(q,vec3(0,.12,-.02),vec3(0,.27,.0),.1,.085),.09);
 float pe=ell(qa-vec3(.133,.02,.125),vec3(.137,.105,.085));to=smin(to,pe,.012);
 float ab=1e3;for(int i=0;i<3;i++){float f=float(i);ab=min(ab,ell(aa-vec3(.054,.14+f*.078,.13+f*.012),vec3(.052,.038,.05)));}to=smin(to,ab,.01);
 float ob=1e3;for(int i=0;i<3;i++){float f=float(i);ob=min(ob,ell(aa-vec3(.145+f*.01,.17+f*.065,.075),vec3(.045,.028,.06)));}to=smin(to,ob,.014);
 to=max(to,.05-a.y);
 // 左臂：上臂赤裸、前臂破袖；右臂：整條紅袖
 vec3 dl=normalize(HL-EL),dr=normalize(HR-ER),ul=normalize(EL-SL);
 float de=min(length(p-SL)-.148,1e3);float la=smin(de,cap(p,SL,EL,.118,.1),.05);la=smin(la,ell(p-mix(SL,EL,.5)-vec3(.0,.025,.04),vec3(.108)),.03);
 to=smin(to,la,.035);r=un(r,vec2(to,4.));
 float wr=sin(p.y*60.+p.x*31.+p.z*20.)*.005;
 float ls=smin(cap(p,mix(SL,EL,.72),EL,.112,.108),cap(p,EL,HL,.108,.115),.04)+wr;r=un(r,vec2(ls,1.));
 float rs=smin(smin(length(p-SR)-.158,cap(p,SR,ER,.132,.115),.05),cap(p,ER,HR,.115,.125),.04)+wr;r=un(r,vec2(rs,1.));
 vec3 lt=p-mix(SL,EL,.7);float lh=dot(lt,ul);float tf=length(vec2(length(lt-ul*lh)-.108,lh+ns(p*17.)*.05-.02))-.026-ns(p*30.)*.018;
 vec3 rt=p-SR+X*-.075*0.;float rx=dot(rt,X);float rf=length(vec2(length(rt-X*rx)-.13,rx-.075+ns(p*15.)*.04))-.026-ns(p*30.)*.02;r=un(r,vec2(min(tf,rf)*.8,2.));
 float cu=min(ell(p-HL,vec3(.142,.128,.142)),ell(p-HR,vec3(.142,.128,.142)))-ns(p*28.)*.02;r=un(r,vec2(cu,2.));
 // 大拳頭與指節
 vec3 gl=p-HL-dl*.17,gr=p-HR-dr*.17;float ha=min(length(gl)-.105,length(gr)-.105);
 vec3 sl=normalize(cross(dl,vec3(0,1,.01))),sr2=normalize(cross(dr,vec3(0,1,.01)));
 for(int i=0;i<4;i++){float f=(float(i)-1.5)*.05;ha=smin(ha,min(length(gl-dl*.075-sl*f-vec3(0,.02,0))-.036,length(gr-dr*.075-sr2*f-vec3(0,.02,0))-.036),.01);}
 r=un(r,vec2(ha,4.));
 // 頭：怒目、張口
 vec3 h=p-HD;h.yz=rot(-.06)*h.yz;float hd=smin(ell(h,vec3(.128,.15,.132)),length(h-vec3(0,-.015,.138))-.028,.03);hd=min(hd,ell(vec3(abs(h.x),h.yz)-vec3(.132,.0,.0),vec3(.02,.04,.03)));r=un(r,vec2(hd,4.));
 vec3 ha2=vec3(abs(h.x),h.yz);vec3 ey=ha2-vec3(.052,.028,.112);ey.xy=rot(-.32)*ey.xy;r=un(r,vec2(ell(ey,vec3(.036,.021,.026)),13.));r=un(r,vec2(length(ha2-vec3(.046,.026,.137))-.0095,10.));
 float br=cap(ha2,vec3(.016,.04,.138),vec3(.105,.098,.09),.02,.014);
 float be=smin(cap(h,vec3(0,-.13,.07),vec3(.02,-.42,.15),.125,.035),min(cap(ha2,vec3(.115,-.01,.02),vec3(.07,-.15,.07),.045,.075),cap(ha2,vec3(.1,-.09,.03),vec3(.2,-.19,.02),.06,.012)),.05);
 be=min(be,min(cap(ha2,vec3(.11,-.03,.0),vec3(.225,-.07,-.05),.05,.008),cap(ha2,vec3(.1,.03,-.04),vec3(.21,.06,-.1),.05,.008)));
 be-=ns(vec3(h.x*44.,h.y*12.,h.z*44.))*.026;
 vec3 mo=h-vec3(0,-.118,.155);be=max(be,-ell(mo,vec3(.056,.05,.09)));
 float mu=cap(ha2,vec3(.01,-.045,.155),vec3(.125,-.095,.105),.03,.01)-ns(h*40.)*.006;
 float hr=ell(h-vec3(0,-.04,-.05),vec3(.14,.15,.12))-ns(h*30.)*.018;r=un(r,vec2(min(min(br,mu),min(be,hr)),6.));
 r=un(r,vec2(ell(mo+vec3(0,0,.035),vec3(.056,.05,.045)),12.));r=un(r,vec2(max(ell(mo+vec3(0,0,.012),vec3(.05,.044,.04)),.026-abs(mo.y)),14.));
 // 帽：尖端往後甩，掛毛球
 vec3 ht=h-vec3(0,.105,-.012);vec3 TP=TIP*1.25+vec3(.08,.03,-.05);float hat=smin(cap(ht,vec3(0,.02,0),vec3(0,.11,-.03),.147,.1),smin(cap(ht,vec3(0,.13,-.03),TP*.6+vec3(0,.07,0),.09,.055),cap(ht,TP*.6+vec3(0,.07,0),TP,.055,.022),.03),.05);r=un(r,vec2(max(hat,-ht.y),1.));
 float bn=length(vec2(length(ht.xz)-.142,ht.y*.8))-.042-ns(p*30.)*.018;bn=min(bn,length(ht-TP)-.056-ns(p*32.)*.018);r=un(r,vec2(bn,2.));
 // 飄動的破布條
 vec3 tq=p+(vec3(ns(p*9.),ns(p*9.+7.),ns(p*9.+13.))-.5)*.09;
 float ta=cap(tq,SL+vec3(.08,.08,-.05),SL+vec3(.27,.12,-.14),.036,.01);ta=min(ta,cap(tq,mix(SL,EL,.7)+vec3(.08,.0,-.03),mix(SL,EL,.7)+vec3(.27,-.04,-.12),.036,.01));
 ta=min(ta,cap(tq,SR+vec3(.0,.1,-.05),SR+vec3(-.05,.27,-.12),.045,.012));ta=min(ta,cap(tq,SR+vec3(-.1,.05,-.06),SR+vec3(-.27,.05,-.17),.04,.01));
 ta=min(ta,min(cap(tq,PV+vec3(.2,.1,.0),PV+vec3(.37,.13,-.06),.045,.012),cap(tq,PV+vec3(-.2,.1,.0),PV+vec3(-.38,.09,-.04),.045,.012)));
 ta=min(ta,cap(tq,ER+vec3(-.04,-.08,-.04),ER+vec3(-.06,-.27,-.1),.036,.01));ta=(ta+abs(ns(p*24.)-.5)*.02)*.7;r=un(r,vec2(ta,1.));
 return r;}
`,
shade:` if(m.y>3.5&&m.y<4.5){float sc=ns(vec3(lp.x*13.+lp.y*9.,lp.y*52.-lp.x*30.,lp.z*13.));c=mix(vec3(.62,.29,.16),vec3(.40,.05,.03),.75*smoothstep(.83,.92,sc)*step(.5,ns(lp*6.)));c*=(.9+.2*ns(lp*30.))*mix(.3,1.,smoothstep(.25,.95,ao));}
 if(m.y<1.5)c=mix(c,vec3(.12,.02,.015),.5*smoothstep(.62,.8,ns(lp*vec3(14.,22.,14.))));
 if(m.y>1.5&&m.y<2.5)c=mix(c,vec3(.42,.22,.16),.5*smoothstep(.72,.9,ns(lp*20.)));
`,
pose:{fl:[.3,0,.1],fr:[-.3,0,-.1],hl:[.6,-.3,.12],hr:[-.42,.0,.36],y:.07,lean:.06,tip:[.16,.1,-.14]}};
