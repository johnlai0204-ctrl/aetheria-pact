# 連線版後端規格 v1.0（伺服器權威 MMORPG，第七批單機同步完成）

> 原則：GitHub Pages / Muse 只放靜態前端；後端跑在能執行 Node.js 的主機（本機、VPS、Fly.io、Render、Railway）。
> 本實作零第三方依賴：`node server/server.mjs` 即可啟動，方便先驗證，再換 PostgreSQL/Redis。

## 1. 架構
```
瀏覽器前端 (GitHub Pages / Muse / 本機)
  │  REST: 註冊/登入/角色/市場/血盟/排行榜
  │  WebSocket: 移動/戰鬥/聊天/世界狀態推播 (10 Hz)
  ▼
Game Server (Node.js, 伺服器權威)
  ├─ Auth: scrypt 密碼雜湊 + Bearer token (正式版改 JWT + refresh + 2FA)
  ├─ World: 地圖分區、怪物 AI、戰鬥判定、掉落、經驗/金幣結算
  ├─ Market: 上架/購買原子操作、手續費、價格歷史 (正式版)
  ├─ Guild: 創盟/加入/成員表
  └─ Store: 開發版 JSON 檔 → 正式版 PostgreSQL (db/schema.sql) + Redis 快取/佇列
```

## 2. 伺服器權威規則（防作弊底線）
- 客戶端只送「意圖」：移動方向、攻擊目標 id、施放技能、聊天文字。
- 位置、傷害、命中、暴擊、掉落、經驗、金幣、交易結果全部伺服器計算。
- 移動速度上限檢查：意圖方向正規化 × 職業速度 × tick 時間，瞬移/加速直接無效。
- 攻擊距離、冷卻、MP、目標存活全部伺服器驗證；不合法意圖靜默丟棄並計入異常分數。
- 所有貨幣變動寫 ledger 流水（骨架：`state.ledger`；正式版：`currency_ledger` 表），禁止無紀錄改餘額。
- 速率限制：REST 每 IP 每分鐘 120 次；WS 每連線每秒 30 則訊息；聊天 2 秒 1 則。

## 3. REST API
| 方法 | 路徑 | 說明 | 需登入 |
|---|---|---|---|
| GET | `/health` | 健康檢查（CCU、怪物數、運行時間） | 否 |
| POST | `/api/register` | `{username,password}` 建立帳號 | 否 |
| POST | `/api/login` | 回傳 `{token}` | 否 |
| POST | `/api/character` | `{name,cls}` 建立/取得角色 | 是 |
| GET | `/api/me` | 角色完整狀態（背包、貨幣、圖鑑） | 是 |
| GET | `/api/market` | 交易所上架清單 | 否 |
| POST | `/api/market/list` | `{itemId,price}` 上架（收上架費） | 是 |
| POST | `/api/market/buy` | `{listingId}` 購買（扣款/交貨原子操作、抽 5% 稅） | 是 |
| POST | `/api/guild/create` | `{name}` 君主 20 級 + 50,000 金 | 是 |
| POST | `/api/guild/join` | `{guildId}` 加入血盟 | 是 |
| GET | `/api/rankings` | 等級排行榜前 50 | 否 |
| POST | `/api/equip` `/api/unequip` | 穿/卸裝備（部位/詞綴） | 是 |
| POST | `/api/enhance` | 強化武器（安全+6、公開成功率、失敗退回最低+6） | 是 |
| POST | `/api/reroll` `/api/sell` `/api/dismantle` | 洗練300金/賣出/分解 | 是 |
| POST | `/api/shop` | 商人：potion/scroll/heal/sealbox | 是 |
| POST | `/api/quest/main/claim` `/api/quest/commission/claim` | 主線8段/委託領獎 | 是 |
| POST | `/api/daily/claim` `/api/signin` | 每日任務/簽到（防重複領） | 是 |
| POST | `/api/collection/draw` `/api/collection/guardian` `/api/achievement/claim` | 守護精靈抽取合成/出戰/成就 | 是 |
| POST | `/api/dungeon/start` `/api/dungeon/exit` | 沉沒神殿個人副本（每日3次） | 是 |
| POST | `/api/worldboss/challenge` | 世界BOSS蒼穹古龍（全服共享、拍賣分紅） | 是 |
| POST | `/api/siege/start` `/api/siege/quit` `/api/siege/tax` | 共享攻城事件/城主稅收 | 是 |
| POST | `/api/party/invite` `/api/party/accept` `/api/party/leave` | 真玩家組隊（經驗分享） | 是 |
| POST | `/api/guild/donate` `/api/guild/claim` `/api/guild/leave` | 血盟捐獻/每日獎勵/退出 | 是 |
| GET | `/api/market?q=&rar=&slot=` | 交易所搜尋＋成交價格歷史 | 否 |

