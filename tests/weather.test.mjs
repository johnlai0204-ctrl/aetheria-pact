// v3.2 天氣＋晝夜：加速時鐘/時段過渡、種子天氣一致性與各地圖傾向、
// 轉換平滑/雨後彩虹/雷電、玩法加成、跨年夜強制夜空、特效密度封頂、
// stub 實畫各天氣無錯誤、雙端與伺服器接線。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const W = require("../src/weather.js");
const game = readFileSync(new URL("../src/game.js", import.meta.url), "utf8");
const online = readFileSync(new URL("../online.html", import.meta.url), "utf8");
const index = readFileSync(new URL("../single.html", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/ui.js", import.meta.url), "utf8");
const audio = readFileSync(new URL("../src/audio.js", import.meta.url), "utf8");
const server = readFileSync(new URL("../server/server.mjs", import.meta.url), "utf8");

function stubCtx() {
  let calls = 0;
  const grad = { addColorStop() { calls++; } };
  const ctx = { canvas: { width: 960, height: 600 } };
  for (const m of ["save", "restore", "translate", "scale", "rotate", "beginPath",
    "closePath", "moveTo", "lineTo", "quadraticCurveTo", "arc", "ellipse", "rect",
    "roundRect", "fill", "stroke", "fillRect", "strokeRect", "fillText",
    "strokeText", "setLineDash", "drawImage", "clip"])
    ctx[m] = () => { calls++; };
  ctx.createLinearGradient = () => { calls++; return grad; };
  ctx.createRadialGradient = () => { calls++; return grad; };
  return { ctx, get calls() { return calls; } };
}
// 找一段指定天氣的段首時間（掃描確定性種子）
function findSegment(zone, weather, from = 200000) {
  for (let seg = from; seg < from + 4000; seg++)
    if (W.weatherOfSegment(zone, seg) === weather) return seg;
  throw new Error("segment not found " + zone + " " + weather);
}
const segTime = (seg, offsetMs = 120000) => seg * W.SEGMENT_MS + offsetMs;

test("clock: accelerated 2.5min=1h, phases and smooth light transitions", () => {
  const t0 = Date.UTC(2026, 5, 1, 0, 0, 0);
  assert.ok(Math.abs(((W.gameHour(t0 + W.GAME_HOUR_MS) - W.gameHour(t0) + 24) % 24) - 1) < 1e-9);
  assert.equal(W.phaseOf(6).id, "dawn");
  assert.equal(W.phaseOf(10).id, "day");
  assert.equal(W.phaseOf(17.5).id, "dusk");
  assert.equal(W.phaseOf(20).id, "night");
  assert.equal(W.phaseOf(2).id, "deep");
  assert.ok(W.lightAt(12).darkness < 0.05, "noon bright");
  assert.ok(W.lightAt(0).darkness > 0.85, "midnight dark");
  assert.ok(W.lightAt(17.5).warm > 0.8, "dusk warm");
  // 過渡連續：相鄰 6 分鐘遊戲時間 darkness 變化有界（不跳變）
  for (let h = 0; h < 24; h += 0.1)
    assert.ok(Math.abs(W.lightAt(h + 0.1).darkness - W.lightAt(h).darkness) < 0.12, "h=" + h);
  // 台灣真實時間模式
  const taipeiNoon = Date.UTC(2026, 5, 1, 4, 0, 0); // 台灣 12:00
  assert.equal(W.taipeiHour(taipeiNoon), 12);
  assert.equal(W.envAt(taipeiNoon, "plain", null, { clockMode: "real" }).phase.id, "day");
});

test("weather seed: deterministic, per-zone tendencies, smooth transition", () => {
  const now = Date.UTC(2026, 5, 1, 3, 21, 0);
  for (const z of W.ZONE_IDS) {
    const a = W.envAt(now, z, null), b = W.envAt(now, z, null);
    assert.equal(a.weather.id, b.weather.id, z + " deterministic");
    assert.equal(a.intensity, b.intensity);
  }
  // 傾向統計（20000 段）：沼澤雨霧多於平原、礦坑雨少、雲端雪多、平原晴多
  const count = (zone, ids) => {
    let n = 0;
    for (let seg = 0; seg < 20000; seg++)
      if (ids.includes(W.weatherOfSegment(zone, seg))) n++;
    return n / 20000;
  };
  assert.ok(count("swamp", ["rain", "storm", "fog"]) > count("plain", ["rain", "storm", "fog"]) + 0.2);
  assert.ok(count("mine", ["rain", "storm"]) < 0.13);
  assert.ok(count("cloud", ["snow"]) > 0.12);
  assert.ok(count("plain", ["clear"]) > count("swamp", ["clear"]) + 0.2);
  assert.equal(count("swamp", ["snow"]), 0);
  // 轉換平滑：段首 blend 由 0 漸入，強度漸強
  let seg = findSegment("plain", "rain");
  while (W.weatherOfSegment("plain", seg - 1) === "rain") seg = findSegment("plain", "rain", seg + 1);
  const early = W.envAt(segTime(seg, 2000), "plain", null);
  const late = W.envAt(segTime(seg, 200000), "plain", null);
  assert.ok(early.blend < 0.2 && late.blend === 1);
  assert.ok(early.intensity < late.intensity);
});

test("rainbow after rain and deterministic lightning in storm", () => {
  // 找「雨→晴」且白天的段
  let found = null;
  for (let seg = 200000; seg < 210000 && !found; seg++) {
    const prev = W.weatherOfSegment("plain", seg - 1), cur = W.weatherOfSegment("plain", seg);
    if ((prev === "rain" || prev === "storm") && (cur === "clear" || cur === "cloudy")) {
      const env = W.envAt(segTime(seg, 60000), "plain", null);
      if (env.darkness < 0.4) found = env;
    }
  }
  assert.ok(found && found.rainbow > 0, "rainbow after rain in daylight");
  // 雷陣雨：掃描必有閃光時刻且 thunderId 穩定
  const seg = findSegment("swamp", "storm");
  let bolt = null;
  for (let ms = 60000; ms < W.SEGMENT_MS - 60000 && !bolt; ms += 250) {
    const env = W.envAt(segTime(seg, ms), "swamp", null);
    if (env.lightning > 0) bolt = env;
  }
  assert.ok(bolt && bolt.thunderId, "lightning flash exists in storm");
  assert.equal(W.envAt(segTime(seg, 60000), "plain", null).lightning >= 0, true);
});

test("bonuses: rain fishing, night exp, snow gather; indoor none", () => {
  assert.equal(W.bonusOf("rain", 0, true).fishRareMul, 1.25);
  assert.equal(W.bonusOf("rain", 0, true).fishLegendMul, 1.5);
  assert.ok(W.bonusOf("storm", 0, true).fishLegendMul > W.bonusOf("rain", 0, true).fishLegendMul);
  assert.equal(W.bonusOf("clear", 0.9, true).expMul, 1.10);
  assert.equal(W.bonusOf("clear", 0.1, true).expMul, 1);
  assert.equal(W.bonusOf("snow", 0, true).gatherExtraChance, 0.25);
  assert.deepEqual(W.bonusOf("rain", 0.9, false).texts, []);
  // bonusesAt 與 envAt 一致（伺服器/單機共用）
  const now = Date.UTC(2026, 5, 1, 3, 21, 0);
  assert.deepEqual(W.bonusesAt(now, "swamp"), W.envAt(now, "swamp", null).bonuses);
  // 室內場景固定氛圍、無天氣加成
  const onsen = W.envAt(now, "plain", "onsen");
  assert.equal(onsen.outdoor, false); assert.equal(onsen.phase.id, "night");
  assert.equal(W.envAt(now, "plain", "arena").phase.id, "day");
});

test("new year night forces dark sky for fireworks", () => {
  const nyEve = Date.UTC(2026, 11, 31, 15, 59, 0); // 台灣 12/31 23:59
  assert.ok(W.isNewYearNight(nyEve));
  const env = W.envAt(nyEve, "plain", null);
  assert.ok(env.darkness >= 0.85 && env.phase.id === "night" && env.newYearNight);
  assert.ok(!W.isNewYearNight(Date.UTC(2026, 11, 31, 12, 0, 0))); // 台灣 20:00
  assert.ok(W.isNewYearNight(Date.UTC(2026, 11, 31, 16, 10, 0))); // 台灣 1/1 00:10
});

test("draw: every weather x quality stub-draws within caps, off keeps tint only", () => {
  for (const weather of ["clear", "cloudy", "rain", "storm", "snow", "fog"]) {
    const zone = weather === "snow" ? "cloud" : "swamp";
    const seg = findSegment(zone, weather);
    const now = segTime(seg, 180000);
    const env = W.envAt(now, zone, null);
    assert.equal(env.weather.id, weather);
    for (const q of ["high", "low", "off"]) {
      const { ctx } = stubCtx();
      W.drawSky(ctx, env, now, q);
      const st = W.draw(ctx, env, now, q);
      assert.ok(st.rain <= W.CAPS[q].rain, weather + q + " rain cap");
      assert.ok(st.snow <= W.CAPS[q].snow, weather + q + " snow cap");
      assert.ok(st.ripple <= W.CAPS[q].ripple, weather + q + " ripple cap");
      assert.ok(st.fog <= W.CAPS[q].fog, weather + q + " fog cap");
      if (q === "off") assert.equal(st.rain + st.snow + st.ripple + st.fog, 0);
    }
  }
  // 夜晚星空繪製
  const { ctx } = stubCtx();
  const night = { ...W.envAt(Date.UTC(2026, 5, 1), "plain", null), darkness: 0.92, sun: -1 };
  assert.ok(W.drawSky(ctx, night, Date.now(), "high") > 10, "stars/moon drawn");
  assert.ok(W.hudText(W.envAt(Date.now(), "plain", null)).includes("☀️") ||
    W.hudText(W.envAt(Date.now(), "plain", null)).length > 8);
});

test("wiring: both clients + server share weather.js, version 3.10", () => {
  assert.match(server, /export const VERSION = "3\.10"/);
  assert.match(index, /v3\.10/); assert.match(online, /v3\.10/);
  assert.ok(index.indexOf("src/weather.js") < index.indexOf("src/art.js"));
  assert.ok(online.indexOf("src/weather.js") < online.indexOf("src/art.js"));
  assert.match(server, /"\/src\/weather\.js":"src\/weather\.js"/);
  assert.match(server, /createRequire\(import\.meta\.url\)\("\.\.\/src\/weather\.js"\)/);
  // 伺服器玩法加成（釣魚/採集/夜晚經驗）
  assert.match(server, /Weather\.bonusesAt\(now, ZONES\[zone\]\.id\)/);
  assert.match(server, /gatherExtraChance/);
  assert.match(server, /nightMul/);
  // 單機同步加成
  assert.match(game, /AetheriaWeather\.bonusesAt/);
  // 雙端畫面：env 餵光影層＋天氣層＋HUD＋雨聲
  for (const src of [game, online]) {
    assert.match(src, /AetheriaWeather\.envAt/);
    assert.match(src, /AetheriaWeather\.draw\(ctx,env,now,fxQ\)/);
    assert.match(src, /setWeather\(AetheriaWeather\.hudText\(env\)\)/);
    assert.match(src, /AU\.setWeather/);
    assert.match(src, /night:env\.darkness>0\.55/);
  }
  assert.match(ui, /weather-chip/);
  assert.match(ui, /id="set-clock"/);
  assert.match(ui, /clockMode:"game"/);
  assert.match(audio, /function setWeather/);
  assert.match(audio, /thunder\(\)/);
});
