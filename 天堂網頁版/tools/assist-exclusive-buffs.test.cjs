const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm'),path=require('path');
const read=f=>fs.readFileSync(path.join(__dirname,'../data',f+'.js'),'utf8'),cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i,j);};
const buffs=read('class-buffs'),assist=read('assist-system');
function start(initial){
 const g={toasts:[],renders:0,saveOk:true,Number};g.window=g;g.toast=t=>g.toasts.push(t);vm.createContext(g);
 vm.runInContext(cut(buffs,' const elfBuffGroups','\n function clearExclusiveElfBuffs')+';const ClassBuffs={exclusiveWith};const playerSkillData={skills:Object.fromEntries([12,48,148,149,150,151,155,156,159,163,166,168,185,190,195].map(id=>[id,{name:"技"+id}]))};function render(){renders++;}'
  +'function validate(v){const s={};'+cut(assist,'  s.buffs=Array.isArray(v.buffs)','\n  for(const k of ')+'\nreturn s;}'
  +'let state=validate({buffs:'+JSON.stringify(initial)+'});function save(n){if(!saveOk)return false;state=validate({...state,...n});return true;}'
  +cut(assist,' function pickBuff(','\n function switcher(')+';globalThis.pick=pickBuff;globalThis.list=()=>[...state.buffs];',g);
 return g;
}
const list=g=>Array.from(g.list());
test('舊設定同組勾選多個時只留最後一個，可疊加的技能都保留',()=>{
 assert.deepEqual(list(start([148,163,12,48,151,159,168,150,155,185,195])),[163,12,48,159,168,155,195]);
 assert.deepEqual(list(start([163,148])),[148]);
});
test('勾選新的會取消同組舊的並提示；存檔失敗不變；取消勾選不影響其他',()=>{
 const g=start([148,48]);assert.equal(g.pick(166,true),true);assert.deepEqual(list(g),[48,166]);assert.match(g.toasts[0],/技166.*技148/);assert.equal(g.renders,1);
 g.pick(12,true);assert.deepEqual(list(g),[48,166,12]);assert.equal(g.toasts.length,1);
 g.saveOk=false;assert.equal(g.pick(148,true),false);assert.deepEqual(list(g),[48,166,12]);assert.equal(g.toasts.length,1);g.saveOk=true;
 g.pick(166,false);assert.deepEqual(list(g),[48,12]);
});
