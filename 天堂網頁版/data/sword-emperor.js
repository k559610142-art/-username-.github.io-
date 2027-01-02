// Original Sword Palace boss; body and VFX atlases generated from the approved QA frames.
// No automatic world spawn. Public GM selection is gated independently from the unfinished maps.
(()=>{
 const ID=990943,ART=window.SWORD_EMPEROR_ART;
 const directions=['up-left','up','up-right','right','down-right','down','down-left','left'];
 const actions={idle:240,walk:150,attack:260,cast:600,hit:100,death:240};
 const kinds=['emperor-array','emperor-ultimate','emperor-void'];
 // 軒轅劍陣是一整套（使用者 2026-12-31）：先播劍陣圖（ART.effects.array），接著播九劍合一轟下（ART.effects.ultimate）。
 const SET={array:2400,ultimate:3600};
 SET.ms=SET.array+SET.ultimate;
 const setHits=[SET.array*6/12/SET.ms,(SET.array+SET.ultimate*7/12)/SET.ms];
 // 九天十地無蒼生：先播 4 秒血字與核准的原聲參考念白，接神龍咆哮及 4 秒技能動畫；10 段命中與爆破聲同步，音軌含收尾餘音。
 const VOID={title:4000,film:4000,titles:12,frames:20,hits:[3,4,5,9,10,12,13,16,18,19]};
 VOID.ms=VOID.title+VOID.film;
 const voidHits=VOID.hits.map(n=>(VOID.title+(n-1)*VOID.film/VOID.frames)/VOID.ms);
 // 大千諸仙弒魔訣（使用者 2026-12-31）：先播 3 秒金字，再播 15 格技能動畫；第 14 格巨劍刺地時命中。
 const HEAVEN={title:3000,film:5250,titles:12,frames:15,strike:14};
 HEAVEN.ms=HEAVEN.title+HEAVEN.film;
 const HIT={'emperor-ultimate':(HEAVEN.title+(HEAVEN.strike-1)*HEAVEN.film/HEAVEN.frames)/HEAVEN.ms,'emperor-array':setHits[0],'emperor-void':voidHits[0]};
 const clips={};
 for(const [heading,dir] of directions.entries())for(const [action,ms] of Object.entries(actions)){
  const list=ART.body[dir][action].map(([file,sx,sy,w,h,x,y])=>{
   nativeMonsterFiles.add(file);
   // A native 1x atlas uses its original image coordinates (HD cuts use local coordinates).
   return [file,-x,-y,w,h,ms,sx,sy,1448];
  });
  clips[`d${heading}/${action}`]=list;
  if(action==='cast')for(const kind of kinds){
   // 文字技能：前 0.9 秒舉劍，之後維持最後一格姿勢到演出結束。
   // 軒轅劍陣：兩段圖各做一次施法動作。
   const film={'emperor-void':VOID,'emperor-ultimate':HEAVEN}[kind];
   const steps=film?[300,300,300,film.ms-900]:[...Array(4).fill(SET.array/4),...Array(4).fill(SET.ultimate/4)];
   clips[`d${heading}/${kind}`]=steps.map((step,n)=>{const f=list[n%4];return [...f.slice(0,5),step,...f.slice(6)];});
  }
 }
 islandMonsterFrames[ID]=clips;
 // Deliberately do not attach another boss's music or voice. Follow the arena's existing sound setting.
 combatSoundData[ID]={};
 const skill=(order,kind,name,{radius,ms,reuse,chance,hp,mp,damage,leverage,target,hits})=>({
  order,type:2,chance,hp,companionHp:0,triggerRange:-radius,limit:0,changeTarget:0,range:radius,area:[radius,radius],leverage,
  id:ID*10+order,gfx:0,action:19,summon:[0,0,0],poly:0,reuse,clip:kind,ki:kind,ms,hit:HIT[kind],...(hits?{hits}:{}),
  ...(kind==='emperor-void'?{fullBattle:true}:{}),spell:{name,mp,reuse:0,duration:0,damage,range:radius,target,action:19,gfx:0,gfx2:0}
 });
 const level=180,hp=20000000;
 islandMonsterTemplates[ID]={name:'[BOSS] 劍帝・軒轅無敵',kind:'L1Monster',gfx:ID,level,hp,mp:8000,ac:-200,
  str:90,con:80,dex:70,wis:80,int:90,mr:160,exp:10000,ranged:3,walk:600,attack:1040,cast:2400,
  poison:0,paralysis:0,aggressive:true,agroSosc:true,agroCoi:true,family:'',familyAggro:0,damageReduction:0,
  regeneration:{hp:0,hpMs:3000,mp:500,mpMs:5000},skills:[
   // 10 段全戰場傷害；20 格為原本施放觸發距離，damage 是每一段的數值。
   skill(2,kinds[2],'九天十地無蒼生',{radius:20,ms:VOID.ms,reuse:45000,chance:40,hp:50,mp:200,damage:[90,10,6],leverage:15,target:'none',hits:voidHits}),
   // 冷卻加上比原本多出的演出時間，兩次施放的間隔不變。
   skill(0,kinds[1],'大千諸仙弒魔訣',{radius:10,ms:HEAVEN.ms,reuse:14400+HEAVEN.ms,chance:55,hp:60,mp:90,damage:[400,15,10],leverage:20,target:'attack'}),
   // 劍陣爆開、九劍轟下各打一次，兩段合計與原本單次傷害相同；冷卻加上多出的 3.6 秒演出，間隔不變。
   skill(1,kinds[0],'軒轅劍陣',{radius:8,ms:SET.ms,reuse:8000+SET.ultimate,chance:35,hp:0,mp:40,damage:[260,12,8],leverage:7.5,target:'none',hits:setHits})
  ],raw:{npcid:ID,name:'劍帝・軒轅無敵',impl:'L1Monster',gfxid:ID,lvl:level,lawful:0,size:'large',undead:0,tamable:0,damage_reduction:0,hard:1,cant_resurrect:1}};
 // Skill atlases are loaded on demand for the boss rather than during initial game load.
 const images=new Map();
 function sheet(part){
  let entry=images.get(part);
  if(!entry||entry.retryAt&&performance.now()>=entry.retryAt){
   const spec=ART.effects[part],image=new Image();image.decoding='async';
   entry={image,spec};images.set(part,entry);
   image.onerror=()=>{entry.retryAt=performance.now()+30000;};
   image.src='assets/skill-effects/'+spec.file;
  }
  return entry;
 }
 // 文字圖 3×4 格；九天十地動畫分兩張圖，每張 5×2 格；大千動畫一張 5×3 格。黑底已轉成透明度。
 const voidArt={title:['sword-emperor-v1-void-title.webp',3,800,334],film0:['sword-emperor-v1-void-1.webp',5,622,800],film1:['sword-emperor-v1-void-2.webp',5,622,800],
  heavenTitle:['sword-emperor-v1-heaven-title.webp',3,800,311],heaven:['sword-emperor-v1-heaven.webp',5,640,640]};
 const voidImages=new Map();
 function voidSheet(name){
  let entry=voidImages.get(name);
  if(!entry||entry.retryAt&&performance.now()>=entry.retryAt){
   const image=new Image();image.decoding='async';entry={image};voidImages.set(name,entry);
   image.onerror=()=>{entry.retryAt=performance.now()+30000;};
   image.src='assets/skill-effects/'+voidArt[name][0];
  }
  return entry.image;
 }
 function preload(npc){if(npc?.gfx===ID){for(const part of ['array','ultimate'])sheet(part);for(const name of Object.keys(voidArt))voidSheet(name);if(typeof CombatSound!=='undefined')CombatSound.preload?.('sword-emperor-void-cinematic');}}
 // 全畫面演出：以畫面為準，不跟著 BOSS 或目標位置移動。
 function voidCell(pen,name,index,x,y,w,h,alpha=1){
  const image=voidSheet(name),[,cols,cw,ch]=voidArt[name];
  if(!image.complete||!image.naturalWidth||alpha<=0)return;
  pen.globalAlpha=alpha;pen.drawImage(image,index%cols*cw,Math.floor(index/cols)*ch,cw,ch,x,y,w,h);
 }
 function drawFilm(pen,effect,elapsed){
  const heaven=effect.ki==='emperor-ultimate',F=heaven?HEAVEN:VOID,title=heaven?'heavenTitle':'title';
  const ratio=pen.getTransform?.().a||1,W=pen.canvas.width/ratio,H=pen.canvas.height/ratio;
  const t=elapsed/effect.cast*F.ms,rise=Math.min(1,t/300),fall=Math.min(1,(F.ms-t)/350);
  pen.save();pen.imageSmoothingEnabled=true;
  pen.globalAlpha=Math.min(rise,fall)*.72;pen.fillStyle='#000';pen.fillRect(0,0,W,H);
  if(t<F.title){
   const n=Math.min(F.titles-1,Math.floor(t/F.title*F.titles)),w=Math.min(W*.96,H*1.1),h=w*voidArt[title][3]/800; // 放在角色下方，不被角色擋住
   voidCell(pen,title,n,(W-w)/2,H*.59-h/2,w,h);
  }else{
   const at=(t-F.title)/F.film*F.frames,n=Math.min(F.frames-1,Math.floor(at)),part=at-n;
   // 九天十地鋪滿畫面；大千是完整的圓陣，寬度略大於畫面，不裁掉主體。
   const s=heaven?Math.min(W*1.15,H*.95)/640:Math.max(W/622,H/800),w=(heaven?640:622)*s,h=(heaven?640:800)*s,x=(W-w)/2,y=(H-h)*(heaven?.45:.5);
   const show=(i,alpha)=>heaven?voidCell(pen,'heaven',i,x,y,w,h,alpha):voidCell(pen,'film'+Math.floor(i/10),i%10,x,y,w,h,alpha);
   const mix=n<F.frames-1&&part>.7?(part-.7)/.3:0; // 每格最後 0.06 秒淡入下一格
   show(n,(1-mix*.6)*fall);if(mix)show(n+1,mix*fall);
  }
  pen.restore();
 }
 function draw(pen,effect,elapsed,x,y,tx,ty,scale){
  if(elapsed<0||elapsed>=effect.cast||!kinds.includes(effect.ki))return;
  if(effect.ki!=='emperor-array')return drawFilm(pen,effect,elapsed);
  const ultimate=elapsed>=effect.cast*SET.array/SET.ms,part=ultimate?'ultimate':'array';
  const {spec,image}=sheet(part);if(!image.complete||!image.naturalWidth)return;
  const at=elapsed/effect.cast*SET.ms-(ultimate?SET.array:0),frame=Math.min(11,Math.floor(at/SET[part]*12)),cell=spec.cell;
  const size=(ultimate?470:380)*scale,cx=ultimate?tx:x,cy=ultimate?ty:y;
  pen.save();pen.imageSmoothingEnabled=true;
  // Keep the spell anchored at the same origin used by range/damage evaluation.
  pen.drawImage(image,frame%4*cell,Math.floor(frame/4)*cell,cell,cell,cx-size/2,cy-size*.70,size,size);
  pen.restore();
 }
 window.SwordEmperorSkills={kinds,HIT,SET,VOID,HEAVEN,preload,draw,duration:cast=>cast,id:ID};
})();
