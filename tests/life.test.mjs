import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-life-")), "data.json");
const { createServer, __state, __life, VERSION, FISH, RECIPES, LIFE_NODES,
  lifeExpNeed, cookRate } = await import("../server/server.mjs");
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
const chOf = u => __state.characters[u];
function teleportToNode(u, nodeId){
  const ch = chOf(u);
  const node = LIFE_NODES[ch.zone].find(n => n.id === nodeId);
  ch.x = node.x; ch.y = node.y;
  return node;
}

test("v2.5 config: fish tables, recipes, nodes per zone", () => {
  assert.equal(VERSION, "8.43");
  assert.equal(FISH.length, 5);
  assert.ok(FISH.every(t => t.length === 3)); // 普通/稀有/傳說
  assert.ok(FISH[4][0][2] > FISH[0][0][2]);   // 高階地圖魚價更高
  assert.equal(LIFE_NODES.length, 8); // v8.33
  assert.ok(LIFE_NODES.every(ns => ns.filter(n=>n.kind==="fish").length === 2
    && ns.some(n=>n.kind==="herb") && ns.some(n=>n.kind==="ore") && ns.some(n=>n.kind==="wood")));
  assert.ok(RECIPES.length >= 5);
  assert.ok(RECIPES.some(r => r.buff.kind === "atk")
    && RECIPES.some(r => r.buff.kind === "exp")
    && RECIPES.some(r => r.buff.kind === "regen"));
  assert.ok(cookRate(20, RECIPES[0]) > cookRate(1, RECIPES[0])); // 等級越高成功率越高
  assert.ok(cookRate(20, RECIPES[0]) <= 0.95);
});

test("fishing: proximity check, server timing judgement, catch + exp", async () => {
  const token = await makeUser("fisher");
  const ch = chOf("fisher");
  ch.x = 480; ch.y = 520; // 村莊，離釣點遠
  let r = await api("/api/life/fish/start", { nodeId:"z0-fish1" }, token);
  assert.equal(r.status, 400); // 太遠不能拋竿
  teleportToNode("fisher", "z0-fish1");
  r = await api("/api/life/fish/start", { nodeId:"z0-fish1" }, token);
  assert.equal(r.status, 200);
  assert.ok(r.data.biteIn >= 1200 && r.data.windowMs >= 800);
  // 太早收竿：失敗且不給魚
  r = await api("/api/life/fish/reel", {}, token);
  assert.equal(r.data.success, false);
  assert.equal(ch.lifeInv.length, 0);
  // 重新拋竿，把咬鉤時間撥到現在（伺服器判定窗內）→ 成功
  await api("/api/life/fish/start", { nodeId:"z0-fish1" }, token);
  __life.fishSessions.get("fisher").biteAt = Date.now() - 100;
  r = await api("/api/life/fish/reel", {}, token);
  assert.equal(r.data.success, true);
  assert.equal(ch.lifeInv.length, 1);
  assert.equal(ch.lifeInv[0].kind, "fish");
  assert.ok(ch.life.fish.exp > 0 || ch.life.fish.lv > 1); // 熟練度經驗
  assert.equal(ch.dailyLife, 1);
  // 太晚收竿：失敗
  await api("/api/life/fish/start", { nodeId:"z0-fish1" }, token);
  const sess = __life.fishSessions.get("fisher");
  sess.biteAt = Date.now() - sess.windowMs - 5000;
  r = await api("/api/life/fish/reel", {}, token);
  assert.equal(r.data.success, false);
  assert.equal(ch.lifeInv.length, 1);
});

test("gathering: yield, shared cooldown, exp", async () => {
  const token = await makeUser("gatherer");
  const ch = chOf("gatherer");
  teleportToNode("gatherer", "z0-herb");
  let r = await api("/api/life/gather", { nodeId:"z0-herb" }, token);
  assert.equal(r.status, 200);
  assert.ok(r.data.items.length >= 1 && r.data.items.length <= 3);
  assert.ok(r.data.items.every(i => i.kind === "herb"));
  assert.equal(ch.lifeInv.length, r.data.items.length);
  // 冷卻中不能再採（全服共享）
  r = await api("/api/life/gather", { nodeId:"z0-herb" }, token);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /刷新中/);
  // 撥快冷卻後可再採
  __life.gatherReadyAt.set("z0-herb", Date.now() - 1);
  r = await api("/api/life/gather", { nodeId:"z0-herb" }, token);
  assert.equal(r.status, 200);
  assert.ok(ch.life.gather.exp > 0 || ch.life.gather.lv > 1);
});

