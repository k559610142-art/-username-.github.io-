const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),plain=x=>JSON.parse(JSON.stringify(x));
test('耶誕鈴鐺穿在護身符欄位，一次一個，能力生效，沒有鑲嵌孔；其他護身符不能穿',()=>{
 const bell={kind:'armor',id:21230,name:'耶誕鈴鐺',type:'talisman3',ac:0,allowed:['騎士'],bonuses:{},sourceRules:{safenchant:-1,dmg_modifier:5,add_sp:4}},other={...bell,id:340009,type:'talisman',name:'六芒星魔法符H'},rune={...bell,id:9,type:'runeword_middle'};
 const items=[bell,other,rune],toasts=[];
 const c={DBGameRules:{automaticSkills:()=>[],syncVitals(){}},CreationRules:{canEquip:()=>true},PlayerProgression:{experienceCurveVersion:2,maxExperience:9},OilParasolRules:{weaponKey:'x'},INTERFACE_CATALOG:{items},ITEM_USE_RULES:{maxSizeExclusive:201,warehouseCapacity:300,handlers:{},definitions:Object.fromEntries(items.map(i=>['armor:'+i.id,{handler:'0',stackable:false,minLevel:0,maxLevel:0,bless:1}]))},
  CharacterActions:{reset(){},setWeapon(){},available:{weapons:[]},weapon:'unarmed'},document:{querySelector:()=>({}),querySelectorAll:()=>[]},toast:t=>toasts.push(t),characterMovementBlocked:()=>false,movementAnimating:()=>false,movementTime:()=>0,
  gameFlowState:'playing',activeCharacterId:'a',activeCharacterLevel:50,job:'騎士',hp:1,mp:1,maxHp:1,maxMp:1,worldX:0,worldY:0,stats(){},addEventListener(){},setTimeout(){},setInterval(){},GameEntry:{saveActive:()=>true}};
 c.window=c;vm.createContext(c);vm.runInContext(read('../data/owned-inventory.js'),c);const O=c.OwnedInventory;
 assert.equal(O.slotFor(bell),'talisman3');assert.equal(O.slotFor(other),null);assert.equal(O.slotFor(rune),null);
 const row=(uid,id,slot=null)=>({uid,key:'armor:'+id,count:1,slot});
 assert.equal(O.validate([row('a',21230,'talisman3')],'騎士',50),null);
 for(const bad of [[row('a',21230,'talisman')],[row('a',21230,'necklace')],[row('a',340009,'talisman')],[row('a',21230,'talisman3'),row('b',21230,'talisman3')]])assert.ok(O.validate(bad,'騎士',50));
 O.activate([row('a',21230),row('b',21230),row('c',340009)]);
 assert.ok(O.equip('a'));assert.equal(O.equip('b'),false);assert.match(toasts.at(-1),/請先卸下/);assert.equal(O.equip('c'),false);
 assert.deepEqual(plain(O.snapshot).map(r=>[r.uid,r.slot,r.socketCount]),[['a','talisman3',undefined],['b',null,undefined],['c',null,undefined]]);
 assert.ok(O.unequip('a'));assert.ok(O.equip('b'));
});
test('SQL：戴護身符可登錄傭兵，可重複執行；重複欄位仍拒絕',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite(),src=read('supabase/tianmo-account-trade-safety.sql'),patch=read('supabase/tianmo-talisman-slots.sql');
 const from=src.indexOf('create or replace function public.tm_merc_equipment_snapshot'),made=src.slice(from,src.indexOf('end; $$;',from)+8),old=made.replace("'talisman','talisman2','talisman3',",'');assert.notEqual(old,made);
 const snap=rows=>db.query('select tm_merc_equipment_snapshot($1,true) r',[JSON.stringify(rows)]).then(x=>x.rows[0].r),worn=['weapon','ring4','talisman3'].map((slot,i)=>({uid:String(i),key:slot==='weapon'?'weapon:1':'armor:21230',count:1,slot}));
 try{
  await assert.rejects(db.exec(patch),/trade-safety/);await db.exec('rollback');
  await db.exec(old);assert.equal(await snap(worn),null);
  await db.exec(patch);await db.exec(patch);assert.deepEqual((await snap(worn)).map(e=>e.slot),['ring4','talisman3','weapon']);
  assert.equal(await snap([worn[2],worn[2]]),null);assert.equal(await snap([{...worn[2],slot:'talisman4'}]),null);
  await db.exec(made);await db.exec(patch);assert.equal((await snap(worn)).length,3);
 }finally{await db.close()}
});
