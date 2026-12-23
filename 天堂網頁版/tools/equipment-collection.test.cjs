const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=n=>fs.readFileSync(path.join(__dirname,'../data',n),'utf8'),plain=x=>JSON.parse(JSON.stringify(x));
function fixture(){
  const gear=[['weapon',1,'dagger'],['armor',20001,'helmet'],['armor',20090,'armor'],['armor',20012,'helmet'],['armor',20111,'armor'],['armor',20278,'ring'],['armor',20277,'ring'],['armor',20250,'necklace'],['armor',20383,'helm'],['etcitem',40010,'potion']].map(([kind,id,type])=>({kind,id,type,name:kind+id,allowed:['騎士'],bonuses:{},mode:'unarmed',damage:[1,1],ac:0}));
  let fail=false,saved=null;
  const c={CreationRules:{canEquip:()=>true},PlayerProgression:{experienceCurveVersion:2},OilParasolRules:{weaponKey:'weapon:990301'},INTERFACE_CATALOG:{items:gear},ITEM_USE_RULES:{maxSizeExclusive:181,definitions:Object.fromEntries(gear.map(i=>[i.kind+':'+i.id,{stackable:false,minLevel:0,handler:'none'}])),handlers:{}},activeCharacterId:'hero',activeCharacterLevel:10,activeCharacterName:'勇者',gameFlowState:'playing',job:'騎士',potions:0,worldX:1,worldY:2,hp:100,mp:50,maxHp:100,maxMp:50,playerAttributes:{str:16,dex:14,con:16,wis:11,int:11,cha:9},playerGearRecovery:{},PlayerRangedRules:{meleeHitBonus:()=>0,hitBonus:()=>0,dexBonus:()=>({damage:0})},setInterval(){},toast(){},stats(){},DBGameRules:{syncVitals(){},damageBonus:()=>0,automaticSkills:(r,l,s)=>s},CharacterActions:{available:{weapons:['unarmed']},weapon:'unarmed',dead:false,reset(mode){this.weapon=mode}},document:{querySelector:()=>({})}};
  c.window=c;vm.createContext(c);vm.runInContext(read('owned-inventory.js'),c);vm.runInContext(read('equipment-sets.js')+';this.sets=EquipmentSets;',c);vm.runInContext(read('player-class-stats.js')+';this.profile=PlayerClassStats;',c);
  c.GameEntry={saveActive(){if(fail)return false;saved={inventory:plain(c.OwnedInventory.snapshot),collection:plain(c.OwnedInventory.collection)};return true;}};
  const row=(id,key,slot=null)=>({uid:id,key,count:1,slot});
  return {c,api:c.OwnedInventory,row,get saved(){return saved},set fail(v){fail=v}};
}
test('加入圖鑑消耗指定未穿戴道具，只開啟對應類型與編號',()=>{
  const f=fixture(),rows=[f.row('a','weapon:1'),{...f.row('b','weapon:1'),enchant:5},f.row('helm','armor:20001','helm')];f.api.activate(rows);
  assert(f.api.collect('a'));assert(f.api.hasCollection('weapon:1'));assert(!f.api.hasCollection('armor:1'));
  assert.deepEqual(plain(f.api.snapshot),rows.slice(1));assert.deepEqual(f.saved.collection,['weapon:1']);
  assert.equal(f.api.collect('b'),false);assert.equal(f.api.snapshot.length,2);
});
test('不接受穿戴中、非裝備、不存在的道具；儲存失敗不扣道具也不開圖',()=>{
  const f=fixture(),rows=[f.row('w','weapon:1','weapon'),f.row('p','etcitem:40010'),f.row('h','armor:20001')];f.api.activate(rows);
  for(const uid of ['w','p','missing'])assert.equal(f.api.collect(uid),false);
  f.fail=true;assert.equal(f.api.collect('h'),false);assert.deepEqual(plain(f.api.snapshot),rows);assert.deepEqual(plain(f.api.collection),[]);
});
test('開圖隨角色保存，重新載入保留，切換角色與登出不沿用',()=>{
  const f=fixture();f.api.activate([f.row('a','weapon:1')]);assert(f.api.collect('a'));const saved=f.saved;
  f.api.deactivate();assert(!f.api.hasCollection('weapon:1'));f.api.activate(saved.inventory,[],undefined,saved.collection);assert(f.api.hasCollection('weapon:1'));
  f.c.activeCharacterId='other';f.api.activate([]);assert(!f.api.hasCollection('weapon:1'));
});
test('停用冒險者配對後仍保留收藏，不再增加回血',()=>{
  const f=fixture(),rows=[f.row('w','weapon:1'),f.row('h','armor:20001'),f.row('a','armor:20090')];f.api.activate(rows);
  assert.equal(f.c.profile.read().gearHp,0);assert(f.api.collect('w'));assert(f.api.collect('h'));assert.equal(f.c.profile.read().gearHp,0);
  assert(f.api.collect('a'));assert.equal(f.api.items.length,0);assert.equal(f.c.profile.read().gearHp,0);assert(f.api.hasCollection('armor:20090'));assert(!f.c.sets.read([]).active.includes('冒險者配對'));
});
test('普通套裝仍可穿戴啟動，圖鑑全開且同時穿戴不重複加成',()=>{
  const f=fixture(),rows=[f.row('h','armor:20012','helm'),f.row('a','armor:20111','armor')];f.api.activate(rows);
  assert.equal(f.c.sets.read(f.api.items).mp,50);f.api.activate(rows,[],undefined,['armor:20012','armor:20111']);assert.equal(f.c.sets.read(f.api.items).mp,50);
  f.api.activate([],[],undefined,['armor:20012','armor:20111']);assert.equal(f.c.sets.read([]).mp,50);
});
test('角色存檔一次保存道具與圖鑑，重登呼叫會帶回收藏欄位',()=>{
  const f=fixture();f.api.activate([f.row('a','weapon:1')]);assert(f.api.collect('a'));
  Object.assign(f.c,{entryLoggedIn:true,entryAccount:'test',entryCharacters:[{id:'hero',name:'勇者'},null,null,null],CharacterStore:{save(account,characters){return plain(characters)}}});
  const source=read('entry-flow.js'),start=source.indexOf('function saveActiveCharacter('),end=source.indexOf('\n',start);
  vm.runInContext(source.slice(start,end)+';this.saveCharacter=saveActiveCharacter;',f.c);
  assert(f.c.saveCharacter());assert.deepEqual(f.c.entryCharacters[0].collection,['weapon:1']);assert.deepEqual(f.c.entryCharacters[0].inventory,[]);
  assert.match(source,/OwnedInventory\.activate\(inventory,storage,c\.skills,c\.collection\)/);
});

