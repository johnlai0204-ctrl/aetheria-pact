import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-")), "data.json");
const { createServer, __state } = await import("../server/server.mjs");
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

test("health + register/login/character flow", async () => {
  assert.equal((await api("/health")).data.ok, true);
  const token = await makeUser("alice");
  const me = await api("/api/me", null, token);
  assert.equal(me.data.character.name, "alice");
  assert.equal(me.data.character.gold, 500);
  assert.equal((await api("/api/login", { username:"alice", password:"wrong" })).status, 401);
});

test("market: list and buy transfers gold with tax", async () => {
  const seller = await makeUser("seller1");
  const buyer = await makeUser("buyer1");
  assert.equal((await api("/api/market/list", { itemId:"nope", price:100 }, seller)).status, 400);
  assert.equal((await api("/api/market/buy", { listingId:"nope" }, buyer)).status, 404);
  __state.characters.seller1.inv.push({ id:"item1", name:"長劍", rar:"green", rarName:"綠", price:200 });
  const listed = await api("/api/market/list", { itemId:"item1", price:200 }, seller);
  assert.equal(listed.status, 201);
  assert.equal((await api("/api/market/buy", { listingId:listed.data.listing.id }, seller)).status, 400); // 不能買自己的
  const bought = await api("/api/market/buy", { listingId:listed.data.listing.id }, buyer);
  assert.equal(bought.status, 200);
  assert.equal(bought.data.tax, 10);                       // 5% 交易稅
  assert.equal(__state.characters.buyer1.gold, 300);       // 500-200
  assert.equal(__state.characters.buyer1.inv.length, 1);
  assert.equal(__state.characters.seller1.gold, 500-2+190); // 上架費2 + 售價扣稅
  assert.equal((await api("/api/market")).data.listings.length, 0);
});

test("guild create requires monarch level 20", async () => {
  const token = await makeUser("knight1", "knight");
  assert.equal((await api("/api/guild/create", { name:"testguild" }, token)).status, 403);
});

test("websocket: welcome, state tick, chat broadcast", async () => {
  const token = await makeUser("wsuser");
  const ws = new WebSocket(base.replace("http", "ws") + "/ws?token=" + token);
  const seen = [];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("ws timeout: " + seen.join(","))), 4000);
    ws.onmessage = e => {
      const m = JSON.parse(e.data); seen.push(m.type);
      if (m.type === "welcome") ws.send(JSON.stringify({ type:"chat", text:"hello" }));
      if (seen.includes("welcome") && seen.includes("state") && seen.includes("chat")){
        clearTimeout(timer); resolve();
      }
    };
    ws.onerror = reject;
  });
  ws.close();
  assert.ok(seen.includes("state"));
});

test("root serves the online game page", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.ok((await r.text()).includes("連線版"));
  assert.equal((await fetch(base + "/src/style.css")).status, 200);
  assert.equal((await fetch(base + "/../server/data.json")).status, 404);
});
