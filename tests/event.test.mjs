// v2.9 節慶活動系統：排程判定（台灣時間）、任務給幣、兌換防重、
// 登入禮包每日一次、GM 開關/排程/公告權限、跨年倒數＋全服禮包、舊存檔 migration。
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-event-")), "data.json");
process.env.ADMIN_TOKEN = "test-admin-token-123";
const { createServer, __state, __event, VERSION, EVENT_DEF, EVENT_TASKS, EVENT_SHOP } =
  await import("../server/server.mjs");
const server = createServer();
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { __event.clearClock(); server.closeAllConnections?.(); server.close(); });

const ADMIN = "test-admin-token-123";
async function api(p, body, token){
  const r = await fetch(base + p, { method: body ? "POST" : "GET",
    headers: { "Content-Type":"application/json", ...(token ? { Authorization:"Bearer "+token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status:r.status, data:await r.json().catch(()=>({})) };
}
async function admin(p, body, token = ADMIN){
  const r = await fetch(base + p, { method: body ? "POST" : "GET",
    headers: { "Content-Type":"application/json", ...(token ? { "X-Admin-Token":token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status:r.status, data:await r.json().catch(()=>({})) };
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
// 台北時間轉 UTC timestamp
const taipei = (y,mo,d,h=12,mi=0,sec=0) => Date.UTC(y,mo-1,d,h-8,mi,sec);

test("v2.9 default schedule: 2026-12-30 ~ 2027-01-03 Taipei, phases + grace", () => {
  assert.equal(VERSION, "8.35");
  assert.equal(EVENT_DEF.startAt, taipei(2026,12,30,0,0));
  assert.equal(EVENT_DEF.endAt, taipei(2027,1,3,23,59,59));
  assert.equal(EVENT_DEF.newYearAt, taipei(2027,1,1,0,0));
  assert.equal(__event.phase(taipei(2026,12,23)), "warmup"); // v8.20 暖身期
  assert.equal(__event.phase(taipei(2026,12,30,0,0)), "active");
  assert.equal(__event.phase(taipei(2027,1,3,23,59)), "active");
  assert.equal(__event.phase(taipei(2027,1,5)), "grace");   // 寬限期兌換
  assert.equal(__event.phase(taipei(2027,1,12)), "ended");  // 寬限 7 天後結束
  assert.equal(EVENT_TASKS.length, 10);
  assert.ok(EVENT_SHOP.some(x=>x.id==="title"&&x.unique));
  // 經濟上限：5 天每日 90+登入 20，累計 710（含跨年衝刺任務），跨年禮包 50 => 約 1310
  const daily = EVENT_TASKS.filter(t=>t.scope==="daily").reduce((a,t)=>a+t.coins,0);
  const total = EVENT_TASKS.filter(t=>t.scope==="total").reduce((a,t)=>a+t.coins,0);
  assert.equal(daily, 90); assert.equal(total, 710);
  assert.ok(daily*5 + 20*5 + total + 50 <= 1400);
});

test("GM event control requires token; toggle + schedule + announce + audit", async () => {
  assert.equal((await admin("/api/admin/event", null, null)).status, 401);
  assert.equal((await admin("/api/admin/event", null, "wrong-token-999")).status, 401);
  assert.equal((await admin("/api/admin/event", { enabled:true }, null)).status, 401);
  const got = await admin("/api/admin/event");
  assert.equal(got.status, 200);
  assert.equal(got.data.event.name, "蒼穹跨年祭");
  assert.equal(got.data.event.enabled, true);
  // 不合法排程拒絕
  assert.equal((await admin("/api/admin/event",
    { startAt:2000, endAt:1000 })).status, 400);
  // 停用 -> phase disabled；再啟用恢復
  __event.setClock(taipei(2026,12,30,12,0));
  assert.equal((await admin("/api/admin/event", { enabled:false })).status, 200);
  assert.equal(__event.phase(), "disabled");
  assert.equal((await admin("/api/admin/event", { enabled:true })).status, 200);
  assert.equal(__event.phase(), "active");
  const ann = await admin("/api/admin/event/announce", { text:"今晚一起跨年放煙火" });
  assert.equal(ann.status, 200);
  assert.equal((await admin("/api/admin/event/announce", { text:"  " })).status, 400);
  const audit = await admin("/api/admin/audit");
  assert.ok(audit.data.audit.some(a=>a.action==="event"));
  assert.ok(audit.data.audit.some(a=>a.action==="event-announce"));
});

test("login gift daily once (Taipei date), task progress via home visit, claim anti-repeat", async () => {
  __event.setClock(taipei(2026,12,30,12,0));
  const alice = await makeUser("evalice");
  await makeUser("evbob", "ranger");
  const me0 = await api("/api/me", null, alice);
  assert.equal(me0.data.event.phase, "active");
  assert.equal(me0.data.event.loginReady, true);
  assert.equal(me0.data.event.coins, 0);
  const gift = await api("/api/event/login-gift", {}, alice);
  assert.equal(gift.status, 200);
  assert.equal(__state.characters.evalice.event.coins, 20);
  assert.equal((await api("/api/event/login-gift", {}, alice)).status, 400); // 每日一次
  // 拜訪家園推進活動任務（每日+累計）
  const visit = await api("/api/home/visit?name=evbob", null, alice);
  assert.equal(visit.status, 200);
  const ch = __state.characters.evalice;
  assert.equal(ch.event.dailyProgress["d-visit1"], 1);
  assert.equal(ch.event.progress["t-visit5"], 1);
  // 模擬其他任務進度達標後領取
  ch.event.dailyProgress["d-kill30"] = 30;
  ch.event.progress["t-kill300"] = 300;
  const claim = await api("/api/event/claim", {}, alice);
  assert.equal(claim.status, 200);
  assert.deepEqual(claim.data.claimed.sort(), ["d-kill30","d-visit1","t-kill300"]);
  assert.equal(claim.data.coins, 30 + 15 + 120);
  assert.equal(ch.event.coins, 20 + 165);
  assert.equal((await api("/api/event/claim", {}, alice)).status, 400); // 防重領
  // 隔日（台北）登入禮包可再領、每日任務重置
  __event.setClock(taipei(2026,12,31,0,30));
  assert.equal((await api("/api/event/login-gift", {}, alice)).status, 200);
  const me1 = await api("/api/me", null, alice);
  assert.equal(me1.data.event.tasks.find(t=>t.id==="d-visit1").progress, 0);
  assert.equal(me1.data.event.tasks.find(t=>t.id==="t-visit5").progress, 1); // 累計保留
});

test("exchange: unique limited items anti-repeat, repeatables, firework broadcast", async () => {
  __event.setClock(taipei(2026,12,31,12,0));
  const token = await api("/api/login", { username:"evalice", password:"secret1" })
    .then(r => r.data.token);
  const ch = __state.characters.evalice;
  ch.event.coins = 2000; // 測試兌換邏輯（產出平衡已於排程測試驗證）
  assert.equal((await api("/api/event/exchange", { itemId:"nope" }, token)).status, 400);
  const title = await api("/api/event/exchange", { itemId:"title" }, token);
  assert.equal(title.status, 200);
  assert.equal(ch.title, "newyear2027");
  assert.equal((await api("/api/event/exchange", { itemId:"title" }, token)).status, 400);
  assert.equal((await api("/api/event/exchange", { itemId:"palette" }, token)).status, 200);
  assert.ok(ch.palettes.includes("starlight") && ch.palette === "starlight");
  assert.equal((await api("/api/event/exchange", { itemId:"palette" }, token)).status, 400);
  assert.equal((await api("/api/event/exchange", { itemId:"furniture" }, token)).status, 200);
  assert.ok(ch.home.furniture.some(f=>f.fid==="newyear-arch"));
  assert.equal((await api("/api/event/exchange", { itemId:"furniture" }, token)).status, 400);
  // 限定品不能用金幣買（色票/家具商店擋下）
  const carol = await makeUser("evcarol", "warlock");
  assert.equal((await api("/api/palette", { palette:"starlight" }, carol)).status, 400);
  assert.equal((await api("/api/home/buy-furniture", { fid:"newyear-arch" }, carol)).status, 400);
  // 煙火兌換＋施放廣播（同地圖可見）
  assert.equal((await api("/api/event/exchange", { itemId:"firework" }, token)).status, 200);
  assert.equal(ch.event.fireworks, 3);
  const { ws, msgs } = await connectWs(token);
  const fw = await api("/api/event/firework", {}, token);
  assert.equal(fw.status, 200);
  assert.equal(ch.event.fireworks, 2);
  await wait(300);
  assert.ok(msgs.some(m=>m.kind==="firework" && m.from==="evalice"));
  assert.equal((await api("/api/event/firework", {}, token)).status, 400); // 冷卻
  ws.close();
  // 星火幣不足拒絕
  ch.event.coins = 10;
  assert.equal((await api("/api/event/exchange", { itemId:"egg" }, token)).status, 400);
});

test("grace period: exchange allowed, tasks/login closed; after grace all closed", async () => {
  const token = await api("/api/login", { username:"evalice", password:"secret1" })
    .then(r => r.data.token);
  const ch = __state.characters.evalice;
  ch.event.coins = 500;
  __event.setClock(taipei(2027,1,5,12,0)); // 寬限期
  assert.equal(__event.phase(), "grace");
  assert.equal((await api("/api/event/claim", {}, token)).status, 400);
  assert.equal((await api("/api/event/login-gift", {}, token)).status, 400);
  const eggsBefore = ch.petEggs;
  assert.equal((await api("/api/event/exchange", { itemId:"egg" }, token)).status, 200);
  assert.equal(ch.petEggs, eggsBefore + 1);
  __event.setClock(taipei(2027,1,12,12,0)); // 寬限結束
  assert.equal(__event.phase(), "ended");
  assert.equal((await api("/api/event/exchange", { itemId:"egg" }, token)).status, 400);
  assert.equal((await api("/api/event/firework", {}, token)).status, 400);
});

test("new year countdown broadcast + all-server gift once (injectable clock)", async () => {
  const token = await api("/api/login", { username:"evalice", password:"secret1" })
    .then(r => r.data.token);
  const ch = __state.characters.evalice;
  __state.event.countdownFired = [];
  __state.event.newYearGiftFired = false;
  __state.event.phaseSeen = "active";
  const { ws, msgs } = await connectWs(token);
  // 23:59:00 台北：倒數 60 秒廣播
  __event.setClock(EVENT_DEF.newYearAt - 60000);
  __event.tick(EVENT_DEF.newYearAt - 60000);
  await wait(300);
  assert.ok(msgs.some(m=>m.kind==="countdown" && m.seconds===60));
  // 0:00：煙火＋全服禮包，只發一次
  const coinsBefore = ch.event.coins, diaBefore = ch.diamond;
  __event.setClock(EVENT_DEF.newYearAt);
  __event.tick(EVENT_DEF.newYearAt);
  await wait(300);
  assert.ok(msgs.some(m=>m.kind==="firework" && m.allMaps));
  assert.equal(ch.event.coins, coinsBefore + 50);
  assert.equal(ch.diamond, diaBefore + 10);
  __event.tick(EVENT_DEF.newYearAt + 60000);
  assert.equal(ch.event.coins, coinsBefore + 50); // 不重發
  ws.close();
});

test("old save migration: event fields filled, progress kept", async () => {
  __event.setClock(taipei(2026,12,30,12,0));
  const token = await makeUser("evold", "monarch");
  const ch = __state.characters.evold;
  ch.level = 33; ch.gold = 8888;
  delete ch.event; // 模擬 v2.8 舊存檔
  const me = await api("/api/me", null, token);
  assert.equal(me.data.character.level, 33);
  assert.equal(me.data.character.gold, 8888);
  assert.equal(me.data.event.coins, 0);
  assert.equal(me.data.event.tasks.length, 10);
  assert.equal(me.data.event.shop.length, 10);
  assert.equal(me.data.version, "8.35");
  // 壞資料清理
  ch.event = { coins:-5, exchanged:["title","bogus"], claimed:["bogus"] };
  const me2 = await api("/api/me", null, token);
  assert.equal(me2.data.event.coins, 0);
  assert.deepEqual(me2.data.character.event.exchanged, ["title"]);
  assert.deepEqual(me2.data.character.event.claimed, []);
  __event.clearClock();
});
