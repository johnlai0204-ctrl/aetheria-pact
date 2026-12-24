import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-home-")), "data.json");
const { createServer, __state, VERSION, FURNITURE, SEEDS, PET_SPECIES,
  homeLevelOf, restBuffPct, petBonusPct, petExpNeed } = await import("../server/server.mjs");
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

test("v2.5 config: furniture/seeds/pets catalogs + balance caps", () => {
  assert.equal(VERSION, "8.36");
  assert.ok(FURNITURE.length >= 12);
  assert.ok(FURNITURE.filter(f=>!f.event).every(f => f.price > 0 && f.comfort > 0));
  assert.ok(FURNITURE.filter(f=>f.event).every(f => f.price === 0 && f.comfort > 0)); // v2.9 活動家具
  assert.ok(SEEDS.length >= 5);
  // 種植收益低於生活系統：售價約種子價 2.4 倍但成長時間拉長（每小時收益有限）
  for (const sd of SEEDS) assert.ok(sd.sellPrice / sd.seedPrice <= 2.5);
  assert.ok(PET_SPECIES.length >= 6);
  // 寵物加成克制：攻擊類上限 +5%
  assert.equal(petBonusPct("cat", 20), 5);
  assert.equal(petBonusPct("cat", 1), 3);
  assert.ok(petBonusPct("dog", 20) <= 10);
  assert.ok(petBonusPct("fox", 20) <= 3.5);
  assert.equal(homeLevelOf(0), 1);
  assert.ok(homeLevelOf(220) === 6);
  assert.ok(restBuffPct(10000) <= 12);
});

test("furniture: buy, place, collision, comfort + home level, unplace", async () => {
  const token = await makeUser("homie");
  const ch = chOf("homie"); ch.gold = 100000;
  let r = await api("/api/home/buy-furniture", { fid:"nope" }, token);
  assert.equal(r.status, 400);
  r = await api("/api/home/buy-furniture", { fid:"bed" }, token);
  assert.equal(r.status, 200);
  const bed = r.data.item;
  assert.equal(ch.gold, 100000 - 2000);
  // 未擺放不計舒適度
  let me = (await api("/api/me", null, token)).data;
  assert.equal(me.home.comfort, 0);
  r = await api("/api/home/place", { itemId:bed.id, x:2, y:1 }, token);
  assert.equal(r.status, 200);
  assert.equal(r.data.comfort, 11);
  // 同格衝突
  const r2 = await api("/api/home/buy-furniture", { fid:"chair" }, token);
  r = await api("/api/home/place", { itemId:r2.data.item.id, x:2, y:1 }, token);
  assert.equal(r.status, 400);
  // 超出範圍
  r = await api("/api/home/place", { itemId:r2.data.item.id, x:99, y:0 }, token);
  assert.equal(r.status, 400);
  // 移動家具
  r = await api("/api/home/place", { itemId:bed.id, x:3, y:2 }, token);
  assert.equal(r.status, 200);
  // 收回
  r = await api("/api/home/unplace", { itemId:bed.id }, token);
  assert.equal(r.data.comfort, 0);
  me = (await api("/api/me", null, token)).data;
  assert.equal(me.home.catalog.length, FURNITURE.length);
  assert.equal(me.home.garden.length, 6);
});

test("rest buff: daily claim heals + exp buff, second claim blocked", async () => {
  const token = await makeUser("rester");
  const ch = chOf("rester"); ch.gold = 100000; ch.hp = 1;
  // 先擺滿舒適度家具
  for (const fid of ["treehouse","hottub","fountain"]){
    const r = await api("/api/home/buy-furniture", { fid }, token);
    await api("/api/home/place", { itemId:r.data.item.id,
      x:ch.home.furniture.length, y:0 }, token);
  }
  let r = await api("/api/home/rest", {}, token);
  assert.equal(r.status, 200);
  assert.ok(r.data.pct > 3 && r.data.pct <= 12);
  assert.ok(ch.hp > 100); // 全回復
  assert.ok(ch.homeBuff && ch.homeBuff.until > Date.now());
  const me = (await api("/api/me", null, token)).data;
  assert.ok(me.home.homeBuff.leftSec > 3500);
  assert.equal(me.home.restClaimedToday, true);
  r = await api("/api/home/rest", {}, token);
  assert.equal(r.status, 400); // 每日一次
});

