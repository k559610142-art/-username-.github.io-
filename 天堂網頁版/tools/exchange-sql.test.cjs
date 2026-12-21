const {PGlite}=require('@electric-sql/pglite');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
for(const stackKey of ['etcitem:40010','armor:37005'])test(stackKey+' 交易所：帳號共用一格、上架保管、等級、購買、到期、下架、重試與回滾',async()=>{
 const db=new PGlite(),a=crypto.randomUUID(),b=crypto.randomUUID();
 try{
 await db.exec(`create role authenticated; create role anon;
 create function tm_merc_actor(text) returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
 create function tm_level_for_experience(bigint) returns integer language sql as $$select $1::int$$;
 create function tm_merc_listing_allowed(uuid,text) returns boolean language sql as $$ select true $$;
 create table tm_character_progress(user_id uuid,character_id text,experience bigint);
 create table tm_beta_account_assets(user_id uuid primary key,revision bigint,snapshot jsonb,updated_at timestamptz);
 insert into tm_character_progress values ('${a}','aa',30),('${a}','ab',40),('${b}','bb',29);
`);
 const potion={uid:'p',key:stackKey,count:10,slot:null};
 const sword={uid:'w',key:'weapon:1',count:1,enchant:5,awakening:3,socketCount:2,bless:1,soul:{id:62001,lv:5},weaponBlessing:'blessed',slot:null};
 for(const [actor,characters] of [[a,{aa:{diamonds:10,inventory:[potion,sword,{...potion,uid:'gold',key:'etcitem:40308'}]},ab:{diamonds:0,inventory:[potion]}}],[b,{bb:{diamonds:20,inventory:[potion]}}]]){
  await db.query('insert into tm_beta_account_assets values($1,1,$2,now())',[actor,JSON.stringify({characters})]);
 }
 const sql=fs.readFileSync(__dirname+'/supabase/tianmo-exchange.sql','utf8');
 await db.exec(sql);await db.exec(sql);
 for(let id=37001;id<=37005;id++)assert.equal((await db.query('select tm_exchange_stackable($1) as ok',['armor:'+id])).rows[0].ok,true);
 async function call(char,action,data={},revision=1){
  await db.exec("set test.actor='"+(char==='bb'?b:a)+"';set role authenticated");
  try{return (await db.query('select tm_exchange($1,$2,$3,$4) as x',[char,action,JSON.stringify(data),revision])).rows[0].x;}
  finally{await db.exec('reset role');}
 }
 const listing=(item=potion,count=2)=>({requestId:crypto.randomUUID(),key:item.key,itemUid:item.uid,count,price:30});
 const first=listing(),ref={price:30,auctionId:first.requestId};
 await assert.rejects(call('aa','list',listing({uid:'gold',key:'etcitem:40308'})),/TM_EXCHANGE_ITEM/);
 await assert.rejects(call('aa','list',first,99),/TM_EXCHANGE_SYNC/);
 await assert.rejects(call('bb','list',listing()),/TM_EXCHANGE_LEVEL/);
 await assert.rejects(call('ab','list',listing()),/TM_NO_DIAMONDS/);
 const listed=await call('aa','list',first);
 assert.equal(listed.inventory[0].count,8);assert.equal(listed.diamonds,5);
 await assert.rejects(call('ab','list',listing(),2),/TM_EXCHANGE_LIMIT/);
 await assert.rejects(call('ab','buy',ref,2),/TM_EXCHANGE_GONE/);
 assert.equal((await call('ab','board')).auctions[0].own,true);
 await assert.rejects(call('bb','buy',ref),/TM_EXCHANGE_LEVEL/);
 await db.exec("update tm_character_progress set experience=30 where character_id='bb'");
 await assert.rejects(call('bb','cancel',ref),/TM_EXCHANGE_GONE/);
 await assert.rejects(call('bb','buy',ref),/TM_NO_DIAMONDS/);
 await db.exec(`update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,bb,diamonds}','100') where user_id='${b}'`);
 const bought=await call('bb','buy',ref);assert.equal(bought.inventory[0].count,12);assert.equal(bought.diamonds,70);
 await assert.rejects(call('bb','buy',ref,2),/TM_EXCHANGE_GONE/);
 assert.equal((await call('aa','board')).auctions[0].sold,true);
 const second=listing(sword,1);
 assert.equal((await call('aa','list',second,2)).diamonds,0);
 await db.exec("update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,bb,inventory}',(select jsonb_agg(i) from generate_series(1,200) i)) where snapshot->'characters' ? 'bb'");
 await assert.rejects(call('bb','buy',{auctionId:second.requestId,price:30},2),/TM_EXCHANGE_FULL/);
 assert.equal((await db.query("select snapshot#>>'{characters,bb,diamonds}' as d from tm_beta_account_assets where snapshot->'characters' ? 'bb'")).rows[0].d,'70');
 await db.exec("update tm_exchange_listings set expires=now()-interval '1 hour' where state='open'");
 assert.equal((await call('bb','board')).auctions.length,0);
 await assert.rejects(call('bb','buy',{auctionId:second.requestId},2),/TM_EXCHANGE_GONE/);
 const third=listing();
 await assert.rejects(call('ab','list',third,3),/TM_NO_DIAMONDS/);
 await db.exec("update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,ab,diamonds}','5') where snapshot->'characters' ? 'ab'");
 assert.equal((await call('ab','list',third,3)).diamonds,0);
 const returned=(await call('aa','cancel',{auctionId:second.requestId},4)).inventory.at(-1);
 assert.deepEqual({...returned,uid:sword.uid},sword);
 assert.equal(returned.enchant,5);assert.equal(returned.weaponBlessing,'blessed');
 await assert.rejects(call('aa','cancel',{auctionId:second.requestId},5),/TM_EXCHANGE_GONE/);
 assert.equal((await call('ab','cancel',{auctionId:third.requestId},5)).inventory[0].count,10);
 await assert.rejects(call('bb','claim',ref,2),/TM_EXCHANGE_GONE/);
 assert.equal((await call('aa','claim',ref,6)).diamonds,29);
 await assert.rejects(call('aa','claim',ref,7),/TM_EXCHANGE_GONE/);
 const gear=listing(returned,1);
 await call('aa','list',gear,7);
 await db.exec("update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{characters,bb,inventory}','[]') where snapshot->'characters' ? 'bb'");
 const purchase=await call('bb','buy',{auctionId:gear.requestId,price:30},2);
 assert.equal(purchase.inventory[0].enchant,5);assert.equal(purchase.inventory[0].weaponBlessing,'blessed');
 assert.equal(purchase.diamonds,40);
 // Fill all ten slots, then queue two independent sellers.
 await db.exec("insert into tm_exchange_listings(id,seller,character_id,item,price,expires) select gen_random_uuid(),gen_random_uuid(),'s','{}',n,'infinity' from generate_series(1,10) n");
 const queued=listing();
 await call('aa','list',queued,8);
 const last=listing(purchase.inventory[0],1);
 await call('bb','list',last,3);
 const board=async char=>(await call(char,'board')).auctions;
 const active=rows=>rows.filter(r=>!r.sold&&!r.expired&&!r.queue);
 assert.equal(active(await board('aa')).length,10);
 assert.equal((await board('bb')).find(r=>r.own).queue,2);
 await assert.rejects(call('bb','buy',{auctionId:queued.requestId,price:30},4),/TM_EXCHANGE_GONE/);
 await db.exec("update tm_exchange_listings set expires=now()-interval '1 hour' where price=1");
 const promoted=active(await board('bb'));
 assert.equal(promoted.length,10);assert.equal(promoted.at(-1).id,queued.requestId);
 assert.ok(Math.abs(promoted.at(-1).expires-Date.now()-7200000)<10000);
 await call('aa','cancel',{auctionId:queued.requestId},9);
 const next=active(await board('aa')).at(-1);
 assert.equal(next.id,last.requestId);assert.ok(Math.abs(next.expires-Date.now()-10800000)<10000);
 }finally{await db.close();}
});
