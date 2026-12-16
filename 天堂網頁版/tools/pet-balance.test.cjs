const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function load(){
 const c={location:{},INTERFACE_CATALOG:{items:[]},ITEM_USE_RULES:{definitions:{}}};c.window=c;
 for(const name of ['monster-pet-collars','mythic-pets','native-combat-rules'])
  vm.runInNewContext(fs.readFileSync(__dirname+'/../data/'+name+'.js','utf8'),c);
 return c;
}
test('每級固定加一及隨機二選一，重登、離線補級、吸收資質保留同一序列',()=>{
 const c=load(),reload=load();
 for(const [key,ids] of [['MonsterPetCollars',[45034,-145034,-245034]],['MythicPets',[980805,1000005,1000015]]]){
  const sequences=new Set();
  for(const id of ids){
   const api=c[key],pet=api.template(id);
   let prev,seq='';
   for(let lv=1;lv<=50;lv++){
    const xp=5*lv*(lv-1),s=api.stats(id,{xp,aptitude:50});
    if(prev){
     assert.deepEqual([s.hp-prev.hp,s.attack-prev.attack,s.hit-prev.hit],Array.from(prev.next));
     assert.deepEqual([s.attack-prev.attack,s.hit-prev.hit].sort(),[1,2]);
     seq+=s.attack-prev.attack;
    }
    const high=reload[key].stats(id,{xp,aptitude:79});
    assert.equal(high.attack,Math.floor(s.attack*229/200));
    assert.equal(high.hit,Math.floor(s.hit*229/200));
    assert.equal(high.maxHp,pet.base[0]+Math.floor(pet.growth[0]*(lv-1)*229/200));
    if(lv===26&&id===980805)console.log(pet.name,high.physicalAttack,high.accuracy,high.maxHp);
    prev=s;
   }
   assert.equal(prev.next,null);sequences.add(seq);
  }
  assert.equal(sequences.size,ids.length);
 }
});
test('寵物普攻 5% 暴擊 1.5 倍，一般怪物維持 15% 兩倍',()=>{
 const {physical}=load().NativeCombatRules;
 for(const pet of [true,false]){
  let crit=0;
  for(let i=0;i<100;i++){
   const rolls=pet?[.9,i/100]:[.9,0,i/100];
   const result=physical(pet?{petAttack:71,petAccuracy:60}:{level:30,str:10},{ac:10},()=>rolls.shift());
   assert.ok(result.hit);
   if(result.critical)crit++;
   assert.equal(result.damage,pet?(i<5?106:71):(i<15?36:18));
  }
  assert.equal(crit,pet?5:15);
 }
});

