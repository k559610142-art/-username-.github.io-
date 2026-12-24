// Per-character allowlist. Inventory conversion participates in the same save transaction.
const AutoSell=(()=>{
 const money='etcitem:40308',protectedItems=new Set(AUTO_SELL_DATA.protectedItems),catalog=new Map(INTERFACE_CATALOG.items.map(i=>[i.kind+':'+i.id,i]));let state={enabled:false,keys:[]},host=null,owner='',message='',query='',drawerOpen=false,saleKey=null;
 function validate(value){return {enabled:value?.enabled===true,keys:Array.isArray(value?.keys)?[...new Set(value.keys.filter(k=>typeof k==='string'&&k!==money&&catalog.has(k)))].slice(0,2000):[]};}
 function activate(value){state=validate(value);owner=window.activeCharacterId||'';close();}
 function action(key){if(window.MonsterPetCollars?.byKey.has(key))return {kind:'keep',price:0};const price=AUTO_SELL_DATA.prices[key]??(key.startsWith('etcitem:')?DOLL_RESALE_PRICES.get(Number(key.slice(8))):undefined);if(Number.isSafeInteger(price)&&price>=0)return {kind:'sell',price};return protectedItems.has(key)?{kind:'keep',price:0}:{kind:'delete',price:0};}
 function label(key){const a=action(key);return a.kind==='sell'?'販賣 '+a.price.toLocaleString()+' 天幣／個':a.kind==='delete'?'無法販賣 → 刪除':'禁止刪除 → 保留';}
 function restockKeys(){
  return new Set([...(window.AssistSystem?.offlineRestock?.()||[]),...(window.AutoPotion?.offlineRestock?.()||[])].map(o=>o.key));
 }
 function convert(rows){
  if(!state.enabled||owner!==window.activeCharacterId)return {rows,total:0};const selected=new Set(state.keys),kept=[];let total=0,supplies;
  for(const row of rows){if(row.key===money||row.slot||window.MonsterCards?.has(row)||row.awakening||row.enchant||row.soul||row.weaponBlessing||!selected.has(row.key)||(supplies??=restockKeys()).has(row.key)){kept.push(row);continue;}// 2026-11-22 穿戴中、強化過（+N）、BOSS 附魔的裝備不自動賣
const a=action(row.key);if(a.kind==='keep'){kept.push(row);continue;}total+=a.price*row.count;if(!Number.isSafeInteger(total)||total>2147483647)return {error:'自動販賣超過天幣上限，物品未處理。'};}
  return {rows:kept,total};
 }
 function processRows(rows){const result=convert(rows);if(result.error)return result;const next=result.rows.map(e=>({...e}));if(result.total){const coins=next.find(e=>e.key===money&&!e.slot);if(coins){if(coins.count+result.total>2147483647)return {error:'天幣已達上限，物品未處理。'};coins.count+=result.total;}else next.push({uid:globalThis.crypto?.randomUUID?.()||'autosell-'+Date.now()+'-'+Math.random(),key:money,count:result.total,slot:null});}return {rows:next,total:result.total};}
 function prepareLoot(loot){const r=convert(loot);if(r.error)return r;return {rows:r.total?[...r.rows,{key:money,count:r.total,name:'自動販賣天幣'}]:r.rows,total:r.total};}
 function commit(next){if(window.gameFlowState!=='playing'||OwnedInventory.owner!==window.activeCharacterId)return false;const old=state;state=validate(next);if(!GameEntry.saveActive()){state=old;message='設定儲存失敗，已保留原設定。';return false;}message='設定已儲存。';if(state.enabled&&!OwnedInventory.applyChange(OwnedInventory.snapshot)){message='設定已儲存，物品處理失敗；背包內容未變更。';return false;}return true;}
 function add(key){if(key===money||!catalog.has(key)||action(key).kind==='keep')return false;if(state.keys.includes(key))return true;return commit({...state,keys:[...state.keys,key]});}
 function remove(key){return commit({...state,keys:state.keys.filter(k=>k!==key)});}
 const sellingCount=key=>OwnedInventory.items.reduce((count,e)=>e.key===key&&!e.slot&&!window.MonsterCards?.has(e)&&!e.awakening&&!e.enchant&&!e.soul&&!e.weaponBlessing?count+e.count:count,0);
 function close(){host?.remove();host=null;saleKey=null;}
 const style=document.createElement('style');style.textContent=`
.auto-sell-window{position:absolute;top:1%;right:8px;z-index:50;width:min(480px,calc(100% - 16px));height:78%;max-height:620px;box-sizing:border-box;display:flex;flex-direction:column;background:#102635f5;border:2px solid #9a9474;color:#edddb4;box-shadow:0 8px 28px #0009;padding:10px 12px;pointer-events:auto;container:autosell / inline-size}
.auto-sell-heading{display:flex;align-items:center;gap:8px;cursor:move;touch-action:none}
.auto-sell-heading h2{margin:0;flex:1;font-size:20px}
.auto-sell-window button{min-height:34px;padding:4px 7px;background:#233d3d;color:#fff;border:1px solid #8b9c98;border-radius:3px;white-space:nowrap}
.auto-sell-toggle{display:flex;align-items:center;gap:5px;font-size:13px;white-space:nowrap;cursor:pointer;touch-action:auto}
.auto-sell-toggle input{width:16px;height:16px;margin:0}
.auto-sell-help{font-size:11px;line-height:1.45;margin:5px 0}
.auto-sell-search{height:30px;flex:none;box-sizing:border-box;width:100%;background:#122331;border:1px solid #778d99;color:#fff;padding:4px 8px}
.auto-sell-scroll{overflow:auto;flex:1;min-height:0;margin-top:6px;scrollbar-width:thin;scrollbar-color:#8b9c9d #233f4b}
.auto-sell-window h3{font-size:13px;margin:4px 0}
.auto-sell-grid{display:grid;grid-template-columns:minmax(0,1fr);background:#091c2680;border-top:1px solid #7290a066}
.auto-sell-row{display:grid;grid-template-columns:28px minmax(0,1fr) auto;align-items:center;gap:6px;min-height:46px;border-bottom:1px solid #7290a044;padding:4px 5px}
.auto-sell-row>img,.auto-sell-row>.item-picture{max-width:26px;max-height:26px;object-fit:contain}
.auto-sell-row strong,.auto-sell-row small{display:block;overflow-wrap:anywhere;line-height:1.25}
.auto-sell-row strong{font-size:13px}
.auto-sell-row small{font-size:11px;color:#c6d4cb;margin-top:2px}
.auto-sell-status{font-size:12px;color:#f4c76f;margin:4px 0 0}
.auto-sell-status:empty{display:none}
.auto-sell-actions{display:flex;flex-direction:column;gap:4px}
.auto-sell-sale{display:grid;grid-template-columns:1fr auto auto;align-items:center;gap:6px;padding:8px;background:#1d3443;border:1px solid #8b9c98}
.auto-sell-sale label,.auto-sell-sale output{grid-column:1/-1;overflow-wrap:anywhere}
.auto-sell-sale input{width:100%;min-width:0;height:34px;box-sizing:border-box;background:#122331;border:1px solid #778d99;color:#fff;padding:3px 6px}
.auto-sell-drawer{margin-top:6px;border:1px solid #778d9977;border-radius:4px;padding:0 4px}
.auto-sell-drawer>summary{cursor:pointer;min-height:32px;display:list-item;align-content:center;font-weight:600;font-size:13px;color:#edddb4}
.auto-sell-drawer[open]>summary{border-bottom:1px solid #778d9966;margin-bottom:4px}
.auto-sell-empty{color:#c6d4cb}
.auto-sell-window:focus-within{outline:1px solid #b7ad82}
@container autosell (min-width:340px){
 .auto-sell-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
 .auto-sell-row:nth-child(even){border-left:1px solid #7290a066}
}
`;document.head.append(style);
 function saleForm(key){
  const form=uiElement('form','auto-sell-sale'),item=catalog.get(key),rule=action(key),max=sellingCount(key);
  const title=uiElement('label','',item.name+'（可售 '+max+' 個）');
  const quantity=uiElement('input');quantity.type='number';quantity.min='1';quantity.max=String(max);quantity.step='1';quantity.value='1';
  quantity.setAttribute('aria-label','販售數量');
  const total=uiElement('output'),confirm=uiElement('button','','確認販售'),cancel=uiElement('button','','取消');
  confirm.type='submit';cancel.type='button';cancel.onclick=()=>{saleKey=null;render();};
  const valid=count=>Number.isSafeInteger(count)&&count>0&&count<=sellingCount(key)&&count*rule.price<=2147483647;
  const update=()=>{const count=quantity.valueAsNumber;confirm.disabled=!valid(count);total.textContent=valid(count)?'可得 '+(count*rule.price).toLocaleString()+' 天幣':'請輸入有效的販售數量。';};
  quantity.oninput=update;
  form.onsubmit=event=>{
   event.preventDefault();
   const count=quantity.valueAsNumber;
   if(window.gameFlowState!=='playing'||OwnedInventory.owner!==window.activeCharacterId||!valid(count))return update();
   message=OwnedInventory.trade(key,count,count*rule.price,true);
   if(!message){message='已販售 '+item.name+' ×'+count+'，獲得 '+(count*rule.price).toLocaleString()+' 天幣。';saleKey=null;}
   render();
  };
  form.append(title,quantity,confirm,cancel,total);update();return form;
 }
 function render(){if(!host)return;const body=host.querySelector('.auto-sell-scroll'),toggle=host.querySelector('input[type=checkbox]');toggle.checked=state.enabled;host.querySelector('.auto-sell-status').textContent=message;body.replaceChildren();
  if(saleKey)body.append(saleForm(saleKey));
  const supplies=restockKeys();
  const row=(target,key,chosen,held)=>{const item=catalog.get(key);if(!item)return;const r=uiElement('div','auto-sell-row'),info=uiElement('div'),name=uiElement('strong','',item.name),detail=uiElement('small','',supplies.has(key)?'自動補貨中，暫停自動販賣與刪除':label(key)),b=uiElement('button','',chosen?'移除':'加入'),actions=uiElement('div','auto-sell-actions');b.type='button';b.dataset.itemKey=key;b.dataset.command=chosen?'remove':'add';b.disabled=!chosen&&action(key).kind==='keep';b.onclick=()=>{chosen?remove(key):add(key);render();};actions.append(b);
   if(held&&action(key).kind==='sell'&&sellingCount(key)>0){const sell=uiElement('button','','販售');sell.type='button';sell.onclick=()=>{saleKey=key;message='';render();body.scrollTop=0;body.querySelector('.auto-sell-sale input').focus();};actions.append(sell);}
   info.append(name,detail);const picture=itemIcon(item);picture.loading="eager";r.append(picture,info,actions);target.append(r);};
  const grid=(target,keys,chosen,held=false)=>{if(!keys.length)return;const list=uiElement('div','auto-sell-grid');for(const key of keys)row(list,key,chosen(key),held);target.append(list);};
  const held=[...new Set(OwnedInventory.items.map(e=>e.key))].filter(k=>k!==money&&catalog.has(k)),matching=k=>!query||catalog.get(k).name.includes(query);
  body.append(uiElement('h3','','身上道具（'+held.length+'）'));
  const heldVisible=held.filter(matching);grid(body,heldVisible,key=>state.keys.includes(key),true);
  if(!heldVisible.length)body.append(uiElement('p','auto-sell-help auto-sell-empty',query?'身上沒有符合搜尋的道具。':'身上沒有可加入的道具。'));
  const drawer=uiElement('details','auto-sell-drawer'),summary=uiElement('summary','','自動販賣清單（'+state.keys.length+'）');drawer.open=drawerOpen;drawer.addEventListener('toggle',()=>{if(drawer.isConnected)drawerOpen=drawer.open;});drawer.append(summary);
  grid(drawer,state.keys.filter(matching),()=>true);
  if(!state.keys.length)drawer.append(uiElement('p','auto-sell-help','尚未加入物品。'));
  if(query){const candidates=[...catalog.keys()].filter(k=>k!==money&&!state.keys.includes(k)&&!held.includes(k)&&matching(k));drawer.append(uiElement('h3','','搜尋其他道具'));grid(drawer,candidates.slice(0,80),()=>false);if(candidates.length>80)drawer.append(uiElement('p','auto-sell-help','符合 '+candidates.length+' 筆，請輸入更完整的名稱。'));}
  body.append(drawer);
 }
 function open(){if(window.gameFlowState!=='playing')return false;if(host){host.style.zIndex=String(FloatingWindows.frontLevel());return true;}message='';query='';drawerOpen=false;host=uiElement('section','auto-sell-window');host.setAttribute('role','dialog');host.setAttribute('aria-label','自動販賣設定');host.style.zIndex=String(FloatingWindows.frontLevel());const heading=uiElement('div','auto-sell-heading'),title=uiElement('h2','','自動販賣'),x=uiElement('button','','×');x.type='button';x.setAttribute('aria-label','關閉自動販賣設定');x.onclick=close;const enabled=uiElement('label','auto-sell-toggle'),check=uiElement('input');check.type='checkbox';check.setAttribute('aria-label','啟用自動販賣');check.onchange=()=>{commit({...state,enabled:check.checked});render();};enabled.append(check,document.createTextNode('啟用自動販賣'));heading.append(title,enabled,x);
  const help=uiElement('p','auto-sell-help','開啟後立即處理清單中目前持有及之後取得的同類物品。0 元照價賣出；無收購價則刪除。已穿戴、強化過（+N）或有 BOSS 附魔的裝備保留。收購價依 DB，複數商人取最高價。'),search=uiElement('input','auto-sell-search'),body=uiElement('div','auto-sell-scroll'),status=uiElement('p','auto-sell-status');search.type='search';search.placeholder='搜尋全部道具，加入自動處理清單';search.setAttribute('aria-label','搜尋自動販賣道具');search.oninput=()=>{query=search.value.trim();drawerOpen=!!query;render();};host.append(heading,help,search,body,status);host.addEventListener('pointerdown',e=>{host.style.zIndex=String(FloatingWindows.frontLevel());e.stopPropagation();});host.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopImmediatePropagation();close();}});let drag=null;heading.onpointerdown=e=>{if(e.target.closest('button,label'))return;const r=host.getBoundingClientRect(),g=game.getBoundingClientRect();drag={x:e.clientX,y:e.clientY,left:r.left-g.left,top:r.top-g.top};heading.setPointerCapture(e.pointerId);};heading.onpointermove=e=>{if(!drag)return;host.style.right='auto';host.style.left=Math.max(0,Math.min(game.clientWidth-host.offsetWidth,drag.left+e.clientX-drag.x))+'px';host.style.top=Math.max(0,Math.min(game.clientHeight-40,drag.top+e.clientY-drag.y))+'px';};heading.onpointerup=()=>drag=null;heading.onpointercancel=()=>drag=null;game.append(host);render();return true;
 }
 new MutationObserver(()=>{if(window.gameFlowState!=='playing')close();}).observe(document.body,{attributes:true,subtree:true,attributeFilter:['data-flow']});
 return {activate,open,close,add,remove,action,label,processRows,prepareLoot,setEnabled:value=>commit({...state,enabled:value===true}),get snapshot(){return {enabled:state.enabled,keys:[...state.keys]};}};
})();window.AutoSell=AutoSell;