test("garden: buy seed, plant, water speeds up, harvest to lifeInv", async () => {
  const token = await makeUser("farmer");
  const ch = chOf("farmer"); ch.gold = 10000;
  let r = await api("/api/home/plant", { plot:0, seedId:"sunflower" }, token);
  assert.equal(r.status, 400); // 沒種子
  r = await api("/api/home/seed/buy", { seedId:"sunflower" }, token);
  assert.equal(r.status, 200);
  r = await api("/api/home/plant", { plot:0, seedId:"sunflower" }, token);
  assert.equal(r.status, 200);
  assert.equal(ch.seeds.sunflower, 0);
  r = await api("/api/home/plant", { plot:0, seedId:"sunflower" }, token);
  assert.equal(r.status, 400); // 已種
  // 未成熟不能收
  r = await api("/api/home/harvest", { plot:0 }, token);
  assert.equal(r.status, 400);
  // 澆水：剩餘時間縮短 30%，只能澆一次
  const before = ch.home.garden[0].readyAt;
  r = await api("/api/home/water", { plot:0 }, token);
  assert.equal(r.status, 200);
  assert.ok(ch.home.garden[0].readyAt < before);
  r = await api("/api/home/water", { plot:0 }, token);
  assert.equal(r.status, 400);
  // 撥快時間（離線成長同理：時間戳判定）→ 收成進生活背包
  ch.home.garden[0].readyAt = Date.now() - 1;
  const invBefore = ch.lifeInv.length;
  r = await api("/api/home/harvest", { plot:0 }, token);
  assert.equal(r.status, 200);
  assert.equal(ch.lifeInv.length, invBefore + 1);
  assert.equal(ch.lifeInv[ch.lifeInv.length-1].name, "向日葵");
  assert.equal(ch.home.garden[0].seedId, null);
});

test("visit: readonly home, message, like daily caps, no self-like", async () => {
  const tOwner = await makeUser("owner1");
  const tGuest = await makeUser("guest1");
  const owner = chOf("owner1"); owner.gold = 50000;
  const buy = await api("/api/home/buy-furniture", { fid:"sofa" }, tOwner);
  await api("/api/home/place", { itemId:buy.data.item.id, x:1, y:1 }, tOwner);
  let r = await api("/api/home/visit?name=owner1", null, tGuest);
  assert.equal(r.status, 200);
  assert.equal(r.data.home.owner, "owner1");
  assert.equal(r.data.home.furniture.length, 1);
  assert.equal(r.data.mine, false);
  r = await api("/api/home/visit?name=nobody", null, tGuest);
  assert.equal(r.status, 404);
  // 留言
  r = await api("/api/home/message", { name:"owner1", text:"好溫馨的家！" }, tGuest);
  assert.equal(r.status, 200);
  assert.equal(owner.home.messages.length, 1);
  assert.equal(owner.home.messages[0].from, "guest1");
  // 點讚 + 重複擋 + 自己擋
  r = await api("/api/home/like", { name:"owner1" }, tGuest);
  assert.equal(r.status, 200);
  assert.equal(owner.home.likes, 1);
  r = await api("/api/home/like", { name:"owner1" }, tGuest);
  assert.equal(r.status, 400);
  r = await api("/api/home/like", { name:"owner1" }, tOwner);
  assert.equal(r.status, 400);
  // 熱門家園列表
  r = await api("/api/home/list", null, tGuest);
  assert.ok(r.data.homes.some(h => h.owner === "owner1"));
});

