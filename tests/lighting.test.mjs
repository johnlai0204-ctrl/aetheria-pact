// v3.1 光影氛圍包：接觸/長投影、環境光、動態光、色彩分級、前景景深、
// 特效密度（高/低/關）實際控制光影層、數量上限與 stub 實畫無錯誤。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Art = require("../src/art.js");
const game = readFileSync(new URL("../src/game.js", import.meta.url), "utf8");
const online = readFileSync(new URL("../online.html", import.meta.url), "utf8");
const NOW = 1700000000000;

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

const SCENES = [
  [{ id: "plain", rec: 1 }, null], [{ id: "swamp", rec: 8 }, null],
  [{ id: "ruin", rec: 18 }, null], [{ id: "mine", rec: 30 }, null],
  [{ id: "cloud", rec: 45 }, null], [{ id: "plain", rec: 1 }, "dungeon"],
  [{ id: "plain", rec: 1 }, "onsen"], [{ id: "plain", rec: 1 }, "siege"],
  [{ id: "plain", rec: 1 }, "arena"],
];

function drawScene(z, mode, quality) {
  const { ctx } = stubCtx();
  const cam = mode ? { fit: true, x: 0, y: 0 } : Art.Iso.cameraFor(1070, 800, null);
  Art.beginLightingFrame(quality);
  Art.drawGround(ctx, z, mode, cam, NOW, { quality });
  const scenery = Art.isoScenery(z, mode);
  const shadows = Art.drawSceneryShadows(ctx, z, mode, cam, { quality, scenery });
  const env = Art.drawEnvironmentLight(ctx, z, mode, cam, NOW,
    { quality, scenery, nodes: [{ x: 900, y: 760, kind: "fish" }, { x: 1300, y: 700, kind: "fish" }] });
  if (!mode) Art.drawFestival(ctx, cam, NOW, { quality });
  for (const item of scenery) {
    const p = Art.Iso.project(item.x, item.y, cam);
    if (Art.Iso.inView(p, 170))
      Art.drawIsoScenery(ctx, item, cam, 1, { quality, skipShadow: true });
  }
  Art.drawHero(ctx, 480, 330, "knight", -3, 1,
    { weaponRar: "purple", weaponPlus: 11, quality });
  Art.drawMonster(ctx, { name: "野狼", x: 1120, y: 760, flashUntil: NOW + 100,
    stunUntil: 0, moving: true, boss: false }, NOW, 1070, { x: 560, y: 330 }, { quality });
  Art.drawPet(ctx, 430, 350, "cat", 1, 3, NOW, { quality });
  const glows = Art.drawAmbientGlows(ctx, z, mode, cam, NOW, { quality, scenery });
  const grade = Art.drawColorGrade(ctx, z, mode, NOW, { quality });
  const fg = Art.drawForeground(ctx, z, mode, cam, NOW, { quality });
  const motes = Art.drawAmbientMotes(ctx, z, mode, NOW, { quality });
  return { shadows, env, glows, grade, fg, motes, stats: Art.getLightingStats() };
}

