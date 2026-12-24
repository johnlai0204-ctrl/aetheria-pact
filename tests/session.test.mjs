// v3.4 體驗包：簽章 session（跨重啟有效/可撤銷）、喚醒畫面、自動登入、部署設定
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "aetheria-session-")), "data.json");
process.env.ADMIN_TOKEN = "test-admin-token-123";
process.env.SESSION_SECRET = "test-session-secret";
const { createServer, __state, signSession, verifySession, SESSION_TTL_MS, VERSION } =
  await import("../server/server.mjs");
const server = createServer();
await new Promise(r => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(() => { server.closeAllConnections?.(); server.close(); });

async function api(p, body, token, admin){
  const r = await fetch(base + p, { method: body ? "POST" : "GET",
    headers: { "Content-Type":"application/json",
      ...(token ? { Authorization:"Bearer "+token } : {}),
      ...(admin ? { "X-Admin-Token":process.env.ADMIN_TOKEN } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, data: await r.json() };
}

test("v3.4 signed session: verify, tamper, expiry", async () => {
  assert.equal(VERSION, "8.75");
  await api("/api/register", { username:"sessalice", password:"secret1" });
  const { data } = await api("/api/login", { username:"sessalice", password:"secret1" });
  assert.match(data.token, /^v1\./, "login returns signed token");
  assert.equal(verifySession(data.token), "sessalice");
  // 竄改 payload 或簽名都失效
  const [v, payload, sig] = data.token.split(".");
  assert.equal(verifySession(`${v}.${payload}x.${sig}`), null);
  assert.equal(verifySession(`${v}.${payload}.${sig}x`), null);
  assert.equal(verifySession("not-a-token"), null);
  assert.equal(verifySession(null), null);
  // 過期失效（30 天）
  assert.equal(verifySession(data.token, Date.now() + SESSION_TTL_MS + 1000), null);
  assert.equal(verifySession(data.token, Date.now() + SESSION_TTL_MS - 60000), "sessalice");
  // 同一 token 不靠伺服器記憶體：重新簽發等價、/api/me 可用
  await api("/api/character", { name:"sessalice", cls:"knight" }, data.token);
  const me = await api("/api/me", null, data.token);
  assert.equal(me.status, 200);
  assert.equal(me.data.version, "8.75");
});

test("GM kick and ban revoke sessions (epoch)", async () => {
  await api("/api/register", { username:"sessbob", password:"secret1" });
  const login = await api("/api/login", { username:"sessbob", password:"secret1" });
  await api("/api/character", { name:"sessbob", cls:"ranger" }, login.data.token);
  assert.equal(verifySession(login.data.token), "sessbob");
  const kick = await api("/api/admin/kick", { name:"sessbob" }, null, true);
  assert.equal(kick.status, 200);
  assert.equal(verifySession(login.data.token), null, "kick revokes auto-login token");
  assert.equal((await api("/api/me", null, login.data.token)).status, 401);
  // 重新登入拿到新 epoch 的 token 可用；封號後再撤銷
  const login2 = await api("/api/login", { username:"sessbob", password:"secret1" });
  assert.equal(verifySession(login2.data.token), "sessbob");
  await api("/api/admin/ban", { name:"sessbob", banned:true, reason:"test" }, null, true);
  assert.equal(verifySession(login2.data.token), null, "ban revokes sessions");
  await api("/api/admin/ban", { name:"sessbob", banned:false }, null, true);
});

test("frontend wake overlay + auto-login wiring", () => {
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(online, /id="wake-overlay"/);
  assert.match(online, /async function wakeServer\(\)/);
  assert.match(online, /伺服器喚醒中/);
  assert.match(online, /fetch\(base\+"\/health"/);
  assert.match(online, /localStorage\.setItem\("aetheria-token",token\)/);
  assert.match(online, /async function autoLogin\(\)/);
  assert.match(online, /autoLogin\(\); \/\/ v3\.4/);
  assert.match(online, /id="btn-logout"/);
  assert.match(css, /#wake-overlay\{/);
});

test("manifest relative paths + Pages workflow test gate, frontend only", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
  assert.equal(manifest.scope, ".");
  assert.equal(manifest.start_url, ".");
  for (const ic of manifest.icons) assert.ok(!ic.src.startsWith("/"), "icon src relative");
  const wf = fs.readFileSync(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");
  assert.match(wf, /run: npm test/);
  assert.match(wf, /needs: test/);
  assert.match(wf, /path: "dist"/);
  assert.ok(!wf.includes('path: "."'), "must not upload whole repo");
  // 根目錄入口直接進多人版，單機版保留在 single.html
  const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(index, /location\.replace\("online\.html"/);
  assert.match(index, /href="single\.html"/);
  const single = fs.readFileSync(new URL("../single.html", import.meta.url), "utf8");
  assert.match(single, /單機版 v8\.75/);
  assert.match(wf, /npm run build/); // dist 含 single.html
  const render = fs.readFileSync(new URL("../render.yaml", import.meta.url), "utf8");
  assert.match(render, /SESSION_SECRET/);
  assert.match(render, /generateValue: true/);
});

test("v3.5 client error reporting: auth, dedupe, GM overview", async () => {
  const anon = await api("/api/client-error", { kind:"draw", message:"boom" });
  assert.equal(anon.status, 401, "anonymous reports rejected");
  const login = await api("/api/login", { username:"sessalice", password:"secret1" });
  const r1 = await api("/api/client-error",
    { kind:"draw", message:"m.name is not iterable", version:"8.75", zone:"蛙沼澤" }, login.data.token);
  assert.equal(r1.status, 200); assert.equal(r1.data.deduped, false);
  const r2 = await api("/api/client-error",
    { kind:"draw", message:"m.name is not iterable", version:"8.75", zone:"蛙沼澤" }, login.data.token);
  assert.equal(r2.data.deduped, true, "same message within 60s deduped");
  const ov = await api("/api/admin/overview", null, null, true);
  assert.ok(ov.data.clientErrors24h >= 1);
  assert.equal(ov.data.clientErrors[0].message, "m.name is not iterable");
  assert.equal(ov.data.clientErrors[0].user, "sessalice");
  const admin = fs.readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(admin, /前端錯誤回報/);
  assert.match(admin, /clientErrors24h/);
});

test("v3.5 frontend: version banner, reconnect overlay, adaptive quality", () => {
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(online, /const CLIENT_VERSION="8\.75"/);
  assert.match(online, /function checkVersion\(serverVersion\)/);
  assert.match(online, /id="version-banner"/);
  assert.match(online, /reportClientError\("draw"/);
  assert.match(online, /addEventListener\("unhandledrejection"/);
  assert.match(online, /id="reconnect-overlay"/);
  assert.match(online, /重新連線成功/);
  assert.match(online, /_autoCap/);
  assert.match(online, /document\.hidden/);
  assert.match(css, /#version-banner\{/);
  assert.match(css, /#reconnect-overlay\{/);
});

test("v3.6 tutorial chain: sequential steps, server-validated conditions, rewards", async () => {
  await api("/api/register", { username:"tutnewbie", password:"secret1" });
  const login = await api("/api/login", { username:"tutnewbie", password:"secret1" });
  const tok = login.data.token;
  await api("/api/character", { name:"tutnewbie", cls:"knight" }, tok);
  let me = await api("/api/me", null, tok);
  assert.equal(me.data.tutorial.step, 0);
  assert.equal(me.data.tutorial.current.id, "move");
  const gold0 = me.data.character.gold;
  const c1 = await api("/api/tutorial", {}, tok);
  assert.equal(c1.status, 200);
  assert.equal(c1.data.tutorial.step, 1);
  me = await api("/api/me", null, tok);
  assert.equal(me.data.character.gold, gold0 + 100);
  // kill 步未達成不可領
  const blocked = await api("/api/tutorial", {}, tok);
  assert.equal(blocked.status, 400);
  __state.characters.tutnewbie.kills = 1;
  const c2 = await api("/api/tutorial", {}, tok);
  assert.equal(c2.status, 200);
  assert.equal(c2.data.tutorial.current.id, "skill");
  await api("/api/tutorial", {}, tok); // skill 步
  __state.characters.tutnewbie.level = 2;
  await api("/api/tutorial", {}, tok); // level2 步
  await api("/api/signin", {}, tok);
  const c5 = await api("/api/tutorial", {}, tok); // signin 步
  assert.equal(c5.data.tutorial.done, true);
  const extra = await api("/api/tutorial", {}, tok);
  assert.equal(extra.status, 400, "no double claim after done");
});

test("v3.6 return reward: 3+ days away grants once, ack clears", async () => {
  const acc = __state.accounts.tutnewbie;
  const ch = __state.characters.tutnewbie;
  const gold0 = ch.gold;
  acc.lastLoginAt = Date.now() - 5 * 86400000; // 模擬離線 5 天（自動登入路徑）
  const me = await api("/api/me", null,
    (await api("/api/login", { username:"tutnewbie", password:"secret1" })).data.token);
  // login 路徑已發放，/api/me 不重複發
  assert.ok(me.data.returnPending, "return pending shown");
  assert.equal(me.data.returnPending.days, 5);
  assert.ok(ch.gold > gold0, "gold granted");
  const gold1 = ch.gold;
  const tok = (await api("/api/login", { username:"tutnewbie", password:"secret1" })).data.token;
  await api("/api/me", null, tok);
  assert.equal(ch.gold, gold1, "not granted twice");
  await api("/api/return-ack", {}, tok);
  const me2 = await api("/api/me", null, tok);
  assert.equal(me2.data.returnPending, null);
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /id="tutorial-card"/);
  assert.match(online, /id="return-modal"/);
  assert.match(online, /renderTutorial\(\)/);
});

test("v3.7 loading speed: build script, service worker, cache headers", async () => {
  const build = fs.readFileSync(new URL("../scripts/build-frontend.mjs", import.meta.url), "utf8");
  assert.match(build, /terser/);
  assert.match(build, /src\/bundle\.js/);
  assert.match(build, /__CACHE_VERSION__/);
  const sw = fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8");
  assert.match(sw, /addEventListener\("fetch"/);
  assert.match(sw, /\/api\//, "API bypasses SW cache");
  assert.match(sw, /navigate/, "pages network-first");
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /serviceWorker.*register\("sw\.js"\)/);
  const wf = fs.readFileSync(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");
  assert.match(wf, /npm run build/);
  const render = fs.readFileSync(new URL("../render.yaml", import.meta.url), "utf8");
  assert.match(render, /npm run build/);
  // 靜態快取標頭：HTML no-cache、帶版號資產 immutable
  const html = await fetch(base + "/online.html");
  assert.match(html.headers.get("cache-control") || "", /no-cache/);
  const asset = await fetch(base + "/src/art.js?v=3.7");
  assert.match(asset.headers.get("cache-control") || "", /immutable/);
  const swRes = await fetch(base + "/sw.js");
  assert.equal(swRes.status, 200);
});

test("v3.8 backup status, download records time, restore round-trip", async () => {
  const ov1 = await api("/api/admin/overview", null, null, true);
  assert.ok(ov1.data.backup, "overview includes backup status");
  assert.equal(typeof ov1.data.backup.ageDays, "number");
  assert.ok("daysLeft" in ov1.data.backup);
  // 下載備份（raw fetch 拿 JSON）
  const r = await fetch(base + "/api/admin/backup",
    { headers: { "X-Admin-Token": process.env.ADMIN_TOKEN } });
  assert.equal(r.status, 200);
  const backup = await r.json();
  assert.ok(backup.state.accounts.sessalice, "backup contains accounts");
  const ov2 = await api("/api/admin/overview", null, null, true);
  assert.ok(ov2.data.backup.lastBackupAt > 0, "backup time recorded");
  assert.equal(ov2.data.backup.backupAgeDays, 0);
  // 還原需確認字串與正確格式
  const noConfirm = await api("/api/admin/restore", { backup }, null, true);
  assert.equal(noConfirm.status, 400);
  const bad = await api("/api/admin/restore",
    { confirm:"RESTORE", backup:{ state:{ foo:1 } } }, null, true);
  assert.equal(bad.status, 400);
  // 改掉一筆資料後還原，應回到備份當下
  __state.characters.sessalice.gold = 999999;
  const restored = await api("/api/admin/restore",
    { confirm:"RESTORE", backup }, null, true);
  assert.equal(restored.status, 200);
  assert.notEqual(__state.characters.sessalice.gold, 999999);
  assert.ok(restored.data.after.accounts >= 1);
  // workflow + 文件
  const wf = fs.readFileSync(new URL("../.github/workflows/backup.yml", import.meta.url), "utf8");
  assert.match(wf, /schedule:/);
  assert.match(wf, /upload-artifact/);
  assert.match(wf, /secrets\.ADMIN_TOKEN/);
  const doc = fs.readFileSync(new URL("../docs/BACKUP.md", import.meta.url), "utf8");
  assert.match(doc, /90 天/);
  const admin = fs.readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(admin, /backup-status/);
  assert.match(admin, /btn-restore/);
});

test("v3.9 rift zone: monsters, quests, titles", async () => {
  const { ZONES, MAINQUESTS, TITLES } = await import("../server/server.mjs");
  const rift = ZONES[5];
  assert.equal(rift.id, "rift");
  assert.equal(rift.rec, 60);
  assert.equal(rift.mons.length, 10);
  assert.equal(rift.mons[9][0], "裂隙守望者");
  assert.ok(rift.mons[0][2] > ZONES[4].mons.at(-1)[2], "rift mons stronger than cloud");
  assert.ok(MAINQUESTS.some(q => q.type === "riftKills"));
  assert.ok(MAINQUESTS.some(q => q.type === "riftShards"));
  assert.ok(TITLES.some(t => t.id === "riftwalker"));
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /星淵裂隙/);
  const game = fs.readFileSync(new URL("../src/game.js", import.meta.url), "utf8");
  assert.match(game, /星淵裂隙/);
});

test("v3.10 UI: quest tracker, badges, announce toast, skill cooldown", () => {
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /id="quest-tracker"/);
  assert.match(online, /renderQuestTracker/);
  assert.match(online, /announce-toast/);
  assert.match(online, /conic-gradient/);
  assert.match(online, /mainReady/);
  assert.match(online, /signinReady/);
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /#quest-tracker/);
  assert.match(css, /tracker-pulse/);
});

test("v4.0 endless abyss: config, shop, leaderboard", async () => {
  const { DUNGEONS, ABYSS_SHOP, abyssFloorMul } = await import("../server/server.mjs");
  assert.equal(DUNGEONS.abyss.rec, 60);
  assert.equal(DUNGEONS.abyss.daily, 2);
  assert.ok(abyssFloorMul(10) > abyssFloorMul(5));
  assert.ok(ABYSS_SHOP.some(x => x.id === "gear" && x.shards > 0));
  // 商店兌換：幣不足擋下、足夠成功
  const token = signSession("sessalice");
  const ch = __state.characters.sessalice;
  ch.abyssCoins = 10; ch.riftShards = 0;
  const poor = await api("/api/abyss/shop", { item:"diamond" }, token);
  assert.equal(poor.status, 400);
  ch.abyssCoins = 100;
  const before = ch.diamond;
  const bought = await api("/api/abyss/shop", { item:"diamond" }, token);
  assert.equal(bought.status, 200);
  assert.equal(ch.diamond, before + 10);
  assert.equal(ch.abyssCoins, 50);
  // me 含深淵資訊與排行榜
  const me = await api("/api/me", null, token);
  assert.ok(me.data.abyss);
  assert.ok(Array.isArray(me.data.abyss.leaderboard));
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /btn-abyss/);
  assert.match(online, /無盡深淵/);
});

test("v4.0.1 drawer backdrop has no blur (game stays sharp)", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  const m = css.match(/#drawer-backdrop\{[^}]*\}/);
  assert.ok(m);
  assert.doesNotMatch(m[0], /backdrop-filter/);
});

test("v4.1 paragon, world boss enrage config, siege season", async () => {
  const { paragonMul, siegeSeasonBoard } = await import("../server/server.mjs");
  assert.equal(paragonMul({ paragon:0 }), 1);
  assert.ok(Math.abs(paragonMul({ paragon:100 }) - 1.2) < 1e-9);
  assert.ok(Math.abs(paragonMul({ paragon:999 }) - 1.2) < 1e-9, "paragon capped");
  assert.ok(Array.isArray(siegeSeasonBoard()));
  const token = signSession("sessalice");
  const me = await api("/api/me", null, token);
  assert.ok(me.data.season);
  assert.ok(Array.isArray(me.data.season.siegeBoard));
  const src = fs.readFileSync(new URL("../server/server.mjs", import.meta.url), "utf8");
  assert.match(src, /enraged/);
  assert.match(src, /狂暴龍裔/);
  assert.match(src, /dmgBy/);
});

test("v4.1.1 screen wake lock prevents phone sleep while playing", () => {
  const html = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(html, /navigator\.wakeLock\.request\("screen"\)/);
  assert.match(html, /btn-wakelock/);
  assert.match(html, /visibilitychange/);
});

test("v4.2 offline gains claim", async () => {
  const { claimOffline } = await import("../server/server.mjs");
  const now = Date.now();
  const ch = { level:20, exp:0, gold:0, potions:0 };
  assert.equal(claimOffline(ch, now - 10*60*1000, now), null, "under 30min no claim");
  const r = claimOffline(ch, now - 8*3600000, now);
  assert.equal(r.hours, 8);
  assert.equal(r.exp, 8*20*120);
  assert.equal(r.gold, 8*20*40);
  const r2 = claimOffline({ level:10, exp:0, gold:0, potions:0 }, now - 48*3600000, now);
  assert.equal(r2.hours, 12, "capped at 12h");
});

test("v4.3 CORS allowlist and login rate limit", async () => {
  const { corsOriginFor } = await import("../server/server.mjs");
  assert.equal(corsOriginFor("https://johnlai0204-ctrl.github.io"),
    "https://johnlai0204-ctrl.github.io");
  assert.equal(corsOriginFor("https://evil.example.com"), null);
  assert.equal(corsOriginFor("http://localhost:3000"), "http://localhost:3000");
  assert.equal(corsOriginFor(undefined), null);
  // WS token 走標頭：前端不再把 token 放網址
  const html = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /ws\?proto=2&token=/);
  assert.match(html, /"\/ws\?proto=2",token/);
  // 登入失敗限流：連錯 10 次後 429
  for (let i=0;i<10;i++)
    await api("/api/login", { username:"sessalice", password:"wrong-pass" });
  const blocked = await api("/api/login", { username:"sessalice", password:"wrong-pass" });
  assert.equal(blocked.status, 429);
});

test("v4.4 friend system and social notifications", async () => {
  const token = signSession("sessalice");
  const add = await api("/api/friend/add", { name:"不存在的人" }, token);
  assert.equal(add.status, 404);
  const me = await api("/api/me", null, token);
  assert.ok(Array.isArray(me.data.friends));
  const src = fs.readFileSync(new URL("../server/server.mjs", import.meta.url), "utf8");
  assert.match(src, /上線了/);
  assert.match(src, /worldBossWarned5For/);
  const html = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(html, /btn-friend-add/);
  assert.match(html, /m\.kind==="social"/);
});

test("v4.5 BGM upgrade: reverb, arpeggio, rift track", () => {
  const src = fs.readFileSync(new URL("../src/audio.js", import.meta.url), "utf8");
  assert.match(src, /createConvolver/);
  assert.match(src, /createDelay/);
  assert.match(src, /mel2/);
  assert.match(src, /"rift"/);
  assert.match(src, /豎琴琶音/);
});

test("v4.6 power saving mode", () => {
  const html = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(html, /btn-powersave/);
  assert.match(html, /20 FPS/);
  assert.match(html, /getBattery/);
  assert.match(html, /brightness\(0\.35\)/);
});

test("v4.7 GM stats panel and ResizeObserver filter", async () => {
  const { gmStats } = await import("../server/server.mjs");
  const st = gmStats();
  assert.equal(st.levelDist.length, 8);
  assert.equal(st.days.length, 7);
  assert.ok(st.goldTotal >= 0);
  const admin = fs.readFileSync(new URL("../admin.html", import.meta.url), "utf8");
  assert.match(admin, /gm-stats/);
  assert.match(admin, /等級分佈/);
  const token = signSession("sessalice");
  const r = await api("/api/client-error",
    { kind:"error", message:"ResizeObserver loop completed with undelivered notifications." }, token);
  assert.equal(r.data.ignored, true);
});

test("v4.8 combat feel: damage tiers, rare glow, kill streak", () => {
  const html = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(html, /dmgTier/);
  assert.match(html, /rare-glow/);
  assert.match(html, /killStreak/);
  assert.match(html, /連殺/);
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /rareGlow/);
});

test("v4.9 invite: both rewarded, auto-friend, OG tags", async () => {
  await api("/api/register", { username:"inviter1", password:"secret1" });
  const t1 = (await api("/api/login", { username:"inviter1", password:"secret1" })).data.token;
  await api("/api/character", { name:"邀請者", cls:"knight" }, t1);
  await api("/api/register", { username:"invitee1", password:"secret1", invite:"inviter1" });
  const t2 = (await api("/api/login", { username:"invitee1", password:"secret1" })).data.token;
  const created = await api("/api/character", { name:"被邀者", cls:"knight" }, t2);
  assert.ok(created.data.character.diamond >= 30);
  assert.ok(created.data.character.friends.includes("inviter1"));
  const me1 = await api("/api/me", null, t1);
  assert.equal(me1.data.inviteCount, 1);
  assert.ok(me1.data.friends.some(f => f.name === "被邀者"));
  const html = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(html, /og:title/);
  assert.match(html, /btn-invite/);
});

test("v5.0 pet evolution: stage bonus multiplier and evolve cost", async () => {
  const { petBonusPct, petStageName, __state } = await import("../server/server.mjs");
  assert.equal(petBonusPct("cat", 20, 0), 5);
  assert.equal(petBonusPct("cat", 20, 1), 7.5);
  assert.equal(petBonusPct("cat", 20, 2), 10);
  assert.equal(petStageName("fox", 2), "九尾天狐");
  const ch = __state.characters["inviter1"];
  ch.gold = 100000; ch.riftShards = 30;
  ch.pets = [{ id:"pettest1", kind:"fox", name:"小福", lv:20, exp:0, intimacy:10, stage:0 }];
  const t1 = (await api("/api/login", { username:"inviter1", password:"secret1" })).data.token;
  const r1 = await api("/api/pet/evolve", { petId:"pettest1" }, t1);
  assert.match(r1.data.text, /三尾靈狐/);
  const r2 = await api("/api/pet/evolve", { petId:"pettest1" }, t1);
  assert.match(r2.data.text, /九尾天狐/);
  const r3 = await api("/api/pet/evolve", { petId:"pettest1" }, t1);
  assert.equal(r3.status, 400);
});

test("v5.1 log categories: chat/combat/system tabs and colors", () => {
  const html = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(html, /data-logtab="chat"/);
  assert.match(html, /data-logtab="combat"/);
  assert.match(html, /logFilter/);
  assert.match(html, /combatKinds/);
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /log-chat/);
  assert.match(css, /log-combat/);
});

test("v5.2 gear sets: rift set tiers and same-rarity set", async () => {
  const { gearSetInfo } = await import("../server/server.mjs");
  const mk = (name, rar) => ({ name, rar });
  assert.equal(gearSetInfo({ equipped:{ weapon:mk("星淵劍","purple") } }).atkMul, 1);
  assert.equal(gearSetInfo({ equipped:{ weapon:mk("星淵劍","purple"), armor:mk("星淵甲","blue") } }).atkMul, 1.05);
  const full = gearSetInfo({ equipped:{ weapon:mk("星淵劍","purple"), armor:mk("星淵甲","purple"), accessory:mk("星淵戒","red") } });
  assert.equal(full.atkMul, 1.12); assert.equal(full.hpMul, 1.10);
  assert.equal(gearSetInfo({ equipped:{ weapon:mk("劍","blue"), armor:mk("甲","blue"), accessory:mk("戒","blue") } }).atkMul, 1.08);
});

test("v5.3 daily all-clear chest and signin milestones", async () => {
  const { __state } = await import("../server/server.mjs");
  const ch = __state.characters["inviter1"];
  const t1 = (await api("/api/login", { username:"inviter1", password:"secret1" })).data.token;
  ch.dailyKills = 100; ch.dailyCommissions = 1; ch.dailyLife = 5; ch.dailyClaimed = [];
  ch.dailyDate = new Date().toDateString();
  const diaBefore = ch.diamond;
  const r = await api("/api/daily/claim", {}, t1);
  assert.match(r.data.text, /全清寶箱/);
  assert.ok(ch.diamond >= diaBefore + 5);
  ch.signinDate = new Date(Date.now()-86400000).toDateString();
  ch.signinStreak = 2;
  const r2 = await api("/api/signin", {}, t1);
  assert.match(r2.data.text, /里程碑/);
});

test("v5.4 new year event: sprint tasks and new shop items", async () => {
  const { EVENT_TASKS, EVENT_SHOP } = await import("../server/server.mjs");
  assert.equal(EVENT_TASKS.length, 10);
  assert.ok(EVENT_TASKS.some(t=>t.id==="t-kill1000"));
  for (const id of ["shards","abysscoins","potions"])
    assert.ok(EVENT_SHOP.some(i=>i.id===id), id);
});

test("v5.5 lucky moment and hourly draw hooks exist", () => {
  const src = fs.readFileSync(new URL("../server/server.mjs", import.meta.url), "utf8");
  assert.match(src, /luckyUntil/);
  assert.match(src, /幸運時刻/);
  assert.match(src, /luckyDrawHour/);
  assert.match(src, /整點幸運抽獎/);
});

test("v5.5.1 background clouds drift slowly", () => {
  const art = fs.readFileSync(new URL("../src/art.js", import.meta.url), "utf8");
  assert.match(art, /now\/60000/);
  assert.doesNotMatch(art, /now\/900/);
});

test("v5.6 dark fantasy UI theme present", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /v5\.6 暗黑奇幻介面/);
  assert.match(css, /\.nameplate::before/);
  assert.match(css, /#quest-tracker\{left:12px/);
});

test("v5.7 map zoom doubled and entities enlarged", () => {
  const art = fs.readFileSync(new URL("../src/art.js", import.meta.url), "utf8");
  assert.match(art, /SCALE=1\.24/);
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /ctx\.scale\(1\.45,1\.45\)/);
});

test("v5.8 cartoon painterly bold outlines", () => {
  const art = fs.readFileSync(new URL("../src/art.js", import.meta.url), "utf8");
  assert.match(art, /美式卡通粗描邊/);
  assert.match(art, /鮮豔厚塗/);
});

test("v5.9 cartoon sprite images exist and are wired", () => {
  for (const n of ["hero-knight","hero-ranger","hero-warlock","hero-monarch",
    "mon-slime","mon-orc","mon-skeleton","mon-wolf","mon-mushroom","mon-dragon",
    "bg-house","bg-tree","bg-fountain","bg-stall"])
    assert.ok(fs.existsSync(new URL(`../assets/${n}.webp`, import.meta.url)), n);
  const art = fs.readFileSync(new URL("../src/art.js", import.meta.url), "utf8");
  assert.match(art, /drawSprite/);
});

test("v6.0 immersive attack button and skill icons", () => {
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /fab-atk/);
  assert.match(online, /skill-icon/);
  for (const n of ["skill-atk","skill-whirl","skill-shield","skill-holy",
    "skill-arrow","skill-fire","skill-meteor","skill-crown"])
    assert.ok(fs.existsSync(new URL(`../assets/${n}.webp`, import.meta.url)), n);
});

test("v6.1 ground textures and full monster sprites", () => {
  for (const n of ["mon-bat","mon-spider","mon-crab","mon-golem","mon-sheep","mon-fairy","mon-boar","mon-octopus"])
    assert.ok(fs.existsSync(new URL(`../assets/${n}.webp`, import.meta.url)), n);
  for (const n of ["ground-grass","ground-stone","ground-swamp","ground-sand"])
    assert.ok(fs.existsSync(new URL(`../assets/${n}.webp`, import.meta.url)), n);
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /技能鈕比例修正/);
});

test("v6.2 target frame does not block combat in immersive", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /目標資訊窗不擋戰鬥/);
});

