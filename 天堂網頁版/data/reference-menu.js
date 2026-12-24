// 主畫面的選單、快捷鍵與訊息篩選。
const gameDialog = document.querySelector('#panel');
const gameDialogContent = document.querySelector('#panelContent');
const gameDialogClose = document.querySelector('#close');
const menuButton = nav.lastElementChild;
const closeReferenceDialog = closePanel;
closePanel = function () {
  gameDialog.classList.remove('reference-menu-panel');
  closeReferenceDialog();
};
const menuLayout = [
  // 2026-11-17 使用者：關閉跟角色調換位置（關閉放到第一排最右邊）
  ['背包', '▣', 'bag'], ['技能', '✦', 'magic'], ['信件', '✉', 'mail'], ['角色', '♙', 'character'],
  ['關閉', '×', 'close'], ['社交', '♧', 'social'], ['設定', '⚙', 'settings'], ['傭兵團', '⚔', 'mercenary'], ['記憶座標', '⌖'],
  ['變身', '◈', 'transforms'], ['魔法娃娃', '✧', 'dolls'], ['BOSS附魔', '⚔', 'enchant'], ['武魂真身', '♜', 'wuhun'], ['收藏', '▤', 'collection'], ['鑽石交易所', '⚖', 'exchange'], ['登出', '⇥', 'logout'],
  ['鑽石百貨公司', '◈', 'gacha'], ['製作', '⚒', 'craft'], ['任務', '❖', 'quests'], ['擺攤', '⛺', 'stall'], ['返回選擇英雄', '‹', 'roles'],
  ['每日簽到', '▦', 'daily-check-in'], ['寵物欄', '🥚', 'pets'], ['競技場', '⚔', 'arena']
];
const characterMenuLayout = [
  ['裝備', '⚔', 'equipment'], ['狀態', '♙', 'status'], ['返回選單', '‹', 'menu'], ['關閉', '×', 'close']
];
function updateMercMissionDot(){
  const button=gameDialogContent.querySelector('.reference-menu-mercenary');
  if(!button)return;
  const ready=!!window.Mercenary?.missionReady;
  button.querySelector('.reference-menu-mail-dot').hidden=!ready;
  button.setAttribute('aria-label',ready?'傭兵團（任務完成，可領取獎勵）':'傭兵團');
}
window.addEventListener('tianmo-merc-mission',updateMercMissionDot);
function updateMailDot(){
  const button=gameDialogContent.querySelector('.reference-menu-mail');
  if(!button)return;
  const unread=!!window.GMInbox?.unread;
  button.querySelector('.reference-menu-mail-dot').hidden=!unread;
  button.setAttribute('aria-label',unread?'信件（有未讀信件）':'信件');
}
window.addEventListener('tianmo-mail-unread',updateMailDot);

function runGameMenuAction(action) {
  if(action==='mail'){closePanel();window.GMInbox?.open();return;}
  if(action==='arena'){closePanel();window.Colosseum?.open();return;} // 奇岩競技場報名（2026-12-24）
  if(action==='pets'){closePanel();window.PetCollection?.open();return;}
  if(action==='daily-check-in'){closePanel();window.DailyCheckIn?.open();return;}
  if(action==='areaLoot'){closePanel();window.AreaLoot?.open();return;}
  if(action==='portableTeleport'){closePanel();window.PortableTeleport?.open();return;}
  if(action==='mercenary'){closePanel();window.Mercenary?.open();return;} // 傭兵團（取代排行，2026-11-16）
  if (['mall','gacha','exchange'].includes(action)) { closePanel(); window.DiamondCommerce?.open(action); return; }
  if (Object.hasOwn(gameCatalogTitles, action)) {
    openGameCatalog(action);
    return;
  }
  if (action === 'character') {
    gameDialog.classList.remove('reference-menu-panel');
    panel('equipment');
    previous = menuButton;
    return;
  }
  if (action === 'menu') {
    renderGameMenu();
    return;
  }
  if (action === 'social') {
    closePanel();
    window.NpcSocial?.open();
    return;
  }
  if (action === 'stall') {
    // 玩家擺攤（data/player-stall.js）
    closePanel();
    window.PlayerStall?.open();
    return;
  }
  if (action === 'quests') {
    // 等級任務清單（data/level-quests.js）
    window.LevelQuests?.open();
    return;
  }
  if (action === 'craft') {
    // 製作工匠視窗（data/crafting-window.js）
    closePanel();
    window.CraftingWindow?.open();
    return;
  }
  if (action === 'roles') {
    closePanel();
    window.GameEntry.backToSelect();
    return;
  }
  if (action === 'close' || action === 'logout') {
    closePanel();
    if (action === 'logout') window.GameEntry.logout();
    return;
  }
  gameDialog.classList.remove('reference-menu-panel');
  panel(action);
  previous = menuButton;
}

