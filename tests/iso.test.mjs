import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const Art = require("../src/art.js");
const { Iso } = Art;

test("big world size ~5x area and regions", () => {
  assert.equal(Iso.W, 3424); assert.equal(Iso.H, 2144);
  const ratio = (Iso.W*Iso.H)/(960*600);
  assert.ok(ratio > 12.5 && ratio < 13, `area ratio ${ratio}`);
  assert.equal(Iso.regionAt(Iso.SAFE.x, Iso.SAFE.y).id, "safe");
  assert.equal(Iso.regionAt(600, 800).id, "training");
  assert.equal(Iso.regionAt(2600, 900).id, "elite");
  assert.equal(Iso.regionAt(Iso.BOSS_POS.x, Iso.BOSS_POS.y).id, "boss");
  assert.ok(Iso.isSafe(Iso.SAFE.x+100, Iso.SAFE.y));
  assert.ok(!Iso.isSafe(600, 800));
});

test("camera projection roundtrip world->screen->world", () => {
  const cams = [null, Iso.cameraFor(1712,1792,null), Iso.cameraFor(300,300,null),
    Iso.cameraFor(2000,1200,null), {fit:true,x:0,y:0}];
  for (const cam of cams)
    for (let x = 0; x <= 3424; x += 342)
      for (let y = 0; y <= 2144; y += 214) {
        const s = Iso.project(x, y, cam);
        const w = Iso.unproject(s.x, s.y, cam);
        assert.ok(Math.abs(w.x - x) < 1e-6, `x ${w.x} != ${x}`);
        assert.ok(Math.abs(w.y - y) < 1e-6, `y ${w.y} != ${y}`);
      }
  // 鏡頭中心玩家接近畫面中心
  const cam = Iso.cameraFor(1070, 800, null);
  const p = Iso.project(1070, 800, cam);
  assert.ok(Math.abs(p.x-480) < 2 && Math.abs(p.y-300) < 2);
  // fit 模式（副本/攻城）整圖菱形
  assert.deepEqual(Iso.project(480,300,{fit:true,x:0,y:0}), {x:480,y:282});
});

test("camera follow centers hero and eases, teleports snap", () => {
  let cam = Iso.cameraFor(1712, 1792, null);
  for (let i = 0; i < 200; i++) cam = Iso.cameraFor(3300, 2050, cam);
  assert.ok(Math.abs(cam.cx-3300) < 1 && Math.abs(cam.cy-2050) < 1);
  const corner = Iso.project(3300, 2050, cam);
  assert.ok(Math.abs(corner.x-480) < 2 && Math.abs(corner.y-300) < 2);
  const snapped = Iso.cameraFor(200, 200, {cx:1600, cy:1000, scale:Iso.SCALE});
  assert.equal(snapped.cx, 200); assert.equal(snapped.cy, 200);
  assert.deepEqual(Iso.cameraFor(480,520,null,{fit:true}), {fit:true,x:0,y:0});
});

test("depth sorting monotonic with screen y", () => {
  const items = [{x:2000,y:1200,id:"front"},{x:100,y:100,id:"back"},
    {x:1070,y:700,id:"mid"},{x:2000,y:100,id:"east"},{x:100,y:1200,id:"west"}];
  const sorted = Iso.sortByDepth(items).map(i=>i.id);
  assert.equal(sorted[0], "back");
  assert.equal(sorted[sorted.length-1], "front");
  const cam = Iso.cameraFor(1070,700,null);
  for (let i=1;i<sorted.length;i++){
    const a=items.find(x=>x.id===sorted[i-1]), b=items.find(x=>x.id===sorted[i]);
    assert.ok(Iso.project(a.x,a.y,cam).y <= Iso.project(b.x,b.y,cam).y + 1e-9);
  }
});

test("screen vector to world: joystick up = screen up, analog kept", () => {
  const cam = Iso.cameraFor(1070,700,null);
  const up = Iso.screenVecToWorld(0,-1);
  const p0 = Iso.project(1070,700,cam), p1 = Iso.project(1070+up.dx*200,700+up.dy*200,cam);
  assert.ok(p1.y < p0.y - 20 && Math.abs(p1.x-p0.x) < 1);
  const right = Iso.screenVecToWorld(1,0);
  const p2 = Iso.project(1070+right.dx*200,700+right.dy*200,cam);
  assert.ok(p2.x > p0.x + 20 && Math.abs(p2.y-p0.y) < 1);
  assert.deepEqual(Iso.screenVecToWorld(0,0), {dx:0,dy:0});
  assert.ok(Math.abs(Math.hypot(...Object.values(Iso.screenVecToWorld(0,-0.5))) - 0.5) < 1e-9);
});

test("minimap mapping roundtrip and clamp", () => {
  for (const [x,y] of [[0,0],[1712,1792],[3424,2144],[960,1280]]){
    const m = Iso.worldToMinimap(x,y,false), w = Iso.minimapToWorld(m.x,m.y,false);
    assert.ok(Math.abs(w.x-Math.max(24,Math.min(3400,x))) < 1e-6);
    assert.ok(Math.abs(w.y-Math.max(24,Math.min(2120,y))) < 1e-6);
  }
  const c = Iso.minimapToWorld(-50, 999, false);
  assert.equal(c.x, 24); assert.equal(c.y, Iso.H-24);
});

test("scenery spread over big world, avoids roads and safe zone", () => {
  const z = { id:"plain", rec:1 };
  const a = Art.isoScenery(z, null), b = Art.isoScenery(z, null);
  assert.deepEqual(a, b);
  assert.ok(a.length >= 140, `scenery ${a.length}`);
  for (const s of a){
    assert.ok(s.x>=0 && s.x<=Iso.W && s.y>=0 && s.y<=Iso.H);
    assert.ok(!Iso.isSafe(s.x,s.y) || ["house","tower","oak","lamp","fountain","stall","gate","fence","signpost","shop","smithy","guildhall","inn","chapel","warehouse","alchemy","stable","portal"].includes(s.kind));
  }
  const small = Art.isoScenery({id:"plain",rec:1}, "dungeon");
  assert.ok(small.length <= 32 && small.every(s=>s.x<=960 && s.y<=600));
});