test("v6.3 target frame cancelled and unified UI", () => {
  const css = fs.readFileSync(new URL("../src/style.css", import.meta.url), "utf8");
  assert.match(css, /整體介面統一優化/);
  assert.match(css, /body\.immersive #target-frame\{display:none!important\}/);
});

test("v6.4 fine animation and 56 unique monster sprites", () => {
  const art = fs.readFileSync(new URL("../src/art.js", import.meta.url), "utf8");
  assert.match(art, /細膩動畫/);
  assert.match(art, /MON_NAME_SPRITE/);
  for (let i = 1; i <= 56; i++)
    assert.ok(fs.existsSync(new URL(`../assets/mon-u${String(i).padStart(2,"0")}.webp`, import.meta.url)), i);
});

test("v6.5 hero swing pose with direction", () => {
  for (const n of ["hero-knight-atk","hero-ranger-atk","hero-warlock-atk","hero-monarch-atk"])
    assert.ok(fs.existsSync(new URL(`../assets/${n}.webp`, import.meta.url)), n);
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /heroDirY/);
});

test("v6.6 monster attack hurt death animation", () => {
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /monAnim/);
  assert.match(online, /dyingMons/);
  const art = fs.readFileSync(new URL("../src/art.js", import.meta.url), "utf8");
  assert.match(art, /受擊閃白/);
});