function renderGameMenu(showCharacter = false) {
  const layout = showCharacter ? characterMenuLayout : menuLayout;
  const title = showCharacter ? '角色' : '遊戲選單';
  const menu = uiElement('div', 'reference-menu-grid');
  for (const [label, glyph, action] of layout) {
    const button = uiElement('button', 'reference-menu-tile');
    button.type = 'button';
    const symbol = uiElement('span', 'reference-menu-glyph', glyph);
    symbol.setAttribute('aria-hidden', 'true');
    const file = referenceSkinFiles[label];
    button.append(file ? referenceSkinIcon(file) : symbol, uiElement('span', '', label));
    if (action) button.onclick = () => runGameMenuAction(action);
    else {
      button.disabled = true;
      button.title = '尚未開放';
    }
    if (action === 'close') button.classList.add('reference-menu-close');
    if(action==='mail'||action==='mercenary'){
      button.classList.add('reference-menu-'+action);
      const dot=uiElement('span','reference-menu-mail-dot');
      dot.setAttribute('aria-hidden','true');
      dot.hidden=true;
      button.append(dot);
    }
    menu.append(button);
  }
  gameDialog.setAttribute('aria-label', title);
  gameDialogContent.replaceChildren(menu);
  updateMailDot();
  updateMercMissionDot();
  if(!showCharacter)window.Mercenary?.checkMission?.();
  if(menu.querySelector('.reference-menu-mail'))window.GMInbox?.checkUnread(true);
  menu.querySelector('button:not(:disabled)').focus();
}

menuButton.onclick = () => {
  if (window.gameFlowState !== 'playing') return;
  cancelPointerGesture({preserveNavigation:true});
  previous = menuButton;
  gameDialog.classList.remove('classic-panel', 'game-catalog-panel');
  gameDialog.classList.add('reference-menu-panel');
  gameDialogClose.hidden = true;
  gameDialog.hidden = false;
  renderGameMenu();
};
nav.replaceChildren(
  hudButton('背包', uiSymbols.bag, () => panel('bag')),
  hudButton('技能', uiSymbols.skill, () => panel('magic')),
  menuButton
);
quest.hidden = true;

const quickButtons = [...shortcuts.querySelectorAll('.combat-quick-slot')];
quickButtons.forEach((button, index) => {
  button.querySelector('.quick-key').textContent = 'F' + (index + 1);
});
addEventListener('keydown', event => {
  if (window.gameFlowState !== 'playing' || event.altKey || event.ctrlKey ||
      event.metaKey || event.shiftKey || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const match = /^F(1[0-2]|[1-9])$/.exec(event.key);
  if (!match) return;
  const key = Number(match[1]);
  const index = key <= 10 ? key - 1 : -1;
  const target = document.querySelectorAll('.quick-slots>.quick-expanded-row:first-child>.combat-quick-slot')[index] || quickButtons[index];
  if (index < 0 || !target) return;
  event.preventDefault();
  if (!event.repeat) target.click();
});

const logSource = document.querySelector('#log');
logSource.hidden = true;
const messagePanel = uiElement('section', 'reference-messages');
messagePanel.setAttribute('aria-label', '遊戲訊息');
const messageTabs = uiElement('div', 'reference-message-tabs');
const messageList = uiElement('div', 'reference-message-list');
messageList.setAttribute('aria-live', 'polite');
const messages = [];
let messageFilter = 'all';

function renderGameMessages() {
  messageList.replaceChildren(...messages
    .filter(entry => messageFilter === 'all' || entry.kind === messageFilter)
    .map(entry => uiElement('div', '', entry.text)));
  messageList.scrollTop = messageList.scrollHeight;
}

for (const [kind, label] of [['all', '全部'], ['system', '系統'], ['journal', '日誌']]) {
  const button = uiElement('button', '', label);
  button.type = 'button';
  button.setAttribute('aria-pressed', String(kind === messageFilter));
  button.onclick = () => {
    messageFilter = kind;
    for (const tab of messageTabs.children) tab.setAttribute('aria-pressed', String(tab === button));
    renderGameMessages();
  };
  messageTabs.append(button);
}
messagePanel.append(messageTabs, messageList);
game.append(messagePanel);

function captureGameMessage() {
  const text = logSource.textContent.trim();
  if (!text) return;
  messages.push({text, kind: text.startsWith('[日誌]') ? 'journal' : 'system'});
  if (messages.length > 100) messages.shift();
  renderGameMessages();
}
new MutationObserver(captureGameMessage).observe(logSource, {childList: true, characterData: true, subtree: true});
captureGameMessage();
