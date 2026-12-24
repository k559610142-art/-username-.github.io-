// 單品圖鑑只列出目前遊戲內有取得管道的武器與防具，並保留角色持有及已開圖的舊道具。
// 開圖只作收藏，能力加成只來自 EquipmentSets 的 22 組配對。
let equipmentCatalogSources;
function obtainableEquipmentIds(){
  if(equipmentCatalogSources)return equipmentCatalogSources;
  const ids=new Set(),known=new Set(INTERFACE_CATALOG.items.map(item=>item.id));
  const add=id=>{if(known.has(id)&&(typeof REMOVED_ITEM_IDS==='undefined'||!REMOVED_ITEM_IDS.has(id)))ids.add(id);};
  const addKey=key=>add(Number(key.split(':')[1]));
  const visited=new Set();
  for(const spawn of islandMonsterSpawns){
    if(!spawn.count||!WorldMaps.has(spawn.mapId||0)||!islandMonsterFrames[spawn.npc?.gfx])continue;
    if(spawn.resident){
      for(const [id] of NativeNpcDialogs.shop(spawn.npcId))add(id);
      continue;
    }
    if(spawn.ally||spawn.bot||spawn.npc?.kind!=='L1Monster')continue;
    const npcs=[spawn.npcId,...(islandMonsterGroups[spawn.group]?.members||[]).map(([id])=>id)];
    for(const npcId of npcs){
      const npc=islandMonsterTemplates[npcId];
      if(!islandMonsterFrames[npc?.gfx])continue;
      const groupKey=[spawn.mapId,npcId,Boolean(spawn.boss)].join(':');
      if(visited.has(groupKey))continue;
      visited.add(groupKey);
      const mob={spawn:{...spawn,npcId,npc}};
      for(const drop of PlayerProgression.dropInfo(mob))add(drop.id);
      for(const reward of DBGameRules.killRewards(mob))addKey(reward.key);
    }
  }
  for(const [id] of islandNpcServiceData.shop)add(id);
  for(const role of CreationRules.jobs)for(const entry of DBGameRules.starter(role,[]))addKey(entry.key);
  for(const quest of LEVEL_QUESTS){
    for(const [id] of quest.reward)add(id);
    for(const target of quest.targets)if(target.drop>0)add(target.item);
  }
  for(const recipe of DBGameRules.craftRecipes()){
    if(String(recipe.materials).split(',').every(id=>known.has(Number(id)))){
      add(recipe.new_item);
      if(recipe.residue_item)add(recipe.residue_item);
      if(recipe.bonus_item)add(recipe.bonus_item);
    }
  }
  for(const product of window.DIAMOND_SHOP_PRODUCTS||[])add(product.itemId);
  for(const product of window.MERCENARY_RULES?.shop||[])addKey(product.key);
  for(const id of window.FakePlayers?.stallItemIds||[])add(id);
  const boxRewards=new Map();
  for(const row of [...DBGameRules.rows('etcitem_box').filter(row=>row.random>0),...DBGameRules.rows('etcitem_boxs').filter(row=>row.count>0&&row.use_type)]){
    if(!boxRewards.has(row.box_item_id))boxRewards.set(row.box_item_id,[]);
    boxRewards.get(row.box_item_id).push(row.get_item_id);
  }
  // Set 的迭代會包含新增的項目，因此也覆蓋箱中箱。
  for(const id of ids){
    if(ids.has(49092))add(DBGameRules.unlockedChest(id));
    for(const reward of boxRewards.get(id)||[])add(reward);
    const upgraded=window.ItemEffects?.nextEarringId(id);
    if(upgraded)add(upgraded);
  }
  return equipmentCatalogSources=ids;
}

