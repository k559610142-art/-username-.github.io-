// Collar IDs are tied to the summon template IDs so new entries do not change older items.
const MonsterPetCollars=(()=>{
 const pets=[
  [45034,'牧羊犬'],[45042,'杜賓狗'],[45046,'小獵犬'],[45047,'聖伯納犬'],[45053,'哈士奇'],
  [45039,'貓'],[45048,'狐狸'],[45049,'暴走兔'],[46042,'袋鼠'],[45101,'鱷魚'],
  [45237,'魔狼'],[45252,'魔熊'],[45267,'冰原老虎'],[45243,'奇岩冰原老虎'],[46127,'歐熊'],
  [45068,'漂浮之眼'],[45115,'巨蟻'],[45325,'奇岩奇美拉'],[45381,'邪惡蜥蜴'],[45024,'狼人'],
  [45144,'蜥蜴人'],[45079,'冰原狼人'],[45192,'鼠人'],[45284,'火焰戰士'],[45291,'火焰弓箭手'],
  [45122,'骷髏弓箭手'],[45294,'雪怪'],[46129,'雪人'],[46133,'高崙冰石人'],[45416,'地之牙'],
  [45419,'水之牙'],[45418,'風之牙'],[45549,'閃電球'],[45259,'毒蠍'],[45482,'炎魔的小惡魔'],
  [45322,'活鎧甲'],[45174,'鬼魂'],[45223,'食人妖精'],[45276,'強盜'],[97096,'海洋飛龍'],[45313,'虎男']
 ];
 const base=[
  [72,8,7],[66,10,8],[58,7,10],[108,8,5],[84,9,7],[45,6,12],[56,8,11],[50,9,10],[86,11,8],[120,11,5],
  [94,14,9],[138,15,6],[109,16,11],[118,18,10],[145,13,7],[54,7,18],[96,9,6],[127,19,10],[102,12,8],[88,13,9],
  [80,11,11],[112,15,9],[60,8,13],[116,18,8],[68,14,15],[63,12,14],[131,12,6],[125,10,7],[165,14,5],[142,15,6],
  [110,12,9],[77,12,14],[65,14,13],[76,13,9],[85,18,10],[152,16,6],[70,10,14],[139,19,7],[78,11,8],[220,23,13],[92,14,11]
 ];
 const growth=[
  [10,2,2],[9,3,2],[7,2,3],[16,2,1],[12,2,2],[6,1,4],[8,2,3],[7,3,3],[11,3,2],[17,3,1],
  [12,4,2],[19,4,1],[13,4,3],[14,5,2],[20,3,1],[7,1,5],[14,2,1],[16,5,2],[13,3,2],[11,4,2],
  [10,3,3],[14,4,2],[8,2,4],[15,5,1],[8,4,4],[7,3,4],[18,3,1],[17,2,2],[22,3,1],[18,4,1],
  [12,3,2],[9,3,4],[8,4,3],[10,4,2],[10,5,2],[20,4,1],[9,2,4],[18,5,1],[10,3,2],[18,5,2],[11,4,3]
 ];
 const maxLevel=50,maxXp=12250,deathCooldownMs=10*60*1000;
 const remainingCooldown=profile=>Math.max(0,(profile?.cooldownUntil||0)-Date.now());
 const normalize=name=>String(name||'').replace(/\s+/g,'');
 const byKey=new Map(),byNpc=new Map(),byName=new Map();
 for(const [index,[npcId,name]] of pets.entries()){
  const id=1000000+npcId,key='etcitem:'+id;
  const pet={id,key,npcId,name,aptitude:50,base:base[index],growth:growth[index]};
  byKey.set(key,pet);byNpc.set(npcId,pet);byName.set(normalize(name),pet);
  addItem(pet,name+'寵物項圈');
  pet.variants=Array.from({length:100},(_,index)=>{
   const aptitude=index+1,id=5000000+npcId*100+index,key='etcitem:'+id;
   const variant={...pet,id,key,aptitude,registrationKey:pet.key};
   byKey.set(key,variant);
   addItem(variant,name+'寵物項圈（資質 '+aptitude+'）');
   return variant;
  });
 }
 function addItem({id,key},name){
  INTERFACE_CATALOG.items.push({id,kind:'etcitem',name,type:'petcollar',
   icon:'assets/interface/client-icons/487.png',weight:0,sourceRules:{trade:1}});
  ITEM_USE_RULES.definitions[key]={handler:'0',useType:'petcollar',stackable:true,minLevel:0,maxLevel:0,bless:1};
 }
 function eligiblePet(spawn){
  if(!spawn?.npc||spawn.npc.kind!=='L1Monster'||spawn.resident||spawn.ally||spawn.bot||spawn.boss||spawn.quest||spawn.decoration||/BOSS/i.test(spawn.npc.name))return null;
  return byNpc.get(spawn.npcId)||byName.get(normalize(spawn.npc.name))||null;
 }
 function drop(spawn){
  const pet=eligiblePet(spawn);
  return pet?[{id:pet.id,min:1,max:1,chance:500,fixedRate:true}]:[];
 }
 function rollItem(id,rng=Math.random){
  const pet=byKey.get('etcitem:'+id);
  return pet?.variants?.[Math.min(99,Math.floor(rng()*100))]?.id??id;
 }
 // 舊寵物沿用 NPC 編號。新個體使用負數，末五位為物種編號。
 const species=id=>id<0?-id%100000:id;
 const template=id=>byNpc.get(species(id));
 function profiles(records){
  const valid={};
  for(const [id,record] of Object.entries(records||{})){
   if(!Number.isSafeInteger(+id)||!template(+id))continue;
   if(record?.absorbed){valid[id]={absorbed:true};continue;}
   if(!Number.isInteger(record?.aptitude)||record.aptitude<1||record.aptitude>100||
    !Number.isInteger(record.xp)||record.xp<0)continue;
   const {cooldownUntil}=record;
   valid[id]={aptitude:record.aptitude,xp:Math.min(maxXp,record.xp),
    ...(Number.isSafeInteger(cooldownUntil)&&cooldownUntil>0?{cooldownUntil}:{})};
  }
  return valid;
 }
 function calculateStats(pet,record={aptitude:50,xp:0},id=record.id??pet.npcId??pet.id){
  const {aptitude,xp}=record;
  const level=Math.min(maxLevel,Math.floor((1+Math.sqrt(1+4*xp/5))/2));
  const multiplier=150+aptitude;
  // 個體編號與升級次數決定固定亂數序列。重登、離線補級及吸收資質都沿用原分配。
  let seed=2166136261;
  for(const ch of String(id))seed=Math.imul(seed^ch.charCodeAt(0),16777619);
  const scale=value=>Math.floor(value*multiplier/200);
  function bonuses(at){
   const steps=at-1;
   let extraAttack=0;
   for(let i=1;i<=steps;i++){
    let x=seed+Math.imul(i,0x9e3779b9);
    x=Math.imul(x^(x>>>16),0x7feb352d);
    x=Math.imul(x^(x>>>15),0x846ca68b);
    extraAttack+=x>>>31;
   }
   const fixed=steps*(pet.shop?2:1);
   // 商城寵物達到 5、10、…、50 級時固定加成，不受資質倍率影響。
   const bonus=pet.shop?3*Math.floor(at/5):0;
   return [scale(pet.growth[0]*steps),scale(fixed+extraAttack)+bonus,scale(fixed+steps-extraAttack)+bonus];
  }
  const [hp,attack,hit]=bonuses(level);
  const [maxHp,physicalAttack,accuracy]=pet.base.map((amount,index)=>amount+[hp,attack,hit][index]);
  return {aptitude,level,hp,attack,hit,maxHp,physicalAttack,accuracy,criticalRate:pet.shop?8:5,multiplier:multiplier/200,
   progress:xp-5*level*(level-1),required:level===maxLevel?0:10*level,
   next:level===maxLevel?null:bonuses(level+1).map((value,index)=>value-[hp,attack,hit][index])};
 }
 return {species,template,byKey,byNpc,eligiblePet,drop,rollItem,profiles,calculateStats,deathCooldownMs,remainingCooldown,stats:(id,record)=>calculateStats(template(id),record,id),maxXp};
})();window.MonsterPetCollars=MonsterPetCollars;
