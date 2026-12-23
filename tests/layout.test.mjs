// v2.5.1 電腦版遮蔽修復回歸測試
// 根源：#minimap 無寬高 + 通用 canvas{width:100%} → 小地圖拉滿版蓋住主畫布
// （奶白底＋紅點怪物＋黃點 BOSS/自己，正是 Lai 截圖的粉紅覆蓋層）。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const online = readFileSync(new URL("../online.html", import.meta.url), "utf8");
const index = readFileSync(new URL("../single.html", import.meta.url), "utf8");

test("minimap has explicit size and generic canvas rule cannot stretch it", () => {
  assert.ok(!/(^|\n)canvas\{width:100%/.test(css), "generic canvas{width:100%} must not return");
  assert.match(css, /canvas#game\{width:100%/);
  assert.match(css, /#minimap\{position:absolute;z-index:3;[^}]*width:160px;height:100px/);
  // 桌面小地圖固定小尺寸，窄桌面再縮小
  assert.match(css, /body:not\(\.immersive\) #minimap\{width:144px;height:90px/);
  assert.match(css, /max-width:1200px\)\{\s*body:not\(\.immersive\) #minimap\{width:112px;height:70px\}/);
});

test("low-hp vignette is below HUD and clipped to canvas wrap", () => {
  assert.match(css, /\.canvas-wrap\{position:relative;border-radius:18px;overflow:hidden\}/);
  assert.match(css, /#lowhp\{position:absolute;inset:0;z-index:1;pointer-events:none;opacity:0/);
  assert.match(css, /\.nameplate\{position:absolute;z-index:3/);
  // 只在 HP<30% 顯示（單機＋多人）
  assert.match(online, /lowhp"\)\.style\.opacity=p\.hp<p\.maxHp\*0\.3\?[^:]+:"0"/);
});

test("desktop rules are isolated from mobile tabs and immersive mode", () => {
  const desktop = css.slice(css.indexOf("v2.5.1 電腦版版面修復"));
  assert.match(desktop, /@media\(min-width:901px\)/);
  // 桌面段每條版面規則都排除沉浸模式
  for (const sel of ["header", "main", ".stage", ".canvas-wrap", "aside", "#joy", ".fab-col"])
    assert.ok(desktop.includes(`body:not(.immersive) ${sel}`), `desktop ${sel} must exclude immersive`);
  // 手機六分頁與沉浸模式原規則仍在
  assert.match(css, /@media\(max-width:900px\)\{[\s\S]*#tabbar\{display:grid/);
  assert.match(css, /body\.immersive canvas#game\{height:100dvh/);
  assert.match(css, /@media\(min-width:901px\) and \(hover:hover\) and \(pointer:fine\)\{\s*body:not\(\.immersive\) #joy\{display:none\}/);
});

test("online login state toggles reserve class", () => {
  assert.match(online, /<body data-tab="battle" class="online">/);
  assert.match(online, /classList\.add\("logged-in"\)/);
  assert.match(online, /classList\.remove\("logged-in"\)/);
  assert.match(index, /<canvas id="minimap" width="160" height="100">/);
  assert.match(online, /<canvas id="minimap" width="160" height="100">/);
});

// 依 style.css v2.5.1 公式模擬幾何：
// aside=clamp(300,24vw,360)，main padding 12*2+gap12，
// canvasW=min(stage,1280,(H-reserve)*1.6)，矮視窗下限 520。
function geometry(W, H, { onlineMode = false, loggedIn = true } = {}) {
  const aside = Math.min(360, Math.max(300, W * 0.24));
  const stage = W - 24 - 12 - aside;
  const short = H <= 760;
  const reserve = short
    ? (onlineMode && !loggedIn ? 320 : 272)
    : (onlineMode && !loggedIn ? 374 : 322);
  let canvasW = Math.min(stage, 1280, (H - reserve) * 1.6);
  if (short) canvasW = Math.min(stage, Math.max(520, (H - reserve) * 1.6));
  const canvasH = canvasW / 1.6;
  const nonCanvas = 44 /*header*/ + 20 /*main padding*/ +
    (onlineMode && !loggedIn ? 52 : 0) + 18 /*bars*/ +
    (short ? 48 : 56) /*skillbar*/ + 38 /*controls*/ + 38 /*chat*/ +
    (short ? 0 : 18) /*hint*/ + (onlineMode && !loggedIn ? 48 : 40) /*gaps*/;
  return { aside, stage, canvasW, canvasH, totalH: nonCanvas + canvasH };
}

test("common desktop resolutions fit one screen without occlusion", () => {
  for (const [W, H] of [[1920, 1080], [1366, 768], [1280, 720], [1024, 768]]) {
    for (const opts of [{}, { onlineMode: true, loggedIn: true }, { onlineMode: true, loggedIn: false }]) {
      const g = geometry(W, H, opts);
      assert.ok(g.canvasW <= g.stage + 0.5, `${W}x${H} canvas wider than stage`);
      assert.ok(Math.abs(g.canvasW / g.canvasH - 1.6) < 1e-9, "aspect 8:5 kept");
      assert.ok(g.totalH <= H, `${W}x${H} ${JSON.stringify(opts)} total ${g.totalH.toFixed(0)} > viewport`);
      assert.ok(g.canvasW >= 520, `${W}x${H} canvas too small: ${g.canvasW.toFixed(0)}`);
    }
  }
});

test("browser zoom 80%-125% does not break layout", () => {
  // 有效 CSS 視窗 = 物理解析度 / 縮放倍率
  const cases = [
    [1920 / 1.25, 1080 / 1.25], [1366 / 1.25, 768 / 1.25],
    [1280 / 1.25, 720 / 1.25], [1024 / 0.8, 768 / 0.8],
    [1920 / 0.8, 1080 / 0.8], [1366 / 0.8, 768 / 0.8],
  ];
  for (const [W, H] of cases) {
    const g = geometry(W, H, { onlineMode: true, loggedIn: true });
    assert.ok(g.canvasW <= g.stage + 0.5, `zoom ${W.toFixed(0)}x${H.toFixed(0)} canvas overflow`);
    // 允許極矮視窗少量捲動，但不得大幅超出（不破版、不遮蔽）
    assert.ok(g.totalH <= H + 90, `zoom ${W.toFixed(0)}x${H.toFixed(0)} total ${g.totalH.toFixed(0)}`);
  }
});
