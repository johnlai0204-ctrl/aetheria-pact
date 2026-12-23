# 蒼穹盟約後續優化路線圖（GitHub Pages 前台 + Render 後台）

基準：v3.3，2026-12-23 檢查。129 項測試全過。
原則：功能已很完整（競技場/家園/寵物/生活/節慶/天氣），下一階段先補「進得來、連得穩、不丟檔、看得見問題」，再加新系統。

## P0 — 玩家體驗與資料安全（先做，成本低、感受最明顯）

1. **前台預設連 Render，免手填伺服器位址**
   - 現況：`online.html` 預設 `location.origin`；放在 GitHub Pages 時 origin 不是 Render，
     新玩家要自己填 Render 網址（填過會存 localStorage，老玩家沒事）。
   - 改法：新增 `src/config.js` 放 `DEFAULT_SERVER`（Render 網址），伺服器欄位收進「進階設定」。
   - 同時做**喚醒畫面**：Render 免費版休眠後首次連線要等約 30–60 秒，
     登入前先 ping `/health`，顯示「伺服器喚醒中…」進度與重試，不要讓玩家以為壞掉。
   - 前後台版本不一致時（Pages 已更新、Render 還沒）跳提示，避免舊協定怪 bug。

2. **登入狀態持久化**
   - 現況：token 存在伺服器記憶體 Map；Render 重啟/重新部署/休眠喚醒後全員被登出。
   - 改法：簽章 token（環境變數 `SESSION_SECRET`）或把 session 雜湊存進 DB，設到期日；
     封號時靠既有 banned 檢查即時失效。WS 連線改用連線後第一則訊息驗證，
     不要把 token 放在 URL query（會進 log/瀏覽紀錄）。

3. **存檔備份與免費 DB 到期處理**
   - Render 免費 PostgreSQL 有 90 天期限（見 DEPLOY_RENDER.md），到期刪庫＝全服存檔消失。
   - 到期前二選一：升級付費 DB，或遷移到 Neon 等免費 Postgres（只改 `DATABASE_URL`）。
   - 在行事曆設「建立日 + 80 天」提醒；GM 後台已有手動備份下載，建議每週下載一次並實際演練還原。

4. **CI 測試閘門**
   - 現況：GitHub Actions 只部署 Pages，push 前沒跑測試；Render 也會自動部署未驗證的 code。
   - 改法：workflow 加 `npm test` job，測試不過就不部署 Pages；Render 開啟「CI 通過才部署」。

## P1 — 效能（人一多就會痛）

5. **狀態同步瘦身（目前最大頻寬/CPU 來源）** ✅ 2026-12-23 已實作（proto=2 協商，舊前端相容）：
   AOI 遠距圓點 + 怪物靜態欄位只送一次 + 慢變欄位有變才送 + 其他玩家精簡欄位；
   實測出生點單人 7,353 → 2,138 B/msg（71.8 → 20.9 KB/s，-71%），132 項測試全過。
   - 現況：10 Hz tick，每位玩家每 tick 收到同地圖**全部**怪物（約 24 隻/圖）完整欄位
     （含 name/level/icon/max 等不變欄位）+ 同場玩家，逐人 `JSON.stringify`。
     估計每人約 4–6 KB × 10 次/秒 ≈ 40–60 KB/s（未壓縮），人多時 Render 免費版 CPU 先爆。
   - 改法（依序）：AOI 只送視野範圍內怪物 → 靜態欄位只在進圖/生成時送、tick 只送 id/x/y/hp/state
     → 同 scope 共用同一份序列化字串 → 欄位改短鍵名；最後才考慮二進位協定。
   - 前端已有 renderPos 插值，野外可降到 8 Hz，競技場維持較高頻率。

