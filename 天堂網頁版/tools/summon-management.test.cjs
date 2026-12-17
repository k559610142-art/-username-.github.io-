const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
test('召喚物管理：指令、取消、存檔失敗、單隻與全部解除不影響寵物',()=>{
 const src=read('summons'),part=(start,end)=>src.slice(src.indexOf(start),src.indexOf(end,src.indexOf(start)));
 const list=['summon','elemental','tame','zombie','hatchling','collar','shopPet','shadow'].map(kind=>({
  kind,until:kind==='zombie'?Infinity:61000,mob:{x:4,y:0,hp:30,spawn:{npc:{hp:60,name:kind}}}
 }));
 let confirmed=false,save=false,paused=false,moves=0,hit,damage=0;
 const removed=[],buttons=[];
 function el(tag,cls,text){
  const node={style:{},text,append(){},replaceChildren(){},addEventListener(){},setAttribute(){},showModal(){this.open=true;}};
  if(tag==='button')buttons.push(node);
  return node;
 }
 const c={gameFlowState:'playing',owner:'a',activeCharacterId:'a',allies:list,worldX:0,worldY:0,game:el(),
  uiElement:el,setInterval(){},movementTime:()=>1000,now:()=>1000,confirm:()=>confirmed,
  AssistSystem:{pauseSummons(){return paused=save;}},IslandCombat:{clearShot:()=>true},
  IslandMonsters:{removeAlly:m=>removed.push(m),playEffect(){},target:{x:5,y:0,hp:100,spawn:{npc:{ac:0}}},damage(){damage++;}},
  NativeCombatRules:{physical:()=>({hit:true,damage:1})},setTimeout(fn){hit=fn},dist:(x,y,a,b)=>Math.max(Math.abs(x-a),Math.abs(y-b))};
 c.window=c;vm.createContext(c);
 vm.runInContext(part(' const managedKinds',' function release(')+part(' function enemyFor(',' // ---- monsters fighting back')+';window.Summons={managed,command};',c);
 vm.runInContext(read('pet-collection'),c);
 c.PetCollection.openSummons();
 const click=text=>buttons.filter(b=>b.text===text).at(-1).onclick();
 const m=list[0].mob,step=()=>{moves++;return true};
 assert.equal(c.managed().length,5);
 click('全部待命');c.update(m,1000,step);assert.equal(moves,0);assert.equal(hit,undefined);
 click('全部跟隨');c.update(m,1000,step);assert.equal(moves,1);assert.equal(hit,undefined);
 click('全部攻擊');c.update(m,1000,step);click('全部待命');hit();assert.equal(damage,0);
 click('全部攻擊');c.update(m,3000,step);hit();assert.equal(damage,1);
 click('全部解除召喚');assert.equal(c.managed().length,5);
 confirmed=true;click('全部解除召喚');assert.equal(removed.length,0);assert.equal(c.managed().length,5);
 save=true;click('解除召喚');assert.equal(c.managed().length,4);assert.equal(paused,true);
 click('全部解除召喚');assert.equal(removed.length,5);assert.equal(c.managed().length,0);
 assert.deepEqual(c.allies.map(a=>a.kind),['collar','shopPet','shadow']);
});