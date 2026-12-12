(() => {
 const menu = document.querySelector('.entry-install');
 const mobile = menu.querySelector('.entry-install-mobile');
 const windows = menu.querySelector('.entry-install-windows');
 const button = menu.querySelector('.entry-install-prompt');
 const guidance = menu.querySelector('.entry-install-guidance');
 const installed = window.matchMedia('(display-mode: standalone)');
 const edge = /Edg\//.test(navigator.userAgent);
 const android = /Android/.test(navigator.userAgent);
 const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
 let promptEvent = null, justInstalled = false;
 function update() {
  const standalone = installed.matches || navigator.standalone === true;
  mobile.hidden = standalone || justInstalled;
  windows.hidden = standalone || !/Windows/.test(navigator.userAgent) || apple || android;
  menu.hidden = mobile.hidden && windows.hidden;
  button.hidden = !promptEvent;
  guidance.hidden = !!promptEvent;
  guidance.textContent = apple
   ? '在 Safari 開啟遊戲，點「分享」→「加入主畫面」。'
   : android ? '在 Chrome 開啟遊戲，點右上角選單 →「安裝應用程式」或「加入主畫面」。'
   : edge ? '在 Edge 點右上角「⋯」→「應用程式」→「將此網站安裝為應用程式」。安裝後可建立桌面捷徑。'
   : '在 Chrome 點網址列的安裝圖示，或從右上角選單選擇安裝。安裝後可從桌面或應用程式清單開啟。';
 }
 window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  promptEvent = event;
  update();
 });
 window.addEventListener('appinstalled', () => {
  promptEvent = null;
  justInstalled = true;
  update();
 });
 installed.addEventListener?.('change', update);
 button.addEventListener('click', async () => {
  const pending = promptEvent;
  if (!pending) return;
  promptEvent = null;
  try { await pending.prompt(); } catch { /* Browser installation is optional. */ } finally { update(); }
 });
 update();
})();