function renderEquipmentCollection(sidebar,results,cards,detail,search,referenceSets,initialTab='weapon') {
  const gear = INTERFACE_CATALOG.items.filter(item=>(item.kind==='weapon'||item.kind==='armor')&&!item.drillRate); // 打洞器不是裝備
  const key = item => item.kind+':'+item.id;
  const byKey = new Map(gear.map(item=>[key(item),item]));
  const collectionKey = OwnedInventory.collectionKey;
  const variants = new Map();
  for(const item of gear){
    const family=collectionKey(key(item));
    if(!variants.has(family))variants.set(family,[]);
    variants.get(family).push(item);
  }
  const obtainable=typeof islandMonsterSpawns==='undefined'?new Set():obtainableEquipmentIds();
  const held=new Set([...OwnedInventory.items,...(OwnedInventory.storedItems||[])].map(item=>collectionKey(item.key)));
  const baseGear=[];
  for(const [family,members] of variants){
    if(held.has(family)||OwnedInventory.hasCollection(family)||members.some(item=>obtainable.has(item.id))){
      baseGear.push(byKey.get(family)||members[0]);
    }
  }
  const rows = {
    weapon:baseGear.filter(i=>i.kind==='weapon'),
    armor:baseGear.filter(i=>i.kind==='armor'),
    sets:EquipmentSets.definitions,
    references:window.MonsterCardsUI?MonsterCardsUI.rows():referenceSets
  };
  const tabs=[['weapon','武器區'],['armor','防具區'],['sets','套裝配對'],['references','卡片收藏']];
  const tabButtons=new Map(), pager=uiElement('nav','game-catalog-tabs');
  pager.setAttribute('aria-label','收藏分頁');
  results.append(pager);
  const pageSize=36;
  let tab=initialTab,page=0,selected=null,ownedOnly=false;
  const ownedButton=catalogButton('',()=>{ownedOnly=!ownedOnly;page=0;selected=null;refresh();},'mc-owned-toggle');
  if(window.MonsterCardsUI)search.after(ownedButton);
  function show(row,items) {
    selected=row;
    detail.replaceChildren();
    for(const button of cards.children)button.setAttribute('aria-pressed',String(button.collectionRow===row));
    if(!row){if(tab!=='references'||rows.references.length)detail.append(uiElement('p','',tab==='references'&&ownedOnly&&!search.value.trim()?'目前沒有擁有的卡片。擊敗怪物有機會掉落。':'沒有符合條件的項目。'));return;}
    detail.append(uiElement('h3','',row.name));
    if(tab==='sets'){
      const progress=EquipmentSets.progress(row,items);
      const collected=progress.filter(part=>part.collected).length;
      const active=EquipmentSets.read(items).active.includes(row.name);
      detail.append(uiElement('strong','',EquipmentSets.label(row.bonus)||'無額外能力'),uiElement('p','',collected===row.keys.length?'圖鑑配對加成已生效':'已開圖 '+collected+'／'+row.keys.length+(active?' · 穿戴套裝加成已生效':'')),uiElement('small','','需求物品全部加入圖鑑後，配對加成永久生效，不需穿戴。'));
      for(const [i,required] of row.keys.entries()){
        const item=byKey.get(required),status=progress[i];
        const line=uiElement('p',''),icon=uiElement('span','item-slot');
        icon.style.cssText='display:inline-grid;width:32px;height:32px;vertical-align:middle;margin-right:8px';
        icon.append(itemIcon(item));
        icon.classList.toggle('collection-item-locked',!status.collected);
        line.append(icon,document.createTextNode((item?.name||required)+' · '+(status.collected?'已開圖':status.equipped?'未開圖 · 請先卸下':status.owned?'未開圖 · 可加入':'未開圖 · 尚未持有')));
        if(item&&!status.collected)line.append(catalogButton('查看物品',()=>{tab=item.kind;page=0;selected=baseGear.find(row=>collectionKey(key(row))===collectionKey(required));search.value='';refresh();}));
        detail.append(line);
      }
      return;
    }
    if(row.cardId){MonsterCardsUI.detail(detail,row);return;}
    if(tab==='references'){
      detail.append(uiElement('strong','',row.effect),uiElement('h4','','需求卡片'));
      for(const name of row.required)detail.append(uiElement('p','',name));
      const link=uiElement('a','','查看官方公告');
      link.href=row.source;link.target='_blank';link.rel='noopener noreferrer';detail.append(link);
      return;
    }
    const icon=uiElement('div','item-slot');
    icon.style.cssText='width:56px;height:56px';
    icon.append(itemIcon(row));
    const matches=items.filter(i=>collectionKey(i.key)===collectionKey(key(row)));
    const owned=matches.reduce((total,i)=>total+i.count,0);
    const unlocked=!!window.OwnedInventory?.hasCollection(key(row));
    icon.classList.toggle('collection-item-locked',!unlocked);
    detail.append(icon,uiElement('p','',owned?'已持有 × '+owned+(matches.some(i=>i.slot)?' · 已穿戴':''):'尚未持有'),
      uiElement('p','',row.kind==='weapon'?'武器傷害（小型／大型） '+row.damage.join('／'):'防具 AC '+row.ac),
      uiElement('p','','適用職業 '+(row.allowed.join('、')||'未設定')));
    const candidate=matches.find(entry=>!entry.slot);
    const register=catalogButton(unlocked?'已加入圖鑑':'加入圖鑑',async()=>{const result=window.OwnedInventory?.collect(candidate?.uid);if(result===true||await result)refresh();});
    register.disabled=unlocked||!candidate;
    detail.append(uiElement('p','',unlocked?'已開圖 · 收藏永久保留':'未開圖 · 加入時消耗 1 件未穿戴道具'),register);
    const sets=rows.sets.filter(set=>set.keys.some(required=>collectionKey(required)===collectionKey(key(row))));
    for(const set of sets)if(set.collectionOnly)detail.append(uiElement('strong','',(unlocked?'已開圖加成　':'開圖加成　')+EquipmentSets.label(set.bonus)));
    if(!sets.some(set=>set.collectionOnly))detail.append(uiElement('small','',sets.length?'單品開圖不增加能力，套裝全部開圖後才有加成。':'單品開圖不增加能力。'));
    for(const set of sets)detail.append(catalogButton('查看 '+set.name,()=>{
      tab='sets';page=0;search.value='';selected=set;refresh();
    }));
  }
  function refresh(){
    search.hidden=tab==='references'&&!rows.references.length;
    const items=window.OwnedInventory?.items||[];
    const query=search.value.trim().toLowerCase();
    const cardPage=tab==='references'&&!!window.MonsterCardsUI,mine=cardPage?MonsterCards.owned():{};
    ownedButton.hidden=!cardPage;
    ownedButton.textContent=ownedOnly?'顯示全部卡片':'顯示擁有卡片（'+Object.values(mine).reduce((n,v)=>n+v,0)+' 張）';
    const visible=rows[tab].filter(row=>{
      if(cardPage&&ownedOnly&&!mine[row.cardId])return false;
      const aliases=variants.get(collectionKey(key(row)))||[];
      const terms=[row.name,row.id,row.search||'',...aliases.flatMap(item=>[item.name,item.id]),...(row.required||[]),...(row.keys||[]).map(k=>byKey.get(k)?.name)];
      return terms.join(' ').toLowerCase().includes(query);
    });
    const pages=Math.max(1,Math.ceil(visible.length/pageSize));
    if(selected&&visible.includes(selected))page=Math.floor(visible.indexOf(selected)/pageSize);
    page=Math.min(page,pages-1);
    const current=visible.slice(page*pageSize,(page+1)*pageSize);
    for(const [id,button] of tabButtons)button.setAttribute('aria-pressed',String(tab===id));
    cards.className=tab==='weapon'||tab==='armor'||tab==='references'?'game-catalog-cards':'game-catalog-sets';
    cards.replaceChildren();
    for(const row of current){
      const tile=catalogButton('',()=>show(row,items),'game-catalog-card');
      tile.collectionRow=row;
      if(row.cardId){MonsterCardsUI.tile(tile,row);cards.append(tile);continue;}
      if(tab==='weapon'||tab==='armor'){
        const icon=itemIcon(row);
        icon.classList.add('game-catalog-portrait');
        const unlocked=!!window.OwnedInventory?.hasCollection(key(row));
        tile.classList.add(unlocked?'collection-unlocked':'collection-locked');
        tile.append(icon,uiElement('small','',unlocked?'已開圖':'未開圖'));
      }else if(tab==='sets'){
        const n=EquipmentSets.progress(row,items).filter(p=>p.collected).length;
        tile.classList.add(n===row.keys.length?'collection-unlocked':'collection-locked');
        tile.append(uiElement('small','',n===row.keys.length?'配對已生效':'已開圖 '+n+'／'+row.keys.length));
      }
      tile.append(uiElement('span','',row.name));
      if(tab==='sets'||tab==='references')tile.append(uiElement('small','',row.bonus?EquipmentSets.label(row.bonus):row.effect));
      cards.append(tile);
    }
    show(current.includes(selected)?selected:current[0],items);
    const prev=catalogButton('上一頁',()=>{page--;selected=null;refresh();}),next=catalogButton('下一頁',()=>{page++;selected=null;refresh();});
    prev.disabled=page===0;next.disabled=page===pages-1;
    pager.hidden=pages===1;
    pager.replaceChildren(prev,uiElement('small','',(page+1)+'／'+pages),next);
  }
  for(const [id,label] of tabs){
    const button=catalogButton(label+'（'+rows[id].length+'）',()=>{tab=id;page=0;selected=null;search.value='';refresh();});
    tabButtons.set(id,button);sidebar.append(button);
  }
  search.placeholder='搜尋裝備、套裝或卡片';
  search.setAttribute('aria-label',search.placeholder);
  search.oninput=()=>{page=0;selected=null;refresh();};
  window.refreshEquipmentCollection=()=>{if(cards.isConnected)refresh();};
  refresh();
}
