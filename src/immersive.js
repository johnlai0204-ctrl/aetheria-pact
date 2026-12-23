/* 蒼穹盟約 v1.2 — 手機橫向沉浸模式（多人/單機共用）
   觸發條件：橫向 + 高度 ≤500px + 粗指標（觸控）。平板橫向高度通常 >500px、
   桌機 pointer:fine，都不會誤觸；直向維持原手機版面。 */
(function(){
  "use strict";
  var MQ = "(orientation: landscape) and (max-height: 500px) and (pointer: coarse)";
  var mq = window.matchMedia ? window.matchMedia(MQ) : {matches:false};
  var LS_HINT = "aetheria-immersive-hint-dismissed";
  var toastTimer = 0;

  function el(tag, id, text, label){
    var e = document.createElement(tag);
    if(id) e.id = id;
    if(text) e.textContent = text;
    if(label) e.setAttribute("aria-label", label);
    return e;
  }

  /* ---- 浮動 UI（只在 body.immersive 時由 CSS 顯示） ---- */
  var menuBtn = el("button", "immersive-menu", "☰", "開啟選單");
  var fsBtn = el("button", "immersive-fs", "⛶", "全螢幕");
  var closeBtn = el("button", "immersive-close", "✕ 關閉", "關閉面板回到戰鬥");
  var toast = el("div", "immersive-toast");
  toast.setAttribute("role", "status");
  var hint = el("div", "immersive-hint");
  hint.innerHTML = "<span>橫向沉浸模式：點 ⛶ 可全螢幕遊玩</span>" +
    '<button type="button" data-hint="fs">⛶ 全螢幕</button>' +
    '<button type="button" data-hint="dismiss">知道了</button>';
  document.body.append(menuBtn, fsBtn, closeBtn, toast, hint);

  function showToast(text, ms){
    if(!text) return;
    toast.textContent = text;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ toast.classList.remove("show"); }, ms || 3600);
  }

  /* 聊天/系統訊息：監看紀錄清單，最新一則以半透明浮層短暫顯示 */
  var logList = document.getElementById("log");
  if(logList && window.MutationObserver){
    new MutationObserver(function(){
      if(!document.body.classList.contains("immersive")) return;
      var first = logList.firstElementChild;
      if(first) showToast(first.textContent);
    }).observe(logList, {childList:true});
  }

  /* ---- 選單面板 ---- */
  function setTab(tab){
    var b = document.querySelector('#tabbar button[data-tab="' + tab + '"]');
    if(b) b.click();
  }
  function openMenu(){
    if(document.body.dataset.tab === "battle" || !document.body.dataset.tab) setTab("char");
    document.body.classList.add("immersive-menu-open");
  }
  function closeMenu(){
    document.body.classList.remove("immersive-menu-open");
    setTab("battle");
  }
  menuBtn.addEventListener("click", function(){
    if(document.body.classList.contains("immersive-menu-open")) closeMenu();
    else openMenu();
  });
  closeBtn.addEventListener("click", closeMenu);
  document.querySelectorAll("#tabbar button").forEach(function(b){
    b.addEventListener("click", function(){
      if(!document.body.classList.contains("immersive")) return;
      if(b.dataset.tab === "battle") document.body.classList.remove("immersive-menu-open");
      else document.body.classList.add("immersive-menu-open");
    });
  });

  /* ---- 全螢幕 + 橫向鎖定（失敗優雅降級） ---- */
  function isStandalone(){
    return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      (window.matchMedia && window.matchMedia("(display-mode: fullscreen)").matches) ||
      window.navigator.standalone === true;
  }
  function iosHint(){
    showToast("此瀏覽器不支援網頁全螢幕（iOS Safari）：請用分享選單「加入主畫面」，再從主畫面圖示開啟即可全螢幕橫向遊玩。", 7000);
  }
  function enterFullscreen(){
    if(document.fullscreenElement){
      if(document.exitFullscreen) document.exitFullscreen().catch(function(){});
      return;
    }
    var root = document.documentElement;
    var req = root.requestFullscreen || root.webkitRequestFullscreen;
    if(!req){ iosHint(); return; }
    var p;
    try { p = req.call(root, {navigationUI:"hide"}); }
    catch(e){ try { p = req.call(root); } catch(e2){ iosHint(); return; } }
    Promise.resolve(p).then(function(){
      if(screen.orientation && screen.orientation.lock)
        return screen.orientation.lock("landscape").catch(function(){});
    }).catch(function(){ iosHint(); });
  }
  fsBtn.addEventListener("click", enterFullscreen);
  hint.addEventListener("click", function(e){
    var act = e.target && e.target.dataset && e.target.dataset.hint;
    if(!act) return;
    try { localStorage.setItem(LS_HINT, "1"); } catch(err){}
    hint.classList.remove("show");
    if(act === "fs") enterFullscreen();
  });

  function maybeShowHint(){
    var dismissed = false;
    try { dismissed = localStorage.getItem(LS_HINT) === "1"; } catch(e){}
    if(document.body.classList.contains("immersive") && !document.fullscreenElement &&
       !isStandalone() && !dismissed)
      hint.classList.add("show");
    else
      hint.classList.remove("show");
  }

  /* ---- 畫布 DPR 縮放：世界座標固定 960×600，backing store 依顯示尺寸×DPR
         放大並以 transform 對應，觸控座標沿用 getBoundingClientRect 比例換算，
         因此全螢幕下點怪/點地面仍準確且不模糊、不變形。 ---- */
  var cv = document.getElementById("game");
  function fitCanvas(){
    if(!cv) return;
    var r = cv.getBoundingClientRect();
    if(r.width < 10 || r.height < 10) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    var w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if(cv.width === w && cv.height === h) return;
    cv.width = w; cv.height = h;
    var ctx = cv.getContext("2d");
    ctx.setTransform(w / 960, 0, 0, h / 600, 0, 0);
  }

  /* ---- 沉浸狀態切換 ---- */
  function apply(){
    var on = !!mq.matches;
    document.body.classList.toggle("immersive", on);
    if(!on) document.body.classList.remove("immersive-menu-open");
    maybeShowHint();
    /* 版面切換後下一幀再量尺寸，確保 rect 已更新 */
    requestAnimationFrame(function(){ fitCanvas(); requestAnimationFrame(fitCanvas); });
  }
  if(mq.addEventListener) mq.addEventListener("change", apply);
  else if(mq.addListener) mq.addListener(apply);
  window.addEventListener("resize", apply);
  window.addEventListener("orientationchange", function(){ setTimeout(apply, 60); });
  document.addEventListener("fullscreenchange", apply);
  if(window.ResizeObserver && cv) new ResizeObserver(fitCanvas).observe(cv);

  window.AetheriaImmersive = {
    isImmersive: function(){ return document.body.classList.contains("immersive"); },
    enterFullscreen: enterFullscreen,
    openMenu: openMenu,
    closeMenu: closeMenu,
    toast: showToast,
    fitCanvas: fitCanvas
  };
  apply();
})();
