# 資料備份與 DB 期限防護（v3.8）

Render 免費 PostgreSQL 有 **90 天期限**，到期會刪庫。玩家存檔全在這顆 DB 裡，
所以備份與期限監控是上線後最重要的維運工作。

## 三層防護

1. **期限監控**：GM 後台（`/admin`）總覽下方的「存檔備份與 DB 期限」卡會顯示
   DB 年齡、90 天期限剩餘天數與警告（剩 25 天黃色、剩 10 天紅色）。
   年齡預設用存檔/最早帳號建立時間估算；想精確計算，在 Render 環境變數加
   `DB_CREATED_AT=YYYY-MM-DD`（DB 建立日期，在 Render 後台該 DB 頁面可查）。
2. **每週自動備份**：`.github/workflows/backup.yml` 每週一凌晨 3 點（台灣時間）
   向伺服器下載完整存檔，存成 GitHub Actions artifact，保留 90 天。
   - 一次性設定：GitHub repo → Settings → Secrets and variables → Actions →
     新增 secret `ADMIN_TOKEN`（值 = Render 上設定的 GM token）。
   - 手動觸發：repo → Actions → Weekly Save Backup → Run workflow。
   - 下載備份：Actions → 該次執行 → Artifacts → aetheria-save-backup。
   - 備份含帳號密碼雜湊，**只存 artifact、絕不 commit 進 repo**。
3. **手動備份/還原**：GM 後台可下載完整存檔 JSON，也可上傳備份還原
   （需輸入 `RESTORE` 確認；還原前請先下載一份現況）。

## 到期前遷移（剩 25 天內完成）

選一條路：

- **升級 Render 付費 DB**：最簡單，資料原地保留，期限消失。
- **遷移到 Neon 等免費 PostgreSQL**：
  1. 在新服務建立 PostgreSQL，取得連線字串。
  2. GM 後台下載最新備份 JSON。
  3. Render 後台把 `DATABASE_URL` 改成新連線字串，重新部署（此時是空世界）。
  4. GM 後台上傳備份還原，確認角色資料回來。
  5. 把 `DB_CREATED_AT` 改成新 DB 建立日期（或刪除，改用估算）。

## 還原演練（建議每月一次）

本機啟動伺服器（`npm start`）→ 開 `/admin` → 上傳最新備份還原 →
確認帳號/角色數與線上一致。演練過的備份才是真的備份。
