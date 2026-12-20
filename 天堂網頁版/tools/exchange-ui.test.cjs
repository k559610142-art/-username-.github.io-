const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
test('鑽石交易所介面：可選裝備及道具、排除已穿戴及天幣、上架總價、名額與領款',async()=>{
 function element(tag){
  return {tag,children:[],selectedIndex:0,setAttribute(){},classList:{toggle(){}},focus(){},
   append(...nodes){this.children.push(...nodes)},replaceChildren(){this.children=[]},
   querySelector(sel){return all(this).find(n=>n.className===sel.slice(1))}};
 }
 const root=element('main'),all=(n=root)=>[n,...n.children.flatMap(all)];
 const click=text=>all().find(n=>n.textContent===text).onclick();
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const items=[{uid:'w',key:'weapon:1',count:1,enchant:5},{uid:'p',key:'etcitem:40010',count:8},
  {uid:'g',key:'etcitem:40308',count:20},{uid:'x',key:'weapon:1',count:1,slot:'weapon'}];
 const auctions=[],actions=[];
 const ctx={setTimeout(){},clearTimeout(){},GameEntry:{characters:[{id:'a',diamonds:5}]},crypto,confirm:()=>true,addEventListener(){},gameFlowState:'playing',activeCharacterLevel:30,activeCharacterId:'a',
 document:{createElement:element,querySelector:()=>root,addEventListener(){}},OwnedInventory:{items,canDiscard:()=>true},
 INTERFACE_CATALOG:{items:[{kind:'weapon',id:1,name:'測試劍'},{kind:'etcitem',id:40010,name:'藥水'}]},
 TmCloud:{signedIn:true,myTradeAccess:async()=>true,exchange:async(action,data)=>{
  if(action==='board')return {auctions};
  actions.push([action,data]);
  if(action==='list')auctions.push({id:data.requestId,own:true,price:data.price,item:{...items[1],count:data.count},currency:'diamond',expires:Date.now()+60000});
 }}};
 ctx.window=ctx;
 for(const file of ['exchange-items','diamond-commerce'])vm.runInNewContext(fs.readFileSync(__dirname+'/../data/'+file+'.js','utf8'),ctx);
 ctx.DiamondCommerce.open('exchange');await tick();assert.ok(all().some(n=>n.textContent==='待售道具　0 / 10'));
 assert.deepEqual(all().filter(n=>n.tag==='option').map(n=>n.textContent),['+5 測試劍 × 1','藥水 × 8']);
 const form=all().find(n=>n.tag==='form'),select=form.children[0];
 select.selectedIndex=1;select.onchange();
 const [qty,price]=all().filter(n=>n.tag==='input');qty.value='5';price.value='40';
 price.oninput();assert.ok(all().some(n=>n.textContent?.includes('淨收入 33 鑽')));
 form.onsubmit({preventDefault(){}});await tick();
 assert.equal(actions[0][1].price,40);assert.equal(actions[0][1].count,5);
 assert.ok(!all().some(n=>n.tag==='form'));assert.ok(all().some(n=>n.textContent==='下架'));
 auctions[0].sold=true;click('重新整理');await tick();click('領取鑽石');await tick();assert.equal(actions[1][0],'claim');
});
