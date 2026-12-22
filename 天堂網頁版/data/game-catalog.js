// 圖鑑面板共用既有遊戲視窗的鍵盤和關閉操作。
const gameCatalogTitles = {dolls: '魔法娃娃', transforms: '變身卡冊', enchant: 'BOSS附魔', wuhun: '武魂真身', collection: '圖鑑', adventurer: '套裝配對'};
const gameCatalogIcons = {dolls: 'doll', transforms: 'transform', cards: 'transform', enchant: 'attack', wuhun: 'character', collection: 'collection'};
// 天地劫系統分頁（娃娃召喚、BOSS 附魔、武魂）：列表資料快取，讓選取狀態在重畫時保持同一列。
const tdjCatalogRows = {};
function tdjRows(type) {
  if (type === 'enchant') return tdjCatalogRows.enchant ??= bossEnchantData.map(e => ({name: e.stone, e}));
  if (type === 'wuhun') return tdjCatalogRows.wuhun ??= wuhunData.map(w => ({name: w.name, w}));
  return null;
}
// 2026-11-17 使用者：魔法娃娃卡依稀有度排列。稀有度照扭蛋機的分級（doll-gacha-data.js：一般～超越），卡框顏色同變身卡。
const DOLL_TIER_ORDER = ['一般','高級','稀有','英雄','傳說','神話','超越'], DOLL_TIER_TAG = {一般:'white',高級:'green',稀有:'blue',英雄:'red',傳說:'purple',神話:'gold',超越:'transcend'};
function dollTier(id){const root=window.DollEvolution?.rootId(id)??+id;return window.DOLL_GACHA?.tiers.find(t=>t.ids.includes(+id)||t.ids.includes(root))?.tier||'一般';} // 進化階段跟著該系列第一階的品階
const tdjWuhunTierTag = {下品: 'white', 上品: 'green', 極品: 'blue', 千年: 'red', 萬年: 'purple', 上古: 'gold', 四神獸: 'transcend'};
const lineageMCardTiers = {
  "white": "白卡 · 一般",
  "green": "綠卡 · 高級",
  "blue": "藍卡 · 稀有",
  "red": "紅卡 · 英雄",
  "purple": "紫卡 · 傳說",
  "gold": "金卡 · 神話"
};
// 天堂W 官方階級（gradeId）→ 名稱與卡框顏色。
const lineageWGrades = {
  1: ['一般', 'white'], 2: ['高級', 'green'], 3: ['稀有', 'blue'], 4: ['英雄', 'red'],
  5: ['傳說', 'purple'], 6: ['神話', 'gold'], 7: ['超越', 'transcend'], 8: ['唯一', 'unique']
};
const lineageMTransformCards = [
  {
    "name": "哥布林",
    "tier": "white",
    "source": "https://mineagem.pixnet.net/blog/posts/15065225772",
    "sourceLabel": "韓版公開圖鑑",
    "portrait": 3861
  },
  {
    "name": "石頭高崙",
    "tier": "green",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=4199",
    "portrait": 3904
  },
  {
    "name": "菲爾菲爾",
    "tier": "blue",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=4199"
  },
  {
    "name": "佩利克",
    "tier": "blue",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=4199"
  },
  {
    "name": "瑪依奴",
    "tier": "blue",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=4199"
  },
  {
    "name": "冰原狼人",
    "tier": "blue",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=4199"
  },
  {
    "name": "凱普莉夏",
    "tier": "red",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=4199"
  },
  {
    "name": "潘",
    "tier": "red",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=4199"
  },
  {
    "name": "天鵝的勞安格林",
    "tier": "purple",
    "source": "https://www.gametsg.net/henshin.html",
    "sourceLabel": "天堂M透視鏡",
    "effects": [
      "攻擊速度 +145%",
      "移動速度 +5%",
      "施法速度 +20%"
    ]
  },
  {
    "name": "白金死亡騎士",
    "tier": "gold",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=4199"
  },
  {
    "name": "真屠龍者",
    "tier": "gold",
    "source": "https://lineagem-event.beanfun.com/EventAD/EventAD?EventADID=12237",
    "effects": [
      "攻擊速度 +180%",
      "移動速度 +15%",
      "施法速度 +20%"
    ]
  }
];
const gameCollections = [];
gameDialogClose.onclick = () => closePanel();
const catalogClosePanel = closePanel;
closePanel = function () {
  gameDialog.classList.remove('game-catalog-panel','wuhun-panel','transform-catalog-panel','doll-catalog-panel');
  catalogClosePanel();
};

function catalogButton(label, action, className = '') {
  const button = uiElement('button', className, label);
  button.type = 'button';
  button.onclick = action;
  return button;
}

