const {PGlite}=require('@electric-sql/pglite'),assert=require('node:assert/strict'),fs=require('node:fs');
const test=require('node:test');
test('GM 公告權限、金額、公開欄位與版本衝突',async()=>{
 const db=new PGlite();
 try{
 const read=name=>fs.readFileSync(__dirname+'/supabase/tianmo-'+name+'.sql','utf8');
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
 create table tm_staff_roles(user_id uuid,role text);
 insert into tm_staff_roles values('00000000-0000-0000-0000-000000000001','gm');`);
 await db.exec(read('gm').match(/create or replace function public.tm_require_gm\(\)[\s\S]*?end; \$\$;/i)[0]);
 await db.exec(read('funding'));await db.exec(read('funding'));
 const player="set test.actor='00000000-0000-0000-0000-000000000002'";
 const save=(v,n)=>db.query("select tm_save_funding($1,500,$2,$3,'感謝') as f",[v,JSON.stringify([{name:'甲',amount:n}]),JSON.stringify([{name:'資料庫',amount:800}])]);
 const notice=async()=>(await db.query('select tm_funding_notice() as f')).rows[0].f;
 await db.exec('set role authenticated;'+player);
 assert.equal(await notice(),null);
 await assert.rejects(save(0,100),/TM_GM_REQUIRED/);
 await assert.rejects(db.query('select tm_gm_funding()'),/TM_GM_REQUIRED/);
 await assert.rejects(db.query('select * from tm_funding'),/permission denied/);
 await db.exec("set test.actor='00000000-0000-0000-0000-000000000001'");
 await assert.rejects(save(0,-1),/TM_FORMAT/);
 assert.equal((await save(0,500)).rows[0].f.balance,200);
 await assert.rejects(save(0,700),/TM_FUNDING_CONFLICT/);
 assert.equal((await save(1,100)).rows[0].f.balance,-200);
 await db.exec(player);
 const f=await notice();assert.equal(f.balance,-200);
 assert.deepEqual(f.sponsors,['甲']);assert.equal(f.expenses[0].amount,800);
 assert.equal(f.opening,undefined);assert.equal(f.changed_by,undefined);
 }finally{await db.close();}
});
