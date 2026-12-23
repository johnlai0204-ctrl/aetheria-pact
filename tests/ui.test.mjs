// v2.9 節慶活動＋v2.8 操作選單介面優化回歸測試
// 選單分組/快捷列/紅點、HUD（目標窗/buff/藥水/冷卻）、大地圖、
// 設定存取、新手引導、三版面（桌面/手機/沉浸）隔離不遮擋。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/ui.js", import.meta.url), "utf8");
const online = readFileSync(new URL("../online.html", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const game = readFileSync(new URL("../src/game.js", import.meta.url), "utf8");
const server = readFileSync(new URL("../server/server.mjs", import.meta.url), "utf8");

test("v2.9 version everywhere and ui.js loaded before game logic", () => {
  assert.match(server, /export const VERSION = "2\.9"/);
  assert.match(index, /v2\.9/); assert.match(online, /v2\.9/);
  assert.ok(index.indexOf("src/ui.js") < index.indexOf("src/game.js"));
  assert.ok(online.indexOf("src/ui.js") < online.indexOf("const $="));
  assert.match(server, /"\/src\/ui\.js":"src\/ui\.js"/); // 伺服器託管 ui.js
});

test("menu IA: grouped tabs, group heads, quickbar shortcuts", () => {
  for (const tab of ["battle", "char", "bag", "quest", "social", "more"])
    assert.ok(ui.includes(`["${tab}"`), `tab ${tab}`);
  for (const head of ["角色養成", "背包與交易", "任務與挑戰", "社交與血盟", "生活與系統"])
    assert.ok(ui.includes(head), head);
  // 快捷列一鍵直達：背包/任務/地圖/家園/寵物/設定
  for (const k of ['data-ui-tab="bag"', 'data-ui-tab="quest"', 'id="quick-map"',
                   'data-ui-card="home"', 'data-ui-card="pet"', 'data-ui-card="settings-card"',
                   'data-ui-card="event"'])
    assert.ok(ui.includes(k), k);
  assert.match(ui, /id = "side-tabs"/);
  assert.match(ui, /function goTab\(tab, cardId\)/);
});

test("badges unified: quest claimable, home messages, party invite, immersive dot", () => {
  assert.match(ui, /function syncBadges\(\)/);
  assert.match(ui, /quest-badge/);
  assert.match(ui, /homeMsgCount/);
  assert.match(ui, /aetheria-home-msg-seen/);
  assert.match(ui, /邀請你組隊/);
  assert.match(ui, /immersive-menu.*has-badge|has-badge.*questN/s);
  // 手機分頁列每個分頁都有 badge 槽位（ui.js 補齊）
  assert.match(ui, /querySelectorAll\("#tabbar button"\)/);
});

test("battle HUD: target frame, buff row, potion count, skill cooldown gray", () => {
  assert.match(ui, /id = "target-frame"/);
  assert.match(ui, /TEMPER = \{ aggro:"⚠ 主動攻擊"/);
  assert.match(ui, /id = "buff-row"/);
  assert.match(ui, /function setBuffs/);
  assert.match(ui, /fab-count/);
  assert.match(css, /\.skillbar button\.cooling\{filter:grayscale/);
  // 兩邊都餵目標/buff hook，舊 canvas 目標框已移除避免重複
  assert.match(game, /AetheriaUI\.setTarget/);
  assert.match(online, /UI\.setTarget/);
  assert.match(game, /AetheriaUI\.setBuffs/);
  assert.match(online, /UI\.setBuffs/);
  assert.ok(!game.includes("目標框：性格/等級/狀態/血量\n    ctx.fillStyle"));
});

test("big map: minimap opens enlarged map with regions, nodes, click-to-walk", () => {
  assert.match(ui, /id = "bigmap-modal"/);
  for (const label of ["村莊安全區", "練功區", "菁英區", "BOSS 區", "商人", "傳送點", "釣魚點", "採集點"])
    assert.ok(ui.includes(label), label);
  assert.match(ui, /aetheria:mapgo/);
  assert.match(ui, /minimap\.addEventListener\("pointerdown"[\s\S]*stopPropagation\(\); openBigMap/);
  assert.match(game, /addEventListener\("aetheria:mapgo"/);
  assert.match(online, /addEventListener\("aetheria:mapgo"/);
});

test("settings panel: volumes, shake, effects, auto battle, localStorage", () => {
  assert.match(ui, /aetheria-ui-settings/);
  for (const id of ["set-bgm", "set-bgm-vol", "set-sfx", "set-sfx-vol", "set-shake",
                    "set-effects", "set-auto", "set-auto-range", "set-auto-potion", "set-tutorial"])
    assert.ok(ui.includes(id), id);
  assert.match(ui, /AU\.setVolumes/);
  // 設定實際生效：特效密度/震動/索敵範圍/自動喝水門檻（單機＋多人）
  assert.match(game, /AetheriaUI\.effectScale/);
  assert.match(online, /UI\.effectScale/);
  assert.match(game, /AetheriaUI\.settings\.autoRange/);
  assert.match(online, /UI\.settings\.autoRange/);
  assert.match(game, /AetheriaUI\.settings\.autoPotion/);
  assert.match(online, /UI\.settings\.autoPotion/);
  assert.match(online, /UI\.settings\.shake/);
});

test("tutorial: first-login steps, skippable, replayable from settings", () => {
  assert.match(ui, /tutorialSeen/);
  for (const step of ["🧭 移動", "⚔️ 攻擊與技能", "🧪 藥水與快捷", "📜 選單"])
    assert.ok(ui.includes(step), step);
  assert.match(ui, /tut-skip/);
  assert.match(ui, /showTutorial\(true\)/);
  // 多人版等登入後才顯示
  assert.match(ui, /classList\.contains\("logged-in"\)/);
});

test("long-press tooltip and press feedback", () => {
  assert.match(ui, /id = "ui-tooltip"/);
  assert.match(ui, /data-tip/);
  assert.match(css, /button:active\{transform:scale\(\.94\)\}/);
});

test("three layouts isolated: desktop sidebar paging, mobile tabs, immersive menu", () => {
  const v28 = css.slice(css.indexOf("v2.8 操作選單介面優化"));
  // 桌面側欄分頁只在 >900px 且非沉浸
  assert.match(v28, /@media\(min-width:901px\)\{[\s\S]*body:not\(\.immersive\) #side-tabs\{display:grid/);
  assert.match(v28, /body:not\(\.immersive\)\[data-tab="quest"\] aside \.card\[data-group="quest"\]/);
  // 手機分組標題跟隨六分頁
  assert.match(v28, /@media\(max-width:900px\)\{[\s\S]*body\[data-tab="more"\] aside \.group-head\[data-group="more"\]\{display:flex\}/);
  // 沉浸：快捷列移上方、目標窗置中、選單分組標題同步
  assert.match(v28, /body\.immersive #quickbar\{bottom:auto;top:/);
  assert.match(v28, /body\.immersive #target-frame\{top:/);
  assert.match(v28, /body\.immersive\[data-tab="more"\] aside \.group-head\[data-group="more"\]\{display:flex\}/);
  // v2.5.1 桌面遮蔽修復規則未被破壞
  assert.match(css, /body:not\(\.immersive\) #minimap\{width:144px;height:90px/);
  assert.ok(!/(^|\n)canvas\{width:100%/.test(css));
});
