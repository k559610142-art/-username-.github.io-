const {PGlite}=require('@electric-sql/pglite'),assert=require('node:assert/strict'),fs=require('node:fs');
const test=require('node:test');
const sql=name=>fs.readFileSync(__dirname+'/supabase/tianmo-'+name+'.sql','utf8');
test('傭兵登記與每日到期只限制新招募，保留進行中合約',async()=>{
 const db=new PGlite(),a=crypto.randomUUID(),b=crypto.randomUUID();
 try{
 await db.exec(`create role anon;create role authenticated;
 create table tm_merc_listings(user_id uuid,character_id text,snapshot jsonb,verified boolean default true,primary key(user_id,character_id));
 create table tm_beta_account_assets(user_id uuid,snapshot jsonb);
 create table tm_paid_merc_contracts(contract_id uuid,hirer_user_id uuid,merc_user_id uuid,merc_character_id text,snapshot jsonb,started_at timestamptz,ends_at timestamptz);
 create function tm_merc_actor(text) returns uuid language sql as $$ select '${a}'::uuid $$;
 create function tm_merc_listing_allowed(uuid,text) returns boolean language sql as $$ select true $$;
 create function tm_hire_random_merc() returns text language plpgsql as $$ begin return (select l.character_id from public.tm_merc_listings l limit 1 for share of l);end $$;
 create function tm_merc_mission() returns int language plpgsql as $$ begin return (select count(*) from public.tm_merc_listings);end $$;
 insert into tm_beta_account_assets values('${b}','{"characters":{"merc":{"inventory":[]}}}');
 insert into tm_merc_listings values('${b}','merc','{"level":40,"equipment":[{"slot":"weapon","key":"weapon:1"}]}',true);
 insert into tm_merc_listings values('${b}','old','{"level":30}',true);`);
 const shared=sql('account-shared-collections');
 await db.exec(shared.slice(shared.indexOf('create or replace function public.tm_get_random_merc_board'),shared.indexOf('create or replace function public.tm_merc_mission')));
 await db.exec(sql('merc-registration-card'));
 const migration=sql('merc-daily-registration');
 await db.exec(migration);await db.exec(migration);
 const read=async()=> (await db.query("select tm_get_random_merc_board('hero') as board,tm_get_my_merc_registration('hero') as mine,tm_hire_random_merc() as hire,tm_merc_mission() as choices")).rows[0];
 const save=(level,equipment)=>db.query("insert into tm_merc_listings(user_id,character_id,snapshot) values($1,'hero',$2) on conflict(user_id,character_id) do update set snapshot=excluded.snapshot",[a,JSON.stringify({level,equipment})]);
 const weapon={slot:'weapon',key:'weapon:1'};
 assert.equal((await read()).board.availableCount,1);
 await assert.rejects(save(39,[weapon]),/TM_MERC_LEVEL/);
 await assert.rejects(save(40,[]),/TM_MERC_WEAPON/);
 await assert.rejects(save(40,[{...weapon,weaponBlessing:'damaged'}]),/TM_MERC_WEAPON/);
 await save(40,[weapon]);
 assert.equal((await read()).mine.level,40);
 await db.exec(`insert into tm_paid_merc_contracts values(gen_random_uuid(),'${a}','${b}','merc','{}',now(),now()+interval '1 hour');
 update tm_merc_listings set registered_day=registered_day-1;`);
 const r=await read();
 assert.equal(r.board.mine,false);assert.equal(r.mine,null);assert.equal(r.board.registeredCount,0);
 assert.equal(r.board.contracts.length,1);assert.equal(r.hire,null);assert.equal(r.choices,0);
 await save(40,[weapon]);assert.equal((await read()).board.mine,true);
 }finally{await db.close();}
});
