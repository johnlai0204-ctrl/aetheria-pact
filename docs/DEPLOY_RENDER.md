# GitHub + Render 架設步驟（多人版 v1.0）

架構：GitHub 放程式碼 → Render 從 GitHub 自動部署 Node 伺服器 → 朋友開 Render 網址就能玩（前端由後端一起託管，不用另外開 GitHub Pages）。存檔存在 Render 免費 PostgreSQL，重啟/重新部署不清檔。

## 一、把專案推上 GitHub
1. GitHub 右上 + → New repository，名稱例如 `aetheria-pact`，Private 或 Public 都可，不要勾 README 初始化。
2. 本機解壓專案 zip，進資料夾執行：
   ```bash
   git init
   git add .
   git commit -m "Aetheria Pact multiplayer v1.0"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/aetheria-pact.git
   git push -u origin main
   ```
   注意：`server/data.json` 與 `node_modules/` 已被 .gitignore 排除，不會把本機角色資料推上去。

## 二、Render 建立服務（Blueprint，一鍵）
Render Dashboard → New → Blueprint → 連接 GitHub repo → 它會讀 `render.yaml`，一次建立：
- Web Service `aetheria-pact`（免費版）
- PostgreSQL `aetheria-db`（免費版），連線字串自動注入 `DATABASE_URL`，不用手填

按 Apply 後等部署完成。PORT 由 Render 自動注入，程式已支援，不用自己設。
（手動建立 Web Service 也可以：Runtime Node、Build Command `npm install --omit=dev`、Start Command `node server/server.mjs`、Health Check Path `/health`，再自己建 Postgres 並把 Internal Database URL 設到環境變數 `DATABASE_URL`。）

## 三、驗證
部署完成後開 `https://<服務名>.onrender.com/health`，看到
`{"ok":true,"version":"2.3","storage":"postgres",...}` 就代表存檔已走 PostgreSQL。
再開根目錄就是遊戲登入頁，把網址傳給朋友即可，手機瀏覽器也能玩。

## 四、啟用 PostgreSQL 存檔（已上線的舊部署升級）
如果你的服務是存檔改版之前建的（/health 的 `storage` 是 `"json"`），照這樣升級：
1. 把新版專案覆蓋本機資料夾（保留你自己的 `server/data.json`），在資料夾執行：
   ```bash
   git add .
   git commit -m "PostgreSQL persistent saves"
   git push
   ```
2. Render Dashboard → 左側 **Blueprints** → 點你的 Blueprint（`aetheria-pact`）→ 頁面會顯示 render.yaml 有變更（新增資料庫 `aetheria-db` 與 `DATABASE_URL`）→ 按 **Sync / Apply** 確認。Render 會建立免費 Postgres、注入連線字串並重新部署 Web Service。
3. 部署完成後開 `/health`，確認 `"storage":"postgres"`。
4. 之後服務重啟、休眠喚醒、`git push` 更新遊戲，帳號角色都不會消失。

注意：
- **切換當下雲端是全新世界**：舊的 JSON 存檔本來就在暫時檔案系統裡、無法搬移，所以切換前雲端角色會重置一次。越早切換損失越小，之後就永久保存。
- Web Service 與資料庫要在**同一個 region** 才能用內部連線（Blueprint 預設建立的就是同 region，不要手動改其中一個的 region）。

## 五、免費版限制（重要）
1. **Web 休眠**：15 分鐘沒人連線會休眠，下一個人打開要等約 30-60 秒喚醒，屬正常。
2. **免費 PostgreSQL 只有 90 天**：到期後 Render 會刪除資料庫（存檔全沒）。到期前務必二選一：
   - 在 Render 把資料庫升級成付費方案（Basic 起，資料保留、無期限）；或
   - 把存檔遷移到其他免費 Postgres（如 Neon），改 `DATABASE_URL` 即可，程式不用改。
   建議在行事曆記下資料庫建立日 + 80 天提醒，不要等到期才處理。

