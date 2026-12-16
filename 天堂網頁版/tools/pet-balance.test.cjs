const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function load(){
 const c={location:{},INTERFACE_CATALOG:{items:[]},ITEM_USE_RULES:{definitions:{}}};c.window=c;
 for(const name of ['monster-pet-collars','mythic-pets','native-combat-rules'])
  vm.runInNewContext(fs.readFileSync(__dirname+'/../data/'+name+'.js','utf8'),c);
 return c;
}
test('商城與一般寵物各自固定成長及隨機二選一，重登、離線補級、吸收資質保留同一序列',()=>{
 const c=load(),reload=load();
 for(const [key,ids] of [['MonsterPetCollars',[45034,-145034,-245034]],['MythicPets',[980805,1000005,1000015]]]){
  const sequences=new Set();
  for(const id of ids){
   const api=c[key],pet=api.template(id),shop=key==='MythicPets';
   let prev,seq='';
   for(let lv=1;lv<=50;lv++){
    const xp=5*lv*(lv-1),s=api.stats(id,{xp,aptitude:50});
    const bonus=shop?3*Math.floor(lv/5):0;
    assert.equal(s.criticalRate,shop?8:5);
    if(prev){
     const fixed=shop?2+(lv%5===0?3:0):1;
     assert.deepEqual([s.hp-prev.hp,s.attack-prev.attack,s.hit-prev.hit],Array.from(prev.next));
     assert.deepEqual([s.attack-prev.attack,s.hit-prev.hit].sort(),[fixed,fixed+1]);
     seq+=s.attack-prev.attack;
    }
    const high=reload[key].stats(id,{xp,aptitude:79});
    assert.equal(high.attack,Math.floor((s.attack-bonus)*229/200)+bonus);
    assert.equal(high.hit,Math.floor((s.hit-bonus)*229/200)+bonus);
    assert.equal(high.maxHp,pet.base[0]+Math.floor(pet.growth[0]*(lv-1)*229/200));
    if(lv===26&&id===980805)console.log(pet.name,high.physicalAttack,high.accuracy,high.maxHp);
    prev=s;
   }
   assert.equal(prev.next,null);sequences.add(seq);
  }
  assert.equal(sequences.size,ids.length);
 }
});
test('一般寵物 5%、商城 8% 暴擊 1.5 倍，一般怪物維持 15% 兩倍',()=>{
 const {physical}=load().NativeCombatRules;
 for(const rate of [5,8,15]){
  const pet=rate!==15;
  let crit=0;
  for(let i=0;i<100;i++){
   const rolls=pet?[.9,i/100]:[.9,0,i/100];
   const result=physical(pet?{petAttack:71,petAccuracy:60,petCriticalRate:rate}:{level:30,str:10},{ac:10},()=>rolls.shift());
   assert.ok(result.hit);
   if(result.critical)crit++;
   assert.equal(result.damage,pet?(i<rate?106:71):(i<15?36:18));
  }
  assert.equal(crit,rate);
 }
});

