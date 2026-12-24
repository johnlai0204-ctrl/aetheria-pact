"use strict";
/* 蒼穹盟約 v3.2 天氣＋晝夜（單機/多人/伺服器共用同一份確定性邏輯）
   時鐘：預設遊戲加速時鐘，現實 2.5 分鐘＝遊戲 1 小時（全天 60 分鐘），
   以 Unix 時間為錨，所有玩家/伺服器在同一時刻算出同一時段，無需廣播同步；
   設定可切台灣真實時間（僅影響畫面，玩法加成一律以加速時鐘為準）。
   天氣：每地圖每 8 分鐘一段，以 (地圖,段號) 種子 hash 依各地圖權重決定，
   全服同一地圖天氣一致；段首 45 秒平滑轉換，雨後放晴出現彩虹。
   純函數＋Canvas 繪製，零外部資源；Node 以 module.exports 匯出供伺服器/測試。 */
const AetheriaWeather = (() => {
  const GAME_HOUR_MS = 150000;            // 現實 2.5 分鐘 = 遊戲 1 小時
  const ANCHOR = Date.UTC(2025, 11, 31, 16, 0, 0); // 台灣 2026-01-01 00:00
  const SEGMENT_MS = 8 * 60 * 1000;       // 天氣一段 8 分鐘
  const TRANSITION_MS = 45000;            // 天氣轉換平滑 45 秒
  const PHASES = {
    dawn:  { id:"dawn",  name:"清晨", icon:"🌅" },
    day:   { id:"day",   name:"白天", icon:"☀️" },
    dusk:  { id:"dusk",  name:"黃昏", icon:"🌇" },
    night: { id:"night", name:"夜晚", icon:"🌙" },
    deep:  { id:"deep",  name:"深夜", icon:"🌌" },
  };
  const WEATHERS = {
    clear:  { id:"clear",  name:"晴",     icon:"☀️" },
    cloudy: { id:"cloudy", name:"多雲",   icon:"⛅" },
    rain:   { id:"rain",   name:"雨",     icon:"🌧️" },
    storm:  { id:"storm",  name:"雷陣雨", icon:"⛈️" },
    snow:   { id:"snow",   name:"雪",     icon:"❄️" },
    fog:    { id:"fog",    name:"霧",     icon:"🌫️" },
  };
  // 各地圖天氣傾向（權重）：沼澤多雨霧、礦坑少雨、雲端多雪、平原多晴
  const WEIGHTS = {
    plain:  { clear:42, cloudy:24, rain:16, storm:6,  snow:2,  fog:10 },
    swamp:  { clear:14, cloudy:20, rain:30, storm:10, snow:0,  fog:26 },
    ruin:   { clear:28, cloudy:26, rain:16, storm:8,  snow:4,  fog:18 },
    mine:   { clear:46, cloudy:26, rain:6,  storm:3,  snow:2,  fog:17 },
    cloud:  { clear:34, cloudy:20, rain:14, storm:5,  snow:17, fog:10 },
  };
  const ZONE_IDS = ["plain", "swamp", "ruin", "mine", "cloud"];
  const INDOOR = { dungeon:{ phase:"deep", darkness:0.72, label:"海底神殿" },
    onsen:{ phase:"night", darkness:0.85, label:"星空溫泉鄉" },
    siege:{ phase:"dusk", darkness:0.34, label:"夕陽城堡" },
    arena:{ phase:"day", darkness:0.04, label:"競技場" } };

  function hash01(str) { // FNV-1a → [0,1)，跨端一致
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const smooth = v => { v = clamp01(v); return v * v * (3 - 2 * v); };

  function gameHour(now) {
    return (((now - ANCHOR) / GAME_HOUR_MS) % 24 + 24) % 24;
  }
  function taipeiHour(now) { // 台灣 UTC+8 無日光節約
    return (((now / 3600000) + 8) % 24 + 24) % 24;
  }
  function taipeiParts(now) {
    const d = new Date(now + 8 * 3600000);
    return { month:d.getUTCMonth() + 1, date:d.getUTCDate(),
      hour:d.getUTCHours(), minute:d.getUTCMinutes() };
  }
  function phaseOf(hour) {
    if (hour >= 5 && hour < 7.5) return PHASES.dawn;
    if (hour >= 7.5 && hour < 16.5) return PHASES.day;
    if (hour >= 16.5 && hour < 19) return PHASES.dusk;
    if (hour >= 19 && hour < 23) return PHASES.night;
    return PHASES.deep;
  }
  // 亮度/色溫關鍵幀（小時 → darkness 0白天..1深夜、warm 黃昏暖意、sun 太陽高度）
  const KEYS = [
    [0, 0.92, 0.05, -1], [4.5, 0.92, 0.05, -1], [5.5, 0.62, 0.55, -0.25],
    [6.5, 0.30, 0.7, 0.15], [8, 0.05, 0.25, 0.55], [12, 0, 0.05, 1],
    [16, 0.06, 0.3, 0.55], [17.5, 0.30, 0.95, 0.12], [18.5, 0.55, 0.85, -0.2],
    [19.5, 0.82, 0.25, -0.7], [21, 0.9, 0.08, -1], [24, 0.92, 0.05, -1],
  ];
  function lightAt(hour) {
    for (let i = 0; i < KEYS.length - 1; i++) {
      const [h0, d0, w0, s0] = KEYS[i], [h1, d1, w1, s1] = KEYS[i + 1];
      if (hour >= h0 && hour <= h1) {
        const u = smooth((hour - h0) / (h1 - h0 || 1));
        return { darkness:d0 + (d1 - d0) * u, warm:w0 + (w1 - w0) * u,
          sun:s0 + (s1 - s0) * u };
      }
    }
    return { darkness:0.92, warm:0.05, sun:-1 };
  }
  function weatherOfSegment(zoneId, segment) {
    const w = WEIGHTS[zoneId] || WEIGHTS.plain;
    const total = Object.values(w).reduce((a, b) => a + b, 0);
    let r = hash01(zoneId + ":" + segment) * total;
    for (const id of Object.keys(WEATHERS)) {
      r -= w[id] || 0;
      if (r < 0) return id;
    }
    return "clear";
  }
  // 跨年夜強制夜空：台灣 12/31 23:50 ~ 1/1 00:30，煙火在夜空綻放
  function isNewYearNight(now) {
    const p = taipeiParts(now);
    return (p.month === 12 && p.date === 31 && p.hour === 23 && p.minute >= 50)
      || (p.month === 1 && p.date === 1 && p.hour === 0 && p.minute <= 30);
  }
  /* 環境狀態：zoneId 地圖、mode 場景（null 野外）、opts.clockMode "game"|"real" */
  function envAt(now, zoneId, mode, opts) {
    opts = opts || {};
    if (mode && INDOOR[mode]) {
      const fixed = INDOOR[mode];
      return { outdoor:false, mode, zoneId, hour:mode === "arena" ? 11 : 21,
        phase:PHASES[fixed.phase], darkness:fixed.darkness,
        warm:mode === "siege" ? 0.85 : 0.1, sun:mode === "arena" ? 0.8 : -0.8,
        weather:WEATHERS.clear, prevWeather:"clear", intensity:0, blend:1,
        rainbow:0, lightning:0, thunderId:null, isNight:fixed.darkness > 0.6,
        bonuses:bonusOf("clear", fixed.darkness, false), label:fixed.label };
    }
    const zid = WEIGHTS[zoneId] ? zoneId : "plain";
    const hour = opts.clockMode === "real" ? taipeiHour(now) : gameHour(now);
    let light = lightAt(hour), phase = phaseOf(hour);
    const nyNight = isNewYearNight(now);
    if (nyNight) { // 跨年夜：強制夜空，煙火可見度優先
      light = { darkness:0.9, warm:0.12, sun:-1 }; phase = PHASES.night;
    }
    const segment = Math.floor(now / SEGMENT_MS);
    const segProgress = (now - segment * SEGMENT_MS) / SEGMENT_MS;
    const weatherId = weatherOfSegment(zid, segment);
    const prevId = weatherOfSegment(zid, segment - 1);
    const blend = weatherId === prevId ? 1
      : smooth((now - segment * SEGMENT_MS) / TRANSITION_MS);
    // 強度：段內緩慢起伏，轉換期由弱漸強
    const base = 0.72 + 0.28 * Math.sin(segProgress * Math.PI);
    const intensity = weatherId === "clear" ? 0 : base * (0.35 + 0.65 * blend);
    const daylight = light.darkness < 0.45;
    const rainbow = (prevId === "rain" || prevId === "storm")
      && (weatherId === "clear" || weatherId === "cloudy")
      && daylight && (zid === "plain" || zid === "cloud")
      ? clamp01(1 - segProgress / 0.35) * (1 - light.darkness) : 0;
    // 雷電：雷陣雨時約每 7 秒一格、35% 機率閃光（確定性，全服一致）
    let lightning = 0, thunderId = null;
    if (weatherId === "storm") {
      const slot = Math.floor(now / 7000), within = now - slot * 7000;
      if (hash01(zid + ":bolt:" + slot) < 0.35 && within < 260) {
        lightning = (1 - within / 260) * intensity;
        thunderId = zid + ":" + slot;
      }
    }
    const isNight = light.darkness > 0.6;
    return { outdoor:true, mode:null, zoneId:zid, hour, phase,
      darkness:light.darkness, warm:light.warm, sun:light.sun,
      weather:WEATHERS[weatherId], prevWeather:prevId, intensity, blend,
      rainbow, lightning, thunderId, isNight, newYearNight:nyNight,
      segment, segProgress,
      bonuses:bonusOf(weatherId, light.darkness, true) };
  }
  /* 玩法輕加成（只加不減）：雨天釣魚稀有率升、夜晚經驗升、雪天採集產量升 */
  function bonusOf(weatherId, darkness, outdoor) {
    const b = { fishRareMul:1, fishLegendMul:1, expMul:1, gatherExtraChance:0, texts:[] };
    if (!outdoor) return b;
    if (weatherId === "rain") {
      b.fishRareMul = 1.25; b.fishLegendMul = 1.5;
      b.texts.push("🌧️ 雨天釣魚：稀有魚機率提升");
    } else if (weatherId === "storm") {
      b.fishRareMul = 1.4; b.fishLegendMul = 1.75;
      b.texts.push("⛈️ 雷陣雨釣魚：稀有魚機率大提升");
    }
    if (weatherId === "snow") {
      b.gatherExtraChance = 0.25;
      b.texts.push("❄️ 雪天採集：25% 機率多採 1 件");
    }
    if (darkness > 0.6) {
      b.expMul = 1.10;
      b.texts.push("🌙 夜晚怪物活躍：擊殺經驗 +10%");
    }
    return b;
  }
  // 伺服器/單機玩法判定一律用加速時鐘（與玩家畫面設定無關，公平一致）
  function bonusesAt(now, zoneId) {
    return envAt(now, zoneId, null, { clockMode:"game" }).bonuses;
  }
  function hudText(env) {
    if (!env) return "";
    const hh = String(Math.floor(env.hour)).padStart(2, "0");
    const mm = String(Math.floor((env.hour % 1) * 60)).padStart(2, "0");
    const bonus = env.bonuses && env.bonuses.texts.length
      ? "｜" + env.bonuses.texts.join("、") : "";
    return `${env.phase.icon} ${env.phase.name} ${hh}:${mm} ${env.weather.icon} ${env.weather.name}${bonus}`;
  }

  /* ---------- 繪製（螢幕空間 960x600；粒子封頂、特效密度控制） ---------- */
  const CAPS = { high:{ rain:140, snow:110, ripple:36, fog:5, stars:90 },
    low:{ rain:45, snow:36, ripple:12, fog:2, stars:36 },
    off:{ rain:0, snow:0, ripple:0, fog:0, stars:0 } };
  let stats = { rain:0, snow:0, ripple:0, fog:0, stars:0, drawOps:0 };
  function rnd(i, salt) { return hash01("wx:" + i + ":" + salt); }
  function drawSky(ctx, env, now, quality) {
    // 天空層：星空/月亮/太陽位置（畫在地面之前，由 art.drawGround 呼叫或獨立）
    if (!env) return 0;
    const q = CAPS[quality] ? quality : "high";
    let ops = 0;
    ctx.save();
    if (env.darkness > 0.3 && q !== "off") {
      const n = Math.round(CAPS[q].stars * clamp01((env.darkness - 0.3) / 0.6));
      ctx.fillStyle = "#fffbe8";
      for (let i = 0; i < n; i++) {
        const x = rnd(i, 1) * 960, y = rnd(i, 2) * 260;
        ctx.globalAlpha = (0.35 + 0.65 * Math.abs(Math.sin(now / 900 + i * 1.7)))
          * clamp01(env.darkness);
        ctx.beginPath(); ctx.arc(x, y, 0.8 + rnd(i, 3) * 1.5, 0, 7); ctx.fill(); ops++;
      }
      ctx.globalAlpha = 1;
    }
    // 太陽/月亮軌跡：sun 高度 -1..1 映射 y，x 隨時段移動
    const sx = 130 + (env.hour / 24) * 700;
    if (env.sun > -0.35) {
      const sy = 150 - env.sun * 105;
      const warm = env.warm;
      ctx.globalAlpha = 0.35 + 0.4 * clamp01(env.sun + 0.35);
      ctx.fillStyle = warm > 0.5 ? "#ffb36b" : "#fff2b0";
      ctx.beginPath(); ctx.arc(sx, sy, 46, 0, 7); ctx.fill(); ops++;
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = warm > 0.5 ? "#ffd9a0" : "#fffbe8";
      ctx.beginPath(); ctx.arc(sx, sy, 27, 0, 7); ctx.fill(); ops++;
    }
    if (env.darkness > 0.45) {
      const mx = 812, my = 52, a = clamp01((env.darkness - 0.45) / 0.45);
      ctx.globalAlpha = 0.3 * a; ctx.fillStyle = "#dfe8ff";
      ctx.beginPath(); ctx.arc(mx, my, 44, 0, 7); ctx.fill(); ops++;
      ctx.globalAlpha = 0.96 * a; ctx.fillStyle = "#fdf3d8";
      ctx.beginPath(); ctx.arc(mx, my, 24, 0, 7); ctx.fill(); ops++;
      ctx.globalAlpha = 0.9 * a; ctx.fillStyle = "rgba(44,54,96,.92)";
      ctx.beginPath(); ctx.arc(mx - 11, my - 6, 20, 0, 7); ctx.fill(); ops++;
    }
    ctx.restore(); ctx.globalAlpha = 1;
    stats.stars = ops; stats.drawOps += ops;
    return ops;
  }
  function draw(ctx, env, now, quality) {
    // 前景天氣層：晝夜色罩＋雲影＋霧＋雨/雪/漣漪＋彩虹＋雷閃（實體之後、浮字之前）
    stats = { rain:0, snow:0, ripple:0, fog:0, stars:stats.stars || 0, drawOps:0 };
    if (!env) return stats;
    const q = CAPS[quality] ? quality : "high", cap = CAPS[q];
    const t = now / 1000;
    ctx.save();
    // 晝夜色罩（特效關閉也保留色調）：夜藍紫、黃昏暖橘
    if (env.darkness > 0.02) {
      ctx.fillStyle = `rgba(38,46,96,${(env.darkness * 0.34).toFixed(3)})`;
      ctx.fillRect(0, 0, 960, 600); stats.drawOps++;
    }
    if (env.warm > 0.25 && env.darkness < 0.85) {
      const g = ctx.createLinearGradient(0, 0, 0, 600);
      g.addColorStop(0, `rgba(255,150,80,${(env.warm * 0.13).toFixed(3)})`);
      g.addColorStop(0.6, "rgba(255,170,100,0)");
      g.addColorStop(1, `rgba(120,70,140,${(env.warm * 0.10).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 960, 600); stats.drawOps++;
    }
    if (q === "off") { ctx.restore(); return stats; }
    // 彩虹（雨後放晴）
    if (env.rainbow > 0.02) {
      const cols = ["#f49a9a", "#f7c48d", "#f7e38d", "#a5dd82", "#8fd0f0", "#c4b0e8"];
      cols.forEach((col, i) => {
        ctx.globalAlpha = 0.4 * env.rainbow; ctx.strokeStyle = col; ctx.lineWidth = 11;
        ctx.beginPath(); ctx.arc(480, 430, 360 - i * 12, Math.PI * 1.08, Math.PI * 1.92);
        ctx.stroke(); stats.drawOps++;
      });
      ctx.globalAlpha = 1;
    }
    // 雲影：多雲/雨/雪時大片柔影緩慢移動
    if (["cloudy", "rain", "storm", "snow"].includes(env.weather.id)) {
      const n = q === "low" ? 2 : 4;
      for (let i = 0; i < n; i++) {
        const x = ((i * 320 + t * (14 + i * 4)) % 1250) - 160;
        const y = 120 + (i % 3) * 150;
        const g = ctx.createRadialGradient(x, y, 10, x, y, 190);
        g.addColorStop(0, `rgba(70,80,110,${0.10 + env.intensity * 0.08})`);
        g.addColorStop(1, "rgba(70,80,110,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 200, 82, 0, 0, 7);
        ctx.fill(); stats.drawOps++;
      }
    }
    // 霧氣層漂移
    if (env.weather.id === "fog" || (env.zoneId === "swamp" && env.darkness > 0.5)) {
      const fogA = env.weather.id === "fog" ? 0.16 + env.intensity * 0.16 : 0.10;
      for (let i = 0; i < cap.fog; i++) {
        const x = 480 + Math.sin(t * 0.11 + i * 1.9) * 190;
        const y = 110 + i * 105 + Math.cos(t * 0.09 + i) * 16;
        const g = ctx.createRadialGradient(x, y, 8, x, y, 430);
        g.addColorStop(0, `rgba(232,242,244,${fogA})`);
        g.addColorStop(1, "rgba(232,242,244,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 460, 74, 0, 0, 7);
        ctx.fill(); stats.fog++; stats.drawOps++;
      }
    }
    // 雨滴斜落＋地面漣漪
    if (env.weather.id === "rain" || env.weather.id === "storm") {
      const n = Math.round(cap.rain * env.intensity);
      ctx.strokeStyle = "rgba(190,220,245,.75)"; ctx.lineCap = "round";
      for (let i = 0; i < n; i++) {
        const speed = 620 + rnd(i, 4) * 260;
        const x = ((rnd(i, 5) * 1080 + t * 130) % 1080) - 60;
        const y = ((rnd(i, 6) * 640 + t * speed) % 640) - 20;
        ctx.globalAlpha = 0.35 + rnd(i, 7) * 0.45;
        ctx.lineWidth = 1.4 + rnd(i, 8);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17); ctx.stroke();
        stats.rain++; stats.drawOps++;
      }
      ctx.globalAlpha = 1;
      const rn = Math.round(cap.ripple * env.intensity);
      ctx.strokeStyle = "rgba(220,240,250,.8)"; ctx.lineWidth = 1.4;
      for (let i = 0; i < rn; i++) {
        const ph = (t * 0.9 + rnd(i, 9)) % 1;
        const x = rnd(i, 10) * 960, y = 240 + rnd(i, 11) * 350;
        ctx.globalAlpha = (1 - ph) * 0.65;
        ctx.beginPath(); ctx.ellipse(x, y, 4 + ph * 15, 2 + ph * 6.5, 0, 0, 7);
        ctx.stroke(); stats.ripple++; stats.drawOps++;
        if (ph < 0.32) { // v8.0 雨滴濺起小水花
          ctx.globalAlpha = (0.32 - ph) * 1.8;
          ctx.beginPath();
          ctx.moveTo(x - 5, y); ctx.lineTo(x - 8, y - 6);
          ctx.moveTo(x, y); ctx.lineTo(x, y - 8);
          ctx.moveTo(x + 5, y); ctx.lineTo(x + 8, y - 6);
          ctx.stroke(); stats.drawOps++;
        }
      }
      ctx.globalAlpha = 1;
    }
    // 雪花飄落＋地面積雪感（底部白暈）
    if (env.weather.id === "snow") {
      const n = Math.round(cap.snow * env.intensity);
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < n; i++) {
        const fall = 42 + rnd(i, 12) * 55;
        const x = ((rnd(i, 13) * 980 + Math.sin(t * 0.9 + i) * 26 + t * 12) % 980) - 10;
        const y = ((rnd(i, 14) * 620 + t * fall) % 620) - 10;
        ctx.globalAlpha = 0.45 + rnd(i, 15) * 0.55;
        ctx.beginPath(); ctx.arc(x, y, 1.4 + rnd(i, 16) * 2.6, 0, 7); ctx.fill();
        stats.snow++; stats.drawOps++;
      }
      ctx.globalAlpha = 1;
      // v8.0 積雪閃爍：地面小星芒
      ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 1.3;
      for (let i = 0; i < (q === "low" ? 8 : 18); i++) {
        const tw = 0.5 + 0.5 * Math.sin(t * 3.2 + i * 2.7);
        if (tw < 0.72) continue;
        const x = rnd(i, 21) * 960, y = 300 + rnd(i, 22) * 285, r = 3 + tw * 4;
        ctx.globalAlpha = (tw - 0.72) * 2.6;
        ctx.beginPath();
        ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
        ctx.moveTo(x, y - r); ctx.lineTo(x, y + r);
        ctx.stroke(); stats.drawOps++;
      }
      ctx.globalAlpha = 1;
      const g = ctx.createLinearGradient(0, 470, 0, 600);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(1, `rgba(255,255,255,${0.20 * env.intensity})`);
      ctx.fillStyle = g; ctx.fillRect(0, 470, 960, 130); stats.drawOps++;
    }
    // 雷電閃光（克制：短暫白閃）＋ v8.0 可見閃電折線
    if (env.lightning > 0.02) {
      ctx.fillStyle = `rgba(240,246,255,${(env.lightning * 0.5).toFixed(3)})`;
      ctx.fillRect(0, 0, 960, 600); stats.drawOps++;
      if (env.lightning > 0.35) {
        const seed = Math.floor(now / 260);
        let bx = 120 + rnd(seed, 31) * 720, by = 0;
        ctx.strokeStyle = `rgba(255,252,220,${Math.min(1, env.lightning).toFixed(3)})`;
        ctx.lineWidth = 3; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(bx, by);
        for (let s = 0; s < 6; s++) {
          bx += (rnd(seed * 7 + s, 32) - 0.5) * 74; by += 34 + rnd(seed * 7 + s, 33) * 30;
          ctx.lineTo(bx, by);
        }
        ctx.stroke(); stats.drawOps++;
        ctx.lineWidth = 1.4; ctx.beginPath();
        ctx.moveTo(bx, by); ctx.lineTo(bx + 42, by + 52); ctx.stroke(); stats.drawOps++;
      }
    }
    // v8.0 清晨/黃昏光束
    if (env.warm > 0.4 && env.darkness < 0.8) {
      ctx.save(); ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < (q === "low" ? 3 : 5); i++) {
        const sway = Math.sin(t * 0.24 + i * 1.7) * 26;
        const x0 = 640 + i * 74 + sway;
        const g = ctx.createLinearGradient(x0, 0, x0 - 260, 600);
        g.addColorStop(0, `rgba(255,205,130,${(env.warm * 0.13).toFixed(3)})`);
        g.addColorStop(1, "rgba(255,205,130,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x0, 0); ctx.lineTo(x0 + 44, 0);
        ctx.lineTo(x0 - 190, 600); ctx.lineTo(x0 - 300, 600);
        ctx.closePath(); ctx.fill(); stats.drawOps++;
      }
      ctx.restore();
    }
    // v8.0 晴天飛鳥（緩慢橫越）
    if (env.weather.id === "clear" && env.darkness < 0.3) {
      ctx.strokeStyle = "rgba(70,80,105,.75)"; ctx.lineWidth = 2; ctx.lineCap = "round";
      for (let i = 0; i < (q === "low" ? 3 : 6); i++) {
        const bx = ((t * 17 + i * 190) % 1120) - 80;
        const by = 64 + (i % 3) * 34 + Math.sin(t * 0.8 + i * 2) * 7;
        const flap = Math.sin(t * 7 + i * 1.9) * 4.5;
        ctx.beginPath();
        ctx.moveTo(bx - 10, by + flap); ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
        ctx.quadraticCurveTo(bx + 4, by - 4, bx + 10, by + flap);
        ctx.stroke(); stats.drawOps++;
      }
    }
    // v8.0 夜晚流星（約每 17 秒一顆）
    if (env.darkness > 0.65) {
      const cyc = (now % 17000) / 17000;
      if (cyc < 0.045) {
        const p = cyc / 0.045, sx = 180 + p * 460, sy = 46 + p * 150;
        const g = ctx.createLinearGradient(sx, sy, sx - 110, sy - 36);
        g.addColorStop(0, `rgba(255,255,240,${(0.95 * (1 - p)).toFixed(3)})`);
        g.addColorStop(1, "rgba(255,255,240,0)");
        ctx.strokeStyle = g; ctx.lineWidth = 2.6; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 110, sy - 36); ctx.stroke();
        stats.drawOps++;
      }
    }
    ctx.restore(); ctx.globalAlpha = 1;
    return stats;
  }
  return { GAME_HOUR_MS, SEGMENT_MS, PHASES, WEATHERS, WEIGHTS, ZONE_IDS,
    gameHour, taipeiHour, taipeiParts, phaseOf, lightAt, weatherOfSegment,
    isNewYearNight, envAt, bonusOf, bonusesAt, hudText, drawSky, draw,
    getStats:() => ({ ...stats }), CAPS };
})();
if (typeof window !== "undefined") window.AetheriaWeather = AetheriaWeather;
if (typeof module !== "undefined") module.exports = AetheriaWeather;
