const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
function fixture({inventory=[],warehouse=[],cards,cloud=null}={}){
 const catalog=[{kind:'weapon',id:1,type:'sword'},{kind:'weapon',id:2,type:'dagger'},{kind:'armor',id:1,type:'helm'},{kind:'armor',id:2,type:'ring'},{kind:'armor',id:3,type:'ring'},{kind:'armor',id:4,type:'ring'},{kind:'armor',id:5,type:'amulet'},{kind:'etcitem',id:40308}];
 const definitions={'etcitem:40308':{stackable:true,bless:1}};for(const i of catalog)definitions[i.kind+':'+i.id]??={stackable:false,bless:1};
 let failSave=false,saves=0;const toasts=[];
 const context={console,crypto:require('node:crypto').webcrypto,localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
  activeCharacterId:'hero',activeCharacterLevel:90,gameFlowState:'playing',job:'騎士',hp:100,maxHp:1000,mp:20,maxMp:100,worldX:0,worldY:0,
  INTERFACE_CATALOG:{items:catalog},ITEM_USE_RULES:{definitions,handlers:{}},DBGameRules:{syncVitals(){},automaticSkills:(r,l,s)=>s},
  CharacterActions:{weapon:'unarmed',available:{weapons:['unarmed']},dead:false,reset(){}},GameEntry:{characters:[],saveActive(){saves++;return !failSave;}},
  characterMovementBlocked:()=>false,movementAnimating:()=>false,characterAttackBlocked:()=>false,PlayerGrowth:{apply:()=>true,advance:(r,g)=>g,levelUp:(...a)=>a.at(-1)},CreationRules:{canEquip:()=>true},PlayerProgression:{maxExperience:1e12,levelFor:()=>60,maxLevel:99},PlayerRangedRules:{meleeHitBonus:()=>0,hitBonus:()=>0,dexBonus:()=>({damage:0})},OilParasolRules:{weaponKey:'weapon:990301'},playerAttributes:{str:16,dex:14,con:16,wis:11,int:11,cha:9},playerGearRecovery:{},
  movementTime:()=>context.time,time:0,document:{querySelector:()=>({})},stats(){},toast:t=>toasts.push(t),setInterval(){},islandMonsterTemplates:{}};
 context.window=context;if(cloud)context.TmCloud=cloud;
 vm.createContext(context);
 for(const f of ['data/monster-cards-data.js','data/monster-cards.js','data/owned-inventory.js'])vm.runInContext(read(f),context);
 context.MonsterCards.restore('hero',cards);context.OwnedInventory.activate(inventory,warehouse);
 return {c:context,cards:context.MonsterCards,bag:context.OwnedInventory,toasts,fail:v=>{failSave=v;},saves:()=>saves};
}
const ctx=fixture(),defs=ctx.cards.defs,plain=v=>JSON.parse(JSON.stringify(v));
const pick=(slot,tier,skip=0)=>defs.filter(d=>d.slot===slot&&tier.includes(d.tier))[skip];
const mob=(card,extra={})=>({x:0,y:0,hp:1000,spawn:{npcId:9,npc:{name:card.mob,size:'small',exp:10},...extra}});
const coins={uid:'coins',key:'etcitem:40308',count:1000};
const cloudOf=(ledger,calls=[])=>({signedIn:true,offlineOnly:false,flush:async()=>{},monsterCards:async(action,data)=>{calls.push([action,data]);return typeof ledger==='function'?ledger(action,data):ledger;}});

