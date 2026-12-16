const {PGlite}=require('@electric-sql/pglite'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const db=new PGlite(),a=crypto.randomUUID(),b=crypto.randomUUID(),sa=crypto.randomUUID(),sb=crypto.randomUUID();
 await db.exec(`create role authenticated;create role anon; create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('test.actor')::uuid$$;
 create table tm_player_rosters(user_id uuid,characters jsonb);
 insert into tm_player_rosters values('${a}','[{"name":"A","role":"騎士","gender":0,"id":"a"}]'),('${b}','[{"name":"B","role":"妖精","gender":1,"id":"b"}]');
 create function tm_economy_actor(id text) returns uuid language sql as $$ select auth.uid() $$;`);
 const sql=fs.readFileSync(__dirname+'/supabase/tianmo-nearby.sql','utf8');
 const result=(await db.exec(sql)).at(-1).rows[0];assert.equal(result.anonymous,false);assert.equal(result.signed_in,true);
 async function sync(actor,id,sid,scene){
  await db.exec(`set test.actor='${actor}';update tm_nearby_players set seen=seen-interval '400 milliseconds' where owner_id='${actor}'`);
  return (await db.query('select tm_nearby($1,$2,$3) r',[id,sid,scene&&JSON.stringify(scene)])).rows[0].r;
 }
 const scene={map:4,x:33000,y:33001,look:{gfx:5},pets:[{gfx:11}]};
 assert.deepEqual(await sync(a,'a',sa,{...scene,name:'fake',say:'嗨'}),[]);
 const see=async patch=>sync(b,'b',sb,{...scene,...patch});
 const [peer]=await see({x:33030});assert.equal(peer.name,'A');assert.equal(peer.messages[0].text,'嗨');assert.equal(peer.pets[0].gfx,11);assert.equal(peer.look.gfx,5);
 await sync(a,'a',sa,{...scene,say:'你好'});assert.equal((await see({}))[0].messages.length,2);
 assert.deepEqual(await see({x:33031}),[]);assert.deepEqual(await see({map:70}),[]);
 await assert.rejects(sync(b,'a',sb,scene),/TM_FORMAT/);
 await sync(a,'a',sa,null);assert.deepEqual(await see({}),[]);
 await sync(a,'a',sa,scene);await db.exec("update tm_nearby_players set seen=now()-interval '7 seconds'");assert.deepEqual(await see({}),[]);
 console.log('Nearby SQL passed');await db.close();
})().catch(e=>{console.error(e.message,e.where);process.exit(1)});