6. **前台打包與快取**
   - 現況：單機版首載約 447 KB（gzip 約 143 KB），`art.js` 143 KB、`game.js` 172 KB 未壓縮；
     script 無版本號，部署後玩家可能吃到舊 JS 配新後台。
   - 改法：GitHub Actions 用 esbuild 打包 minify（估計再省 30–40% 傳輸與解析時間），
     檔名加 hash 或 `?v=版本`；Pages 只上傳前台檔案（目前 workflow 上傳整個 repo，
     含 server/tests/docs/admin，artifact 大且後台原始碼公開在 Pages 上）。
   - PWA：manifest 的 `scope/start_url/icons` 是絕對路徑 `/`，在 GitHub 專案子路徑
     （`帳號.github.io/repo/`）會失效，改相對路徑；加 service worker 讓單機版可離線玩、二次開啟秒開。

7. **手機渲染自適應**
   - 現況：immersive 模式 DPR 上限 2.5，手機 GPU 填充率負擔大；特效已有高/低/關封頂（做得好）。
   - 改法：量測 FPS，連續低於門檻自動降 DPR（2.5→1.5→1）與特效密度；切背景暫停 rAF 省電。

8. **DB 寫入隨規模拆分**
   - 現況：整份世界狀態 JSONB 單列，每次存檔全量 `JSON.stringify` + upsert（3 秒 debounce）。
     帳號/交易所/ledger/audit 越大，每次寫入越貴且阻塞 event loop。
   - 短期：/health 或 GM 後台顯示 state 大小與存檔耗時；ledger/audit/留言設保留上限（部分已有）。
   - 中期：依 `db/schema.sql` 拆 accounts/characters/market/guilds 表，
     交易所與強化走交易（transaction），避免整包寫入。
   - 注意架構上限：clients/組隊/副本/token 都在單機記憶體，Render 只能跑 1 個 instance；
     要水平擴展需 Redis pub/sub + sticky session，人數到那個量級再做。

## P2 — 可觀測性與維運（出問題時不用猜）

9. **錯誤與效能回報**：前端 `window.onerror` + 載入時間/FPS 分桶/WS 斷線次數，
   帶版本號回報到後台（限流、去識別），GM 後台看趨勢。目前玩家遇到 bug 只能口頭描述。
10. **安全收尾**：`CORS_ORIGIN` 從 `*` 收斂到 GitHub Pages 網域；
    rate limit/adminFails/token 等 Map 加定期清理，避免長期運行記憶體緩漲；
    前台加 meta CSP。
11. **共用設定抽離**：地圖/技能/主線等常數在 `src/game.js`、`online.html`、`server/server.mjs`
    各有一份，容易改一邊漏一邊（weather.js 已是共用好範例），抽 `src/shared-config.js` 三邊共用。

## 遊戲內容面（技術債清完再排）

- **新手前 5 分鐘**：功能很多，但新玩家第一印象決定留存；用數據看主線前三段完成率再調整引導。
- **回流理由**：每日/每週/通行證/節慶已有框架，缺的是「今天上線有什麼新鮮事」——
  世界 BOSS 排程預告、血盟活動日曆、賽季結算儀式感，成本低於新系統。
- **經濟健康**：GM 後台已有金幣產出/回收快照，定期看 faucet/sink 比，通膨時先調回收（強化/製作/稅）。
- **老玩家畢業內容**：Lv60 後目前靠競技場與收藏；下一個大版本再考慮新地圖/新副本，
  且先確認 P1 同步瘦身完成，否則人多先卡死。

## 建議版本切法

- **v3.4（體驗包）** ✅ 2026-12-23 已實作：喚醒畫面＋簽章 session 自動登入＋manifest 相對路徑＋Pages 只上傳前台＋CI 測試閘門，137 項測試全過。Pages 啟用仍需 repo Settings → Pages → Source 選 GitHub Actions。
- **v3.5（效能包）**：同步 AOI/增量欄位 + 打包 minify + 自適應 DPR + 錯誤回報。
- **v4.0（規模包）**：DB 拆表 + session 入庫 + 經濟/留存數據驅動的新內容。