test("v6.7 hero four-direction walk sprites", () => {
  for (const c of ["knight","ranger","warlock","monarch"])
    for (const d of ["back","side"])
      assert.ok(fs.existsSync(new URL(`../assets/hero-${c}-${d}.webp`, import.meta.url)), c+d);
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /heroDir/);
});

test("v7.1 monster animation state is declared, not commented out", () => {
  const online = fs.readFileSync(new URL("../online.html", import.meta.url), "utf8");
  assert.match(online, /^const monAnim=new Map\(\), dyingMons=\[\];/m);
  assert.doesNotMatch(online, /\/\/[^\n]*const monAnim=/);
  assert.match(online, /cv\.width=cv\.width;/);
  const art = fs.readFileSync(new URL("../src/art.js", import.meta.url), "utf8");
  assert.match(art, /finally\{ c\.restore\(\); \}/);
});

test("v7.2 scenery object sprites exist and are wired", () => {
  const names=["tower","gate","wall","pillar","fence","signpost","portal","lamp",
    "oak","willow","rock","crystal","pond","bamboo","flowerbed","cloudpuff",
    "coral","lava","banner","chevaux","flag","windmill","floatisland","hotspring"];
  for(const n of names)
    assert.ok(fs.existsSync(new URL(`../assets/bg-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v7\.2 場景物件包/);
  assert.match(art,/portal:\"bg-portal\"/);
  assert.match(art,/\{static:true\}/);
  assert.match(art,/rift:\["crystal","pillar","portal"/);
});

test("v7.3 skill effect sprites exist and are wired", () => {
  const names=["charge","whirl","ironwall","judgment","pierce","arrowrain","windstep","snipe",
    "fireball","meteor","manashield","doomsday","kingsword","blessing","majesty","destiny"];
  for(const n of names)
    assert.ok(fs.existsSync(new URL(`../assets/fx-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v7\.3 技能特效包/);
  assert.match(art,/drawSkillFx/);
  const online=fs.readFileSync(new URL("../online.html", import.meta.url),"utf8");
  const game=fs.readFileSync(new URL("../src/game.js", import.meta.url),"utf8");
  assert.match(online,/spawnSkillFx/);
  assert.match(game,/spawnSkillFx/);
});

test("v7.4 boss presentation sprites exist and are wired", () => {
  const names=["warning","shockwave","enrage","crown","claw","portal","pillar","explosion"];
  for(const n of names)
    assert.ok(fs.existsSync(new URL(`../assets/boss-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v7\.4 BOSS 演出包/);
  assert.match(art,/drawBossAura/);
  const online=fs.readFileSync(new URL("../online.html", import.meta.url),"utf8");
  const game=fs.readFileSync(new URL("../src/game.js", import.meta.url),"utf8");
  assert.match(online,/bossEnragedSeen/);
  assert.match(game,/bossEnragedSeen/);
});

test("v7.5 map ambience sprites exist and are wired", () => {
  const names=["firefly","bubble","ember","petal","dust","shard","steam","leaf"];
  for(const n of names)
    assert.ok(fs.existsSync(new URL(`../assets/amb-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v7\.5 地圖氛圍細節包/);
  assert.match(art,/AMBIENCE/);
  assert.match(art,/rift:\["amb-shard"/);
});

test("v7.6 hero and pet action sprites exist and are wired", () => {
  for(const kind of ["cat","dog","bird","slime","fox","cloudsheep"])
    for(const stage of ["","1","2"])
      assert.ok(fs.existsSync(new URL(`../assets/pet-${kind}${stage}.webp`, import.meta.url)), kind+stage);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v7\.6 角色動作包/);
  assert.match(art,/v7\.6 寵物動作包/);
  const online=fs.readFileSync(new URL("../online.html", import.meta.url),"utf8");
  assert.match(online,/emote-bar/);
  const server=fs.readFileSync(new URL("../server/server.mjs", import.meta.url),"utf8");
  assert.match(server,/stage:p\.stage\|\|0/);
});

test("v7.7 main quest tracker reads mainIdx and claim clears backlog", () => {
  const online=fs.readFileSync(new URL("../online.html", import.meta.url),"utf8");
  assert.match(online,/MAINQUESTS\[me\.mainIdx\|\|0\]/);
  assert.doesNotMatch(online,/me\.mainQuest/);
  const server=fs.readFileSync(new URL("../server/server.mjs", import.meta.url),"utf8");
  assert.match(server,/主線一次完成/);
});

test("v7.8 gear appearance sprites exist and are wired", () => {
  for(const n of ["wings-white","wings-gold","wings-dark","cape-red","cape-violet","halo","aura-rune","aura-rainbow"])
    assert.ok(fs.existsSync(new URL(`../assets/gear-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v7\.8 裝備外觀包/);
  assert.match(art,/drawGearAppearance/);
  const server=fs.readFileSync(new URL("../server/server.mjs", import.meta.url),"utf8");
  assert.match(server,/gearFxOf/);
});

test("v7.9 village buildings and NPC sprites exist and are wired", () => {
  for(const n of ["shop","smithy","guildhall","inn","chapel","warehouse","alchemy","stable"])
    assert.ok(fs.existsSync(new URL(`../assets/bg-${n}.webp`, import.meta.url)), n);
  for(const n of ["merchant","blacksmith","elder","guard","priestess","alchemist","innkeeper","guide"])
    assert.ok(fs.existsSync(new URL(`../assets/npc-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v7\.9 村莊與 NPC 包/);
  assert.match(art,/VILLAGE_NPCS/);
});

test("v8.0 sky cloud sprites exist and cloud drift is slow", () => {
  for(const n of ["cloud1","cloud2","cloud3","cloud4","cloud-storm","cloud-dawn","cloud-night","cloud-dusk"])
    assert.ok(fs.existsSync(new URL(`../assets/sky-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/now\/60000/);
  assert.match(art,/cam\.cx\*0\.015/);
  const weather=fs.readFileSync(new URL("../src/weather.js", import.meta.url),"utf8");
  assert.match(weather,/v8\.0 清晨\/黃昏光束/);
  assert.match(weather,/v8\.0 夜晚流星/);
});

test("v8.1 combat hit FX sprites exist and are wired", () => {
  for(const n of ["slash-gold","slash-violet","slash-green","slash-red","impact","crit","soul","ring"])
    assert.ok(fs.existsSync(new URL(`../assets/hit-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v8\.1 戰鬥打擊感 2\.0/);
  assert.match(art,/drawSlashFx/);
  assert.match(art,/drawSoulFx/);
});

test("v8.2 UI icons exist and mobile perf guards are wired", () => {
  for(const n of ["charge","whirl","ironwall","judgment","pierce","arrowrain","windstep","snipe",
    "fireball","meteor","manashield","doomsday","kingsword","blessing","majesty","destiny",
    "sword","armor","ring","potion","scroll","diamond","gold","seal"])
    assert.ok(fs.existsSync(new URL(`../assets/icon-${n}.webp`, import.meta.url)), n);
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/懶載入/);
  assert.match(art,/ensureSprite/);
  const imm=fs.readFileSync(new URL("../src/immersive.js", import.meta.url),"utf8");
  assert.match(imm,/1\.6 : 2/);
});

test("v8.3 blue flash fix: canvas resize preserves frame", () => {
  const imm=fs.readFileSync(new URL("../src/immersive.js", import.meta.url),"utf8");
  assert.match(imm,/藍畫面閃爍修復/);
  assert.match(imm,/drawImage\(keep, 0, 0, w, h\)/);
  const online=fs.readFileSync(new URL("../online.html", import.meta.url),"utf8");
  assert.match(online,/^\s*Art\.beginLightingFrame\(fxQ\);/m);
});

test("v8.4 immersive drawer sits above backdrop", () => {
  const css=fs.readFileSync(new URL("../src/style.css", import.meta.url),"utf8");
  assert.match(css,/body\.immersive\.immersive-menu-open aside\{z-index:70\}/);
  const ui=fs.readFileSync(new URL("../src/ui.js", import.meta.url),"utf8");
  assert.match(ui,/closest\("aside,#cat-rail,#tabbar"\)/);
});

test("v8.5 all game sprites are WebP", () => {
  const fs2=fs.readdirSync(new URL("../assets", import.meta.url));
  assert.ok(fs2.length>=240);
  assert.ok(fs2.every(f=>f.endsWith(".webp")), fs2.filter(f=>!f.endsWith(".webp")).join(","));
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/全圖 WebP/);
});

test("v8.6 loading screen art and swipe-close guard", () => {
  for(const n of ["plain","swamp","ruin","mine","cloud","rift","village","dungeon"])
    assert.ok(fs.existsSync(new URL(`../assets/load-${n}.webp`, import.meta.url)), n);
  const ui=fs.readFileSync(new URL("../src/ui.js", import.meta.url),"utf8");
  assert.match(ui,/showLoading/);
  assert.match(ui,/dx > 90 && dx > Math\.abs\(dy\) \* 1\.8/);
});

test("v8.7 minimap and buff icons exist and are wired", () => {
  for(const n of ["map-village","map-shop","map-smithy","map-boss","map-portal",
    "map-quest","map-home","map-pet","buff-food","buff-home","buff-pet",
    "buff-lucky","buff-exp","buff-gold","buff-shield","buff-speed"])
    assert.ok(fs.existsSync(new URL(`../assets/icon-${n}.webp`, import.meta.url)), n);
  const ui=fs.readFileSync(new URL("../src/ui.js", import.meta.url),"utf8");
  assert.match(ui,/drawMapMarkers/);
  assert.match(ui,/buff-icon/);
});

test("v8.8 portraits and title badges exist and are wired", () => {
  for(const n of ["knight","ranger","warlock","monarch"])
    assert.ok(fs.existsSync(new URL(`../assets/portrait-${n}.webp`, import.meta.url)), n);
  for(const n of ["bronze","silver","trophy","crown","dragonslayer","rift","guild","legend"])
    assert.ok(fs.existsSync(new URL(`../assets/icon-badge-${n}.webp`, import.meta.url)), n);
  const ui=fs.readFileSync(new URL("../src/ui.js", import.meta.url),"utf8");
  assert.match(ui,/portraitHtml/);
  assert.match(ui,/titleBadge/);
});

test("v8.9 boss/dungeon tracks, combat intensity, skill sfx variants", () => {
  const au=fs.readFileSync(new URL("../src/audio.js", import.meta.url),"utf8");
  assert.match(au,/boss: \{bpm:144/);
  assert.match(au,/dungeon:\{bpm:88/);
  assert.match(au,/setIntensity/);
  assert.match(au,/火球呼嘯/);
  assert.match(au,/天命降臨聖歌/);
});

test("v8.10 render.yaml uses manual DATABASE_URL for Neon", () => {
  const y=fs.readFileSync(new URL("../render.yaml", import.meta.url),"utf8");
  assert.match(y,/Neon PostgreSQL/);
  assert.doesNotMatch(y,/fromDatabase/);
  assert.doesNotMatch(y,/DB_CREATED_AT/);
});

test("v8.11 non-immersive canvas keeps 8:5 aspect on narrow windows", () => {
  const css=fs.readFileSync(new URL("../src/style.css", import.meta.url),"utf8");
  assert.match(css,/v8\.11 PC 窄視窗畫面壓扁修復/);
  assert.match(css,/body:not\(\.immersive\) \.canvas-wrap\{aspect-ratio:8\/5\}/);
});

test("v8.12 collapsible menu defaults to hamburger only", () => {
  const ui=fs.readFileSync(new URL("../src/ui.js", import.meta.url),"utf8");
  const css=fs.readFileSync(new URL("../src/style.css", import.meta.url),"utf8");
  assert.match(ui,/railCollapsed:true/);
  assert.match(ui,/railV812/);
  assert.match(ui,/沉浸模式不自動收合/);
  assert.match(css,/v8\.12 收合式選單/);
});

test("v8.13 treasure hunter daily maps dig and chest monster", async () => {
  const fs2 = fs;
  for (const n of ["icon-treasure-map","icon-treasure-chest","mon-treasure"])
    assert.ok(fs2.existsSync(new URL("../assets/"+n+".webp", import.meta.url)), n);
  const srv=fs.readFileSync(new URL("../server/server.mjs", import.meta.url),"utf8");
  assert.match(srv,/\/api\/treasure\/claim/);
  assert.match(srv,/\/api\/treasure\/dig/);
  assert.match(srv,/寶箱怪/);
});

test("v8.13 treasure claim dig flow", async () => {
  await api("/api/register", { username:"treasure1", password:"secret1" });
  const login = await api("/api/login", { username:"treasure1", password:"secret1" });
  await api("/api/character", { name:"挖寶王", cls:"knight" }, login.data.token);
  const claim = await api("/api/treasure/claim", {}, login.data.token);
  assert.equal(claim.status, 200);
  assert.equal(claim.data.me.treasure.maps, 3);
  const again = await api("/api/treasure/claim", {}, login.data.token);
  assert.equal(again.status, 400);
  const dig = await api("/api/treasure/dig", {}, login.data.token);
  assert.equal(dig.status, 200);
  assert.equal(dig.data.me.treasure.maps, 2);
  assert.equal(dig.data.me.treasure.digs, 1);
});

test("v8.14 sprite integrity and gear fit", () => {
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/v8\.52 披風縮小貼肩背/);
  assert.match(art,/v8\.52 翅膀縮小貼肩/);
  for (const n of ["mon-u03","mon-u06","mon-u07","hero-monarch-atk","gear-cape-violet"])
    assert.ok(fs.existsSync(new URL("../assets/"+n+".webp", import.meta.url)), n);
});

test("v8.15 awakening routes and bigger world", async () => {
  const srv=fs.readFileSync(new URL("../server/server.mjs", import.meta.url),"utf8");
  assert.match(srv,/AWAKENINGS/);
  assert.match(srv,/W:3424, H:2144/);
  for (const n of ["icon-awaken-paladin","icon-awaken-emperor"])
    assert.ok(fs.existsSync(new URL("../assets/"+n+".webp", import.meta.url)), n);
  await api("/api/register", { username:"awaken1", password:"secret1" });
  const login = await api("/api/login", { username:"awaken1", password:"secret1" });
  await api("/api/character", { name:"覺醒者", cls:"monarch" }, login.data.token);
  const low = await api("/api/awaken", { id:"emperor" }, login.data.token);
  assert.equal(low.status, 400);
  const ch = __state.characters["awaken1"];
  ch.level = 60; ch.gold = 200000; ch.riftShards = 30;
  const okRes = await api("/api/awaken", { id:"emperor" }, login.data.token);
  assert.equal(okRes.status, 200);
  assert.equal(okRes.data.me.awakening.current, "emperor");
  const again = await api("/api/awaken", { id:"overlord" }, login.data.token);
  assert.equal(again.status, 400);
});

test("v8.16 sky temple zone monsters and quests", () => {
  const srv=fs.readFileSync(new URL("../server/server.mjs", import.meta.url),"utf8");
  assert.match(srv,/skytemple/);
  assert.match(srv,/蒼穹神使/);
  assert.match(srv,/templeSeals/);
  for (const n of ["mon-t01","mon-t10","load-skytemple"])
    assert.ok(fs.existsSync(new URL("../assets/"+n+".webp", import.meta.url)), n);
});

test("v8.18 ground cache and PWA install", () => {
  const art=fs.readFileSync(new URL("../src/art.js", import.meta.url),"utf8");
  assert.match(art,/groundCache/);
  const ui=fs.readFileSync(new URL("../src/ui.js", import.meta.url),"utf8");
  assert.match(ui,/beforeinstallprompt/);
  const sw=fs.readFileSync(new URL("../sw.js", import.meta.url),"utf8");
  assert.match(sw,/isAsset/);
});

test("v8.19 guild quest and shop", async () => {
  await api("/api/register", { username:"guild1", password:"secret1" });
  const login = await api("/api/login", { username:"guild1", password:"secret1" });
  await api("/api/character", { name:"盟主王", cls:"monarch" }, login.data.token);
  const ch = __state.characters["guild1"];
  ch.level = 25; ch.gold = 200000;
  const created = await api("/api/guild/create", { name:"測試血盟" }, login.data.token);
  assert.equal(created.status, 201);
  const early = await api("/api/guild/quest/claim", {}, login.data.token);
  assert.equal(early.status, 400);
  const g = Object.values(__state.guilds).find(x=>x.name==="測試血盟");
  g.questDate = new Date().toDateString();
  g.questKills = 999;
  const claim = await api("/api/guild/quest/claim", {}, login.data.token);
  assert.equal(claim.status, 200);
  assert.equal(claim.data.me.guildQuest.points, 100);
  const buy = await api("/api/guild/shop", { id:"potion" }, login.data.token);
  assert.equal(buy.status, 200);
  assert.equal(buy.data.me.guildQuest.points, 50);
});

test("v8.20 new year warmup phase", () => {
  const srv=fs.readFileSync(new URL("../server/server.mjs", import.meta.url),"utf8");
  assert.match(srv,/WARMUP_TASKS/);
  assert.match(srv,/leaderboard/);
});

test("v8.21 immersive drawer scroll and single unify", () => {
  const ui=fs.readFileSync(new URL("../src/ui.js", import.meta.url),"utf8");
  assert.match(ui,/沉浸模式取消滑動關閉/);
  const single=fs.readFileSync(new URL("../single.html", import.meta.url),"utf8");
  assert.match(single,/quest-tracker/);
  assert.match(single,/fab-atk/);
});

test("v8.22 skillbar attack button and counterattack", () => {
  const online=fs.readFileSync(new URL("../online.html", import.meta.url),"utf8");
  assert.match(online,/data-atk/);
  assert.match(online,/被攻擊自動反擊/);
});

test("v8.23 immersive drawer only closes via X", () => {
  const ui=fs.readFileSync(new URL("../src/ui.js", import.meta.url),"utf8");
  assert.match(ui,/沉浸模式點同分類不關閉/);
  assert.match(ui,/沉浸模式遮罩不關選單/);
});

test("v8.24 immersive drawer freeze fix", () => {
  const css=fs.readFileSync(new URL("../src/style.css", import.meta.url),"utf8");
  assert.match(css,/沉浸選單凍結修復/);
  assert.match(css,/drawer-backdrop\{pointer-events:none/);
});
