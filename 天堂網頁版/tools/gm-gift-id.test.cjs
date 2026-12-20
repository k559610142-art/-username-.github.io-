const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const src=fs.readFileSync(__dirname+'/../data/gm-admin.js','utf8');
test('單人精確 ID、遲到回應、取消、切換全體與帶入角色',async()=>{
 const scope={value:'one'},id={value:''},target={},check={},send={},form={dataset:{kind:'gift'},elements:{scope},querySelector:s=>s.includes('button')?send:null};
 const nodes={'#gm-gift form':form,'#gift-character-id':id,'#gift-check':check,'#target':target,'#gift-person':{},'#player-search':{}};
 const sent=[],p={characterId:'hero-1',name:'甲',role:'法師',userId:'account'};
 let okay=false,late;
 const c={document:{querySelector:k=>nodes[k],querySelectorAll:()=>[form]},catalog:new Map(),statusLine:{},retries:new WeakMap(),crypto:require('node:crypto'),confirm:()=>okay,showError(){},
 FormData:class{*[Symbol.iterator](){yield*Object.entries({scope:scope.value,item:'diamonds',quantity:'10',reason:'測試'})}},
 rpc:async(name,data)=>{if(name==='tm_gm_action'){sent.push(data.p_payload);return {recipients:1}}if(data.p_character_id==='wait')return new Promise(r=>late=r);return [p]}};
 vm.runInNewContext('let selected=null;'+src.slice(src.indexOf('const giftForm=')),c);
 const submit=()=>form.onsubmit({preventDefault(){}});
 id.value='wait';const pending=check.onclick();id.value='hero';id.oninput();late([p]);await pending;
 okay=true;await submit();assert.equal(sent.length,0);
 id.value='hero-1';id.oninput();okay=false;await submit();assert.equal(sent.length,0);
 okay=true;await submit();assert.equal(sent[0].characterId,p.characterId);assert.equal(sent[0].userId,p.userId);
 scope.value='all';scope.onchange();assert.equal(id.disabled,true);await submit();assert.equal(sent[1].scope,'all');assert.ok(!sent[1].userId);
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