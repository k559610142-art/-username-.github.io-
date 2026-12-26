const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(__dirname+'/../data/gm-admin.js','utf8');
test('單人精確 ID、遲到回應、取消、切換全體與帶入角色',async()=>{
 const scope={value:'one'},id={value:''},target={},check={},send={},form={dataset:{kind:'gift'},elements:{scope},querySelector:s=>s.includes('button')?send:null};
 const nodes={'#gm-gift form':form,'#gift-character-id':id,'#gift-check':check,'#target':target,'#gift-person':{},'#player-search':{}};
 const sent=[],p={characterId:'hero-1',name:'甲',role:'法師',userId:'account'};
 let okay=false,late,extra={},ready=false;
 const c={document:{querySelector:k=>nodes[k],querySelectorAll:()=>[form]},catalog:new Map([['weapon:1','長劍'],['armor:21230','耶誕鈴鐺']]),gearCatalog:new Map([['weapon:1',{}],['armor:21230',{}]]),statusLine:{},retries:new WeakMap(),crypto:require('node:crypto'),confirm:()=>okay,showError(){},
 FormData:class{*[Symbol.iterator](){yield*Object.entries({scope:scope.value,item:'diamonds',quantity:'10',reason:'測試',...extra})}},
 rpc:async(name,data)=>{if(name==='tm_gm_gift_enchant_limit'){if(!ready)throw Error('Could not find the function public.tm_gm_gift_enchant_limit');return 15;}if(name==='tm_gm_action'){sent.push(data.p_payload);return {recipients:1}}if(data.p_character_id==='wait')return new Promise(r=>late=r);return [p]}};
 vm.runInNewContext('let selected=null;'+src.slice(src.indexOf('const giftForm=')),c);
 const submit=()=>form.onsubmit({preventDefault(){}});
 id.value='wait';const pending=check.onclick();id.value='hero';id.oninput();late([p]);await pending;
 okay=true;await submit();assert.equal(sent.length,0);
 id.value='hero-1';id.oninput();okay=false;await submit();assert.equal(sent.length,0);
 okay=true;await submit();assert.equal(sent[0].characterId,p.characterId);assert.equal(sent[0].userId,p.userId);
 scope.value='all';scope.onchange();assert.equal(id.disabled,true);await submit();assert.equal(sent[1].scope,'all');assert.ok(!sent[1].userId);
 // 強化值：後台未更新時不發放（避免默默送出 +0）；更新後才帶入，+0 不帶欄位
 let shown;c.showError=e=>{shown=e.message;};extra={item:'weapon:1',enchant:'7',quantity:'1'};await submit();assert.equal(sent.length,2);assert.match(shown,/尚未發放/);
 ready=true;await submit();assert.equal(sent.length,3);assert.equal(sent[2].enchant,'7');
 extra={...extra,enchant:'0'};await submit();assert.ok(!('enchant' in sent[3]));
 for(const bad of [{item:'weapon:1',enchant:'16'},{item:'armor:21230',enchant:'10'},{item:'diamonds',enchant:'1'}]){extra={quantity:'1',...bad};await submit();assert.equal(sent.length,4,JSON.stringify(bad));}
 extra={};
 c.selectGiftPlayer(p);assert.equal(scope.value,'one');assert.equal(id.value,p.characterId);
});
test('離線名冊只接受完整 ID 且需 GM 權限',async()=>{
 const {PGlite}=require('@electric-sql/pglite'),db=new PGlite();
 try{
 await db.exec(`create role anon;create role authenticated;create table tm_player_rosters(user_id text,characters jsonb);
 insert into tm_player_rosters values('u','[{"id":"abc-12","name":"甲","role":"法師"},{"id":"abc-123","name":"乙"}]');
 create function tm_require_gm() returns void language plpgsql as $$begin raise exception 'GM required';end;$$;`);
 await db.exec(fs.readFileSync(__dirname+'/supabase/tianmo-gm-gift-recipient.sql','utf8'));
 const find=async id=>(await db.query('select tm_gm_gift_recipient($1) as data',[id])).rows[0].data;
 await assert.rejects(find('abc-12'),/GM required/);
 await db.exec('create or replace function tm_require_gm() returns void language plpgsql as $$begin return;end;$$;');
 assert.deepEqual(await find('abc'),[]);assert.equal((await find('abc-12'))[0].name,'甲');
 }finally{await db.close()}
});