## 六、之後更新遊戲
本機改完 `git add .` → `git commit -m "說明"` → `git push`，Render 自動重新部署，存檔在 PostgreSQL 不受影響。重新部署時伺服器收到 SIGTERM 會先寫入最後一次存檔再關閉。

## 七、GM 後台（v2.3）
管理員後台在 `https://<服務名>.onrender.com/admin`，用環境變數 `ADMIN_TOKEN` 驗證。
**未設定 ADMIN_TOKEN 時後台自動停用**（不會有預設密碼），設定步驟：

1. 先把 v2.3 推上 GitHub（`git push`）。`render.yaml` 已新增 `ADMIN_TOKEN`（`sync: false`，值不寫進 repo）。
2. Render Dashboard → 左側 **Blueprints** → `aetheria-pact` → **Manual sync / Apply**，
   同步時 Render 會請你填 `ADMIN_TOKEN` 的值：自訂一組**強密碼**（至少 8 字，建議 16 字以上亂數）。
   （也可以手動加：Web Service 頁面 → **Environment** → Add Environment Variable，
   Key 填 `ADMIN_TOKEN`、Value 填強密碼 → Save，服務會自動重新部署。）
3. 部署完成後開 `/admin`，輸入剛設的 token 進入後台。

功能：總覽（線上人數/帳號角色數/今日活躍/uptime/存檔模式）、玩家查詢與詳情、
全服公告（即時推播）、封號/解封（被封無法登入、線上即踢）、踢下線、
發放補償（指定角色或全服，金幣/鑽石/印章，單次有上限）、
經濟監控（全服貨幣總量、交易所掛單/成交、近 7 日金幣產出/回收快照）、
存檔備份下載（完整 JSON，檔名含日期）、操作紀錄（audit log，隨存檔保存）。

安全提醒：
- **ADMIN_TOKEN 等同最高權限，絕對不要外流**，不要寫進 GitHub repo 或傳給玩家。
- token 以 header 傳送、timing-safe 比較；登入失敗 10 次會鎖 10 分鐘。
- 備份檔含帳號密碼雜湊與全部角色資料，下載後請妥善保管。
- 經濟快照自 v2.3 上線起每日累積（最多 90 天）；金幣產出/回收依 ledger 當日彙總
  （排除交易所買賣的玩家間轉移），ledger 只保留最近 5000 筆，無法回溯更早歷史。
- 今日活躍＝今日（台灣時間）有登入紀錄的帳號數；v2.3 前的舊帳號下次登入起才開始記錄。

## 八、節慶活動（v2.9 蒼穹跨年祭）

活動**預設啟用並自動排程**，push 部署後不需要額外設定，時間到自動開始：

- 排程：2026-12-30 00:00 ~ 2027-01-03 23:59（台灣時間），結束後兌換寬限 7 天。
- 跨年：12/31 23:59 全服倒數廣播；2027-01-01 00:00 全地圖煙火＋全服禮包
  （50 星火幣＋10 鑽石，只發一次；當下伺服器離線的話，活動/寬限期內重開會補發）。
- 玩家入口：遊戲內「📜任務」分頁的節慶活動卡，或快捷列「🎆活動」。

GM 操作（`/admin` 登入後「🎆 節慶活動」區）：

1. 看狀態：進行中/尚未開始/兌換寬限期、參與玩家數、流通星火幣、跨年禮包是否已發。
2. 開關活動：勾選/取消「啟用」→ 儲存（取消後任務/兌換/煙火全部關閉）。
3. 調整排程：改開始/結束（台灣時間）→ 儲存；起訖與開關會隨存檔保存，重新部署不遺失。
4. 發活動公告：輸入文字 → 發送，即時推播給線上玩家。
5. 所有活動操作都會寫進操作紀錄（audit log）。

注意：跨年禮包與倒數以伺服器時間判定（台灣時間換算），Render 伺服器時區不影響結果；
免費版休眠期間若正好跨年，禮包會在下次喚醒（活動/寬限期內）補發，倒數廣播則以當下時間為準。
