const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
const src=read('summons'),c={allies:[],corpses:[],worldX:0,worldY:0,dist:()=>0,capacity:()=>({summonSlots:5}),room:()=>12,now:()=>0,IslandMonsters:{},activeCharacterLevel:50};
c.window=c;
vm.runInNewContext(src.slice(src.indexOf(' function protectedBoss('),src.indexOf('\n }',src.indexOf(' function growPets(mob)'))+3),c);
const mob=(name,boss)=>({x:1,y:1,hp:30,spawn:{npcId:1,boss,npc:{name,level:1,raw:{tamable:true}}}});
for(const enemy of [mob('首領',true),mob('BOSS',false)]){
 c.IslandMonsters.target=enemy;
 assert.match(c.prepare('tame',{}),/BOSS/);
 assert.equal(enemy.hp,30);
 c.killed(enemy);
 assert.equal(typeof c.prepare('zombie',{}),'string');
}
const normal=mob('一般怪物',false);
c.IslandMonsters.target=normal;
assert.equal(typeof c.prepare('tame',{}),'function');
c.killed(normal);c.killed(mob('首領',true));
assert.equal(c.corpses.length,1);
assert.equal(typeof c.prepare('zombie',{}),'function');
const dead=mob('首領',true);dead.hp=0;dead.fp={partyOwner:'me'};
Object.assign(c,{activeCharacterId:'me',NpcSocial:{party:[dead]},gameFlowState:'playing',CharacterActions:{skillBlocked:()=>false},TransformCards:{canCast:true},movementTime:()=>10,document:{querySelector:()=>({})},IslandCombat:{clearShot:()=>true}});
vm.runInNewContext(read('skill-utilities'),c);
for(const id of [61,75,165])assert.equal(c.SkillUtilities.cast(id,{}, {pay(){assert.fail()}}),false);
assert.equal(dead.hp,0);
