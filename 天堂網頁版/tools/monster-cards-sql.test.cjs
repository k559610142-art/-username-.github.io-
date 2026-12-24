const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const sql=fs.readFileSync(__dirname+'/supabase/tianmo-monster-cards.sql','utf8');
const window={};require('node:vm').runInNewContext(fs.readFileSync(__dirname+'/../data/monster-cards-data.js','utf8'),{window});
test('怪物卡片後台：唯一、限量、鑲嵌、移除道具與 HP 範圍',async()=>{
 const db=new (require('@electric-sql/pglite').PGlite)(),u='00000000-0000-0000-0000-000000000001',v='00000000-0000-0000-0000-000000000002';
 const uuid=n=>'10000000-0000-0000-0000-'+String(n).padStart(12,'0');
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz);insert into auth.users values('${u}',now()),('${v}',now());
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function tm_require_online_account(uuid) returns void language sql as $$select$$;
 create function tm_character_access(p text) returns boolean language sql as $$select p in ('a','b')$$;
 create function tm_merc_actor(text) returns uuid language sql as $$select auth.uid()$$;
 create table tm_merc_points(user_id uuid,character_id text,points bigint);
 create table tm_beta_account_assets(user_id uuid primary key,snapshot jsonb);
 create function tm_online_vital_additions(p_user uuid,p_character text,p_asset_revision bigint) returns numeric[] language sql stable as $$select array[100,50]::numeric[]$$;
 insert into tm_merc_points values('${u}','a',30),('${u}','b',75);
 insert into tm_beta_account_assets values('${u}','{"warehouse":[{"uid":"w2","key":"armor:2","socketCount":1}],"characters":{"a":{"inventory":[{"uid":"w1","key":"weapon:1","socketCount":3},{"uid":"p","key":"etcitem:1","count":1}]}}}');`);
 // 早期版本的資料表可直接升級，已有卡片保留
 await db.exec("create table tm_monster_cards(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,character_id text not null,card text not null,gear_uid text,created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp());create index tm_monster_cards_user on tm_monster_cards(user_id,created_at);insert into tm_monster_cards values('"+uuid(900)+"','"+v+"','b','1F')");
 await db.exec(sql);await db.exec(sql); // 可重複執行
 assert.equal((await db.query('select claimed_by from tm_monster_cards')).rows[0].claimed_by,v);await db.exec('delete from tm_monster_cards');
 const as=id=>db.exec(`set test.uid='${id}'`);await as(u);
 const call=async(action,data={})=>(await db.query('select tm_monster_cards($1,$2,$3) r',['a',action,JSON.stringify(data)])).rows[0].r;
 assert.deepEqual((await db.query("select tm_online_vital_additions(null,'a',null) r")).rows[0].r.map(Number),[2500,1050],'重複執行不會累加');
 assert.equal((await call('list')).ready,true);
 for(const c of window.MONSTER_CARDS)for(const f of ['','F','D']){
  const kind=(await db.query('select tm_monster_card_kind($1) k',[c.no+f])).rows[0].k;
  assert.equal(kind,f?(window.CARD_FINISH.of(c)===f?f:null):c.tier==='B'?'B':'N',c.no+f);
 }
 const boss=window.MONSTER_CARDS.filter(c=>c.tier==='B').map(c=>String(c.no));
 // 同一單號只入帳一次；換卡號或換帳號都拒絕
 await call('claim',{id:uuid(1),card:'1F'});assert.equal((await call('claim',{id:uuid(1),card:'1F'})).cards.length,1);
 await assert.rejects(call('claim',{id:uuid(1),card:'2F'}),/TM_REQUEST_MISMATCH/);
 for(const card of ['201','0','1D','201F','x'])await assert.rejects(call('claim',{id:uuid(99),card}),/TM_FORMAT/);
 await as(v);await assert.rejects(call('claim',{id:uuid(1),card:'1F'}),/TM_REQUEST_MISMATCH/);
 await assert.rejects(call('insert',{id:uuid(1),gear:'w1'}),/TM_CARD_GONE/);assert.equal((await call('list')).cards.length,0);await as(u);
 // 每日上限
 for(let i=2;i<=10;i++)assert.equal((await call('claim',{id:uuid(i),card:i+'F'})).limited,false);
 const over=await call('claim',{id:uuid(11),card:'11F'});assert.equal(over.limited,true);assert.equal(over.cards.length,10);
 await call('claim',{id:uuid(20),card:boss[0]});await call('claim',{id:uuid(21),card:'2'});await call('claim',{id:uuid(22),card:'2'});
 assert.equal((await call('list')).cards.find(c=>c.card==='2').count,2);
 // 鑲嵌：一張卡只有一個位置，一般與特別版算同一種
 await call('insert',{id:uuid(21),gear:'w1'});await assert.rejects(call('insert',{id:uuid(2),gear:'w1'}),/TM_CARD_DUPLICATE/);
 for(const gear of ['p','none'])await assert.rejects(call('insert',{id:uuid(1),gear}),/TM_CARD_GEAR/);
 let r=await call('insert',{id:uuid(1),gear:'w1'});assert.equal(r.cards.find(c=>c.id===uuid(1)).gear,'w1');
 await call('insert',{id:uuid(1),gear:'w1'});await assert.rejects(call('insert',{id:uuid(1),gear:'w2'}),/TM_CARD_PLACED/);
 await call('insert',{id:uuid(3),gear:'w1'});await assert.rejects(call('insert',{id:uuid(4),gear:'w1'}),/TM_CARD_SOCKET/);
 await call('insert',{id:uuid(4),gear:'w2'});
 // 裝備消失後卡片可再使用
 await db.exec(`update tm_beta_account_assets set snapshot=jsonb_set(snapshot,'{warehouse}','[{"uid":"w3","key":"armor:2","socketCount":1}]')`);
 await call('insert',{id:uuid(4),gear:'w3'});
 // 移除道具：50 點，帳號合計扣款，斷線重試不重複
 await assert.rejects(call('remove',{id:uuid(1),request:uuid(50),gear:'w1',card:'1F'}),/TM_CARD_REMOVER/);
 r=await call('buy',{request:uuid(40)});assert.equal(r.removers,1);assert.equal(Number(r.points),55);
 r=await call('buy',{request:uuid(40)});assert.equal(r.removers,1);assert.equal(Number(r.points),55);
 r=await call('buy',{request:uuid(41)});assert.equal(r.removers,2);assert.equal(Number(r.points),5);
 await assert.rejects(call('buy',{request:uuid(42)}),/TM_NO_MERC_POINTS/);
 await assert.rejects(call('remove',{id:uuid(1),request:uuid(50),gear:'w3',card:'1F'}),/TM_CARD_GONE/);
 for(let i=0;i<2;i++){r=await call('remove',{id:uuid(1),request:uuid(50),gear:'w1',card:'1F'});assert.equal(r.removers,1);assert.equal(r.cards.find(c=>c.id===uuid(1)).gear,null);}
 for(const id of [null,uuid(3)])await assert.rejects(call('remove',{id,request:uuid(51),gear:'w1',card:'2'}),/TM_CARD_GONE/);
 for(let i=0;i<2;i++)assert.equal((await call('remove',{id:uuid(21),request:uuid(52),gear:'w1',card:'2'})).removers,0);
 await assert.rejects(call('remove',{id:uuid(3),request:uuid(53),gear:'w1',card:'3F'}),/TM_CARD_REMOVER/);
 // 玩家不能直接改表
 await db.exec('set role authenticated');
 for(const t of ['tm_monster_cards','tm_card_removers','tm_card_remover_log'])await assert.rejects(db.query('select * from '+t),/permission denied/);
 await assert.rejects(db.query('select tm_card_vital_allowance()'),/permission denied/);await db.exec('reset role');
 // 重新執行舊版 HP 規則後要回報未就緒
 await db.exec('create or replace function tm_online_vital_additions(p_user uuid,p_character text,p_asset_revision bigint) returns numeric[] language sql stable as $$select array[100,50]::numeric[]$$');
 assert.equal((await call('list')).ready,false);await db.exec(sql);assert.equal((await call('list')).ready,true);
 }finally{await db.close();}
});

test('鑽石寄賣卡片：鎖定、付款、轉移、下架與防重複',async()=>{
 const db=new (require('@electric-sql/pglite').PGlite)(),a='00000000-0000-0000-0000-000000000001',b='00000000-0000-0000-0000-000000000002';
 const uuid=n=>'20000000-0000-0000-0000-'+String(n).padStart(12,'0');
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz);insert into auth.users values('${a}',now()),('${b}',now());
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function tm_require_online_account(uuid) returns void language sql as $$select$$;
 create function tm_character_access(p text) returns boolean language sql as $$select true$$;
 create function tm_merc_actor(text) returns uuid language sql as $$select auth.uid()$$;
 create function tm_level_for_experience(bigint) returns integer language sql as $$select $1::int$$;
 create function tm_merc_listing_allowed(uuid,text) returns boolean language sql as $$select true$$;
 create table tm_merc_points(user_id uuid,character_id text,points bigint);
 create table tm_character_progress(user_id uuid,character_id text,experience bigint);
 create table tm_beta_account_assets(user_id uuid primary key,revision bigint,snapshot jsonb,updated_at timestamptz);
 create function tm_online_vital_additions(p_user uuid,p_character text,p_asset_revision bigint) returns numeric[] language sql stable as $$select array[0,0]::numeric[]$$;
 insert into tm_character_progress values('${a}','a',40),('${b}','b',40);
 insert into tm_beta_account_assets values('${a}',1,'{"characters":{"a":{"diamonds":20,"inventory":[{"uid":"w","key":"weapon:1","socketCount":3,"count":1}]}}}',now()),('${b}',1,'{"characters":{"b":{"diamonds":100,"inventory":[]}}}',now());`);
 await db.exec(sql);await db.exec(fs.readFileSync(__dirname+'/supabase/tianmo-exchange.sql','utf8'));
 const run=async(who,text,args)=>{await db.exec("set test.uid='"+(who==='a'?a:b)+"'");return (await db.query(text,args)).rows[0].r;};
 const card=(who,action,data={})=>run(who,'select tm_monster_cards($1,$2,$3) r',[who,action,JSON.stringify(data)]);
 const market=async(who,action,data={})=>{const rev=Number((await db.query('select revision from tm_beta_account_assets where user_id=$1',[who==='a'?a:b])).rows[0].revision);return run(who,'select tm_exchange($1,$2,$3,$4) r',[who,action,JSON.stringify(data),rev]);};
 const total=async()=>(await db.query('select count(*)::int n from tm_monster_cards')).rows[0].n;
 await card('a','claim',{id:uuid(1),card:'1F'});await card('a','claim',{id:uuid(2),card:'2'});
 const listing=(id,key,request,extra={})=>({requestId:uuid(request),itemUid:uuid(id),key:'monster-card:'+key,count:1,price:40,...extra});
 // 冒充卡種、他人的卡、數量不符、鑲嵌中的卡都不能上架
 await assert.rejects(market('a','list',listing(2,'89D',10)),/TM_EXCHANGE_ITEM/);await assert.rejects(market('b','list',listing(1,'1F',10)),/TM_EXCHANGE_ITEM/);
 await assert.rejects(market('a','list',listing(1,'1F',10,{count:2})),/TM_FORMAT/);
 await card('a','insert',{id:uuid(1),gear:'w'});await assert.rejects(market('a','list',listing(1,'1F',10)),/TM_EXCHANGE_ITEM/);
 // 上架後離開卡片冊，不能鑲嵌
 let r=await market('a','list',listing(2,'2',11));assert.equal(Number(r.diamonds),15);assert.deepEqual((await card('a','list')).cards.map(c=>c.card),['1F']);
 await assert.rejects(card('a','insert',{id:uuid(2),gear:'w'}),/TM_CARD_GONE/);
 // 下架退回
 await market('a','cancel',{auctionId:uuid(11)});assert.equal((await card('a','list')).cards.length,2);await assert.rejects(market('a','cancel',{auctionId:uuid(11)}),/TM_EXCHANGE_GONE/);
 // 成交：只轉移一次，扣款與稅正確
 await market('a','list',listing(2,'2',12));await assert.rejects(market('b','buy',{auctionId:uuid(12),price:1}),/TM_EXCHANGE_GONE/);
 r=await market('b','buy',{auctionId:uuid(12),price:40});assert.equal(Number(r.diamonds),60);assert.deepEqual(r.inventory,[]);
 await assert.rejects(market('b','buy',{auctionId:uuid(12),price:40}),/TM_EXCHANGE_GONE/);
 assert.deepEqual((await card('b','list')).cards.map(c=>[c.card,c.id]),[['2',uuid(2)]]);assert.deepEqual((await card('a','list')).cards.map(c=>c.card),['1F']);
 r=await market('a','claim',{auctionId:uuid(12)});assert.equal(Number(r.diamonds),10+38);
 // 賣出後重送掉落單號不會再生一張；買家不能冒用
 await card('a','claim',{id:uuid(2),card:'2'});assert.equal((await card('a','list')).cards.length,1);await assert.rejects(card('b','claim',{id:uuid(2),card:'2'}),/TM_REQUEST_MISMATCH/);assert.equal(await total(),2);
 // 買家可再賣出，到期可取回
 await market('b','list',listing(2,'2',13));await db.exec("update tm_exchange_listings set expires=now()-interval '1 hour' where id='"+uuid(13)+"'");
 await market('b','cancel',{auctionId:uuid(13)});assert.equal((await card('b','list')).cards.length,1);assert.equal(await total(),2);
 }finally{await db.close();}
});
