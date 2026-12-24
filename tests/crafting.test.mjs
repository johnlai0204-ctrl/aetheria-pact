import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-craft-")), "data.json");
const { createServer, __state, VERSION, DISMANTLE_YIELD, CRAFT_RECIPES, TITLES, PALETTES } =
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
const item = (rar, rarName, slot="weapon") => ({ id:"it"+Math.random().toString(36).slice(2,8),
  name:"長劍", slot, icon:"🗡️", rar, rarName, affix:null, price:100, weight:2 });

test("v1.4 constants: yields, recipes, titles, palettes", () => {
  assert.equal(VERSION, "8.50");
  assert.deepEqual(DISMANTLE_YIELD.blue, { steel:4, mithril:1 });
  assert.equal(CRAFT_RECIPES.blue.rate, 0.85);
  assert.equal(CRAFT_RECIPES.purple.rate, 0.65);
  assert.ok(TITLES.some(t => t.id === "castle"));
  assert.equal(PALETTES.filter(x=>!x.event).length, 6); // +1 活動限定色票（v2.9）
});

test("old save migration fills mats/title/palette, progress preserved", async () => {
  const token = await makeUser("craftold");
  const ch = __state.characters.craftold;
  ch.level = 25; ch.gold = 7777; ch.kills = 321;
  for (const k of ["mats","title","palette","palettes","crafts"]) delete ch[k];
  const me = await api("/api/me", null, token);
  const c = me.data.character;
  assert.equal(c.level, 25); assert.equal(c.gold, 7777); assert.equal(c.kills, 321);
  assert.deepEqual(c.mats, { iron:0, steel:0, mithril:0, dragonscale:0 });
  assert.equal(c.palette, "default");
  assert.equal(me.data.crafting.materials.length, 4);
  assert.equal(me.data.appearance.titles.length, TITLES.length);
});

test("dismantle yields materials by rarity", async () => {
  const token = await makeUser("disuser");
  const ch = __state.characters.disuser;
  const blue = item("blue","藍"), white = item("white","白","armor");
  ch.inv.push(blue, white);
  let r = await api("/api/dismantle", { itemId: blue.id }, token);
  assert.equal(r.status, 200);
  assert.equal(ch.mats.steel, 4); assert.equal(ch.mats.mithril, 1);
  r = await api("/api/dismantle", { itemId: white.id }, token);
  assert.equal(ch.mats.iron, 2);
  r = await api("/api/dismantle", { itemId: blue.id }, token); // 重複請求：物品已不存在
  assert.equal(r.status, 400);
  assert.equal(ch.mats.steel, 4);
});

test("craft: insufficient materials rejected, success consumes and grants affixed item", async () => {
  const token = await makeUser("craftuser");
  const ch = __state.characters.craftuser;
  ch.gold = 5000;
  let r = await api("/api/craft", { rar:"blue", slot:"weapon" }, token);
  assert.equal(r.status, 400); // 材料不足
  assert.equal(ch.gold, 5000); // 不扣金
  ch.mats.steel = 100; ch.mats.mithril = 20;
  // 85% 成功率：最多試 10 次應至少成功一次，且每次扣費正確
  let success = null;
  for (let i = 0; i < 10 && !success; i++){
    const before = { ...ch.mats, gold: ch.gold, inv: ch.inv.length };
    r = await api("/api/craft", { rar:"blue", slot:"armor" }, token);
    assert.equal(r.status, 200);
    assert.equal(ch.gold, before.gold - 800);
    if (r.data.success){
      success = r.data.item;
      assert.equal(ch.mats.steel, before.steel - 12);
      assert.equal(ch.mats.mithril, before.mithril - 2);
      assert.equal(ch.inv.length, before.inv + 1);
    } else {
      assert.equal(ch.mats.steel, before.steel - 6); // 失敗耗一半進位
      assert.equal(ch.mats.mithril, before.mithril - 1);
      assert.equal(ch.inv.length, before.inv);
    }
  }
  assert.ok(success, "10 次內應至少成功一次");
  assert.equal(success.rar, "blue");
  assert.equal(success.slot, "armor");
  assert.ok(success.affix, "合成裝帶詞綴");
  assert.ok(ch.crafts >= 1);
  r = await api("/api/craft", { rar:"red", slot:"weapon" }, token);
  assert.equal(r.status, 400); // 紅裝不可合成
});

test("title unlock/equip validation and palette purchase", async () => {
  const token = await makeUser("titleuser");
  const ch = __state.characters.titleuser;
  let r = await api("/api/title", { title:"wb1" }, token);
  assert.equal(r.status, 400); // 未解鎖屠龍者
  r = await api("/api/title", { title:"newbie" }, token);
  assert.equal(r.status, 200);
  assert.equal(ch.title, "newbie");
  ch.kills = 150;
  r = await api("/api/title", { title:"k100" }, token);
  assert.equal(r.status, 200);
  const me = await api("/api/me", null, token);
  assert.equal(me.data.appearance.titleName, "百人斬");
  assert.equal(me.data.appearance.titles.find(t=>t.id==="k100").unlocked, true);
  // 色票：金幣不足擋下、足夠購買並佩戴、重複佩戴不重扣
  ch.gold = 1000;
  r = await api("/api/palette", { palette:"crimson" }, token);
  assert.equal(r.status, 400); assert.equal(ch.gold, 1000);
  ch.gold = 5000;
  r = await api("/api/palette", { palette:"crimson" }, token);
  assert.equal(r.status, 200); assert.equal(ch.gold, 3000);
  assert.equal(ch.palette, "crimson");
  r = await api("/api/palette", { palette:"default" }, token);
  assert.equal(ch.gold, 3000);
  r = await api("/api/palette", { palette:"crimson" }, token);
  assert.equal(ch.gold, 3000); // 已擁有不重扣
  r = await api("/api/palette", { palette:"nope" }, token);
  assert.equal(r.status, 400);
});

test("title and palette sync to other players via state broadcast fields", async () => {
  const t1 = await makeUser("syncuser");
  const ch = __state.characters.syncuser;
  ch.gold = 9000; ch.kills = 600;
  await api("/api/title", { title:"k500" }, t1);
  await api("/api/palette", { palette:"azure" }, t1);
  const ws = new WebSocket(base.replace("http","ws") + "/ws?token=" + t1);
  const msgs = [];
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("ws timeout")), 4000);
    ws.onmessage = e => { const m = JSON.parse(e.data); msgs.push(m);
      if (m.type === "state" && m.players?.length){ clearTimeout(timer); resolve(); } };
    ws.onerror = reject;
  });
  const mePub = msgs.filter(m => m.type === "state").pop().players.find(p => p.name === "syncuser");
  assert.equal(mePub.title, "千錘百鍊");
  assert.equal(mePub.paletteColor, "#2563eb");
  assert.equal(mePub.weaponPlus, 0);
  ws.close();
});
