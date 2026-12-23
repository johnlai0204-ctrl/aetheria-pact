import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-sync-")), "data.json");
const { createServer, __state, monsterPayload, SYNC_AOI_R } = await import("../server/server.mjs");
const server = createServer();
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.closeAllConnections?.(); server.close(); });

async function api(p, body, token){
  const r = await fetch(base + p, { method: body ? "POST" : "GET",
    headers: { "Content-Type":"application/json", ...(token ? { Authorization:"Bearer "+token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json() };
}
async function makeUser(u){
  await api("/api/register", { username:u, password:"secret1" });
  const { data } = await api("/api/login", { username:u, password:"secret1" });
  await api("/api/character", { name:u, cls:"knight" }, data.token);
  return data.token;
}
function collectStates(token, proto, ms = 700){
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(base.replace("http","ws") + `/ws?token=${token}` + (proto ? `&proto=${proto}` : ""));
    const states = [];
    const timer = setTimeout(() => reject(new Error("ws timeout")), 4000);
    ws.onmessage = e => { const m = JSON.parse(e.data);
      if (m.type === "state") states.push({ raw:e.data.length, m }); };
    ws.onerror = reject;
    setTimeout(() => { clearTimeout(timer); ws.close(); resolve(states); }, ms);
  });
}

test("monsterPayload omits default fields, far keeps only minimap dot", () => {
  const now = Date.now();
  const m = { id:"m1", name:"草原狐", level:5, icon:"🦊", boss:false, worldBoss:false,
    tower:false, region:null, temper:"coward", state:"patrol", face:1, moving:false,
    alertUntil:0, x:100.4, y:200.6, hp:150, max:150, flashUntil:0, stunUntil:0, atkAt:0 };
  const o = monsterPayload(m, now);
  for (const k of ["boss","worldBoss","tower","region","moving","alert","flashUntil","stunUntil","atkAt"])
    assert.ok(!(k in o), `${k} should be omitted`);
  assert.equal(o.name, "草原狐");
  assert.deepEqual(monsterPayload(m, now, true), { id:"m1", x:100, y:201 });
  const boss = monsterPayload({ ...m, boss:true, moving:true, flashUntil:now + 100 }, now);
  assert.equal(boss.boss, true);
  assert.equal(boss.moving, true);
  assert.equal(boss.flashUntil, now + 100);
  assert.ok(SYNC_AOI_R > 900, "AOI must exceed max auto-target range");
  // 畫面可視世界距離（含 170px 邊距）約 1303，AOI 必須更大，
  // 否則只有圓點資料的遠距怪會進主畫面繪製而崩掉整幀（簡易顯示模式）。
  assert.ok(SYNC_AOI_R >= 1350, "AOI must exceed visible world radius ~1303");
});

test("drawMonster survives nameless AOI dot monster", async () => {
  const { createRequire } = await import("node:module");
  const Art = createRequire(import.meta.url)("../src/art.js");
  const grad = { addColorStop() {} };
  const ctx = new Proxy({ canvas:{ width:960, height:600 } }, {
    get:(t,k) => k in t ? t[k]
      : (k === "createLinearGradient" || k === "createRadialGradient") ? () => grad : () => {},
    set:() => true });
  assert.doesNotThrow(() =>
    Art.drawMonster(ctx, { id:"m9", x:100, y:100 }, Date.now(), 480, { x:100, y:100 }, { quality:"high" }));
});

test("proto2 state is much smaller: AOI dots, slim others, slow fields on change only", async () => {
  const t1 = await makeUser("syncalice");
  const t2 = await makeUser("syncbob");
  // 兩人站地圖角落，確保多數怪物在 AOI 外
  for (const u of ["syncalice", "syncbob"]){
    const ch = __state.characters[u];
    ch.zone = 0; ch.x = 30; ch.y = 30;
  }
  const [p1, p2] = await Promise.all([collectStates(t1, 0), collectStates(t1, 2)]);
  assert.ok(p1.length >= 3 && p2.length >= 3, "should receive several states");
  const avg = a => a.reduce((s, x) => s + x.raw, 0) / a.length;
  assert.ok(avg(p2) < avg(p1) * 0.65,
    `proto2 ${Math.round(avg(p2))}B should be <65% of proto1 ${Math.round(avg(p1))}B`);

  const first = p2[0].m, later = p2[p2.length - 1].m;
  // 慢變欄位：第一份有，之後未變不重送；前端未讀欄位不送
  assert.ok(Array.isArray(first.lifeNodes) && first.event && first.worldBoss);
  assert.ok(!("lifeNodes" in later) && !("event" in later) && !("worldBoss" in later));
  assert.ok(!("world" in first) && !("party" in first) && !("region" in first));
  // AOI：遠距怪只有 id/x/y；近距怪靜態欄位只送一次，之後只送動態欄位（前端以 id 合併）
  const far = later.monsters.filter(m =>
    Math.hypot(m.x - 30, m.y - 30) > SYNC_AOI_R && !m.boss);
  assert.ok(far.length > 0, "corner position should have far monsters");
  for (const m of far) assert.deepEqual(Object.keys(m).sort(), ["id","x","y"]);
  assert.ok(first.monsters.some(m => m.name && m.icon && m.max), "first state sends static fields");
  const dynamic = later.monsters.filter(m => !m.name && m.hp != null);
  assert.ok(dynamic.length > 0, "later states should use dynamic-only monsters");
  for (const m of first.monsters.filter(m => m.boss)) assert.ok(m.name && m.hp != null);

  // 其他玩家精簡：不外送貨幣/經驗；自己完整
  const both = await collectStates(t2, 2);
  const last = both[both.length - 1].m;
  const me = last.players.find(p => p.name === "syncbob");
  const other = last.players.find(p => p.name === "syncalice");
  assert.ok(me && "gold" in me && "exp" in me, "self keeps full fields");
  if (other) for (const k of ["gold","diamond","seal","exp","potions","atk","def"])
    assert.ok(!(k in other), `other player should not expose ${k}`);
});

test("proto1 (old frontend) still gets full fields every tick", async () => {
  const t = await makeUser("synclegacy");
  const states = await collectStates(t, 0);
  const last = states[states.length - 1].m;
  assert.ok(Array.isArray(last.lifeNodes) && last.event && last.worldBoss);
  assert.ok(last.world && "party" in last);
  for (const m of last.monsters) assert.ok(m.name && m.icon, "legacy monsters stay complete");
});
