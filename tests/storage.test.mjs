import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createStorage, sslOption, SQL_CREATE, SQL_SELECT, SQL_UPSERT } from "../server/storage.mjs";

const tmpFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-store-")), "data.json");
const quiet = { log: () => {}, logError: () => {} };

// 假 pg Pool：記錄 SQL、模擬 game_state 單列
function fakePool(initial = null) {
  const db = { row: initial, queries: [], failNext: 0 };
  const pool = {
    async query(sql, params) {
      db.queries.push({ sql, params });
      if (db.failNext > 0) { db.failNext--; throw new Error("模擬 DB 斷線"); }
      if (sql === SQL_CREATE) return { rows: [] };
      if (sql === SQL_SELECT) return { rows: db.row ? [{ state: db.row }] : [] };
      if (sql === SQL_UPSERT) { db.row = JSON.parse(params[0]); return { rows: [] }; }
      throw new Error("未知 SQL: " + sql);
    },
    async end() {},
  };
  return { db, poolFactory: async () => pool };
}

test("json mode: load empty, save+flush, reload roundtrip", async () => {
  const dataFile = tmpFile();
  const s = createStorage({ databaseUrl: "", dataFile, debounceMs: 10, ...quiet });
  assert.equal(s.kind, "json");
  assert.equal(await s.load(), null);
  const state = { accounts: { a: 1 }, characters: {} };
  s.scheduleSave(() => state);
  await s.flush();
  const s2 = createStorage({ databaseUrl: "", dataFile, ...quiet });
  assert.deepEqual(await s2.load(), state);
  await s.close(); await s2.close();
});

test("postgres mode: create table, load existing, upsert on flush", async () => {
  const { db, poolFactory } = fakePool({ accounts: { john: {} }, characters: {} });
  const s = createStorage({ databaseUrl: "postgres://u:p@dpg-xxx-a/db", dataFile: tmpFile(), poolFactory, debounceMs: 10, ...quiet });
  assert.equal(s.kind, "postgres");
  const loaded = await s.load();
  assert.deepEqual(loaded.accounts, { john: {} });
  assert.equal(db.queries[0].sql, SQL_CREATE);
  assert.equal(db.queries[1].sql, SQL_SELECT);
  loaded.characters.john = { level: 5 };
  s.scheduleSave(() => loaded);
  await s.flush();
  assert.equal(db.row.characters.john.level, 5);
  assert.ok(db.queries.some(q => q.sql === SQL_UPSERT));
  await s.close();
});

test("postgres mode: empty DB seeds from local data.json", async () => {
  const dataFile = tmpFile();
  fs.writeFileSync(dataFile, JSON.stringify({ accounts: { seed: 1 } }));
  const { db, poolFactory } = fakePool(null);
  const s = createStorage({ databaseUrl: "postgres://u:p@dpg-xxx-a/db", dataFile, poolFactory, ...quiet });
  const loaded = await s.load();
  assert.deepEqual(loaded.accounts, { seed: 1 });
  assert.deepEqual(db.row.accounts, { seed: 1 }); // 已寫入 DB
  await s.close();
});

test("debounce: many scheduleSave coalesce into one write", async () => {
  const { db, poolFactory } = fakePool({});
  const s = createStorage({ databaseUrl: "postgres://u:p@dpg-xxx-a/db", dataFile: tmpFile(), poolFactory, debounceMs: 30, ...quiet });
  await s.load();
  const state = { n: 0 };
  for (let i = 0; i < 20; i++) { state.n = i; s.scheduleSave(() => state); }
  await new Promise(r => setTimeout(r, 90));
  const upserts = db.queries.filter(q => q.sql === SQL_UPSERT);
  assert.equal(upserts.length, 1);
  assert.equal(db.row.n, 19);
  await s.close();
});

test("write failure: no crash, stays dirty, retry succeeds", async () => {
  const { db, poolFactory } = fakePool({});
  const s = createStorage({ databaseUrl: "postgres://u:p@dpg-xxx-a/db", dataFile: tmpFile(), poolFactory, debounceMs: 10, ...quiet });
  await s.load();
  db.failNext = 1;
  s.scheduleSave(() => ({ ok: true }));
  assert.equal(await s.flush(), false);   // 失敗不 throw
  assert.equal(s.dirty, true);            // 變更保留待重試
  assert.equal(await s.flush(), true);    // 手動/排程重試成功
  assert.deepEqual(db.row, { ok: true });
  await s.close();
});

test("sslOption: internal/local no ssl, external render host ssl", () => {
  assert.equal(sslOption("postgres://u:p@dpg-abc123-a/db"), false);
  assert.equal(sslOption("postgres://u:p@localhost:5432/db"), false);
  assert.deepEqual(sslOption("postgres://u:p@dpg-abc123-a.oregon-postgres.render.com/db"), { rejectUnauthorized: false });
  assert.equal(sslOption("postgres://u:p@host.example.com/db?sslmode=disable"), false);
});

test("server without DATABASE_URL: health reports storage=json", async () => {
  delete process.env.DATABASE_URL;
  process.env.DATA_FILE = tmpFile();
  const { createServer } = await import("../server/server.mjs");
  const server = createServer();
  await new Promise(r => server.listen(0, r));
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/health`);
    const data = await r.json();
    assert.equal(data.ok, true);
    assert.equal(data.storage, "json");
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
});
