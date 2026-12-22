const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {sql,catalog}=require('./build-collection-guard.cjs');
test('22 組配對的伺服器目錄與遊戲一致',()=>{
 assert.equal(catalog.sets.length,22);
 assert.equal(catalog.sets.reduce((n,s)=>n+(s[2].ac||0),0),-97);
 assert.equal(fs.readFileSync(__dirname+'/supabase/tianmo-collection-guard.sql','utf8').replaceAll('\r',''),sql.replaceAll('\r',''));
});
test('開圖扣件、共用、拒絕直接注入及傭兵重算',async()=>{
 const db=new (require('@electric-sql/pglite').PGlite)();
 const u='00000000-0000-0000-0000-000000000001';
 try{
 await db.exec(`create role authenticated;create role anon;
 create table tm_beta_account_assets(user_id uuid primary key,snapshot jsonb,revision bigint,updated_at timestamptz);
 create table tm_merc_listings(user_id uuid,character_id text,snapshot jsonb);
 create table tm_character_progress(user_id uuid,character_id text,experience bigint,checkpoint jsonb);
 create table tm_player_rosters(user_id uuid,characters jsonb);
 create function tm_economy_actor(text) returns uuid language sql as $$select '${u}'::uuid$$;
 create function tm_level_for_experience(bigint) returns int language sql as $$select 42$$;
 create function tm_character_base_vitals(jsonb,bigint,jsonb) returns jsonb language sql as $$select $3$$;
 insert into tm_character_progress values('${u}','a',42,'{"attributes":{"str":20,"dex":7},"vitalGrowth":{"maxHp":688,"maxMp":183}}');
 insert into tm_player_rosters values('${u}','[{"id":"a","role":"黑妖"}]');`);
 await db.exec(sql);
 const insert=col=>db.query('insert into tm_beta_account_assets values($1,$2,1,now())',[u,JSON.stringify({characters:{
  a:{inventory:[{key:'weapon:73',uid:'w',count:1,slot:'weapon'},{key:'armor:20126',uid:'a',count:1,slot:'armor',enchant:6,awakening:4,weaponBlessing:'blessed'},{key:'weapon:980010',uid:'x',count:1},{key:'armor:20028',uid:'h',count:1},{key:'armor:20028',uid:'h2',count:1}],collection:col},
  b:{inventory:[],collection:[]}}})]);
 await assert.rejects(insert(['weapon:1']),/TM_COLLECTION_UNVERIFIED/);
 await insert([]);
 const forge=()=>db.exec(`update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,a,collection}','["armor:20031"]')`);
 await assert.rejects(forge(),/TM_COLLECTION_UNVERIFIED/);
 const collect=(id,key,v=1)=>db.query("select tm_collect_equipment('a',$1,$2,$3) val",[id,key,v]);
 await assert.rejects(collect('w','weapon:73'),/TM_COLLECTION_ITEM/);
 await assert.rejects(collect('x','weapon:980010'),/TM_COLLECTION_ITEM/);
 await assert.rejects(collect('h','armor:20001'),/TM_COLLECTION_ITEM/);
 assert.equal((await collect('h','armor:20028')).rows[0].val.inventory.length,4);
 await assert.rejects(collect('h','armor:20028'),/TM_COLLECTION_SYNC/);
 await assert.rejects(collect('h2','armor:20028',2),/TM_COLLECTION_DUPLICATE/);
 await assert.rejects(forge(),/TM_COLLECTION_UNVERIFIED/);
 assert.deepEqual((await db.query("select snapshot#>'{characters,b,collection}' col from tm_beta_account_assets")).rows[0].col,['armor:20028']);
 const result=(await db.query(`insert into tm_merc_listings values('${u}','a','{"combat":{"ac":-999,"meleeBonus":999},"maxHp":9999}') returning snapshot`)).rows[0].snapshot;
 assert.equal(result.combat.ac,-11);assert.equal(result.maxHp,788);assert.equal(result.maxMp,183);
 assert.equal(result.combat.meleeBonus,8);assert.equal(result.combat.meleeHitBonus,6);

 // Load a pre-migration fixture without changing the guard used for later writes.
 await db.exec('alter table tm_beta_account_assets disable trigger tm_check_collection_update');
 const setCollection=keys=>db.query("update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,a,collection}',$1::jsonb)",[JSON.stringify(keys)]);
 await setCollection([...new Set(catalog.sets.flatMap(set=>set[1]))]);
 const calc=async()=> (await db.query("update tm_merc_listings set snapshot=snapshot returning snapshot")).rows[0].snapshot;
 const all=await calc();
 assert.equal(all.combat.ac,10-Math.trunc(42/6)-16-97); // 基礎敏捷 7 加收藏 6，敏捷 13 的除數為 6。
 await setCollection(['weapon:980010']);
 await db.exec('alter table tm_beta_account_assets enable trigger tm_check_collection_update');
 await assert.rejects(calc(),/TM_MERC_COLLECTION_REVIEW/);
 }finally{await db.close()}
});
