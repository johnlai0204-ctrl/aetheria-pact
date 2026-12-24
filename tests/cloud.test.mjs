import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-cloud-")), "data.json");
const { createServer, __state, __dungeons, VERSION, ZONES, DUNGEONS, MAINQUESTS } =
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

test("v2.2 config: fifth zone cloud garden + onsen dungeon, separate daily counts", () => {
  assert.equal(VERSION, "8.61");
  assert.equal(ZONES.length, 9); // v8.47 深海遺跡
  const cloud = ZONES[4];
  assert.equal(cloud.id, "cloud"); assert.equal(cloud.name, "雲端花園");
  assert.equal(cloud.rec, 45); assert.ok(cloud.mons.length >= 8); // v2.7 生態擴充
  for (const n of ["雲朵綿羊","花精靈","彩虹鳥","風車守衛"]) assert.ok(cloud.mons.some(m=>m[0]===n), n);
  assert.ok(cloud.mons.every(m=>m[1]>=45 && m[1]<=60));
  assert.equal(DUNGEONS.temple.daily, 3);
  assert.equal(DUNGEONS.onsen.daily, 2);
  assert.equal(DUNGEONS.onsen.name, "星空溫泉鄉");
  assert.equal(DUNGEONS.onsen.boss[0], "月見溫泉女王");
  assert.notEqual(DUNGEONS.onsen.countKey, DUNGEONS.temple.countKey); // 分開計算
  assert.equal(MAINQUESTS.length, 17); // v3.9 星淵主線延伸 // 8 + 延伸 3 段
});

test("zone switch to cloud garden via ws, under-level warning, new monsters", async () => {
  const token = await makeUser("cloudy");
  const { ws, msgs } = await connectWs(token);
  ws.send(JSON.stringify({ type:"zone", zone:4 }));
  await wait(500);
  const st = lastState(msgs);
  assert.equal(st.scope, "zone:4");
  assert.equal(st.zoneName, "雲端花園");
  const names = new Set(ZONES[4].mons.map(m=>m[0]));
  assert.ok(st.monsters.length >= 8);
  assert.ok(st.monsters.every(m=>names.has(m.name.replace(/[★✨🌈]/g,"").replace(/王$/,""))));
  const ev = msgs.filter(m=>m.type==="event").map(m=>m.text).join("\n");
  assert.match(ev, /前往 雲端花園/);
  assert.match(ev, /等級低於建議/); // Lv1 進 Lv45 圖警告
  assert.equal(__state.characters.cloudy.zone, 4);
  ws.close();
});

test("onsen party dungeon: leader opens, member joins, rewards + materials each", async () => {
  const leaderToken = await makeUser("oleader");
  const memberToken = await makeUser("omember", "ranger");
  for (const u of ["oleader","omember"]){
    const c = __state.characters[u]; c.level = 50; c.hp = 99999;
  }
  await api("/api/party/invite", { name:"omember" }, leaderToken);
  assert.equal((await api("/api/party/accept", {}, memberToken)).status, 200);
  const leader = await connectWs(leaderToken);
  const member = await connectWs(memberToken);
  // 隊員不能先開溫泉鄉，且不扣次數
  const early = await api("/api/dungeon/start", { dungeon:"onsen" }, memberToken);
  assert.equal(early.status, 400);
  assert.equal(__state.characters.omember.onsenCount, 0);
  // 隊長開啟溫泉鄉，隊員加入同一實例；神殿次數不受影響（分開計算）
  assert.equal((await api("/api/dungeon/start", { dungeon:"onsen" }, leaderToken)).status, 200);
  assert.equal((await api("/api/dungeon/start", { dungeon:"onsen" }, memberToken)).status, 200);
  await wait(400);
  const ls = lastState(leader.msgs), ms = lastState(member.msgs);
  assert.equal(ls.scope, "dungeon"); assert.equal(ms.scope, "dungeon");
  assert.equal(ls.zoneName, "星空溫泉鄉");
  assert.equal(ls.dungeon.kind, "onsen");
  assert.deepEqual(ls.monsters.map(m=>m.id), ms.monsters.map(m=>m.id));
  assert.ok(ls.monsters.every(m=>m.name === "溫泉小精靈"));
  assert.equal(__state.characters.oleader.onsenCount, 1);
  assert.equal(__state.characters.omember.onsenCount, 1);
  assert.equal(__state.characters.oleader.dungeonCount, 0); // 神殿分開
  // 隊伍溫泉進行中，不能另開神殿
  const conflict = await api("/api/dungeon/start", { dungeon:"temple" }, leaderToken);
  assert.equal(conflict.status, 400);
  // 推到最終層擊殺 BOSS -> 兩人各得 8000 金 + 材料 + onsenClears
  const d = [...__dungeons.values()][0];
  assert.equal(d.kind, "onsen");
  d.floor = 3;
  const boss = d.monsters[0];
  boss.hp = 1; boss.x = __state.characters.oleader.x; boss.y = __state.characters.oleader.y - 30;
  d.monsters = [boss];
  const goldL = __state.characters.oleader.gold, goldM = __state.characters.omember.gold;
  const mithL = __state.characters.oleader.mats.mithril;
  leader.ws.send(JSON.stringify({ type:"attack", targetId:boss.id }));
  await wait(600);
  assert.ok(__state.characters.oleader.gold >= goldL + 8000, "leader onsen reward");
  assert.ok(__state.characters.omember.gold >= goldM + 8000, "member onsen reward");
  assert.equal(__state.characters.oleader.mats.mithril, mithL + 3);
  assert.equal(__state.characters.oleader.mats.dragonscale, 1);
  assert.equal(__state.characters.oleader.onsenClears, 1);
  assert.equal(__state.characters.omember.onsenClears, 1);
  assert.equal(__dungeons.size, 0);
  leader.ws.close(); member.ws.close();
});

test("main quest extension stages 9-11 claimable in order", async () => {
  const token = await makeUser("quester");
  const ch = __state.characters.quester;
  ch.mainIdx = 8; ch.level = 45; ch.cloudKills = 30; ch.onsenClears = 1;
  const gold0 = ch.gold;
  // v7.7：一次領完所有已完成的連續主線
  assert.equal((await api("/api/quest/main/claim", {}, token)).status, 200);
  assert.equal(ch.mainIdx, 11);
  assert.equal(ch.gold, gold0 + 15000 + 20000 + 25000);
  assert.equal((await api("/api/quest/main/claim", {}, token)).status, 400); // 已全完成
});

test("old save migration fills v2.2 fields, progress preserved; commission tier to 7", async () => {
  const token = await makeUser("v22old");
  const ch = __state.characters.v22old;
  ch.level = 47; ch.gold = 54321; ch.kills = 999; ch.zone = 4;
  for (const k of ["cloudKills","onsenClears","onsenDate","onsenCount"]) delete ch[k];
  const me = await api("/api/me", null, token);
  const c = me.data.character;
  assert.equal(c.level, 47); assert.equal(c.gold, 54321); assert.equal(c.zone, 4);
  assert.equal(c.cloudKills, 0); assert.equal(c.onsenClears, 0);
  assert.equal(c.onsenCount, 0);
  assert.equal(me.data.version, "8.61");
  // 高階委託：6 階完成後升 7 階（need 70）
  ch.questTier = 6; ch.questNeed = 60; ch.questKills = 60;
  assert.equal((await api("/api/quest/commission/claim", {}, token)).status, 200);
  assert.equal(ch.questTier, 7); assert.equal(ch.questNeed, 70);
});
