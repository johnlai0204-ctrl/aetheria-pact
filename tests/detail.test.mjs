// v3.3 角色與怪物精緻化：表情/髮束披風/技能姿勢/武器殘影、寵物與怪物
// 待機小動作、警戒逃跑受擊/BOSS 登場狂暴/死亡消散/連擊/稀有掉落光柱。
// 純前端時間函數動畫＋特效密度封頂，stub 實畫驗證無錯誤與數量上限。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Art = require("../src/art.js");
const game = readFileSync(new URL("../src/game.js", import.meta.url), "utf8");
const online = readFileSync(new URL("../online.html", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/ui.js", import.meta.url), "utf8");
const server = readFileSync(new URL("../server/server.mjs", import.meta.url), "utf8");
const BASE = 1700000000000;

function stubCtx() {
  let calls = 0;
  const grad = { addColorStop() { calls++; } };
  const ctx = { canvas: { width: 960, height: 600 } };
  for (const m of ["save","restore","translate","scale","rotate","beginPath","closePath",
    "moveTo","lineTo","quadraticCurveTo","arc","ellipse","rect","roundRect","fill","stroke",
    "fillRect","strokeRect","fillText","strokeText","setLineDash","drawImage","clip"])
    ctx[m] = () => { calls++; };
  ctx.createLinearGradient = () => { calls++; return grad; };
  ctx.createRadialGradient = () => { calls++; return grad; };
  return { ctx, get calls() { return calls; } };
}
// 找一個讓 cyclePulse 接近峰值的時刻（與 art.js 同公式）
function pulseNow(seedKey, period, start, dur) {
  const seed = Art.hashSeed(seedKey);
  const want = start + dur / 2; // cyclePulse 內 c=(now/1000+seed*period)%period
  const cur = ((BASE / 1000 + seed * period) % period + period) % period;
  let delta = (want - cur) % period;
  if (delta < 0) delta += period;
  return BASE + Math.round(delta * 1000);
}

test("v3.3 caps and animation helpers are deterministic and bounded", () => {
  assert.equal(Art.detailCap("hairStrands", "high"), 7);
  assert.equal(Art.detailCap("hairStrands", "low"), 4);
  assert.equal(Art.detailCap("trailGhosts", "off"), 0);
  assert.equal(Art.detailCap("deathBlobs", "high"), 14);
  assert.equal(Art.detailCap("deathDust", "low"), 9);
  assert.equal(Art.detailCap("lootSparkles", "off"), 0);
  assert.ok(Art.critFloaterScale(0, true) > 1.5);
  assert.ok(Art.critFloaterScale(0.5, true) < 1.15);
  assert.ok(Art.critFloaterScale(0, false) > 1.2); // v8.1 非暴擊也彈跳
  assert.ok(Art.critFloaterScale(0.6, false) < 1.01);
  assert.equal(Art.hashSeed("knight"), Art.hashSeed("knight"));
  assert.ok(Art.blinkAmount(pulseNow("knight", 3.7, 3.42, 0.22), Art.hashSeed("knight")) > 0.9);
});

test("heroes: 4 classes x idle/move/attack/hurt/low-hp/4 skill poses stub-draw", () => {
  for (const quality of ["high", "low", "off"]) {
    Art.beginLightingFrame(quality);
    const { ctx } = stubCtx();
    for (const cls of ["knight", "ranger", "warlock", "monarch"]) {
      const idleNow = pulseNow(cls, 11, 8.15, 1.25); // 伸懶腰峰值
      Art.drawHero(ctx, 200, 320, cls, 0, 1,
        { quality, now: idleNow, seed: cls, weaponRar: "purple", weaponPlus: 11 });
      Art.drawHero(ctx, 320, 320, cls, -3, 1,
        { quality, now: BASE, seed: cls, moving: true, speed: 1.2, wind: 0.6 });
      Art.drawHero(ctx, 440, 320, cls, 0, 1,
        { quality, now: BASE, seed: cls, atkAt: BASE - 120, weaponRar: "red" });
      Art.drawHero(ctx, 560, 320, cls, 0, -1,
        { quality, now: BASE, seed: cls, hurtAt: BASE - 100, hpRatio: 0.18 });
      for (let idx = 0; idx < 4; idx++)
        Art.drawHero(ctx, 680, 320, cls, 0, 1,
          { quality, now: BASE, seed: cls, skillIdx: idx, skillAt: BASE - 300,
            atkAt: BASE - 300, weaponRar: "blue", weaponPlus: 9 });
    }
    const stats = Art.getDetailStats();
    assert.equal(stats.heroes, 32, quality);
    assert.equal(stats.expressions, 32, quality);
    assert.ok(stats.idleActions >= 4, `${quality} stretch idle actions`);
    if (quality === "off") assert.equal(stats.trails, 0);
    else assert.ok(stats.trails > 0, `${quality} weapon trails`);
  }
  // 高密度繪製量 > 低 > 關（殘影/髮束/汗滴封頂實際生效）
  const callsFor = quality => {
    Art.beginLightingFrame(quality);
    const s = stubCtx();
    Art.drawHero(s.ctx, 300, 320, "knight", 0, 1,
      { quality, now: BASE, seed: "knight", atkAt: BASE - 120,
        hurtAt: BASE - 100, hpRatio: 0.2, weaponRar: "red", weaponPlus: 11 });
    return s.calls;
  };
  assert.ok(callsFor("high") > callsFor("low"));
  assert.ok(callsFor("low") > callsFor("off"));
});

const MONSTERS = [
  "圓耳野兔", "花斑鹿", "草原狐", "苔背熊", "史萊姆", "夜巡蝙蝠",
  "破牆蜘蛛", "骸骨兵", "蘑菇精", "蘆葦龜", "泥沼蟹", "彩虹鳥",
  "雲朵綿羊", "花精靈", "燈籠幽魂", "風車守衛", "斷柱魔像",
  "蒼穹古龍", "深海祭司王", "垂柳樹妖", "守護塔",
];

test("monsters: representative species x patrol/chase/flee/hurt stub-draw", () => {
  for (const quality of ["high", "low", "off"]) {
    Art.beginLightingFrame(quality);
    const { ctx } = stubCtx();
    for (const name of MONSTERS) {
      const seedKey = name + "||1000";
      const idleNow = pulseNow(seedKey, 6.5, 4.7, 1.35);
      const base = { name, x: 1000, y: 700, hp: 80, max: 100, level: 10,
        temper: "passive", state: "patrol", moving: false, face: 1,
        flashUntil: 0, stunUntil: 0, tower: name === "守護塔" };
      Art.drawMonster(ctx, base, idleNow, 900, { x: 300, y: 330 }, { quality });
      Art.drawMonster(ctx, { ...base, temper: "aggro", state: "chase", moving: true,
        alert: true, atkAt: BASE - 100 }, BASE, 900, { x: 430, y: 330 }, { quality });
      Art.drawMonster(ctx, { ...base, temper: "coward", state: "flee", moving: true,
        hp: 20 }, BASE, 900, { x: 560, y: 330 }, { quality });
      Art.drawMonster(ctx, { ...base, flashUntil: BASE + 100, hp: 45 },
        BASE, 900, { x: 690, y: 330 }, { quality, night: true });
    }
    const stats = Art.getDetailStats();
    assert.equal(stats.monsters, MONSTERS.length * 4, quality);
    assert.ok(stats.idleActions > 0, `${quality} species idle actions`);
    assert.ok(stats.expressions > 0, `${quality} state expressions`);
  }
});

test("boss entrance + enrage, death dissolve, loot pillar, combo caps", () => {
  for (const quality of ["high", "low", "off"]) {
    Art.beginLightingFrame(quality);
    const { ctx } = stubCtx();
    const boss = { name: "★風車守衛王", x: 1070, y: 240, hp: 20, max: 100,
      level: 61, boss: true, temper: "aggro", state: "chase", moving: true,
      face: 1, flashUntil: 0, stunUntil: 0, alert: true };
    Art.drawMonster(ctx, boss, BASE, 900, { x: 480, y: 340 },
      { quality, entranceAge: 420 }); // 登場＋低血狂暴同時
    const bannerOps = Art.drawBossEntrance(ctx, 480, 340, boss.name, 420, { quality });
    assert.ok(bannerOps >= 6 && bannerOps <= 14, `${quality} boss banner ops ${bannerOps}`);
    const deathOps = Art.drawDeathDissolve(ctx, 480, 340, 360,
      { quality, name: boss.name, boss: true });
    const cap = Art.detailCap("deathBlobs", quality) + Art.detailCap("deathDust", quality) + 1;
    assert.equal(deathOps, cap, `${quality} death dissolve cap`);
    const lootOps = Art.drawLootPillar(ctx, 560, 340, "red", 700, quality);
    assert.equal(lootOps, 3 + Art.detailCap("lootSparkles", quality));
    assert.equal(Art.drawCombo(ctx, 2, 100, { quality }), 0); // 3 連擊才顯示
    assert.ok(Art.drawCombo(ctx, 12, 100, { quality }) > 0);
    assert.equal(Art.drawCombo(ctx, 12, 3000, { quality }), 0); // 過期不畫
    assert.equal(Art.drawDeathDissolve(ctx, 0, 0, 99999, { quality }), 0);
    assert.equal(Art.drawLootPillar(ctx, 0, 0, "purple", 99999, quality), 0);
    const stats = Art.getDetailStats();
    assert.ok(stats.bossFx >= 2 && stats.deathFx >= 1 && stats.lootPillars >= 1);
  }
});

test("pets: 6 species idle actions + follow run stub-draw", () => {
  for (const quality of ["high", "low", "off"]) {
    Art.beginLightingFrame(quality);
    const { ctx } = stubCtx();
    for (const kind of ["cat", "dog", "bird", "slime", "fox", "cloudsheep"]) {
      const idleNow = pulseNow(kind, 7, 5.1, 1.45);
      Art.drawPet(ctx, 240, 340, kind, 1, 0, idleNow, { quality, seed: kind });
      Art.drawPet(ctx, 420, 340, kind, 1, 2, BASE,
        { quality, seed: kind, moving: true, speed: 1.5 }); // 加速小跑
      Art.drawPet(ctx, 600, 340, kind, -1, 0, BASE,
        { quality, seed: kind, moving: true, speed: 0.5 });
    }
    const stats = Art.getDetailStats();
    assert.equal(stats.pets, 18, quality);
    assert.ok(stats.idleActions >= 6, `${quality} pet idle actions`);
  }
  // 家園寵物散步也走同一 drawPet（idle 動作不拋錯）
  const { ctx } = stubCtx();
  Art.beginLightingFrame("high");
  Art.drawHome(ctx, 640, 400, { furniture: [], garden: [],
    pet: { kind: "cat", name: "小貓", lv: 3 } }, BASE, { quality: "high" });
});

test("integration: both clients wire detail states + combo/death/loot/boss + slow-mo setting", () => {
  assert.match(server, /export const VERSION = "8\.15"/);
  for (const src of [game, online]) {
    assert.match(src, /registerComboHit/);
    assert.match(src, /drawDeathDissolve/);
    assert.match(src, /drawLootPillar/);
    assert.match(src, /drawBossEntrance/);
    assert.match(src, /drawCombo/);
    assert.match(src, /critFloaterScale/);
    assert.match(src, /heroSkillIdx/);
    assert.match(src, /heroHurtAt/);
    assert.match(src, /slowMoIfEnabled/);
    assert.match(src, /hpRatio:/);
    assert.match(src, /v3\.3/);
  }
  assert.match(game, /deathFx\.push\(\{x:m\.x,y:m\.y,t:Date\.now\(\),name:m\.name,boss:!!m\.boss\}\)/);
  assert.match(game, /a\.atkAt=Date\.now\(\)/); // NPC 夥伴攻擊姿勢
  assert.match(online, /playerAnim\.get\(p\.name\)/); // 其他玩家移動/攻擊姿勢
  assert.match(ui, /slowMo:true/);
  assert.match(ui, /set-slowmo/);
  assert.match(ui, /擊殺慢動作/);
});
