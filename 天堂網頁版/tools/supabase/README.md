# 天堂第一階段測試環境

第一階段先使用既有的「屠龍者」Supabase 專案。兩款遊戲共用 Auth 帳號及寄信設定。天堂會用獨立的 `tm_player_rosters` 與 `tm_staff_roles` 表，不匯入屠龍者的角色或本機舊存檔。玩家用同一組帳號登入天堂時，首次會看到四個空欄位。

## 共用專案設定

1. 在「屠龍者」專案的 SQL Editor 執行 [tianmo-phase1.sql](tianmo-phase1.sql)。腳本只建立天堂的 `tm_` 表及 RPC。
2. 在 Authentication 的 Redirect URLs **新增**天堂測試頁面的兩個完整網址，保留屠龍者原有的網址。若測試頁為 `https://example.com/天堂網頁版/`，使用瀏覽器網址列顯示的實際網址，加上 `?tm_email=signup` 與 `?tm_email=recovery`。
3. [cloud-account-config.js](../../data/cloud-account-config.js) 已填入共用專案的公開設定。確認名冊 RPC 和跳轉設定後，把 `enabled` 改成 `true`，更新測試站的設定檔版本。
4. 用屠龍者目前的 Auth 設定驗收。若專案仍關閉 Confirm email，註冊會沿用立即啟用的行為。若要使用信箱驗證或密碼重設，先確認共用專案的寄信能力與現有模板。改動 Confirm email、模板或 SMTP 會影響兩款遊戲，需一起驗收。現有以 ConfirmationURL 產生的信件可走 PKCE，請回到原瀏覽器開啟連結。

## 驗收

- 用兩個測試帳號分別登入天堂。首次都應看到四個空欄位；建立角色後換瀏覽器重登，確認只能看到自己的角色。
- 使用一個已有屠龍者角色的測試帳號登入天堂，確認天堂仍是空白名冊，回到屠龍者也仍能看到原始角色。
- 如果已配置寄信服務，測試驗證信與密碼重設，並用屠龍者原流程做回歸測試。
- 用同一帳號在兩個瀏覽器同時修改名冊，確認舊版本會收到衝突並重讀。此階段雲端只同步角色基本資料，背包、鑽石、等級進度和收藏仍存在各自的瀏覽器。

