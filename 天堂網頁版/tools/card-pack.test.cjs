const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const pack=require('../data/card-pack-data.js'),products=require('../data/diamond-shop-data.js');
const sql=read('tools/supabase/tianmo-card-pack.sql'),cardSql=read('tools/supabase/tianmo-monster-cards.sql');
const c={window:{}};vm.runInNewContext(read('data/monster-cards-data.js'),c);
const defs=c.window.MONSTER_CARDS,finish=c.window.CARD_FINISH;
const pool=[...defs.map(d=>String(d.no)),...['F','D'].flatMap(f=>defs.filter(d=>finish.of(d)===f).map(d=>d.no+f))];

test('卡包編號、商城售價與 400 張卡片獎池',()=>{
 assert.equal(pack.id,990204);assert.equal(pack.key,'etcitem:990204');
 assert.deepEqual(products.find(x=>x.itemId===pack.id),{itemId:990204,count:1,cost:10});
 assert.equal(new Set(pool).size,400);assert.equal(pool.filter(x=>x.endsWith('F')).length,100);assert.equal(pool.filter(x=>x.endsWith('D')).length,100);
 const context={};context.window=context;vm.createContext(context);
 for(const f of ['interface-catalog','item-use-data','db-native-catalog','card-pack-data'])vm.runInContext(read('data/'+f+'.js'),context);
 const item=vm.runInContext('INTERFACE_CATALOG.items.find(i=>i.kind==="etcitem"&&i.id===990204)',context);
 assert.equal(item.name,'卡片抽卡包');assert.equal(context.ITEM_USE_RULES.definitions[pack.key].stackable,true);
 assert.match(read('tools/supabase/tianmo-gm-items.sql'),/\[990201,990205\)/);
});
test('後台 F/D 白名單與遊戲卡冊相符，1,000 籤的階級分配與標示一致',()=>{
 for(const f of ['F','D']){
  const line=cardSql.split(/\r?\n/).find(l=>l.includes("p_card like '%"+f+"'"));
  const numbers=line.match(/any\(array\[([^\]]+)\]\)/)[1].split(',').map(Number);
  assert.deepEqual(numbers,Array.from(defs.filter(d=>finish.of(d)===f),d=>d.no));
 }
 // 由 SQL 取出加權條件，逐張核對階級籤數與畫面標示
 const m=sql.match(/~ '\[FD\]\$' then (\d+) when \(c::integer-1\)%100<(\d+) then (\d+)\s+when \(c::integer-1\)%100<(\d+) then (\d+) else (\d+) end weight/).slice(1).map(Number);
 const weight=id=>/[FD]$/.test(id)?m[0]:(id-1)%100<m[1]?m[2]:(id-1)%100<m[3]?m[4]:m[5];
 const sums={};let total=0;
 for(const id of pool){
  const group=/[FD]$/.exec(id)?.[0]||defs.find(d=>d.no===Number(id)).tier,w=weight(id);
  assert.equal(w,pack.tickets[group],id);sums[group]=(sums[group]||0)+w;total+=w;
 }
 assert.equal(total,1000);assert.equal(pack.ticketCount,1000);
 assert.deepEqual(sums,{N:560,R:180,E:36,B:24,F:100,D:100});
 assert.deepEqual(pack.rates,{normal:56,rare:18,hero:3.6,boss:2.4,flash:10,diamond:10});
 for(const f of ['data/diamond-commerce.js','gm.html'])assert.ok(read(f).includes('普通 56%・稀有 18%・英雄 3.6%・BOSS 2.4%・閃光 10%・鑽石 10%'),f);
 assert.match(sql,/selected:=pool\[1\+random_bits%1000\]/);
 assert.match(sql,/random_bits<268435000/);
 assert.equal(268435000%1000,0);
});
test('斷線重試沿用原始開包單號；後台尚未部署不會持續扣除',async()=>{
 const src=read('data/cloud-account.js'),start=src.indexOf(' const cardPackEnabled='),end=src.indexOf(' async function getMercShopPoints(){',start);
 const records=new Map(),calls=[];let fail=true,seq=0;
 const ctx={window:{activeCharacterId:'hero',MonsterCards:{parse:id=>pool.includes(id)}},assetsEnabled:true,signedInCharacter:()=>true,offlineOnly:false,user:{id:'u'},crypto:{randomUUID:()=>String(++seq)},localStorage:{getItem:k=>records.get(k)||null,setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)},
  applyCloudBagReward:work=>work({p_character_id:'hero',p_assets_revision:1}),
  rpc:async(name,args)=>{calls.push([name,args]);if(fail)throw Error('network');return {cardId:'1F',inventory:[],assetsRevision:2};}};
 vm.createContext(ctx);vm.runInContext(src.slice(start,end)+';this.api={openCardPack,buyCardPack,pendingCardPackOpen,pendingCardPackBuy};',ctx);
 await assert.rejects(()=>ctx.api.openCardPack('p1'),/確認上次開包/);
 assert.equal(ctx.api.pendingCardPackOpen().uid,'p1');
 fail=false;assert.equal((await ctx.api.openCardPack('p2')).cardId,'1F');
 assert.equal(calls[0][1].p_request_id,calls[1][1].p_request_id);
 assert.equal(calls[1][1].p_item_uid,'p1');assert.equal(ctx.api.pendingCardPackOpen(),null);
 ctx.rpc=async()=>{const e=Error('missing');e.code='PGRST202';throw e;};
 await assert.rejects(()=>ctx.api.buyCardPack(),/未扣除/);assert.equal(ctx.api.pendingCardPackBuy(),null);
});
test('後台原子扣包、發卡、購買及 GM 數量核對',()=>{
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/if opened>=entitled then raise exception 'TM_PACK_UNISSUED'/);
 assert.match(sql,/tm_diamond_shop_receipts/);assert.match(sql,/tm_gm_warehouse_deliveries/);
 assert.match(sql,/if amount=1 then bag:=bag-pos;else bag:=jsonb_set/);
 assert.match(sql,/insert into public.tm_monster_cards\(id,user_id,claimed_by,character_id,card,source\)/);
 assert.match(cardSql,/c.source='drop'/);
 assert.match(read('tools/supabase/tianmo-diamond-shop.sql'),/when 990204 then 10 end/);
});
test('商品由 GM 後台控制販售，下架不限制已持有的卡包與已提交單據',async()=>{
 const saleSql=read('tools/supabase/tianmo-diamond-shop.sql');
 assert.match(saleSql,/create table if not exists public\.tm_card_pack_sale/);
 assert.match(saleSql,/actor uuid:=public\.tm_require_gm\(\)/);
 assert.match(saleSql,/TM_PACK_NOT_FOR_SALE/);
 assert.match(saleSql,/if replayed then[\s\S]+else\s+if p_item_id=990204 then price:=public\.tm_require_card_pack_sale\(\)/);
 assert.match(sql,/else\s+price:=public\.tm_require_card_pack_sale\(\)/);
 assert.doesNotMatch(sql.slice(sql.indexOf('create or replace function public.tm_open_card_pack')),/price:=public\.tm_require_card_pack_sale/);
 let sale=true;
 const window={activeCharacterId:'hero',TmCloud:{cardPackEnabled:true,cardPackStatus:async()=>true,cardPackSaleStatus:async()=>sale},MonsterCards:{ready:true}};
 vm.runInNewContext(read('data/card-pack.js'),{window});
 assert.equal(await window.CardPack.check(),true);assert.equal(window.CardPack.canBuy(),true);
 sale=false;assert.equal(await window.CardPack.check(),true);assert.equal(window.CardPack.canBuy(),false);
 assert.equal(window.CardPack.available(),true);
 assert.match(read('gm.html'),/id="card-pack-sale-form"/);
 assert.match(read('data/gm-admin.js'),/tm_gm_card_pack_sale/);
});
test('正式素材使用已驗證的 Storage 路徑與獨立版本',()=>{
 const manifests={self:{}};vm.runInNewContext(read('asset-versions.js'),manifests);
 for(const file of Object.values(pack.media)){
  assert.ok(file.startsWith('assets/interface/card-pack'));
  const hash=require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex').slice(0,24);
  assert.equal(manifests.self.TM_ASSET_VERSIONS[file],hash);
 }
});
