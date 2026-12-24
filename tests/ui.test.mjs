// v2.9.1 分類小按鈕抽屜＋效能優化／v2.9 節慶活動回歸測試
// 分類按鈕列/抽屜/紅點、HUD（目標窗/buff/藥水/冷卻）、大地圖、
// 設定存取、新手引導、三版面（桌面/手機/沉浸）隔離不遮擋。
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
const ui = readFileSync(new URL("../src/ui.js", import.meta.url), "utf8");
const online = readFileSync(new URL("../online.html", import.meta.url), "utf8");
const index = readFileSync(new URL("../single.html", import.meta.url), "utf8");
const game = readFileSync(new URL("../src/game.js", import.meta.url), "utf8");
const server = readFileSync(new URL("../server/server.mjs", import.meta.url), "utf8");

test("v4.0 version everywhere and ui.js loaded before game logic", () => {
  assert.match(server, /export const VERSION = "8\.10"/);
  assert.match(index, /v8\.10/); assert.match(online, /v8\.10/);
  assert.ok(index.indexOf("src/ui.js") < index.indexOf("src/game.js"));
  assert.ok(online.indexOf("src/ui.js") < online.indexOf("const $="));
  assert.match(server, /"\/src\/ui\.js":"src\/ui\.js"/); // 伺服器託管 ui.js
});

