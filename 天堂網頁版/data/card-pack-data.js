// The card pack is a regular bag item; its card is granted by the cloud ledger.
(function(root){
 const id=990204,key='etcitem:'+id,cost=10,poolSize=400,ticketCount=1000;
 // Original local assets verified against their byte-identical public Storage objects.
 const media=Object.freeze({icon:'assets/interface/card-pack.webp',video:'assets/interface/card-pack-open.mp4'});
 const rates=Object.freeze({normal:80,flash:10,diamond:10});
 const api=Object.freeze({id,key,cost,poolSize,ticketCount,rates,media});
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 root.CARD_PACK=api;
 const items=INTERFACE_CATALOG.items,rules=ITEM_USE_RULES.definitions;
 const tpl=items.find(i=>i.kind==='etcitem'&&i.id===40737),rule=rules['etcitem:40737'];
 if(!tpl||!rule)throw Error('卡片抽卡包缺少基礎道具資料');
 if(items.some(i=>i.kind==='etcitem'&&i.id===id))throw Error('卡片抽卡包編號重複');
 items.push({...tpl,id,name:'卡片抽卡包',icon:media.icon||tpl.icon,type:'other',weight:0,
  allowed:[...tpl.allowed],bonuses:{...tpl.bonuses},damage:[...tpl.damage],
  sourceRules:{},trade:false,tradable:false,tradeable:false,
  description:'雙擊開啟，1,000 個籤位中 800 個空籤轉為 200 張普通卡之一，另有 100 張閃光卡與 100 張鑽石卡。每包必得 1 張卡：普通 80%、閃光 10%、鑽石 10%，同版本內等機率，直接收入卡片冊。不可交易。'});
 rules[key]={...rule,handler:'custom.CardPack',stackable:true,useType:'normal',minLevel:0,maxLevel:0,bless:1};
})(typeof window!=='undefined'?window:globalThis);
