// 套用備份中的公開圖檔，沿用遊戲原本的按鈕事件。
const referenceSkinFiles = {
  鑽石百貨公司: 'gacha-machine-transparent.png', 背包: 'bag', 技能: 'skill', 信件: 'mail', 關閉: 'close',
  角色: 'character', 社交: 'social', 設定: 'settings', 排行: 'ranking', 傭兵團: 'mercenary', 記憶座標: 'memory',
  變身: 'transform', 魔法娃娃: 'doll', 收藏: 'collection', 交易所: 'exchange', 鑽石交易所: 'exchange', 登出: 'logout', 返回選擇英雄: 'back', 製作: 'craft.svg', 任務: 'quest.svg', 擺攤: 'exchange',
  本區掉寶: 'collection', 隨身傳送: 'memory', BOSS附魔: 'attack', 武魂真身: 'wuhun-avatar-transparent.png', 選單: 'menu', 返回選單: 'back', 裝備: 'attack', 狀態: 'character',
  競技場: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA2NCA2NCI+PGRlZnM+PGxpbmVhckdyYWRpZW50IGlkPSJhIiB4MT0iMCIgeTE9IjAiIHgyPSIwIiB5Mj0iMSI+PHN0b3Agb2Zmc2V0PSIwIiBzdG9wLWNvbG9yPSIjZjFkNzlhIi8+PHN0b3Agb2Zmc2V0PSIuNSIgc3RvcC1jb2xvcj0iI2I5ODQ0MyIvPjxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzVhMzgxNiIvPjwvbGluZWFyR3JhZGllbnQ+PC9kZWZzPjxnIHN0cm9rZT0iIzJhMTcwOCIgc3Ryb2tlLXdpZHRoPSIxLjUiIHN0cm9rZS1saW5lam9pbj0icm91bmQiIGZpbGw9InVybCgjYSkiPjxwYXRoIGQ9Ik00IDI3YzAtOSAxMi0xNSAyOC0xNXMyOCA2IDI4IDE1djIwYzAgNi0xMiAxMS0yOCAxMVM0IDUzIDQgNDd6Ii8+PGVsbGlwc2UgY3g9IjMyIiBjeT0iMjYiIHJ4PSIyMiIgcnk9IjkiIGZpbGw9IiMyYjFhMGQiLz48ZWxsaXBzZSBjeD0iMzIiIGN5PSIyOSIgcng9IjE3IiByeT0iNS41IiBmaWxsPSIjZDliMDcxIi8+PC9nPjxnIGZpbGw9IiMyNDE0MGEiPjxwYXRoIGQ9Ik04IDQ4VjQxYTMgMyAwIDAgMSA2IDF2OHpNMTggNTJWNDRhMy4zMDAgMy4zMDAgMCAwIDEgNi42MDAgMHY5ek0yOC41MDAgNTRWNDVhMy41MDAgMy41MDAgMCAwIDEgNyAwdjl6TTM5LjQwMCA1M1Y0NGEzLjMwMCAzLjMwMCAwIDAgMSA2LjYwMCAwdjh6TTUwIDUwVjQyYTMgMyAwIDAgMSA2LTF2N3oiLz48L2c+PGcgc3Ryb2tlPSIjMmExNzA4IiBzdHJva2Utd2lkdGg9IjEuMjAwIiBmaWxsPSIjZTllNGQ2Ij48cGF0aCBkPSJNMjEgNWwzIDAgMTggMjItMyAyLjUwMHoiLz48cGF0aCBkPSJNNDMgNWwtMyAwLTE4IDIyIDMgMi41MDB6Ii8+PC9nPjxwYXRoIGQ9Ik0xOSAyNWw3IDZNNDUgMjVsLTcgNiIgc3Ryb2tlPSIjYzIzYjIyIiBzdHJva2Utd2lkdGg9IjMuNTAwIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz48L3N2Zz4K' // 內嵌，不需上傳
};

function referenceSkinIcon(file) {
  const image = document.createElement('img');
  image.className = 'reference-skin-icon';
  image.alt = '';
  image.draggable = false;
  image.src = file.startsWith('data:') ? file : 'assets/interface/reference-skin/' + file + (file.includes('.') ? '' : '.png'); // 有副檔名（例如 craft.svg）就照用
  return image;
}

for (const button of nav.querySelectorAll('button')) {
  const file = referenceSkinFiles[button.getAttribute('aria-label')];
  if (file) button.querySelector('svg')?.replaceWith(referenceSkinIcon(file));
}
document.querySelector('#attack svg')?.replaceWith(referenceSkinIcon('attack'));
interact.querySelector('svg')?.replaceWith(referenceSkinIcon('pickup'));
game.classList.add('reference-skin');