test("menu IA v2.9.1: category rail buttons, one drawer at a time, no resident panels", () => {
  for (const cat of ["battle", "char", "bag", "quest", "social", "life",
                     "home", "pet", "event", "arena", "settings"])
    assert.ok(ui.includes(`["${cat}"`), `cat ${cat}`);
  assert.match(ui, /id = "cat-rail"/);
  assert.match(ui, /id = "drawer-backdrop"/);
  assert.match(ui, /id = "drawer-head"/);
  // 一次只開一個：單一 openCatState，同鈕再點關閉、戰鬥鈕關閉
  assert.match(ui, /var openCatState = ""/);
  assert.match(ui, /function toggleCat\(cat\)\{[\s\S]*cat === openCatState\) setDrawer\(""\)/);
  assert.match(ui, /document\.body\.dataset\.drawer = openCatState/);
  // 點畫面/背景/Esc/滑動關閉
  assert.match(ui, /gameCanvas\.addEventListener\("pointerdown"[\s\S]*closeDrawer\(\)/);
  assert.match(ui, /backdrop\.addEventListener\("pointerdown"/);
  assert.match(ui, /e\.key === "Escape" && openCatState/);
  assert.match(ui, /drawerHead\.addEventListener\("pointerdown"/);
  assert.match(ui, /dx > 90 && dx > Math\.abs\(dy\) \* 1\.8/);
  // 舊常駐 UI 不再建立（快捷列/側欄分頁），CSS 強制隱藏殘留
  assert.ok(!ui.includes('id = "quickbar"'), "quickbar must not be created");
  assert.ok(!ui.includes('id = "side-tabs"'), "side-tabs must not be created");
  assert.match(css, /#tabbar,#quickbar,#side-tabs,\.group-head\{display:none!important\}/);
  // 卡片分類歸屬：家園/寵物/活動/設定各自獨立分類
  assert.match(ui, /CAT_BY_ID = \{ life:"life", home:"home", pet:"pet", event:"event", arena:"arena"/);
  assert.match(ui, /settingsCard\.dataset\.cat = "settings"/);
});

test("rail collapse + auto-fade preferences persist in localStorage", () => {
  assert.match(ui, /railCollapsed:false, railFade:true/);
  assert.match(ui, /settings\.railCollapsed = !settings\.railCollapsed; save\(\)/);
  assert.match(ui, /id="set-rail"/);
  assert.match(ui, /id="set-rail-fade"/);
  assert.match(ui, /rail\.classList\.toggle\("collapsed"/);
  assert.match(ui, /if \(!openCatState\) rail\.classList\.add\("idle"\)/);
  assert.match(css, /#cat-rail\.collapsed \.cat-btn\{display:none\}/);
  assert.match(css, /#cat-rail\.idle\{opacity:\.3\}/);
});

test("lazy render: only open category renders, closed drawer skips DOM", () => {
  for (const src of [game, online]) {
    assert.match(src, /AetheriaUI\.openCat\(\)|UI\.openCat\(\)/);
    assert.match(src, /if\(open==="char"\)/);
    assert.match(src, /if\(open==="bag"\)/);
    assert.match(src, /if\(open==="quest"\)/);
    assert.match(src, /if\(open==="social"\)/);
    assert.match(src, /if\(open==="event"\)renderEvent\(\);/);
    assert.match(src, /if\(open==="life"\)renderLife\(\);/);
    assert.match(src, /if\(open==="home"\)renderHome\(\);/);
    assert.match(src, /if\(open==="pet"\)renderPets\(\);/);
    assert.match(src, /aetheria:drawer/);
    // 長列表分段
    assert.match(src, /pageSlice\("inv"/);
    assert.match(src, /pageSlice\("codex"/);
    assert.match(src, /pageSlice\("market"/);
    // 技能列只在換職業重建＋事件委派
    assert.match(src, /skillbarCls!==/);
    assert.match(src, /closest\("\[data-skill\]"\)/);
    assert.match(src, /closest\("\[data-inv\]"\)/);
    // 活動倒數/家園畫布只在對應抽屜開啟時更新
    assert.match(src, /isOpen\("event"\)\)renderEvent/);
    assert.match(src, /isOpen\("home"\)\)drawHomeCanvas/);
  }
  assert.match(ui, /function pageSlice\(key, arr, size\)/);
  assert.match(ui, /data-page-more/);
  // 多人：交易所/排行榜只在抽屜開啟時抓取；狀態同步簽名快取
  assert.match(online, /if\(UI&&!UI\.isOpen\("bag"\)\)return;/);
  assert.match(online, /if\(UI&&!UI\.isOpen\("social"\)\)return;/);
  assert.match(online, /if\(sig!==barsSig\)/);
  // 紅點/buff/藥水簽名快取節流
  assert.match(ui, /lastBadgeSig/);
  assert.match(ui, /lastBuffSig/);
  assert.match(ui, /lastPotionN/);
  assert.match(ui, /setInterval\(syncHudExtras, 1000\)/);
});

test("badges unified: quest claimable, home messages, party invite, immersive dot", () => {
  assert.match(ui, /function syncBadges\(\)/);
  assert.match(ui, /quest-badge/);
  assert.match(ui, /homeMsgCount/);
  assert.match(ui, /aetheria-home-msg-seen/);
  assert.match(ui, /邀請你組隊/);
  assert.match(ui, /immersive-menu.*has-badge|has-badge.*total/s);
  // 紅點在分類小按鈕上，遊戲邏輯以 setBadgeCounts 餵入
  assert.match(ui, /data-badge="' \+ c\[0\]/);
  assert.match(ui, /function setBadgeCounts/);
  assert.match(game, /setBadgeCounts\(\{quest:questClaim,event:eventClaim/);
  assert.match(online, /setBadgeCounts\(\{quest:questClaim\+mainReady\+signinReady,event:eventClaim/);
  assert.match(ui, /id="rail-badge"/); // 收合時總紅點仍可見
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
  for (const step of ["🧭 移動", "⚔️ 攻擊與技能", "🧪 藥水與快捷", "🧭 分類按鈕"])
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

test("three layouts isolated: drawer right/bottom, rail edge, no center occlusion", () => {
  const v291 = css.slice(css.indexOf("v2.9.1 分類小按鈕列"));
  // 抽屜預設滑出畫面外且不可見，不佔版面、不擋畫布
  assert.match(v291, /body aside\{position:fixed!important;[\s\S]*transform:translateX\(105%\);visibility:hidden/);
  assert.match(v291, /body\[data-drawer\]:not\(\[data-drawer=""\]\) aside\{transform:translateX\(0\)/);
  // 只顯示開啟分類的卡片
  assert.match(v291, /body aside \.card\{display:none!important\}/);
  for (const cat of ["char","bag","quest","social","life","home","pet","event","settings"])
    assert.ok(v291.includes(`body[data-drawer="${cat}"] aside .card[data-cat="${cat}"]`), cat);
  // 半透明背景
  assert.match(v291, /#drawer-backdrop\{position:fixed;inset:0;z-index:65;background:rgba/);
  // 手機底部抽屜、舞台永遠可見（不再被面板頁取代）
  assert.match(v291, /@media\(max-width:900px\)\{[\s\S]*body:not\(\.immersive\) aside\{top:auto;[\s\S]*transform:translateY\(105%\)\}/);
  assert.match(v291, /body:not\(\[data-tab="battle"\]\) \.stage\{display:block\}/);
  // 桌面單欄、舞台置中限寬（側欄不再佔寬）
  assert.match(v291, /body:not\(\.immersive\) main\{grid-template-columns:minmax\(0,1fr\);justify-items:center\}/);
  // 按鈕列只佔右緣小寬度、半透明；手機/沉浸只留圖示
  assert.match(v291, /#cat-rail\{position:fixed;z-index:75;right:/);
  assert.match(v291, /#cat-rail button\{[^}]*width:46px/);
  assert.match(v291, /@media\(max-width:900px\)\{[\s\S]*#cat-rail button span\{display:none\}/);
  assert.match(v291, /body\.immersive #cat-rail\{right:auto;left:/);
  assert.match(v291, /body\.immersive #cat-rail button\{width:38px/);
  assert.match(v291, /body\.immersive\.immersive-menu-open #tabbar\{display:none!important\}/);
  // v2.5.1 桌面遮蔽修復規則未被破壞
  assert.match(css, /body:not\(\.immersive\) #minimap\{width:144px;height:90px/);
  assert.ok(!/(^|\n)canvas\{width:100%/.test(css));
});
