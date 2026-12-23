const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=name=>fs.readFileSync(__dirname+'/../data/'+name+'.js','utf8');
const source=read('assist-system'),db=read('db-native-catalog');
const definitions={};
for(const id of [40010,40011,40012,40013]){
 const key='etcitem:'+id,start=db.indexOf('"'+key+'":{"handler"')+key.length+3;
 definitions[key]=JSON.parse(db.slice(start,db.indexOf('}',start)+1));
}
const pet=(hp,max)=>({hp,x:1,y:1,spawn:{mapId:0,npc:{hp:max}}});
const a=pet(40,100),b=pet(60,300),c=pet(70,100);
let gold=1000,healed,blocked=false;
const state={petHeal:true,petSpell:1,petHealHp:70,petDrink:true,petBottle:40010,petDrinkHp:70,petGreen:true};
const ctx={state,window:{},worldX:0,worldY:0,ITEM_USE_RULES:{definitions},
 Summons:{battlePets:[a,b,c]},IslandCombat:{clearShot:()=>true},IslandMonsters:{playEffect(){}},
 playerSkillData:{skills:{1:{range:10}}},PlayerSkills:{knows:()=>true,cast(id,{petTarget}){healed=petTarget;healed.hp=210;return true;}},
 OwnedInventory:{get snapshot(){return [{key:'etcitem:40308',count:gold}]},applyChange(rows){if(blocked)return false;gold=rows[0]?.count||0;return true;}}};
vm.runInNewContext([read('native-npc-dialog-data'),read('island-npc-service-data'),
 source.slice(source.indexOf(' const SHOP='),source.indexOf(' const ARROW_RESTOCK_AT')),
 source.slice(source.indexOf(' function petPrice('),source.indexOf(' function autoPet('))].join('\n;'),ctx);
assert.equal(ctx.careForPets(100,false),true);
assert.equal(healed,b);
assert.equal(gold,1000-37-600);
assert.ok(a.hp>=50&&a.hp<=60);
assert.equal(c.hp,70);
for(const m of [a,b,c])assert.equal(m.petHasteUntil,300100);
ctx.careForPets(500,true);
assert.equal(gold,363);
const old=a.hp;
blocked=true;ctx.careForPets(1100,true);
assert.equal(a.hp,old);
blocked=false;gold=36;ctx.careForPets(1200,true);
assert.equal(a.hp,old);
gold=37;ctx.careForPets(1300,true);
assert.equal(gold,0);
assert.ok(a.hp>old);
a.hp=0;gold=400;ctx.careForPets(300100,true);
assert.equal(gold,0);
assert.equal(a.hp,0);
assert.equal(a.petHasteUntil,300100);
assert.equal(b.petHasteUntil,600100);
assert.equal(c.petHasteUntil,600100);
console.log('Pet care checks passed');
const spirit=pet(30,200),mage=pet(20,100),far=pet(1,100),away=pet(1,100);
far.x=20;away.spawn.mapId=4;
const allies=[['elemental',spirit],['summon',mage],['summon',far],['elemental',away],['shadow',pet(1,100)],['tame',pet(0,100)]].map(([kind,mob])=>({kind,mob}));
const getter=read('summons').match(/get healingSummons\(\).*?;\}/)[0];
ctx.Summons.healingSummons=vm.runInNewContext('({'+getter+'}).healingSummons',{allies});
ctx.playerSkillData.skills[19]={range:10};
let used;
ctx.PlayerSkills.cast=(id,{petTarget})=>{used=id;healed=petTarget;return true};
Object.assign(state,{summonHeal:true,summonHealHp:70,summonSpell:19,petHeal:false});
assert.ok(ctx.careForPets(300101,false));assert.equal(healed,spirit);assert.equal(used,19);
assert.equal(spirit.petHasteUntil,undefined);
spirit.hp=140;
assert.ok(ctx.careForPets(300102,false));assert.equal(healed,mage);
mage.hp=70;
assert.equal(ctx.careForPets(300103,false),false);
state.petHeal=true;b.hp=30;mage.hp=20;
assert.ok(ctx.careForPets(300104,false));assert.equal(healed,b);assert.equal(used,1);
mage.hp=5;
assert.ok(ctx.careForPets(300105,false));assert.equal(healed,mage);
assert.equal(ctx.careForPets(300106,true),false);
ctx.PlayerSkills.knows=id=>id===1;
assert.ok(ctx.careForPets(300107,false));assert.equal(healed,b);
console.log('Summon healing checks passed');
{
 // 召喚物喝綠水與寵物開關各自獨立，只照顧同地圖且存活的召喚物。
 for(const key of Object.keys(state))state[key]=false;
 const now=900000,elemental=pet(50,100),zombie=pet(50,100),dead=pet(0,100),other=pet(50,100),own=pet(50,100);
 other.spawn.mapId=4;ctx.Summons.battlePets=[own];ctx.Summons.healingSummons=[elemental,zombie,dead,other];
 gold=1000;ctx.careForPets(now,true);assert.equal(gold,1000);
 state.summonGreen=true;ctx.careForPets(now,true);assert.equal(gold,600);
 assert.deepEqual([elemental,zombie,dead,other,own].map(m=>m.petHasteUntil),[now+300000,now+300000,undefined,undefined,undefined]);
 ctx.careForPets(now+299999,true);assert.equal(gold,600);
 gold=300;ctx.careForPets(now+300000,true);assert.equal(gold,100);assert.equal(zombie.petHasteUntil,now+300000);
 state.summonGreen=false;state.petGreen=true;gold=200;ctx.careForPets(now,true);assert.equal(gold,0);assert.equal(own.petHasteUntil,now+300000);
}
