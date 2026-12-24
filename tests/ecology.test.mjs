import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-eco-")), "data.json");
const { createServer, VERSION, ZONES, WORLD, MON_AI, initMonsterAI,
  stepMonsterAI, damageMonsterThreat, monsterAggroR, __state } = await import("../server/server.mjs");
const server = createServer();
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.closeAllConnections?.(); server.close(); });
const wait = ms => new Promise(r => setTimeout(r, ms));
const mkMon = (over={}) => initMonsterAI({ id:"t1", name:"野狼", level:5, hp:200, max:200,
  atk:10, exp:20, icon:"🐺", temper:"aggro", region:"training",
  x:600, y:700, homeX:600, homeY:700, cd:0, stunUntil:0, flashUntil:0, ...over });
const P = (id,x,y) => ({ id, x, y, hp:500 });

test("v2.7 species: 8-10 per zone, temper mix, training aggro sparse", () => {
  assert.equal(VERSION, "8.56");
  for (const z of ZONES.filter(z=>z.id!=="city")){ // v8.33 主城無怪
    assert.ok(z.mons.length >= 8 && z.mons.length <= 10, z.name+" "+z.mons.length);
    const tempers = new Set(z.mons.map(m=>m[6]));
    assert.deepEqual([...tempers].sort(), ["aggro","coward","passive"], z.name);
    const trainingAggro = z.mons.slice(0,7).filter(m=>m[6]==="aggro").length;
    assert.ok(trainingAggro <= 2, z.name+" training aggro "+trainingAggro);
    assert.ok(z.mons.slice(-3).filter(m=>m[6]==="aggro").length >= 1, z.name+" elite aggro");
    for (const m of z.mons) assert.ok(m[2]>0 && m[3]>0 && m[4]>0);
  }
  // 新手圖主動怪最少（加權後期望比例）
  const plainAggro = ZONES[0].mons.slice(0,7).filter(m=>m[6]==="aggro").length;
  assert.ok(plainAggro <= 2);
});

test("patrol: wanders inside territory, pauses, never enters safe zone", () => {
  const m = mkMon({ temper:"passive" });
  let now = 1000000, moved = 0, px = m.x, py = m.y;
  for (let i=0;i<600;i++){ // 60 秒
    stepMonsterAI(m, [P("far", 1900, 200)], 0.1, { now });
    now += 100;
    moved += Math.hypot(m.x-px, m.y-py); px = m.x; py = m.y;
    assert.ok(Math.hypot(m.x-m.homeX, m.y-m.homeY) <= MON_AI.territoryR + 30,
      "left territory "+Math.hypot(m.x-m.homeX,m.y-m.homeY));
  }
  assert.ok(moved > 200, "patrol moved "+moved);
  assert.equal(m.state, "patrol");
});

test("aggro: chases inside alert radius, ignores outside, attacks in range", () => {
  const m = mkMon();
  stepMonsterAI(m, [P("a", 600+MON_AI.aggroR+80, 700)], 0.1, { now:1000 });
  assert.equal(m.state, "patrol"); // 警戒外不理
  const near = P("a", 600+120, 700);
  stepMonsterAI(m, [near], 0.1, { now:1100 });
  assert.equal(m.state, "chase");
  assert.ok(m.x > 600, "moved toward player");
  assert.equal(m.face, 1);
  m.x = near.x - 30; m.cd = 0;
  const r = stepMonsterAI(m, [near], 0.1, { now:1200 });
  assert.equal(r.attack?.id, "a"); // 攻擊距離內出手
  // 菁英/BOSS 警戒更大
  assert.ok(monsterAggroR(mkMon({ region:"elite" })) > MON_AI.aggroR);
  assert.ok(monsterAggroR(mkMon({ boss:true })) > monsterAggroR(mkMon({ region:"elite" })));
});

test("passive: ignores nearby player until damaged, then retaliates", () => {
  const m = mkMon({ temper:"passive", name:"史萊姆" });
  const p = P("a", 640, 700);
  for (let i=0;i<20;i++) stepMonsterAI(m, [p], 0.1, { now:2000+i*100 });
  assert.notEqual(m.state, "chase");
  m.hp -= 30;
  damageMonsterThreat(m, "a", 30, null, 5000);
  assert.equal(m.state, "chase");
  const before = Math.hypot(p.x-m.x, p.y-m.y);
  stepMonsterAI(m, [p], 0.5, { now:5100 });
  assert.ok(Math.hypot(p.x-m.x, p.y-m.y) < before || m.cd > 0);
});

