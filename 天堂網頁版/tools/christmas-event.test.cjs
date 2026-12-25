const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const plain=x=>JSON.parse(JSON.stringify(x));
function load(extra={}){const c={Date,console,...extra};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(__dirname+'/../data/christmas-event.js','utf8'),c);return c;}
const mobAt=(mapId,x,y,spawn={})=>({x,y,spawn:{mapId,...spawn}}),wild={kind:'L1Monster'};
test('麋鹿之心只在活動期間、歐瑞與水晶洞穴的一般怪物掉落',()=>{
 const {ChristmasEvent:E}=load(),on=E.start+1;
 for(const m of [mobAt(4,34122,32415),mobAt(4,33856,32192),mobAt(72,32743,32833),mobAt(73,1,1),mobAt(74,1,1)])assert.deepEqual(plain(E.drops(m,wild,on)),[{id:350101,min:1,max:1,chance:50000,fixedRate:true}]);
 for(const m of [mobAt(4,33500,32740),mobAt(4,34122,32800),mobAt(4),mobAt(75,32743,32833),mobAt(0,34122,32415)])assert.equal(E.drops(m,wild,on).length,0);
 for(const flag of ['resident','ally','bot','quest','decoration','arena'])assert.equal(E.drops(mobAt(72,1,1,{[flag]:true}),wild,on).length,0);
 assert.equal(E.drops(mobAt(72,1,1),{kind:'L1Merchant'},on).length,0);
 // 離線掛機：沒有座標時看 eventArea 與推算的擊殺時間
 const off=(mapId,more)=>E.drops({spawn:{mapId},...more},wild).length;
 assert.equal(off(4,{eventArea:true,killedAt:on}),1);assert.equal(off(4,{eventArea:false,killedAt:on}),0);assert.equal(off(4,{killedAt:on}),0);assert.equal(off(72,{killedAt:on}),1);assert.equal(off(72,{killedAt:E.end}),0);assert.equal(off(4,{eventArea:true,killedAt:E.start-1}),0);
 assert.equal(E.drops({spawn:{mapId:4,point:[34122,32415]}},wild,on).length,1);
 assert.equal(E.drops(mobAt(72,1,1),wild,E.start-1).length,0);assert.equal(E.drops(mobAt(72,1,1),wild,E.end-1).length,1);assert.equal(E.drops(mobAt(72,1,1),wild,E.end).length,0);
});
test('每一級消耗遞增、能力不減少，且只加在耶誕鈴鐺',()=>{
 const {ChristmasEvent:E}=load(),base={kind:'armor',id:21230,bonuses:{hp:0,mp:0},sourceRules:{dmg_modifier:5,bow_dmg_modifier:5,add_sp:4,m_def:12,damage_reduction:4}};
 assert.equal(E.max,9);assert.equal(E.levels.reduce((n,l)=>n+l.cost,0),1100);
 for(let n=1;n<=9;n++){assert.ok(E.levels[n].cost>E.levels[n-1].cost);for(const k of ['hp','mp','dmg','hit','sp','mr','dr'])assert.ok((E.levels[n][k]||0)>=(E.levels[n-1][k]||0));}
 const top=E.present(base,{enchant:9});
 assert.deepEqual([top.bonuses.hp,top.bonuses.mp,top.sourceRules.dmg_modifier,top.sourceRules.bow_dmg_modifier,top.sourceRules.hit_modifier,top.sourceRules.add_sp,top.sourceRules.m_def,top.sourceRules.damage_reduction],[500,220,13,13,6,8,24,8]);
 assert.equal(base.sourceRules.dmg_modifier,5);assert.equal(E.present(base,{enchant:12}).bonuses.hp,500);assert.equal(E.present(base,{}),base);
 const ring={...base,id:20278};assert.equal(E.present(ring,{enchant:9}),ring);
});
test('強化扣對數量；不足、太遠、重複點擊、儲存失敗與滿級都不消耗',()=>{
 let rows=[{uid:'b',key:'armor:21230',count:1,slot:'talisman3'},{uid:'h1',key:'etcitem:350101',count:4},{uid:'h2',key:'etcitem:350101',count:30},{uid:'l',key:'etcitem:350101',count:9999,locked:true}],save=true;
 const c=load({gameFlowState:'playing',activeMapId:4,worldX:34058,worldY:32276,CharacterActions:{dead:false},OwnedInventory:{get snapshot(){return plain(rows)},applyChange(n){if(!save)return false;rows=plain(n);return true}}}),E=c.ChristmasEvent;
 const before=plain(rows);save=false;assert.equal(E.enhance('b',0).ok,false);save=true;c.worldX=34000;assert.equal(E.enhance('b',0).ok,false);c.worldX=34058;assert.equal(E.enhance('b',3).ok,false);assert.equal(E.enhance('h1',0).ok,false);assert.deepEqual(rows,before);
 assert.ok(E.enhance('b',0).ok);assert.deepEqual(rows.map(r=>[r.uid,r.count,r.enchant]),[['b',1,1],['h2',24,undefined],['l',9999,undefined]]);
 assert.equal(E.enhance('b',0).ok,false);assert.ok(E.enhance('b',1).ok);assert.equal(rows.find(r=>r.uid==='h2').count,4);assert.equal(E.enhance('b',2).ok,false);
 rows.find(r=>r.uid==='h2').count=1070;for(let n=2;n<9;n++)assert.ok(E.enhance('b',n).ok);
 assert.equal(rows.find(r=>r.uid==='b').enchant,9);assert.equal(rows.some(r=>r.uid==='h2'),false);assert.equal(E.enhance('b',9).ok,false);
});
