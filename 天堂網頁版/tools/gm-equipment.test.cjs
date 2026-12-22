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
 const [refresh,info,grid]=c.equippedPanel(p).children;
 assert.equal(grid.children.length,1);
 for(const label of ['武器','+8','祝福','3/3','超脫','焚天','火 5 階','LV5惡魔','風之枷鎖'])assert.ok(grid.children[0].textContent.includes(label),label);
 c.rpc=async()=>[{...p,userId:'b'},{...p,characterId:'2'},{...p,equipment:[{slot:'armor',key:'armor:1',enchant:-1,bless:2,unid:true}]}];
 await refresh.onclick();
 assert.match(grid.children[0].textContent,/盔甲｜-1 .*\n.*未鑑定.*詛咒/);
 c.rpc=async()=>[{...p,equipment:[]}];await refresh.onclick();
 assert.equal(grid.children.length,0);assert.match(info.textContent,/0 件/);
});
