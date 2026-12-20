const {PGlite}=require('@electric-sql/pglite');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('正式任務遷移：保留舊獎勵、三格、冪等、滿包回滾、免費與令牌',async()=>{
 const db=new PGlite(),owner=crypto.randomUUID(),legacy=crypto.randomUUID();
 const read=name=>fs.readFileSync(__dirname+'/supabase/'+name+'.sql','utf8');
 try{
 await db.exec(`create role authenticated;create role anon;
 create schema auth; create table auth.users(id uuid primary key);
 insert into auth.users values ('${owner}');
 create function tm_merc_actor(text) returns uuid language sql as $$select '${owner}'::uuid$$;
 create function tm_merc_listing_allowed(uuid,text) returns boolean language sql as $$select true$$;
 create table tm_merc_points(user_id uuid,character_id text,points bigint,primary key(user_id,character_id));
 create table tm_character_progress(user_id uuid,character_id text,experience bigint,revision bigint,updated_at timestamptz,primary key(user_id,character_id));
 create table tm_beta_account_assets(user_id uuid primary key,revision bigint,snapshot jsonb,updated_at timestamptz);
 insert into tm_beta_account_assets values ('${owner}',1,'{"characters":{"a":{"inventory":[{"key":"etcitem:990102","count":2}]}}}',now());
 create table tm_current_merc_listings(user_id uuid, character_id text, verified boolean,snapshot jsonb);
 insert into tm_current_merc_listings values(gen_random_uuid(),'merc',true,'{"level":50}');
 ${read('tianmo-merc-missions').split('begin;')[1].split('create or replace function')[0]}
 insert into tm_merc_missions values ('${legacy}','${owner}','a','hunt','2020-01-01',false,123,456,now()-interval '1 hour','active');`);
 const migration=read('tianmo-merc-three-missions');
 await db.exec(migration);await db.exec(migration);
 const sql=async(s,params=[])=>(await db.query(s,params)).rows[0];
 async function act(action,id=null,paid=false,revision=1,char='a'){
  await db.exec('set role authenticated');
  try{return (await sql("select tm_merc_mission($1,$2,$3,'patrol',$4,$5) as x",[char,action,id,paid,revision])).x;}
  finally{await db.exec('reset role');}
 }
 assert.equal((await act('status')).jobs[0].gold,456);
 const a=crypto.randomUUID(),b=crypto.randomUUID();
 const first=await act('start',a);
 assert.equal(first.jobs.length,2);
 assert.equal([first.result.gold,first.result.experience,first.result.points].filter(Boolean).length,1);
 assert.ok(Math.abs(Date.parse(first.result.ends_at)-Date.now()-3600000)<10000);
 assert.deepEqual((await act('start',a)).result,first.result);
 assert.equal((await act('start',b)).jobs.length,3);
 await assert.rejects(act('start',crypto.randomUUID(),false,1,'b'),/TM_MISSION_ACTIVE/);
 await assert.rejects(act('claim',a),/TM_MISSION_WAIT/);
 const old=await act('claim',legacy);
 assert.equal(old.inventory[1].count,456);assert.equal((await sql('select experience::int from tm_character_progress')).experience,123);
 assert.equal((await act('claim',legacy)).granted,false);
 const c=crypto.randomUUID();assert.equal((await act('start',c)).result.slot,1);
 for(const [id,points,gold,xp] of [[a,10,0,0],[b,0,0,150000],[c,0,25000,0]]){
  await sql('update tm_merc_missions set ends_at=now(),points=$2,gold=$3,experience=$4 where id=$1',[id,points,gold,xp]);
 }
 for(const id of [a,b]){assert.equal((await act('claim',id)).granted,true);assert.equal((await act('claim',id)).granted,false);}
 assert.equal((await sql('select points::int from tm_merc_points')).points,10);
 assert.equal((await sql('select experience::int from tm_character_progress')).experience,150123);
 await assert.rejects(act('claim',c),/TM_MERC_SYNC/);
 await db.exec("update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,a,inventory}',(select jsonb_agg(i) from generate_series(1,200) i))");
 await assert.rejects(act('claim',c,false,2),/TM_MISSION_BAG/);
 await sql("update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,a,inventory}',$1)",[JSON.stringify(old.inventory)]);
 assert.equal((await act('claim',c,false,2)).inventory[1].count,25456);
 for(let i=3;i<10;i++){
  const id=crypto.randomUUID();await act('start',id);await act('abandon',id);
 }
 assert.equal((await act('status')).freeLeft,0);
 await assert.rejects(act('start',crypto.randomUUID()),/TM_MISSION_QUOTA/);
 const id=crypto.randomUUID();
 assert.equal((await act('start',id,true,3)).inventory[0].count,1);
 assert.equal((await act('start',id,true,3)).jobs.length,1);
 assert.equal((await sql('select revision::int from tm_beta_account_assets')).revision,4);
 }finally{await db.close();}
});
