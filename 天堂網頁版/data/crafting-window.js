// 製作工匠視窗（2026-11-14）：目錄「製作」打開。配方來自 DB system_item_blend（DBGameRules.rows），
// 只列出成品和所有材料都在道具目錄（INTERFACE_CATALOG）裡的配方（其餘是伺服器自訂道具，遊戲裡沒有）。
// 分頁（2026-11-15 細分）：全部／可製作／武器／防具／飾品／藥品／卷軸／魔石／寶箱／材料／寵物／道具；搜尋成品、材料、NPC 名稱。
// 隨時隨地都能製作（DBGameRules.craft(npcId,id,true)，使用者決定），材料、等級、職業、成功率照原配方。
const CraftingWindow=(()=>{
 const el=(t,c,x)=>uiElement(t,c,x);
 const byId=new Map(INTERFACE_CATALOG.items.map(i=>[i.id,i]));
 const split=v=>String(v??'').split(',').filter(Boolean).map(Number);
 const roleCode={'王族':0,'騎士':1,'法師':2,'妖精':3};
 // 預設開「可製作」。武器、防具與精靈製作各自在目前分類內搜尋。
 const TABS=[['can','可製作'],['elf','精靈製作'],['weapon','武器'],['armor','防具'],['acc','飾品'],['arrow','箭矢'],['potion','藥品'],['scroll','卷軸'],['gem','魔石'],['material','材料'],['box','寶箱'],['pet','寵物'],['wuhun','武魂'],['item','道具']]; // 武魂分頁 2026-11-18：只有下品武魂（武魂結晶×1000）
 const category=item=>item.type==='arrow'?'arrow':DBGameRules.craftCategory(item);
 const equipmentTabs={
  weapon:[
   ['匕首','dagger'],['單手劍','sword'],['雙手劍','tohandsword'],
   ['斧錘','blunt','tohandblunt'],['長矛','spear','singlespear'],
   ['弓','bow','singlebow'],['法杖','staff','tohandstaff'],['油傘','parasol'],
   ['雙刀','edoryu'],['鋼爪','claw'],['鎖鏈劍','chainsword'],['奇古獸','kiringku']
  ],
  armor:[
   ['頭盔','helm'],['盔甲','armor'],['內衣','tshirt'],['斗篷','cloak'],
   ['手套','glove'],['盾牌','shield'],['長靴','boots'],['脛甲','pants'],['臂甲','guarder']
  ]
 };
 const elvenGroups=['weapon','armor','acc','arrow','potion','material','item'];
 const tabLabel=new Map(TABS);
 const soulTiers=['下品','上品','極品','千年','萬年','上古','四神獸'];
 const soulTier=x=>(typeof wuhunData!=='undefined'&&wuhunData.find(w=>w.id===x.item.id)?.tier)||soulTiers.find(t=>x.item.name.startsWith(t))||'其他武魂';
 const soulRank=x=>{const rank=soulTiers.indexOf(soulTier(x));return rank<0?soulTiers.length:rank;};
 let recipes=null;
 function load(){if(recipes)return recipes;recipes=[];const seen=new Set();
  for(const r of DBGameRules.craftRecipes()){const item=byId.get(r.new_item),mats=split(r.materials);
   if(!item||!mats.length||mats.some(id=>!byId.has(id)))continue;
   const signature=JSON.stringify(Object.keys(r).sort().filter(k=>!['id','action','note','npcname'].includes(k)).map(k=>[k,r[k]]));if(seen.has(signature))continue;seen.add(signature);
   recipes.push({r,item,cat:category(item),elven:DBGameRules.isElvenCraft(r),mats:DBGameRules.craftMaterials(r).map((m,i)=>({...m,item:byId.get(mats[i])})),
    text:(item.name+' '+r.note+' '+(DBGameRules.isElvenCraft(r)?'精靈製作 ':'')+String(r.npcname).replace(/\^/g,' ')+' '+mats.map(id=>byId.get(id).name).join(' ')).toLowerCase()});}
  return recipes;}
 const have=m=>DBGameRules.craftMaterialCount(OwnedInventory.items,m);
 const fits=x=>!(x.r.checkLevel>(window.activeCharacterLevel||1))&&!(x.r.checkClass&&x.r.checkClass!==DBGameRules.blendClass(job));
 const craftable=x=>fits(x)&&hp>x.r.hpConsume&&mp>=x.r.mpConsume&&x.mats.every(m=>have(m)>=m.count);
 // 很多成品是伺服器自訂道具、遊戲裡沒有背包圖：改顯示類別徽章（不是只有一個字）
 const BADGE={weapon:'⚔',armor:'🛡',acc:'💍',rune:'✦',doll:'🧸',wuhun:'👻',potion:'⚗',scroll:'📜',gem:'💎',box:'🎁',material:'◆',pet:'🐾',item:'📦'};
 function pic(item,cat,cls){const box=el('span',cls||'pic');const soul=!item.icon&&typeof wuhunData!=='undefined'&&wuhunData.find(w=>w.id===item.id),soulSrc=soul&&window.TdjSystems?.wuhun.image(soul);if(soulSrc){const img=el('img','');img.src=soulSrc;img.alt='';img.style.cssText='width:100%;height:100%;object-fit:contain';box.append(img);}else if(item.icon)box.append(itemIcon(item));else{box.classList.add('badge');box.append(el('b','',BADGE[cat]||'◇'));}return box;}
 const npcName=x=>String(x.r.npcname||'').replace(/\^/g,' ');
 function propertyPanel(item,enchant=0,title='物品屬性'){
  const section=el('section','craft-item-properties');section.append(el('h4','',title));
  const key=item.kind+':'+item.id,rule=ITEM_USE_RULES.definitions[key],doll=typeof gameCatalogData!=='undefined'&&gameCatalogData.dolls?.find(d=>d.id===(typeof DOLL_ID_ALIASES!=='undefined'?DOLL_ID_ALIASES[item.id]||item.id:item.id)),soul=typeof wuhunData!=='undefined'&&wuhunData.find(w=>w.id===item.id),effects=doll?.effects||soul?.fx||[];
  const rows=ItemProperties.read(item,{enchant,rule,handler:ITEM_USE_RULES.handlers[rule?.handler],armorData:typeof PLAYER_ABILITY_DATA!=='undefined'?PLAYER_ABILITY_DATA.armor[item.id]:null,effects}),list=el('dl','craft-properties-list');
  for(const row of rows)list.append(el('dt','',row.label),el('dd','',row.value));section.append(list);return section;
 }

 const css=document.createElement('style');css.textContent=`
 .craft-window{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,94%);height:min(620px,90%);display:flex;flex-direction:column;box-sizing:border-box;padding:8px 10px 10px;pointer-events:auto;color:#e8dcc0;
  background:linear-gradient(#1b1d21,#121417);border:1px solid #6e5a33;box-shadow:inset 0 0 0 1px #000,0 0 0 1px #2a2418,0 10px 30px #000c;border-radius:10px}
 .craft-window .craft-head{flex:none;display:flex;align-items:center;justify-content:center;position:relative;height:30px}
 .craft-window .craft-head h2{margin:0;font-size:17px;letter-spacing:3px;color:#f0cf7c;text-shadow:0 1px 2px #000}
 .craft-window .craft-head button{position:absolute;right:0;top:2px;width:26px;height:24px;min-height:0!important;padding:0!important;font-size:13px;background:linear-gradient(#4a3d26,#2a2216)!important;border:1px solid #9b8150!important;border-radius:4px;color:#f0dcae!important}
 .craft-tabs{flex:none;display:grid;grid-template-columns:repeat(auto-fill,minmax(62px,1fr));gap:5px;margin:8px 0 6px}
 .craft-tabs button{min-height:0!important;height:30px;padding:0!important;font-size:13px!important;background:linear-gradient(#24262a,#1a1b1e)!important;color:#cbbd9c!important;border:1px solid #3d3a33!important;border-radius:6px!important}
 .craft-tabs button[aria-selected=true]{background:linear-gradient(#5a4726,#3a2e19)!important;color:#ffe2a0!important;border-color:#b08d4c!important}
 .craft-subtabs{display:grid;grid-template-columns:repeat(auto-fit,minmax(56px,1fr));gap:4px;margin:2px 0 8px}
 .craft-subtabs[hidden]{display:none}
 .craft-subtabs button{height:27px;font-size:12px!important;white-space:nowrap}
 .craft-search{flex:none;height:32px;box-sizing:border-box;margin-bottom:8px;padding:0 10px!important;font-size:13px;background:#0e0f11!important;border:1px solid #3d3a33!important;border-radius:6px;color:#e6dcc2!important}
 .craft-grid{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));grid-auto-rows:auto;gap:7px;align-content:start;padding-top:6px;border-top:1px solid #2c2a25;scrollbar-width:thin;scrollbar-color:#7a6740 #121416}
 .craft-card{position:relative;display:flex!important;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px;height:98px!important;min-height:0!important;max-height:none!important;width:auto!important;box-sizing:border-box;padding:8px 4px 6px!important;background:linear-gradient(#1d1e21,#151618)!important;border:1px solid #34312b!important;border-radius:8px!important;color:#e8dcc0!important}
 .craft-card.ok{border-color:#4f7a3a!important;background:linear-gradient(#1f2a1c,#151a14)!important}
 .craft-card .pic{width:44px;height:44px;display:flex;align-items:center;justify-content:center;background:#0b0c0d;border:1px solid #3a362e;border-radius:6px}
 .craft-card .pic img{max-width:38px;max-height:38px;image-rendering:pixelated}
 .craft-card .nm{font-size:12px;line-height:1.25;text-align:center;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-all}
 .craft-card.ok::after{content:'';position:absolute;right:6px;top:6px;width:8px;height:8px;border-radius:50%;background:#4ee36a;box-shadow:0 0 5px #4ee36a}
 .craft-card .pic.badge,.craft-detail .pic.badge{background:radial-gradient(circle at 50% 40%,#3a3022,#141210)}
 .pic.badge b,.mini b{font-size:22px;filter:sepia(.6) saturate(1.4);opacity:.85}
 .craft-mat .mini{width:28px;height:28px;display:flex;align-items:center;justify-content:center}.craft-mat .mini b{font-size:16px}
 .craft-empty{grid-column:1/-1;text-align:center;color:#857d6a;font-size:12px;padding:20px 0}
 .craft-detail{flex:1;min-height:0;overflow:auto;padding-top:6px;border-top:1px solid #2c2a25}
 .craft-detail .top{display:flex;gap:10px;align-items:center;margin-bottom:8px}
 .craft-detail .top .pic{width:56px;height:56px;display:flex;align-items:center;justify-content:center;background:#0b0c0d;border:1px solid #6e5a33;border-radius:8px}
 .craft-detail .top .pic img{max-width:48px;max-height:48px;image-rendering:pixelated}
 .craft-detail h3{margin:0 0 3px;font-size:15px;color:#f0cf7c}
 .craft-detail small{color:#9d9583;font-size:12px;line-height:1.5}
 .craft-mats{display:grid;gap:5px;margin:8px 0}
 .craft-mat{display:flex;align-items:center;gap:8px;padding:5px 8px;background:#0e0f11;border:1px solid #2e2c28;border-radius:6px;font-size:13px}
 .craft-mat img{width:28px;height:28px;object-fit:contain;image-rendering:pixelated}
 .craft-mat .n{margin-left:auto;font-variant-numeric:tabular-nums}
 .craft-mat .n.short{color:#ff7a6a}.craft-mat .n.enough{color:#8fe08a}
 .craft-actions{display:flex;gap:8px;margin-top:8px}
 .craft-quantity{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px}
 .craft-quantity label{display:flex;align-items:center;gap:8px}
 .craft-quantity input{width:6em;padding:6px;background:#17191c;color:#e8dcc0;border:1px solid #806b45;border-radius:5px;font:inherit}
 .craft-actions button{flex:1;height:34px;min-height:0!important;font-size:14px!important;border-radius:6px!important;background:linear-gradient(#5e4c2a,#3b2f1b)!important;color:#ffe2a0!important;border:1px solid #a3864d!important}
 .craft-actions button:disabled{opacity:.45}
 .craft-actions .back{flex:0 0 80px;background:linear-gradient(#2a2b2e,#1e1f22)!important;color:#cbbd9c!important;border-color:#3d3a33!important}
 .craft-inspect-product{padding:0!important;background:none!important;border:0!important;flex:none;cursor:pointer}
 .craft-material-info{display:flex;align-items:center;gap:8px;flex:1;min-width:0;padding:0!important;background:none!important;border:0!important;text-align:left;color:inherit!important;font-size:13px!important;cursor:pointer}
 .craft-material-info>span{overflow-wrap:anywhere}
 .craft-mat{flex-wrap:wrap}.craft-mat>.n{white-space:nowrap}
 .craft-item-properties{padding:10px;margin:4px 0 10px;background:#101820;border:1px solid #665537;border-radius:6px}
 .craft-item-properties[hidden]{display:none!important}.craft-item-properties h4{margin:0 0 8px;color:#efd194;font-size:13px}
 .craft-properties-list{display:grid;grid-template-columns:minmax(95px,.8fr) minmax(0,1.2fr);gap:5px 10px;font-size:12px;line-height:1.5;margin:0}
 .craft-properties-list dt{color:#b3ac9b}.craft-properties-list dd{margin:0;color:#f3e6c9;overflow-wrap:anywhere}
 .craft-mat>.craft-item-properties{flex-basis:100%;margin:3px 0}
 .craft-result{margin-top:8px;text-align:center;font-size:13px;color:#f0dcae;min-height:18px}`;document.head.append(css);

 let win=null,tab='can',subtab=0,query='',body=null,tabsBox=null,subtabsBox=null,search=null,current=null;
 function showSubtabs(){
  const groups=equipmentTabs[tab];
  subtabsBox.hidden=!groups;
  subtabsBox.replaceChildren();
  if(!groups)return;
  for(const [index,[label]] of [['全部'],...groups].entries()){
   const button=el('button','',label);
   button.type='button';
   button.setAttribute('aria-pressed',String(index===subtab));
   button.setAttribute('aria-selected',String(index===subtab));
   button.onclick=()=>{
    subtab=index;
    current=null;
    body.firstChild.scrollTop=0;
    for(const [i,b] of Array.from(subtabsBox.children).entries()){
     b.setAttribute('aria-pressed',String(i===subtab));
     b.setAttribute('aria-selected',String(i===subtab));
    }
    render();
   };
   subtabsBox.append(button);
  }
 }
 function card(x){const b=el('button','craft-card'+(craftable(x)?' ok':''));b.type='button';b.append(pic(x.item,x.cat),el('span','nm',x.r.note||x.item.name));b.title=x.item.name+' · '+npcName(x);b.onclick=()=>{current=x;render();};return b;}
 function list(){
  const q=query.trim().toLowerCase(),groups=equipmentTabs[tab];
  const types=subtab ? groups?.[subtab-1]?.slice(1) : null;
  const out=load().filter(x=>{
    if(groups)return x.cat===tab&&(!types||types.includes(x.item.type))&&(!q||x.text.includes(q));
    if(tab==='elf')return x.elven&&(!q||x.text.includes(q));
    return q?x.text.includes(q):tab==='can'?craftable(x):x.cat===tab;
  });
  out.sort((a,b)=>(tab==='wuhun'?soulRank(a)-soulRank(b):tab==='elf'?elvenGroups.indexOf(a.cat)-elvenGroups.indexOf(b.cat):0)||(craftable(b)-craftable(a))||(!!b.item.icon-!!a.item.icon)||(fits(b)-fits(a)));
  const unique=[...new Map(out.map(x=>[x.item.id,null])).keys()].map(id=>out.find(x=>x.item.id===id));
  const grid=el('div','craft-grid');let lastTier=null;for(const x of unique.slice(0,300)){if(tab==='wuhun'||tab==='elf'){const tier=tab==='elf'?tabLabel.get(x.cat):soulTier(x);if(tier!==lastTier){const heading=el('h3','craft-tier-heading',tier);heading.style.cssText='grid-column:1/-1;margin:5px 0 0;padding:6px 8px;color:#f0cf7c;font-size:14px;border-bottom:1px solid #53462f';grid.append(heading);lastTier=tier;}}grid.append(card(x));}
  if(!unique.length)grid.append(el('div','craft-empty',tab==='can'&&!query.trim()?'目前材料不夠做任何東西。':'沒有符合的配方。'));
  else if(unique.length>300)grid.append(el('div','craft-empty','只顯示前 300 筆，請用搜尋縮小範圍。'));return grid;}
 function detail(x){const d=el('div','craft-detail'),top=el('div','top'),info=el('div');
  const properties=propertyPanel(x.item,x.r.new_item_Enchantlvl||0,'成品屬性');
  const r=x.r,cnt=r.new_item_counts>1?' ×'+r.new_item_counts:'',enc=r.new_item_Enchantlvl?'+'+r.new_item_Enchantlvl+' ':'';
  info.append(el('h3','',enc+(r.note||x.item.name)+cnt),el('small','','製作 NPC：'+npcName(x)+' · 成功率 '+r.rnd+'%'+(r.checkLevel?' · 需要等級 '+r.checkLevel:'')+(r.hpConsume?' · 消耗體力 '+r.hpConsume:'')+(r.mpConsume?' · 消耗魔力 '+r.mpConsume:'')));const inspect=el('button','craft-inspect-product');inspect.type='button';inspect.setAttribute('aria-label','查看'+x.item.name+'的屬性');inspect.setAttribute('aria-expanded','true');inspect.append(pic(x.item,x.cat));inspect.onclick=()=>{properties.hidden=!properties.hidden;inspect.setAttribute('aria-expanded',String(!properties.hidden));};top.append(inspect,info);d.append(top,properties);
  const variants=load().filter(v=>v.item.id===x.item.id);
  if(variants.length>1){const select=el('select','craft-variants');select.setAttribute('aria-label','製作方式');select.style.cssText='width:100%;padding:6px;background:#17191c;color:#e8dcc0';for(const [i,v] of variants.entries()){const option=el('option','', '方式 '+(i+1)+' · '+(v.item.kind==='weapon'?'+'+(v.r.new_item_Enchantlvl||0)+' · ':'')+npcName(v)+' · 成功率 '+v.r.rnd+'% · '+v.mats.map(m=>(m.enchant?'+'+m.enchant+' ':'')+m.item.name+'×'+m.count).join('、'));option.value=String(v.r.id);option.selected=v===x;select.append(option);}select.onchange=()=>{current=variants.find(v=>String(v.r.id)===select.value);render();};d.append(select);}
  const mats=el('div','craft-mats');for(const m of x.mats){const row=el('div','craft-mat'),n=have(m),inspect=el('button','craft-material-info');inspect.type='button';inspect.setAttribute('aria-label','查看'+m.item.name+'的屬性');inspect.setAttribute('aria-expanded','false');inspect.append(m.item.icon?itemIcon(m.item):pic(m.item,category(m.item),'mini'),el('span','',(m.alternate?'+0 ':m.enchant?'+'+m.enchant+' ':'')+m.item.name+(m.alternate?'（未穿戴、未毀損）':'')));let props=null;inspect.onclick=()=>{if(!props){props=propertyPanel(m.item,m.enchant,'材料屬性');row.append(props);}else props.hidden=!props.hidden;inspect.setAttribute('aria-expanded',String(!props.hidden));};row.append(inspect,el('span','n '+(n>=m.count?'enough':'short'),n.toLocaleString()+' / '+m.count.toLocaleString()));mats.append(row);}
  const actions=el('div','craft-actions'),back=el('button','back','返回'),make=el('button','','製作'),result=el('div','craft-result');back.type=make.type='button';
  back.onclick=()=>{current=null;render();};
  const {controls,read}=DBGameRules.craftQuantity(r,make,true);
  make.onclick=()=>{const {message}=DBGameRules.craftBatch(r.npcid,r.id,true,read());current=x;render();body.querySelector('.craft-result').textContent=message;};
  actions.append(back,make);d.append(el('small','','材料（身上數量 / 每次所需數量；點圖片可查看屬性）'),mats,controls,actions,result);return d;}
 function render(){if(!win)return;for(const b of tabsBox.children)b.setAttribute('aria-selected',String(b.dataset.tab===tab));const y=body.firstChild?.scrollTop||0;body.replaceChildren(current?detail(current):list());if(!current&&body.firstChild)body.firstChild.scrollTop=y;}
 function open(){if(window.gameFlowState!=='playing')return false;if(win){win.style.zIndex=String(FloatingWindows.frontLevel());return true;}
  win=el('section','craft-window');win.setAttribute('role','dialog');win.setAttribute('aria-label','製作工匠');win.style.zIndex=String(FloatingWindows.frontLevel());
  const h=el('div','craft-head'),x=el('button','','✕');x.type='button';x.setAttribute('aria-label','關閉製作');x.onclick=close;h.append(el('h2','','製作工匠'),x);
  tabsBox=el('div','craft-tabs');for(const [k,l] of TABS){if(k!=='can'&&!load().some(x=>k==='elf'?x.elven:x.cat===k))continue;const b=el('button','',l);b.type='button';b.dataset.tab=k;b.onclick=()=>{if(tab!==k)subtab=0;tab=k;current=null;showSubtabs();body.firstChild.scrollTop=0;render();};tabsBox.append(b);}
  subtabsBox=el('div','craft-tabs craft-subtabs');subtabsBox.setAttribute('role','group');subtabsBox.setAttribute('aria-label','裝備種類');
  search=el('input','craft-search');search.type='search';search.placeholder='搜尋道具、材料、NPC';search.value=query;search.oninput=()=>{query=search.value;current=null;render();};
  body=el('div');body.style.cssText='flex:1;min-height:0;display:flex;flex-direction:column';win.append(h,tabsBox,subtabsBox,search,body);game.append(win);showSubtabs();render();return true;}
 function close(){win?.remove();win=null;current=null;}
 addEventListener('keydown',e=>{if(e.key==='Escape'&&win)close();});
 return {open,close,get count(){return load().length;}};
})();window.CraftingWindow=CraftingWindow;