[Supabase 登入跳轉設定](https://supabase.com/docs/guides/auth/redirect-urls) · [Supabase 驗證與重設密碼](https://supabase.com/docs/guides/auth/passwords)

## 角色等級與經驗同步

先在測試資料庫執行 [tianmo-progress.sql](tianmo-progress.sql)，再在測試前端設定 `progressEnabled: true`。以兩個瀏覽器登入同一角色，首次同步會保留較高的有效經驗。之後使用雲端版本防止舊裝置覆蓋，正常的死亡扣經驗也會保存。換裝置前先登出，讓最後一筆經驗成功同步。

此階段經驗仍由本機戰鬥計算，雲端負責保存與處理版本衝突。正式服須先將經驗獎勵改由後端核算，再開放這條同步入口。背包、鑽石及收藏依各自的功能進度處理。

## 第二階段 A：雲端鑽石百貨

### 本機玩法的資產同步測試

要測試裝備、背包、倉庫、鑽石、變身卡冊、魔法娃娃、武魂和集合圖鑑的跨裝置存檔，先執行 [tianmo-beta-assets.sql](tianmo-beta-assets.sql)，再開啟本機前端的 `assetsSyncEnabled`。每個帳號的角色資產和共用倉庫用同一版本保存。首次成功寫入的存檔成為雲端基準。另一台裝置已有不同本機資產時，會保留一份本機備份並以雲端基準讀檔，避免合併後重複發放。同一次測試請交替使用裝置，切換前先登出。

此功能保存的是本機測試資產。雲端鑽石百貨使用另一組伺服器帳本，單機存檔不會匯入或改寫它。啟用正式雲端經濟時，測試資產同步會停用。

### 開圖的伺服器審核

[tianmo-collection-guard.sql](tianmo-collection-guard.sql) 提供 `tm_collect_equipment`，並阻擋未經審核的收藏寫入。它也會改由伺服器計算傭兵登記能力。請在帳號共用收藏、線上帳號安全檢查及傭兵每日登記的 SQL 之後執行。尚未執行時，前端沿用本機開圖與資產同步。裝備或套裝資料變更後，用 `node tools/build-collection-guard.cjs` 重新產生。

### 商城寵物晉級與更名

在 [tianmo-shop-pets.sql](tianmo-shop-pets.sql) 及 [tianmo-offline-hunt.sql](tianmo-offline-hunt.sql) 之後執行 [tianmo-pet-promotion.sql](tianmo-pet-promotion.sql)。它新增星級與名字欄位、調整各星級的經驗上限，並提供 `tm_promote_shop_pet` 和 `tm_rename_shop_pet`。前者的主寵與材料可混用商城寵物和項圈寵物。既有寵物保留等級、經驗與資質，預設 0 星、原名。可重複執行。之後若重跑前兩個檔案，需再執行一次本檔。

護身符欄位：在 [tianmo-account-trade-safety.sql](tianmo-account-trade-safety.sql) 之後執行 [tianmo-talisman-slots.sql](tianmo-talisman-slots.sql)，讓穿戴護身符的角色可以登錄傭兵，成功回報 `TM_TALISMAN_SLOTS_V1`，可重複執行。

寵物經驗卡：在 [tianmo-pet-promotion.sql](tianmo-pet-promotion.sql) 之後執行 [tianmo-pet-xp-card.sql](tianmo-pet-xp-card.sql)，提供商城寵物使用的 `tm_use_pet_xp_card`，成功回報 `TM_PET_XP_CARD_V1`。GM 要發送經驗卡，另需重跑 [tianmo-gm-items.sql](tianmo-gm-items.sql)。

### 鑽石百貨的伺服器結算

測試資料庫先具備第一階段名冊，再依序執行 [tianmo-phase2.sql](tianmo-phase2.sql) 和 [tianmo-phase2-pools.sql](tianmo-phase2-pools.sql)。後者使用現在遊戲的三個獎池。變更獎池時，需一併更新前端與這份種子資料。

資料庫預設錢包為零。測試時可從 SQL Editor 用 `tm_credit_wallet` 發放給指定測試角色，每筆發放會寫入 `tm_wallet_credits`。請把下方 UUID、角色 ID 及來源事件 UUID 換成測試值。同筆發放重試須沿用原事件 UUID。

```sql
select public.tm_credit_wallet(
  '11111111-1111-1111-1111-111111111111'::uuid, 'test-character-id',
  'test_seed', '22222222-2222-2222-2222-222222222222'::uuid, 3000, 3
);
```

玩家無權呼叫此函式。日後由可信後端確認任務完成、BOSS 掉落或傭兵兌換後，再呼叫這條發放入口。交易所將使用自己的成交交易流程。

遊戲事件結算使用 [tianmo-economy-sources.sql](tianmo-economy-sources.sql) 及 [tianmo-gameplay-events.sql](tianmo-gameplay-events.sql)，依這個順序套用。遊戲伺服器先用 `tm_assign_daily_gameplay_goals` 固定當日十個目標，再用 `tm_record_gameplay_wallet_event` 記錄已由伺服器確認的擊殺、製作、娃娃召喚分鐘、治癒藥水與食物使用。已成功結算的雇用合約用 `tm_settle_merc_gameplay_contract` 同時更新雇主的任務與傭兵本人的點數。網路重試應沿用原本的事件或合約 UUID。這三個入口只允許伺服器角色執行。

現有瀏覽器戰鬥與本機多人雇用流程仍使用各自的結算資料。正式開關需等正式遊戲伺服器接上上述入口，並完成雙帳號實際遊玩驗收。

單隻 BOSS 可先用本機試點驗收。執行 `node data/server/boss-trial.cjs <測試設定檔>`，測試頁預設在 `127.0.0.1:54870`。設定檔包含測試專案的 `supabaseUrl`、持久化 SQLite 的 `database` 路徑、測試角色的 `actor`（`userId`、`characterId`）、十項 `goals`，以及伺服器使用的 `boss`（`name`、`npcId`、`mapId`、`dungeon`、`stronger`、`hp`、`damage`、`attackIntervalMs`）。伺服器金鑰由環境變數 `TIANMO_TEST_SERVICE_ROLE_KEY` 傳入。試點固定單一測試角色，每日只有一場，驗收應在同一任務日內完成。

在測試副本的 `cloud-account-config.js` 開啟 `economyEnabled`。兩個帳號應能各自開啟鑽石百貨並查閱自己的雲端餘額。使用抽獎卷或混合鑽石抽獎後，換瀏覽器重登可在原本的變身卡冊、魔法娃娃圖鑑及武魂圖鑑看到雲端收藏。依原有條件可變身、召喚或裝備。雲端收藏不能作為本機合成、分解或提煉材料。

公開切換前，須先接上後端核算的玩家取得管道，並以有測試餘額的角色實測一次從雲端扣款到重登使用獎品。線上遊戲的玩家錢包從零開始，本機測試鑽石與抽獎卷不會匯入。

若中斷抽獎回應，點「重試上次抽獎」。同一請求 ID 應取得原結果，資料庫只新增一筆收據。`tm_gacha_receipts` 供後續 GM 查詢角色、時間、支出、剩餘餘額與結果。

## 雲端角色狀態與最後位置

角色經驗同步已安裝後，另執行 [tianmo-checkpoint.sql](tianmo-checkpoint.sql)，再把本機測試設定的 `checkpointEnabled` 改為 `true`。用同一角色在兩個瀏覽器測試，第一台換地圖或移動後登出，第二台重登時應看到上次的地區、生命／魔力與座標。先前雲端沒有保存座標的角色，會由首次成功同步的既有位置建立記錄。

## 傭兵登記驗證與永久交易限制

在既有天堂角色安全、雲端資產、傭兵登記、天幣招募與傭兵任務 SQL 都已套用的資料庫，先執行 [tianmo-account-trade-safety.sql](tianmo-account-trade-safety.sql)（已套用者可略過），最後執行 [tianmo-online-account-safety.sql](tianmo-online-account-safety.sql)，再發布前端。若日後重跑舊版相關 SQL，依此順序重新套用兩份安全設定。

舊傭兵公告保留資料，玩家重新登記並通過驗證後才會再次進入名單。後端收到確定超過硬性上限的裝備、經驗或素質資料時，自動永久停用該帳號所有角色的網路功能。登記資料和雲端的數值不一致時會拒絕登記，版本衝突按原流程同步。GM 可查閱封鎖原因及時間。受限帳號完成身分驗證後，只會讀取該裝置的本機存檔。

雲端鑽石交易所尚未開放。未來開放雲端交易時，買賣 RPC 必須同時檢查買方與賣方的 `tm_trade_account_allowed`。

在自動封鎖 SQL 後執行 [tianmo-online-vitals.sql](tianmo-online-vitals.sql)，再發布新版前端。HP／MP 驗證使用職業、經驗推算的等級、合法配點及遊戲目錄加成。配對成功的資產版本會使用該角色的穿戴裝備、套裝收藏及持有的武魂與娃娃。變身與短期技能使用最大合法加成。資產版本缺失或已變更時，先使用全遊戲加成的保守上限，避免將同步差異誤判為竄改。

## 怪物卡片

在 `tianmo-online-vitals.sql` 與帳號共用收藏 SQL 之後執行 [tianmo-monster-cards.sql](tianmo-monster-cards.sql)，可重複執行。接著重新執行 [tianmo-exchange.sql](tianmo-exchange.sql)，才能用鑽石寄賣卡片。每張卡一筆紀錄，賣出時轉移持有人，卡片移除道具以帳號計數，玩家不能直接讀寫資料表。

此檔會把卡片可提供的 HP 2400／MP 1000 加進登入存檔的合法範圍。之後若重新執行 `tianmo-online-vitals.sql`，必須再執行一次本檔。未補執行時前端會自動停用卡片的 HP／MP。戰鬥仍在瀏覽器計算，假造掉落只能以每日入帳上限限制。

## 卡片抽卡包

依序執行 [tianmo-monster-cards.sql](tianmo-monster-cards.sql)、[tianmo-diamond-shop.sql](tianmo-diamond-shop.sql)、[tianmo-gm-inbox.sql](tianmo-gm-inbox.sql)、[tianmo-gm-items.sql](tianmo-gm-items.sql)，最後執行 [tianmo-card-pack.sql](tianmo-card-pack.sql)。前面幾份即使已套用過，也要用新版重新執行，可重複執行。`tianmo-gm-items.sql` 成功回報 `GM_ITEMS_10189_OK`。道具目錄變更後，用 `node tools/build-gm-items.cjs` 重新產生該檔。

卡包為道具 990204，每包 10 鑽石，從 400 張卡片抽 1 張（普通 56%、稀有 18%、英雄 3.6%、BOSS 2.4%、閃光 10%、鑽石 10%，同類別內等機率）。抽卡與扣包由 `tm_open_card_pack` 在同一筆交易完成，結果記在 `tm_card_pack_opens`。`economyEnabled: false` 時以 `tm_buy_card_pack_beta` 購買，扣除同步資產中的鑽石。開啟雲端經濟後，改走 `tm_buy_diamond_shop_item`。

販售開關由 GM 後台「鑽石商店｜卡片抽卡包販售設定」管理，`tm_card_pack_sale` 以 990204 為商品索引、售價固定 10 鑽石。兩種購買路徑均由伺服器檢查上架狀態；下架不影響已購卡包開啟或已提交交易重試。原始卡包圖、開包影片放於 `assets/interface/card-pack.webp`、`assets/interface/card-pack-open.mp4`，以 Supabase Storage 同路徑發布。

開包數不得超過該帳號的購買數與 GM 發送數合計，否則回報 `TM_PACK_UNISSUED`，不消耗道具。同一請求 ID 重試只會取得原結果。卡片以 `source='pack'` 入帳，不佔用掉落卡片的每日上限。

機率由 `tm_card_pack_tickets` 的 1,000 籤決定：普通 80 張各 7 籤、稀有 60 張各 3 籤，其餘 260 張（英雄 36、BOSS 24、閃光 100、鑽石 100）各 1 籤。改機率時，要同步修改 `data/card-pack-data.js` 及商店、GM 後台的標示，再重新執行本檔，成功回報 `TM_CARD_PACK_ODDS_V2`。

未執行本檔時，購買與開包會提示後台尚未部署，不扣鑽石或道具。

部署後可執行整份 [tianmo-card-pack-smoke.sql](tianmo-card-pack-smoke.sql) 進行一次性整合測試；測試帳號、兩種購買、重試、GM 權限及下架測試均在回滾交易內，不改動真實玩家。完成時回報 `TM_CARD_PACK_SMOKE_OK`。

## GM 贈送強化裝備

重新執行 [tianmo-gm-inbox.sql](tianmo-gm-inbox.sql)，成功回報 `TM_GM_GIFT_ENCHANT_V1`。可重複執行，不影響既有信件。未執行時，GM 後台會擋下 +1 以上的贈送。

## 世界 BOSS 每次可打時間

重新執行 [tianmo-world-boss.sql](tianmo-world-boss.sql)，上限由 60 分鐘改為 1440 分鐘（24 小時）。可重複執行，成功回報 `TM_WORLD_BOSS_V3`。改時間只影響下一場。

## 世界 BOSS 自動組隊補血

重新執行 [tianmo-world-boss.sql](tianmo-world-boss.sql)，成功回報 `TM_WORLD_BOSS_V3`，可重複執行。同空間的玩家互相補血不再限制距離，攻擊仍限 20 格。未執行時，距離超過 20 格的隊友補不到。
