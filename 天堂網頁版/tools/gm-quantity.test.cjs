const {PGlite}=require('@electric-sql/pglite'),assert=require('node:assert/strict'),fs=require('node:fs');
const sql=name=>fs.readFileSync(__dirname+'/supabase/tianmo-gm-'+name+'.sql','utf8');
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$ select '10000000-0000-0000-0000-000000000001'::uuid $$;
 create function tm_require_gm() returns uuid language sql as $$ select auth.uid() $$;
 create function tm_economy_actor(text) returns uuid language sql as $$ select auth.uid() $$;
 create table tm_gm_actions(request_id uuid primary key,operator_id uuid,kind text,payload jsonb,result jsonb,created_at timestamptz default now());
 create table tm_gm_warehouse_deliveries(request_id uuid,user_id uuid,item_key text,quantity integer check(quantity>0),delivered boolean,primary key(request_id,user_id));
 create table tm_player_rosters(user_id uuid,characters jsonb);
 insert into tm_player_rosters values(auth.uid(),'[{"id":"a"}]');
 create table tm_beta_account_assets(user_id uuid,snapshot jsonb,revision bigint,updated_at timestamptz);
 insert into tm_beta_account_assets values(auth.uid(),'{"characters":{"a":{"diamonds":2147483645,"inventory":[]}}}',1);`);
 await db.exec(sql('raffle-warehouse').split('$$;')[0].split('begin;')[1].replace("when p_item = 'etcitem:39287' then true ",'')+'$$;');
 await db.exec(sql('crystal'));await db.exec(sql('items'));await db.exec(sql('inbox'));
 const {keys}=require('./build-gm-items.cjs');
 const rows=await db.query('select k,public.tm_gm_item_stackable(k) as stack from unnest($1::text[]) k',[[...keys.keys()]]);
 assert.equal(rows.rows.length,keys.size);
 for(const {k,stack} of rows.rows)assert.equal(stack,keys.get(k),k);
 console.log('Checked',keys.size,'GM items');
 const scalar=async(q,p=[])=>Object.values((await db.query(q,p)).rows[0])[0];
 async function send(item,quantity){
  const id=crypto.randomUUID(),p={scope:'all',reason:'test',item,quantity};
  for(let i=0;i<2;i++)await scalar("select tm_gm_action($1,'gift',$2)",[id,JSON.stringify(p)]);
  return id;
 }
 const claim=(id,v)=>scalar("select tm_claim_gm_inbox_message('a',$1,$2)",[id,v]);
 for(const q of ['0','-1','1.1','1e6'])await assert.rejects(send('diamonds',q),/TM_FORMAT/);
 const crystal=await send('etcitem:39287','999');
 assert.equal((await claim(crystal,1)).inventory[0].count,999);
 assert.ok((await claim(crystal,1)).alreadyClaimed);
 const big=await send('etcitem:39287','900719925474099312345');
 assert.equal((await claim(big,2)).remaining,'900719925471951828698');
 await assert.rejects(claim(big,2),/TM_MAIL_SYNC/);
 assert.equal((await scalar('select tm_get_gm_inbox()')).find(m=>m.id===big).quantity,'900719925471951828698');
 const dia=await send('diamonds','1000001');
 assert.equal((await claim(dia,3)).remaining,'999999');
 await assert.rejects(claim(dia,4),/TM_MAIL_BALANCE/);
 const gear=await send('armor:20001','201');
 assert.equal((await claim(gear,4)).remaining,'3');
 await assert.rejects(claim(gear,5),/TM_MAIL_BAG_FULL/);
 await db.exec("update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,a,inventory}','[]'),revision=6");
 assert.equal((await claim(gear,6)).inventory.length,3);
 assert.ok((await claim(gear,7)).alreadyClaimed);
 await db.close();console.log('GM gift tests passed');
})().catch(e=>{console.error(e.message,e.where,e.detail,e.position,e.query?.slice(+e.position-55,+e.position+50),e.internalQuery?.slice(0,200));process.exit(1)});