test('圖鑑按鈕消耗道具後立即從未開圖變為已開圖，不能重複投入',()=>{
  const f=fixture();f.api.activate([f.row('a','weapon:1')]);
  function node(tag='div',className='',text=''){
    const e={tagName:tag.toUpperCase(),className,textContent:text,children:[],isConnected:true,style:{},value:'',append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children},setAttribute(k,v){this[k]=v}};
    e.classList={add(...names){e.className+=' '+names.join(' ')},toggle(name,on){const names=new Set(e.className.split(' ').filter(Boolean));if(on)names.add(name);else names.delete(name);e.className=[...names].join(' ')}};
    return e;
  }
  Object.assign(f.c,{uiElement:node,catalogButton:(text,onclick,cls)=>Object.assign(node('button',cls,text),{onclick}),itemIcon:()=>node('img')});f.c.document.createTextNode=text=>node('text','',text);
  vm.runInContext(read('equipment-collection.js'),f.c);
  const [sidebar,results,cards,detail,search]=Array.from({length:5},()=>node());
  f.c.renderEquipmentCollection(sidebar,results,cards,detail,search,[]);
  assert.equal(cards.children.length,1);
  assert.match(cards.children[0].className,/collection-locked/);
  const button=detail.children.find(n=>n.textContent==='加入圖鑑');assert(button);assert.equal(button.disabled,false);button.onclick();
  assert.match(cards.children[0].className,/collection-unlocked/);assert.equal(f.api.items.length,0);
  assert.equal(detail.children.find(n=>n.textContent==='已加入圖鑑').disabled,true);
  f.c.renderEquipmentCollection(node(),node(),cards,detail,node(),[]);
  assert.equal(cards.children.length,1);
  assert.match(cards.children[0].className,/collection-unlocked/);
});

test('四件單品只在開圖後累計，穿戴不重複，重新登入保留',()=>{
 const f=fixture(),keys=[20278,20277,20250,20383].map(id=>'armor:'+id);
 const rows=keys.map((k,i)=>f.row('a'+i,k));
 const equipped=keys.map((k,i)=>f.row('b'+i,k,['ring1','ring2','necklace','helm'][i]));
 const stats=()=>{const {cha,wis,con}=f.c.profile.read().attributes;return [cha,wis,con];};
 f.api.activate([...rows,...equipped]);
 assert.deepEqual(stats(),[9,11,16]);
 for(const [i,expected] of [[10,11,16],[10,12,16],[10,12,17],[10,12,18]].entries()){
  assert.ok(f.api.collect('a'+i));assert.deepEqual(stats(),expected);
 }
 assert.equal(f.c.sets.label({cha:1}),'魅力 +1');
 f.api.activate([],[],undefined,f.saved.collection);
 assert.deepEqual(stats(),[10,12,18]);
});

test('霸王全套：四件穿戴或開圖皆提供近戰及遠程傷害各 5，兩者同時達成不重複',()=>{
 const {c}=fixture(),set=c.sets.definitions.find(s=>s.name==='霸王全套');
 const worn=set.keys.map(key=>({key,slot:'equipped'}));
 const collected=new Set();
 c.OwnedInventory={hasCollection:key=>collected.has(key),items:worn.slice(0,3)};
 c.ItemProperties={attackModifiers:()=>({damage:0})};
 c.rows=()=>[];
 const bonus=vm.runInContext('('+read('db-game-rules.js').match(/function damageBonus\(ranged\)\{[\s\S]*?\n  \}/)[0]+')',c);
 const check=n=>assert.deepEqual([bonus(false),bonus(true)],[n,n]);
 assert.match(c.sets.label(set.bonus),/遠程傷害 \+5/);
 check(0);
 c.OwnedInventory.items=worn;check(5);
 set.keys.forEach(key=>collected.add(key));check(5);
 c.OwnedInventory.items=[];check(5);
});