test('一般卡 200、閃光 100、鑽石 100，圖檔與編號齊全',()=>{
 assert.equal(defs.length,200);assert.deepEqual(plain(defs.map(d=>d.no)),[...Array(200)].map((_,i)=>i+1));assert.equal(new Set(defs.map(d=>d.mob)).size,200);
 for(const [f,n] of [['',200],['F',100],['D',100]])assert.equal(ctx.cards.all.filter(id=>id.replace(/\d+/,'')===f).length,n);
 for(const id of ['0','201','abc','1F2','1X','01'])assert.equal(ctx.cards.parse(id),null);
 const handled=/^(petAtk|petHp|move|aspd|dodge|poison|slow|paralyze|weight|freeze|stone|sleep|killHp|killMp|exp.*|vs.+|from.+|fireHit|crit|polyHp|gold|drain|splash|heal|revive|execute|allDmg|hit|bowHit|hpr|mpr|hp|mp|ac|mr|str|dex|con|int|wis|cha|modifier_dmg|bow_modifier_dmg|sp|reduction_dmg|defense_(water|fire|wind|earth))$/;
 for(const d of defs)for(const e of d.eff)assert.match(e.k,handled,d.name);
});
// 記憶體後台：模擬 tm_monster_cards 的回應。
function backend(cards=[],removers=0){
 const b={cards:cards.map((c,i)=>({id:'c'+i,gear:null,count:1,...c})),removers,calls:[],fail:0,limited:false};
 b.cloud=cloudOf((action,data)=>{
  b.calls.push([action,data]);if(b.fail){b.fail--;throw Error('network');}
  if(action==='claim'&&!b.limited)b.cards.push({id:data.id,card:data.card,gear:null,count:1});
  if(action==='insert')b.cards.find(c=>c.id===data.id).gear=data.gear;
  if(action==='remove'&&!b.used?.has(data.request)){(b.used??=new Set()).add(data.request);b.removers--;b.cards.find(c=>c.id===data.id).gear=null;}
  return {cards:JSON.parse(JSON.stringify(b.cards)),removers:b.removers,ready:true,limited:action==='claim'&&b.limited};
 });
 return b;
}
async function online(options,b){const f=fixture({...options,cloud:b.cloud});await f.cards.load('hero');b.calls.length=0;return f;}
test('鑲嵌：部位、孔數、同種限制，位置以後台為準',async()=>{
 const id=String(pick('武器','NRE').no),b=backend([{card:id,count:2},{card:String(pick('頭盔','NRE').no)}]);
 const f=await online({inventory:[coins,{uid:'w',key:'weapon:1',count:1,slot:'weapon',socketCount:2}]},b);
 f.fail(true);assert.match(await f.cards.insert('w',id),/存檔失敗/);assert.equal(b.calls.length,0);f.fail(false);
 b.fail=1;assert.match(await f.cards.insert('w',id),/連線失敗/);assert.equal(f.cards.active().cards.length,0);
 assert.equal(await f.cards.insert('w',id),'');assert.equal(f.cards.active().cards[0].id,id);assert.equal(f.bag.items.find(r=>r.uid==='w').cards,undefined);
 assert.match(await f.cards.insert('w',id),/同一種卡片/);assert.match(await f.cards.insert('w',String(pick('頭盔','NRE').no)),/只能鑲在頭盔/);
});
test('同一種卡片全身只能一張，換穿時也會擋下',async()=>{
 const id=String(pick('飾品','NRE').no),b=backend([{card:id,gear:'a'},{card:id,gear:'n'},{card:id}]);
 const f=await online({inventory:[coins,{uid:'a',key:'armor:2',count:1,slot:'ring1',socketCount:1},{uid:'b',key:'armor:3',count:1,slot:'ring2',socketCount:1},{uid:'n',key:'armor:5',count:1,socketCount:1}]},b);
 assert.match(await f.cards.insert('b',id),/已鑲在身上/);
 assert.equal(f.bag.equip('n'),false);assert.equal(f.bag.items.find(r=>r.uid==='n').slot,undefined);
 assert.equal(f.cards.active().cards.length,1);
});
test('裝備賣掉或消失，卡片回卡片冊；鑲嵌中的卡不能寄賣',async()=>{
 const id=String(pick('武器','NRE').no),b=backend([{card:id,gear:'w'}]);
 const f=await online({inventory:[coins,{uid:'w',key:'weapon:1',count:1,socketCount:1}]},b);
 assert.equal(f.cards.counts()[id],undefined);assert.equal(f.cards.sellable().length,0);
 assert.ok(f.bag.applyChange(f.bag.snapshot.filter(r=>r.uid!=='w')));assert.equal(f.cards.counts()[id],1);
 assert.deepEqual(plain(f.cards.sellable()),[{uid:'c0',key:'monster-card:'+id,count:1}]);
});
test('改存檔變不出卡片；未登入或後台未開放時不掉落、不生效',async()=>{
 const f=fixture({inventory:[{uid:'w',key:'weapon:1',count:1,slot:'weapon',socketCount:3,cards:['2']}],cards:{own:{1:9,'1F':9},seen:['1F','x'],claims:[{id:'q',card:'999'}]}});
 assert.equal(Object.keys(f.cards.counts()).length,0);assert.equal(f.cards.active().cards.length,0);assert.equal(f.cards.pendingClaims,0);assert.equal(f.cards.seen('1F'),true);
 assert.equal(f.cards.dropList(mob(pick('武器','N'))).length,0);assert.equal(fixture().cards.snapshot(),undefined,'沒有卡片的角色不增加存檔欄位');
});
test('掉落以單號入帳，達上限的種類保留待補且不擋其他種類',async()=>{
 const n=pick('武器','N'),b=backend(),f=await online({},b);
 assert.deepEqual(plain(f.cards.dropList(mob(n)).map(d=>d.id)),[String(n.no),n.no+ctx.c.CARD_FINISH.of(n)]);
 for(const extra of [{resident:true},{ally:true},{bot:true}])assert.equal(f.cards.dropList(mob(n,extra)).length,0);
 const chance=f.cards.dropList(mob(n))[0].chance;
 assert.ok(f.cards.roll(mob(n),()=>(chance-1)/1e6).some(d=>d.key==='monster-card:'+n.no));assert.equal(f.cards.roll(mob(n),()=>chance/1e6).length,0);
 const loot=f.cards.roll(mob(n),()=>0);assert.equal(loot.length,2);
 b.fail=1;assert.ok(f.bag.reward(0,loot));assert.equal(f.bag.items.length,0);await f.cards.flushClaims();assert.equal(f.cards.pendingClaims,2);
 await f.cards.flushClaims();assert.equal(f.cards.pendingClaims,0);assert.equal(f.cards.counts()[n.no],1);assert.equal(b.calls[0][1].id,b.calls[1][1].id,'重試沿用同一單號');
 b.limited=true;b.calls.length=0;assert.ok(f.bag.reward(0,[loot[0],loot[0],loot[1]]));await f.cards.flushClaims();assert.equal(f.cards.pendingClaims,3);assert.equal(b.calls.length,2);
 await f.cards.flushClaims();assert.equal(b.calls.length,2,'10 分鐘內不重送');
});
test('BOSS 卡最多 3 張、閃光鑽石加成最多 6 張',async()=>{
 const boss=defs.filter(d=>d.tier==='B'&&d.slot==='飾品').slice(0,4),rest=defs.filter(d=>d.tier!=='B'&&d.slot==='飾品').slice(0,7);
 const gear=['ring1','ring2','ring3','ring4'].map((slot,i)=>({uid:'g'+i,key:'armor:'+(2+i%3),count:1,slot,socketCount:3}));
 const list=[...boss.map(d=>String(d.no)),...rest.map(d=>d.no+ctx.c.CARD_FINISH.of(d))].map((card,i)=>({id:'c'+i,card,gear:'g'+Math.floor(i/3)}));
 const f=fixture({inventory:gear,cloud:cloudOf({cards:list,removers:0,ready:true})});await f.cards.load('hero');
 const active=f.cards.active();assert.equal(active.bosses,Math.min(3,boss.length));assert.equal(active.bonuses,6);
});
test('拔卡：需要後台道具，斷線重試沿用同一單據',async()=>{
 const id=String(pick('武器','NRE').no),inventory=[{uid:'w',key:'weapon:1',count:1,slot:'weapon',socketCount:1}],b=backend([{card:id,gear:'w'}]);
 const f=await online({inventory},b);assert.match(await f.cards.remove('w',id),/沒有卡片移除道具/);
 b.removers=1;await f.cards.load('hero');b.calls.length=0;b.fail=1;
 assert.match(await f.cards.remove('w',id),/連線失敗/);assert.equal(f.cards.counts()[id],undefined);
 assert.equal(await f.cards.remove('w',id),'');
 assert.equal(b.calls[0][1].request,b.calls[1][1].request);assert.equal(f.cards.counts()[id],1);assert.equal(f.cards.state.removal,null);assert.equal(f.cards.removers,0);
});
test('戰鬥能力：種族傷害、減傷、經驗、中毒、直接擊敗與復活',async()=>{
 const put=async(key,extra=()=>true)=>{
  const d=defs.find(x=>x.eff.some(e=>e.k===key||e.k.startsWith(key))&&extra(x)),e=d.eff.find(x=>x.k===key||x.k.startsWith(key));
  const uid='g',f=fixture({inventory:[{uid,key:'weapon:1',count:1,slot:'weapon',socketCount:3}],cloud:cloudOf({cards:[{id:'z',card:String(d.no)+(d.tier==='B'?'':ctx.c.CARD_FINISH.of(d)),gear:uid}],removers:0,ready:true})});
  d.slot!=='武器'&&(f.cards.defs.find(x=>x.no===d.no).slot='武器');
  await f.cards.load('hero');f.damage=[];
  f.c.IslandMonsters={damage(m,n){f.damage.push(n);m.hp=Math.max(0,m.hp-n);},around:()=>[]};
  return {f,d,e};
 };
 const {f,e}=await put('vs',x=>x.eff.every(y=>!['crit','fireHit','allDmg'].includes(y.k))&&x.eff.some(y=>y.k.startsWith('vs')&&!/Small|Large/.test(y.k)));
 const race=e.k.slice(2),target=mob(defs.find(d=>d.race===race)),other=mob(defs.find(d=>d.race!==race));
 assert.equal(f.cards.outgoing(target,1000),1000+e.v*10);assert.equal(f.cards.outgoing(other,1000),1000);assert.equal(f.cards.outgoing(target,0),0);
 const g=await put('from'),r=g.e.k.slice(4);assert.equal(g.f.cards.incoming(mob(defs.find(d=>d.race===r)),1000),1000-g.e.v*10);
 const x=await put('expAll');assert.ok(x.f.cards.expRate(mob(defs[0]))>1);
 const p=await put('poison'),victim=mob(defs.find(d=>d.tier==='N'));p.f.cards.afterHit(victim,50,()=>0);
 const before=p.f.damage.length;for(let t=250;t<=8000;t+=250){p.f.c.time=t;p.f.cards.tickPoison();}
 assert.deepEqual(p.f.damage.slice(before).filter(n=>n===10).length,5);
 const k=await put('execute'),weak=mob(defs.find(d=>d.tier==='N')),boss=mob(defs.find(d=>d.tier==='B'),{boss:true});
 k.f.cards.afterHit(weak,1,()=>0);assert.equal(weak.hp,0);k.f.cards.afterHit(boss,1,()=>0);assert.ok(boss.hp>0);
 const v=await put('revive');assert.equal(v.f.cards.revive(()=>.99),0);assert.equal(v.f.cards.revive(()=>0),300);assert.equal(v.f.cards.revive(()=>0),0);
});
