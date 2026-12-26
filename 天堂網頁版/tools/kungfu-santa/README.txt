功夫聖誕老人圖集產生器（不需要安裝套件）
1. node tools/kungfu-santa/server.cjs，瀏覽器開 http://127.0.0.1:8793/santa.html 與 fx.html（造型、動作在 santa.js；特效在 fx.js；裁切排版在 pack.js）。
2. santa.html 主控台：分批 render(姿勢, 方向) 後呼叫 packUp('kungfu-santa-140.webp', 清單, 12, 2, W/2, H-GYp, .92, 4096)；人物大小由 santa.js 的 Z 決定（2026-12-25 改為 1.4 倍，改大小時換新檔名避免舊快取錯位）；
   fx.html：各特效每格收集後 packUp('kungfu-santa-dragon.webp' 等, 清單, 12, 2, 寬/2, 高-gy, .88)。圖和 .webp.json 會存回本資料夾。
3. node tools/kungfu-santa/build.cjs tools/kungfu-santa . 重寫 data/kungfu-santa.js；圖搬到 assets/native-monsters/（人物）與 assets/skill-effects/（特效），再上傳 Supabase。
4. 戰鬥型態（2026-12-26 改用使用者原圖拆件，取代 3D 建模）：battle-art.webp＝去背原圖；puppet.js 的 P 是各部位的裁切範圍、leg() 補畫小腿與靴子、A 是動作表。
   開 server.cjs 後到 puppet.html，主控台執行 await load(); await gen('kungfu-santa-battle2.webp')（約 10 秒；board() 可看全部動作），
   再執行 node tools/kungfu-santa/build-battle.cjs 重寫 data/kungfu-santa-battle.js，圖搬到 assets/native-monsters/ 並上傳 Supabase。改圖時換新檔名，避免舊快取錯位。
5. 賽亞老人1～3：python key-aura.py 綠幕原圖.png battle-art.webp . 立繪.webp 2（同輪廓）；第三階段把第 2 個參數換成 parts-saiyan2.json、編號 3，第四階段用 parts-saiyan3.json、編號 4（會多輸出身後長髮 battle-mane4.webp）。需要 Pillow。
   再開 puppet.html?form=2、3、4，load() 後 gen('kungfu-santa-saiyan1.webp')（依序為 saiyan1、2、3）。build-battle.cjs 需要每個階段的 .webp.json 都在本資料夾，缺的要重新 gen。
6. 姿勢：punch:1 只給出拳影格，其餘用 hangingArms() 做出的垂放手臂；open:1＝放鬆的手掌（hand() 補畫）。
7. 終極賽亞老人：python key-full.py 綠幕原圖.png parts-ultimate.json . 立繪.webp，再開 puppet.html?form=5，load() 後 gen('kungfu-santa-ultimate.webp')。
8. 變身影片與聲音：剪自使用者的變身影片（秒）爆衣 2.2-4.3、賽亞1 4.3-7.05、賽亞2 8.5-12.85、賽亞3 14.9-19.5，影片 480x854 無聲，聲音另存 32kHz 單聲道 wav。
9. 側面動作：puppet-side.js＋parts-side.json＋side-art2～5.webp（使用者側身照的左半邊）。開 puppet.html?form=N&side=1（N＝1～5，1＝爆衣，沿用賽亞老人1 改白鬍子），load() 後 gen('kungfu-santa-battle2-side.webp')、gen('kungfu-santa-saiyan1-side.webp') 等；賽亞老人3 與終極會多出 kame、dragon、spirit 三個絕技動作。
10. 龍拳金龍圖：python ki-dragon.py（來源 ki-frames.webp），輸出到 assets/skill-effects/kungfu-santa-ki-dragon.webp。特效本身在 data/santa-ki-effects.js。

walk-artN.webp（N＝1～4，賽亞老人1～終極）：正面走路 16 格，來源是使用者 2026-12-26 的走路影片。
重做流程（walk-video/，在同一工作資料夾執行）：frames.cjs 取格 → polys.json 描第一格輪廓 → track.cjs 逐格追蹤去背 → per.py 找步行循環 → cuts.py 手動補洞 → key.py＋mid.cjs 補中間格 → compose.py 對齊腰帶與腳底輸出。
變身姿勢 pose-artN.webp：walk-video/pose/（frames.cjs 抽格 → poly2.py 關鍵格輪廓 → track2.cjs 逐格追蹤 → compose2.py 對齊腳底與補靴子）。
