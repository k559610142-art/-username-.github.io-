功夫聖誕老人圖集產生器（不需要安裝套件）
1. node tools/kungfu-santa/server.cjs，瀏覽器開 http://127.0.0.1:8793/santa.html 與 fx.html（造型、動作在 santa.js；特效在 fx.js；裁切排版在 pack.js）。
2. santa.html 主控台：分批 render(姿勢, 方向) 後呼叫 packUp('kungfu-santa-140.webp', 清單, 12, 2, W/2, H-GYp, .92, 4096)；人物大小由 santa.js 的 Z 決定（2026-12-25 改為 1.4 倍，改大小時換新檔名避免舊快取錯位）；
   fx.html：各特效每格收集後 packUp('kungfu-santa-dragon.webp' 等, 清單, 12, 2, 寬/2, 高-gy, .88)。圖和 .webp.json 會存回本資料夾。
3. node tools/kungfu-santa/build.cjs tools/kungfu-santa . 重寫 data/kungfu-santa.js；圖搬到 assets/native-monsters/（人物）與 assets/skill-effects/（特效），再上傳 Supabase。
4. 戰鬥型態：開 battle.html（造型在 battle.js，共用 santa.js 的骨架；第一次編譯約 40 秒；加上 ?gen 會自動輸出全部圖集，進度在 tmp-progress.txt），
   再執行 node tools/kungfu-santa/build-battle.cjs 重寫 data/kungfu-santa-battle.js。