test("v3.1 profiles: every scene has its own color temperature", () => {
  for (const [z, mode] of SCENES) {
    const key = Art.sceneKey(z, mode);
    const prof = Art.LIGHT_PROFILES[key];
    assert.ok(prof, key);
    assert.match(prof.warm, /^rgba\(/); assert.match(prof.cool, /^rgba\(/);
    assert.ok(prof.gradeWarm > 0 && prof.gradeCool > 0);
  }
  // 平原暖陽 vs 副本深藍 vs 溫泉夜色：色溫確實不同
  assert.notEqual(Art.LIGHT_PROFILES.plain.cool, Art.LIGHT_PROFILES.dungeon.cool);
  assert.ok(Art.LIGHT_PROFILES.onsen.gradeCool > Art.LIGHT_PROFILES.arena.gradeCool);
  assert.equal(Art.normalizeQuality("high"), "high");
  assert.equal(Art.normalizeQuality("low"), "low");
  assert.equal(Art.normalizeQuality("off"), "off");
  assert.equal(Art.normalizeQuality(undefined), "high");
  assert.equal(Art.qualityScale("off"), 0);
  assert.equal(Art.qualityScale("low"), 0.35);
  assert.equal(Art.qualityScale("high"), 1);
});

test("stub-draw every scene at high/low/off without errors, caps respected", () => {
  for (const [z, mode] of SCENES) {
    const high = drawScene(z, mode, "high");
    assert.ok(high.shadows > 0, `${z.id}/${mode} scenery shadows`);
    assert.ok(high.env.dapples > 0 && high.env.dapples <= 42);
    assert.ok(high.env.beams >= 1 && high.env.beams <= 4);
    assert.ok(high.env.sparkles <= 30);
    assert.ok(high.glows <= 20);
    assert.equal(high.grade, 1); assert.ok(high.fg > 0); assert.equal(high.motes, 26);

    const low = drawScene(z, mode, "low");
    assert.ok(low.env.dapples <= 16 && low.env.beams <= 2 && low.env.sparkles <= 12);
    assert.ok(low.glows <= 8); assert.equal(low.motes, 9);
    assert.ok(low.stats.drawOps < high.stats.drawOps,
      `${z.id}/${mode} low ${low.stats.drawOps} < high ${high.stats.drawOps}`);

    const off = drawScene(z, mode, "off");
    assert.equal(off.shadows, 0); // 長投影關閉
    assert.deepEqual(off.env, { dapples: 0, beams: 0, sparkles: 0 });
    assert.equal(off.glows, 0); assert.equal(off.grade, 0);
    assert.equal(off.fg, 0); assert.equal(off.motes, 0);
    assert.ok(off.stats.shadows > 0); // 接觸陰影保留（角色不漂浮）
    assert.ok(off.stats.drawOps < low.stats.drawOps);
  }
});

test("dynamic lights: queue cap, expiry, pillar, off switch", () => {
  const { ctx } = stubCtx();
  const cam = Art.Iso.cameraFor(1070, 800, null);
  Art.clearDynamicLights(); Art.beginLightingFrame("high");
  for (let i = 0; i < 40; i++)
    Art.addLight({ x: 1000 + i * 4, y: 760, color: "rgba(255,224,160,1)",
      radius: 140, strength: 0.5, life: 600, t: NOW, pillar: i === 39 });
  assert.equal(Art.getLightingStats().queuedLights, Art.MAX_DYNAMIC_LIGHTS);
  const drawn = Art.drawDynamicLights(ctx, cam, NOW + 200, { quality: "high" });
  assert.ok(drawn > 0 && drawn <= Art.MAX_DYNAMIC_LIGHTS);
  const drawnLow = Art.drawDynamicLights(ctx, cam, NOW + 220, { quality: "low" });
  assert.ok(drawnLow <= 10);
  // 過期自動清除
  assert.equal(Art.drawDynamicLights(ctx, cam, NOW + 5000, { quality: "high" }), 0);
  assert.equal(Art.getLightingStats().queuedLights, 0);
  // 特效關閉：不入列、不繪製
  Art.beginLightingFrame("off");
  assert.equal(Art.addLight({ x: 1070, y: 800, t: NOW }), null);
  Art.beginLightingFrame("high");
  Art.addLight({ x: 1070, y: 800, t: NOW, life: 600 });
  assert.equal(Art.drawDynamicLights(ctx, cam, NOW + 100, { quality: "off" }), 0);
  Art.clearDynamicLights();
});

test("contact shadow lift + home/furniture/pet lighting stub-draw", () => {
  const { ctx } = stubCtx();
  Art.beginLightingFrame("high");
  Art.shadow(ctx, 200, 300, 24, { lift: 0 });
  Art.shadow(ctx, 300, 300, 24, { lift: 22 }); // 跳躍：更大更淡（不拋錯）
  Art.longShadow(ctx, 400, 300, 42, 90, {});
  Art.longShadow(ctx, 500, 300, 42, 90, { quality: "off" }); // 關閉跳過
  assert.ok(Art.getLightingStats().shadows >= 3);
  for (const q of ["high", "low", "off"]) {
    Art.beginLightingFrame(q);
    Art.drawHome(ctx, 640, 400, {
      furniture: [{ fid: "lamp", x: 2, y: 1 }, { fid: "fireplace", x: 4, y: 2 },
        { fid: "newyear-arch", x: 5, y: 3 }, { fid: "fountain", x: 1, y: 3 }],
      garden: [{ seedId: "sunflower", icon: "🌻", ready: true, progress: 1 }],
      pet: { kind: "fox", name: "小狐", lv: 5 },
    }, NOW, { quality: q });
    for (const kind of ["cat", "dog", "bird", "slime", "fox", "cloudsheep"])
      Art.drawPet(ctx, 200, 300, kind, 1, 2, NOW, { quality: q });
    for (const cls of ["knight", "ranger", "warlock", "monarch"])
      Art.drawHero(ctx, 300, 320, cls, -2, 1, { quality: q, weaponPlus: 9 });
  }
});

test("static scenery shadow layer cache: small camera moves only blit", () => {
  const layer = stubCtx();
  globalThis.document = { createElement: () => ({ width: 0, height: 0,
    getContext: () => layer.ctx }) };
  try {
    const { ctx } = stubCtx();
    const z = { id: "plain", rec: 1 };
    const cam1 = Art.Iso.cameraFor(1070, 800, null);
    Art.beginLightingFrame("high");
    const n1 = Art.drawSceneryShadows(ctx, z, null, cam1, { quality: "high" });
    assert.ok(n1 > 10); // v5.7 地圖放大一倍，視野內景物變少
    assert.equal(Art.getLightingStats().shadowCacheMisses, 1);
    const layerCalls = layer.calls;
    // 鏡頭小幅移動：命中快取，只 drawImage 平移，不重畫陰影層
    const cam2 = { cx: cam1.cx + 18, cy: cam1.cy + 10, scale: Art.Iso.SCALE };
    Art.drawSceneryShadows(ctx, z, null, cam2, { quality: "high" });
    assert.equal(Art.getLightingStats().shadowCacheHits, 1);
    assert.equal(layer.calls, layerCalls);
    // 鏡頭大跳/換密度：重畫
    const cam3 = { cx: cam1.cx + 500, cy: cam1.cy, scale: Art.Iso.SCALE };
    Art.drawSceneryShadows(ctx, z, null, cam3, { quality: "low" });
    assert.ok(Art.getLightingStats().shadowCacheMisses >= 2);
  } finally { delete globalThis.document; }
});

test("integration: both clients wire lighting layers + triggers + particle cap", () => {
  for (const src of [game, online]) {
    assert.match(src, /beginLightingFrame\(fxQ\)/);
    assert.match(src, /drawSceneryShadows/);
    assert.match(src, /drawEnvironmentLight/);
    assert.match(src, /drawAmbientGlows/);
    assert.match(src, /drawDynamicLights/);
    assert.match(src, /drawColorGrade/);
    assert.match(src, /drawForeground/);
    assert.match(src, /drawAmbientMotes/);
    assert.match(src, /function skillLight/);
    assert.match(src, /particles\.length>420/);
    assert.match(src, /skipShadow:true/);
    assert.match(src, /v3\.3/);
  }
  // 技能/爆擊/升級光柱/傳送/煙火觸發點
  assert.match(game, /skillLight\(S\.x,S\.y,S\.cls,3,true\); \/\/ 升級光柱/);
  assert.match(game, /skillLight\(S\.x,S\.y,S\.cls,2,true\)/);
  assert.match(online, /skillLight\(p\.x,p\.y,p\.cls,3,true\)/);
  assert.match(online, /skillLight\(p\.x,p\.y,p\.cls,2,true\)/);
});
