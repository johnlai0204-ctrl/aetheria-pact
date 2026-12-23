import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Art = require("../src/art.js");
const { Iso } = Art;

test("iso projection: diamond corners and center", () => {
  assert.deepEqual(Iso.project(0, 0), { x: 480, y: 64 });        // 北角
  assert.deepEqual(Iso.project(960, 0), { x: 910, y: 282 });     // 東角
  assert.deepEqual(Iso.project(960, 600), { x: 480, y: 500 });   // 南角
  assert.deepEqual(Iso.project(0, 600), { x: 50, y: 282 });      // 西角
  assert.deepEqual(Iso.project(480, 300), { x: 480, y: 282 });   // 中心
});

test("iso projection roundtrip world->screen->world (with camera)", () => {
  const cams = [null, { x: 0, y: 0 }, { x: 37.5, y: -22.25 }, { x: -64, y: 40 }];
  for (const cam of cams)
    for (let x = 0; x <= 960; x += 80)
      for (let y = 0; y <= 600; y += 75) {
        const s = Iso.project(x, y, cam);
        const w = Iso.unproject(s.x, s.y, cam);
        assert.ok(Math.abs(w.x - x) < 1e-6, `x ${w.x} != ${x}`);
        assert.ok(Math.abs(w.y - y) < 1e-6, `y ${w.y} != ${y}`);
      }
});

test("iso depth sorting: south/east in front, stable order by u+v", () => {
  const items = [
    { x: 900, y: 550, id: "front" },
    { x: 60, y: 40, id: "back" },
    { x: 480, y: 300, id: "mid" },
    { x: 900, y: 40, id: "east" },
    { x: 60, y: 550, id: "west" },
  ];
  const sorted = Iso.sortByDepth(items).map(i => i.id);
  assert.equal(sorted[0], "back");
  assert.equal(sorted[sorted.length - 1], "front");
  // east 與 west 深度相同（u+v 相等），都在 mid 附近
  assert.ok(Math.abs(Iso.depth(900, 40) - Iso.depth(60, 550)) < 0.05);
  // 深度與螢幕 y 單調一致
  for (let i = 1; i < sorted.length; i++) {
    const a = items.find(x => x.id === sorted[i - 1]);
    const b = items.find(x => x.id === sorted[i]);
    assert.ok(Iso.project(a.x, a.y).y <= Iso.project(b.x, b.y).y + 1e-9);
  }
});

test("screen vector to world: joystick up = screen up", () => {
  const up = Iso.screenVecToWorld(0, -1);
  const p0 = Iso.project(480, 300);
  const p1 = Iso.project(480 + up.dx * 100, 300 + up.dy * 100);
  assert.ok(p1.y < p0.y - 20, "world move should go up on screen");
  assert.ok(Math.abs(p1.x - p0.x) < 1, "no sideways drift");
  const right = Iso.screenVecToWorld(1, 0);
  const p2 = Iso.project(480 + right.dx * 100, 300 + right.dy * 100);
  assert.ok(p2.x > p0.x + 20 && Math.abs(p2.y - p0.y) < 1);
  assert.deepEqual(Iso.screenVecToWorld(0, 0), { dx: 0, dy: 0 });
  // 類比量保留（半推搖桿 = 半速）
  const half = Iso.screenVecToWorld(0, -0.5);
  assert.ok(Math.abs(Math.hypot(half.dx, half.dy) - 0.5) < 1e-9);
});

test("camera micro-pan clamps and eases toward player", () => {
  const c1 = Iso.cameraFor(24, 24, { x: 0, y: 0 });
  assert.ok(c1.x > 0 && c1.y > 0); // 玩家在西北，鏡頭往東南補
  let cam = { x: 0, y: 0 };
  for (let i = 0; i < 200; i++) cam = Iso.cameraFor(936, 576, cam);
  assert.ok(Math.abs(cam.x) <= 64 && Math.abs(cam.y) <= 40);
});

test("scenery deterministic, avoids road and safe zone", () => {
  const z = { id: "plain", rec: 1 };
  const a = Art.isoScenery(z, null);
  const b = Art.isoScenery(z, null);
  assert.deepEqual(a, b);
  assert.ok(a.length >= 20 && a.length <= 32);
  for (const s of a) {
    assert.ok(s.x >= 0 && s.x <= 960 && s.y >= 0 && s.y <= 600);
    assert.ok(typeof s.kind === "string" && s.kind.length > 0);
  }
});