const catalogPortraits = {
  "transforms-8817": [
    "transforms-8817.png",
    "sprite"
  ],
  "transforms-8774": [
    "transforms-8774.png",
    "sprite"
  ],
  "transforms-8900": [
    "transforms-8900.png",
    "sprite"
  ],
  "transforms-8851": [
    "transforms-8851.png",
    "sprite"
  ],
  "transforms-8812": [
    "transforms-8812.png",
    "sprite"
  ],
  "transforms-9003": [
    "transforms-9003.png",
    "sprite"
  ],
  "transforms-8913": [
    "transforms-8913.png",
    "sprite"
  ],
  "transforms-8978": [
    "transforms-8978.png",
    "sprite"
  ],
  "dolls-55000": [
    "dolls-55000.png",
    "sprite"
  ],
  "dolls-55001": [
    "dolls-55001.png",
    "sprite"
  ],
  "dolls-55002": [
    "dolls-55002.png",
    "sprite"
  ],
  "dolls-55003": [
    "dolls-55003.png",
    "sprite"
  ],
  "dolls-55004": [
    "dolls-55004.png",
    "sprite"
  ],
  "dolls-55005": [
    "dolls-55005.png",
    "sprite"
  ],
  "dolls-55006": [
    "dolls-55006.png",
    "sprite"
  ],
  "dolls-55007": [
    "dolls-55007.png",
    "sprite"
  ],
  "dolls-55008": [
    "dolls-55008.png",
    "sprite"
  ],
  "dolls-55009": [
    "dolls-55009.png",
    "sprite"
  ],
  "dolls-55010": [
    "dolls-55010.png",
    "sprite"
  ],
  "dolls-55011": [
    "dolls-55011.png",
    "sprite"
  ],
  "dolls-55012": [
    "dolls-55012.png",
    "sprite"
  ],
  "dolls-55013": [
    "dolls-55013.png",
    "sprite"
  ],
  "dolls-55015": [
    "dolls-55015.gif",
    "item"
  ],
  "dolls-55016": [
    "dolls-55016.gif",
    "item"
  ],
  "dolls-55017": [
    "dolls-55017.gif",
    "item"
  ],
  "dolls-55018": [
    "dolls-55018.gif",
    "item"
  ],
  "dolls-55019": [
    "dolls-55019.gif",
    "item"
  ],
  "dolls-55020": [
    "dolls-55020.gif",
    "item"
  ],
  "dolls-55021": [
    "dolls-55021.gif",
    "item"
  ],
  "dolls-55022": [
    "dolls-55022.gif",
    "item"
  ],
  "dolls-55023": [
    "dolls-55023.gif",
    "item"
  ],
  "dolls-55024": [
    "dolls-55024.gif",
    "item"
  ],
  "dolls-55025": [
    "dolls-55025.gif",
    "item"
  ],
  "dolls-55026": [
    "dolls-55026.gif",
    "item"
  ],
  "dolls-55027": [
    "dolls-55027.gif",
    "item"
  ],
  "dolls-55028": [
    "dolls-55028.gif",
    "item"
  ],
  "dolls-55029": [
    "dolls-55029.png",
    "sprite"
  ],
  "dolls-55030": [
    "dolls-55030.png",
    "sprite"
  ],
  "dolls-55031": [
    "dolls-55031.png",
    "sprite"
  ],
  "dolls-55032": [
    "dolls-55032.png",
    "sprite"
  ],
  "dolls-55033": [
    "dolls-55033.gif",
    "item"
  ],
  "dolls-55034": [
    "dolls-55034.gif",
    "item"
  ],
  "dolls-55035": [
    "dolls-55035.gif",
    "item"
  ],
  "dolls-55036": [
    "dolls-55036.gif",
    "item"
  ],
  "dolls-55037": [
    "dolls-55037.gif",
    "item"
  ],
  "dolls-55038": [
    "dolls-55038.gif",
    "item"
  ],
  "dolls-55039": [
    "dolls-55039.gif",
    "item"
  ],
  "dolls-55040": [
    "dolls-55040.gif",
    "item"
  ],
  "dolls-55041": [
    "dolls-55041.png",
    "sprite"
  ],
  "dolls-55042": [
    "dolls-55042.png",
    "sprite"
  ],
  "dolls-55043": [
    "dolls-55043.png",
    "sprite"
  ],
  "dolls-55044": [
    "dolls-55044.png",
    "sprite"
  ],
  "dolls-55045": [
    "dolls-55045.png",
    "sprite"
  ],
  "dolls-55046": [
    "dolls-55046.png",
    "sprite"
  ],
  "dolls-55047": [
    "dolls-55047.png",
    "sprite"
  ],
  "dolls-55048": [
    "dolls-55048.png",
    "sprite"
  ],
  "dolls-55049": [
    "dolls-55049.png",
    "sprite"
  ],
  "dolls-55050": [
    "dolls-55050.png",
    "sprite"
  ],
  "dolls-55051": [
    "dolls-55051.png",
    "sprite"
  ],
  "dolls-55052": [
    "dolls-55052.png",
    "sprite"
  ],
  "dolls-55053": [
    "dolls-55053.gif",
    "item"
  ],
  "dolls-55054": [
    "dolls-55054.gif",
    "item"
  ],
  "dolls-55055": [
    "dolls-55055.gif",
    "item"
  ],
  "dolls-55056": [
    "dolls-55056.gif",
    "item"
  ],
  "dolls-55057": [
    "dolls-55057.gif",
    "item"
  ],
  "dolls-55058": [
    "dolls-55058.gif",
    "item"
  ],
  "dolls-55059": [
    "dolls-55059.gif",
    "item"
  ],
  "dolls-55060": [
    "dolls-55060.gif",
    "item"
  ],
  "dolls-55061": [
    "dolls-55061.gif",
    "item"
  ],
  "dolls-55062": [
    "dolls-55062.gif",
    "item"
  ],
  "dolls-55063": [
    "dolls-55063.gif",
    "item"
  ],
  "dolls-55064": [
    "dolls-55064.gif",
    "item"
  ],
  "dolls-55065": [
    "dolls-55065.gif",
    "item"
  ],
  "dolls-55066": [
    "dolls-55066.gif",
    "item"
  ],
  "dolls-55067": [
    "dolls-55067.gif",
    "item"
  ],
  "dolls-55068": [
    "dolls-55068.gif",
    "item"
  ],
  "dolls-55069": [
    "dolls-55069.gif",
    "item"
  ],
  "dolls-55070": [
    "dolls-55070.gif",
    "item"
  ],
  "dolls-55071": [
    "dolls-55071.gif",
    "item"
  ],
  "dolls-55072": [
    "dolls-55072.gif",
    "item"
  ],
  "dolls-55073": [
    "dolls-55073.gif",
    "item"
  ],
  "dolls-55074": [
    "dolls-55074.gif",
    "item"
  ],
  "dolls-55075": [
    "dolls-55075.gif",
    "item"
  ],
  "dolls-55076": [
    "dolls-55076.gif",
    "item"
  ],
  "dolls-55077": [
    "dolls-55077.gif",
    "item"
  ],
  "dolls-55078": [
    "dolls-55078.gif",
    "item"
  ],
  "dolls-55079": [
    "dolls-55079.gif",
    "item"
  ],
  "dolls-55080": [
    "dolls-55080.gif",
    "item"
  ],
  "dolls-55081": [
    "dolls-55081.gif",
    "item"
  ],
  "dolls-55082": [
    "dolls-55082.gif",
    "item"
  ],
  "transforms-947": [
    "transforms-947.png",
    "sprite"
  ],
  "transforms-979": [
    "transforms-979.png",
    "sprite"
  ],
  "transforms-3906": [
    "transforms-3906.png",
    "sprite"
  ],
  "transforms-3860": [
    "transforms-3860.png",
    "sprite"
  ],
  "transforms-3861": [
    "transforms-3861.png",
    "sprite"
  ],
  "transforms-3862": [
    "transforms-3862.png",
    "sprite"
  ],
  "transforms-3863": [
    "transforms-3863.png",
    "sprite"
  ],
  "transforms-3864": [
    "transforms-3864.png",
    "sprite"
  ],
  "transforms-3865": [
    "transforms-3865.png",
    "sprite"
  ],
  "transforms-3904": [
    "transforms-3904.png",
    "sprite"
  ],
  "transforms-29": [
    "transforms-29.png",
    "sprite"
  ],
  "transforms-1037": [
    "transforms-1037.png",
    "sprite"
  ],
  "transforms-1039": [
    "transforms-1039.png",
    "sprite"
  ],
  "transforms-3866": [
    "transforms-3866.png",
    "sprite"
  ],
  "transforms-3867": [
    "transforms-3867.png",
    "sprite"
  ],
  "transforms-3868": [
    "transforms-3868.png",
    "sprite"
  ],
  "transforms-3869": [
    "transforms-3869.png",
    "sprite"
  ],
  "transforms-3870": [
    "transforms-3870.png",
    "sprite"
  ],
  "transforms-2374": [
    "transforms-2374.png",
    "sprite"
  ],
  "transforms-2377": [
    "transforms-2377.png",
    "sprite"
  ],
  "transforms-3871": [
    "transforms-3871.png",
    "sprite"
  ],
  "transforms-2376": [
    "transforms-2376.png",
    "sprite"
  ],
  "transforms-95": [
    "transforms-95.png",
    "sprite"
  ],
  "transforms-3872": [
    "transforms-3872.png",
    "sprite"
  ],
  "transforms-3873": [
    "transforms-3873.png",
    "sprite"
  ],
  "transforms-2378": [
    "transforms-2378.png",
    "sprite"
  ],
  "transforms-3874": [
    "transforms-3874.png",
    "sprite"
  ],
  "transforms-146": [
    "transforms-146.png",
    "sprite"
  ],
  "transforms-3875": [
    "transforms-3875.png",
    "sprite"
  ],
  "transforms-3876": [
    "transforms-3876.png",
    "sprite"
  ],
  "transforms-951": [
    "transforms-951.png",
    "sprite"
  ],
  "transforms-1047": [
    "transforms-1047.png",
    "sprite"
  ],
  "transforms-3877": [
    "transforms-3877.png",
    "sprite"
  ],
  "transforms-3878": [
    "transforms-3878.png",
    "sprite"
  ],
  "transforms-3879": [
    "transforms-3879.png",
    "sprite"
  ],
  "transforms-3880": [
    "transforms-3880.png",
    "sprite"
  ],
  "transforms-2323": [
    "transforms-2323.png",
    "sprite"
  ],
  "transforms-2386": [
    "transforms-2386.png",
    "sprite"
  ],
  "transforms-2387": [
    "transforms-2387.png",
    "sprite"
  ],
  "transforms-2385": [
    "transforms-2385.png",
    "sprite"
  ],
  "transforms-3630": [
    "transforms-3630.png",
    "sprite"
  ],
  "transforms-3631": [
    "transforms-3631.png",
    "sprite"
  ],
  "transforms-3632": [
    "transforms-3632.png",
    "sprite"
  ],
  "transforms-3633": [
    "transforms-3633.png",
    "sprite"
  ],
  "transforms-3881": [
    "transforms-3881.png",
    "sprite"
  ],
  "transforms-3884": [
    "transforms-3884.png",
    "sprite"
  ],
  "transforms-3885": [
    "transforms-3885.png",
    "sprite"
  ],
  "transforms-3882": [
    "transforms-3882.png",
    "sprite"
  ],
  "transforms-3883": [
    "transforms-3883.png",
    "sprite"
  ],
  "transforms-3634": [
    "transforms-3634.png",
    "sprite"
  ],
  "transforms-3887": [
    "transforms-3887.png",
    "sprite"
  ],
  "transforms-3888": [
    "transforms-3888.png",
    "sprite"
  ],
  "transforms-3905": [
    "transforms-3905.png",
    "sprite"
  ],
  "transforms-3784": [
    "transforms-3784.png",
    "sprite"
  ],
  "transforms-2284": [
    "transforms-2284.png",
    "sprite"
  ],
  "transforms-3945": [
    "transforms-3945.png",
    "sprite"
  ],
  "transforms-3950": [
    "transforms-3950.png",
    "sprite"
  ],
  "transforms-2384": [
    "transforms-2384.png",
    "sprite"
  ],
  "transforms-4918": [
    "transforms-4918.png",
    "sprite"
  ],
  "transforms-4925": [
    "transforms-4925.png",
    "sprite"
  ],
  "transforms-3886": [
    "transforms-3886.png",
    "sprite"
  ],
  "transforms-4917": [
    "transforms-4917.png",
    "sprite"
  ],
  "transforms-4920": [
    "transforms-4920.png",
    "sprite"
  ],
  "transforms-3102": [
    "transforms-3102.png",
    "sprite"
  ],
  "transforms-4919": [
    "transforms-4919.png",
    "sprite"
  ],
  "transforms-4922": [
    "transforms-4922.png",
    "sprite"
  ],
  "transforms-4924": [
    "transforms-4924.png",
    "sprite"
  ],
  "transforms-4926": [
    "transforms-4926.png",
    "sprite"
  ],
  "transforms-3103": [
    "transforms-3103.png",
    "sprite"
  ],
  "transforms-4921": [
    "transforms-4921.png",
    "sprite"
  ],
  "transforms-4932": [
    "transforms-4932.png",
    "sprite"
  ],
  "transforms-3890": [
    "transforms-3890.png",
    "sprite"
  ],
  "transforms-3891": [
    "transforms-3891.png",
    "sprite"
  ],
  "transforms-3892": [
    "transforms-3892.png",
    "sprite"
  ],
  "transforms-5727": [
    "transforms-5727.png",
    "sprite"
  ],
  "transforms-3893": [
    "transforms-3893.png",
    "sprite"
  ],
  "transforms-3894": [
    "transforms-3894.png",
    "sprite"
  ],
  "transforms-3895": [
    "transforms-3895.png",
    "sprite"
  ],
  "transforms-5730": [
    "transforms-5730.png",
    "sprite"
  ],
  "transforms-3896": [
    "transforms-3896.png",
    "sprite"
  ],
  "transforms-3897": [
    "transforms-3897.png",
    "sprite"
  ],
  "transforms-3898": [
    "transforms-3898.png",
    "sprite"
  ],
  "transforms-5733": [
    "transforms-5733.png",
    "sprite"
  ],
  "transforms-3899": [
    "transforms-3899.png",
    "sprite"
  ],
  "transforms-3900": [
    "transforms-3900.png",
    "sprite"
  ],
  "transforms-3901": [
    "transforms-3901.png",
    "sprite"
  ],
  "transforms-5736": [
    "transforms-5736.png",
    "sprite"
  ],
  "transforms-2501": [
    "transforms-2501.png",
    "sprite"
  ],
  "transforms-2388": [
    "transforms-2388.png",
    "sprite"
  ],
  "transforms-3952": [
    "transforms-3952.png",
    "sprite"
  ],
  "transforms-4767": [
    "transforms-4767.png",
    "sprite"
  ],
  "transforms-4769": [
    "transforms-4769.png",
    "sprite"
  ],
  "transforms-4928": [
    "transforms-4928.png",
    "sprite"
  ],
  "transforms-4929": [
    "transforms-4929.png",
    "sprite"
  ],
  "transforms-938": [
    "transforms-938.png",
    "sprite"
  ],
  "transforms-2064": [
    "transforms-2064.png",
    "sprite"
  ],
  "transforms-4227": [
    "transforms-4227.png",
    "sprite"
  ],
  "transforms-3750": [
    "transforms-3750.png",
    "sprite"
  ],
  "transforms-3664": [
    "transforms-3664.png",
    "sprite"
  ],
  "transforms-6010": [
    "transforms-6010.png",
    "sprite"
  ],
  "transforms-6089": [
    "transforms-6089.png",
    "sprite"
  ],
  "transforms-4000": [
    "transforms-4000.png",
    "sprite"
  ],
  "transforms-4001": [
    "transforms-4001.png",
    "sprite"
  ],
  "transforms-4002": [
    "transforms-4002.png",
    "sprite"
  ],
  "transforms-4004": [
    "transforms-4004.png",
    "sprite"
  ],
  "transforms-4186": [
    "transforms-4186.png",
    "sprite"
  ],
  "transforms-4188": [
    "transforms-4188.png",
    "sprite"
  ],
  "transforms-4190": [
    "transforms-4190.png",
    "sprite"
  ],
  "transforms-6002": [
    "transforms-6002.png",
    "sprite"
  ],
  "transforms-6137": [
    "transforms-6137.png",
    "sprite"
  ],
  "transforms-6140": [
    "transforms-6140.png",
    "sprite"
  ],
  "transforms-6136": [
    "transforms-6136.png",
    "sprite"
  ],
  "transforms-6139": [
    "transforms-6139.png",
    "sprite"
  ],
  "transforms-6138": [
    "transforms-6138.png",
    "sprite"
  ],
  "transforms-6267": [
    "transforms-6267.png",
    "sprite"
  ],
  "transforms-6268": [
    "transforms-6268.png",
    "sprite"
  ],
  "transforms-6269": [
    "transforms-6269.png",
    "sprite"
  ],
  "transforms-6279": [
    "transforms-6279.png",
    "sprite"
  ],
  "transforms-6142": [
    "transforms-6142.png",
    "sprite"
  ],
  "transforms-6145": [
    "transforms-6145.png",
    "sprite"
  ],
  "transforms-6141": [
    "transforms-6141.png",
    "sprite"
  ],
  "transforms-6144": [
    "transforms-6144.png",
    "sprite"
  ],
  "transforms-6143": [
    "transforms-6143.png",
    "sprite"
  ],
  "transforms-6270": [
    "transforms-6270.png",
    "sprite"
  ],
  "transforms-6271": [
    "transforms-6271.png",
    "sprite"
  ],
  "transforms-6272": [
    "transforms-6272.png",
    "sprite"
  ],
  "transforms-6280": [
    "transforms-6280.png",
    "sprite"
  ],
  "transforms-6147": [
    "transforms-6147.png",
    "sprite"
  ],
  "transforms-6150": [
    "transforms-6150.png",
    "sprite"
  ],
  "transforms-6146": [
    "transforms-6146.png",
    "sprite"
  ],
  "transforms-6149": [
    "transforms-6149.png",
    "sprite"
  ],
  "transforms-6148": [
    "transforms-6148.png",
    "sprite"
  ],
  "transforms-6273": [
    "transforms-6273.png",
    "sprite"
  ],
  "transforms-6274": [
    "transforms-6274.png",
    "sprite"
  ],
  "transforms-6275": [
    "transforms-6275.png",
    "sprite"
  ],
  "transforms-6281": [
    "transforms-6281.png",
    "sprite"
  ],
  "transforms-6152": [
    "transforms-6152.png",
    "sprite"
  ],
  "transforms-6155": [
    "transforms-6155.png",
    "sprite"
  ],
  "transforms-6151": [
    "transforms-6151.png",
    "sprite"
  ],
  "transforms-6154": [
    "transforms-6154.png",
    "sprite"
  ],
  "transforms-6153": [
    "transforms-6153.png",
    "sprite"
  ],
  "transforms-6276": [
    "transforms-6276.png",
    "sprite"
  ],
  "transforms-6277": [
    "transforms-6277.png",
    "sprite"
  ],
  "transforms-6278": [
    "transforms-6278.png",
    "sprite"
  ],
  "transforms-6282": [
    "transforms-6282.png",
    "sprite"
  ],
  "transforms-6157": [
    "transforms-6157.png",
    "sprite"
  ],
  "transforms-6160": [
    "transforms-6160.png",
    "sprite"
  ],
  "transforms-6156": [
    "transforms-6156.png",
    "sprite"
  ],
  "transforms-6159": [
    "transforms-6159.png",
    "sprite"
  ],
  "transforms-6158": [
    "transforms-6158.png",
    "sprite"
  ],
  "transforms-6284": [
    "transforms-6284.png",
    "sprite"
  ],
  "transforms-3902": [
    "transforms-3902.png",
    "sprite"
  ],
  "transforms-3903": [
    "transforms-3903.png",
    "sprite"
  ],
  "transforms-5976": [
    "transforms-5976.png",
    "sprite"
  ],
  "transforms-6086": [
    "transforms-6086.png",
    "sprite"
  ],
  "transforms-6087": [
    "transforms-6087.png",
    "sprite"
  ],
  "transforms-6088": [
    "transforms-6088.png",
    "sprite"
  ],
  "transforms-6034": [
    "transforms-6034.png",
    "sprite"
  ],
  "transforms-6035": [
    "transforms-6035.png",
    "sprite"
  ],
  "transforms-9987": [
    "transforms-9987.png",
    "sprite"
  ],
  "transforms-9988": [
    "transforms-9988.png",
    "sprite"
  ],
  "transforms-9989": [
    "transforms-9989.png",
    "sprite"
  ],
  "transforms-9990": [
    "transforms-9990.png",
    "sprite"
  ],
  "transforms-9991": [
    "transforms-9991.png",
    "sprite"
  ],
  "transforms-9205": [
    "transforms-9205.png",
    "sprite"
  ],
  "transforms-9011": [
    "transforms-9011.png",
    "sprite"
  ],
  "transforms-9225": [
    "transforms-9225.png",
    "sprite"
  ],
  "transforms-9206": [
    "transforms-9206.png",
    "sprite"
  ],
  "transforms-9012": [
    "transforms-9012.png",
    "sprite"
  ],
  "transforms-9226": [
    "transforms-9226.png",
    "sprite"
  ],
  "transforms-8860": [
    "transforms-8860.png",
    "sprite"
  ],
  "transforms-8859": [
    "transforms-8859.png",
    "sprite"
  ],
  "transforms-2437": [
    "transforms-2437.png",
    "sprite"
  ],
  "transforms-2438": [
    "transforms-2438.png",
    "sprite"
  ],
  "transforms-8858": [
    "transforms-8858.png",
    "sprite"
  ],
  "transforms-8865": [
    "transforms-8865.png",
    "sprite"
  ],
  "transforms-8866": [
    "transforms-8866.png",
    "sprite"
  ],
  "transforms-8868": [
    "transforms-8868.png",
    "sprite"
  ],
  "transforms-8863": [
    "transforms-8863.png",
    "sprite"
  ],
  "transforms-8864": [
    "transforms-8864.png",
    "sprite"
  ],
  "transforms-8867": [
    "transforms-8867.png",
    "sprite"
  ],
  "transforms-8862": [
    "transforms-8862.png",
    "sprite"
  ],
  "transforms-8861": [
    "transforms-8861.png",
    "sprite"
  ],
  "transforms-8781": [
    "transforms-8781.png",
    "sprite"
  ],
  "transforms-8782": [
    "transforms-8782.png",
    "sprite"
  ],
  "transforms-8783": [
    "transforms-8783.png",
    "sprite"
  ],
  "transforms-8784": [
    "transforms-8784.png",
    "sprite"
  ],
  "transforms-8785": [
    "transforms-8785.png",
    "sprite"
  ],
  "transforms-8786": [
    "transforms-8786.png",
    "sprite"
  ],
  "transforms-8787": [
    "transforms-8787.png",
    "sprite"
  ],
  "transforms-8788": [
    "transforms-8788.png",
    "sprite"
  ],
  "transforms-8789": [
    "transforms-8789.png",
    "sprite"
  ],
  "transforms-8790": [
    "transforms-8790.png",
    "sprite"
  ],
  "transforms-8791": [
    "transforms-8791.png",
    "sprite"
  ],
  "transforms-8792": [
    "transforms-8792.png",
    "sprite"
  ],
  "transforms-8793": [
    "transforms-8793.png",
    "sprite"
  ],
  "transforms-8794": [
    "transforms-8794.png",
    "sprite"
  ],
  "transforms-8795": [
    "transforms-8795.png",
    "sprite"
  ],
  "transforms-8796": [
    "transforms-8796.png",
    "sprite"
  ],
  "transforms-8797": [
    "transforms-8797.png",
    "sprite"
  ],
  "transforms-8798": [
    "transforms-8798.png",
    "sprite"
  ],
  "transforms-8799": [
    "transforms-8799.png",
    "sprite"
  ],
  "transforms-8800": [
    "transforms-8800.png",
    "sprite"
  ],
  "transforms-8801": [
    "transforms-8801.png",
    "sprite"
  ],
  "transforms-8802": [
    "transforms-8802.png",
    "sprite"
  ],
  "transforms-8803": [
    "transforms-8803.png",
    "sprite"
  ],
  "transforms-8804": [
    "transforms-8804.png",
    "sprite"
  ],
  "transforms-8805": [
    "transforms-8805.png",
    "sprite"
  ],
  "transforms-8806": [
    "transforms-8806.png",
    "sprite"
  ],
  "transforms-8807": [
    "transforms-8807.png",
    "sprite"
  ],
  "transforms-8808": [
    "transforms-8808.png",
    "sprite"
  ],
  "transforms-945": [
    "transforms-945.png",
    "sprite"
  ],
  "dolls-39039": [
    "client-doll-13183.png",
    "sprite"
  ],
  "dolls-39149": [
    "client-doll-13344.png",
    "sprite"
  ],
  "dolls-39150": [
    "client-doll-13345.png",
    "sprite"
  ],
  "dolls-55084": [
    "client-doll-3891.png",
    "sprite"
  ],
  "dolls-55085": [
    "client-doll-3894.png",
    "sprite"
  ],
  "dolls-55086": [
    "client-doll-3897.png",
    "sprite"
  ],
  "dolls-55087": [
    "client-doll-3900.png",
    "sprite"
  ],
  "dolls-80254": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-80255": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-80256": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-80257": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-80258": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-80259": [
    "client-doll-11229.png",
    "sprite"
  ],
  "dolls-80260": [
    "client-doll-11227.png",
    "sprite"
  ],
  "dolls-80261": [
    "client-doll-11225.png",
    "sprite"
  ],
  "dolls-80262": [
    "client-doll-11611.png",
    "sprite"
  ],
  "dolls-80263": [
    "client-doll-11608.png",
    "sprite"
  ],
  "dolls-80264": [
    "client-doll-14303.png",
    "sprite"
  ],
  "dolls-80265": [
    "client-doll-8751.png",
    "sprite"
  ],
  "dolls-80266": [
    "client-doll-11316.png",
    "sprite"
  ],
  "dolls-80267": [
    "client-doll-11111.png",
    "sprite"
  ],
  "dolls-80268": [
    "client-doll-10717.png",
    "sprite"
  ],
  "dolls-80269": [
    "client-doll-10741.png",
    "sprite"
  ],
  "dolls-80270": [
    "client-doll-10742.png",
    "sprite"
  ],
  "dolls-80271": [
    "client-doll-10720.png",
    "sprite"
  ],
  "dolls-80272": [
    "client-doll-10723.png",
    "sprite"
  ],
  "dolls-80273": [
    "client-doll-10726.png",
    "sprite"
  ],
  "dolls-80274": [
    "client-doll-10729.png",
    "sprite"
  ],
  "dolls-80275": [
    "client-doll-10743.png",
    "sprite"
  ],
  "dolls-80276": [
    "client-doll-10744.png",
    "sprite"
  ],
  "dolls-80277": [
    "client-doll-10732.png",
    "sprite"
  ],
  "dolls-80278": [
    "client-doll-10735.png",
    "sprite"
  ],
  "dolls-80279": [
    "client-doll-10738.png",
    "sprite"
  ],
  "dolls-80280": [
    "client-doll-12991.png",
    "sprite"
  ],
  "dolls-80281": [
    "client-doll-13183.png",
    "sprite"
  ],
  "dolls-80282": [
    "client-doll-13187.png",
    "sprite"
  ],
  "dolls-80283": [
    "client-doll-13191.png",
    "sprite"
  ],
  "dolls-80286": [
    "client-doll-13250.png",
    "sprite"
  ],
  "dolls-80287": [
    "client-doll-13254.png",
    "sprite"
  ],
  "dolls-80288": [
    "client-doll-13258.png",
    "sprite"
  ],
  "dolls-80290": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80291": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80292": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80293": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80294": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80295": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80296": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80297": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80298": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80299": [
    "client-doll-13342.png",
    "sprite"
  ],
  "dolls-80300": [
    "client-doll-13344.png",
    "sprite"
  ],
  "dolls-80301": [
    "client-doll-13344.png",
    "sprite"
  ],
  "dolls-80302": [
    "client-doll-13344.png",
    "sprite"
  ],
  "dolls-80303": [
    "client-doll-13344.png",
    "sprite"
  ],
  "dolls-80304": [
    "client-doll-13344.png",
    "sprite"
  ],
  "dolls-80305": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80306": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80307": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80308": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80309": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80310": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80311": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80312": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80313": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80314": [
    "client-doll-13343.png",
    "sprite"
  ],
  "dolls-80315": [
    "client-doll-13345.png",
    "sprite"
  ],
  "dolls-80316": [
    "client-doll-13345.png",
    "sprite"
  ],
  "dolls-80317": [
    "client-doll-13345.png",
    "sprite"
  ],
  "dolls-80318": [
    "client-doll-13345.png",
    "sprite"
  ],
  "dolls-80319": [
    "client-doll-13345.png",
    "sprite"
  ],
  "dolls-80339": [
    "client-doll-12539.png",
    "sprite"
  ],
  "dolls-80340": [
    "client-doll-13577.png",
    "sprite"
  ],
  "dolls-80341": [
    "client-doll-13573.png",
    "sprite"
  ],
  "dolls-80342": [
    "client-doll-13524.png",
    "sprite"
  ],
  "dolls-80365": [
    "client-doll-14812.png",
    "sprite"
  ],
  "dolls-80366": [
    "client-doll-14812.png",
    "sprite"
  ],
  "dolls-80367": [
    "client-doll-14812.png",
    "sprite"
  ],
  "dolls-80368": [
    "client-doll-14809.png",
    "sprite"
  ],
  "dolls-80369": [
    "client-doll-14809.png",
    "sprite"
  ],
  "dolls-80370": [
    "client-doll-14809.png",
    "sprite"
  ],
  "dolls-80371": [
    "client-doll-14829.png",
    "sprite"
  ],
  "dolls-80372": [
    "client-doll-14829.png",
    "sprite"
  ],
  "dolls-80373": [
    "client-doll-14829.png",
    "sprite"
  ],
  "dolls-80374": [
    "client-doll-14805.png",
    "sprite"
  ],
  "dolls-80375": [
    "client-doll-14805.png",
    "sprite"
  ],
  "dolls-80376": [
    "client-doll-14805.png",
    "sprite"
  ],
  "dolls-80377": [
    "client-doll-14848.png",
    "sprite"
  ],
  "dolls-80382": [
    "client-doll-16064.png",
    "sprite"
  ],
  "dolls-300201": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-300202": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-300203": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-300204": [
    "client-doll-5933.png",
    "sprite"
  ],
  "dolls-300205": [
    "client-doll-5933.png",
    "sprite"
  ]
};

