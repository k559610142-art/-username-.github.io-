// 鑽石商城、扭蛋與交易所。
const DiamondCommerce=(()=>{
 const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||'';if(text!==undefined)n.textContent=text;return n;};
 const button=(text,fn)=>{const b=el('button','dc-button',text);b.type='button';b.onclick=fn;return b;};
 const names={mall:'商城',gacha:'鑽石百貨公司',exchange:'鑽石交易所'};
 const shopTabs=['鑽石商店','試煉商店','AI 會員'];
 const gachaTabs=['魔法娃娃扭蛋機','武魂扭蛋機','造型一番賞','寵物'];
 let win=null,mode='mall',tab=0,notice='',market=null,busy=false,generation=0,cloudEconomy=null;
 let cloudTradeAccess=null,cloudMercPoints=null;
 const level=()=>Number(window.activeCharacterLevel)||1;
 const usesCloudWallet=()=>!!window.TmCloud?.economyEnabled;
 const cloudGacha=()=>mode==='gacha'&&usesCloudWallet();
 const cloudWallet=()=>cloudEconomy?.characterId===window.activeCharacterId?cloudEconomy.data:null;
 const balance=()=>usesCloudWallet()?cloudWallet()?.wallet.diamonds??null:window.GameEntry?.characters.find(c=>c?.id===window.activeCharacterId)?.diamonds||0;
 const raffleKey='etcitem:990105';
 const raffleItems=()=>OwnedInventory.items.filter(e=>e.key===raffleKey&&!e.slot&&e.count>0);
 const raffleCount=()=>usesCloudWallet()?cloudWallet()?.wallet.tickets||0:raffleItems().reduce((sum,item)=>sum+item.count,0);
 const mercPoints=()=>window.TmCloud?.mercenaryEnabled
  ?(cloudMercPoints?.id===window.activeCharacterId?cloudMercPoints.points:null)
  :window.GameEntry?.characters.find(c=>c?.id===window.activeCharacterId)?.mercPoints||0;
 const mercPointsLabel=()=> '⚔ 傭兵點數 '+(mercPoints()?.toLocaleString()??'—');
 async function loadMercPoints(token){
  if(!window.TmCloud?.mercenaryEnabled)return;
  const id=window.activeCharacterId;
  let points=null;
  try{
   const value=await window.TmCloud.getMercShopPoints();
   if(Number.isSafeInteger(value)&&value>=0)points=value;
  }catch{}
  if(!win||generation!==token||id!==window.activeCharacterId)return;
  cloudMercPoints={id,points};
  const label=win.querySelector('.dc-merc-points');
  if(label)label.textContent=mercPointsLabel();
 }
 function close(){clearTimeout(marketTimer);generation++;win?.remove();win=null;}
 function icon(file,cls=''){const img=el('img',cls);img.src='assets/interface/reference-skin/'+file+'.png';img.alt='';return img;}
 function render(){
  if(!win)return;win.replaceChildren();const head=el('div','dc-heading');head.append(el('strong','',names[mode]),el('span','dc-wallet','💎 鑽石 '+(balance()?.toLocaleString()??'—')),el('span','dc-wallet dc-merc-points',mercPointsLabel()));
  if(mode==='gacha'||mode==='exchange'){
   const tickets=usesCloudWallet()&&!cloudWallet()?'—':raffleCount().toLocaleString();
   head.append(el('span','dc-wallet dc-raffle-count','鑽石抽獎卷 '+tickets+' 張'));
  }
  const x=button('✕',close);x.className='dc-close';x.setAttribute('aria-label','關閉'+names[mode]);head.append(x);win.append(head);
  const nav=el('nav','dc-main-tabs');nav.setAttribute('aria-label','鑽石功能');for(const [key,label]of Object.entries(names).filter(([key])=>mode!=='exchange'||key==='exchange')){const b=button(label,()=>open(key));b.classList.toggle('selected',key===mode);nav.append(b);}win.append(nav);
  const body=el('div','dc-body');win.append(body);
  if(mode==='exchange')exchange(body);else{
   const tabs=el('nav','dc-tabs');for(const [i,label]of (mode==='mall'?shopTabs:gachaTabs).entries()){const b=button(label,()=>{tab=i;notice='';render();});b.classList.toggle('selected',i===tab);tabs.append(b);}body.append(tabs);
   if(mode==='mall')shop(body);else gacha(body);
  }
  const status=el('p','dc-notice',notice);status.setAttribute('role','status');win.append(status);
 }
 function shop(body){
  if(tab){body.append(el('div','dc-empty',shopTabs[tab]+'商品準備中｜使用貨幣：鑽石'));return;}
  const grid=el('div','dc-products');
  for(const product of DIAMOND_SHOP_PRODUCTS){
   const item=INTERFACE_CATALOG.items.find(i=>i.kind==='etcitem'&&i.id===product.itemId);
   if(!item)continue;
   const card=el('article','dc-product');
   const isPack=product.itemId===window.CARD_PACK?.id;
   if(isPack)card.classList.add('dc-card-pack-product');
   const pending=usesCloudWallet()?window.TmCloud.pendingDiamondShopItem():null;
   const betaPending=isPack&&!usesCloudWallet()&&window.TmCloud?.pendingCardPackBuy?.();
   const retry=pending===product.itemId||!!betaPending;
   const buy=button(busy?'處理中…':retry?'確認上次購買':'購買',()=>buyProduct(product,item.name,retry));
   buy.disabled=busy||(isPack&&(!window.CardPack?.available()||(!retry&&!window.CardPack?.canBuy())))||(!retry&&(pending!==null||balance()===null||balance()<product.cost));
   card.append(itemIcon(item),el('h3','',item.name+' × '+product.count),el('span','dc-price','💎 '+product.cost+' 鑽石'));
   if(isPack)card.append(el('span','dc-card-pack-info','400 張卡片必得 1 張｜普通 56%・稀有 18%・英雄 3.6%・BOSS 2.4%・閃光 10%・鑽石 10%'+(!window.CardPack?.available()?'（尚未開放／須登入雲端）':!window.CardPack?.canBuy()?'（後台暫停售賣）':'')));
   card.append(buy);
   if(isPack&&window.TmCloud?.pendingCardPackOpen?.())card.append(button('確認上次開包',()=>window.CardPack.open()));
   grid.append(card);
  }
  body.append(grid);
 }
 async function buyProduct(product,name,retry=false){
  if(busy||window.gameFlowState!=='playing'||(!retry&&!confirm('花費 '+product.cost+' 鑽石購買 '+name+' × '+product.count+'？')))return;
  busy=true;notice='';render();
  try{
   if(product.itemId===window.CARD_PACK?.id){
    if(!window.CardPack?.available())throw Error('卡片抽卡包需要已開放的雲端卡片後台。');
    if(!retry&&!window.CardPack?.canBuy())throw Error('卡片抽卡包已暫停售賣。');
    if(usesCloudWallet()){await TmCloud.buyDiamondShopItem(product.itemId);await loadCloudGacha();}
    else await TmCloud.buyCardPack();
   }else if(usesCloudWallet()){await TmCloud.buyDiamondShopItem(product.itemId);await loadCloudGacha();}
   else if(window.LocalServerClient?.online)await LocalServerClient.act('/api/shop/diamond',{itemId:product.itemId});
   else GameEntry.buyDiamondProduct(product.itemId);
   notice='已購買 '+name+' × '+product.count+'。';
  }catch(error){notice=error.message;if(product.itemId===window.CARD_PACK?.id)await window.CardPack?.check();}finally{busy=false;render();}
 }
 // 扭蛋機（2026-11-17）：武魂扭蛋機（wuhun-gacha-data.js）與魔法娃娃扭蛋機（doll-gacha-data.js）共用同一套畫面與流程。
 //  有連本機多人伺服器 → 伺服器擲骰扣鑽（/api/gacha/wuhun、/api/gacha/doll）；
 //  單機模式由本機角色存檔扣鑽。
 const TIER_COLOR={上品:'#8fd18b',極品:'#6fb6ff',千年:'#c18cff',萬年:'#ffb347',上古:'#ff6b6b',四神獸:'#ffe066'};
 const DOLL_COLOR={一般:'#cfc8b8',高級:'#8fd18b',稀有:'#6fb6ff',英雄:'#c18cff',傳說:'#ffb347',神話:'#ff6b6b',超越:'#ffe066'};
 function wuhunInfo(id){const w=typeof wuhunData!=='undefined'?wuhunData.find(x=>x.id===id):null,item=INTERFACE_CATALOG.items.find(i=>i.kind==='etcitem'&&i.id===id);return {name:w?.name||item?.name||('武魂 '+id),icon:item?.icon||w?.img||''};}
 function dollInfo(id){const d=typeof gameCatalogData!=='undefined'?gameCatalogData.dolls.find(x=>x.id===id):null,item=INTERFACE_CATALOG.items.find(i=>i.kind==='etcitem'&&i.id===id);return {name:d?.name||item?.name||('魔法娃娃 '+id),icon:(d&&window.TdjSystems?.dolls?.image(d))||item?.icon||''};}
 const STYLE_GRADES=['','一般','高級','稀有','英雄','傳說','神話','超越','唯一'];
 function styleInfo(name){const card=window.TransformCards?.book.find(c=>c.n===name);return {name:card?.dn||card?.n||name,icon:card?.p?TransformCards.portrait(card):''};}
 function styleData(){const cards=window.TransformCards?.book||[],weights=window.TransformCards?.gradeWeights||{};return {prices:window.WUHUN_GACHA.prices,tiers:Object.entries(weights).map(([g,rate])=>({tier:STYLE_GRADES[+g],rate,ids:cards.filter(c=>c.g===+g&&!c.unavailable).map(c=>c.n)})).filter(t=>t.ids.length)};}
 const paidStyleDraws=()=>window.GameEntry?.characters.find(c=>c?.id===window.activeCharacterId)?.styleDraws||0;
 const GACHA={
  style:{data:styleData,route:'/api/gacha/style',hold:true,video:'assets/interface/style-gacha-summon.mp4?v=1',frame:[445,198,392,335],title:'造型一番賞',noun:'變身卡',desc:'抽取變身卡，沿用變身卡冊獎池與機率。十連無額外保底。',art:'assets/interface/style-gacha-art.png?v=1',colors:{...DOLL_COLOR,唯一:'#fff2bf'},info:styleInfo,short:n=>n,rateName:n=>n,announce:['神話','超越','唯一']},
  wuhun:{data:()=>window.WUHUN_GACHA,route:'/api/gacha/wuhun',hold:true,title:'武魂扭蛋機',noun:'武魂',desc:'召喚上品到四神獸共 42 種武魂。十連無保底。',art:'assets/interface/wuhun/gacha-art.jpg?v=1',colors:TIER_COLOR,info:wuhunInfo,short:n=>n.replace(/^[^-]*-/,''),rateName:n=>n.replace(/^[^-]*-/,'').replace(/武魂$/,''),announce:['上古','四神獸']},
  doll:{data:()=>window.DOLL_GACHA,route:'/api/gacha/doll',video:'assets/interface/dolls/gacha-summon.mp4?v=1',hold:true,title:'魔法娃娃扭蛋機',noun:'魔法娃娃',desc:'召喚 89 種魔法娃娃（一般～超越）。十連無保底。',art:'assets/interface/dolls/gacha-art.webp?v=1',colors:DOLL_COLOR,info:dollInfo,short:n=>n,rateName:n=>n.replace(/^.*：/,''),announce:['神話','超越']},
  pet:{price:500,video:'assets/interface/pets/gacha-summon.mp4?v=1',hold:true,title:'寵物扭蛋機',
   colors:{商城:'#f3ca72'},info:id=>({name:MythicPets.byId.get(Number(id))?.name||'寵物'}),short:name=>name}
 };
 const gachaState={style:{results:null,rates:false},wuhun:{results:null,rates:false},doll:{results:null,rates:false},pet:{results:null,rates:false}};
 function gachaView(body,kind){
  if(kind==='pet'){shopPetGacha(body);return;}
  const cfg=GACHA[kind],st=gachaState[kind],G=cfg.data(),online=!!window.LocalServerClient?.online,box=el('div','dc-gacha'),art=el('div',cfg.art?'dc-crystal dc-wuhun-art':'dc-crystal',cfg.art?'':'✦'),detail=el('div','dc-gacha-detail');art.setAttribute('aria-hidden','true');
  if(!G){body.append(el('div','dc-empty',cfg.title+'資料載入失敗'));return;}
  if(kind==='style'){art.classList.add('dc-style-art');art.classList.remove('dc-wuhun-art');}
  if(cfg.art){const pic=el('img');pic.src=cfg.art;pic.alt='';art.append(pic);}
  detail.append(el('h2','',cfg.title),el('p','',cfg.desc));
  detail.append(button(st.rates?'收起獎池與機率':'查看獎池與機率',()=>{st.rates=!st.rates;render();}));
  const actions=el('div','dc-draw-actions');
  const cloud=cloudGacha(),snapshot=cloud?cloudWallet():null,pending=cloud?TmCloud.pendingGacha():null;
  if(cloud){
   if(!snapshot)detail.append(el('p','dc-muted','取得雲端錢包後即可抽獎。'),button('載入雲端錢包',loadCloudGacha));
   if(pending){
    const retry=button('重試上次抽獎',()=>drawGacha(pending.kind,pending.count,pending.expectedTickets,true));
    retry.disabled=busy||CharacterActions.dead;actions.append(retry);
   }
  }
  const pendingStyle=kind==='style'&&online&&paidStyleDraws()>TransformCards.serverDraws;
  if(pendingStyle){
   const claim=button('領取已付款的變身卡',()=>drawGacha(kind,0));claim.disabled=busy;actions.append(claim);
  }
  const available=raffleCount();
  for(const count of [1,10]){
   const {tickets,diamonds}=window.WUHUN_GACHA.quote(count,available,G.prices[count]);
   const costs=[tickets&&'抽獎卷 ×'+tickets,diamonds&&'💎'+diamonds.toLocaleString()].filter(Boolean);
   const b=button((count===1?'單抽':'十連')+' '+costs.join(' ＋ '),()=>drawGacha(kind,count,tickets));
   b.disabled=busy||pendingStyle||CharacterActions.dead||balance()<diamonds||(cloud&&(!snapshot||!!pending));
   actions.append(b);
  }
  detail.append(actions);box.append(art,detail);body.append(box);
  if(snapshot){
   const list=el('details','dc-gacha-detail');
   list.append(el('summary','','雲端獎品'));
   const prizes=snapshot.prizes.filter(item=>item.kind===kind);
   if(!prizes.length)list.append(el('p','dc-muted','目前沒有這類獎品。'));
   for(const item of prizes)list.append(el('p','',''+cfg.info(kind==='style'?item.id:Number(item.id)).name+' ×'+item.quantity));
   body.append(list);
  }
  if(st.results){const grid=el('div','dc-wuhun-results');for(const r of st.results){const info=cfg.info(r.id),card=el('div','dc-wuhun-card'),img=el('img');img.alt='';if(info.icon)img.src=info.icon;const tier=el('span','dc-wuhun-tier',r.tier);tier.style.color=cfg.colors[r.tier]||'';card.style.borderColor=cfg.colors[r.tier]||'';card.append(img,tier,el('span','dc-wuhun-name',cfg.short(info.name)));grid.append(card);}body.append(grid);}
  if(st.rates){const table=el('table','dc-wuhun-rates');const head=el('tr');for(const h of ['等級','合計機率','每種機率',cfg.noun])head.append(el('th','',h));table.append(head);
   for(const t of G.tiers){const row=el('tr');row.append(el('td','',t.tier),el('td','',t.rate+'%'),el('td','',Math.round(t.rate/t.ids.length*1000)/1000+'%'),el('td','',t.ids.map(id=>cfg.rateName(cfg.info(id).name)).join('、')));row.firstChild.style.color=cfg.colors[t.tier];table.append(row);}body.append(table);}
 }
 function shopPetGacha(body){
  const cfg=GACHA.pet,box=el('div','dc-gacha'),art=el('div','dc-crystal dc-style-art'),detail=el('div','dc-gacha-detail');
  const preview=el('video','dc-pet-preview');
  preview.preload='metadata';preview.muted=true;preview.playsInline=true;preview.src=cfg.video;
  preview.addEventListener('loadedmetadata',()=>{if(preview.duration>.25)preview.currentTime=.25;},{once:true});
  art.append(preview);
  detail.append(el('h2','',cfg.title),el('p','dc-muted','8 種寵物各 12.5%。資質 50～100 等機率取得。每次抽到的寵物都會獨立登記，可在寵物欄吸收同種寵物的較高資質。'));
  const pool=el('details','dc-pet-pool'),list=el('ul');
  for(const {name} of MythicPets.pets)list.append(el('li','',name));
  pool.append(el('summary','dc-button','查看獎池與機率'),list);detail.append(pool);
  const online=window.TmCloud?.signedIn&&!window.TmCloud?.offlineOnly;
  const pending=online&&window.TmCloud.pendingShopPetDraw();
  const draw=button(pending?'重試上次抽獎':'單抽 💎 500',()=>drawShopPet(Boolean(pending)));
  draw.disabled=!online||busy||CharacterActions.dead||(!pending&&balance()<cfg.price);
  const actions=el('div','dc-draw-actions');actions.append(draw);detail.append(actions);
  if(!online)detail.append(el('p','dc-muted','請登入雲端角色後抽獎。'));
  box.append(art,detail);body.append(box);
 }
 async function drawShopPet(retry){
  if(busy||window.gameFlowState!=='playing'||CharacterActions.dead||!window.TmCloud?.signedIn)return;
  if(!retry&&(balance()<500||!window.confirm('花費 500 鑽石抽取一隻商城寵物？')))return;
  const cfg=GACHA.pet;
  const character=window.activeCharacterId;
  busy=true;notice='';render();
  const film=summonVideo(cfg.video,cfg.hold);
  try{
   const award=await window.TmCloud.drawShopPet();
   if(window.activeCharacterId!==character||window.gameFlowState!=='playing')throw Error('寵物已存入帳號，請從寵物欄查看。');
   Summons.loadShopPets().catch(()=>{});
   const shown=await film;
   if(shown)resultOverlay(shown,cfg,[award]);
   else{
    const box=el('div','dc-summon');
    document.body.append(box);
    resultOverlay({box,close:()=>box.remove()},cfg,[award]);
   }
   notice=cfg.info(award.id).name+'（資質 '+award.aptitude+'）已登記到帳號寵物欄。';
  }catch(error){
   notice=error.message;document.querySelector('.dc-summon-skip')?.click();film.then(shown=>shown?.close());
  }finally{busy=false;if(win)render();}
 }
 function wuhunGacha(body){gachaView(body,'wuhun');}
 // 2026-11-17 使用者：抽卡先跳出召喚影片（assets/interface/wuhun/gacha-summon.mp4，約 10 秒），影片播完才出現抽到的武魂。
 //  按下就開始播（算使用者操作，可以有聲音），同時向伺服器抽；兩邊都好了才顯示結果。點「跳過」或影片出錯就直接進結果。
 // hold（2026-11-17 娃娃扭蛋機）：影片播完停在最後一格（小龍閉眼微笑），回傳畫面框讓結果直接疊在影片上；按「跳過」就靜音快轉到最後一格。
 function summonVideo(src='assets/interface/wuhun/gacha-summon.mp4?v=1',hold=false){return new Promise(resolve=>{const box=el('div','dc-summon'),video=document.createElement('video'),skip=el('button','dc-summon-skip','跳過 ▶');
  video.src=src;video.playsInline=true;video.preload='auto';skip.type='button';
  let done=false;const close=()=>{video.pause();box.classList.add('dc-summon-out');setTimeout(()=>box.remove(),350);};
  const finish=()=>{if(done)return;done=true;video.pause();close();resolve(null);};
  const held=()=>{if(done)return;done=true;video.pause();skip.remove();resolve({box,close});};
  const toEnd=()=>{if(done)return;skip.remove();video.muted=true;video.playbackRate=16;video.play().catch(held);setTimeout(held,3000);}; // 快轉到結尾（不用 seek：不支援 Range 的伺服器 seek 會失敗）
  video.onended=hold?held:finish;video.onerror=finish;skip.onclick=hold?toEnd:finish;box.append(video,skip);document.querySelector('.game')?.append(box)||document.body.append(box);
  video.play().catch(()=>{video.muted=true;video.play().catch(finish);});});}
 // 抽到的結果直接疊在召喚影片最後一格上（娃娃扭蛋機），一張一張亮出來，按「確定」關掉影片回扭蛋機畫面。
 function resultOverlay({box,close},cfg,results){const pane=el('div','dc-summon-result'),grid=el('div','dc-summon-cards'+(results.length>1?' many':''));
  results.forEach((r,i)=>{const info=cfg.info(r.id),card=el('div','dc-wuhun-card'),img=cfg===GACHA.pet?MythicPets.portrait(r.id,info.name):el('img');if(info.icon){img.alt='';img.src=info.icon;}const tier=el('span','dc-wuhun-tier',r.tier);tier.style.color=cfg.colors[r.tier]||'';card.style.borderColor=cfg.colors[r.tier]||'';card.style.setProperty('--glow',cfg.colors[r.tier]||'#c9a45a');card.style.animationDelay=(i*.12)+'s';card.append(img,tier,el('span','dc-wuhun-name',cfg.short(info.name)));if(r.aptitude)card.append(el('span','dc-muted','資質 '+r.aptitude+'／100'));grid.append(card);});
  const ok=el('button','dc-summon-ok','確定');ok.type='button';let gone=false;const shut=()=>{if(gone)return;gone=true;document.removeEventListener('keydown',key,true);close();};const key=e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();shut();}};ok.onclick=shut;document.addEventListener('keydown',key,true);
  pane.append(el('div','dc-summon-title','召喚結果'),grid,ok);box.append(pane);
  if(cfg.frame){box.classList.add('dc-style-summon');pane.classList.add('dc-framed-result');const video=box.querySelector('video');const layout=()=>{const b=box.getBoundingClientRect(),v=video.getBoundingClientRect(),scale=Math.min(v.width/1280,v.height/720),ox=v.left-b.left+(v.width-1280*scale)/2,oy=v.top-b.top+(v.height-720*scale)/2;const [x,y,w,h]=cfg.frame;Object.assign(pane.style,{left:(ox+x*scale)+'px',top:(oy+y*scale)+'px',width:w*scale+'px',height:h*scale+'px'});};const observer=new ResizeObserver(layout);observer.observe(video);const originalClose=close;close=()=>{observer.disconnect();originalClose();};layout();}
 }
 async function loadCloudGacha(){
  if(!usesCloudWallet()||!win)return;
  const characterId=window.activeCharacterId,token=generation;
  try{
   const data=await TmCloud.getGachaEconomy();
   if(win&&token===generation&&characterId===window.activeCharacterId){cloudEconomy={characterId,data};render();}
  }catch{if(win&&token===generation){notice='無法載入雲端錢包，請稍後再試。';render();}}
 }
 async function drawGacha(kind,count,expectedTickets,retry=false){
  if(GACHA[kind]?.enabled===false||busy||window.gameFlowState!=='playing'||CharacterActions.dead||(![1,10].includes(count)&&!(kind==='style'&&count===0&&window.LocalServerClient?.online)))return;
  const cfg=GACHA[kind],st=gachaState[kind],G=cfg.data(),request={count,expectedTickets};
  if(!G)return;
  const cloud=cloudGacha(),characterId=window.activeCharacterId;
  const {tickets,diamonds}=count?window.WUHUN_GACHA.quote(count,raffleCount(),G.prices[count]):{tickets:0,diamonds:0};
  if(count&&!retry&&tickets!==expectedTickets){notice='抽獎卷數量已變更，請重新確認費用。';render();return;}
  const materials=[];
  let remaining=tickets;
  for(const {uid,count:held} of raffleItems()){
   if(!remaining)break;
   const used=Math.min(held,remaining);materials.push({uid,count:used});remaining-=used;
  }
  const pay=commit=>diamonds?GameEntry.spendDiamonds(diamonds,commit):commit();
  busy=true;notice='';st.results=null;render();const film=summonVideo(cfg.video,cfg.hold);
  try{let results;
   if(cloud){
    const data=await TmCloud.drawGacha(kind,count,expectedTickets);
    if(characterId!==window.activeCharacterId)throw Error('請切回抽獎角色查看雲端獎品。');
    cloudEconomy={characterId,data};
    results=data.receipt.results;
   }else if(kind==='style'){
    let drawn;
    if(window.LocalServerClient?.online){
     const owner=window.activeCharacterId;
     const total=count?(await LocalServerClient.act(cfg.route,request)).styleDraws:paidStyleDraws();
     if(owner!==window.activeCharacterId)throw Error('請切回付款的角色領取變身卡。');
     const pending=total-TransformCards.serverDraws;
     if(pending>0)drawn=TransformCards.draw(pending,{serverDraws:total});
    }else{
     pay(()=>{
      drawn=TransformCards.draw(count,{commit:()=>tickets?OwnedInventory.reward(0,[],materials):GameEntry.saveActive()});
      return drawn.length===count;
     });
    }
    if(!drawn?.length)throw Error('變身卡抽取失敗。');
    results=drawn.map(card=>({id:card.n,tier:STYLE_GRADES[card.g]}));
   }
   else if(window.LocalServerClient?.online){results=(await LocalServerClient.act(cfg.route,request)).results||[];}
   else{
    const rolled=G.draw(count,Math.random);
    const loot=rolled.map(r=>({key:r.key,count:1}));
    if(!pay(()=>OwnedInventory.reward(0,loot,materials)))throw Error('背包空間不足或無法存檔，費用未扣除。');
    results=rolled.map(r=>({id:r.id,tier:r.tier}));
   }
   const shown=await film;st.results=results;if(shown)resultOverlay(shown,cfg,results);const rank=r=>G.tiers.findIndex(t=>t.tier===r.tier),best=results.reduce((a,b)=>rank(b)>rank(a)?b:a,results[0]);
   notice='召喚完成！最高：'+best.tier+'－'+cfg.short(cfg.info(best.id).name)+(cloud?'，已加入雲端收藏。':kind==='style'?'，變身卡已加入卡冊。':'，'+cfg.noun+'已放進背包（雙擊收進圖鑑）。');
   if(cfg.announce.includes(best.tier))window.GameChat?.say('【全服】'+(window.activeCharacterName||'')+' 從'+cfg.title+'召喚出【'+cfg.info(best.id).name+'】！','drop');
  }catch(e){notice=e.message;document.querySelector('.dc-summon-skip')?.click();film.then(h=>h?.close());if(cloud)loadCloudGacha();}finally{busy=false;}if(win)render();}
 function gacha(body){
  if(tab===0){gachaView(body,'doll');return;} // 2026-11-17 使用者：龍脈星晶改成魔法娃娃扭蛋機
  if(tab===1){wuhunGacha(body);return;}
  if(tab===3){gachaView(body,'pet');return;}
  gachaView(body,'style');
 }
 const cardIdOf=item=>/^monster-card:(.+)$/.exec(item?.key)?.[1];
 function exchangeLabel(item){
  if(cardIdOf(item))return window.MonsterCards?.name(cardIdOf(item))||'怪物卡片';
  const base=INTERFACE_CATALOG.items.find(i=>i.kind+':'+i.id===item.key);
  const name=base?.name||item.key;
  const bless=item.weaponBlessing==='blessed'?'祝福 ':item.weaponBlessing==='damaged'?'毀損 ':'';
  const rank=item.attributeRank?' · '+(INTERFACE_CATALOG.items.find(i=>'etcitem:'+i.id===item.attributeScroll)?.name||'屬性')+' '+item.attributeRank+'階':'';
  return (item.unid?'未鑑定 ':'')+bless+(item.enchant>0?'+'+item.enchant+' ':item.enchant?item.enchant+' ':'')+name+rank+
   (item.socketCount?' · '+item.socketCount+'洞':'')+(item.awakening?' · '+Awakening.tiers[item.awakening].name:'')+
   (item.soul?' · '+(window.TdjSystems?.enchant?.soulLabel?.(item)||'附魔 Lv.'+item.soul.lv):'');
 }
 function exchange(body){
  const cloud=!!window.TmCloud?.signedIn;
  if(window.TmCloud?.offlineOnly||cloud&&cloudTradeAccess!==true){
   const message=window.TmCloud?.offlineOnly||cloudTradeAccess===false?TmCloud.tradeRestrictionMessage:
    cloudTradeAccess==='error'?'暫時無法確認交易權限。':'確認交易權限中…';
   body.append(el('p','dc-empty',message));return;
  }
  if(level()<30){body.append(el('div','dc-empty','🔒 鑽石交易所於 30 等開放｜目前 '+level()+' 等'));return;}
  if(!cloud&&!window.LocalServerClient?.online){body.append(el('div','dc-empty','請登入伺服器使用鑽石交易所。'));return;}
  const taxFor=price=>Math.floor(price/20);
  const estimate=price=>{
   const tax=taxFor(price);
   return '登記收 5 鑽（取消或到期不退）｜成交稅 5%（捨去小數） '+tax+' 鑽｜成交可領 '+(price-tax)+' 鑽｜淨收入 '+(price-tax-5)+' 鑽';
  };
  const auctions=market?.auctions||[];
  const active=a=>!a.sold&&!a.expired&&a.expires>Date.now()&&a.currency==='diamond';
  const listed=auctions.some(a=>a.own&&(active(a)||a.queue));
  const tabs=el('nav','dc-tabs');
  const refresh=button('重新整理',()=>{notice='';load();});
  refresh.disabled=busy;
  tabs.append(refresh);body.append(tabs);
  if(!market){body.append(el('p','dc-muted',notice||'讀取商品中…'));return;}
  tabs.append(el('span','dc-muted','上架 3 小時｜滿 10 筆依登記順序遞補｜登記收 5 鑽，成交稅 5%'));
  const columns=el('div','dc-exchange-columns'),left=el('section'),right=el('section');
  body.append(columns);columns.append(left,right);
  const live=auctions.filter(active).slice(0,10);
  left.append(el('h3','','寄賣道具　'+(listed?1:0)+' / 1'));
  right.append(el('h3','','待售道具　'+live.length+' / 10'));
  function listingForm(){
   if(listed)return;
   const form=el('form','dc-list-form'),select=el('select'),qty=el('input'),price=el('input');
   const choices=OwnedInventory.items.filter(e=>!e.slot&&window.ExchangeItems.has(e.key)&&OwnedInventory.canDiscard(e.uid)&&!window.MonsterCards?.has(e));
   if(cloud)choices.push(...(window.MonsterCards?.sellable()||[]));
   select.setAttribute('aria-label','選擇裝備、道具或卡片');
   for(const item of choices){
    const o=el('option','',exchangeLabel(item)+' × '+item.count);o.value=item.uid;select.append(o);
   }
   if(!choices.length){left.append(el('p','dc-empty','沒有可寄賣的裝備、道具或卡片。已穿戴的裝備請先卸下，鑲著的卡片請先移除。'));return;}
   const wanted=choices.find(item=>item.key===presetKey);if(wanted)select.value=wanted.uid;
   form.append(select);
   for(const [input,label]of [[qty,'上架數量'],[price,'整筆總價（鑽石）']]){
    input.type='number';input.required=true;input.min='1';input.max='2147483647';input.step='1';input.value='1';
    const wrap=el('label','',label);wrap.append(input);form.append(wrap);
   }
   select.onchange=()=>{qty.max=String(choices[select.selectedIndex].count);qty.value='1';};
   select.onchange();
   const preview=el('p','dc-muted');
   preview.setAttribute('aria-live','polite');
   price.oninput=()=>{
    const n=Number(price.value);
    preview.textContent=Number.isSafeInteger(n)&&n>0&&n<=2147483647?estimate(n):'請輸入有效總價。';
   };
   price.oninput();form.append(preview);
   const submit=button(busy?'處理中…':'確認登記',()=>{});submit.type='submit';submit.disabled=busy;form.append(submit);
   form.onsubmit=e=>{
    e.preventDefault();
    const count=Number(qty.value),amount=Number(price.value),item=choices[select.selectedIndex];
    if(!Number.isSafeInteger(count)||count<1||count>item.count||!Number.isSafeInteger(amount)||amount<1||amount>2147483647){
     notice='請確認數量及售價。';render();return;
    }
    if(balance()<5){notice='上架需要 5 鑽石。';render();return;}
    if(confirm('寄賣 '+exchangeLabel(item)+' × '+count+'，整筆售價 '+amount+' 鑽石？\n'+estimate(amount)))
     act('list',{itemUid:item.uid,key:item.key,count,price:amount,requestId:crypto.randomUUID()});
   };
   left.append(form);
  }
  listingForm();
  function cards(panel,rows,mine){
  const grid=el('div','dc-market-products');
  if(!mine&&!rows.length)grid.append(el('div','dc-empty','目前沒有上架商品。'));
  for(const a of rows){
   const label=exchangeLabel(a.item)+' × '+a.item.count;
   const card=el('article','dc-product');
   const cardId=cardIdOf(a.item);
   if(cardId&&window.MonsterCardsUI){const picture=el('div','mc-market');picture.append(MonsterCardsUI.face(cardId));card.append(picture);}
   card.append(el('h3','',label),...(cardId&&window.MonsterCards?[el('span','dc-muted','鑲嵌部位：'+MonsterCards.parse(cardId)?.card.slot+'｜'+MonsterCards.effects(cardId))]:[]),el('span','dc-price',a.currency==='diamond'?'💎 '+a.price.toLocaleString():'舊版天幣商品'),
    el('span','dc-muted',a.sold?'已成交':a.queue?'排隊第 '+a.queue+' 位（尚未計時）':active(a)?'剩餘 '+Math.ceil((a.expires-Date.now())/60000)+' 分鐘':'待取回'));
   if(!mine&&a.own){card.append(el('span','dc-muted','我的商品'));grid.append(card);continue;}
   const tax=a.tax??taxFor(a.price);
   if(a.own&&a.currency==='diamond')card.append(el('span','dc-muted',a.sold?'已扣稅 '+tax+' 鑽，可領 '+(a.price-tax)+' 鑽':active(a)||a.queue?'成交後可領 '+(a.price-tax)+' 鑽':'上架費不退'));
   const b=button(a.sold?'領取鑽石':a.own?a.queue?'取消排隊':active(a)?'下架':'取回':'購買',()=>{
    const question=a.sold?'將 '+(a.price-tax)+' 鑽石領到目前角色？':a.own?'取回 '+label+' 至'+(cardId?'卡片冊':cloud?'目前角色背包':'信箱')+'？':'花費 '+a.price+' 鑽石購買 '+label+'？';
    if(confirm(question))act(a.sold?'claim':a.own?'cancel':'buy',{auctionId:a.id,price:a.price});
   });
   b.disabled=busy||!a.own&&(balance()==null||a.price>balance());
   card.append(b);grid.append(card);
  }
  panel.append(grid);
  }
  cards(left,auctions.filter(a=>a.own),true);
  cards(right,live,false);
 }
 let marketRequest=0,marketTimer,presetKey='';
 function scheduleMarketRefresh(){
  clearTimeout(marketTimer);
  const remaining=(market?.auctions||[]).filter(a=>!a.sold&&!a.expired&&!a.queue&&a.expires>Date.now()).map(a=>a.expires-Date.now());
  marketTimer=setTimeout(()=>{
   if(!win||mode!=='exchange'||busy)return;
   if(document.hidden){scheduleMarketRefresh();return;}
   load();
  },Math.min(60000,...remaining)+150);
 }
 async function load(){
  if(window.TmCloud?.offlineOnly||level()<30)return;
  const token=generation,request=++marketRequest,owner=window.activeCharacterId;
  const current=()=>win&&token===generation&&request===marketRequest&&owner===window.activeCharacterId;
  try{
   const cloud=window.TmCloud?.signedIn;
   if(cloud&&cloudTradeAccess!==true)return;
   const result=cloud?await TmCloud.exchange('board'):await LocalServerClient.market();
   if(current()){
    const old=win.querySelector('form.dc-list-form');
    const draft=old&&Array.from(old.elements,e=>e.value);
    const scroll=win.querySelector('.dc-body')?.scrollTop;
    market=result;render();
    const form=win.querySelector('form.dc-list-form');
    if(form&&draft&&Array.from(form.elements[0].options).some(o=>o.value===draft[0])){
     const [select,qty,price]=form.elements;
     select.value=draft[0];select.onchange();qty.value=draft[1];price.value=draft[2];price.oninput();
    }
    if(scroll)win.querySelector('.dc-body').scrollTop=scroll;
    scheduleMarketRefresh();
    if(cloud&&usesCloudWallet())await loadCloudGacha();
   }
  }catch(e){if(current()){notice=e.message;market=null;render();}}
 }
 async function act(action,data){
  if(busy||level()<30||window.TmCloud?.offlineOnly)return;
  const token=generation,cloud=window.TmCloud?.signedIn;
  if(cloud&&cloudTradeAccess!==true)return;
  busy=true;notice='';marketRequest++;render();
  try{
   if(cloud)await TmCloud.exchange(action,data);
   else await LocalServerClient.act('/api/auction/'+action,data);
   if(token===generation){
    tab=action==='list'?1:tab;
    notice=action==='claim'?'成交鑽石已入帳。':action==='list'?'已登記，已扣 5 鑽石。':action==='buy'?'購買成功，道具在背包，卡片在卡片冊。':cloud?'商品已退回背包，卡片退回卡片冊。':'商品已退回信箱。';
   }
  }catch(e){if(token===generation)notice=e.message;}
  finally{
   busy=false;
   if(win&&mode==='exchange'){market=null;render();await load();}
   else if(win)render();
  }
 }
 async function loadTradeAccess(token){
  let allowed;
  try{allowed=await window.TmCloud.myTradeAccess();}catch{allowed='error';}
  if(win&&generation===token){cloudTradeAccess=allowed;render();if(allowed===true)await load();}
 }
 function open(type='mall',itemKey=''){presetKey=itemKey;clearTimeout(marketTimer);if(window.gameFlowState!=='playing')return;mode=Object.hasOwn(names,type)?type:'mall';tab=0;notice='';generation++;if(!win){win=el('section','diamond-commerce');win.setAttribute('role','dialog');win.setAttribute('aria-label',names[mode]);document.querySelector('.game').append(win);}win.setAttribute('aria-label',names[mode]);cloudEconomy=null;market=null;cloudTradeAccess=null;cloudMercPoints=null;render();if(mode==='exchange'&&window.TmCloud?.signedIn)loadTradeAccess(generation);else if(usesCloudWallet())loadCloudGacha();else if(mode==='exchange'&&level()>=30&&window.LocalServerClient?.online){market=null;render();load();}loadMercPoints(generation);if(mode==='mall'&&window.CardPack){const token=generation;CardPack.check().then(()=>{if(win&&generation===token&&mode==='mall')render();});}win.querySelector('.dc-close').focus();}
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&win){e.preventDefault();close();}});
 window.addEventListener('tianmo-wallet-changed',()=>{
  if(win&&usesCloudWallet()&&!busy)loadCloudGacha();
 });
 return {open,close,get balance(){return balance();}};
})();window.DiamondCommerce=DiamondCommerce;
