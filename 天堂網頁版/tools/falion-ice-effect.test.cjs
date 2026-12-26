const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,'data',f),'utf8');
test('法利昂娃娃施放水龍高壓水柱時播放冰晶特效，召喚時先載入圖片',()=>{
 const played=[],loaded=[];let tick;
 const g={NPC_EFFECT_DATA:{},gameFlowState:'playing',job:'騎士',activeCharacterId:'a',movementTime:()=>5,schedule(){},setInterval:f=>{tick=f;},Image:function(){Object.defineProperty(this,'src',{set:v=>loaded.push(v)});},
  TdjSystems:{dolls:{active:80514}},IslandMonsters:{playEffect:(...a)=>played.push(a)},gameCatalogData:{dolls:[{id:80514,effects:['8%機率施放水龍高壓水柱']}]}};
 g.window=g;vm.createContext(g);vm.runInContext(read('falion-ice-effect.js'),g);vm.runInContext('Math.random=()=>0',g);vm.runInContext(read('doll-effects.js'),g);
 tick();tick();assert.deepEqual(loaded,['assets/skill-effects/falion-ice-burst-v1.webp']);
 assert.equal(g.DollEffects.onHit({x:3,y:4}),40);assert.deepEqual(played,[[990930,3,4,5]]);
 const frames=g.NPC_EFFECT_DATA[990930].directions['d0/idle'];assert.equal(frames.length,24);
 assert.ok(fs.existsSync(path.join(root,'assets/skill-effects',path.basename(frames[0][0]))));
 assert.ok(frames.every(f=>f[6]+f[3]<=2016&&f[7]+f[4]<=1056));
 assert.match(fs.readFileSync(path.join(root,'index.html'),'utf8'),/npc-effect-data\.js[^]*falion-ice-effect\.js/);
});
