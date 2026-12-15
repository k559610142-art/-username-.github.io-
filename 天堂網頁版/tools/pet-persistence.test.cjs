const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../data/'+f+'.js','utf8');
function session(store=new Map()){
 const roles=[{id:'hero',collection:['etcitem:1045034']},{id:'alt',collection:[]}];
 const ctx={activeCharacterId:'hero',gameFlowState:'playing',entryCharacters:roles,entryAccount:'test',
  GameEntry:{characters:roles,saveActive:()=>true},OwnedInventory:{collection:roles[0].collection},
  INTERFACE_CATALOG:{items:[]},ITEM_USE_RULES:{definitions:{}},AssistSystem:{snapshot:{petTeam:[]}},
  document:{createElement:()=>({}),head:{append(){}}},setInterval(){},addEventListener(){},render(){},queueMicrotask(){},gameCatalogData:{dolls:[]},bossEnchantData:[],wuhunData:[],
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}};
 ctx.window=ctx;vm.createContext(ctx);
 for(const file of ['monster-pet-collars','account-collections','summons'])vm.runInContext(read(file),ctx);
 const tdj=read('tdj-systems');
 vm.runInContext(tdj.slice(0,tdj.indexOf('  const pick = list'))+'return {releasePet,petProfile,addPet};})();',ctx);
 ctx.AccountCollections.reconcile(roles,'test');
 return ctx;
}
test('地圖寵物放生後跨角色重讀存檔，同種第二隻仍保留',()=>{
 const store=new Map(),a=session(store);
 assert.ok(a.Summons.registeredPet(45034));
 assert.ok(a.TdjSystems.addPet(45034,80,()=>true));
 assert.ok(a.TdjSystems.releasePet(45034));
 for(const role of ['hero','alt']){
  const b=session(store);b.activeCharacterId=role;
  assert.equal(b.Summons.registeredPet(45034),false);
  assert.equal(b.Summons.registeredPet(-145034),true);
 }
});
test('商城寵物放生後從 PostgreSQL 重新讀取，保留同種另一隻和其他帳號',{skip:!process.env.PET_TEST_PGLITE},async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite();
 try{
 await db.exec(`create schema auth; create role anon; create role authenticated;
 create function auth.uid() returns uuid language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
 insert into auth.users values(auth.uid(),now()),('00000000-0000-0000-0000-000000000002',now());
 create table tm_player_rosters(user_id uuid,characters jsonb);
 insert into tm_player_rosters values(auth.uid(),'[{"id":"hero"}]');
 create table tm_beta_account_assets(user_id uuid);`);
 await db.exec(fs.readFileSync(__dirname+'/supabase/tianmo-shop-pets.sql','utf8'));
 await db.exec(`insert into tm_shop_pets(user_id,pet_id,aptitude) values(auth.uid(),980805,79),(auth.uid(),1000005,80),('00000000-0000-0000-0000-000000000002',980805,75)`);
 const ctx=session();
 ctx.MythicPets={template:()=>true};
 ctx.TmCloud={signedIn:true,shopPetState:async(action,id,lease,xp,role)=>
  (await db.query('select tm_shop_pet_state($1,$2,$3,$4,$5) as pets',[role,action,id??null,lease??null,xp??null])).rows[0].pets};
 await ctx.Summons.loadShopPets();
 assert.equal(ctx.Summons.shopPets.length,2);
 await db.exec("update tm_shop_pets set character_id='hero' where user_id=auth.uid() and pet_id=980805");
 await assert.rejects(ctx.Summons.releaseShopPet(980805),/TM_PET_BUSY/);
 await db.exec("update tm_shop_pets set character_id='deleted' where user_id=auth.uid() and pet_id=980805");
 await ctx.Summons.loadShopPets();
 assert.ok(await ctx.Summons.releaseShopPet(980805));
 await ctx.Summons.loadShopPets();
 assert.deepEqual(ctx.Summons.shopPets.map(p=>p.id),[1000005]);
 assert.equal((await db.query('select count(*)::int n from tm_shop_pets')).rows[0].n,2);
 }finally{await db.close()}
});
