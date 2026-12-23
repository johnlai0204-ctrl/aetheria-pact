// 存檔持久化：有 DATABASE_URL 用 PostgreSQL（整份狀態 JSONB 單列），
// 沒有就用本機 JSON 檔（開發行為不變）。寫入 debounce 合併、失敗重試、不 crash。
import fs from "node:fs";

export const SQL_CREATE =
  "CREATE TABLE IF NOT EXISTS game_state (id INTEGER PRIMARY KEY, state JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())";
export const SQL_SELECT = "SELECT state FROM game_state WHERE id = 1";
export const SQL_UPSERT =
  "INSERT INTO game_state (id, state, updated_at) VALUES (1, $1::jsonb, now()) " +
  "ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()";

// Render 內部連線（host 無網域）不需 SSL；外部連線（*.render.com 等）需要。
export function sslOption(databaseUrl) {
  try {
    const u = new URL(databaseUrl);
    if (u.searchParams.get("sslmode") === "disable") return false;
    const host = u.hostname;
    if (host === "localhost" || host === "127.0.0.1" || !host.includes(".")) return false;
    return { rejectUnauthorized: false };
  } catch { return false; }
}

export function createStorage(opts = {}) {
  const databaseUrl = opts.databaseUrl ?? process.env.DATABASE_URL ?? "";
  const dataFile = opts.dataFile;
  const kind = databaseUrl ? "postgres" : "json";
  const debounceMs = opts.debounceMs ?? (kind === "postgres" ? 3000 : 250);
  const log = opts.log ?? console.log;
  const logError = opts.logError ?? console.error;

  let pool = null;          // pg Pool（postgres 模式，lazy 建立）
  let getState = null;      // () => state，由 scheduleSave 傳入最新參照
  let dirty = false;
  let timer = null;
  let writing = null;       // 進行中的寫入 Promise
  let retryMs = 5000;

  async function getPool() {
    if (pool) return pool;
    if (opts.poolFactory) { pool = await opts.poolFactory(databaseUrl); return pool; }
    const { default: pg } = await import("pg");
    pool = new pg.Pool({
      connectionString: databaseUrl,
      ssl: sslOption(databaseUrl),
      max: 3,
      connectionTimeoutMillis: 10000,
    });
    pool.on("error", e => logError("⚠️ PostgreSQL 連線池錯誤（不中斷遊戲）：", e.message));
    return pool;
  }

  function loadJsonFile() {
    try { return JSON.parse(fs.readFileSync(dataFile, "utf8")); } catch { return null; }
  }

  // 回傳已存狀態物件或 null（全新世界）。Postgres 連不上會 throw，由呼叫端決定重試/退出。
  async function load() {
    if (kind === "json") return loadJsonFile();
    const p = await getPool();
    await p.query(SQL_CREATE);
    const { rows } = await p.query(SQL_SELECT);
    if (rows.length && rows[0].state) {
      log("💾 存檔模式：PostgreSQL（已讀取既有世界狀態）");
      return rows[0].state;
    }
    // DB 是空的：若本機有舊 data.json，拿它當種子匯入，避免切換時丟世界。
    const seed = dataFile ? loadJsonFile() : null;
    log(seed
      ? "💾 存檔模式：PostgreSQL（資料庫為空，將以本機 data.json 匯入）"
      : "💾 存檔模式：PostgreSQL（全新世界）");
    if (seed) { dirty = true; getState = () => seed; await flush(); }
    return seed;
  }

  async function writeOnce() {
    const snapshot = JSON.stringify(getState());
    if (kind === "json") {
      const tmp = dataFile + ".tmp";
      fs.writeFileSync(tmp, snapshot);
      fs.renameSync(tmp, dataFile);
    } else {
      const p = await getPool();
      await p.query(SQL_UPSERT, [snapshot]);
    }
  }

  // 立刻寫入（若有未存變更）。失敗不 throw：保留 dirty 並排程重試。
  async function flush() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (writing) { await writing; if (dirty) return flush(); return true; }
    if (!dirty || !getState) return true;
    dirty = false;
    writing = (async () => {
      try {
        await writeOnce();
        retryMs = 5000;
        return true;
      } catch (e) {
        dirty = true;
        logError(`⚠️ 存檔寫入失敗（${kind}），${Math.round(retryMs / 1000)} 秒後重試：`, e.message);
        timer = setTimeout(() => { timer = null; flush(); }, retryMs);
        timer.unref?.();
        retryMs = Math.min(retryMs * 2, 30000);
        return false;
      } finally { writing = null; }
    })();
    const ok = await writing;
    if (ok && dirty) return flush(); // 寫入期間又有新變更
    return ok;
  }

  // 遊戲邏輯呼叫：標記變更，debounce 後合併寫入，不每個 tick 打 DB。
  function scheduleSave(stateFn) {
    getState = stateFn;
    dirty = true;
    if (timer || writing) return;
    timer = setTimeout(() => { timer = null; flush(); }, debounceMs);
    timer.unref?.();
  }

  async function close() {
    await flush();
    if (pool) { try { await pool.end(); } catch {} pool = null; }
  }

  return { kind, load, scheduleSave, flush, close, get dirty() { return dirty; } };
}
