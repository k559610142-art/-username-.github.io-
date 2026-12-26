// 用法：node tools/kungfu-santa/build-battle.cjs（在 天堂網頁版 執行；先把 kungfu-santa-battle.webp.json 輸出到本資料夾）
const fs=require('fs'),clips=JSON.parse(fs.readFileSync(__dirname+'/kungfu-santa-battle.webp.json','utf8'));
const frames=JSON.stringify(Object.fromEntries(Object.entries(clips).map(([k,l])=>[k,l.map(r=>r.slice(1).map(Math.round))])));
fs.writeFileSync(__dirname+'/../../data/kungfu-santa-battle.js',`// 功夫聖誕老人「戰鬥型態」（使用者 2026-12-26）：世界 BOSS 血量低於 hp% 時換成這組外觀，演出與切換在 arena-battle.js 的 battleForm。
// 圖集由 tools/kungfu-santa/battle.html 輸出、build-battle.cjs 產生本檔；立繪是使用者提供的圖去背。
(() => {
 const GFX=990905,sheet='kungfu-santa-battle.webp';
 // 每格：[x偏移,y偏移,寬,高,毫秒,圖集x,圖集y]
 const frames=${frames};
 nativeMonsterFiles.add(sheet);
 islandMonsterFrames[GFX]=Object.fromEntries(Object.entries(frames).map(([clip,list])=>[clip,list.map(r=>[sheet,...r,4096])]));
 combatSoundData[GFX]=combatSoundData[990901];
 islandMonsterTemplates[990901].battle={gfx:GFX,hp:50,sheet,art:'assets/interface/kungfu-santa-battle.webp?v=1'};
})();
`);
