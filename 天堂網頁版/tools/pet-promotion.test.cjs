const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
const sql=f=>fs.readFileSync(__dirname+'/supabase/'+f+'.sql','utf8');
const capXp=[12250,12250,12250,87250,282250,682250,2182250];
const plain=value=>JSON.parse(JSON.stringify(value));
function session({pets={},inventory=[]}={}){
 const store=new Map(),roles=[{id:'hero',collection:[]},{id:'alt',collection:[]}];
 store.set('lineage-web-tdj-systems-v1:hero',JSON.stringify({pets,petActives:[]}));
 const ctx={activeCharacterId:'hero',gameFlowState:'playing',entryCharacters:roles,entryAccount:'t',saved:true,t:0,rows:inventory,
  movementTime:()=>ctx.t,GameEntry:{characters:roles,saveActive:()=>ctx.saved},
  OwnedInventory:{collection:[],get snapshot(){return plain(ctx.rows)},applyChange(rows){if(!ctx.saved)return false;ctx.rows=plain(rows);return true}},
  INTERFACE_CATALOG:{items:[]},ITEM_USE_RULES:{definitions:{}},AssistSystem:{snapshot:{petTeam:[]}},
  document:{createElement:()=>({}),head:{append(){}}},setInterval(){},addEventListener(){},render(){},queueMicrotask(){},
  gameCatalogData:{dolls:[]},bossEnchantData:[],wuhunData:[],
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}};
 ctx.window=ctx;vm.createContext(ctx);
 for(const file of ['monster-pet-collars','account-collections','pet-skills','summons'])vm.runInContext(read(file),ctx);
 const tdj=read('tdj-systems');
 vm.runInContext(tdj.slice(0,tdj.indexOf('  const pick = list'))+'return {promotePet,usePetXpCard,installPetRecords,renamePet,petProfile,absorbPet,setPetActive,updatePet};})();',ctx);
 ctx.AccountCollections.reconcile(roles,'t');
 ctx.store=store;
 return ctx;
}
const ids=[45237,45252,45039,45034,45042,45046,45047].map(id=>-100000-id);
const team=(star,aptitude=80,xp=capXp[star])=>Object.fromEntries(ids.map(id=>[id,{aptitude,xp,...(star?{star}:{})}]));
const bag=(gold,potions)=>[{uid:'g',key:'etcitem:40308',count:gold},{uid:'p1',key:'etcitem:60219',count:Math.min(potions,60)},{uid:'p2',key:'etcitem:60219',count:potions-60}].filter(row=>row.count>0);

