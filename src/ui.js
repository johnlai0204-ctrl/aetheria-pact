/* 蒼穹盟約 v2.9 — 節慶活動入口＋操作選單（單機/多人共用）
   選單資訊架構（功能分組＋桌面側欄分頁＋快捷列＋紅點統一）、
   戰鬥 HUD（目標資訊窗/buff 列/藥水數量/技能冷卻灰階）、
   小地圖放大檢視、設定面板（localStorage）、新手引導、長按 tooltip。
   不動遊戲邏輯：目標/buff/自身位置由 game.js / online.html 以 hook 餵入，
   大地圖點擊以 CustomEvent("aetheria:mapgo") 回報自動走路目標。 */
(function(){
  "use strict";
  var LS = "aetheria-ui-settings";
  var defaults = { shake:true, effects:"high", autoRange:560, autoPotion:40, tutorialSeen:false };
  var settings = Object.assign({}, defaults);
  try { Object.assign(settings, JSON.parse(localStorage.getItem(LS) || "{}")); } catch(e){}
  try { // 沿用舊版震動設定
    var old = JSON.parse(localStorage.getItem("aetheria-settings") || "{}");
    if (localStorage.getItem(LS) === null && old.shake === false) settings.shake = false;
  } catch(e){}
  function save(){ try { localStorage.setItem(LS, JSON.stringify(settings)); } catch(e){} }
  function applyBody(){ document.body.dataset.effects = settings.effects; }
  applyBody();

  var $ = function(id){ return document.getElementById(id); };
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var TEMPER = { aggro:"⚠ 主動攻擊", passive:"🌿 被動", coward:"🐾 膽小" };
  var STATE = { patrol:"巡邏中", chase:"戰鬥中 ❗", flee:"逃跑中 💨", recover:"回血中", "return":"返回領地" };
  var TABS = [
    ["battle","⚔️","戰鬥"],["char","👤","角色"],["bag","🎒","背包"],
    ["quest","📜","任務"],["social","🩸","社交"],["more","🌿","生活"]
  ];
  var GROUP_HEAD = {
    char:["👤 角色養成","裝備・外觀・收藏・圖鑑"],
    bag:["🎒 背包與交易","製作・商人・交易所"],
    quest:["📜 任務與挑戰","節慶活動・主線・委託・每日每週・副本・世界 BOSS"],
    social:["🩸 社交與血盟","組隊・血盟・攻城"],
    more:["🌿 生活與系統","生活・家園・寵物・排行榜・設定"]
  };

  /* ---------- 卡片分組（單機版卡片原本無 data-group，依標題歸類） ---------- */
  var GROUP_KEYS = [["char",["角色","裝備欄","外觀","收藏冊","怪物圖鑑"]],
    ["bag",["背包","裝備製作","村莊商人","交易所"]],
    ["quest",["節慶","活動","跨年","主線","委託","每日","每週","通行證","副本","世界 BOSS"]],
    ["social",["組隊","血盟","攻城"]],
    ["more",["生活","家園","寵物","排行","紀錄","世界頻道"]]];
  var aside = document.querySelector("aside");
  if (aside) aside.querySelectorAll(".card").forEach(function(card){
    if (card.dataset.group) return;
    var h = (card.querySelector("h2") || {}).textContent || "";
    var g = GROUP_KEYS.find(function(pair){ return pair[1].some(function(k){ return h.indexOf(k) >= 0; }); });
    card.dataset.group = g ? g[0] : "more";
  });

  /* ---------- 設定卡（系統分組，手機「生活」分頁/桌面側欄/沉浸選單皆可達） ---------- */
  var settingsCard = document.createElement("div");
  settingsCard.className = "card settings-card";
  settingsCard.dataset.group = "more";
  settingsCard.id = "settings-card";
  settingsCard.innerHTML =
    "<h2>⚙️ 設定</h2>" +
    '<div class="set-row"><span>🎵 音樂</span><button type="button" id="set-bgm" data-tip="開關背景音樂">開</button>' +
    '<input type="range" id="set-bgm-vol" min="0" max="100" aria-label="音樂音量"></div>' +
    '<div class="set-row"><span>🔊 音效</span><button type="button" id="set-sfx" data-tip="開關音效">開</button>' +
    '<input type="range" id="set-sfx-vol" min="0" max="100" aria-label="音效音量"></div>' +
    '<div class="set-row"><span>📳 畫面震動</span><button type="button" id="set-shake" data-tip="暴擊時畫面震動">開</button></div>' +
    '<div class="set-row"><span>✨ 特效密度</span><select id="set-effects" aria-label="特效密度">' +
    '<option value="high">高</option><option value="low">低</option><option value="off">關</option></select></div>' +
    '<div class="set-row"><span>🤖 自動戰鬥</span><button type="button" id="set-auto" data-tip="自動鎖定附近怪物攻擊">切換</button></div>' +
    '<div class="set-row"><span>🎯 自動索敵範圍</span><input type="range" id="set-auto-range" min="300" max="900" step="20" aria-label="自動索敵範圍">' +
    '<b id="set-auto-range-v"></b></div>' +
    '<div class="set-row"><span>🧪 自動喝水門檻</span><input type="range" id="set-auto-potion" min="0" max="80" step="5" aria-label="自動喝水門檻">' +
    '<b id="set-auto-potion-v"></b></div>' +
    '<div class="set-row"><span>🎓 新手引導</span><button type="button" id="set-tutorial">重新觀看</button></div>' +
    "<small>設定自動保存在此裝置（localStorage）。自動喝水門檻 0%＝不自動喝水，僅自動戰鬥時生效。</small>";
  if (aside) aside.appendChild(settingsCard);

  /* ---------- 分組標題列 ---------- */
  if (aside) Object.keys(GROUP_HEAD).forEach(function(group){
    var first = aside.querySelector('.card[data-group="' + group + '"]');
    if (!first) return;
    var head = document.createElement("div");
    head.className = "group-head"; head.dataset.group = group;
    head.innerHTML = "<b>" + GROUP_HEAD[group][0] + "</b><small>" + GROUP_HEAD[group][1] + "</small>";
    aside.insertBefore(head, first);
  });

  /* ---------- 桌面側欄分頁（>900px 顯示；手機用底部六分頁，沉浸用選單面板） ---------- */
  var sideTabs = document.createElement("nav");
  sideTabs.id = "side-tabs"; sideTabs.setAttribute("aria-label", "功能分頁");
  sideTabs.innerHTML = TABS.map(function(t){
    return '<button type="button" data-ui-tab="' + t[0] + '" data-tip="' + t[2] + '功能">' +
      t[1] + "<span>" + t[2] + '</span><i class="badge" data-badge="' + t[0] + '" hidden></i></button>';
  }).join("");
  if (aside) aside.insertBefore(sideTabs, aside.firstChild);

  /* ---------- 紅點：手機分頁列補齊所有分頁的 badge ---------- */
  document.querySelectorAll("#tabbar button").forEach(function(b){
    if (!b.querySelector(".badge")){
      var i = document.createElement("i");
      i.className = "badge"; i.hidden = true; i.dataset.badge = b.dataset.tab;
      b.appendChild(i);
    } else {
      b.querySelector(".badge").dataset.badge = b.dataset.tab;
    }
  });

  /* ---------- 常用功能快捷列（畫布下方中央，沉浸模式移至上方） ---------- */
  var wrap = document.querySelector(".canvas-wrap");
  var quickbar = document.createElement("nav");
  quickbar.id = "quickbar"; quickbar.setAttribute("aria-label", "常用功能快捷列");
  quickbar.innerHTML =
    '<button type="button" data-ui-tab="bag" data-tip="背包：裝備/製作/交易所">🎒<span>背包</span></button>' +
    '<button type="button" data-ui-tab="quest" data-tip="任務：主線/每日/副本">📜<span>任務</span>' +
      '<i class="badge" data-badge="quest" hidden></i></button>' +
    '<button type="button" data-ui-card="event" data-tip="節慶活動：任務/兌換/煙火">🎆<span>活動</span>' +
      '<i class="badge" data-badge="quest" hidden></i></button>' +
    '<button type="button" id="quick-map" data-tip="大地圖：查看分區與節點，點擊自動走路">🗺️<span>地圖</span></button>' +
    '<button type="button" data-ui-card="home" data-tip="家園：家具/種植/拜訪">🏡<span>家園</span>' +
      '<i class="badge" data-badge="more" hidden></i></button>' +
    '<button type="button" data-ui-card="pet" data-tip="寵物：孵化/餵食/跟隨">🐾<span>寵物</span></button>' +
    '<button type="button" data-ui-card="settings-card" data-tip="設定：音量/特效/自動戰鬥">⚙️<span>設定</span></button>';
  if (wrap) wrap.appendChild(quickbar);

  /* ---------- 戰鬥 HUD：目標資訊窗＋buff 列 ---------- */
  var targetFrame = document.createElement("div");
  targetFrame.id = "target-frame"; targetFrame.hidden = true;
  targetFrame.innerHTML = '<div class="tf-name"></div><div class="tf-meta"></div>' +
    '<div class="tf-bar"><div class="tf-fill"></div><span class="tf-hp"></span></div>';
  var buffRow = document.createElement("div");
  buffRow.id = "buff-row"; buffRow.setAttribute("aria-label", "增益效果");
  if (wrap){ wrap.appendChild(targetFrame); wrap.appendChild(buffRow); }

  var lastTargetSig = "";
  function setTarget(m){
    if (!m){ if (!targetFrame.hidden){ targetFrame.hidden = true; lastTargetSig = ""; } return; }
    var pct = Math.max(0, Math.min(100, m.max ? m.hp / m.max * 100 : 0));
    var sig = [m.name, m.level, m.temper, m.state, Math.ceil(m.hp), m.max].join("|");
    if (sig === lastTargetSig) return;
    lastTargetSig = sig;
    targetFrame.hidden = false;
    targetFrame.classList.toggle("aggro", m.temper === "aggro");
    targetFrame.querySelector(".tf-name").textContent =
      (m.icon || "") + " " + m.name + " Lv." + m.level + (m.boss ? " 👑" : "");
    targetFrame.querySelector(".tf-meta").textContent =
      (TEMPER[m.temper] || "") + (STATE[m.state] ? " · " + STATE[m.state] : "");
    targetFrame.querySelector(".tf-fill").style.width = pct + "%";
    targetFrame.querySelector(".tf-hp").textContent = Math.max(0, Math.ceil(m.hp)) + " / " + m.max;
  }

  var buffs = [];
  function setBuffs(list){ buffs = Array.isArray(list) ? list.filter(Boolean) : []; renderBuffs(); }
  function fmtLeft(until){
    var s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }
  function renderBuffs(){
    var now = Date.now();
    buffs = buffs.filter(function(b){ return !b.until || b.until > now; });
    buffRow.innerHTML = buffs.map(function(b){
      return '<span class="buff-chip" data-tip="' + esc(b.label || "") + '">' + esc(b.icon || "✨") +
        "<b>" + esc(b.text || "") + "</b>" +
        (b.until ? "<small>" + fmtLeft(b.until) + "</small>" : "") + "</span>";
    }).join("");
    buffRow.hidden = !buffs.length;
  }

  /* ---------- 分頁切換（統一入口：側欄/快捷列/手機分頁/沉浸選單同步） ---------- */
  function goTab(tab, cardId){
    document.body.dataset.tab = tab;
    document.querySelectorAll("#tabbar button").forEach(function(x){
      x.classList.toggle("on", x.dataset.tab === tab); });
    syncSideTabs();
    if (document.body.classList.contains("immersive") && tab !== "battle")
      document.body.classList.add("immersive-menu-open");
    if (tab === "more") markHomeSeen();
    if (cardId){
      var card = $(cardId) && $(cardId).closest(".card") || $(cardId);
      setTimeout(function(){
        if (card){ card.scrollIntoView({ behavior:"smooth", block:"start" });
          card.classList.remove("flash"); void card.offsetWidth; card.classList.add("flash"); }
      }, 60);
    } else if (window.innerWidth <= 900 && !document.body.classList.contains("immersive")){
      window.scrollTo({ top:0 });
    }
  }
  function syncSideTabs(){
    var tab = document.body.dataset.tab || "battle";
    sideTabs.querySelectorAll("button").forEach(function(x){
      x.classList.toggle("on", x.dataset.uiTab === tab); });
  }
  document.addEventListener("click", function(e){
    var cardBtn = e.target.closest("[data-ui-card]");
    if (cardBtn){ goTab(cardBtn.dataset.uiCard === "event" ? "quest" : "more", cardBtn.dataset.uiCard); return; }
    var tabBtn = e.target.closest("[data-ui-tab]");
    if (tabBtn){ goTab(tabBtn.dataset.uiTab); return; }
    if (e.target.closest("#quick-map")) openBigMap();
  });
  // 手機分頁/沉浸選單切換後同步側欄高亮（既有 handler 只改 body[data-tab]）
  if (window.MutationObserver)
    new MutationObserver(syncSideTabs).observe(document.body, { attributes:true, attributeFilter:["data-tab"] });
  syncSideTabs();

  /* ---------- 紅點統一邏輯 ---------- */
  var LS_HOME_SEEN = "aetheria-home-msg-seen";
  function homeMsgCount(){
    var el = $("home"); if (!el) return 0;
    var m = el.textContent.match(/我的留言板：([\s\S]*)$/);
    if (!m || /還沒有訪客留言/.test(m[1])) return 0;
    return (m[1].match(/：「/g) || []).length;
  }
  function markHomeSeen(){
    try { localStorage.setItem(LS_HOME_SEEN, String(homeMsgCount())); } catch(e){}
  }
  function setBadge(tab, n){
    document.querySelectorAll('[data-badge="' + tab + '"]').forEach(function(b){
      b.hidden = !n; b.textContent = n > 9 ? "9+" : (n || ""); });
  }
  function syncBadges(){
    var quest = $("quest-badge");
    var questN = quest && !quest.hidden ? parseInt(quest.textContent, 10) || 1 : 0;
    // quest-badge 本身也在 [data-badge=quest] 集合內，避免覆寫其數字
    document.querySelectorAll('[data-badge="quest"]').forEach(function(b){
      if (b.id === "quest-badge") return;
      b.hidden = !questN; b.textContent = questN > 9 ? "9+" : (questN || ""); });
    var seen = 0;
    try { seen = parseInt(localStorage.getItem(LS_HOME_SEEN) || "0", 10) || 0; } catch(e){}
    var homeNew = Math.max(0, homeMsgCount() - seen);
    if (document.body.dataset.tab === "more" && homeNew) markHomeSeen(), homeNew = 0;
    setBadge("more", homeNew);
    var party = $("party");
    setBadge("social", party && /邀請你組隊/.test(party.textContent) ? 1 : 0);
    var menuBtn = $("immersive-menu");
    if (menuBtn) menuBtn.classList.toggle("has-badge", !!(questN || homeNew));
  }

  /* ---------- 藥水數量＋技能冷卻灰階/tooltip ---------- */
  var fabPotion = $("fab-potion");
  if (fabPotion && !fabPotion.querySelector(".fab-count")){
    var fc = document.createElement("i"); fc.className = "fab-count"; fabPotion.appendChild(fc);
  }
  function syncHudExtras(){
    var plate = $("nameplate");
    var m = plate && plate.textContent.match(/🧪x(\d+)/);
    if (m){
      var n = m[1];
      var badge = fabPotion && fabPotion.querySelector(".fab-count");
      if (badge) badge.textContent = n;
      var btn = $("btn-potion");
      if (btn) btn.textContent = "🧪 藥水 x" + n + " (E)";
      if (fabPotion) fabPotion.dataset.tip = "藥水 x" + n + "（E）";
    }
    document.querySelectorAll("#skillbar button").forEach(function(b){
      var cd = b.querySelector(".cd");
      var cooling = !!(cd && cd.textContent.trim());
      b.classList.toggle("cooling", cooling);
      if (!b.dataset.tip){
        var small = b.querySelector("small");
        b.dataset.tip = b.textContent.replace(/\s+/g, " ").trim() +
          (small ? "" : "");
      }
    });
    renderBuffs();
    syncBadges();
  }

  /* ---------- 大地圖放大檢視 ---------- */
  var selfPos = null; // {x,y,small,zoneName}
  function setSelf(x, y, small, zoneName){ selfPos = { x:x, y:y, small:!!small, zoneName:zoneName || "" }; }
  var modal = document.createElement("div");
  modal.id = "bigmap-modal"; modal.hidden = true;
  modal.innerHTML = '<div class="bigmap-card" role="dialog" aria-label="大地圖">' +
    '<div class="bigmap-head"><b id="bigmap-title">🗺️ 大地圖</b>' +
    '<button type="button" id="bigmap-close">✕ 關閉</button></div>' +
    '<canvas id="bigmap" width="800" height="500"></canvas>' +
    '<div class="bigmap-legend">🏠 村莊安全區（商人/傳送）　🌿 練功區　⚔️ 菁英區　👑 BOSS 區' +
    '　🎣 釣魚點　🌿⛏️🪵 採集點　● 自己　點地圖自動走路前往</div></div>';
  document.body.appendChild(modal);
  function lifeNodePos(zoneIdx){
    var o = (zoneIdx || 0) * 53 % 120;
    return [{kind:"fish",icon:"🎣",x:360+o,y:560},{kind:"fish",icon:"🎣",x:1780-o,y:600},
      {kind:"herb",icon:"🌿",x:560,y:950-o},{kind:"ore",icon:"⛏️",x:1660-o,y:940},
      {kind:"wood",icon:"🪵",x:300+o,y:1010}];
  }
  function drawBigMap(){
    var cv = $("bigmap"), c = cv.getContext("2d");
    var small = selfPos && selfPos.small;
    var W = small ? 960 : 2140, H = small ? 600 : 1340;
    var X = function(x){ return x / W * 800; }, Y = function(y){ return y / H * 500; };
    c.fillStyle = "#eef6df"; c.fillRect(0, 0, 800, 500);
    if (!small){
      c.fillStyle = "rgba(244,160,90,.35)"; c.fillRect(X(1450), 0, 800 - X(1450), 500); // 菁英區
      c.fillStyle = "rgba(232,106,94,.35)"; c.fillRect(X(650), 0, X(1490) - X(650), Y(430)); // BOSS 區
      c.fillStyle = "rgba(127,200,110,.28)"; c.fillRect(0, Y(430), X(1450), 500 - Y(430)); // 練功區
      c.strokeStyle = "rgba(169,140,100,.9)"; c.lineWidth = 5; c.beginPath();
      c.moveTo(X(1070), Y(1300)); c.lineTo(X(1070), Y(240));
      c.moveTo(X(220), Y(760)); c.lineTo(X(1930), Y(760)); c.stroke(); c.lineWidth = 1;
      c.font = "bold 20px sans-serif"; c.textAlign = "center"; c.fillStyle = "#7a5c33";
      c.fillText("🌿 練功區", X(560), Y(760));
      c.fillText("⚔️ 菁英區", X(1760), Y(760));
      c.fillText("👑 BOSS 區", X(1070), Y(210));
      c.font = "30px serif"; c.fillText("👑", X(1070), Y(240) + 34);
      // 安全區＋商人/傳送標記
      c.fillStyle = "rgba(255,233,168,.95)"; c.beginPath();
      c.arc(X(1070), Y(1120), 200 / W * 800, 0, 7); c.fill();
      c.strokeStyle = "#c9a86a"; c.lineWidth = 2; c.stroke(); c.lineWidth = 1;
      c.font = "bold 18px sans-serif"; c.fillStyle = "#7a5c33";
      c.fillText("🏠 村莊安全區", X(1070), Y(1120) - 6);
      c.font = "15px sans-serif";
      c.fillText("🏪 商人・🌀 傳送點", X(1070), Y(1120) + 18);
      // 釣魚/採集點
      c.font = "22px serif";
      lifeNodePos(selfPos && selfPos.zoneIdx).forEach(function(n){ c.fillText(n.icon, X(n.x), Y(n.y)); });
    } else {
      c.font = "bold 20px sans-serif"; c.textAlign = "center"; c.fillStyle = "#7a5c33";
      c.fillText("🏠 安全區", X(480), Y(520));
    }
    if (selfPos){
      c.fillStyle = "#f4c95d"; c.beginPath();
      c.arc(X(selfPos.x), Y(selfPos.y), 9, 0, 7); c.fill();
      c.strokeStyle = "#7a5c33"; c.lineWidth = 2.5; c.stroke(); c.lineWidth = 1;
      c.font = "bold 15px sans-serif"; c.fillStyle = "#7a5c33";
      c.fillText("● 自己", X(selfPos.x), Y(selfPos.y) - 14);
    }
    c.strokeStyle = "#c9a86a"; c.lineWidth = 3; c.strokeRect(0, 0, 800, 500); c.lineWidth = 1;
    $("bigmap-title").textContent = "🗺️ 大地圖" +
      (selfPos && selfPos.zoneName ? "・" + selfPos.zoneName : "");
  }
  function openBigMap(){ modal.hidden = false; drawBigMap(); }
  function closeBigMap(){ modal.hidden = true; }
  $("bigmap-close").addEventListener("click", closeBigMap);
  modal.addEventListener("pointerdown", function(e){ if (e.target === modal) closeBigMap(); });
  $("bigmap").addEventListener("pointerdown", function(e){
    var r = e.currentTarget.getBoundingClientRect();
    var small = selfPos && selfPos.small;
    var x = (e.clientX - r.left) / r.width * (small ? 960 : 2140);
    var y = (e.clientY - r.top) / r.height * (small ? 600 : 1340);
    document.dispatchEvent(new CustomEvent("aetheria:mapgo", { detail:{ x:x, y:y } }));
    closeBigMap();
  });
  // 點小地圖改開大地圖（原本直接自動走路，改為放大檢視後再點目標）
  var minimap = $("minimap");
  if (minimap){
    minimap.dataset.tip = "點開大地圖";
    minimap.addEventListener("pointerdown", function(e){
      e.preventDefault(); e.stopPropagation(); openBigMap();
    }, true);
  }

  /* ---------- 長按 tooltip ---------- */
  var tooltip = document.createElement("div");
  tooltip.id = "ui-tooltip"; tooltip.hidden = true;
  document.body.appendChild(tooltip);
  var tipTimer = 0;
  function showTip(text, x, y){
    tooltip.textContent = text; tooltip.hidden = false;
    tooltip.style.left = Math.min(window.innerWidth - 190, Math.max(8, x - 70)) + "px";
    tooltip.style.top = Math.max(8, y - 64) + "px";
  }
  document.addEventListener("pointerdown", function(e){
    var b = e.target.closest("[data-tip]");
    if (!b) return;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function(){ showTip(b.dataset.tip, e.clientX, e.clientY); }, 500);
  });
  ["pointerup", "pointercancel", "pointermove"].forEach(function(ev){
    document.addEventListener(ev, function(){
      clearTimeout(tipTimer);
      setTimeout(function(){ tooltip.hidden = true; }, 1200);
    }, { passive:true });
  });

  /* ---------- 設定面板接線 ---------- */
  var AU = window.AetheriaAudio;
  function syncSettingsUI(){
    if (AU){
      $("set-bgm").textContent = AU.settings.bgm ? "開" : "關";
      $("set-bgm").classList.toggle("on", AU.settings.bgm);
      $("set-sfx").textContent = AU.settings.sfx ? "開" : "關";
      $("set-sfx").classList.toggle("on", AU.settings.sfx);
      $("set-bgm-vol").value = Math.round(AU.settings.bgmVol * 100);
      $("set-sfx-vol").value = Math.round(AU.settings.sfxVol * 100);
    }
    $("set-shake").textContent = settings.shake ? "開" : "關";
    $("set-shake").classList.toggle("on", settings.shake);
    $("set-effects").value = settings.effects;
    $("set-auto-range").value = settings.autoRange;
    $("set-auto-range-v").textContent = settings.autoRange;
    $("set-auto-potion").value = settings.autoPotion;
    $("set-auto-potion-v").textContent = settings.autoPotion + "%";
    var autoBtn = $("btn-auto");
    if (autoBtn) $("set-auto").textContent = /開$/.test(autoBtn.textContent.trim()) ? "開" : "關";
  }
  if (AU){
    $("set-bgm").addEventListener("click", function(){ AU.setBgm(!AU.settings.bgm); syncSettingsUI(); });
    $("set-sfx").addEventListener("click", function(){ AU.setSfx(!AU.settings.sfx); syncSettingsUI(); });
    $("set-bgm-vol").addEventListener("input", function(e){ AU.setVolumes(e.target.value / 100, null); });
    $("set-sfx-vol").addEventListener("input", function(e){ AU.setVolumes(null, e.target.value / 100); });
  }
  $("set-shake").addEventListener("click", function(){
    settings.shake = !settings.shake; save(); syncSettingsUI(); });
  $("set-effects").addEventListener("change", function(e){
    settings.effects = e.target.value; save(); applyBody(); });
  $("set-auto").addEventListener("click", function(){
    var b = $("btn-auto"); if (b) b.click(); setTimeout(syncSettingsUI, 50); });
  $("set-auto-range").addEventListener("input", function(e){
    settings.autoRange = +e.target.value; save(); syncSettingsUI(); });
  $("set-auto-potion").addEventListener("input", function(e){
    settings.autoPotion = +e.target.value; save(); syncSettingsUI(); });
  $("set-tutorial").addEventListener("click", function(){ showTutorial(true); });
  syncSettingsUI();

  /* ---------- 新手引導 ---------- */
  var STEPS = [
    ["🧭 移動", "手機左下搖桿、電腦 WASD／方向鍵移動；點地面走過去，點小地圖開大地圖再點目標自動走路。"],
    ["⚔️ 攻擊與技能", "點怪物鎖定攻擊，空白鍵普攻、1–4 技能；⚠紅名是主動攻擊怪，靠近會追你，小心！"],
    ["🧪 藥水與快捷", "E 或右下藥水鈕喝水回復；🤖 自動狩獵會自動索敵（範圍與喝水門檻可在 ⚙️ 設定調整）。"],
    ["📜 選單", "下方分頁切換角色/背包/任務/社交/生活；畫面下方快捷列可直達背包、任務、地圖、家園、寵物與設定。紅點＝有獎勵可領或新留言。"]
  ];
  var tutorial = document.createElement("div");
  tutorial.id = "tutorial"; tutorial.hidden = true;
  document.body.appendChild(tutorial);
  var stepIdx = 0;
  function renderStep(){
    var s = STEPS[stepIdx];
    tutorial.innerHTML = '<div class="tut-card" role="dialog" aria-label="新手引導">' +
      "<b>" + s[0] + "（" + (stepIdx + 1) + "/" + STEPS.length + "）</b><p>" + s[1] + "</p>" +
      '<div class="tut-btns"><button type="button" id="tut-skip">跳過</button>' +
      '<button type="button" id="tut-next">' + (stepIdx === STEPS.length - 1 ? "開始冒險！" : "下一步") +
      "</button></div></div>";
    $("tut-skip").addEventListener("click", finishTutorial);
    $("tut-next").addEventListener("click", function(){
      if (stepIdx >= STEPS.length - 1) finishTutorial();
      else { stepIdx++; renderStep(); }
    });
  }
  function finishTutorial(){
    tutorial.hidden = true;
    settings.tutorialSeen = true; save();
  }
  function showTutorial(force){
    if (!force && settings.tutorialSeen) return;
    stepIdx = 0; tutorial.hidden = false; renderStep();
  }
  // 首次登入顯示：多人版等登入完成，單機版直接顯示
  var tutTries = 0;
  var tutTimer = setInterval(function(){
    tutTries++;
    var online = document.body.classList.contains("online");
    if (!online || document.body.classList.contains("logged-in") || tutTries > 40){
      clearInterval(tutTimer);
      if (!online || document.body.classList.contains("logged-in")) showTutorial(false);
    }
  }, 500);

  setInterval(syncHudExtras, 700);
  syncHudExtras();

  window.AetheriaUI = {
    settings: settings,
    saveSettings: save,
    goTab: goTab,
    setTarget: setTarget,
    setBuffs: setBuffs,
    setSelf: function(x, y, small, zoneName, zoneIdx){
      setSelf(x, y, small, zoneName);
      if (selfPos) selfPos.zoneIdx = zoneIdx || 0;
    },
    openBigMap: openBigMap,
    showTutorial: showTutorial,
    effectScale: function(){
      return settings.effects === "off" ? 0 : settings.effects === "low" ? 0.35 : 1; },
    syncBadges: syncBadges
  };
})();
