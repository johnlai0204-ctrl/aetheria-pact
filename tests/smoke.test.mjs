import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
test("core files exist", () => {
  for (const f of ["index.html","single.html","online.html","src/game.js","src/style.css","docs/GAME_DESIGN_SPEC.md","docs/RESOURCE_BUDGET.md"])
    assert.ok(fs.existsSync(new URL("../"+f, import.meta.url)), f);
});
test("rarity drop rates sum to 1", () => {
  const d = JSON.parse(fs.readFileSync(new URL("../data/game-data.json", import.meta.url)));
  const sum = d.rarities.reduce((a,r)=>a+r.dropRate,0);
  assert.ok(Math.abs(sum-1) < 1e-9, String(sum));
});
test("game.js has no external dependencies", () => {
  const js = fs.readFileSync(new URL("../src/game.js", import.meta.url), "utf8");
  assert.ok(!/https?:\/\//.test(js));
});
