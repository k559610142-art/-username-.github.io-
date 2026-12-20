const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const {createGameServer}=require('../data/server/local-test-server.cjs');
test('交易所 30 等限制、鑽石收付、失敗回滾、舊天幣商品與錢包保護',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lineage-diamond-')),file=path.join(dir,'test.sqlite');
 const settings={items:{'etcitem:40010':{kind:'etcitem',stackable:true,trade:true},'etcitem:40308':{kind:'etcitem',stackable:true,trade:true}},classes:{騎士:{base:{str:20,dex:15,con:10,wis:10,cha:10,int:10},points:0}}};
 settings.items['etcitem:990105']=require('../data/server/server-settings.json').items['etcitem:990105'];
 const server=createGameServer({database:file,settings});await new Promise(r=>server.listen(0,'127.0.0.1',r));const db=new DatabaseSync(file),base='http://127.0.0.1:'+server.address().port;
 async function api(route,data,cookie,method='POST'){const response=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};}
 async function user(name,level,diamonds){const auth=await api('/api/auth',{name,password:'testpass',register:true});const c={id:name,name,role:'騎士',gender:0,stats:{str:20,dex:15,con:10,wis:10,cha:10,int:10},level,diamonds,inventory:[{uid:'potion',key:'etcitem:40010',count:10},{uid:'gold',key:'etcitem:40308',count:10000}]};db.prepare('INSERT INTO states(user_id,revision,payload) VALUES(?,0,?)').run(auth.data.user.id,JSON.stringify({characters:[c,null,null,null],warehouse:[]}));return {id:auth.data.user.id,cookie:auth.cookie,c};}
 const state=u=>JSON.parse(db.prepare('SELECT payload FROM states WHERE user_id=?').get(u.id).payload);
 try{
  const seller=await user('seller',30,5),buyer=await user('buyer',29,100);
  let r=await api('/api/auction/list',{characterId:'buyer',itemUid:'potion',count:1,price:30},buyer.cookie);assert.equal(r.status,403);assert.equal(state(buyer).characters[0].inventory[0].count,10);
  r=await api('/api/auction/list',{characterId:'seller',itemUid:'potion',count:2,price:30},seller.cookie);assert.equal(r.status,200);const auction=db.prepare('SELECT * FROM auctions').get();assert.equal(auction.currency,'diamond');
  assert.equal((await api('/api/auction/list',{characterId:'seller',itemUid:'potion',count:1,price:1},seller.cookie)).status,409);
  r=await api('/api/auction/buy',{characterId:'buyer',auctionId:auction.id},buyer.cookie);assert.equal(r.status,403);
  assert.equal(state(seller).characters[0].diamonds,0);
  function setBuyer(level,diamonds){const s=state(buyer);s.characters[0].level=level;s.characters[0].diamonds=diamonds;db.prepare('UPDATE states SET payload=? WHERE user_id=?').run(JSON.stringify(s),buyer.id);}
  setBuyer(30,20);r=await api('/api/auction/buy',{characterId:'buyer',auctionId:auction.id},buyer.cookie);assert.equal(r.status,400);assert.equal(state(buyer).characters[0].diamonds,20);assert.equal(db.prepare('SELECT status FROM auctions').get().status,'open');
  setBuyer(30,100);r=await api('/api/auction/buy',{characterId:'buyer',auctionId:auction.id},buyer.cookie);assert.equal(r.status,200);assert.equal(state(buyer).characters[0].diamonds,70);assert.equal(state(seller).characters[0].diamonds,29);assert.equal(state(buyer).characters[0].inventory[0].count,12);assert.equal(state(buyer).characters[0].inventory[1].count,10000);
  r=await api('/api/auction/buy',{characterId:'buyer',auctionId:auction.id},buyer.cookie);assert.equal(r.status,409);assert.equal(state(buyer).characters[0].diamonds,70);
  const legacy=db.prepare("INSERT INTO auctions(seller,character_id,item,price,expires) VALUES(?,?,?,?,?)").run(seller.id,'seller',JSON.stringify({key:'etcitem:40010',count:1}),10,Date.now()+86400000);
  r=await api('/api/auction/buy',{characterId:'buyer',auctionId:Number(legacy.lastInsertRowid)},buyer.cookie);assert.equal(r.status,409);assert.equal(state(buyer).characters[0].diamonds,70);
  const current=await api('/api/state',null,buyer.cookie,'GET');current.data.state.characters[0].diamonds=999999;r=await api('/api/state',current.data.state,buyer.cookie,'PUT');assert.equal(r.status,200);assert.equal(state(buyer).characters[0].diamonds,70);
  // Existing wallet after tax
  const sellerState=state(seller);
  sellerState.characters[0].mercPoints=300;
  db.prepare('UPDATE states SET payload=? WHERE user_id=?').run(JSON.stringify(sellerState),seller.id);
  const raffleKey='etcitem:990105';
  r=await api('/api/merc/shop',{characterId:'seller',itemId:'diamond-raffle'},seller.cookie);
  assert.equal(r.status,200);
  assert.equal(state(seller).characters[0].mercPoints,0);
  const raffle=state(seller).characters[0].inventory.find(item=>item.key===raffleKey);
  assert.equal(raffle.count,1);
  r=await api('/api/auction/list',{characterId:'seller',itemUid:raffle.uid,count:1,price:15},seller.cookie);
  assert.equal(r.status,200);
  const listed=db.prepare("SELECT id FROM auctions WHERE currency='diamond' AND status='open'").get();
  r=await api('/api/auction/buy',{characterId:'buyer',auctionId:listed.id},buyer.cookie);
  assert.equal(r.status,200);
  assert.equal(state(buyer).characters[0].diamonds,55);
  const item=JSON.stringify({key:'etcitem:40010',count:1});
  for(let i=0;i<12;i++)db.prepare("INSERT INTO auctions(seller,character_id,item,price,expires,currency) VALUES(?,?,?,?,0,'diamond')").run(100+i,'npc'+i,item,i+1);
  const board=async()=> (await api('/api/social?characterId=buyer',null,buyer.cookie,'GET')).data.auctions;
  assert.deepEqual((await board()).map(a=>a.price),[1,2,3,4,5,6,7,8,9,10]);
  db.prepare("UPDATE auctions SET expires=? WHERE seller=100").run(Date.now()-3600000);
  const promoted=await board();
  assert.equal(promoted.length,10);assert.equal(promoted.at(-1).price,11);
  assert.ok(Math.abs(promoted.at(-1).expires-Date.now()-7200000)<10000);
  assert.equal(state(buyer).characters[0].inventory.find(item=>item.key===raffleKey).count,1);
 }finally{db.close();await new Promise(r=>server.close(r));for(const name of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,name));fs.rmdirSync(dir);}
});