test("pets: buy egg, hatch, feed level up, bonus applies, rename, active", async () => {
  const token = await makeUser("petlover");
  const ch = chOf("petlover"); ch.gold = 100000;
  let r = await api("/api/pet/hatch", {}, token);
  assert.equal(r.status, 400); // 沒蛋
  r = await api("/api/pet/buy-egg", {}, token);
  assert.equal(r.status, 200);
  assert.equal(ch.petEggs, 1);
  r = await api("/api/pet/hatch", {}, token);
  assert.equal(r.status, 200);
  assert.equal(ch.pets.length, 1);
  assert.equal(ch.petActive, ch.pets[0].id); // 第一隻自動出戰
  const pet = ch.pets[0];
  // 強制改成小貓驗證攻擊加成生效
  pet.kind = "cat"; ch.level = 30; // 拉高基礎攻擊避免取整吃掉 3%
  const atkWith = (await api("/api/me", null, token)).data.atk;
  await api("/api/pet/active", { petId:null }, token);
  const atkWithout = (await api("/api/me", null, token)).data.atk;
  assert.ok(atkWith > atkWithout, `寵物攻擊加成應生效 ${atkWithout} -> ${atkWith}`);
  await api("/api/pet/active", { petId:pet.id }, token);
  // 餵食：魚 -> 經驗/親密度，餵到升級
  const giveFish = () => ch.lifeInv.push({ id:"f"+Math.random(), kind:"fish",
    name:"小溪魚", icon:"🐟", rar:"white", rarName:"白", slot:"life", tier:0,
    price:8, weight:1 });
  pet.exp = petExpNeed(1) - 1;
  giveFish();
  r = await api("/api/pet/feed", { petId:pet.id, itemId:ch.lifeInv[0].id }, token);
  assert.equal(r.status, 200);
  assert.equal(pet.lv, 2);
  assert.ok(pet.intimacy >= 1);
  // 不能餵非食物
  ch.lifeInv.push({ id:"h1", kind:"herb", name:"香草", icon:"🌿", rar:"white",
    rarName:"白", slot:"life", tier:0, price:6, weight:1 });
  r = await api("/api/pet/feed", { petId:pet.id, itemId:"h1" }, token);
  assert.equal(r.status, 400);
  // 改名
  r = await api("/api/pet/rename", { petId:pet.id, name:"小橘" }, token);
  assert.equal(r.status, 200);
  assert.equal(pet.name, "小橘");
  r = await api("/api/pet/rename", { petId:pet.id, name:"名字太長了啦啦啦啦" }, token);
  assert.equal(r.status, 400);
  const me = (await api("/api/me", null, token)).data;
  assert.equal(me.pet.pets.length, 1);
  assert.equal(me.pet.species.length, PET_SPECIES.length);
});

test("old save migration: v2.4 char gets home/pets defaults, progress kept", async () => {
  const token = await makeUser("oldhome");
  const ch = chOf("oldhome");
  ch.level = 33; ch.gold = 7777; ch.kills = 500;
  delete ch.home; delete ch.seeds; delete ch.homeBuff;
  delete ch.pets; delete ch.petActive; delete ch.petEggs;
  delete ch.homeLikesGiven; delete ch.homeMsgsGiven;
  const me = (await api("/api/me", null, token)).data;
  assert.equal(me.version, "8.36");
  assert.equal(ch.level, 33);
  assert.equal(ch.gold, 7777);
  assert.deepEqual(ch.home.furniture, []);
  assert.equal(ch.home.garden.length, 6);
  assert.deepEqual(ch.pets, []);
  assert.equal(ch.petEggs, 0);
  assert.equal(me.home.comfort, 0);
  assert.equal(me.pet.eggs, 0);
  // 壞資料清理：未知家具/寵物種類、同格重疊
  ch.home.furniture = [{ id:"a", fid:"bed", x:1, y:1 },
    { id:"b", fid:"sofa", x:1, y:1 }, { id:"c", fid:"unknown", x:0, y:0 }];
  ch.pets = [{ id:"p1", kind:"dragon", name:"x", lv:99 },
    { id:"p2", kind:"dog", name:"旺財", lv:99, exp:0, intimacy:5 }];
  ch.petActive = "p1";
  await api("/api/me", null, token);
  assert.equal(ch.home.furniture.length, 2);
  assert.equal(ch.home.furniture[1].x, null); // 重疊收回
  assert.equal(ch.pets.length, 1);
  assert.equal(ch.pets[0].lv, 20); // 等級夾限
  assert.equal(ch.petActive, "p2");
});
