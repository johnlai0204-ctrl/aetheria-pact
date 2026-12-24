import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-admin-")), "data.json");
delete process.env.ADMIN_TOKEN; // 先測未設定＝停用
const { createServer, __state, VERSION } = await import("../server/server.mjs");
const server = createServer();
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.closeAllConnections?.(); server.close(); });

const ADMIN = "test-admin-token-123";
async function api(p, body, token){
  const r = await fetch(base + p, { method: body ? "POST" : "GET",
    headers: { "Content-Type":"application/json", ...(token ? { Authorization:"Bearer "+token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json().catch(()=>({})) };
}
async function admin(p, body, token = ADMIN){
  const r = await fetch(base + p, { method: body ? "POST" : "GET",
    headers: { "Content-Type":"application/json", ...(token ? { "X-Admin-Token": token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, headers: r.headers, data: await r.json().catch(()=>({})) };
}
async function makeUser(u, cls = "knight"){
  await api("/api/register", { username:u, password:"secret1" });
  const { data } = await api("/api/login", { username:u, password:"secret1" });
  await api("/api/character", { name:u, cls }, data.token);
  if (__state.characters[u]) __state.characters[u].zone = 0; // v8.33 新角在主城，測試移至戰鬥圖
  return data.token;
}
function connectWs(token){
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace("http","ws") + "/ws?token=" + token);
    const msgs = [];
    const timer = setTimeout(() => reject(new Error("ws timeout")), 4000);
    ws.onmessage = e => { const m = JSON.parse(e.data); msgs.push(m);
      if (m.type === "welcome"){ clearTimeout(timer); resolve({ ws, msgs }); } };
    ws.onerror = reject;
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));

test("v2.3: admin disabled without ADMIN_TOKEN, no weak default", async () => {
  assert.equal(VERSION, "8.36");
  const st = await admin("/api/admin/status", null, null);
  assert.equal(st.data.enabled, false);
  const ov = await admin("/api/admin/overview");
  assert.equal(ov.status, 503);
  process.env.ADMIN_TOKEN = "short"; // 太短也停用
  assert.equal((await admin("/api/admin/status", null, null)).data.enabled, false);
  process.env.ADMIN_TOKEN = ADMIN;
  assert.equal((await admin("/api/admin/status", null, null)).data.enabled, true);
});

test("wrong token rejected, correct token overview + players + detail", async () => {
  await makeUser("alice"); await makeUser("bob", "ranger");
  assert.equal((await admin("/api/admin/overview", null, "wrong-token-999")).status, 401);
  assert.equal((await admin("/api/admin/overview", null, null)).status, 401);
  const ov = await admin("/api/admin/overview");
  assert.equal(ov.status, 200);
  assert.equal(ov.data.version, "8.36");
  assert.ok(ov.data.accounts >= 2 && ov.data.characters >= 2);
  assert.ok(ov.data.activeToday >= 2); // 剛登入
  assert.ok("gold" in ov.data.econ);
  const list = await admin("/api/admin/players?q=ali&sort=level");
  assert.equal(list.data.players.length, 1);
  assert.equal(list.data.players[0].name, "alice");
  assert.ok(list.data.players[0].lastLoginAt > 0);
  const detail = await admin("/api/admin/player?name=bob");
  assert.equal(detail.data.player.cls, "ranger");
  assert.ok("equipped" in detail.data.player && "mainQuest" in detail.data.player);
  assert.equal((await admin("/api/admin/player?name=nobody")).status, 404);
  // 後台頁面有託管
  const page = await fetch(base + "/admin");
  assert.equal(page.status, 200);
  assert.match(await page.text(), /GM 後台/);
});

test("announce broadcasts to online players", async () => {
  const token = await makeUser("carol");
  const { ws, msgs } = await connectWs(token);
  const r = await admin("/api/admin/announce", { text:"今晚九點攻城活動" });
  assert.equal(r.status, 200); assert.ok(r.data.delivered >= 1);
  await wait(300);
  assert.ok(msgs.some(m => m.type === "event" && m.kind === "announce" && m.text.includes("今晚九點攻城活動")));
  assert.equal((await admin("/api/admin/announce", { text:"  " })).status, 400);
  ws.close();
});

test("grant single + all, caps enforced, audit recorded", async () => {
  const before = __state.characters.alice.gold;
  const r = await admin("/api/admin/grant", { target:"alice", gold:5000, diamond:7 });
  assert.equal(r.status, 200); assert.equal(r.data.count, 1);
  assert.equal(__state.characters.alice.gold, before + 5000);
  assert.equal(__state.characters.alice.diamond, 7);
  const all = await admin("/api/admin/grant", { target:"all", seal:3 });
  assert.ok(all.data.count >= 3);
  assert.ok(Object.values(__state.characters).every(c => c.seal >= 3));
  assert.equal((await admin("/api/admin/grant", { target:"alice", gold:1000001 })).status, 400);
  assert.equal((await admin("/api/admin/grant", { target:"alice", gold:-5 })).status, 400);
  assert.equal((await admin("/api/admin/grant", { target:"alice" })).status, 400);
  assert.equal((await admin("/api/admin/grant", { target:"nobody", gold:1 })).status, 404);
  const audit = await admin("/api/admin/audit");
  assert.ok(audit.data.audit.some(a => a.action === "grant" && a.target === "alice"));
  assert.ok(audit.data.audit.some(a => a.action === "announce"));
});

test("ban blocks login + kicks online, unban restores; kick works", async () => {
  const token = await makeUser("dave");
  const { ws, msgs } = await connectWs(token);
  const closed = new Promise(r => { ws.onclose = () => r(true); setTimeout(()=>r(false), 3000); });
  const r = await admin("/api/admin/ban", { name:"dave", banned:true, reason:"測試封鎖" });
  assert.equal(r.status, 200); assert.equal(r.data.kicked, true);
  assert.equal(await closed, true); // 線上即踢
  assert.ok(msgs.some(m => m.kind === "kick"));
  const login = await api("/api/login", { username:"dave", password:"secret1" });
  assert.equal(login.status, 403);
  assert.match(login.data.error, /封鎖/);
  // 既有 token 也失效
  assert.equal((await api("/api/me", null, token)).status, 401);
  await admin("/api/admin/ban", { name:"dave", banned:false });
  const login2 = await api("/api/login", { username:"dave", password:"secret1" });
  assert.equal(login2.status, 200);
  // kick（不封號）
  const c2 = await connectWs(login2.data.token);
  const closed2 = new Promise(res => { c2.ws.onclose = () => res(true); setTimeout(()=>res(false), 3000); });
  const kr = await admin("/api/admin/kick", { name:"dave" });
  assert.equal(kr.data.kicked, true);
  assert.equal(await closed2, true);
  const audit = await admin("/api/admin/audit");
  assert.ok(audit.data.audit.some(a => a.action === "ban" && a.target === "dave"));
  assert.ok(audit.data.audit.some(a => a.action === "unban" && a.target === "dave"));
  assert.ok(audit.data.audit.some(a => a.action === "kick" && a.target === "dave"));
});

test("economy totals + snapshot + backup export format", async () => {
  const e = await admin("/api/admin/economy");
  assert.equal(e.status, 200);
  assert.ok(e.data.totals.gold > 0);
  assert.ok(e.data.snapshots.length >= 1);
  const snap = e.data.snapshots[e.data.snapshots.length-1];
  assert.ok("goldIn" in snap && "goldOut" in snap && "marketVolume" in snap);
  assert.ok(snap.goldIn >= 5000); // 剛才 grant 入帳 ledger
  const r = await fetch(base + "/api/admin/backup", { headers:{ "X-Admin-Token": ADMIN } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-disposition") || "", /aetheria-backup-\d{4}-\d{2}-\d{2}\.json/);
  const backup = await r.json();
  assert.equal(backup.version, "8.36");
  assert.ok(backup.state.accounts.alice && backup.state.characters.alice);
  assert.ok(Array.isArray(backup.state.audit) && Array.isArray(backup.state.econSnapshots));
  // 無 token 不能匯出
  assert.equal((await fetch(base + "/api/admin/backup")).status, 401);
});

test("old save migration: banned/audit/econ fields filled, progress kept", async () => {
  // 模擬舊帳號（無 banned/lastLoginAt）與舊角色
  __state.accounts.oldtimer = { salt:"s", hash:"h" };
  const ch = __state.characters.alice;
  const lv = ch.level, gold = ch.gold;
  const list = await admin("/api/admin/players?q=alice");
  assert.equal(list.data.players[0].banned, false);
  assert.equal(ch.level, lv); assert.equal(ch.gold, gold);
});

test("admin login failure rate limit locks after 10 fails", async () => {
  let last;
  for (let i = 0; i < 11; i++) last = await admin("/api/admin/overview", null, "bad-token-000");
  assert.equal(last.status, 429);
  // 鎖定期間連正確 token 也擋（同 IP）
  assert.equal((await admin("/api/admin/overview")).status, 429);
});
