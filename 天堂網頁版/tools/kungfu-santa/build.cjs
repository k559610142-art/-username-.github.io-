const fs=require('fs'),V=process.argv[2],R=process.argv[3],rd=n=>JSON.parse(fs.readFileSync(V+'/'+n+'.webp.json','utf8'));
const f=rd('kungfu-santa-140');const strip=o=>JSON.stringify(Object.fromEntries(Object.entries(o).map(([k,l])=>[k,l.map(r=>r.slice(1).map(Math.round))])));
fs.writeFileSync(R+'/data/kungfu-santa.js',`// 特殊 BOSS「功夫聖誕老人」：原創造型（tools/kungfu-santa 程式建模輸出的 8 方向圖集），供 GM 設成競技場世界 BOSS。
// 沒有野外生怪點；要換數值改這裡的 template 與 skills，選單在 data/world-boss-list.js。
(() => {
 const ID=990901,sheet='kungfu-santa-140.webp',FX={dragon:990901,ring:990902,gifts:990903};
 // 每格：[x偏移,y偏移,寬,高,毫秒,圖集x,圖集y]
 const frames=${strip(f)};
 nativeMonsterFiles.add(sheet);
 islandMonsterFrames[ID]=Object.fromEntries(Object.entries(frames).map(([clip,list])=>[clip,list.map(r=>[sheet,...r,4096])]));
 const effects={
  dragon:${strip(rd('kungfu-santa-dragon'))},
  ring:${strip(rd('kungfu-santa-ring'))},
  gifts:${strip(rd('kungfu-santa-gifts'))}
 };
 for(const [name,clips] of Object.entries(effects))NPC_EFFECT_DATA[FX[name]]={attribute:0,parts:[],
  directions:Object.fromEntries(Object.entries(clips).map(([clip,list])=>[clip,list.map(r=>['../skill-effects/kungfu-santa-'+name+'.webp',...r])]))};
 // 音效沿用人形戰士（外觀 4034）
 combatSoundData[ID]=combatSoundData[4034];
 const skill=(order,extra)=>({order,type:2,chance:25,hp:0,companionHp:0,triggerRange:-14,limit:0,changeTarget:0,range:0,area:[0,0],leverage:10,id:0,gfx:0,action:0,summon:[0,0,0],poly:0,reuse:0,...extra});
 const spell=(name,gfx,extra)=>({name,mp:5,reuse:0,duration:0,damage:[300,10,10],range:0,target:'none',action:19,gfx,gfx2:0,...extra});
 islandMonsterTemplates[ID]={name:'[BOSS] 功夫聖誕老人',kind:'L1Monster',gfx:ID,level:100,hp:500000,mp:6000,ac:-80,str:40,con:40,dex:40,wis:40,int:40,mr:80,exp:6401,
  ranged:2,walk:640,attack:1000,cast:1400,poison:0,paralysis:0,aggressive:true,agroSosc:true,agroCoi:true,family:'',familyAggro:0,damageReduction:0,
  regeneration:{hp:3000,hpMs:3000,mp:350,mpMs:5000},
  skills:[
   // 禮物雨：血量 70% 以下，自身周圍 6 格
   skill(0,{id:990903,clip:'special',hp:70,chance:30,reuse:12000,triggerRange:-6,area:[6,6],spell:spell('功夫聖誕老人-禮物雨',FX.gifts,{damage:[350,10,10]})}),
   // 陰陽旋風：自身周圍 4 格
   skill(1,{id:990902,clip:'special',triggerRange:-4,reuse:5000,area:[4,4],spell:spell('功夫聖誕老人-陰陽旋風',FX.ring)}),
   // 降龍掌：8 格內單體
   skill(2,{id:990901,spell:spell('功夫聖誕老人-降龍掌',FX.dragon,{range:8,target:'attack',action:18})}),
   // 連環掌：近身重擊
   skill(3,{type:1,range:2,leverage:30,action:1})
  ],
  raw:{npcid:ID,name:'[BOSS] 功夫聖誕老人',impl:'L1Monster',gfxid:ID,lvl:100,lawful:0,size:'large',undead:0,tamable:0,damage_reduction:0,hard:1,cant_resurrect:1}};
})();
`);
