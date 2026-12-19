const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('奇岩告示牌隨地圖移動、公告金額與關閉',async()=>{
 class Element{
  children=[]; selectors=new Map();style={};
  append(...items){this.children.push(...items)}
  replaceChildren(){this.children=[]}
  addEventListener(){}
  setAttribute(){}
  querySelector(key){if(!this.selectors.has(key))this.selectors.set(key,new Element());return this.selectors.get(key)}
  showModal(){this.open=true}
  close(){this.open=false}
 }
 const document=new Element();document.head=new Element();document.createElement=()=>new Element();
 const window={activeMapId:4},ctx=vm.createContext({document,window,clearTimeout,setTimeout:()=>0,project(x,y){
  assert.deepEqual([x,y],[33438,32799]);return [200,150];
 }});
 for(const name of ['server-funding','giran-notice-board'])
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',name+'.js'),'utf8'),ctx);
 const [board,dialog]=document.querySelector('.game').children;
 assert.doesNotMatch(dialog.innerHTML,/<header\b/);
 assert.match(dialog.innerHTML,/關閉 ×<\/button>.*funds-content/);
 const view={zoom:1,ox:0,oy:0,width:800,height:600};
 const draw=()=>window.GiranNoticeBoard.draw(view,true);
 draw();assert.equal(board.hidden,false);
 const click=()=>board.onclick({stopPropagation(){}});
 click();assert.equal(dialog.open,true);
 const cards=dialog.querySelector('article');
 assert.equal(cards.children[1].children[1],'尚未公布');
 dialog.querySelector('button').onclick();assert.equal(dialog.open,false);
 Object.assign(window.ServerFunding,{balance:0,sponsors:['甲','乙'],expenses:['資料庫','主機']});
 click();assert.deepEqual(cards.children.map(el=>el.children[1]),['甲、乙','0','資料庫\n主機']);
 dialog.close();
 window.TmCloud={signedIn:true,fundingNotice:async()=>({sponsors:['玩家'],expenses:[{name:'主機',amount:200}],balance:1500,updatedAt:'2026-12-19'})};
 click();await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(cards.children.map(el=>el.children[1]),['玩家','NT$ 1,500','主機　NT$ 200']);
 view.ox=-1000;draw();assert.equal(board.hidden,true);
 window.activeMapId=0;view.ox=0;draw();assert.equal(board.hidden,true);assert.equal(dialog.open,false);
});
