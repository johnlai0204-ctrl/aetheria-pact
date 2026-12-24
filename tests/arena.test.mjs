// v3.0 PvP 競技場：匹配/逾時 NPC、勝負判定、Elo 積分與段位、
// 每週獎勵防重領、屬性壓制、投降/斷線判負、觀戰唯讀、舊存檔 migration。
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-arena-")), "data.json");
const { createServer, __state, __arena, VERSION, ARENA, ARENA_RANKS,
  arenaRankOf, eloDelta, eloExpected, arenaWinnerByHp, arenaStatsFor, arenaDamage } =
  await import("../server/server.mjs");
const server = createServer();
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.closeAllConnections?.(); server.close(); });

async function api(p, body, token){
  const r = await fetch(base + p, { method: body ? "POST" : "GET",
    headers: { "Content-Type":"application/json", ...(token ? { Authorization:"Bearer "+token } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status:r.status, data:await r.json().catch(()=>({})) };
}
async function makeUser(u, cls = "knight", level = 20){
  await api("/api/register", { username:u, password:"secret1" });
  const { data } = await api("/api/login", { username:u, password:"secret1" });
  await api("/api/character", { name:u, cls }, data.token);
  __state.characters[u].level = level;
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
const charOf = u => __state.characters[u];

test("v3.0 ranks, Elo delta, repeat/NPC decay, winner by hp%", () => {
  assert.equal(VERSION, "8.52");
  assert.deepEqual(ARENA_RANKS.map(r => r.name),
    ["青銅","白銀","黃金","白金","鑽石","蒼穹王者"]);
  assert.equal(arenaRankOf(0).name, "青銅");
  assert.equal(arenaRankOf(1099).name, "青銅");
  assert.equal(arenaRankOf(1100).name, "白銀");
  assert.equal(arenaRankOf(1400).name, "黃金");
  assert.equal(arenaRankOf(1700).name, "白金");
  assert.equal(arenaRankOf(1900).name, "鑽石");
  assert.equal(arenaRankOf(2100).name, "蒼穹王者");
  assert.equal(arenaRankOf(1350).next.need, 50);
  // 同分定級 K=40 勝 +20、敗 -20；之後 K=32 勝 +16
  assert.equal(eloDelta(1000, 1000, 1, { matches:0 }), 20);
  assert.equal(eloDelta(1000, 1000, 0, { matches:0 }), -20);
  assert.equal(eloDelta(1000, 1000, 1, { matches:20 }), 16);
  assert.equal(eloDelta(1000, 1000, 0.5, { matches:20 }), 0);
  // 以弱勝強加更多、以強勝弱加更少
  assert.ok(eloDelta(1000, 1400, 1, { matches:20 }) > eloDelta(1400, 1000, 1, { matches:20 }));
  assert.ok(Math.abs(eloExpected(1200, 1200) - 0.5) < 1e-9);
  // 同對手重複遞減、NPC 折半封頂（防刷分）
  assert.ok(eloDelta(1000, 1000, 1, { matches:20, repeat:3 }) <
            eloDelta(1000, 1000, 1, { matches:20 }));
  assert.ok(eloDelta(1000, 2000, 1, { matches:20, npc:true }) <= 12);
  assert.ok(eloDelta(2000, 700, 0, { matches:20, npc:true }) >= -8);
  // 時間到血量%判定與平手
  const a = { hp:500, maxHp:1000 }, b = { hp:400, maxHp:1000 };
  assert.equal(arenaWinnerByHp(a, b), a);
  assert.equal(arenaWinnerByHp(b, a), a);
  assert.equal(arenaWinnerByHp({ hp:500, maxHp:1000 }, { hp:250, maxHp:500 }), null);
  assert.equal(ARENA.durationMs, 180000);
  assert.equal(ARENA.potions, 2);
});

test("stat suppression caps gear/level gap; damage cannot one-shot", () => {
  const weak = arenaStatsFor({ cls:"knight", level:5, gear:{}, affix:{} });
  const whale = arenaStatsFor({ cls:"knight", level:99,
    gear:{ weapon:999, armor:999, accessory:999 },
    affix:{ atk:999, def:999, crit:999, hp:9999 } });
  assert.ok(whale.hp <= 1700 && whale.atk <= 145 && whale.def <= 65);
  assert.ok(whale.crit <= 0.25);
  assert.ok(weak.hp >= 900 && weak.atk >= 35);
  // 最強大招打最弱防禦也不秒殺（< 最大血量一半）
  for (let i = 0; i < 30; i++){
    const { dmg } = arenaDamage(
      { atk:whale.atk, crit:1 }, { def:weak.def }, 3.8, { kind:"single", crit:true });
    assert.ok(dmg < weak.maxHp * 0.5, `dmg ${dmg}`);
  }
  // 範圍技衰減、防禦增益有效
  const single = arenaDamage({ atk:100, crit:0 }, { def:20 }, 2, { crit:false }).dmg;
  const aoe = arenaDamage({ atk:100, crit:0 }, { def:20 }, 2, { kind:"aoe", crit:false }).dmg;
  assert.ok(aoe <= single);
});

test("old save migration fills pvp; season reset keeps half rating", async () => {
  const token = await makeUser("arena_old");
  const ch = charOf("arena_old");
  delete ch.pvp; // 模擬 v2.9.1 舊存檔
  let me = (await api("/api/me", null, token)).data;
  assert.equal(me.arena.rating, 1000);
  assert.equal(me.arena.rank, "青銅");
  assert.equal(me.arena.wins, 0);
  assert.ok(Array.isArray(me.arena.leaderboard));
  assert.ok(me.arena.myRank >= 1);
  // 上賽季 1800 分 -> 換季向 1000 回歸一半 = 1400（黃金）
  ch.pvp.rating = 1800; ch.pvp.season = "2020-01";
  ch.pvp.seasonWins = 9; ch.pvp.streak = 5;
  me = (await api("/api/me", null, token)).data;
  assert.equal(me.arena.rating, 1400);
  assert.equal(me.arena.rank, "黃金");
  assert.equal(me.arena.seasonWins, 0);
  assert.equal(me.arena.streak, 0);
});

test("matchmaking pairs close ratings; surrender settles Elo + weekly reward anti-repeat", async () => {
  const t1 = await makeUser("arena_a", "knight", 25);
  const t2 = await makeUser("arena_b", "ranger", 25);
  charOf("arena_a").pvp.rating = 1200;
  charOf("arena_b").pvp.rating = 1240;
  const c1 = await connectWs(t1), c2 = await connectWs(t2);
  const q1 = await api("/api/arena/queue", {}, t1);
  assert.equal(q1.status, 200);
  assert.equal(q1.data.queued, true); // 先進佇列等對手
  const q2 = await api("/api/arena/queue", {}, t2);
  assert.equal(q2.data.inMatch, true); // 積分接近立即配對
  assert.equal(__arena.queue.length, 0);
  assert.equal(__arena.matches.size, 1);
  const match = [...__arena.matches.values()][0];
  assert.equal(match.fighters.length, 2);
  assert.ok(match.fighters.every(f => !f.npc));
  // 對戰中不能重複排隊
  assert.equal((await api("/api/arena/queue", {}, t1)).status, 400);
  // 每週獎勵：未打完不能領
  assert.equal((await api("/api/arena/weekly/claim", {}, t1)).status, 400);
  const goldBefore = charOf("arena_b").gold;
  const sur = await api("/api/arena/surrender", {}, t1);
  assert.equal(sur.status, 200);
  assert.equal(__arena.matches.size, 0);
  const a = charOf("arena_a"), b = charOf("arena_b");
  assert.equal(a.pvp.losses, 1); assert.equal(b.pvp.wins, 1);
  assert.ok(a.pvp.rating < 1200, `a rating ${a.pvp.rating}`);
  assert.ok(b.pvp.rating > 1240, `b rating ${b.pvp.rating}`);
  assert.equal(b.pvp.streak, 1);
  assert.ok(b.gold > goldBefore); // 勝場獎勵
  assert.equal(b.pvp.history[0].result, "win");
  assert.equal(a.pvp.lastResult.outcome, "lose");
  // 雙方收到結算事件
  await wait(150);
  assert.ok(c2.msgs.some(m => m.kind === "arena-result" && m.result?.outcome === "win"));
  assert.ok(c1.msgs.some(m => m.kind === "arena-result" && m.result?.outcome === "lose"));
  // 每週結算：打滿 1 場可領、防重領
  const claim = await api("/api/arena/weekly/claim", {}, t2);
  assert.equal(claim.status, 200);
  assert.ok(claim.data.reward.gold > 0);
  assert.equal((await api("/api/arena/weekly/claim", {}, t2)).status, 400);
  const me = (await api("/api/me", null, t2)).data;
  assert.equal(me.arena.weeklyClaimed, true);
  assert.equal(me.arena.weeklyClaimable, false);
  c1.ws.close(); c2.ws.close();
});

test("queue timeout fills NPC; spectate read-only; disconnect counts as loss", async () => {
  const t1 = await makeUser("arena_c", "warlock", 30);
  const t2 = await makeUser("arena_d", "monarch", 30);
  const c1 = await connectWs(t1);
  const q = await api("/api/arena/queue", {}, t1);
  assert.equal(q.data.queued, true);
  // 模擬等待逾時（8 秒）-> NPC 補位
  __arena.queue[0].joinedAt = Date.now() - ARENA.queueNpcMs - 100;
  __arena.tick(Date.now());
  assert.equal(__arena.queue.length, 0);
  assert.equal(__arena.matches.size, 1);
  const match = [...__arena.matches.values()][0];
  assert.ok(match.fighters.some(f => f.npc), "NPC filler");
  // 觀戰：第三人唯讀進場
  const c2 = await connectWs(t2);
  const spec = await api("/api/arena/spectate", { matchId:match.id }, t2);
  assert.equal(spec.status, 200);
  assert.equal(match.spectators.size, 1);
  const meSpec = (await api("/api/me", null, t2)).data;
  assert.equal(meSpec.arena.spectating, true);
  assert.equal(meSpec.arena.activeMatches.length, 1);
  // 觀眾不能排隊
  assert.equal((await api("/api/arena/queue", {}, t2)).status, 400);
  // 參賽者斷線判負、NPC 勝、觀眾被還原
  const ratingBefore = charOf("arena_c").pvp.rating;
  c1.ws.close();
  await wait(300);
  assert.equal(__arena.matches.size, 0);
  assert.equal(charOf("arena_c").pvp.losses, 1);
  assert.ok(charOf("arena_c").pvp.rating < ratingBefore);
  assert.match(charOf("arena_c").pvp.lastResult.reason, /斷線判負/);
  const meAfter = (await api("/api/me", null, t2)).data;
  assert.equal(meAfter.arena.spectating, false);
  c2.ws.close();
});

test("level gate, cancel queue, leaderboard order", async () => {
  const tLow = await makeUser("arena_low", "knight", 3);
  const cLow = await connectWs(tLow);
  assert.equal((await api("/api/arena/queue", {}, tLow)).status, 400); // Lv.5 門檻
  cLow.ws.close();
  const t1 = await makeUser("arena_e", "knight", 40);
  charOf("arena_e").pvp.rating = 2050;
  const c1 = await connectWs(t1);
  await api("/api/arena/queue", {}, t1);
  assert.equal(__arena.queue.length, 1);
  assert.equal((await api("/api/arena/cancel", {}, t1)).status, 200);
  assert.equal(__arena.queue.length, 0);
  assert.equal((await api("/api/arena/cancel", {}, t1)).status, 400);
  const me = (await api("/api/me", null, t1)).data;
  assert.equal(me.arena.rank, "鑽石");
  assert.equal(me.arena.leaderboard[0].rating >= 2050, true);
  assert.ok(me.arena.leaderboard.length <= 50);
  const ratings = me.arena.leaderboard.map(r => r.rating);
  assert.deepEqual(ratings, [...ratings].sort((x, y) => y - x));
  c1.ws.close();
});