let transformBookCache = null;
function transformBookRows() {
  transformBookCache ??= [...TransformCards.book].sort(TransformRarity.compare).map(card => ({name: card.n, grade: card.g, card}));
  return transformBookCache;
}

function catalogPortrait(type, row, preview = false) {
  if (type === 'enchant' || type === 'wuhun') {
    const src = type === 'enchant' ? TdjSystems.enchant.image(row.e) : TdjSystems.wuhun.image(row.w);
    if (!src) return uiElement('span', 'game-catalog-missing', '尚無外觀圖');
    const img = uiElement('img', 'game-catalog-portrait' + (preview ? ' game-catalog-preview' : ''));
    if (type === 'wuhun') img.classList.add('game-catalog-wuhun-phantom');
    img.src = src; img.alt = preview ? row.name : ''; img.loading = preview ? 'eager' : 'lazy'; img.decoding = 'async';
    img.onerror = () => img.replaceWith(uiElement('span', 'game-catalog-missing', '圖片未能載入'));
    return img;
  }
  if (type === 'transforms') {
    if(row.card.unavailable)return uiElement('span','game-catalog-missing','尚缺原始動作素材');
    const img = uiElement('img', 'game-catalog-portrait' + (preview ? ' game-catalog-preview' : ''));
    img.src = TransformCards.portrait(row.card);
    img.alt = preview ? row.name + '外觀' : '';
    img.loading = preview ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.onerror = () => img.replaceWith(uiElement('span', 'game-catalog-missing', '圖片未能載入'));
    return img;
  }
  const asset = type === "cards" ? catalogPortraits["transforms-" + row.portrait] : catalogPortraits[type + "-" + row.id] || (row.img ? [row.img, "sprite"] : null);
  const className = "game-catalog-portrait" + (preview ? " game-catalog-preview" : "");
  if (!asset && type !== "collection" && type !== "cards") {
    return uiElement("span", "game-catalog-missing", "尚無外觀圖");
  }
  if (!asset) {
    const fallback = referenceSkinIcon(gameCatalogIcons[type]);
    fallback.classList.add("game-catalog-preview");
    return fallback;
  }
  const img = uiElement("img", className);
  img.src = "assets/interface/catalog-portraits/" + asset[0];
  img.alt = preview ? row.name + (asset[1] === "item" ? "道具圖示" : "外觀") : "";
  img.title = asset[1] === "item" ? "原本道具圖示" : row.name;
  img.loading = preview ? "eager" : "lazy";
  img.decoding = "async";
  img.onerror = () => img.replaceWith(uiElement("span", "game-catalog-missing", "圖片未能載入"));
  return img;
}

