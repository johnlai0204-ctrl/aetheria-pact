import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-mp-")), "data.json");
const { createServer, __state, expNeed } = await import("../server/server.mjs");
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

test("balance: exp curve synced with single-player", () => {
  assert.equal(expNeed(1), 60);
  assert.equal(expNeed(10), Math.floor(60*Math.pow(10,1.9)));
});

test("old save migration fills new fields", async () => {
  const token = await makeUser("oldjohn");
  // 模擬舊版存檔：刪掉新欄位、舊物品缺 slot/affix
  const ch = __state.characters.oldjohn;
  delete ch.zone; delete ch.equipped; delete ch.cards; delete ch.dailyClaimed; delete ch.scrolls;
  ch.inv.push({ id:"old1", name:"長劍", rar:"green", rarName:"綠", price:200 });
  const me = await api("/api/me", null, token);
  assert.equal(me.data.character.zone, 0);
  assert.deepEqual(Object.keys(me.data.character.equipped).sort(), ["accessory","armor","weapon"]);
  assert.equal(me.data.character.inv[0].slot, "weapon");
  assert.ok("affix" in me.data.character.inv[0]);
});

test("equipment: equip, enhance safe zone, reroll, sell", async () => {
  const token = await makeUser("gearguy");
  const ch = __state.characters.gearguy;
  ch.gold = 10000; ch.weaponScroll = 10; // v8.30 強化需卷軸
  ch.inv.push({ id:"w1", name:"長劍", slot:"weapon", icon:"🗡️", rar:"green", rarName:"綠",
    affix:{type:"atk",val:5}, price:200, weight:3 });
  assert.equal((await api("/api/equip", { itemId:"w1" }, token)).status, 200);
  assert.equal(ch.equipped.weapon.id, "w1");
  for (let i=0;i<6;i++){
    const r = await api("/api/enhance", {}, token);
    assert.equal(r.data.success, true); // +6 前必成
  }
  assert.equal(ch.weaponPlus, 6);
  const rr = await api("/api/reroll", {}, token);
  assert.equal(rr.status, 200);
  assert.ok(ch.equipped.weapon.affix);
  ch.inv.push({ id:"a1", name:"鎧甲", slot:"armor", icon:"🥋", rar:"white", rarName:"白",
    affix:null, price:50, weight:2 });
  assert.equal((await api("/api/sell", { itemId:"a1" }, token)).status, 200);
  assert.equal((await api("/api/unequip", { slot:"weapon" }, token)).status, 200);
  assert.equal(ch.weaponPlus, 0);
});

test("shop, signin and daily anti-repeat", async () => {
  const token = await makeUser("daily1");
  const ch = __state.characters.daily1;
  assert.equal((await api("/api/shop", { kind:"potion" }, token)).status, 400); // v8.29 遠離商人不能買
  ch.x = 1352; ch.y = 1640; // 站到商人・小梅旁邊
  assert.equal((await api("/api/shop", { kind:"potion" }, token)).status, 200);
  assert.equal(ch.potions, 11);
  assert.equal((await api("/api/signin", {}, token)).status, 200);
  assert.equal((await api("/api/signin", {}, token)).status, 400); // 重複簽到擋下
  ch.dailyKills = 30;
  assert.equal((await api("/api/daily/claim", {}, token)).status, 200);
  assert.equal((await api("/api/daily/claim", {}, token)).status, 400); // 防重複領
});

test("zone switch + skill cooldown/mp via websocket", async () => {
  const token = await makeUser("zoneguy", "warlock");
  const { ws, msgs } = await connectWs(token);
  ws.send(JSON.stringify({ type:"zone", zone:2 }));
  await wait(350);
  assert.equal(__state.characters.zoneguy.zone, 2);
  assert.ok(msgs.some(m => m.type==="state" && m.zone===2 && m.monsters.length>0));
  const mpBefore = __state.characters.zoneguy.mp;
  ws.send(JSON.stringify({ type:"skill", idx:2 })); // 魔力護盾 buff
  await wait(200);
  assert.ok(__state.characters.zoneguy.skillCd[2] > 0);
  assert.ok(__state.characters.zoneguy.mp < mpBefore + 2);
  const mpAfterFirst = __state.characters.zoneguy.mp;
  ws.send(JSON.stringify({ type:"skill", idx:2 })); // 冷卻中，不應再扣 MP
  await wait(200);
  assert.ok(__state.characters.zoneguy.mp >= mpAfterFirst);
  ws.close();
});

test("dungeon instance start and exit", async () => {
  const token = await makeUser("dungeonguy");
  const { ws, msgs } = await connectWs(token);
  const r = await api("/api/dungeon/start", {}, token);
  assert.equal(r.status, 200);
  await wait(350);
  const st = msgs.filter(m=>m.type==="state").pop();
  assert.equal(st.scope, "dungeon");
  assert.ok(st.monsters.length > 0);
  assert.equal((await api("/api/dungeon/exit", {}, token)).status, 200);
  await wait(250);
  assert.equal(msgs.filter(m=>m.type==="state").pop().scope, "zone:0");
  ws.close();
});

test("party invite/accept and market search+history", async () => {
  const t1 = await makeUser("partyA");
  const t2 = await makeUser("partyB");
  assert.equal((await api("/api/party/invite", { name:"partyB" }, t1)).status, 200);
  assert.equal((await api("/api/party/accept", {}, t2)).status, 200);
  const me = await api("/api/me", null, t2);
  assert.ok(me.data.party.members.includes("partyA"));
  // 交易所搜尋與成交歷史
  __state.characters.partyA.inv.push({ id:"mk1", name:"法杖", slot:"weapon", icon:"🪄",
    rar:"blue", rarName:"藍", affix:{type:"crit",val:4}, price:300, weight:3 });
  const listed = await api("/api/market/list", { itemId:"mk1", price:300 }, t1);
  assert.equal(listed.status, 201);
  const search = await api("/api/market?q=" + encodeURIComponent("法杖") + "&rar=blue");
  assert.equal(search.data.listings.length, 1);
  assert.equal((await api("/api/market?q=nope")).data.listings.length, 0);
  assert.equal((await api("/api/market/buy", { listingId:listed.data.listing.id }, t2)).status, 200);
  const after = await api("/api/market");
  assert.ok(after.data.history.some(h => h.name==="法杖" && h.price===300));
});

test("guild donate/claim anti-repeat and world boss challenge", async () => {
  const token = await makeUser("guildguy", "monarch");
  const ch = __state.characters.guildguy;
  ch.level = 20; ch.gold = 60000;
  const created = await api("/api/guild/create", { name:"testguild2" }, token);
  assert.equal(created.status, 201);
  assert.equal((await api("/api/guild/donate", {}, token)).status, 200);
  assert.equal((await api("/api/guild/claim", {}, token)).status, 200);
  assert.equal((await api("/api/guild/claim", {}, token)).status, 400);
  const { ws, msgs } = await connectWs(token);
  assert.equal((await api("/api/worldboss/challenge", {}, token)).status, 200);
  await wait(350);
  const st = msgs.filter(m=>m.type==="state").pop();
  assert.ok(st.monsters.some(m => m.worldBoss && m.name==="蒼穹古龍"));
  ws.close();
});