test('雲端開圖須經伺服器核准，失敗不扣件',async()=>{
 const f=fixture();f.api.activate([f.row('a','weapon:1')]);
 const calls=[];
 f.c.TmCloud={signedIn:true,collectEquipment:async(...args)=>{calls.push(args);return false}};
 assert.equal(await f.api.collect('a'),false);
 assert.deepEqual(calls,[['a','weapon:1']]);assert.equal(f.api.items.length,1);assert.equal(f.api.hasCollection('weapon:1'),false);
});

test('單品圖鑑只列可取得、持有或已開圖的裝備，排除打洞器，開圖不加能力',()=>{
 const f=fixture(),gear=f.c.INTERFACE_CATALOG.items;
 for(const [id,extra] of [[29001,{drillRate:5}],[70220],[70221],[29002]])gear.push({...gear[1],id,name:'armor'+id,...extra});
 for(const item of gear)f.c.ITEM_USE_RULES.definitions[item.kind+':'+item.id]??={stackable:false,minLevel:0,handler:'none'};
 Object.assign(f.c,{islandMonsterSpawns:[],islandNpcServiceData:{shop:[[1],[70220],[29001]]},LEVEL_QUESTS:[],
  FakePlayers:{stallItemIds:[20012]},ItemEffects:{elementInfo:()=>null,nextEarringId:id=>id===70220?70221:null}});
 f.c.CreationRules.jobs=[];
 Object.assign(f.c.DBGameRules,{craftRecipes:()=>[{materials:'1',new_item:20111,residue_item:29002}],rows:()=>[]});
 f.api.activate([]);
 const node=(tag='div',className='',text='')=>({className,textContent:text,children:[],style:{},value:'',isConnected:true,append(...c){this.children.push(...c)},replaceChildren(...c){this.children=c},setAttribute(){},classList:{add(){},toggle(){}}});
 Object.assign(f.c,{uiElement:node,catalogButton:(text,onclick,cls)=>Object.assign(node('button',cls,text),{onclick}),itemIcon:()=>node('img')});f.c.document.createTextNode=text=>node('text','',text);
 vm.runInContext(read('equipment-collection.js'),f.c);
 const tabs=()=>{const sidebar=node(),detail=node();f.c.renderEquipmentCollection(sidebar,node(),node(),detail,node(),[]);assert(detail.children.some(n=>n.textContent==='單品開圖不增加能力。'));return sidebar.children.map(b=>b.textContent).slice(0,3);};
 // 防具：耳環兩階、攤位、製作成品、失敗殘留物；沒有來源的裝備與打洞器不列。
 assert.deepEqual(tabs(),['武器區（1）','防具區（5）','套裝配對（22）']);
 const before=plain(f.c.profile.read());
 f.api.activate([f.row('old','armor:20001')],[],undefined,['weapon:1','armor:20090']);
 assert.deepEqual(plain(f.c.profile.read()),before);
 assert.deepEqual(tabs(),['武器區（1）','防具區（7）','套裝配對（22）']);
});

test('伺服器未安裝開圖函式時改用本機開圖，等待期間變更的道具不誤扣',async()=>{
 const f=fixture();f.api.activate([f.row('a','weapon:1'),f.row('b','armor:20001')]);
 f.c.TmCloud={signedIn:true,collectEquipment:async()=>null};
 assert.equal(await f.api.collect('a'),true);
 assert(f.api.hasCollection('weapon:1'));assert.deepEqual(plain(f.api.snapshot).map(i=>i.uid),['b']);
 const pending=f.api.collect('b');f.api.activate([f.row('b','armor:20001','helm')]);
 assert.equal(await pending,false);assert.equal(f.api.snapshot.length,1);assert(!f.api.hasCollection('armor:20001'));
});

test('雲端開圖：只有找不到函式才交回本機，其他錯誤仍拒絕',async()=>{
 const source=read('cloud-account.js').replaceAll('\r',''),start=source.indexOf(' async function collectEquipment('),end=source.indexOf(' async function applyCloudBagReward(',start);
 const c={toast(){},signedInCharacter:()=>true};c.window=c;vm.createContext(c);
 const run=error=>{c.applyCloudBagReward=async()=>{throw error};return vm.runInContext('('+source.slice(start,end).trim()+')',c)('a','weapon:1');};
 assert.equal(await run({code:'PGRST202',message:'missing'}),null);
 assert.equal(await run({code:'P0001',message:'TM_COLLECTION_ITEM'}),false);
 assert.equal(await run(Error('Failed to fetch')),false);
});
