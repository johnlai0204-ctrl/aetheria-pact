// v3.4 體驗包：簽章 session（跨重啟有效/可撤銷）、喚醒畫面、自動登入、部署設定
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-session-")), "data.json");
process.env.ADMIN_TOKEN = "test-admin-token-123";
process.env.SESSION_SECRET = "test-session-secret";
const { createServer, __state, signSession, verifySession, SESSION_TTL_MS, VERSION } =
  await import("../server/server.mjs");
const server = createServer();
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.closeAllConnections?.(); server.close(); });

async function api(p, body, token, admin){
  const r = await fetch(base + p, { method: body ? "POST" : "GET",
    headers: { "Content-Type":"application/json",
      ...(token ? { Authorization:"Bearer "+token } : {}),
      ...(admin ? { "X-Admin-Token":process.env.ADMIN_TOKEN } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json() };
}

test("v3.4 signed session: verify, tamper, expiry", async () => {
  assert.equal(VERSION, "3.5");
  await api("/api/register", { username:"sessalice", password:"secret1" });
  const { data } = await api("/api/login", { username:"sessalice", password:"secret1" });
  assert.match(data.token, /^v1\./, "login returns signed token");
  assert.equal(verifySession(data.token), "sessalice");
  // 竄改 payload 或簽名都失效
  const [v, payload, sig] = data.token.split(".");
  assert.equal(verifySession(`${v}.${payload}x.${sig}`), null);
  assert.equal(verifySession(`${v}.${payload}.${sig}x`), null);
  assert.equal(verifySession("not-a-token"), null);
  assert.equal(verifySession(null), null);
  // 過期失效（30 天）
  assert.equal(verifySession(data.token, Date.now() + SESSION_TTL_MS + 1000), null);
  assert.equal(verifySession(data.token, Date.now() + SESSION_TTL_MS - 60000), "sessalice");
  // 同一 token 不靠伺服器記憶體：重新簽發等價、/api/me 可用
  await api("/api/character", { name:"sessalice", cls:"knight" }, data.token);
  const me = await api("/api/me", null, data.token);
  assert.equal(me.status, 200);
  assert.equal(me.data.version, "3.5");
});

test("GM kick and ban revoke sessions (epoch)", async () => {
  await api("/api/register", { username:"sessbob", password:"secret1" });
  const login = await api("/api/login", { username:"sessbob", password:"secret1" });
  await api("/api/character", { name:"sessbob", cls:"ranger" }, login.data.token);
  assert.equal(verifySession(login.data.token), "sessbob");
  const kick = await api("/api/admin/kick", { name:"sessbob" }, null, true);
  assert.equal(kick.status, 200);
  assert.equal(verifySession(login.data.token), null, "kick revokes auto-login token");
  assert.equal((await api("/api/me", null, login.data.token)).status, 401);
  // 重新登入拿到新 epoch 的 token 可用；封號後再撤銷
  const login2 = await api("/api/login", { username:"sessbob", password:"secret1" });
  assert.equal(verifySession(login2.data.token), "sessbob");
  await api("/api/admin/ban", { name:"sessbob", banned:true, reason:"test" }, null, true);
  assert.equal(verifySession(login2.data.token), null, "ban revokes sessions");
  await api("/api/admin/ban", { name:"sessbob", banned:false }, null, true);
});

test("frontend wake overlay + auto-login wiring", () => {
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(online, /id="wake-overlay"/);
  assert.match(online, /async function wakeServer\(\)/);
  assert.match(online, /伺服器喚醒中/);
  assert.match(online, /fetch\(base\+"\/health"/);
  assert.match(online, /localStorage\.setItem\("aetheria-token",token\)/);
  assert.match(online, /async function autoLogin\(\)/);
  assert.match(online, /autoLogin\(\); \/\/ v3\.4/);
  assert.match(online, /id="btn-logout"/);
  assert.match(css, /#wake-overlay\{/);
});

test("manifest relative paths + Pages workflow test gate, frontend only", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.scope, ".");
  assert.equal(manifest.start_url, ".");
  for (const ic of manifest.icons) assert.ok(!ic.src.startsWith("/"), "icon src relative");
  const wf = fs.readFileSync(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");
  assert.match(wf, /run: npm test/);
  assert.match(wf, /needs: test/);
  assert.match(wf, /path: "dist"/);
  assert.ok(!wf.includes('path: "."'), "must not upload whole repo");
  // 根目錄入口直接進多人版，單機版保留在 single.html
  const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(index, /location\.replace\("online\.html"/);
  assert.match(index, /href="single\.html"/);
  const single = fs.readFileSync(new URL("../single.html", import.meta.url), "utf8");
  assert.match(single, /單機測試版 v3\.5/);
  assert.match(wf, /single\.html/);
  const render = fs.readFileSync(new URL("../render.yaml", import.meta.url), "utf8");
  assert.match(render, /SESSION_SECRET/);
  assert.match(render, /generateValue: true/);
});

test("v3.5 client error reporting: auth, dedupe, GM overview", async () => {
  const anon = await api("/api/client-error", { kind:"draw", message:"boom" });
  assert.equal(anon.status, 401, "anonymous reports rejected");
  const login = await api("/api/login", { username:"sessalice", password:"secret1" });
  const r1 = await api("/api/client-error",
    { kind:"draw", message:"m.name is not iterable", version:"3.5", zone:"蛙沼澤" }, login.data.token);
  assert.equal(r1.status, 200); assert.equal(r1.data.deduped, false);
  const r2 = await api("/api/client-error",
    { kind:"draw", message:"m.name is not iterable", version:"3.5", zone:"蛙沼澤" }, login.data.token);
  assert.equal(r2.data.deduped, true, "same message within 60s deduped");
  const ov = await api("/api/admin/overview", null, null, true);
  assert.ok(ov.data.clientErrors24h >= 1);
  assert.equal(ov.data.clientErrors[0].message, "m.name is not iterable");
  assert.equal(ov.data.clientErrors[0].user, "sessalice");
  const admin = fs.readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(admin, /前端錯誤回報/);
  assert.match(admin, /clientErrors24h/);
});

test("v3.5 frontend: version banner, reconnect overlay, adaptive quality", () => {
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(online, /const CLIENT_VERSION="3\.5"/);
  assert.match(online, /function checkVersion\(serverVersion\)/);
  assert.match(online, /id="version-banner"/);
  assert.match(online, /reportClientError\("draw"/);
  assert.match(online, /addEventListener\("unhandledrejection"/);
  assert.match(online, /id="reconnect-overlay"/);
  assert.match(online, /重新連線成功/);
  assert.match(online, /_autoCap/);
  assert.match(online, /document\.hidden/);
  assert.match(css, /#version-banner\{/);
  assert.match(css, /#reconnect-overlay\{/);
});