test("coward: flees at low hp, then stops and recovers", () => {
  const m = mkMon({ temper:"coward", name:"圓耳野兔" });
  const p = P("a", 560, 700);
  m.hp = 50; // 25% < 35%
  damageMonsterThreat(m, "a", 40, null, 10000);
  assert.equal(m.state, "flee");
  const x0 = m.x;
  for (let i=0;i<10;i++) stepMonsterAI(m, [p], 0.1, { now:10100+i*100 });
  assert.ok(m.x > x0 + 40, "fled away "+(m.x-x0));
  // 逃跑結束 → recover 回血到 70% 後巡邏
  let now = 13000;
  for (let i=0;i<200 && m.state!=="patrol";i++){ stepMonsterAI(m, [P("far",1900,200)], 0.1, { now }); now += 100; }
  assert.equal(m.state, "patrol");
  assert.ok(m.hp >= m.max*0.7, "recovered hp "+m.hp);
});

test("leash + safe zone: gives up chase, returns home and heals", () => {
  const m = mkMon();
  const p = P("a", 700, 700);
  damageMonsterThreat(m, "a", 50, null, 20000);
  assert.equal(m.state, "chase");
  p.x = WORLD.SAFE.x; p.y = WORLD.SAFE.y; // 玩家躲進安全區
  stepMonsterAI(m, [p], 0.1, { now:20100 });
  assert.notEqual(m.state, "chase");
  // 追太遠脫戰
  const m2 = mkMon(); m2.hp = 100;
  damageMonsterThreat(m2, "a", 50, null, 21000);
  const far = P("a", 600+MON_AI.leashR+200, 700);
  stepMonsterAI(m2, [far], 0.1, { now:21100 });
  assert.equal(m2.state, "return");
  m2.x = 900; m2.y = 700;
  let now = 21200;
  for (let i=0;i<300 && m2.state!=="patrol";i++){ stepMonsterAI(m2, [far], 0.1, { now }); now += 100; }
  assert.equal(m2.state, "patrol");
  assert.ok(Math.hypot(m2.x-m2.homeX, m2.y-m2.homeY) <= 30);
  assert.ok(m2.hp > 100, "healed on return "+m2.hp);
});

test("threat transfer: highest threat wins; pack mates support", () => {
  const m = mkMon({ pack:true });
  const a = P("a", 700, 700), b = P("b", 500, 700);
  damageMonsterThreat(m, "a", 30, null, 30000);
  stepMonsterAI(m, [a,b], 0.1, { now:30100 });
  assert.equal(m.targetId, "a");
  damageMonsterThreat(m, "b", 90, null, 30200); // b 仇恨更高 → 轉移
  stepMonsterAI(m, [a,b], 0.1, { now:30300 });
  assert.equal(m.targetId, "b");
  assert.equal(m.face, -1);
  // 群體支援：同類在 packR 內一起追攻擊者，膽小同類不支援
  const mate = mkMon({ id:"t2", x:660, y:720, homeX:660, homeY:720, pack:true });
  const shy = mkMon({ id:"t3", x:640, y:680, homeX:640, homeY:680, temper:"coward" });
  const farMate = mkMon({ id:"t4", x:1500, y:700, homeX:1500, homeY:700, pack:true });
  damageMonsterThreat(m, "a", 50, [m, mate, shy, farMate], 31000);
  assert.equal(mate.state, "chase");
  assert.equal(mate.targetId, "a");
  assert.notEqual(shy.state, "chase");
  assert.notEqual(farMate.state, "chase");
});

test("state sync carries temper/state; monsters wander over time", async () => {
  const reg = await fetch(base+"/api/register", { method:"POST",
    headers:{ "Content-Type":"application/json" },
    body: JSON.stringify({ username:"eco1", password:"secret1" }) });
  assert.ok(reg.status < 300);
  const login = await (await fetch(base+"/api/login", { method:"POST",
    headers:{ "Content-Type":"application/json" },
    body: JSON.stringify({ username:"eco1", password:"secret1" }) })).json();
  await fetch(base+"/api/character", { method:"POST",
    headers:{ "Content-Type":"application/json", Authorization:"Bearer "+login.token },
    body: JSON.stringify({ name:"eco1", cls:"knight" }) });
  __state.characters.eco1.zone = 0; // v8.33
  const ws = new WebSocket(base.replace("http","ws") + "/ws?token=" + login.token);
  const msgs = [];
  ws.onmessage = e => msgs.push(JSON.parse(e.data));
  await wait(700);
  const st = msgs.filter(x=>x.type==="state").pop();
  assert.ok(st && st.monsters.length >= 24);
  assert.ok(st.monsters.every(m=>["aggro","passive","coward"].includes(m.temper)));
  // 同步瘦身：moving=false 時省略欄位（前端以 truthiness 判斷）
  assert.ok(st.monsters.every(m=>typeof m.state === "string" && "face" in m &&
    (m.moving === undefined || m.moving === true)));
  const tempers = new Set(st.monsters.filter(m=>!m.boss).map(m=>m.temper));
  assert.ok(tempers.size >= 2, [...tempers].join(","));
  ws.close();
});
