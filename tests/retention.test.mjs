import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-ret-")), "data.json");
const { createServer, __state, __dungeons, weekKeyOf, seasonKeyOf, WEEKLY, PASS_TIERS } =
  await import("../server/server.mjs");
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
const lastState = msgs => msgs.filter(m => m.type === "state").pop();

test("week/season keys use Taiwan time (Monday reset, monthly season)", () => {
  // 2026-12-23 12:00 台北（週三）-> 本週一 2026-12-21
  assert.equal(weekKeyOf(Date.UTC(2026, 11, 23, 4, 0)), "2026-12-21");
  // 台北週一 00:30 = UTC 週日 16:30，仍屬新的一週
  assert.equal(weekKeyOf(Date.UTC(2026, 11, 20, 16, 30)), "2026-12-21");
  assert.equal(seasonKeyOf(Date.UTC(2026, 11, 31, 16, 30)), "2027-01"); // 台北已跨年
  assert.equal(WEEKLY.length, 5);
  assert.equal(PASS_TIERS.length, 10);
});

test("old save migration fills weekly/pass fields, progress preserved", async () => {
  const token = await makeUser("retold");
  const ch = __state.characters.retold;
  ch.level = 25; ch.gold = 7777; ch.kills = 321;
  for (const k of ["weeklyKey","weeklyKills","weeklyClaimed","passSeason","passExp","passClaimed","passPremium"])
    delete ch[k];
  const me = await api("/api/me", null, token);
  const c = me.data.character;
  assert.equal(c.level, 25); assert.equal(c.gold, 7777); assert.equal(c.kills, 321);
  assert.deepEqual(c.weeklyClaimed, []); assert.deepEqual(c.passClaimed, []);
  assert.equal(me.data.retention.weekly.length, 5);
  assert.equal(me.data.retention.pass.tiers.length, 10);
  assert.equal(me.data.version, "8.43");
});

test("weekly quests: claim once, anti-repeat, Monday reset clears progress", async () => {
  const token = await makeUser("weekly1");
  const ch = __state.characters.weekly1;
  await api("/api/me", null, token); // 初始化本週
  ch.weeklyKills = 500; ch.weeklyEnhance = 10;
  const goldBefore = ch.gold;
  const r = await api("/api/weekly/claim", {}, token);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.claimed.sort(), ["we10","wk500"]);
  assert.ok(ch.gold > goldBefore);
  assert.equal(ch.passExp, 160); // 每項 +80 通行證經驗
  assert.equal((await api("/api/weekly/claim", {}, token)).status, 400); // 防重領
  // 模擬跨週：舊週 key + 已領紀錄 -> 下次讀取自動重置
  ch.weeklyKey = "2000-01-03";
  const me = await api("/api/me", null, token);
  assert.equal(me.data.character.weeklyKills, 0);
  assert.deepEqual(me.data.character.weeklyClaimed, []);
  assert.notEqual(me.data.character.weeklyKey, "2000-01-03");
});

test("battle pass: tier claim, anti-repeat, season reset", async () => {
  const token = await makeUser("pass1");
  const ch = __state.characters.pass1;
  await api("/api/me", null, token);
  ch.passExp = 460; // 達第 3 階（450）
  const r = await api("/api/pass/claim", {}, token);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.claimed, [1,2,3]);
  assert.equal((await api("/api/pass/claim", {}, token)).status, 400); // 防重領
  ch.passSeason = "2000-01";
  const me = await api("/api/me", null, token);
  assert.equal(me.data.character.passExp, 0);
  assert.deepEqual(me.data.character.passClaimed, []);
});

test("party dungeon: leader opens, member joins same instance, both rewarded", async () => {
  const leaderToken = await makeUser("dleader");
  const memberToken = await makeUser("dmember", "ranger");
  for (const u of ["dleader","dmember"]){
    const c = __state.characters[u]; c.level = 30; c.hp = 9999;
  }
  await api("/api/party/invite", { name:"dmember" }, leaderToken);
  assert.equal((await api("/api/party/accept", {}, memberToken)).status, 200);
  const leader = await connectWs(leaderToken);
  const member = await connectWs(memberToken);
  // 隊員不能先開（隊長開啟），且不扣次數
  const early = await api("/api/dungeon/start", {}, memberToken);
  assert.equal(early.status, 400);
  assert.equal(__state.characters.dmember.dungeonCount, 0);
  // 隊長開啟，隊員加入同一實例
  assert.equal((await api("/api/dungeon/start", {}, leaderToken)).status, 200);
  assert.equal((await api("/api/dungeon/start", {}, memberToken)).status, 200);
  await wait(400);
  const ls = lastState(leader.msgs), ms = lastState(member.msgs);
  assert.equal(ls.scope, "dungeon"); assert.equal(ms.scope, "dungeon");
  assert.equal(ls.players.length, 2); // 互相看得到
  assert.deepEqual(ls.monsters.map(m=>m.id), ms.monsters.map(m=>m.id)); // 同一份怪物
  assert.equal(__dungeons.size, 1);
  assert.equal(__state.characters.dleader.dungeonCount, 1);
  assert.equal(__state.characters.dmember.dungeonCount, 1);
  // 隊員離開後重進同一實例：不重扣次數
  assert.equal((await api("/api/dungeon/exit", {}, memberToken)).status, 200);
  await wait(250);
  assert.equal(__dungeons.size, 1); // 隊長還在，實例保留
  assert.equal((await api("/api/dungeon/start", {}, memberToken)).status, 200);
  assert.equal(__state.characters.dmember.dungeonCount, 1); // 免費重進
  // 推到最終層、把 BOSS 打到殘血，隊長擊殺通關 -> 在場兩人各得一份
  const d = [...__dungeons.values()][0];
  d.floor = 3;
  const boss = d.monsters[0];
  boss.hp = 1; boss.x = __state.characters.dleader.x; boss.y = __state.characters.dleader.y - 30;
  d.monsters = [boss];
  const goldL = __state.characters.dleader.gold, goldM = __state.characters.dmember.gold;
  leader.ws.send(JSON.stringify({ type:"attack", targetId:boss.id }));
  await wait(600);
  assert.ok(__state.characters.dleader.gold >= goldL + 3000, "leader rewarded");
  assert.ok(__state.characters.dmember.gold >= goldM + 3000, "member rewarded");
  assert.equal(__state.characters.dleader.weeklyDungeon, 1);
  assert.equal(__state.characters.dmember.weeklyDungeon, 1);
  assert.equal(__dungeons.size, 0); // 通關後實例銷毀
  const after = lastState(member.msgs);
  assert.notEqual(after.scope, "dungeon");
  leader.ws.close(); member.ws.close();
});
