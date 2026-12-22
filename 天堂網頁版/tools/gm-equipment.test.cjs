const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(__dirname+'/../'+p,'utf8');
test('GM 穿戴卡片使用遊戲資料，重新讀取只更新同帳號同角色',async()=>{
 const node=()=>({append(...children){this.children=children},replaceChildren(...children){this.children=children}});
 const c={document:{createElement:node},console};c.window=c;vm.createContext(c);
 for(const [,file] of read('gm.html').matchAll(/src="(data\/[\w-]+\.js)\?/g)){
  const src=read(file);
  vm.runInContext(file==='data/gm-admin.js'?src.slice(src.indexOf('const equipmentSlotLabels'),src.indexOf('const types =')):src,c,{filename:file});
 }
 const weapon={key:'weapon:1',slot:'weapon',enchant:8,socketCount:3,awakening:4,weaponBlessing:'blessed',
  attributeScroll:'etcitem:56264',attributeRank:5,soul:{id:62000,lv:5}};
 const p={name:'測試',userId:'a',characterId:'1',equipment:[weapon,{...weapon,slot:null}]};
 const [refresh,info,defense,grid]=c.equippedPanel({...p,defense:{ac:-117,mr:108,reduction:4,magicReduction:2,at:'2026-12-20T00:00:00Z'}}).children;
 assert.match(defense.textContent,/AC -117 .*MR 108/);
 const key=vm.runInContext("Array.from(gearCatalog.keys()).find(k=>k.startsWith('armor:'))",c);
 const base=c.gearDefense({key});
 const boosted=c.gearDefense({key,enchant:6,weaponBlessing:'blessed',awakening:4});
 assert.equal(boosted.ac,base.ac-10);assert.equal(boosted.mr,base.mr+3);
 assert.equal(grid.children.length,1);
 for(const label of ['武器','+8','祝福','3/3','超脫','焚天','火 5 階','LV5惡魔','風之枷鎖'])assert.ok(grid.children[0].textContent.includes(label),label);
 c.rpc=async()=>[{...p,userId:'b'},{...p,characterId:'2'},{...p,equipment:[{slot:'armor',key:'armor:1',enchant:-1,bless:2,unid:true}]}];
 await refresh.onclick();
 assert.match(defense.textContent,/尚未回報/);
 assert.match(grid.children[0].textContent,/盔甲｜-1 .*\n.*未鑑定.*詛咒/);
 c.rpc=async()=>[{...p,equipment:[]}];await refresh.onclick();
 assert.equal(grid.children.length,0);assert.match(info.textContent,/0 件/);
});
test('連線回報防禦只寫入自己的角色，登出後仍可查詢',async()=>{
 const db=new (require('@electric-sql/pglite').PGlite)();
 try{
  await db.exec(`create role anon;create role authenticated;create schema auth;
   create table auth.users(id uuid primary key);
   create function auth.uid() returns uuid language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;
   insert into auth.users values(auth.uid());
   create table tm_player_rosters(user_id uuid,characters jsonb);
   insert into tm_player_rosters values(auth.uid(),'[{"id":"one","name":"test"}]');
   create table tm_character_progress(user_id uuid,character_id text,experience bigint,checkpoint jsonb);
   create table tm_beta_account_assets(user_id uuid,snapshot jsonb);
   create function tm_require_gm() returns void language plpgsql as $$begin return;end$$;
   create function tm_character_base_vitals(jsonb,bigint,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;`);
  for(const file of ['online-players','defense'])await db.exec(read('tools/supabase/tianmo-gm-'+file+'.sql'));
  await db.exec(`select tm_update_player_presence('one',auth.uid(),true,'{"ac":-117,"mr":108,"reduction":2,"magicReduction":4}');
   select tm_update_player_presence('two',auth.uid(),true,'{"ac":-123,"mr":99,"reduction":0,"magicReduction":1}');
   select tm_update_player_presence('one',auth.uid(),false);`);
  const result=await db.query("select tm_gm_find_players('test')#>'{0,defense}' d,count(*) n from tm_gm_defense");
  assert.equal(Number(result.rows[0].n),1);assert.equal(result.rows[0].d.ac,-117);assert.equal(result.rows[0].d.mr,108);
 }finally{await db.close();}
});
