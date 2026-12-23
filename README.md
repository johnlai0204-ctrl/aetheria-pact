# 蒼穹盟約 Aetheria Pact

參考經典 MMORPG（《天堂W》式成長循環：主線→委託→練功→裝備強化→圖鑑→交易所→血盟攻城）的**原創**遊戲開發規格 + 可玩原型。

## 直接玩
- **GitHub Pages**：把本 repo 推上 GitHub → Settings → Pages → Source 選 GitHub Actions（已附 workflow），開啟產生的網址即玩。
- **Muse**：開啟 `index.html` 預覽即可玩，進度存在瀏覽器 localStorage。
- **本機**：雙擊 `index.html`，或 `npx serve .` 後開 localhost。

## 文件
- [遊戲開發規格書](docs/GAME_DESIGN_SPEC.md) — 系統、數值、經濟、血盟攻城、技術架構、路線圖
- [資源耗用總表](docs/RESOURCE_BUDGET.md) — 人力、資產量、伺服器/頻寬/成本估算
- [資料表範例](data/game-data.json)

## 原型已實作
4 職業、4 狩獵區、BOSS、自動狩獵、技能/藥水/瞬移、升級、掉寶（白~紅稀有度）、強化（安全值+公開機率）、賣裝/分解、委託任務（印章/鑽石）、怪物圖鑑（血條解鎖）、負重、localStorage 存檔。

## 重要
GitHub Pages 只能託管靜態前端；真 MMORPG 後端（帳號、同步、交易所、攻城）需另租伺服器，架構與成本見規格書 §13 與資源總表。本專案不含任何 NCSoft 資產，名稱/數值/美術皆為原創佔位。

## 多人版 v1.1（音效 BGM＋打擊感）
共用 `src/audio.js`：WebAudio 程序合成 BGM（4 地圖各一種氛圍＋副本/攻城/世界BOSS 戰鬥曲、淡入淡出）、分職業普攻/技能音效與事件音（限流防疊音）、打擊感（命中頓幀、擊殺慢動作、爆擊震屏、AoE 預警圈、受擊方向紅光）。音樂/音效分開開關存 localStorage，首次互動才初始化，切背景自動暫停 BGM。

## 多人版 v1.0（第七批：單機 v0.9 系統同步完成）
- 規格：[docs/BACKEND_SPEC.md](docs/BACKEND_SPEC.md)；正式版資料表：`db/schema.sql`
- 啟動：`node server/server.mjs` → 瀏覽器開 `http://localhost:8080` 登入進入世界（手機優先介面）
- 存檔持久化：有 `DATABASE_URL` 用 PostgreSQL（整份狀態 JSONB 單列，Render Blueprint 自動建立免費 DB 並注入，重啟/更新不清檔；免費 DB 90 天期限見 docs/DEPLOY_RENDER.md），沒有用本機 JSON 檔；`/health` 的 `storage` 欄位顯示目前模式
- 已同步（伺服器權威）：4 地圖分區、裝備/強化/詞綴洗練/套裝、四職業各 4 技能、商人、主線8段/委託/每日/簽到、怪物卡/守護精靈/成就、副本沉沒神殿、世界BOSS拍賣分紅、血盟捐獻升級、共享攻城與城主稅收、真玩家組隊、交易所搜尋與成交歷史
- 舊存檔自動 migration 補欄位；更新時請保留你的 `server/data.json`（角色資料在裡面）
- 部署：Dockerfile / docker-compose（含 PostgreSQL+Redis 預留）/ fly.toml；前端放 GitHub Pages，後端放 Fly.io/Render/Railway/VPS
- 測試：`npm test`（23 項，含 WebSocket、地圖切換、裝備、技能冷卻、副本、每日防重領、組隊、交易所歷史、存檔持久化）