## 4. WebSocket 協定（`/ws?token=...`）
客戶端 → 伺服器：
```json
{"type":"move","dx":1,"dy":0}
{"type":"attack","targetId":"m3"}
{"type":"skill","idx":0,"targetId":"m3"}   // idx 0-3（相容舊 slot 1-2）
{"type":"zone","zone":1}                  // 切換地圖 0-3（伺服器驗證）
{"type":"potion"} {"type":"teleport"}
{"type":"chat","text":"大家好"}
{"type":"ping"}
```
伺服器 → 客戶端：
```json
{"type":"welcome","you":{...},"zone":"試煉平原"}
{"type":"state","players":[...],"monsters":[...]}   // 10 Hz，正式版改興趣管理+delta
{"type":"event","kind":"kill|loot|levelup|damage|death","text":"..."}
{"type":"chat","from":"角色名","text":"..."}
{"type":"pong"}
```

## 5. 世界模擬
- Tick 10 Hz；怪物 AI：巡邏 → 追擊（230px 內）→ 攻擊（44px 內，冷卻 1.1s）。
- 4 地圖分區（試煉平原/蛙沼澤/古鎮廢墟/熔火礦坑），每圖 9 隻 + 25% BOSS，只同步同場玩家/怪物。
- 平衡同步單機 v0.9：經驗 `60*等級^1.9`、掉落 45%、稀有度 白55/綠30/藍11/紫3.3/紅0.7、詞綴/套裝+8%。
- 四職業各 4 技能（MP/冷卻/距離伺服器驗證，含暈眩/範圍/增益/治療）。
- 副本沉沒神殿個人實例（3層+BOSS、每日3次）；世界BOSS全服共享、參與者拍賣分紅。
- 攻城共享事件：守護塔→冠冕→守住60秒（測試版），城主歸屬持久化、稅收每小時領。
- 組隊真玩家邀請/接受，同場擊殺者 +10%/隊員、隊員分享 30% 經驗。
- 舊存檔 migration：缺欄位自動補預設（舊角色如 john 不壞檔）。
- 玩家死亡：村莊復活（30 級前免懲罰，之後扣經驗 1% 可回復）。
- 正式版分區：每張地圖一個 Room/Shard；跨圖傳送換 Room；世界副本跨服另開專用 Room。

## 6. 資料層演進
| 階段 | 儲存 | 適用 |
|---|---|---|
| 骨架（現在） | `server/data.json`（自動存檔、原子寫入） | 本機/小規模測試 <100 CCU |
| MVP | PostgreSQL（Supabase/Neon/自架）+ Redis | 1,000 CCU、交易原子性、備份 PITR |
| 營運 | PostgreSQL 主從 + Redis Cluster + 物件儲存備份 | 10,000 CCU、分區伺服器 |

正式版資料表見 `db/schema.sql`：accounts / characters / items / market_listings / market_trades / guilds / guild_members / currency_ledger / audit_logs。

## 7. 部署
### 本機（最快驗證）
```bash
node server/server.mjs          # http://localhost:8080/health
# 前端開 online.html，伺服器位址填 ws://localhost:8080
```
### Docker（附 Dockerfile + docker-compose，含 PostgreSQL/Redis 預留）
```bash
docker compose up --build
```
### 雲端（擇一）
- Fly.io：`fly launch`（附 fly.toml 範例）— WebSocket 友善、全球節點
- Render / Railway：連 GitHub repo 自動部署，Start Command `node server/server.mjs`
- VPS（Hetzner 等）：Docker + Caddy 反向代理自動 HTTPS/WSS
- 前端仍放 GitHub Pages，`online.html` 填 `wss://你的後端網域`

### 環境變數
`PORT`（預設 8080）、`DATA_FILE`（預設 server/data.json）、`CORS_ORIGIN`（預設 *，正式版鎖前端網域）

## 8. 安全與營運
- 密碼 scrypt + salt；token 隨機 32 bytes；正式版加 JWT 過期/refresh、登入異常通知、2FA。
- 輸入驗證：使用者名稱/角色名白名單、聊天長度與過濾、JSON 大小上限 16KB。
- 審計：交易、強化、GM 操作寫 audit log；異常金流每日報表。
- 備份：JSON 版每日複製 data.json；PostgreSQL 版 PITR + 每週還原演練。
- 監控：`/health` 接 UptimeRobot；正式版加 Sentry + Prometheus 指標（tick 時間、CCU、訊息量）。

## 9. 擴充路線
1. 交易所競標、價格走勢圖（成交歷史已實作）
2. 攻城固定時段/人數分流、跨服副本（個人副本與共享攻城已實作）
3. PostgreSQL+Redis 正式資料層、Redis Pub/Sub 跨節點
4. 興趣管理 + 二進位協定（MessagePack）降頻寬
5. 反作弊異常分數、裝置指紋、封號申訴後台