test('升星保留等級，每星最大 HP、命中 +5%，普攻 +2%，不重複累積',()=>{
 const M=session().MonsterPetCollars,pet={...M.template(45237)};
 const at=(star,xp)=>M.calculateStats(pet,{aptitude:91,xp,star},ids[0]),basis=at(0,12250);
 for(let star=0;star<=6;star++){
  const same=at(star,12250),max=at(star,capXp[star]);
  assert.equal(same.level,50);assert.equal(max.level,[50,50,50,55,60,65,80][star]);assert.equal(max.next,null);
  assert.deepEqual([same.maxHp,same.physicalAttack,same.accuracy],
   [Math.floor(basis.maxHp*(100+5*star)/100),Math.floor(basis.physicalAttack*(100+2*star)/100),Math.floor(basis.accuracy*(100+5*star)/100)]);
 }
 // 升級預告與實際增加量一致。
 const before=at(6,682250),after=at(6,782250);
 assert.deepEqual([after.maxHp-before.maxHp,after.physicalAttack-before.physicalAttack,after.accuracy-before.accuracy],Array.from(before.next));
});
test('升級經驗表：50 級前為等級 ×10，50 級起照指定數值，前後台上限一致',()=>{
 const M=session().MonsterPetCollars,pet={...M.template(45237)},need=[5000,10000,15000,20000,25000,30000,35000,40000,40000,50000,60000,70000,80000,90000,...Array(16).fill(100000)];
 let xp=0;for(let level=1;level<80;level++){
  const stats=M.calculateStats(pet,{aptitude:80,xp,star:6},ids[0]),want=level<50?10*level:need[level-50];
  assert.equal(stats.level,level);assert.equal(stats.required,want);assert.equal(stats.progress,0);
  assert.equal(M.calculateStats(pet,{aptitude:80,xp:xp+want-1,star:6},ids[0]).level,level);xp+=want;
 }
 assert.equal(xp,2182250);assert.deepEqual(capXp.map((_,star)=>M.maxXpOf({star})),capXp);
 assert.ok(sql('tianmo-pet-promotion').includes('(array['+capXp.join(',')+'])[p_star+1]'));
 // 舊存檔經驗不變，超過 50 級的照新表重算
 assert.deepEqual([[3,14850],[6,31600]].map(([star,old])=>M.calculateStats(pet,{aptitude:80,xp:old,star},ids[0]).level),[50,52]);
});
test('六次晉級的材料、金幣、藥劑與資質條件',()=>{
 const rules=[[3,1e7,100],[2,1e7,100],[3,2e7,200],[4,3e7,500],[5,4e7,1000],[6,5e7,3000]];
 rules.forEach(([count,gold,potions],star)=>{
  const ctx=session({pets:team(star),inventory:bag(gold+7,potions+1)}),[main,...rest]=ids;
  assert.equal(ctx.TdjSystems.promotePet(main,rest.slice(0,count-1)),false);
  assert.equal(ctx.TdjSystems.promotePet(main,[...rest.slice(0,count-1),main]),false);
  assert.equal(ctx.TdjSystems.promotePet(main,[...rest.slice(0,count-1),rest[0]]),false);
  assert.equal(ctx.TdjSystems.promotePet(main,rest.slice(0,count)),true);
  assert.deepEqual(plain(ctx.TdjSystems.petProfile(main)),{aptitude:80,xp:capXp[star],star:star+1});
  assert.equal(ctx.MonsterPetCollars.held(ctx.rows,'etcitem:40308'),7);
  assert.equal(ctx.MonsterPetCollars.held(ctx.rows,'etcitem:60219'),1);
  assert.equal(rest.filter(id=>!ctx.Summons.registeredPet(id)).length,count);
  // 其他角色與重新登入都讀到同一結果。
  ctx.AccountCollections.reconcile(ctx.entryCharacters,'t');
  for(const role of ['hero','alt'])assert.equal(JSON.parse(ctx.store.get('lineage-web-tdj-systems-v1:'+role)).pets[main].star,star+1);
 });
 const low=session({pets:team(5,79),inventory:bag(5e7,3000)});
 assert.equal(low.TdjSystems.promotePet(ids[0],ids.slice(1)),false);
});
test('等級不足、費用不足、出戰中、存檔失敗都不消耗',()=>{
 const [main,...rest]=ids,sources=rest.slice(0,2);
 const check=(ctx,change)=>{change(ctx);const rows=plain(ctx.rows);
  assert.equal(ctx.TdjSystems.promotePet(main,sources),false);
  assert.deepEqual(plain(ctx.rows),rows);assert.ok(sources.every(id=>ctx.Summons.registeredPet(id)));
  assert.equal(ctx.TdjSystems.petProfile(main).star,1);};
 const make=(inventory=bag(1e7,100),xp)=>session({pets:team(1,80,xp),inventory});
 check(make(undefined,12249),()=>{});check(make(bag(9999999,100)),()=>{});check(make(bag(1e7,99)),()=>{});
 check(make(),ctx=>assert.ok(ctx.TdjSystems.setPetActive(sources[0])));
 check(make(),ctx=>{ctx.AssistSystem.snapshot.petTeam=[sources[1]]});
 check(make(),ctx=>{ctx.saved=false});
});
test('更名保留養成資料，拒絕過長與特殊符號，留空恢復原名',()=>{
 const ctx=session({pets:team(2)}),T=ctx.TdjSystems;
 assert.ok(T.renamePet(ids[0],'  小  黑 '));assert.deepEqual(plain(T.petProfile(ids[0])),{aptitude:80,xp:12250,star:2,name:'小 黑'});
 assert.equal(T.renamePet(ids[0],'一二三四五六七八九十一二三'),false);assert.equal(T.renamePet(ids[0],'<b>'),false);
 assert.ok(T.renamePet(ids[0],''));assert.equal(T.petProfile(ids[0]).name,undefined);
});
test('存檔合併取較高的星級與經驗',()=>{
 const ctx=session();
 ctx.store.set('lineage-web-tdj-systems-v1:hero',JSON.stringify({pets:{[ids[0]]:{aptitude:80,xp:5,star:1,name:'甲'}}}));
 ctx.store.set('lineage-web-tdj-systems-v1:alt',JSON.stringify({pets:{[ids[0]]:{aptitude:80,xp:12250}}}));
 ctx.AccountCollections.reconcile(ctx.entryCharacters,'t');
 assert.deepEqual(JSON.parse(ctx.store.get('lineage-web-tdj-systems-v1:alt')).pets[ids[0]],{aptitude:80,xp:12250,star:1,name:'甲'});
});
test('四個技能依星級習得，時間、冷卻、MP 與效果正確',()=>{
 const make=(star,id=1)=>{
  const ctx=session(),P=ctx.PetSkills;
  const mob={hp:500,x:0,y:0,spawn:{npcId:id,npc:{hp:1000,petAccuracy:100}},petStats:{star,maxHp:1000,maxMp:200}};
  return {P,mob,at(t,fighting=true){ctx.t=t;P.tick(mob,fighting,t)},ctx};
 };
 for(const [star,names] of [[2,[]],[3,['霸体']],[4,['霸体','遊龍']],[5,['霸体','遊龍','神準']]]){
  const {P,mob,at}=make(star);at(1000,false);assert.deepEqual(plain(P.activeNames(mob)),[]);
  at(1500);assert.deepEqual(plain(P.activeNames(mob)),names);
 }
 {const {P,mob,at}=make(3);
  at(1000);assert.equal(mob.hp,1000);assert.equal(mob.petState.mp,180);
  mob.hp=50;at(30999,false);assert.equal(mob.hp,50);
  at(31000);assert.equal(mob.hp,1000);assert.equal(mob.spawn.npc.hp,1000);
  at(40999);assert.equal(P.active(mob,'body'),false);
  at(41000);assert.equal(mob.hp,2000);assert.equal(mob.spawn.npc.hp,2000);}
 {const {P,mob,at,ctx}=make(5);at(1000);
  assert.ok(P.evades(mob,()=>.49));assert.equal(P.evades(mob,()=>.5),false);
  ctx.Summons={battlePets:[mob]};
  assert.equal(P.teamHit(),50);assert.equal(P.attacker(mob.spawn.npc).petAccuracy,150);assert.equal(P.attacker({hit:3}).hit,13);
  ctx.t=31000;assert.equal(P.teamHit(),0);assert.equal(P.attacker(mob.spawn.npc),mob.spawn.npc);}
 {const q=make(6),{P,mob,at}=q;mob.hp=301;at(1000);assert.equal(P.active(mob,'fall'),false);
  for(const key of ['body','dodge','aim'])mob.petState.ready[key]=1e9;
  delete mob.petState.until.body;mob.petState.mp=200;mob.hp=300;at(1500);
  const ctx=q.ctx;ctx.BossCombat={is:target=>!!target?.boss};
  assert.equal(P.damage(mob,100,{}),400);assert.equal(P.damage(mob,100,{boss:true}),200);
  // 已有一隻暴走時，隊友要等它結束。
  const mate={hp:100,x:0,y:0,spawn:{npcId:2,npc:{hp:1000}},petStats:{star:6,maxHp:1000,maxMp:200}};
  ctx.Summons={battlePets:[mob,mate]};P.tick(mate,true,1500);assert.equal(P.active(mate,'fall'),false);
  ctx.Summons={battlePets:[mob]};at(2500);assert.equal(mob.hp,290);
  at(21500);assert.equal(mob.hp,100);assert.equal(P.damage(mob,100),100);
  at(61499);assert.equal(P.active(mob,'fall'),false);at(61500);assert.ok(P.active(mob,'fall'));
  mob.hp=5;at(81500);assert.equal(mob.hp,1);
  // 收回再召喚沿用冷卻。
  delete mob.petState;at(82000);assert.equal(P.active(mob,'fall'),false);}
});
test('SQL 混用項圈與商城寵物，兩邊同時扣除並由本機寫回',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite(),me='00000000-0000-0000-0000-000000000001';
 const run=(target,star,sources,revision)=>db.query('select tm_promote_shop_pet($1,$2,$3,$4,$5) r',['hero',target,star,sources,revision]).then(x=>x.rows[0].r);
 const shop=async()=>(await db.query('select pet_id from tm_shop_pets order by 1')).rows.map(r=>r.pet_id);
 const snapshot=async()=>(await db.query('select snapshot s from tm_beta_account_assets')).rows[0].s;
 try{
  await db.exec(`create schema auth;create role anon;create role authenticated;
  create function auth.uid() returns uuid language sql as $$select '${me}'::uuid$$;
  create table auth.users(id uuid primary key,email_confirmed_at timestamptz);insert into auth.users values('${me}',now());
  create table tm_player_rosters(user_id uuid,characters jsonb);insert into tm_player_rosters values('${me}','[{"id":"hero"},{"id":"alt"},{"id":"new"}]');
  create table tm_beta_account_assets(user_id uuid,snapshot jsonb,revision bigint,updated_at timestamptz);`);
  for(const file of ['tianmo-shop-pets','tianmo-offline-hunt','tianmo-pet-promotion'])await db.exec(sql(file));
  await db.exec(`insert into tm_shop_pets(user_id,pet_id,aptitude,xp) values('${me}',980805,79,12250),('${me}',1000001,80,12250),('${me}',1000011,80,12250)`);
  const [a,b,c,d,e,f]=ids,full={aptitude:80,xp:12250},pets={[a]:{...full,name:'甲'},[b]:full,[c]:full,[e]:full,[f]:full,[d]:{aptitude:80,xp:12249}};
  const rows=bag(20000005,203),state={warehouse:[],characters:{hero:{inventory:rows,tdj:{pets,petActives:[a],dolls:{owned:{1:2}}}},alt:{inventory:[],tdj:{pets,petActives:[c]}},new:{inventory:[],tdj:null}}};
  await db.query(`insert into tm_beta_account_assets values('${me}',$1,1,now())`,[JSON.stringify(state)]);
  await assert.rejects(run(980805,0,[1000001,1000011,a],1),/TM_PET_BUSY/);
  await assert.rejects(run(980805,0,[1000001,1000011,c],1),/TM_PET_BUSY/);
  await assert.rejects(run(980805,0,[1000001,1000011,d],1),/TM_PET_INVALID/);
  await assert.rejects(run(980805,0,[1000001,1000011,-9945034],1),/TM_PET_INVALID/);
  await assert.rejects(run(c,0,[1000001,1000011,b],1),/TM_PET_BUSY/);
  assert.deepEqual(await shop(),[980805,1000001,1000011]);assert.deepEqual(await snapshot(),state);
  // 項圈主寵吃一隻商城、兩隻項圈。
  const mixed=await run(a,0,[1000001,b,e],1);
  assert.deepEqual(mixed.petRecords,{[a]:{aptitude:80,xp:12250,star:1,name:'甲'},[b]:{absorbed:true},[e]:{absorbed:true}});
  assert.deepEqual(await shop(),[980805,1000011]);
  let now=await snapshot();
  for(const role of ['hero','alt']){assert.equal(now.characters[role].tdj.pets[a].star,1);assert.ok(now.characters[role].tdj.pets[b].absorbed);}
  assert.equal(now.characters.new.tdj,null);assert.deepEqual(now.characters.hero.tdj.dolls,{owned:{1:2}});
  const local=session({pets,inventory:rows});
  local.saved=false;assert.equal(local.TdjSystems.installPetRecords(mixed.petRecords,()=>false),false);assert.ok(local.Summons.registeredPet(b));
  assert.ok(local.TdjSystems.installPetRecords(mixed.petRecords,()=>true));
  assert.deepEqual(plain(local.TdjSystems.petProfile(a)),{aptitude:80,xp:12250,star:1,name:'甲'});assert.equal(local.Summons.registeredPet(b),false);
  // 商城主寵吃一隻商城、兩隻項圈。
  await db.exec(`update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,alt,tdj,petActives}','[]')`);
  const second=await run(980805,0,[1000011,c,f],2);
  assert.deepEqual(second.pets.map(p=>[p.id,p.star,p.xp]),[[980805,1,12250]]);assert.deepEqual(second.petRecords,{[c]:{absorbed:true},[f]:{absorbed:true}});
  assert.equal(second.assetsRevision,3);assert.deepEqual(second.inventory,[{...rows[0],count:5},{...rows[2],count:3}]);
 }finally{await db.close()}
});
test('商城寵物 SQL：晉級、費用、更名、越權與重跑',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite();
 const me='00000000-0000-0000-0000-000000000001',other='00000000-0000-0000-0000-000000000002';
 const promote=(target,star,sources,revision=1)=>db.query('select tm_promote_shop_pet($1,$2,$3,$4,$5) r',['hero',target,star,sources,revision]).then(x=>x.rows[0].r);
 const count=async()=>(await db.query(`select count(*)::int n from tm_shop_pets where user_id='${me}'`)).rows[0].n;
 try{
  await db.exec(`create schema auth;create role anon;create role authenticated;
  create function auth.uid() returns uuid language sql as $$select '${me}'::uuid$$;
  create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
  insert into auth.users values('${me}',now()),('${other}',now());
  create table tm_player_rosters(user_id uuid,characters jsonb);
  insert into tm_player_rosters values('${me}','[{"id":"hero"},{"id":"alt"},null]');
  create table tm_beta_account_assets(user_id uuid,snapshot jsonb,revision bigint,updated_at timestamptz);`);
  await db.exec(sql('tianmo-shop-pets'));await db.exec(sql('tianmo-offline-hunt'));
  await db.exec(`insert into tm_shop_pets(user_id,pet_id,aptitude,xp) select '${me}',1000000+i*10+1+i%8,79+i%2,12250 from generate_series(0,9) i;
   insert into tm_shop_pets(user_id,pet_id,aptitude,xp) values('${other}',2000001,80,12250)`);
  await db.exec(sql('tianmo-pet-promotion'));await db.exec(sql('tianmo-pet-promotion'));
  assert.match((await db.query("select pg_get_functiondef('tm_offline_hunt'::regproc) f")).rows[0].f,/tm_shop_pet_max_xp/);
  const list=(await db.query("select tm_shop_pet_state('hero') r")).rows[0].r;
  assert.equal(list.length,10);assert.deepEqual([list[0].star,list[0].name,list[0].xp],[0,null,12250]);
  const pets=list.map(p=>p.id),rows=[{uid:'g',key:'etcitem:40308',count:20000005},{uid:'a',key:'etcitem:60219',count:60},{uid:'w',key:'weapon:1',count:1,slot:'weapon'},{uid:'b',key:'etcitem:60219',count:141}];
  await db.query(`insert into tm_beta_account_assets values('${me}',$1,1,now())`,[JSON.stringify({warehouse:[],characters:{hero:{inventory:rows,diamonds:5}}})]);
  await assert.rejects(promote(pets[0],0,[pets[1],pets[2],2000001]),/TM_PET_INVALID/);assert.equal(await count(),10);
  await assert.rejects(promote(pets[0],0,[pets[1],pets[1],pets[2]]),/TM_PET_INVALID/);
  await assert.rejects(promote(pets[0],0,pets.slice(1,4),9),/TM_PET_SYNC/);
  await db.query('update tm_shop_pets set character_id=$1 where pet_id=$2',['hero',pets[1]]);
  await assert.rejects(promote(pets[0],0,pets.slice(1,4)),/TM_PET_BUSY/);
  await db.query('update tm_shop_pets set character_id=null where pet_id=$1',[pets[1]]);
  let done=await promote(pets[0],0,pets.slice(1,4));
  assert.equal(done.assetsRevision,2);assert.deepEqual(done.inventory,[{...rows[0],count:10000005},rows[2],{...rows[3],count:101}]);assert.equal(done.pets.length,7);
  assert.deepEqual([done.pets[0].star,done.pets[0].xp,done.pets[0].aptitude],[1,12250,79]);
  await assert.rejects(promote(pets[0],0,pets.slice(4,7),2),/TM_PET_INVALID/);
  await db.exec(`update tm_shop_pets set star=1,xp=12250 where user_id='${me}'`);
  done=await promote(pets[0],1,pets.slice(4,6),2);
  assert.deepEqual(done.inventory,[{...rows[0],count:5},rows[2],{...rows[3],count:1}]);assert.equal(await count(),5);
  await db.exec(`update tm_shop_pets set star=2,xp=12250 where user_id='${me}'`);
  await db.exec(`insert into tm_shop_pets(user_id,pet_id,aptitude,xp,star) values('${me}',3000001,80,12250,2)`);
  await assert.rejects(promote(pets[0],2,pets.slice(6,9),3),/TM_PET_COST/);assert.equal(await count(),6);
  await db.exec(`update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,hero,inventory}','[{"uid":"g","key":"etcitem:40308","count":50000000},{"uid":"a","key":"etcitem:60219","count":3000}]');
   insert into tm_shop_pets(user_id,pet_id,aptitude) values('${me}',3000011,80);
   update tm_shop_pets set star=5,xp=682250,aptitude=80 where user_id='${me}';update tm_shop_pets set aptitude=79 where pet_id=3000011`);
  const six=[...pets.slice(6),3000001,3000011];
  assert.equal(six.length,6);
  await assert.rejects(promote(pets[0],5,six,3),/TM_PET_INVALID/);
  await db.exec('update tm_shop_pets set aptitude=80 where pet_id=3000011');
  done=await promote(pets[0],5,six,3);assert.equal(done.pets[0].star,6);assert.deepEqual(done.inventory,[]);
  await db.exec(`update tm_shop_pets set xp=2182249,character_id='hero',lease='${me}' where pet_id=${pets[0]}`);
  for(const xp of [2182249,2182250])await db.query("select tm_shop_pet_state('hero','gain',$1,$2,$3)",[pets[0],me,xp]);
  assert.equal((await db.query('select xp from tm_shop_pets where pet_id=$1',[pets[0]])).rows[0].xp,2182250);
  const rename=name=>db.query("select tm_rename_shop_pet('hero',$1,$2) r",[pets[0],name]).then(x=>x.rows[0].r[0].name);
  assert.equal(await rename(' 小  獅 '),'小 獅');assert.equal(await rename(''),null);
  for(const bad of ['<b>','a\\b','一二三四五六七八九十一二三'])await assert.rejects(rename(bad),/TM_PET_NAME/);
  await assert.rejects(db.query("select tm_rename_shop_pet('hero',2000001,'x')"),/TM_PET_NOT_OWNED/);
 }finally{await db.close()}
});
test('遊戲與 SQL 的材料數、金幣、藥劑一致',()=>{
 const rules=session().MonsterPetCollars.promotions,text=sql('tianmo-pet-promotion');
 for(const key of ['count','gold','potions'])assert.ok(text.includes('(array['+Array.from(rules,rule=>rule[key]).join(',')+'])[p_star+1]'),key);
});
test('補助型四技能：回春、守護、庇佑、涅槃，共用冷卻且不疊加',()=>{
 const make=(star,count=1)=>{
  const ctx=session(),P=ctx.PetSkills;
  Object.assign(ctx,{hp:1000,maxHp:1000,updateReferenceHud(){},toast(){}});
  const pets=Array.from({length:count},(_,i)=>({hp:1000,x:0,y:0,spawn:{npcId:i+1,npc:{hp:1000,name:'狐狸'}},petStats:{star,type:'補助型',maxHp:1000,maxMp:200}}));
  ctx.Summons={battlePets:pets};
  const source=read('character-actions'),i=source.indexOf(' damage(amount,{animate=true}'),method=source.slice(i,source.indexOf('\n',i)).trim().replace(/,$/,'');
  ctx.deaths=0;Object.assign(ctx,{characterDead:false,CombatSound:{playerHit(){}},stats(){},playCharacterAction(){},PlayerProgression:{applyDeathPenalty(){ctx.deaths++;return 0}}});
  vm.runInContext('var hero={'+method+'}',ctx);
  return {ctx,P,pets,hit:n=>ctx.hero.damage(n),at(t,fighting=true){ctx.t=t;for(const pet of pets)P.tick(pet,fighting,t)}};
 };
 for(const [star,names] of [[2,[]],[3,['回春']],[4,['回春','守護']],[5,['回春','守護','庇佑']],[6,['回春','守護','庇佑','涅槃']]])
  assert.deepEqual(plain(session().PetSkills.learned(star,'補助型').map(s=>s.name)),names);
 {const q=make(3,3);q.ctx.hp=700;q.at(1000);assert.equal(q.ctx.hp,700);
  q.ctx.hp=699;q.pets[1].hp=950;q.pets[2].hp=0;q.at(1500);
  assert.equal(q.ctx.hp,799);assert.equal(q.pets[1].hp,1000);assert.equal(q.pets[2].hp,0);
  q.ctx.hp=100;q.at(21499);assert.equal(q.ctx.hp,100);q.at(21500);assert.equal(q.ctx.hp,200);
  q.ctx.hp=0;q.at(60000);assert.equal(q.ctx.hp,0);}
 {const q=make(4,3);q.at(1000,false);q.hit(100);assert.equal(q.ctx.hp,900);
  q.at(1500);q.hit(100);assert.equal(q.ctx.hp,815);assert.equal(q.P.guarded(1),1);
  assert.equal(q.pets.filter(pet=>q.P.active(pet,'guard')).length,1);
  q.ctx.t=21500;assert.equal(q.P.guarded(100),100);}
 {const q=make(5);q.pets[0].petStats.type='戰鬥型';q.at(1000,false);q.hit(750);q.hit(50);assert.equal(q.ctx.hp,200);}
 {const q=make(5);q.at(1000,false);q.hit(750);assert.equal(q.ctx.hp,250);
  q.hit(150);assert.equal(q.ctx.hp,250);q.hit(100);assert.equal(q.ctx.hp,200);assert.equal(q.P.active(q.pets[0],'shield'),false);
  q.hit(50);assert.equal(q.ctx.hp,150);
  q.ctx.t=61000;q.hit(10);assert.equal(q.ctx.hp,140);q.ctx.t=71000;q.hit(10);assert.equal(q.ctx.hp,130);}
 {const q=make(6,3);q.at(1000,false);q.hit(5000);
  assert.equal(q.ctx.hp,300);assert.equal(q.ctx.characterDead,false);assert.equal(q.ctx.deaths,0);
  q.ctx.t=300999;q.hit(5000);assert.equal(q.ctx.hp,0);assert.equal(q.ctx.characterDead,true);assert.equal(q.ctx.deaths,1);}
 {const q=make(6);q.at(1000,false);q.pets[0].petState.mp=49;q.hit(5000);assert.equal(q.ctx.hp,0);}
 {const q=make(6);q.at(1000,false);q.pets[0].hp=0;q.hit(5000);assert.equal(q.ctx.hp,0);}
});
test('寵物經驗卡：收回才可用，依張數加經驗並扣卡，滿級、超量、存檔失敗都不消耗',()=>{
 const K=[911,912,913].map(n=>'etcitem:990'+n),[main,other]=ids;
 const cards=()=>[{uid:'a',key:K[0],count:3},{uid:'b',key:K[1],count:5},{uid:'c',key:K[2],count:200},{uid:'d',key:K[2],count:200}];
 const ctx=session({pets:{[main]:{aptitude:80,xp:0,name:'甲'},[other]:{aptitude:80,xp:12250}},inventory:cards()}),T=ctx.TdjSystems,M=ctx.MonsterPetCollars;
 assert.deepEqual([...M.xpCards.values()].map(card=>card.amount),[100,200,500]);
 assert.ok(K.every(key=>ctx.ITEM_USE_RULES.definitions[key].stackable));
 const keep=()=>assert.deepEqual([plain(ctx.rows),T.petProfile(main).xp],[cards(),0]);
 for(const [id,key,count] of [[main,K[0],4],[main,K[0],0],[main,K[0],1.5],[main,'etcitem:40308',1],[main,K[2],26],[other,K[0],1]]){assert.equal(T.usePetXpCard(id,key,count),false);keep();}
 assert.ok(T.setPetActive(main,true)!==false);assert.equal(T.usePetXpCard(main,K[0],1),false);keep();T.setPetActive(main,false);
 ctx.saved=false;assert.equal(T.usePetXpCard(main,K[0],1),false);keep();ctx.saved=true;
 assert.ok(T.usePetXpCard(main,K[0],2));assert.ok(T.usePetXpCard(main,K[1],5));
 assert.deepEqual(plain(T.petProfile(main)),{aptitude:80,xp:1200,name:'甲'});assert.deepEqual(plain(ctx.rows).map(r=>[r.uid,r.count]),[['a',1],['c',200],['d',200]]);
 assert.equal(M.xpCardLimit(T.petProfile(main),K[2]),23);assert.ok(T.usePetXpCard(main,K[2],23));
 assert.equal(T.petProfile(main).xp,12250);assert.equal(T.usePetXpCard(main,K[0],1),false);
});
test('寵物經驗卡 SQL：扣卡加經驗、需收回、滿級與越權拒絕、重送不重扣',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite(),me='00000000-0000-0000-0000-000000000001',other='00000000-0000-0000-0000-000000000002';
 const use=(pet,item,count,revision)=>db.query('select tm_use_pet_xp_card($1,$2,$3,$4,$5) r',['hero',pet,'etcitem:'+item,count,revision]).then(x=>x.rows[0].r);
 try{
  await db.exec(`create schema auth;create role anon;create role authenticated;
  create function auth.uid() returns uuid language sql as $$select '${me}'::uuid$$;
  create table auth.users(id uuid primary key,email_confirmed_at timestamptz);insert into auth.users values('${me}',now()),('${other}',now());
  create table tm_player_rosters(user_id uuid,characters jsonb);insert into tm_player_rosters values('${me}','[{"id":"hero"},{"id":"alt"}]');
  create table tm_beta_account_assets(user_id uuid,snapshot jsonb,revision bigint,updated_at timestamptz);`);
  await db.exec(sql('tianmo-shop-pets'));
  await assert.rejects(db.exec(sql('tianmo-pet-xp-card')),/tianmo-pet-promotion/);await db.exec('rollback');
  await db.exec(sql('tianmo-pet-promotion'));await db.exec(sql('tianmo-pet-xp-card'));await db.exec(sql('tianmo-pet-xp-card'));
  await db.exec(`insert into tm_shop_pets(user_id,pet_id,aptitude,xp,star) values('${me}',980801,80,0,0),('${me}',1000001,80,87000,3),('${other}',2000001,80,0,0)`);
  const rows=[{uid:'a',key:'etcitem:990911',count:3},{uid:'w',key:'weapon:1',count:1,slot:'weapon'},{uid:'b',key:'etcitem:990913',count:1},{uid:'c',key:'etcitem:990913',count:9}];
  await db.query(`insert into tm_beta_account_assets values('${me}',$1,1,now())`,[JSON.stringify({characters:{hero:{inventory:rows}}})]);
  await assert.rejects(use(2000001,990911,1,1),/TM_PET_NOT_OWNED/);await assert.rejects(use(980801,990911,4,1),/TM_PET_CARD/);
  await assert.rejects(use(980801,40308,1,1),/TM_FORMAT/);await assert.rejects(use(980801,990911,-1,1),/TM_FORMAT/);await assert.rejects(use(1000001,990913,2,1),/TM_PET_MAX/);
  for(const who of ['hero','alt']){await db.query('update tm_shop_pets set character_id=$1 where pet_id=980801',[who]);await assert.rejects(use(980801,990911,1,1),/TM_PET_BUSY/);}
  await db.exec('update tm_shop_pets set character_id=null');
  const done=await use(980801,990913,2,1);
  assert.deepEqual(done.inventory,[rows[0],rows[1],{...rows[3],count:8}]);assert.equal(done.assetsRevision,2);assert.equal(done.pets.find(p=>p.id===980801).xp,1000);
  await assert.rejects(use(980801,990913,2,1),/TM_PET_SYNC/);
  assert.equal((await use(1000001,990913,1,2)).pets.find(p=>p.id===1000001).xp,87250);await assert.rejects(use(1000001,990911,1,3),/TM_PET_MAX/);
 }finally{await db.close()}
});
test('經驗卡數值前後台一致',()=>{
 for(const card of session().MonsterPetCollars.xpCards.values())assert.ok(sql('tianmo-pet-xp-card').includes("when '"+card.key+"' then "+card.amount));
});