test('修復捲以 300 鑽或 500 傭兵點購買，額度不足與背包滿時保留餘額',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lineage-repair-shop-')),file=path.join(dir,'test.sqlite');
 const server=createGameServer({database:file});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const db=new DatabaseSync(file),base='http://127.0.0.1:'+server.address().port;
 let cookie;
 async function post(route,input){
  return fetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(input)});
 }
 try{
  const auth=await post('/api/auth',{name:'repair-shop',password:'testpass',register:true});
  assert.equal(auth.status,200);
  cookie=auth.headers.get('set-cookie').split(';')[0];
  const {user}=await auth.json();
  const character={id:'shopper',diamonds:600,mercPoints:1000,inventory:[]};
  const snapshot={characters:[character,null,null,null],warehouse:[]};
  db.prepare('INSERT INTO states(user_id,revision,payload) VALUES(?,0,?)').run(user.id,JSON.stringify(snapshot));
  const current=()=>JSON.parse(db.prepare('SELECT payload FROM states WHERE user_id=?').get(user.id).payload).characters[0];
  const diamond=()=>post('/api/shop/diamond',{characterId:'shopper',itemId:990202,cost:0});
  const merc=()=>post('/api/merc/shop',{characterId:'shopper',itemId:'repair-scroll',cost:0});
  const save=c=>db.prepare('UPDATE states SET payload=? WHERE user_id=?').run(JSON.stringify({...snapshot,characters:[c,null,null,null]}),user.id);

  assert.equal((await diamond()).status,200);
  assert.equal((await merc()).status,200);
  const purchased=current();
  assert.equal(purchased.diamonds,300);
  assert.equal(purchased.mercPoints,500);
  assert.equal(purchased.inventory.length,1);
  assert.equal(purchased.inventory[0].key,'etcitem:990202');
  assert.equal(purchased.inventory[0].count,2);

  const full={...purchased,inventory:Array.from({length:200},(_,i)=>({uid:'gear-'+i,key:'weapon:1',count:1,slot:null}))};
  save(full);
  assert.equal((await diamond()).status,409);
  assert.equal((await merc()).status,409);
  assert.deepEqual(current(),full);

  const poor={...purchased,diamonds:299,mercPoints:499};
  save(poor);
  assert.equal((await diamond()).status,400);
  assert.equal((await merc()).status,400);
  assert.deepEqual(current(),poor);

  const legacy={...full,name:'容量測試',role:'騎士',gender:0,level:1,stats:{str:20,dex:12,con:14,wis:9,cha:12,int:8},
   inventory:[...full.inventory,{uid:'legacy',key:'weapon:1',count:1,slot:null}]};
  save(legacy);
  const store=Array.from({length:250},(_,i)=>({uid:'stored-'+i,key:'weapon:1',count:1,slot:null}));
  const revision=()=>db.prepare('SELECT revision FROM states WHERE user_id=?').get(user.id).revision;
  const put=(c,warehouse)=>fetch(base+'/api/state',{method:'PUT',headers:{'Content-Type':'application/json',Cookie:cookie},
   body:JSON.stringify({revision:revision(),characters:[c,null,null,null],warehouse})});
  let response=await put(legacy,store);
  assert.equal(response.status,200,await response.clone().text());
  assert.equal((await put({...legacy,inventory:[...legacy.inventory,{...legacy.inventory.at(-1),uid:'extra'}]},store)).status,400);
  response=await put({...legacy,inventory:full.inventory},store);
  assert.equal(response.status,200,await response.clone().text());
  assert.equal((await put(legacy,store)).status,400);
  assert.equal((await put({...legacy,inventory:full.inventory},[...store,{...store[0],uid:'extra-storage'}])).status,400);
 }finally{
  db.close();
  await new Promise(resolve=>server.close(resolve));
  for(const name of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,name));
  fs.rmdirSync(dir);
 }
});
