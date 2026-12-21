// 喚醒結果跟隨裝備 UID。只在顯示或計算裝備時投影加成，避免存檔重複累加。
window.Awakening=(()=>{
 const x=33459,y=32791;
 const icon='assets/interface/awakening-stone.webp';
 const id=990203,key='etcitem:'+id;
 const bonuses=new WeakMap();
 const catalog=INTERFACE_CATALOG.items;
 // 保留原凹槽卡的 armor 鍵，舊存檔及 GM 贈禮可直接使用。
 for(const [index,rate] of [5,10,15,20,100].entries()){
  const tool=catalog.find(i=>i.kind==='armor'&&i.id===37001+index);
  if(!tool)continue;
  tool.name=['初級','中級','高級','特級','完美'][index]+'打洞器';
  tool.drillRate=rate;
  ITEM_USE_RULES.definitions['armor:'+tool.id].stackable=true;
 }
 if(catalog.some(i=>i.id===id))throw Error('喚醒石編號重複');
 catalog.push({...catalog.find(i=>i.kind==='etcitem'&&i.id===40323),id,icon,name:'喚醒石',type:'material',weight:0,
  sourceRules:{},description:'帶至奇岩村喚醒師（33459, 32791），可覺醒強化 +6 以上的武器、防具或飾品。'});
 ITEM_USE_RULES.definitions[key]={...ITEM_USE_RULES.definitions['etcitem:40323'],handler:'custom.Awakening',stackable:true,useType:'normal',minLevel:0,maxLevel:0,bless:1};
 const tiers=[
  {name:'普通',color:'#aba69d',damage:0,hit:0,ac:0,hp:0},
  {name:'醒靈',color:'#78f2bc',damage:0,hit:1,ac:0,hp:20},
  {name:'蛻變',color:'#79cbff',damage:2,hit:1,ac:-1,hp:40},
  {name:'不詳',color:'#ff6356',damage:5,hit:-2,ac:-3,hp:-30},
  {name:'超脫',color:'#ffda74',damage:6,hit:3,ac:-3,hp:100}
 ];
 const safe=e=>Number(e.item.sourceRules?.safenchant??0);
 const equipment=e=>!e?.item?.drillRate&&['weapon','armor'].includes(e?.item?.kind);
 function describe(e,n=e.awakening||0){
  const t=tiers[n],parts=[];
  for(const [k,label] of (e.item.kind==='weapon'?[['damage','傷害'],['hit','命中']]:[['ac','AC'],['hp','最大 HP']]))
   if(t[k])parts.push(label+' '+(t[k]>0?'+':'')+t[k]);
  return t.name+'　'+(parts.join('、')||'無加成');
 }
 function present(item,n){
  const t=tiers[n];
  if(!n||!t||!item)return item;
  let cache=bonuses.get(item);
  if(!cache){cache=[];bonuses.set(item,cache)}
  return cache[n]??=withBonus(item,t);
 }
 function withBonus(item,t){
  if(item.kind==='armor')return {...item,ac:(item.ac||0)+t.ac,bonuses:{...item.bonuses,hp:(item.bonuses?.hp||0)+t.hp}};
  if(item.kind!=='weapon')return item;
  const bow=['bow','singlebow'].includes(item.type),old=ItemProperties.attackModifiers(item,bow);
  return {...item,sourceRules:{...item.sourceRules,[bow?'bow_hit_modifier':'hitmodifier']:old.hit+t.hit,[bow?'bow_dmg_modifier':'dmgmodifier']:old.damage+t.damage}};
 }
 function reason(e){
  if(!equipment(e)||e.count!==1)return '請選擇一件武器或防具。';
  if(e.weaponBlessing==='damaged'||e.unid)return '請先修復或鑑定裝備。';
  if(safe(e)<0)return '此裝備無法強化，不能覺醒。';
  if(!Number.isInteger(e.enchant)||e.enchant<6)return '裝備須強化至 +6 以上才能覺醒。';
  return '';
 }
 function nearby(){return window.gameFlowState==='playing'&&window.activeMapId===4&&
  Math.max(Math.abs(worldX-x),Math.abs(worldY-y))<=6&&!CharacterActions.dead;}
 function commit(uid,previous,owner){
  if(!nearby()||!owner||owner!==OwnedInventory.owner)return '請靠近奇岩喚醒師。';
  const e=OwnedInventory.items.find(i=>i.uid===uid),err=reason(e);
  if(err)return err;
  if((e.awakening||0)!==previous)return '裝備狀態已變更，請重新選擇。';
  const rows=OwnedInventory.snapshot,stone=rows.find(i=>i.key===key&&!i.slot&&i.count>0);
  if(!stone)return '缺少喚醒石。';
  stone.count--;
  if(!stone.count)rows.splice(rows.indexOf(stone),1);
  const row=rows.find(i=>i.uid===uid);
  row.awakening=1+Math.floor(Math.random()*4);
  if(!OwnedInventory.applyChange(rows,{skipAutoSell:true}))return '儲存失敗，未消耗喚醒石。';
  return '覺醒完成　'+describe(e,row.awakening);
 }
 const plates=['#090909','#18ad52','#1c70ef','#9c35e8','#db2922','conic-gradient(#f33,#ffcf48,#21dc84,#46bfff,#9f47ff,#f33)'];
 const elements={1:'#eeb635',2:'#ff5824',4:'#3dbbff',8:'#6afca7'};
 function decorate(b,e){
  if(!equipment(e))return;
  const n=e.awakening||0,level=e.attributeRank||0,boss=e.soul?.lv||0;
  const d=Math.max(0,Math.min(5,(e.enchant||0)-Math.max(0,safe(e))));
  b.classList.add('aw-slot');
  if(e.item.kind==='armor')b.classList.add('aw-armor');
  b.style.setProperty('--plate',plates[d]);
  if(!n&&!level&&!boss)return;
  if(n){
   b.dataset.aw=n;
   b.style.setProperty('--rank',tiers[n].color);
   b.style.setProperty('--kick',[0,0.65,1.3,2,3][n]+'px');
   b.style.setProperty('--cycle',[0,5,4,3.5,3][n]+'s');
   b.title+=' · '+describe(e);
  }
  if(level){
   b.classList.add('aw-element');
   b.style.setProperty('--element',elements[e.item.attribute?.attr]||'#eee');
   b.style.setProperty('--radius',(level*1.6+1)+'px');
   b.style.setProperty('--opacity',.4+level*.12);
  }
  // Keep the same animation phase when slots are rebuilt.
  if(boss||n===4)b.style.setProperty('--aw-phase',-performance.now()+'ms');
  if(boss){
   b.style.setProperty('--breath',Math.max(1.3,4.3-boss*.48)+'s');
   b.style.setProperty('--strength',Math.min(.9,.18+boss*.14));
   b.classList.add('aw-boss');
   if(e.item.kind==='weapon')b.classList.add('aw-inlay');
  }
 }
 return {x,y,id,key,icon,describe,safe,tiers,reason,nearby,commit,present,decorate,equipment};
})();
