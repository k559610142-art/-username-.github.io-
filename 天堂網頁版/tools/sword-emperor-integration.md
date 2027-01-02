# 劍帝・軒轅無敵｜世界 BOSS 競技場整合

- NPC / GFX 編號：990943；核准等級 180、HP 20,000,000、MP 8,000、防禦 -200、魔防 160；GM 開場仍可設定血量及倍率。六位劍神宮 BOSS 的正式能力統一在 `data/sword-palace-arena.js`，由 `data/sword-palace-npcs.js` 登錄原 NPC 編號；地圖生成開關獨立保留。
- 角色：8 方向 × 6 動作 × 4 幀，合計 192 幀，不以鏡射代替其他方向。
- 軒轅劍陣：自身中心 8 格、施法 6 秒、冷卻 11.6 秒。一整套兩段圖：array 12 格（2.4 秒，畫在 BOSS 身上）→ ultimate 12 格（3.6 秒，畫在目標身上），各命中一次。
- 大千諸仙弒魔訣：血量不高於 60% 時可觸發、目標中心 10 格、施法 8.25 秒（金字 12 格 3 秒 → 技能動畫 15 格 5.25 秒）、冷卻 22.65 秒、第 14 格巨劍刺地時命中一次。
- 九天十地無蒼生：血量不高於 50% 時可觸發、20 格為施放觸發距離，進入施法後同一戰場全體存活玩家皆受傷（不限距離與障礙）、施法 8 秒（血字 12 格 4 秒，播放約 3.7 秒原聲參考念白 → 技能動畫 20 格 4 秒，接神龍咆哮、劍光及 10 段爆炸音效）、冷卻 45 秒、10 段魔法傷害（`skill.hits`），全畫面演出由 `drawVoid` 繪製。
- 三招使用現有戰鬥引擎的魔法傷害、範圍與世界 BOSS 同步；傷害受玩家防禦、BOSS 倍率等影響。沒有新增專屬登場配樂。
- 本機遊戲畫面：`assets/sword-palace-compare/new-cast/xuanyuan/gameplay/`，附 `result.json`。測試帳號、網路回覆及獎勵均隔離，不觸及正式雲端資料。

## 驗證

`node --test tools/sword-emperor.test.cjs tools/arena-battle.test.cjs tools/duel-bosses.test.cjs tools/world-boss.test.cjs`

瀏覽器測試：`node tools/sword-emperor-preview.cjs`（需要 Playwright，可指定 PLAYWRIGHT_MODULE 與 PLAYWRIGHT_BROWSER）。

## 正式發行條件

1. 本機執行 `node tools/migrate-storage-assets.cjs inventory --sword-palace-bosses`，應列出 46 張 PNG 與九張 WebP（六位角色本體、劍帝特效、六位的普攻劍氣）。
2. 在有授權的本機環境設定 `TIANMO_STORAGE_URL`、`TIANMO_STORAGE_BUCKET=tianmo-assets`、`TIANMO_STORAGE_SERVER_KEY`。不得把金鑰貼到對話或提交到 Git。
3. 執行 `node tools/migrate-storage-assets.cjs upload --sword-palace-bosses`；上傳工具下載公開物件並核對雜湊後才更新 asset-versions.js。
4. 執行 `node tools/migrate-storage-assets.cjs verify --sword-palace-bosses` 並確認 55 張通過。驗證後才將 `data/sword-emperor-release.js` 的 enabled 改成 true，並填入其餘五位的 arenaReadyIds，同步更新 GM 入口的版本參數及更新紀錄。
5. 發布遊戲與 GM 程式，使用授權測試帳號與實際雲端競技場進行多人測試，確認同步、結算及正式資產讀取。

GM 本機選單已直接列出六位正式 NPC，不再以測試素材標記名稱。2026-12-31 本機隔離資料庫 22 名模擬玩家跨 2 房、六波共 44,000,000 HP、連擊封包交接、22 份獎勵只發一次均通過；正式 Storage 金鑰與真人線上測試仍待完成。不會連帶開放劍神宮八區：地圖素材另有驗證與開放門檻。

### 2027-01-02: approved emperor-void cinematic audio
- Local asset: `assets/combat-sound/sword-emperor-void-cinematic.mp3` (218924 bytes, SHA-256 5f3f1a83d4916cb024f34237ba5c22a8cec2352f7362e6eeeb4b44cc2e63f596).
- Speech is synthesized using the user's confirmed uploaded reference. Two CC0 dragon sound effects: [qubodup Dragon Roar](https://freesound.org/people/qubodup/sounds/442964/) and [JoelAudio DRAGON_ROAR.wav](https://freesound.org/people/JoelAudio/sounds/85568/).
- Cast-relative roar begins at 4.035 s, low roar at 4.15 s and follow-up at 6.80 s; ten impact markers unchanged, last effect decays naturally after cast. Audio is one preloaded MP3 to avoid repeated playback/decoding.
- Prior voice file retained as backup; no production deployment was performed. Before release, upload and verify the new asset using the existing Storage workflow: `node tools/migrate-storage-assets.cjs upload assets/combat-sound/sword-emperor-void-cinematic.mp3` then `node tools/migrate-storage-assets.cjs verify assets/combat-sound/sword-emperor-void-cinematic.mp3`. This repository intentionally ignores asset binaries.