function openGameCatalog(type) {
  cancelPointerGesture({preserveNavigation:true});
  previous = menuButton;
  gameDialog.classList.remove('reference-menu-panel', 'classic-panel');
  gameDialog.classList.add('game-catalog-panel');
  gameDialog.classList.toggle('wuhun-panel',type==='wuhun');
  gameDialog.classList.toggle('doll-catalog-panel',type==='dolls');
  gameDialog.classList.toggle('transform-catalog-panel',type==='transforms');
  gameDialog.setAttribute('aria-label', gameCatalogTitles[type]);
  gameDialogClose.hidden = false;
  gameDialog.hidden = false;

  const title = uiElement('h2', 'game-catalog-title', gameCatalogTitles[type]);
  const tabs = uiElement('nav', 'game-catalog-tabs');
  tabs.setAttribute('aria-label', '圖鑑分類');
  for (const [key, label] of (['collection','adventurer'].includes(type) ? [['collection','圖鑑'],['adventurer','套裝配對']] : [])) {
    const button = catalogButton(label, () => openGameCatalog(key));
    button.setAttribute('aria-pressed', String(key === type));
    tabs.append(button);
  }
  const layout = uiElement('div', 'game-catalog-layout');
  const sidebar = uiElement('aside', 'game-catalog-sidebar');
  const results = uiElement('div', 'game-catalog-results');
  const detail = uiElement('div', 'game-catalog-detail');
  const search = uiElement('input', 'game-catalog-search');
  search.type = 'search';
  search.placeholder = '搜尋名稱或外觀編號';
  search.setAttribute('aria-label', search.placeholder);
  const cards = uiElement('div', type === 'collection' ? 'game-catalog-sets' : 'game-catalog-cards');
  results.append(search);
  results.append(cards);
  const soulStage=type==='wuhun'?uiElement('section','wuhun-stage'):null;
  if(soulStage){soulStage.classList.add('wuhun-live-stage');soulStage.setAttribute('aria-label','玩家與已裝備武魂預覽');layout.append(sidebar,results,soulStage,detail);}else layout.append(sidebar, results, detail);
  gameDialogContent.replaceChildren(title, ...(['collection','adventurer'].includes(type)?[tabs]:[]), layout);

  if (type === 'collection' || type === 'adventurer') {
    renderEquipmentCollection(sidebar, results, cards, detail, search, gameCollections, type === 'adventurer' ? 'sets' : 'weapon');
    return;
  }
  const entries = type === 'cards' ? lineageMTransformCards
    : type === 'transforms' ? transformBookRows() : type === 'dolls' ? DollEvolution.bases().map((row,i)=>[row,i]).sort((a,b)=>DOLL_TIER_ORDER.indexOf(dollTier(a[0].id))-DOLL_TIER_ORDER.indexOf(dollTier(b[0].id))||a[1]-b[1]).map(x=>x[0]).flatMap(base=>DollEvolution.members(base.id)) /* 2026-11-22 使用者：進化後的每一階也做成卡片才能收納，排在該系列第一階後面 */ : tdjRows(type) || gameCatalogData[type];
  const all = () => true;
  const usedGrades = type === 'transforms' ? [...new Set(entries.map(row => row.grade))].sort((a, b) => a - b) : [];
  const filters = type === 'cards' ? [['全部', all], ...Object.entries(lineageMCardTiers).map(([tier, label]) => [label, row => row.tier === tier])]
    : type === 'transforms' ? [['全部', all], ['已收集', row => TransformCards.owned(row.name) > 0], ...usedGrades.map(grade => [lineageWGrades[grade][0], row => row.grade === grade])] // 2026-11-17 使用者：移除「原始新增」分類（卡片仍依稀有度出現在各分類）
    : type === 'dolls' ? [['全部', all], ['已擁有', row => DollEvolution.members(row.id).some(d=>TdjSystems.dolls.owned(d.id)>0)], ...DOLL_TIER_ORDER.map(tier => [tier, row => dollTier(row.id) === tier])]
    : type === 'enchant' ? [['全部', all], ['已擁有', row => TdjSystems.enchant.stones(row.e.id) > 0]]
    : type === 'wuhun' ? [['全部', all], ['已擁有', row => TdjSystems.wuhun.owned(row.w.id) > 0], ...wuhunTiers.map(tier => [tier, row => row.w.tier === tier])]
    : [['全部', all]];
  let activeFilter = all;
  let selected = type==='wuhun' ? entries.find(row=>String(row.w.id)===String(TdjSystems.wuhun.active))||null : type==='dolls' ? DollEvolution.get(TdjSystems.dolls.active)||null : null;
  let selectedRingSlot=0;

  function syncSoulPreview(){
    if(!soulStage)return;
    soulStage.querySelector('.wuhun-live-scene')?.remove();
    const activeSoulId=TdjSystems.wuhun.active;
    const scene=uiElement('div','wuhun-live-scene'),equipped=wuhunData.find(w=>String(w.id)===String(activeSoulId));
    soulStage.dataset.equipped=equipped?String(equipped.id):'';
    scene.classList.toggle('has-soul',!!equipped);
    if(equipped){const showSpirit=SoulRingVisuals.showPhantom(equipped.tier);if(!showSpirit)scene.classList.add('rings-only');const src=showSpirit?TdjSystems.wuhun.image(equipped):null;if(src){const spirit=uiElement('img','wuhun-equipped-spirit');spirit.src=src;spirit.alt='已裝備武魂：'+equipped.name;scene.append(spirit);}else if(showSpirit)scene.append(uiElement('div','wuhun-equipped-aura'));const rings=uiElement('div','wuhun-live-rings wuhun-reference-rings'),filled=SoulRings.state().slots.map((id,index)=>id==null?null:index).filter(index=>index!=null);for(const index of filled.slice().reverse()){const ring=uiElement('div','wuhun-preview-ring');ring.style.setProperty('--ring-width',(SoulRingVisuals.layout[index].radius/32*100)+'%');ring.dataset.ringLevel=String(index+1);ring.style.setProperty('--ring-rise',(SoulRingVisuals.layout[index].rise*1.25)+'px');ring.append(SoulRingVisuals.create(index+1));rings.append(ring);}if(SoulRingVisuals.dragonEnabled(SoulRings.state().slots,equipped.tier)){const dragon=uiElement('div','wuhun-preview-ring');dragon.style.setProperty('--ring-width',(SoulRingVisuals.dragonLayout.radius/32*100)+'%');dragon.style.setProperty('--ring-rise',(SoulRingVisuals.dragonLayout.rise*1.25)+'px');dragon.append(SoulRingVisuals.create(7));rings.append(dragon);}if(filled.length)scene.append(rings);}
    const player=uiElement('img','wuhun-player-art'),portraitSource=currentPortrait(),cutout={'assets/entry/knight-m.png':'assets/entry/cutouts/knight-m.webp'}[portraitSource];player.src=cutout||portraitSource;player.classList.toggle('wuhun-player-cutout',!!cutout||job==='油傘女');player.alt=(window.activeCharacterName||'玩家')+' · '+job+' · '+(characterGender?'女性':'男性')+'人物立繪';scene.append(player);
    const name=uiElement('div','wuhun-live-caption');name.append(uiElement('strong','',window.activeCharacterName||'玩家'),uiElement('span','',equipped?'裝備中：'+equipped.name:'尚未裝備武魂'));scene.append(name);soulStage.prepend(scene);
  }

  function showDetails(row) {
    selected = row;
    syncSoulPreview();
    detail.replaceChildren();
    for (const button of cards.children) button.setAttribute('aria-pressed', String(button.catalogEntry === row || type==='dolls'&&button.catalogEntry.id===DollEvolution.rootId(row?.id)));
    if (!row) {
      soulStage?.querySelector('.wuhun-stage-summary')?.remove();
      detail.append(uiElement('p', '', '沒有符合條件的項目。'));
      return;
    }
    const picture = catalogPortrait(type, row, true);
    detail.append(picture, uiElement('h3', '', type === 'transforms' ? row.card?.dn || row.name : row.name));
    if (type === 'cards') {
      detail.append(uiElement('strong', '', lineageMCardTiers[row.tier]));
      for (const effect of row.effects || []) detail.append(uiElement('p', '', effect));
      const source = uiElement('a', '', row.sourceLabel || '查看台服官方公告');
      source.href = row.source;
      source.target = '_blank';
      source.rel = 'noopener noreferrer';
      detail.append(uiElement('p', '', '天堂M 公開資料'), source);
    } else if (type === 'dolls') {
      detail.append(uiElement('p', '', '召喚時間 ' + Math.floor(row.time / 60) + ' 分鐘 · 外觀 ' + row.gfx));
      for (const [id, amount] of row.materials) {
        detail.append(uiElement('p', '', (id === 41246 ? '魔法結晶體' : '道具 #' + id) + ' × ' + amount));
      }
      const abilities=uiElement('div','doll-abilities');abilities.append(uiElement('h4', '', '娃娃能力'));
      for (const effect of row.effects) abilities.append(uiElement('p', '', effect));
      if (!row.effects.length) abilities.append(uiElement('p', '', '能力未設定'));
      if (row.note) abilities.append(uiElement('small', '', row.note));
      const info=uiElement('div','doll-detail-grid');info.append(abilities);
      const family=DollEvolution.family(row.id);
      if(family){
        const route=uiElement('section','doll-evolution');route.setAttribute('aria-label','娃娃升級順序');route.append(uiElement('h4','','升級順序'));
        const stage=(id,index)=>{const d=DollEvolution.get(id),b=catalogButton('',()=>showDetails(d),'doll-evolution-step'),count=TdjSystems.dolls.owned(id),active=String(TdjSystems.dolls.active)===String(id);
          b.dataset.dollId=String(id);b.setAttribute('aria-pressed',String(id===row.id));b.classList.toggle('owned',count>0);
          const label=uiElement('span','doll-evolution-label');label.append(uiElement('strong','',(index==null?'型態':index===0?'基礎':'第'+index+'階')+' · '+d.name),uiElement('small','',active?'召喚中':count?'擁有 ×'+count:'未擁有'));
          b.append(catalogPortrait('dolls',d),label);return b;};
        family.paths.forEach((path,index)=>{if(family.paths.length>1)route.append(uiElement('h5','',index===0?'帕歐路線':'帕克路線'));const list=uiElement('ol','doll-evolution-path');path.forEach((id,index)=>{const li=uiElement('li');li.append(stage(id,index));list.append(li);});route.append(list);});
        for(const variant of family.variants){const group=uiElement('details','doll-evolution-variants');group.open=variant.ids.includes(row.id);group.append(uiElement('summary','',DollEvolution.get(variant.parent).name+' · 附魔型態（'+variant.ids.length+'種）'));group.append(uiElement('small','','不同附魔型態，並非依編號逐階升級'));for(const id of variant.ids)group.append(stage(id,null));route.append(group);}
        info.append(route);
      }else abilities.append(uiElement('small','doll-no-evolution','目前沒有進階型態'));
      detail.append(info);
      const owned = TdjSystems.dolls.owned(row.id), active = String(TdjSystems.dolls.active) === String(row.id);
      detail.append(uiElement('p', '', owned ? '擁有 ' + owned + ' 隻' + (active ? ' · 召喚中' : '') : '尚未擁有'));
      const used=window.AccountCollections.reserved('dolls',row.id);
      const action = active ? catalogButton('解除召喚', () => { TdjSystems.dolls.dismiss(); refreshCards(); }, 'game-catalog-action')
        : catalogButton(used ? '使用中' : owned ? '召喚' : '擁有才能召喚', () => { if (TdjSystems.dolls.summon(row.id)) refreshCards(); }, 'game-catalog-action');
      action.disabled = !owned || (!active && used);
      detail.append(action);
      // 2026-11-22 娃娃進化／分解（使用者定案規則見 tdj-systems.js）
      const evo = TdjSystems.dolls.evolveInfo(row.id), potions = TdjSystems.dolls.potions(), free = owned - (active ? 1 : 0);
      detail.append(uiElement('p', '', '魔法娃娃成長藥劑：' + potions + ' 瓶'));
      const evolveBtn = catalogButton(evo ? '進化（藥劑 ' + evo.potions + ' 瓶 · 成功 ' + evo.rate + '%）' : '已達最高階', () => { TdjSystems.dolls.evolve(row.id); updateCounts(); refreshCards(); }, 'game-catalog-action');
      evolveBtn.disabled = !evo || free < 1 || potions < evo.potions;
      if (evo) detail.append(uiElement('small', '', '進化成功變成「' + evo.next.name + '」；失敗只扣藥劑，娃娃保留。' + (active && free < 1 ? '召喚中的娃娃要先解除召喚。' : '')));
      const splitBtn = catalogButton('分解（得藥劑 ' + TdjSystems.dolls.splitPotions(row.id) + ' 瓶）', () => { TdjSystems.dolls.split(row.id); updateCounts(); refreshCards(); }, 'game-catalog-action');
      splitBtn.disabled = owned < 2;
      detail.append(evolveBtn, splitBtn, uiElement('small', '', '分解：每種娃娃至少保留 1 隻。藥劑也可打 BOSS（必掉 1～3 瓶）或一般怪物（0.3%）取得。'));
    } else if (type === 'enchant') {
      const e = row.e, stones = TdjSystems.enchant.stones(e.id), cur = TdjSystems.enchant.current();
      const mine = cur && cur.data.id === e.id ? cur.lv : 0;
      detail.append(uiElement('strong', '', e.boss + '的靈魂 · 技能「' + e.skill + '」'),
        uiElement('p', '', '擁有附魔石 ' + stones + ' 個'),
        uiElement('p', '', cur ? '目前武器：' + cur.weapon.item.name + ' · ' + cur.level.name : '目前武器沒有 BOSS 附魔'),
        uiElement('p', '', '發動效果：' + (TdjSystems.enchant.effectText(e.id) || '—')),
        uiElement('h4', '', '各階設定'));
      e.levels.forEach((lv, i) => detail.append(uiElement('p', '', (i + 1 === mine ? '▶ ' : '') + lv.name + '：附魔成功 ' + lv.rate + '% · 攻擊發動 ' + lv.proc + '%')));
      detail.append(uiElement('small', '', '普通攻擊打中時依發動率觸發，升階只提高發動率、效果固定。附魔在目前裝備的武器上、跟著武器走（卸下、放倉庫、換角色都保留，只有拿這把武器攻擊才會發動）；同一種石頭可往上升階，換不同石頭會從 LV1 重來；失敗會消耗石頭。'));
      const action = catalogButton(mine >= e.levels.length ? '已達最高階' : stones ? '附魔到武器（LV' + (mine + 1) + '）' : '沒有附魔石', () => { TdjSystems.enchant.enchant(e.id); updateCounts(); refreshCards(); }, 'game-catalog-action');
      action.disabled = !stones || mine >= e.levels.length;
      detail.append(action);
    } else if (type === 'wuhun') {
      const w = row.w, owned = TdjSystems.wuhun.owned(w.id), active = String(TdjSystems.wuhun.active) === String(w.id);
      const used=window.AccountCollections.reserved('wuhun',w.id);
      soulStage.querySelector('.wuhun-stage-summary')?.remove();
      const summary=uiElement('div','wuhun-stage-summary'),badge=uiElement('span','wuhun-stage-badge',active?'目前已裝備':owned?'選取 · 已擁有 ×'+owned:'選取 · 尚未擁有');
      const stageAction=catalogButton(active?'卸下武魂':used?'使用中':owned?'裝備武魂':'尚未取得武魂',()=>{if(active)TdjSystems.wuhun.unequip();else TdjSystems.wuhun.equip(w.id);refreshCards();},'wuhun-stage-equip');stageAction.disabled=!active&&(used||!owned||SoulRings.need(w.id).length>0);
      summary.append(badge,uiElement('h3','',w.name),stageAction);soulStage.append(summary);

      detail.append(uiElement('strong', '', w.tier + (w.desc ? ' · ' + w.desc : '')), uiElement('p', '', owned ? '擁有' + (active ? ' · 裝備中' : '') : '尚未擁有'), uiElement('h4', '', '武魂能力'));
      for (const effect of w.fx) detail.append(uiElement('p', '', effect));
      // 魂槽升階（2026-11-15 使用者設計）：第 1～6 槽依序只能獻祭 下品／上品／極品／千年／萬年／上古 武魂（消耗、不能拿回、不給能力）；裝備第 N 階要前 N 槽都點亮
      const collection=uiElement('section','wuhun-ring-section');collection.append(uiElement('h4','','魂槽（放入魂環）'));
      const ringState=SoulRings.state(),slots=uiElement('div','wuhun-ring-slots');
      ringState.slots.forEach((id,index)=>{const ring=id==null?null:SoulRings.get(id),tier=SoulRings.TIERS[index],b=catalogButton('',()=>{selectedRingSlot=index;showDetails(selected);},'wuhun-ring-slot');
        b.setAttribute('aria-label','第 '+(index+1)+' 魂槽（'+tier+'）：'+(ring?ring.name:'未獻祭'));b.setAttribute('aria-pressed',String(index===selectedRingSlot));b.dataset.tier=ring?tdjWuhunTierTag[tier]||'white':'empty';b.dataset.ringLevel=ring?String(index+1):'empty';
        b.title=ring?'已放入'+TdjSystems.wuhun.ringColor[index]+'魂環':'放入'+TdjSystems.wuhun.ringColor[index]+'魂環點亮';b.append(uiElement('i','',ring?'✦':'+'),uiElement('small','',tier));slots.append(b);});
      const missing=SoulRings.need(w.id);
      collection.append(slots,uiElement('p','wuhun-ring-note',missing.length?'裝備「'+w.name+'」前，還要在魂槽放入：'+missing.map(t=>TdjSystems.wuhun.ringColor[SoulRings.TIERS.indexOf(t)]).join('、')+'魂環':'魂槽條件已達成，可以裝備「'+w.name+'」'));
      const slotTier=SoulRings.TIERS[selectedRingSlot],picker=uiElement('div','wuhun-ring-picker');
      picker.append(uiElement('strong','','第 '+(selectedRingSlot+1)+' 魂槽：放入'+TdjSystems.wuhun.ringColor[selectedRingSlot]+'魂環'+(ringState.slots[selectedRingSlot]!=null?'（已啟動）':'')));
      const prevEmpty=ringState.slots.slice(0,selectedRingSlot).findIndex(v=>v==null);
      if(prevEmpty>=0)picker.append(uiElement('small','','要先點亮第 '+(prevEmpty+1)+' 槽（'+SoulRings.TIERS[prevEmpty]+'）。'));
      else if(ringState.slots[selectedRingSlot]==null){const color=TdjSystems.wuhun.ringColor[selectedRingSlot],have=TdjSystems.wuhun.rings()[selectedRingSlot]||0; // 2026-11-17：魂槽改放魂環（武魂提煉而來）
        const put=catalogButton('放入'+color+'魂環（擁有 ×'+have+'）',()=>{if(SoulRings.place(selectedRingSlot)){updateCounts();refreshCards();}},'wuhun-ring-choice');put.disabled=!have;picker.append(put);
        if(!have)picker.append(uiElement('small','','沒有'+color+'魂環：用上方「武魂提煉」把 '+TdjSystems.wuhun.ringCost[selectedRingSlot]+' 個'+slotTier+'武魂提煉成'+color+'魂環。'));}
      collection.append(picker,uiElement('small','wuhun-ring-note','魂環放入魂槽後啟動、不能拿回；魂槽只當升階門檻，不加能力。'));
      detail.append(collection);
      const action = active ? catalogButton('卸下武魂', () => { TdjSystems.wuhun.unequip(); refreshCards(); }, 'game-catalog-action')
        : catalogButton(used ? '使用中' : owned ? '裝備武魂' : '擁有才能裝備', () => { if (TdjSystems.wuhun.equip(w.id)) refreshCards(); }, 'game-catalog-action');
      action.disabled = !active && (used || !owned || SoulRings.need(w.id).length > 0);
      detail.append(action);
    } else {
      const card = row.card, owned = TransformCards.owned(row.name), active = TransformCards.active === row.name;
      const used=window.AccountCollections.reserved('cards',row.name);
      const rule = TransformCards.rules(card);
      detail.append(uiElement('strong', '', lineageWGrades[row.grade][0] + (rule ? ' · 等級 ' + rule.level + ' 以上' : ' · 建議等級 ' + card.lv)),
        uiElement('p', '', owned ? '已收集 ' + owned + ' 張' + (active ? ' · 變身中' : '') : '尚未收集'),
        uiElement('h4', '', '變身能力'));
      for (const effect of card.fx) detail.append(uiElement('p', '', effect));
      detail.append(uiElement('small', '', card.bonusSource ? '能力：' + card.bonusSource : card.nativeComplete ? '能力：本機原始變身加成表' : card.src === '天堂W' ? '能力：天堂W 官方圖鑑（' + card.w + '）' : '能力：參考天堂W 同階平均'));
      detail.append(uiElement('small', '', card.nativeComplete ? '動作：8 方向走路、待機、攻擊、施法、死亡' : card.wk ? '動作：8 方向走路' + (card.wa ? '、待機、攻擊' : '') : card.f.walk ? '動作：單方向走路（往左時翻面）' : '動作：沒有走路圖，只有單方向待機（走路時原地擺動）'));
      if (rule) {
        if (rule.bonus) {
          detail.append(uiElement('h4', '', '伺服器變身能力（' + rule.bonus.note + '）'));
          for (const effect of rule.bonus.fx) detail.append(uiElement('p', '', effect));
        }
        detail.append(uiElement('h4', '', '變身限制'),
          uiElement('p', '', rule.magic ? '可施放魔法' : '無法施放魔法'),
          uiElement('p', '', '武器：' + rule.weapons),
          uiElement('p', '', '防具：' + rule.armors));
        if (rule.rebirth) detail.append(uiElement('p', '', '需轉生 ' + rule.rebirth + ' 次'));
        detail.append(uiElement('small', '', '天地劫天堂變身表：' + rule.en));
      } else detail.append(uiElement('small', '', '天地劫天堂變身表沒有這個變身，不限等級與裝備'));
      const action = active ? catalogButton('解除變身', () => { TransformCards.deactivate(); refreshCards(); }, 'game-catalog-action')
        : catalogButton(used?'使用中':card.unavailable?'原始素材待補':owned ? '變身' : '收集到才能變身', () => { if (TransformCards.activate(row.name)) refreshCards(); }, 'game-catalog-action');
      action.disabled = !owned || (!active && (used || !!card.unavailable));
      detail.append(action);
    }
  }

  function addFusion(toolbar) {
    const configs={
      dolls:{label:'魔法娃娃',api:TdjSystems.dolls,name:item=>item.name},
      transforms:{label:'變身',api:TransformCards,name:item=>TransformCards.label(item.n)},
      wuhun:{label:'武魂',api:TdjSystems.wuhun,name:item=>item.name}
    };
    const opener=catalogButton(type==='wuhun'?'武魂融合':'合成',openFusion);
    toolbar.append(opener);
    if(type==='dolls')toolbar.append(uiElement('small','doll-sort-note','依稀有度排列：一般→超越'));
    function openFusion(){
      const dialog=uiElement('dialog','catalog-fusion-dialog');
      dialog.setAttribute('aria-label','選擇合成材料');
      dialog.addEventListener('close',()=>{dialog.remove();opener.focus();},{once:true});
      toolbar.append(dialog);
      let kind=type,tier=0,chosen=[],notice='';
      function portrait(item){
        const row=kind==='transforms'?{card:item,name:item.n}:kind==='wuhun'?{w:item,name:item.name}:item;
        return catalogPortrait(kind,row);
      }
      function render(focusId){
        const scroll=focusId!=='tier'?(dialog.querySelector('.catalog-fusion-materials')?.scrollTop||0):0;
        const config=configs[kind],api=config.api,dolls=TdjSystems.dolls;
        const cost=api.fusionCost||dolls.fusionCost,rates=api.fusionRates||dolls.fusionRates;
        const base=api.fusionRecipe(tier);
        const from=kind==='transforms'?lineageWGrades[tier+1][0]:base?.from;
        const to=kind==='transforms'?lineageWGrades[tier+2][0]:base?.to;
        const candidates=base?.candidates||[];
        const heading=uiElement('div','catalog-fusion-heading');
        const close=catalogButton('關閉 ✕',()=>dialog.close());close.setAttribute('aria-label','關閉合成');
        heading.append(uiElement('h2','','合成'),close);
        const tabs=uiElement('nav','catalog-fusion-tabs');
        for(const [key,value] of Object.entries(configs)){
          const tab=catalogButton(value.label,()=>{kind=key;tier=0;chosen=[];notice='';render('tier');});
          tab.setAttribute('aria-pressed',String(key===kind));tabs.append(tab);
        }
        const controls=uiElement('div','catalog-fusion-controls');
        const select=uiElement('select');select.setAttribute('aria-label','材料品階');select.dataset.fusionFocus='tier';
        for(const [i,rate] of rates.entries()){
          const recipe=api.fusionRecipe(i);
          if(!recipe)continue;
          const title=kind==='transforms'?lineageWGrades[i+1][0]+' → '+lineageWGrades[i+2][0]:recipe.from+' → '+recipe.to;
          select.append(new Option(title,i,i===tier,i===tier));
        }
        select.onchange=()=>{tier=Number(select.value);chosen=[];notice='';render('tier');};
        controls.append(select,uiElement('strong','','成功率 '+(base?.rate||0)+'%'));
        const columns=uiElement('div','catalog-fusion-columns'),pool=uiElement('section','catalog-fusion-pool'),slots=uiElement('section','catalog-fusion-summary');
        const list=uiElement('div','catalog-fusion-materials');
        list.setAttribute('aria-label','可選材料');
        for(const [index,row] of candidates.entries()){
          const selected=chosen.filter(id=>id===row.id).length,key='item-'+index;
          const card=catalogButton('',()=>{
            if(chosen.length>=cost||selected>=row.count)return;
            chosen.push(row.id);render(key);
          },'catalog-fusion-material');
          card.dataset.fusionFocus=key;
          card.classList.toggle('is-chosen',selected>0);
          card.disabled=selected>=row.count||chosen.length>=cost;
          card.append(portrait(row.item),uiElement('strong','',config.name(row.item)),
            uiElement('small','',row.inUse&&!row.count?'使用中':'可用 '+row.count+'／持有 '+row.owned+(selected?' · 已選 '+selected:'')));
          list.append(card);
        }
        if(!candidates.length)list.append(uiElement('p','','目前沒有這個品階的材料。'));
        pool.append(uiElement('h3','','選擇合成材料'),list);
        const selectedRow=uiElement('div','catalog-fusion-slots');
        for(let i=0;i<cost;i++){
          const row=candidates.find(entry=>entry.id===chosen[i]);
          const slot=catalogButton(row?'':'＋',()=>{chosen.splice(i,1);render();},'catalog-fusion-slot');
          slot.disabled=!row;
          if(row){slot.append(portrait(row.item));slot.setAttribute('aria-label','移除 '+config.name(row.item));}
          selectedRow.append(slot);
        }
        const action=catalogButton('合成',()=>{
          const result=kind==='wuhun'?api.fuseSoul(tier,chosen):api.fuse(tier,chosen);
          if(!result){notice='合成未完成，請確認所選材料仍可使用。';render();return;}
          const reward=kind==='wuhun'&&result.reward?wuhunData.find(w=>w.id===result.reward):result.reward;
          notice=(result.success?'合成成功':'合成失敗')+(reward?'，獲得 '+config.name(reward)+' ×1。':'，未獲得武魂。');
          chosen=[];updateCounts();refreshCards();render();
        },'wuhun-fuse-go');
        action.disabled=chosen.length!==cost||!base;
        const outcome=uiElement('p','catalog-fusion-notice',notice);outcome.setAttribute('role','status');
        slots.append(uiElement('h3','','已選材料 '+chosen.length+' / '+cost),selectedRow,
          uiElement('p','','只消耗已選材料。'+(kind==='wuhun'?'失敗無產物。':'失敗會返還一個同品階隨機材料。')),action,outcome);
        columns.append(pool,slots);
        dialog.replaceChildren(heading,tabs,controls,columns);
        list.scrollTop=scroll;
        if(focusId)dialog.querySelector('[data-fusion-focus="'+focusId+'"]')?.focus({preventScroll:true});
      }
      render();dialog.showModal();
    }
  }
  if (type === 'transforms') {
    const status = uiElement('span', 'game-catalog-status', '');
    const toolbar = uiElement('div', 'game-catalog-toolbar');
    addFusion(toolbar);
    toolbar.append(status);
    results.prepend(toolbar);
    status.update = () => {
      status.textContent = '已收集 ' + TransformCards.collected + ' / ' + entries.length + (TransformCards.active ? ' · 變身中：' + TransformCards.active : '');
    };
    var transformStatus = status;
  }
  if (type === 'dolls' || type === 'enchant' || type === 'wuhun') {
    const status = uiElement('span', 'game-catalog-status', '');
    const toolbar = uiElement('div', 'game-catalog-toolbar');
    if (type === 'dolls') {
      toolbar.append(catalogButton('製作',()=>runGameMenuAction('craft')),catalogButton('扭蛋',()=>runGameMenuAction('gacha')));
      addFusion(toolbar);
    }
    // 2026-11-17 使用者：武魂真身上方的測試按鈕（取得武魂／取得 5 個）取消，改成「武魂提煉」
    if (type === 'wuhun') { const panel=uiElement('div','wuhun-fuse-panel');panel.hidden=true;
      const fill=()=>{
        panel.replaceChildren(uiElement('strong','','武魂提煉：可混合相同品階的武魂，只使用未裝備的武魂與未鑲入的魂環。'));
        const rings=TdjSystems.wuhun.rings();
        TdjSystems.wuhun.tiers.slice(0,6).forEach((tier,t)=>{
          const recipe=TdjSystems.wuhun.ringRecipe(t);
          if(!recipe)return;
          const row=uiElement('div','wuhun-fuse-row');
          const materials=[[tier+'武魂',recipe.availableSouls,recipe.souls]];
          if(recipe.crystals)materials.push(['武魂結晶',recipe.availableCrystals,recipe.crystals]);
          if(recipe.previous)materials.push([recipe.previousColor+'魂環',recipe.availablePrevious,recipe.previous]);
          const list=uiElement('small','','持有／所需：'+materials.map(([name,held,need])=>name+' '+held.toLocaleString()+'／'+need.toLocaleString()).join('｜'));
          const go=catalogButton('提煉',()=>{if(SoulRings.fuse(t)){fill();updateCounts();refreshCards();}},'wuhun-fuse-go');
          go.disabled=materials.some(([,held,need])=>held<need);
          row.dataset.tier=tdjWuhunTierTag[tier]||'white';
          row.append(uiElement('span','',recipe.color+'魂環 ×1（已有 '+(rings[t]||0)+'）'),list,go);
          panel.append(row);
        });
      };
      const refineButton=catalogButton('武魂提煉',()=>{panel.hidden=!panel.hidden;if(!panel.hidden)fill();});
      refineButton.classList.add('wuhun-process-button');
      toolbar.append(refineButton,panel);
      addFusion(toolbar);
    }
    toolbar.append(status);
    results.prepend(toolbar);
    status.update = () => {
      if (type === 'dolls') { const d = DollEvolution.get(TdjSystems.dolls.active); status.textContent = d ? '召喚中：' + d.name : '未召喚'; }
      if (type === 'enchant') { const c = TdjSystems.enchant.current(); status.textContent = c ? c.weapon.item.name + '：' + c.level.name : '武器未附魔'; }
      if (type === 'wuhun') { const w = entries.find(x => String(x.w.id) === String(TdjSystems.wuhun.active)); status.textContent = w ? '裝備中：' + w.name : '未裝備武魂'; }
    };
    var tdjStatus = status;
  }
  function updateCounts() {
    for (const item of sidebar.children) item.textContent = item.filterLabel + ' (' + entries.filter(item.filterPredicate).length + ')';
  }

  function refreshCards() {
    const query = search.value.trim().toLowerCase();
    const visible = entries.filter(row => activeFilter(row) &&
      [row.name, row.card?.dn, row.gfx, row.card?.p?.gfx, row.card?.p?.id, ...(row.card?.aliases||[]), ...(row.required || []), ...(type==='dolls'?DollEvolution.members(row.id).flatMap(d=>[d.name,d.gfx]):[])].join(' ').toLowerCase().includes(query));
    cards.replaceChildren();
    for (const row of visible) {
      const card = catalogButton('', () => showDetails(row), 'game-catalog-card');
      card.catalogEntry = row;
      if (type === 'cards') {
        card.setAttribute('data-tier', row.tier);
        card.append(uiElement('small', '', lineageMCardTiers[row.tier]));
      } else if (type === 'transforms') {
        const owned = TransformCards.owned(row.name);
        card.setAttribute('data-tier', lineageWGrades[row.grade][1]);
        if (!owned) card.classList.add('game-catalog-locked');
        card.append(uiElement('small', '', lineageWGrades[row.grade][0] + (owned ? ' ×' + owned : ' · 未收集')));
      } else if (type === 'dolls' || type === 'enchant' || type === 'wuhun') {
        const owned = type === 'dolls' ? TdjSystems.dolls.owned(row.id) : type === 'enchant' ? TdjSystems.enchant.stones(row.e.id) : TdjSystems.wuhun.owned(row.w.id);
        const evolvedOwned=0; // 2026-11-22 進化階段各有自己的卡片，不再在第一階顯示「進階已擁有」
        if (type === 'wuhun') card.setAttribute('data-tier', tdjWuhunTierTag[row.w.tier] || 'white');
        if (type === 'dolls') card.setAttribute('data-tier', DOLL_TIER_TAG[dollTier(row.id)]);
        if (!owned&&!evolvedOwned) card.classList.add('game-catalog-locked');
        const equipped=type==='wuhun'&&String(TdjSystems.wuhun.active)===String(row.w.id);
        if(equipped)card.dataset.equipped='true';
        card.append(uiElement('small', '', (type === 'wuhun' ? row.w.tier + ' · ' : type === 'dolls' ? dollTier(row.id) + ' · ' : '') + (owned ? '×' + owned : evolvedOwned?'進階已擁有 ×'+evolvedOwned:'未擁有')+(equipped?' · 裝備中':'')));
      }
      card.append(catalogPortrait(type, row));
      card.append(uiElement('span', '', type === 'transforms' ? row.card?.dn || row.name : row.name));
      if (row.effect) card.append(uiElement('small', '', row.effect));
      cards.append(card);
    }
    const keepSelected=type==='dolls'?visible.some(root=>root.id===DollEvolution.rootId(selected?.id)):visible.includes(selected);
    showDetails(keepSelected ? selected : visible[0]);
    if (type === 'transforms') transformStatus.update();
    if (tdjStatus) tdjStatus.update();
  }

  if(type==='wuhun'){window.wuhunCatalogSync&&window.removeEventListener('wuhun-equipment-change',window.wuhunCatalogSync);window.wuhunCatalogSync=()=>{if(!soulStage.isConnected)return;selected=entries.find(row=>String(row.w.id)===String(TdjSystems.wuhun.active))||selected;refreshCards();};window.addEventListener('wuhun-equipment-change',window.wuhunCatalogSync);}

  for (const [label, predicate] of filters) {
    const button = catalogButton(label + ' (' + entries.filter(predicate).length + ')', () => {
      activeFilter = predicate;
      for (const item of sidebar.children) item.setAttribute('aria-pressed', String(item === button));
      refreshCards();
    });
    button.setAttribute('aria-pressed', String(predicate === all));
    button.filterLabel = label;
    button.filterPredicate = predicate;
    sidebar.append(button);
  }
  search.oninput = refreshCards;
  refreshCards();
  gameDialogClose.focus();
}
