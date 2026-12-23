# GitHub + Render 架設步驟（多人版 v1.0）

架構：GitHub 放程式碼 → Render 從 GitHub 自動部署 Node 伺服器 → 朋友開 Render 網址就能玩（前端由後端一起託管，不用另外開 GitHub Pages）。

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
   注意：`server/data.json` 已被 .gitignore 排除，不會把本機角色資料推上去（雲端是全新世界，john 要在雲端重新註冊）。

## 二、Render 建立 Web Service
方法 A（Blueprint，一鍵）：Render Dashboard → New → Blueprint → 連接 GitHub repo → 它會讀 `render.yaml` 自動建立 → Apply。
方法 B（手動）：New → Web Service → 連接 repo，設定：
- Runtime: Node
- Build Command: `echo ok`（零依賴，不用 install）
- Start Command: `node server/server.mjs`
- Instance Type: Free
- Health Check Path: `/health`

PORT 由 Render 自動注入，程式已支援，不用自己設。

## 三、驗證
部署完成後開 `https://<服務名>.onrender.com/health` 看到 `{"ok":true,...}`，再開根目錄就是遊戲登入頁。把網址傳給朋友即可，手機瀏覽器也能玩。

## 四、免費版兩個重要限制
1. **休眠**：15 分鐘沒人連線會休眠，下一個人打開要等約 30-60 秒喚醒，屬正常。
2. **存檔會消失**：免費版檔案系統是暫時的，服務重啟/重新部署後 `data.json` 會重置（帳號角色全沒）。適合先公開測試；要長期保存二選一：
   - 升級 Render 付費版 + Persistent Disk（1GB 夠），掛載路徑例如 `/data`，並在 Environment 加 `DATA_FILE=/data/data.json`。
   - 或之後把存檔換成 PostgreSQL（專案已有 db/schema.sql），需要時再做。

## 五、之後更新遊戲
本機改完 `git push`，Render 會自動重新部署（免費版注意：重新部署一樣會清掉存檔）。
