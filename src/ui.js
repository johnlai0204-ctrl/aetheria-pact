/* 蒼穹盟約 v3.3 角色怪物精緻化設定（擊殺慢動作開關）；v3.2 天氣晝夜 HUD＋時鐘設定；v3.1 — 分類小按鈕列＋抽屜面板（單機/多人共用）
   v2.9.1：功能列表不再常駐擋畫面——右緣小圖示按鈕點開單一分類抽屜，
   可收合/自動淡化；面板懶渲染（只渲染開啟分類）、長列表分段、紅點節流。
   選單資訊架構（功能分組＋桌面側欄分頁＋快捷列＋紅點統一）、
   戰鬥 HUD（目標資訊窗/buff 列/藥水數量/技能冷卻灰階）、
   小地圖放大檢視、設定面板（localStorage）、新手引導、長按 tooltip。
   不動遊戲邏輯：目標/buff/自身位置由 game.js / online.html 以 hook 餵入，
   大地圖點擊以 CustomEvent("aetheria:mapgo") 回報自動走路目標。 */
(function(){
  "use strict";
  var LS = "aetheria-ui-settings";
  var defaults = { shake:true, slowMo:true, effects:"high", autoRange:560, autoPotion:40, tutorialSeen:false,
    railCollapsed:true, railFade:true, clockMode:"game" };
  var settings = Object.assign({}, defaults);
  try { Object.assign(settings, JSON.parse(localStorage.getItem(LS) || "{}")); } catch(e){}
  try { // 沿用舊版震動設定
    var old = JSON.parse(localStorage.getItem("aetheria-settings") || "{}");
    if (localStorage.getItem(LS) === null && old.shake === false) settings.shake = false;
  } catch(e){}
  function save(){ try { localStorage.setItem(LS, JSON.stringify(settings)); } catch(e){} }
  // v8.12 收合式選單：預設只留 ☰ 按鈕（舊設定一次性遷移，之後尊重玩家選擇）
  if (!settings.railV812){ settings.railCollapsed = true; settings.railV812 = true; save(); }
  function applyBody(){ document.body.dataset.effects = settings.effects; }
  applyBody();

  var $ = function(id){ return document.getElementById(id); };
  var esc = function(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){
    return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); };
  var TEMPER = { aggro:"⚠ 主動攻擊", passive:"🌿 被動", coward:"🐾 膽小" };
  var STATE = { patrol:"巡邏中", chase:"戰鬥中 ❗", flee:"逃跑中 💨", recover:"回血中", "return":"返回領地" };
  /* v2.9.1 分類小按鈕：一次只開一個分類抽屜 */
  var CATS = [
    ["battle","⚔️","戰鬥"],["char","👤","角色"],["bag","🎒","背包"],
    ["quest","📜","任務"],["social","🩸","社交"],["life","🌿","生活"],
    ["home","🏡","家園"],["pet","🐾","寵物"],["event","🎆","活動"],
    ["arena","🏟️","競技"],["settings","⚙️","設定"]
  ];
  var CAT_TAB = { battle:"battle", char:"char", bag:"bag", quest:"quest",
    social:"social", life:"more", home:"more", pet:"more", event:"quest", arena:"social", settings:"more" };
  var CAT_TITLE = {};
  CATS.forEach(function(c){ CAT_TITLE[c[0]] = c[1] + " " + c[2]; });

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
  settingsCard.dataset.cat = "settings";
  settingsCard.id = "settings-card";
  settingsCard.innerHTML =
    "<h2>⚙️ 設定</h2>" +
    '<div class="set-row"><span>🎵 音樂</span><button type="button" id="set-bgm" data-tip="開關背景音樂">開</button>' +
    '<input type="range" id="set-bgm-vol" min="0" max="100" aria-label="音樂音量"></div>' +
    '<div class="set-row"><span>🔊 音效</span><button type="button" id="set-sfx" data-tip="開關音效">開</button>' +
    '<input type="range" id="set-sfx-vol" min="0" max="100" aria-label="音效音量"></div>' +
    '<div class="set-row"><span>📳 畫面震動</span><button type="button" id="set-shake" data-tip="暴擊時畫面震動">開</button></div>' +
    '<div class="set-row"><span>🐌 擊殺慢動作</span><button type="button" id="set-slowmo" data-tip="擊殺怪物時短暫慢動作演出">開</button></div>' +
    '<div class="set-row"><span>✨ 特效密度</span><select id="set-effects" aria-label="特效密度">' +
    '<option value="high">高</option><option value="low">低</option><option value="off">關</option></select></div>' +
    '<div class="set-row"><span>🕐 晝夜時鐘</span><select id="set-clock" aria-label="晝夜時鐘">' +
    '<option value="game">遊戲加速（2.5分=1小時）</option><option value="real">台灣真實時間</option></select></div>' +
    '<div class="set-row"><span>🤖 自動戰鬥</span><button type="button" id="set-auto" data-tip="自動鎖定附近怪物攻擊">切換</button></div>' +
    '<div class="set-row"><span>🎯 自動索敵範圍</span><input type="range" id="set-auto-range" min="300" max="900" step="20" aria-label="自動索敵範圍">' +
    '<b id="set-auto-range-v"></b></div>' +
    '<div class="set-row"><span>🧪 自動喝水門檻</span><input type="range" id="set-auto-potion" min="0" max="80" step="5" aria-label="自動喝水門檻">' +
    '<b id="set-auto-potion-v"></b></div>' +
    '<div class="set-row"><span>🎓 新手引導</span><button type="button" id="set-tutorial">重新觀看</button></div>' +
    '<div class="set-row"><span>🧭 選單按鈕列</span><button type="button" id="set-rail" data-tip="右緣分類小按鈕收合/展開">展開</button></div>' +
    '<div class="set-row"><span>🌫️ 按鈕自動淡化</span><button type="button" id="set-rail-fade" data-tip="戰鬥中按鈕列自動變淡，操作時浮現">開</button></div>' +
    "<small>設定自動保存在此裝置（localStorage）。自動喝水門檻 0%＝不自動喝水，僅自動戰鬥時生效。</small>";
  if (aside) aside.appendChild(settingsCard);

  /* ---------- v2.9.1 卡片分類歸屬（抽屜一次只顯示一個分類） ---------- */
  var CAT_BY_ID = { life:"life", home:"home", pet:"pet", event:"event", arena:"arena",
    rank:"social", log:"social" };
  if (aside) aside.querySelectorAll(".card").forEach(function(card){
    if (card.dataset.cat) return;
    var found = null;
    Object.keys(CAT_BY_ID).forEach(function(id){
      if (!found && card.querySelector("#" + id)) found = CAT_BY_ID[id]; });
    if (!found){
      var h = (card.querySelector("h2") || {}).textContent || "";
      if (/競技場|PvP/.test(h)) found = "arena";
      else if (/節慶|活動|跨年/.test(h)) found = "event";
      else if (/家園/.test(h)) found = "home";
      else if (/寵物/.test(h)) found = "pet";
      else if (/生活/.test(h)) found = "life";
      else if (/排行|紀錄|頻道/.test(h)) found = "social";
    }
    card.dataset.cat = found ||
      (["char","bag","quest","social"].indexOf(card.dataset.group) >= 0
        ? card.dataset.group : "life");
  });

  /* ---------- v2.9.1 右緣分類小按鈕列（取代常駐側欄/快捷列/底部分頁） ---------- */
  var wrap = document.querySelector(".canvas-wrap");
  var backdrop = document.createElement("div");
  backdrop.id = "drawer-backdrop"; backdrop.hidden = true;
  document.body.appendChild(backdrop);
  var rail = document.createElement("nav");
  rail.id = "cat-rail"; rail.setAttribute("aria-label", "功能分類");
  rail.innerHTML =
    '<button type="button" id="rail-toggle" data-tip="收合/展開功能按鈕" aria-label="收合或展開功能按鈕">' +
      '<span id="rail-toggle-icon">☰</span><i class="badge" id="rail-badge" hidden></i></button>' +
    CATS.map(function(c){
      return '<button type="button" class="cat-btn" data-cat="' + c[0] +
        '" data-tip="' + c[2] + (c[0] === "battle" ? "：回到戰鬥畫面" : "：點開/再點關閉") +
        '" aria-label="' + c[2] + '">' + c[1] + "<span>" + c[2] + "</span>" +
        '<i class="badge" data-badge="' + c[0] + '" hidden></i></button>';
    }).join("");
  document.body.appendChild(rail);
  /* 抽屜標題列（拖曳把手＋關閉鈕），aside 本身即抽屜 */
  var drawerHead = document.createElement("div");
  drawerHead.id = "drawer-head";
  drawerHead.innerHTML = '<span id="drawer-grip" aria-hidden="true"></span>' +
    '<b id="drawer-title"></b>' +
    '<button type="button" id="drawer-close" aria-label="關閉面板">✕</button>';
  if (aside) aside.insertBefore(drawerHead, aside.firstChild);
  document.body.dataset.drawer = "";

  /* ---------- 戰鬥 HUD：目標資訊窗＋buff 列 ---------- */
  var targetFrame = document.createElement("div");
  targetFrame.id = "target-frame"; targetFrame.hidden = true;
  targetFrame.innerHTML = '<div class="tf-name"></div><div class="tf-meta"></div>' +
    '<div class="tf-bar"><div class="tf-fill"></div><span class="tf-hp"></span></div>';
  var buffRow = document.createElement("div");
  buffRow.id = "buff-row"; buffRow.setAttribute("aria-label", "增益效果");
  var weatherChip = document.createElement("div");
  weatherChip.id = "weather-chip"; weatherChip.setAttribute("aria-label", "目前時段與天氣");
  weatherChip.hidden = true;
  if (wrap){ wrap.appendChild(targetFrame); wrap.appendChild(buffRow); wrap.appendChild(weatherChip); }
  /* v8.18 PWA 安裝提示：可安裝時顯示按鈕，已安裝/已關閉不再打擾 */
  (function(){
    var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches)
      || navigator.standalone === true;
    if (standalone || localStorage.getItem("aetheria-pwa-dismissed")) return;
    var deferred = null;
    var btn = document.createElement("button");
    btn.id = "pwa-install"; btn.type = "button"; btn.hidden = true;
    btn.textContent = "📲 安裝蒼穹盟約到桌面";
    btn.onclick = function(){
      if (deferred){ deferred.prompt();
        deferred.userChoice.then(function(){ btn.hidden = true; deferred = null; }); }
      else { btn.textContent = "iPhone：分享 → 加入主畫面"; }
    };
    var close = document.createElement("span");
    close.textContent = " ✕"; close.setAttribute("aria-label","關閉安裝提示");
    close.onclick = function(e){ e.stopPropagation(); btn.hidden = true;
      try { localStorage.setItem("aetheria-pwa-dismissed","1"); } catch(err){} };
    btn.appendChild(close);
    document.body.appendChild(btn);
    window.addEventListener("beforeinstallprompt", function(e){
      e.preventDefault(); deferred = e; btn.hidden = false; });
    if (/iPhone|iPad/.test(navigator.userAgent))
      setTimeout(function(){ if (!deferred) btn.hidden = false; }, 4000);
  })();
  var lastWeatherSig = "";
  function setWeather(text){
    if (!text){ if (!weatherChip.hidden){ weatherChip.hidden = true; lastWeatherSig = ""; } return; }
    if (text === lastWeatherSig) return; // 未變不碰 DOM
    lastWeatherSig = text;
    weatherChip.textContent = text;
    weatherChip.hidden = false;
  }

  var lastTargetSig = "";
  function setTarget(m){
    if (!m || !m.name){ if (!targetFrame.hidden){ targetFrame.hidden = true; lastTargetSig = ""; } return; } // v8.17 遠距圓點無 name，不顯示 undefined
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
  var lastBuffSig = null;
  function renderBuffs(){
    var now = Date.now();
    buffs = buffs.filter(function(b){ return !b.until || b.until > now; });
    var sig = buffs.map(function(b){
      return b.icon + b.text + (b.until ? fmtLeft(b.until) : ""); }).join("|");
    if (sig === lastBuffSig) return; // 內容未變不重繪 DOM
    lastBuffSig = sig;
    buffRow.innerHTML = buffs.map(function(b){
      var iconHtml = /^icon-/.test(b.icon || "")
        ? '<img class="buff-icon" src="assets/' + b.icon + '.webp" alt="">'
        : esc(b.icon || "✨"); // v8.7 狀態圖示
      return '<span class="buff-chip" data-tip="' + esc(b.label || "") + '">' + iconHtml +
        "<b>" + esc(b.text || "") + "</b>" +
        (b.until ? "<small>" + fmtLeft(b.until) + "</small>" : "") + "</span>";
    }).join("");
    buffRow.hidden = !buffs.length;
  }

  /* ---------- v2.9.1 抽屜開關（一次一個；再點同鈕/點畫面/背景/Esc/滑動關閉） ---------- */
  var openCatState = "";
  var lastCat = "char";
  function openCat(){ return openCatState; }
  function isOpen(cat){ return openCatState === cat; }
  function applyDrawer(){
    document.body.dataset.drawer = openCatState;
    document.body.dataset.tab = openCatState ? CAT_TAB[openCatState] : "battle";
    backdrop.hidden = !openCatState;
    document.body.classList.toggle("immersive-menu-open",
      !!openCatState && document.body.classList.contains("immersive"));
    $("drawer-title").textContent = openCatState ? CAT_TITLE[openCatState] : "";
    rail.querySelectorAll(".cat-btn").forEach(function(b){
      var on = b.dataset.cat === openCatState ||
        (b.dataset.cat === "battle" && !openCatState);
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (aside) aside.setAttribute("aria-hidden", openCatState ? "false" : "true");
  }
  function setDrawer(cat){
    if (cat === "battle") cat = "";
    if (cat && !CAT_TAB[cat]) cat = "";
    if (cat === openCatState) return;
    openCatState = cat;
    if (cat) lastCat = cat;
    applyDrawer();
    wakeRail();
    if (cat === "home") markHomeSeen();
    if (cat === "settings") syncSettingsUI();
    /* 懶渲染通知：遊戲邏輯只渲染開啟中的分類 */
    document.dispatchEvent(new CustomEvent("aetheria:drawer", { detail:{ cat:cat } }));
  }
  function toggleCat(cat){
    // v8.23 沉浸模式點同分類不關閉，只有 ✕ 能關
    if (document.body.classList.contains("immersive") && cat !== "battle"){
      setDrawer(cat); return; }
    if (cat === "battle" || cat === openCatState) setDrawer("");
    else setDrawer(cat);
  }
  function closeDrawer(){ setDrawer(""); }
  /* 相容舊入口 goTab(tab, cardId)：轉成抽屜分類 */
  function goTab(tab, cardId){
    var cat = null;
    if (cardId){
      var el = $(cardId);
      var card = el && el.closest ? el.closest(".card") : null;
      cat = card && card.dataset.cat;
      if (!cat) cat = { event:"event", home:"home", pet:"pet",
        "settings-card":"settings" }[cardId];
    }
    if (!cat) cat = { battle:"", char:"char", bag:"bag", quest:"quest",
      social:"social", more:"life" }[tab];
    setDrawer(cat || "");
    if (cardId && cat){
      var target = $(cardId) && $(cardId).closest(".card") || $(cardId);
      setTimeout(function(){
        if (target){ target.scrollIntoView({ behavior:"smooth", block:"start" });
          target.classList.remove("flash"); void target.offsetWidth;
          target.classList.add("flash"); }
      }, 80);
    }
  }
  /* 事件委派：分類鈕/收合鈕/舊 data-ui-* 一律走這裡，不逐鈕綁定 */
  document.addEventListener("click", function(e){
    if (e.target.closest("#rail-toggle")){
      settings.railCollapsed = !settings.railCollapsed; save(); applyRail(); wakeRail();
      return;
    }
    var catBtn = e.target.closest(".cat-btn");
    if (catBtn){ toggleCat(catBtn.dataset.cat);
      // v8.21 沉浸模式不自動收合按鈕列，避免選單看起來點了就跳掉
      if (!document.body.classList.contains("immersive")){
        settings.railCollapsed = true; save(); applyRail(); }
      return; }
    if (e.target.closest("#drawer-close")){ closeDrawer(); return; }
    var cardBtn = e.target.closest("[data-ui-card]");
    if (cardBtn){ goTab(null, cardBtn.dataset.uiCard); return; }
    var tabBtn = e.target.closest("[data-ui-tab]");
    if (tabBtn){ goTab(tabBtn.dataset.uiTab); return; }
    if (e.target.closest("#quick-map")) openBigMap();
    var moreBtn = e.target.closest("[data-page-more]");
    if (moreBtn){
      pageState[moreBtn.dataset.pageMore] =
        (pageState[moreBtn.dataset.pageMore] || 1) + 1;
      document.dispatchEvent(new CustomEvent("aetheria:rerender"));
    }
  });
  backdrop.addEventListener("pointerdown", function(e){
    if (document.body.classList.contains("immersive")) return; // v8.23 沉浸模式遮罩不關選單
    // v8.4 防呆：點在抽屜面板/按鈕列內不關閉（遮罩層級異常時也不誤關）
    if (e.target.closest && e.target.closest("aside,#cat-rail,#tabbar")) return;
    e.preventDefault(); closeDrawer();
  });
  /* 點畫面關閉：抽屜開啟時第一次點畫布只關抽屜、不誤觸移動/攻擊 */
  var gameCanvas = $("game");
  if (gameCanvas) gameCanvas.addEventListener("pointerdown", function(e){
    if (document.body.classList.contains("immersive")) return; // v8.23 沉浸模式點畫面不關選單
    if (openCatState){ e.preventDefault(); e.stopPropagation(); closeDrawer(); }
  }, true);
  document.addEventListener("keydown", function(e){
    if (e.key === "Escape" && openCatState) closeDrawer();
  });
  /* 滑動關閉：拖抽屜標題列，手機向下滑、桌面/沉浸向右滑 */
  var dragStart = null;
  drawerHead.addEventListener("pointerdown", function(e){
    if (e.target.closest("#drawer-close")) return;
    dragStart = { x:e.clientX, y:e.clientY };
  });
  document.addEventListener("pointerup", function(e){
    if (!dragStart || !openCatState){ dragStart = null; return; }
    if (document.body.classList.contains("immersive")){ dragStart = null; return; } // v8.21 沉浸模式取消滑動關閉，只用 ✕/點畫面
    var dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    var mobile = window.innerWidth <= 900 &&
      !document.body.classList.contains("immersive");
    // v8.6 沉浸選單划動誤關修復：只認明顯的橫向/縱向甩動，
    // 一般捲動面板（尤其沉浸模式上下划）絕不關閉
    if (mobile ? (dy > 90 && dy > Math.abs(dx) * 1.8)
               : (dx > 90 && dx > Math.abs(dy) * 1.8)) closeDrawer();
    dragStart = null;
  });

  /* ---------- 按鈕列收合/自動淡化（偏好存 localStorage） ---------- */
  var railIdleTimer = 0;
  function applyRail(){
    rail.classList.toggle("collapsed", !!settings.railCollapsed);
    $("rail-toggle-icon").textContent = settings.railCollapsed ? "☰" : "✕";
    rail.classList.toggle("no-fade", !settings.railFade);
    if (!settings.railFade) rail.classList.remove("idle");
  }
  function wakeRail(){
    rail.classList.remove("idle");
    clearTimeout(railIdleTimer);
    if (!settings.railFade) return;
    railIdleTimer = setTimeout(function(){
      if (!openCatState) rail.classList.add("idle"); // 戰鬥中淡化，操作即浮現
    }, 4000);
  }
  var lastWake = 0;
  ["pointerdown", "pointermove", "touchstart", "keydown"].forEach(function(ev){
    document.addEventListener(ev, function(){
      var now = Date.now();
      if (now - lastWake < 800) return; // 節流，避免每個事件都碰 DOM
      lastWake = now; wakeRail();
    }, { passive:true });
  });
  applyRail(); applyDrawer(); wakeRail();

  /* ---------- 長列表分段渲染（背包/交易所/圖鑑：先一段、點「顯示更多」） ---------- */
  var pageState = {};
  function pageSlice(key, arr, size){
    var pages = pageState[key] || 1;
    var shown = arr.slice(0, pages * size);
    var more = arr.length > shown.length
      ? '<button type="button" class="more-btn" data-page-more="' + key +
        '">顯示更多（' + shown.length + " / " + arr.length + "）</button>"
      : "";
    return { items:shown, moreHtml:more, total:arr.length };
  }

  /* ---------- 紅點（小按鈕上；遊戲邏輯以 setBadgeCounts 餵入，節流更新） ---------- */
  var LS_HOME_SEEN = "aetheria-home-msg-seen";
  var badgeCounts = null; // {quest,event,home,social,arena}
  var lastBadgeSig = "";
  function homeMsgCount(){
    var el = $("home"); if (!el) return 0;
    var m = el.textContent.match(/我的留言板：([\s\S]*)$/);
    if (!m || /還沒有訪客留言/.test(m[1])) return 0;
    return (m[1].match(/：「/g) || []).length;
  }
  function markHomeSeen(){
    try { localStorage.setItem(LS_HOME_SEEN, String(homeMsgCount())); } catch(e){}
  }
  function setBadge(cat, n){
    rail.querySelectorAll('[data-badge="' + cat + '"]').forEach(function(b){
      var text = n > 9 ? "9+" : (n ? String(n) : "");
      if (b.hidden !== !n) b.hidden = !n;
      if (b.textContent !== text) b.textContent = text;
    });
  }
  function setBadgeCounts(counts){ badgeCounts = counts || null; syncBadges(); }
  function syncBadges(){
    var questN, eventN, homeNew, socialN, arenaN;
    if (badgeCounts){
      questN = badgeCounts.quest || 0; eventN = badgeCounts.event || 0;
      socialN = badgeCounts.social || 0;
      arenaN = badgeCounts.arena || 0;
      var seen0 = 0;
      try { seen0 = parseInt(localStorage.getItem(LS_HOME_SEEN) || "0", 10) || 0; } catch(e){}
      homeNew = badgeCounts.home != null
        ? Math.max(0, badgeCounts.home - seen0)
        : Math.max(0, homeMsgCount() - seen0);
    } else {
      var quest = $("quest-badge");
      questN = quest && !quest.hidden ? parseInt(quest.textContent, 10) || 1 : 0;
      eventN = 0;
      var seen = 0;
      try { seen = parseInt(localStorage.getItem(LS_HOME_SEEN) || "0", 10) || 0; } catch(e){}
      homeNew = Math.max(0, homeMsgCount() - seen);
      var party = $("party");
      socialN = party && /邀請你組隊/.test(party.textContent) ? 1 : 0;
      arenaN = 0;
    }
    if (openCatState === "home" && homeNew){ markHomeSeen(); homeNew = 0; }
    var sig = [questN, eventN, homeNew, socialN, arenaN].join("|");
    if (sig === lastBadgeSig) return; // 未變不碰 DOM
    lastBadgeSig = sig;
    setBadge("quest", questN);
    setBadge("event", eventN);
    setBadge("home", homeNew);
    setBadge("social", socialN);
    setBadge("arena", arenaN);
    var total = questN + eventN + homeNew + socialN + arenaN;
    var rb = $("rail-badge");
    if (rb){ rb.hidden = !total; rb.textContent = total > 9 ? "9+" : (total || ""); }
    var menuBtn = $("immersive-menu");
    if (menuBtn) menuBtn.classList.toggle("has-badge", !!total);
  }

  /* ---------- 藥水數量＋技能冷卻灰階/tooltip ---------- */
  var fabPotion = $("fab-potion");
  if (fabPotion && !fabPotion.querySelector(".fab-count")){
    var fc = document.createElement("i"); fc.className = "fab-count"; fabPotion.appendChild(fc);
  }
  var lastPotionN = null, lastCoolSig = null;
  function syncHudExtras(){
    var plate = $("nameplate");
    var m = plate && plate.textContent.match(/🧪x(\d+)/);
    if (m && m[1] !== lastPotionN){
      lastPotionN = m[1];
      var badge = fabPotion && fabPotion.querySelector(".fab-count");
      if (badge) badge.textContent = lastPotionN;
      var btn = $("btn-potion");
      if (btn) btn.textContent = "🧪 藥水 x" + lastPotionN + " (E)";
      if (fabPotion) fabPotion.dataset.tip = "藥水 x" + lastPotionN + "（E）";
    }
    var skillBtns = document.querySelectorAll("#skillbar button");
    var coolSig = "";
    skillBtns.forEach(function(b){
      var cd = b.querySelector(".cd");
      coolSig += cd && cd.textContent.trim() ? "1" : "0";
    });
    if (coolSig !== lastCoolSig){
      lastCoolSig = coolSig;
      skillBtns.forEach(function(b, i){
        b.classList.toggle("cooling", coolSig[i] === "1");
        if (!b.dataset.tip)
          b.dataset.tip = b.textContent.replace(/\s+/g, " ").trim();
      });
    }
    renderBuffs();   // 內含簽名快取，未變不重繪
    syncBadges();    // 內含簽名快取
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
    var W = small ? 960 : 3424, H = small ? 600 : 2144;
    var X = function(x){ return x / W * 800; }, Y = function(y){ return y / H * 500; };
    c.fillStyle = "#eef6df"; c.fillRect(0, 0, 800, 500);
    if (!small){
      c.fillStyle = "rgba(244,160,90,.35)"; c.fillRect(X(2320), 0, 800 - X(2320), 500); // 菁英區
      c.fillStyle = "rgba(232,106,94,.35)"; c.fillRect(X(1040), 0, X(2384) - X(1040), Y(688)); // BOSS 區
      c.fillStyle = "rgba(127,200,110,.28)"; c.fillRect(0, Y(688), X(2320), 500 - Y(688)); // 練功區
      c.strokeStyle = "rgba(169,140,100,.9)"; c.lineWidth = 5; c.beginPath();
      c.moveTo(X(1712), Y(2080)); c.lineTo(X(1712), Y(384));
      c.moveTo(X(352), Y(1216)); c.lineTo(X(3088), Y(1216)); c.stroke(); c.lineWidth = 1;
      c.font = "bold 20px sans-serif"; c.textAlign = "center"; c.fillStyle = "#7a5c33";
      c.fillText("🌿 練功區", X(560), Y(760));
      c.fillText("⚔️ 菁英區", X(1760), Y(760));
      c.fillText("👑 BOSS 區", X(1712), Y(336));
      c.font = "30px serif"; c.fillText("👑", X(1712), Y(384) + 34);
      // 安全區＋商人/傳送標記
      c.fillStyle = "rgba(255,233,168,.95)"; c.beginPath();
      c.arc(X(1712), Y(1792), 320 / W * 800, 0, 7); c.fill();
      c.strokeStyle = "#c9a86a"; c.lineWidth = 2; c.stroke(); c.lineWidth = 1;
      c.font = "bold 18px sans-serif"; c.fillStyle = "#7a5c33";
      c.fillText("🏠 村莊安全區", X(1712), Y(1792) - 6);
      c.font = "15px sans-serif";
      c.fillText("🏪 商人・小梅（左）", X(1352), Y(1640) - 10);
      c.fillText("🌀 下一地圖傳送點（右門）", X(2112), Y(1792) - 10); // v8.29
      c.font = "bold 20px sans-serif"; c.fillStyle = "#1d4ed8";
      c.fillText("⬆️🌀 上行傳送門（高一階地圖）", X(1712), Y(260));
      c.fillText("⬇️🌀 下行傳送門（低一階/回主城）", X(1712), Y(1920)); // v8.48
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
    var x = (e.clientX - r.left) / r.width * (small ? 960 : 3424);
    var y = (e.clientY - r.top) / r.height * (small ? 600 : 2144);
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
    if ($("set-slowmo")){
      $("set-slowmo").textContent = settings.slowMo === false ? "關" : "開";
      $("set-slowmo").classList.toggle("on", settings.slowMo !== false);
    }
    $("set-effects").value = settings.effects;
    if ($("set-clock")) $("set-clock").value = settings.clockMode || "game";
    $("set-auto-range").value = settings.autoRange;
    $("set-auto-range-v").textContent = settings.autoRange;
    $("set-auto-potion").value = settings.autoPotion;
    $("set-auto-potion-v").textContent = settings.autoPotion + "%";
    if ($("set-rail")){
      $("set-rail").textContent = settings.railCollapsed ? "已收合" : "展開中";
      $("set-rail").classList.toggle("on", !settings.railCollapsed);
    }
    if ($("set-rail-fade")){
      $("set-rail-fade").textContent = settings.railFade ? "開" : "關";
      $("set-rail-fade").classList.toggle("on", settings.railFade);
    }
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
  $("set-slowmo").addEventListener("click", function(){
    settings.slowMo = settings.slowMo === false; save(); syncSettingsUI(); });
  $("set-effects").addEventListener("change", function(e){
    settings.effects = e.target.value; save(); applyBody(); });
  $("set-clock").addEventListener("change", function(e){
    settings.clockMode = e.target.value === "real" ? "real" : "game"; save(); });
  $("set-auto").addEventListener("click", function(){
    var b = $("btn-auto"); if (b) b.click(); setTimeout(syncSettingsUI, 50); });
  $("set-auto-range").addEventListener("input", function(e){
    settings.autoRange = +e.target.value; save(); syncSettingsUI(); });
  $("set-auto-potion").addEventListener("input", function(e){
    settings.autoPotion = +e.target.value; save(); syncSettingsUI(); });
  $("set-tutorial").addEventListener("click", function(){ showTutorial(true); });
  $("set-rail").addEventListener("click", function(){
    settings.railCollapsed = !settings.railCollapsed; save(); applyRail(); wakeRail();
    syncSettingsUI(); });
  $("set-rail-fade").addEventListener("click", function(){
    settings.railFade = !settings.railFade; save(); applyRail(); wakeRail();
    syncSettingsUI(); });
  syncSettingsUI();

  /* ---------- 新手引導 ---------- */
  var STEPS = [
    ["🧭 移動", "手機左下搖桿、電腦 WASD／方向鍵移動；點地面走過去，點小地圖開大地圖再點目標自動走路。"],
    ["⚔️ 攻擊與技能", "點怪物鎖定攻擊，空白鍵普攻、1–4 技能；⚠紅名是主動攻擊怪，靠近會追你，小心！"],
    ["🧪 藥水與快捷", "E 或右下藥水鈕喝水回復；🤖 自動狩獵會自動索敵（範圍與喝水門檻可在 ⚙️ 設定調整）。"],
    ["🧭 分類按鈕", "右邊一排小按鈕：點哪個開哪個分類（角色/背包/任務/社交/生活/家園/寵物/活動/競技/設定），再點一次或點畫面就關閉；最上方 › 可收合整排。紅點＝有獎勵可領或新留言。"]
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

  setInterval(syncHudExtras, 1000);
  syncHudExtras();

  /* v8.6 載入與傳送畫面：地圖插圖＋進度條＋小提示 */
  var LOAD_TIPS = [
    "村莊安全區裡怪物不會攻擊你，可以安心整理背包。",
    "主線任務獎勵很豐厚，先跟著左側追蹤器走。",
    "暴擊時怪物會被打退，連段越高獎勵越好。",
    "寵物進化後外觀會改變，二階還有金色光環。",
    "夜晚打怪經驗有加成，流星劃過時許個願吧。",
    "裝備強化到 +9 會長出翅膀，+11 是金色翅膀。",
    "世界 BOSS 血量低於 30% 會狂暴，小心爪擊。",
    "星淵裂隙的碎片可以換紫色裝備，60 級後再去。",
    "每日任務全清有寶箱，記得每天領。",
    "邀請朋友一起玩，雙方都能拿鑽石。"];
  var loadEl = null, loadTimer = 0, loadTipIdx = 0;
  function showLoading(zoneId, title){
    if (!loadEl){
      loadEl = document.createElement("div");
      loadEl.id = "loading-screen";
      loadEl.innerHTML = '<div class="load-art"></div>' +
        '<div class="load-panel"><div class="load-title"></div>' +
        '<div class="load-bar"><i></i></div>' +
        '<div class="load-tip"></div></div>';
      document.body.appendChild(loadEl);
    }
    var art = loadEl.querySelector(".load-art");
    art.style.backgroundImage =
      "url(assets/load-" + (zoneId || "village") + ".webp)";
    loadEl.querySelector(".load-title").textContent = title || "載入中…";
    loadEl.querySelector(".load-tip").textContent =
      "💡 " + LOAD_TIPS[loadTipIdx++ % LOAD_TIPS.length];
    var bar = loadEl.querySelector(".load-bar i");
    bar.style.transition = "none"; bar.style.width = "8%";
    loadEl.classList.add("show");
    requestAnimationFrame(function(){
      bar.style.transition = "width .85s ease-out"; bar.style.width = "100%";
    });
    clearTimeout(loadTimer);
    loadTimer = setTimeout(function(){
      loadEl.classList.remove("show");
    }, 950);
  }

  /* v8.7 小地圖標記圖示 */
  var mapIcons = {};
  function drawMapIcon(mm, name, x, y, size){
    var img = mapIcons[name];
    if (!img){ img = new Image(); img.src = "assets/icon-" + name + ".webp";
      mapIcons[name] = img; }
    if (img.complete && img.naturalWidth > 0){
      mm.drawImage(img, x - size/2, y - size/2, size, size); return true;
    }
    return false;
  }
  function drawMapMarkers(mm, M){
    // 村莊/商店/鐵匠/任務村長（世界座標與 v7.9 村莊建築一致）
    drawMapIcon(mm, "map-village", M(1712,1992).x, M(1712,1992).y, 15);
    drawMapIcon(mm, "map-shop", M(1352,1640).x, M(1352,1640).y, 12);
    drawMapIcon(mm, "map-smithy", M(2072,1640).x, M(2072,1640).y, 12);
    drawMapIcon(mm, "map-portal", M(2112,1792).x, M(2112,1792).y, 13); // v8.29 傳送點
    drawMapIcon(mm, "map-quest", M(1712,1608).x, M(1712,1608).y, 12);
  }

  /* v8.8 角色頭像與稱號徽章 */
  function titleBadge(title){
    if (!title) return "";
    var name = /龍/.test(title) ? "icon-badge-dragonslayer"
      : /星淵|裂隙/.test(title) ? "icon-badge-rift"
      : /王|君主|城主|皇/.test(title) ? "icon-badge-crown"
      : /盟|公會|血盟/.test(title) ? "icon-badge-guild"
      : "icon-badge-trophy";
    return '<img class="title-badge" src="assets/' + name + '.webp" alt="">';
  }
  function portraitHtml(cls, level, paragon){
    var tier = paragon > 0 ? "legend" : level >= 60 ? "gold"
      : level >= 40 ? "silver" : level >= 20 ? "bronze" : "plain";
    return '<img class="portrait portrait-' + tier +
      '" src="assets/portrait-' + (cls || "knight") + '.webp" alt="">';
  }

  window.AetheriaUI = {
    showLoading: showLoading,
    titleBadge: titleBadge,
    portraitHtml: portraitHtml,
    drawMapIcon: drawMapIcon,
    drawMapMarkers: drawMapMarkers,
    settings: settings,
    saveSettings: save,
    goTab: goTab,
    openCat: openCat,
    isOpen: isOpen,
    toggleCat: toggleCat,
    closeDrawer: closeDrawer,
    setBadgeCounts: setBadgeCounts,
    pageSlice: pageSlice,
    setTarget: setTarget,
    setBuffs: setBuffs,
    setWeather: setWeather,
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
