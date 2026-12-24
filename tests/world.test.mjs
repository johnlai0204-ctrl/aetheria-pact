import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-world-")), "data.json");
const { createServer, __state, VERSION, WORLD, regionAt, isSafeZone, spawnPoint,
  monsterActive, LIFE_NODES } = await import("../server/server.mjs");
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
const wait = ms => new Promise(r => setTimeout(r, ms));

test("v2.7 world config: 5x area, regions, safe zone, life nodes in bounds", () => {
  assert.equal(VERSION, "8.36");
  assert.ok((WORLD.W*WORLD.H)/(960*600) > 4.8);
  assert.equal(regionAt(WORLD.SAFE.x, WORLD.SAFE.y).id, "safe");
  assert.equal(regionAt(600, 800).id, "training");
  assert.equal(regionAt(2600, 900).id, "elite");
  assert.equal(regionAt(WORLD.BOSS.x, WORLD.BOSS.y).id, "boss");
  for (const nodes of LIFE_NODES) for (const n of nodes){
    assert.ok(n.x > 0 && n.x < WORLD.W && n.y > 0 && n.y < WORLD.H);
    assert.ok(!isSafeZone(n.x, n.y));
  }
  for (const region of ["training","elite","boss"])
    for (let i=0;i<30;i++){ const p = spawnPoint(region);
      assert.ok(!isSafeZone(p.x,p.y));
      if (region==="elite") assert.ok(p.x >= 2320);
      if (region==="boss") assert.ok(p.y <= 688);
    }
});

test("region activation: far monsters inactive, near active", () => {
  const m = { x:200, y:200 };
  assert.equal(monsterActive(m, [{x:1900,y:1200}]), false);
  assert.equal(monsterActive(m, [{x:500,y:500}]), true);
  assert.equal(monsterActive(m, []), false);
});

test("old save migration: legacy coords -> village safe zone, progress kept", async () => {
  await api("/api/register", { username:"oldie", password:"secret1" });
  const { data } = await api("/api/login", { username:"oldie", password:"secret1" });
  await api("/api/character", { name:"oldie", cls:"knight" }, data.token);
  const ch = __state.characters.oldie;
  ch.level = 23; ch.gold = 7777; ch.x = 480; ch.y = 520; delete ch.worldVer; // 模擬舊存檔
  const me = await api("/api/me", null, data.token);
  assert.equal(me.data.character.x, WORLD.SAFE.x);
  assert.equal(me.data.character.y, WORLD.SAFE.y);
  assert.equal(me.data.character.level, 23);
  assert.equal(me.data.character.gold, 7777);
  assert.equal(ch.worldVer, 3);
  // 新版座標不被重置、只夾邊界
  ch.x = 99999; ch.y = -50;
  await api("/api/me", null, data.token);
  assert.equal(ch.x, WORLD.W-24); assert.equal(ch.y, 24);
});

test("state sync: monsters distributed by region, region field present", async () => {
  await api("/api/register", { username:"walker", password:"secret1" });
  const { data } = await api("/api/login", { username:"walker", password:"secret1" });
  await api("/api/character", { name:"walker", cls:"ranger" }, data.token);
  __state.characters.walker.zone = 0; // v8.33
  const ws = new WebSocket(base.replace("http","ws") + "/ws?token=" + data.token);
  const msgs = [];
  ws.onmessage = e => msgs.push(JSON.parse(e.data));
  await wait(600);
  const st = msgs.filter(m=>m.type==="state").pop();
  assert.ok(st, "state received");
  assert.equal(st.region.id, "safe"); // 出生在村莊安全區
  assert.deepEqual(st.world, { w:WORLD.W, h:WORLD.H });
  const byRegion = {};
  for (const m of st.monsters) if (!m.boss) byRegion[m.region] = (byRegion[m.region]||0)+1;
  assert.ok(byRegion.training >= 14, JSON.stringify(byRegion));
  assert.ok(byRegion.elite >= 7, JSON.stringify(byRegion));
  assert.ok(byRegion.boss >= 3, JSON.stringify(byRegion));
  assert.ok(st.monsters.every(m => !isSafeZone(m.x,m.y)), "no monsters in safe zone");
  assert.ok(st.monsters.filter(m=>m.region==="elite").every(m=>m.x>=1400));
  ws.close();
});