test("cooking: unlock level, ingredient check, success/fail, eat buff + expiry", async () => {
  const token = await makeUser("chef");
  const ch = chOf("chef");
  // 食材不足
  let r = await api("/api/life/cook", { recipeId:"grilled" }, token);
  assert.equal(r.status, 400);
  // 未解鎖配方（蒼穹盛宴需烹飪 Lv.8）
  r = await api("/api/life/cook", { recipeId:"feast" }, token);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /解鎖/);
  const give = (kind, tier, n) => { for (let i=0;i<n;i++) ch.lifeInv.push({
    id:"t"+kind+tier+i+Math.random(), kind, name:kind, icon:"🐟", rar:"white",
    rarName:"白", slot:"life", tier, price:10, weight:1 }); };
  // 失敗路徑：把成功率壓到必敗不可控，改驗證食材被消耗與結果欄位
  give("fish", 0, 2); give("herb", 0, 1);
  const before = ch.lifeInv.length;
  r = await api("/api/life/cook", { recipeId:"grilled" }, token);
  assert.equal(r.status, 200);
  assert.equal(typeof r.data.success, "boolean");
  if (r.data.success){
    assert.equal(ch.lifeInv.length, before - 3 + 1); // 耗 3 食材、得 1 食物
    assert.equal(ch.lifeInv[0].kind, "food");
  } else {
    assert.equal(ch.lifeInv.length, before - 3);     // 失敗食材耗損
  }
  // 成功路徑：烹飪拉滿等級（成功率 95%）多試幾次必有一次成功
  ch.life.cook.lv = 20;
  let food = ch.lifeInv.find(i => i.kind === "food");
  for (let tries = 0; !food && tries < 10; tries++){
    give("fish", 0, 2); give("herb", 0, 1);
    r = await api("/api/life/cook", { recipeId:"grilled" }, token);
    food = ch.lifeInv.find(i => i.kind === "food");
  }
  assert.ok(food, "烹飪應能成功產出食物");
  // 食用：攻擊 buff 生效（me.atk 上升），過期後失效
  const atkBefore = (await api("/api/me", null, token)).data.atk;
  r = await api("/api/life/eat", { itemId:food.id }, token);
  assert.equal(r.status, 200);
  assert.equal(ch.foodBuff.kind, "atk");
  const atkBuffed = (await api("/api/me", null, token)).data.atk;
  assert.ok(atkBuffed > atkBefore, `buff 後攻擊應上升 ${atkBefore} -> ${atkBuffed}`);
  ch.foodBuff.until = Date.now() - 1; // 過期
  const atkAfter = (await api("/api/me", null, token)).data.atk;
  assert.equal(atkAfter, atkBefore);
  const me = (await api("/api/me", null, token)).data;
  assert.equal(me.life.foodBuff, null);
  assert.equal(me.life.skills.length, 3);
  assert.ok(me.life.recipes.length >= 5);
});

test("life skill level up via exp curve", async () => {
  const token = await makeUser("leveler");
  const ch = chOf("leveler");
  ch.life.fish.exp = lifeExpNeed(1) - 1; // 差 1 經驗升級
  teleportToNode("leveler", "z0-fish2");
  await api("/api/life/fish/start", { nodeId:"z0-fish2" }, token);
  __life.fishSessions.get("leveler").biteAt = Date.now() - 100;
  const r = await api("/api/life/fish/reel", {}, token);
  assert.equal(r.data.success, true);
  assert.equal(ch.life.fish.lv, 2);
});

test("market: list/buy life items + kind search; sell to merchant", async () => {
  const t1 = await makeUser("seller1");
  const t2 = await makeUser("buyer1");
  const seller = chOf("seller1"), buyer = chOf("buyer1");
  seller.lifeInv.push({ id:"fishX1", kind:"fish", name:"小溪魚", icon:"🐟", rar:"white",
    rarName:"白", slot:"life", tier:0, price:8, weight:1 });
  let r = await api("/api/market/list", { itemId:"fishX1", price:30 }, t1);
  assert.equal(r.status, 201);
  assert.equal(seller.lifeInv.length, 0);
  // 類別搜尋：fish 找得到、gear 找不到、food 找不到
  let m = await api("/api/market?kind=fish");
  assert.ok(m.data.listings.some(l => l.item.name === "小溪魚"));
  m = await api("/api/market?kind=gear");
  assert.ok(!m.data.listings.some(l => l.item.name === "小溪魚"));
  m = await api("/api/market?kind=food");
  assert.ok(!m.data.listings.some(l => l.item.name === "小溪魚"));
  // 買家買入進生活背包
  const listing = (await api("/api/market?kind=fish")).data.listings[0];
  buyer.gold = 1000;
  r = await api("/api/market/buy", { listingId:listing.id }, t2);
  assert.equal(r.status, 200);
  assert.equal(buyer.lifeInv.length, 1);
  assert.equal(buyer.inv.length, 0);
  // 賣給商人
  const goldBefore = buyer.gold;
  r = await api("/api/sell", { itemId:buyer.lifeInv[0].id }, t2);
  assert.equal(r.status, 200);
  assert.equal(buyer.gold, goldBefore + 8);
  assert.equal(buyer.lifeInv.length, 0);
  // 生活物品不能洗練/穿戴
  buyer.lifeInv.push({ id:"herbX1", kind:"herb", name:"平原香草", icon:"🌿", rar:"white",
    rarName:"白", slot:"life", tier:0, price:6, weight:1 });
  r = await api("/api/reroll", { itemId:"herbX1" }, t2);
  assert.equal(r.status, 400);
  r = await api("/api/equip", { itemId:"herbX1" }, t2);
  assert.equal(r.status, 400);
});

test("daily life quest + old save migration", async () => {
  const token = await makeUser("oldsave");
  const ch = chOf("oldsave");
  // 模擬 v2.3 舊存檔：刪掉生活欄位
  delete ch.life; delete ch.lifeInv; delete ch.foodBuff; delete ch.dailyLife;
  const me = (await api("/api/me", null, token)).data;
  assert.equal(me.version, "8.43");
  assert.equal(ch.life.fish.lv, 1);
  assert.deepEqual(ch.lifeInv, []);
  assert.equal(ch.foodBuff, null);
  // 每日生活任務：做滿 5 次可領
  ch.dailyLife = 5; ch.dailyDate = new Date().toDateString(); ch.dailyClaimed = [];
  const goldBefore = ch.gold;
  const r = await api("/api/daily/claim", {}, token);
  assert.equal(r.status, 200);
  assert.ok(r.data.claimed.includes("dlife5"));
  assert.ok(ch.gold > goldBefore);
});
