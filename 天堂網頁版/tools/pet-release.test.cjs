const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=name=>fs.readFileSync(__dirname+'/../data/'+name+'.js','utf8');
test('同種寵物放生需確認，取消、出戰或存檔失敗均保留',async()=>{
 let prompt='',allow=false,save=false;
 const buttons=[];
 function el(tag,cls,text){
  const node={style:{},append(){},prepend(){},setAttribute(){},replaceChildren(){},querySelectorAll:()=>[],addEventListener(){},showModal(){this.open=true}};
  if(text==='放生')buttons.push(node);
  return node;
 }
 const ctx={gameFlowState:'playing',activeCharacterId:'a',game:el(),uiElement:el,setInterval(){},toast(){},
  confirm(msg){prompt=msg;return allow},playing:()=>true,state:{petActives:[],pets:{1:{aptitude:79},'-100001':{aptitude:79}}},
  commitPetState(next){if(save)ctx.state=next;return save},
  AssistSystem:{snapshot:{petTeam:[]}},AccountCollections:{reserved:()=>false},
  MythicPets:{portrait:el},MonsterPetCollars:{byNpc:new Map([[1,{}]]),template:()=>({id:1,name:'聖獅'}),species:()=>1,canPromote:()=>false,canSacrifice:()=>false,stats:()=>({level:9,aptitude:79,multiplier:1})},
  Summons:{registeredPet:id=>!ctx.state.pets[id].absorbed,activePetIds:()=>[],shopPets:[],petCooldown:()=>0},
  TdjSystems:{petIds:[1,-100001],petProfile:id=>ctx.state.pets[id]}};
 ctx.window=ctx;vm.createContext(ctx);
 const tdj=read('tdj-systems');
 vm.runInContext(tdj.slice(tdj.indexOf('  function releasePet('),tdj.indexOf('  function absorbPet(')),ctx);
 ctx.TdjSystems.releasePet=ctx.releasePet;
 vm.runInContext(read('pet-collection'),ctx);ctx.PetCollection.open();
 await buttons[1].onclick();assert.match(prompt,/聖獅[\s\S]*Lv.9.*79/);assert.equal(buttons.length,2);
 allow=true;prompt='';ctx.AssistSystem.snapshot.petTeam=[-100001];await buttons[1].onclick();assert.equal(prompt,'');
 ctx.AssistSystem.snapshot.petTeam=[];await buttons[1].onclick();assert.ok(ctx.Summons.registeredPet(-100001));
 save=true;await buttons.at(-1).onclick();assert.equal(ctx.Summons.registeredPet(-100001),false);assert.ok(ctx.Summons.registeredPet(1));
});
