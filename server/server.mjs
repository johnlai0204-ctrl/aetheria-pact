// 蒼穹盟約 — 多人版 v8.76（56怪全原創圖；v6.7 走路四方向；v6.6 怪物攻擊動作；v6.5 主角揮刀方向；v6.4 細膩動畫＋56怪獨立圖；v6.3 整體介面統一；v6.2 地板美系風＋目標窗移位；v6.1 地圖貼圖＋全怪物新圖；v6.0 沉浸戰鬥鈕＋技能圖；v5.9 卡通新圖 sprite；v5.8 美式卡通厚塗；v5.7 暗黑寫實畫面；v5.6 暗黑奇幻介面；v5.5 幸運時刻；v5.4 跨年活動強化；v5.3 每日任務2.0；v5.2 裝備套裝；v5.1 紀錄分類；v5.0 寵物進化；v4.9 邀請推廣；v4.8 戰鬥打擊感；v4.7 GM 數據面板；v4.6 省電效能；v4.5 BGM 升級；v4.4 社交通知；v4.3 安全強化；v4.2 離線掛機；v4.1 賽季與榮譽；v4.0 無盡深淵；v3.10 介面優化；v3.9 星淵裂隙；v3.8 資料守護；v3.7 載入加速；v3.6 新手引導＋回流獎勵；v3.5 體驗二包；v3.4 喚醒畫面＋登入持久化；v3.3 角色與怪物精緻化純前端演出；天氣＋晝夜：種子天氣全服一致、玩法輕加成伺服器判定；光影氛圍包；PvP 競技場；選單抽屜＋效能優化；節慶活動系統＋蒼穹跨年祭；選單 HUD；生態 AI；大世界；家園寵物；生活系統；GM 後台、吉卜力水彩） 後端（伺服器權威；唯一依賴 pg，僅 PostgreSQL 存檔時用到）
// 第七批：單機 v0.9 系統同步（地圖/裝備/技能/商人/任務/收藏/副本/世界BOSS/血盟攻城/組隊/交易所歷史）
// 存檔: 有 DATABASE_URL 用 PostgreSQL（JSONB 單列），沒有用本機 JSON 檔（見 server/storage.mjs）
// 啟動: node server/server.mjs   健康檢查: GET /health
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createStorage } from "./storage.mjs";
import { createRequire } from "node:module";
const Weather = createRequire(import.meta.url)("../src/weather.js"); // v3.2 與前端共用天氣邏輯
export { Weather };

const PORT = +(process.env.PORT || 8080);
const DATA_FILE = process.env.DATA_FILE || path.join(path.dirname(fileURLToPath(import.meta.url)), "data.json");
const CORS_LIST = (process.env.CORS_ORIGIN ||
  "https://johnlai0204-ctrl.github.io").split(",").map(x=>x.trim()).filter(Boolean);
export function corsOriginFor(origin){
  if (!origin) return null;                       // 同源/非瀏覽器請求不需要 CORS
  if (CORS_LIST.includes("*") || CORS_LIST.includes(origin)) return origin;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
  return null;                                     // 不在白名單：不回 CORS 標頭，瀏覽器會擋
}
export const VERSION = "8.76";

export const CLASSES = {
  knight:{name:"騎士",hp:340,mp:80,atk:16,def:12,range:60,speed:165,color:"#f59e0b",
    skills:[["衝鋒暈","single",2.0,12,4],["旋風斬","aoe",1.5,20,8],["鐵壁","buff",0,15,20],["審判之劍","single",3.6,35,25],["蒼穹裂斬","aoe",4.5,60,60]]},
  ranger:{name:"遊俠",hp:240,mp:110,atk:15,def:7,range:200,speed:195,color:"#4ade80",
    skills:[["穿透箭","single",2.0,10,4],["箭雨","aoe",1.4,22,9],["疾風步","buff",0,12,18],["狙擊","single",3.8,30,25],["萬箭齊發","aoe",4.2,55,60]]},
  warlock:{name:"術士",hp:210,mp:210,atk:18,def:5,range:180,speed:170,color:"#c084fc",
    skills:[["火球術","single",2.1,14,4],["隕石術","aoe",1.7,28,10],["魔力護盾","buff",0,20,20],["末日審判","aoe",3.0,45,30],["星隕滅世","aoe",5.0,70,65]]},
  monarch:{name:"君主",hp:290,mp:140,atk:13,def:10,range:60,speed:170,color:"#ffd970",
    skills:[["王者之劍","single",1.9,12,4],["盟約祝福","heal",0,25,12],["威嚴","aoe",1.3,20,9],["天命降臨","single",3.6,35,25],["盟約裁決","aoe",4.4,60,60]]},
  assassin:{name:"刺客",hp:260,mp:120,atk:19,def:7,range:60,speed:210,color:"#94a3b8",
    skills:[["背刺","single",2.4,12,4],["影襲","aoe",1.6,22,9],["隱匿","buff",0,15,20],["絕命一擊","single",4.2,38,28],["影分身亂舞","aoe",4.6,60,60]]},
};
// 怪物資料：[名稱,等級,HP,攻擊,經驗,圖示,性格,群體支援?]；性格 aggro 主動 / passive 被動 / coward 膽小
export const ZONES = [
  {id:"plain",name:"試煉平原",lv:"Lv1-10",rec:1,bg:"#2c4423",mons:[
    ["圓耳野兔",1,45,5,14,"🐰","coward"],["野狼",1,60,8,18,"🐺","aggro",1],
    ["史萊姆",2,80,6,22,"🟢","passive"],["花斑鹿",3,95,7,28,"🦌","coward"],
    ["蘑菇精",3,110,8,32,"🍄","passive"],["野豬",4,130,11,34,"🐗","aggro"],
    ["草原狐",5,150,12,46,"🦊","coward"],["苔背熊",7,210,16,70,"🐻","aggro"],
    ["苔角雄鹿",9,260,18,92,"🫎","passive"],["草原野牛",10,330,22,120,"🦬","aggro",1]]},
  {id:"swamp",name:"蛙沼澤",lv:"Lv8-20",rec:8,bg:"#1f3d33",mons:[
    ["泡泡蝌蚪",8,180,12,70,"🫧","coward"],["毒蛙",9,240,15,90,"🐸","passive"],
    ["蘆葦龜",11,320,14,120,"🐢","passive"],["沼澤蜥",13,380,20,145,"🦎","aggro"],
    ["螢火蜻蜓",14,430,18,165,"🪰","coward"],["泥沼蟹",15,500,23,195,"🦀","aggro",1],
    ["水妖",17,540,25,210,"🧜","passive"],["毒霧蟾",19,650,29,260,"🐸","aggro"],
    ["垂柳樹妖",20,760,32,320,"🌳","passive"]]},
  {id:"ruin",name:"古鎮廢墟",lv:"Lv18-32",rec:18,bg:"#3d3423",mons:[
    ["夜巡蝙蝠",18,560,24,250,"🦇","coward",1],["骸骨兵",20,700,30,320,"💀","passive"],
    ["廢墟野貓",21,760,32,360,"🐈","coward"],["破牆蜘蛛",22,880,36,430,"🕷️","aggro",1],
    ["石像鬼",26,1050,38,500,"🗿","aggro"],["燈籠幽魂",27,1120,40,560,"🏮","coward"],
    ["斷柱魔像",29,1280,44,660,"🗿","passive"],["亡靈法師",31,1350,47,720,"🧙","passive"],
    ["鎧甲亡將",32,1550,52,850,"♞","aggro"]]},
  {id:"mine",name:"熔火礦坑",lv:"Lv30-45",rec:30,bg:"#40231f",mons:[
    ["煤渣小鬼",30,1400,46,820,"👺","coward"],["硫磺蝙蝠",32,1550,49,920,"🦇","coward",1],
    ["熔岩怪",33,1800,54,1050,"🌋","passive"],["熔火蜘蛛",36,2050,59,1240,"🕷️","aggro",1],
    ["火蜥蜴",38,2400,64,1500,"🦖","aggro"],["黑曜甲蟲",40,2750,68,1720,"🪲","passive"],
    ["爆裂火靈",41,3000,73,1950,"🔥","coward"],["礦坑魔像",44,3600,78,2200,"🤖","passive"],
    ["熔核巨獸",45,4200,86,2700,"🦏","aggro"]]},
  {id:"cloud",name:"雲端花園",lv:"Lv45-60",rec:45,bg:"#f7e8f4",mons:[
    ["雲朵綿羊",46,2200,92,2100,"🐑","passive"],["露珠精靈",47,2400,96,2350,"💧","coward"],
    ["雲絮兔",48,2550,99,2550,"🐰","coward"],["花精靈",50,2900,104,2700,"🧚","passive"],
    ["星砂鳥",52,3350,110,3150,"🐦","passive"],["彩虹鳥",54,3900,118,3500,"🦜","coward"],
    ["彩虹狐",55,4200,122,3850,"🦊","coward"],["花園蜂衛",56,4550,127,4200,"🐝","aggro",1],
    ["風車守衛",58,4900,132,4500,"🎡","aggro"]]},
  {id:"rift",name:"星淵裂隙",lv:"Lv60-75",rec:60,bg:"#1b1430",mons:[
    ["裂隙浮游體",60,5600,145,5200,"🪼","passive"],["星塵傀儡",62,6100,152,5800,"🗿","passive"],
    ["虛空獵犬",63,6400,160,6300,"🐺","aggro",1],["裂光蝶",65,6800,164,6900,"🦋","coward"],
    ["星淵祭司",67,7400,172,7700,"🧙","passive"],["碎星甲蟲",69,8100,180,8600,"🪲","aggro"],
    ["暗物質史萊姆",70,8800,186,9400,"🟣","passive"],["裂隙騎士",72,9600,196,10500,"♞","aggro"],
    ["星核巨像",74,10600,206,11800,"🤖","aggro"],["裂隙守望者",75,11800,218,13500,"👁️","aggro"]]},
  {id:"skytemple",name:"蒼穹神殿",lv:"Lv75-90",rec:75,bg:"#2a2418",mons:[
    ["神殿守衛",75,12800,228,14500,"🛡️","passive"],["聖光祭司",77,13800,236,15800,"✨","passive"],
    ["黃金獅鷲",78,14800,246,17200,"🦅","aggro",1],["神殿騎士",80,16200,258,19000,"⚔️","aggro"],
    ["聖焰鳳凰",82,17600,268,21000,"🔥","coward"],["石像巨神",84,19500,278,23200,"🗿","passive"],
    ["聖杯精靈",85,20500,286,24800,"🏆","coward"],["審判天使",87,22400,300,27200,"👼","aggro"],
    ["祭壇聖獸",89,24600,314,30000,"🦁","aggro"],["蒼穹神使",90,27500,330,34000,"🌟","aggro"]]},
  {id:"city",name:"蒼穹之城",lv:"非戰鬥區",rec:1,bg:"#3a4a6b",mons:[]}, // v8.76 主城
  {id:"sea",name:"深海遺跡",lv:"Lv90-105",rec:90,bg:"#0a2a3a",mons:[
    ["深海水母",90,30000,350,38000,"🪼","passive"],["珊瑚守衛",92,32500,362,42000,"🪸","passive"],
    ["巨鉗蟹將",93,34500,375,46000,"🦀","aggro",1],["海蛇妖",95,37000,390,51000,"🐍","passive"],
    ["沉船幽靈",97,40000,405,56000,"👻","passive"],["深海巨鯊",98,43000,422,62000,"🦈","passive"],
    ["珍珠蚌精",100,46000,438,68000,"🦪","coward"],["海龍侍衛",102,50000,458,76000,"🐲","aggro"],
    ["深淵章魚",104,54500,480,85000,"🐙","aggro"],["海神化身",105,60000,510,98000,"🌊","aggro"]]},
];
// ---------- 大世界（v2.6）：野外 2140x1340（約舊 960x600 的 5 倍面積）----------
// 分區：南村莊安全區 / 中西部練功區 / 東部菁英區 / 北部 BOSS 區；副本/攻城維持 960x600。
export const WORLD = { W:3424, H:2144, SW:960, SH:600,
  SAFE:{x:1712,y:1792,r:320}, BOSS:{x:1712,y:384}, ACTIVATE_R:640 }; // v8.76 地圖擴大 1.6 倍（面積 2.56 倍，AI 啟用半徑不變保效能）
export const isSafeZone = (x,y) => Math.hypot(x-WORLD.SAFE.x,y-WORLD.SAFE.y) <= WORLD.SAFE.r;
export function regionAt(x,y){
  if (isSafeZone(x,y)) return { id:"safe", name:"村莊安全區", icon:"🏠" };
  if (y<=688 && x>=1040 && x<=2384) return { id:"boss", name:"BOSS 區", icon:"👑" };
  if (x>=2320) return { id:"elite", name:"菁英區", icon:"⚔️" };
  return { id:"training", name:"練功區", icon:"🌿" };
}
// 怪物出生分佈（為第二批生態 AI 預留 home 領地中心）：練功區弱怪、菁英/BOSS 區強怪
export const SPAWN_AREAS = {
  training:{ n:24, x:[224,2208], y:[768,1984] },
  elite:{ n:12, x:[2400,3232], y:[288,1984] },
  boss:{ n:5, x:[1216,2208], y:[192,640] },
};
export function spawnPoint(region){
  const a = SPAWN_AREAS[region] || SPAWN_AREAS.training;
  for (let i=0;i<20;i++){
    const x = a.x[0]+Math.random()*(a.x[1]-a.x[0]);
    const y = a.y[0]+Math.random()*(a.y[1]-a.y[0]);
    if (!isSafeZone(x,y)) return { x, y };
  }
  return { x:960, y:1120 };
}
// 區域啟用：附近無玩家（640 內）的野怪不運算 AI，保伺服器效能
export const monsterActive = (m, positions) =>
  positions.some(q => Math.hypot(q.x-m.x,q.y-m.y) <= WORLD.ACTIVATE_R);
// ---------- 怪物生態 AI（v2.7）----------
// 巡邏領地 / 警戒 / 脫戰半徑與速度；菁英與 BOSS 警戒更大、追更遠。
export const MON_AI = { territoryR:170, aggroR:165, eliteAggroR:205, bossAggroR:260,
  leashR:430, bossLeashR:570, attackR:44, patrolSpeed:34, chaseSpeed:80,
  fleeSpeed:108, returnSpeed:112, fleeHpPct:0.35, packR:230, packMax:3 };
export const temperOf = m => m.temper || "aggro";
export function initMonsterAI(m, opts={}){
  m.temper = m.temper || opts.temper || "aggro";
  m.homeX = m.homeX ?? m.x; m.homeY = m.homeY ?? m.y;
  m.state = m.state || "patrol";
  m.patrolX = m.patrolX ?? m.x; m.patrolY = m.patrolY ?? m.y;
  m.patrolWaitUntil = m.patrolWaitUntil || 0;
  m.face = m.face || 1; m.moving = false;
  m.threat = m.threat instanceof Map ? m.threat : new Map();
  m.targetId = m.targetId || null;
  m.fleeUntil = m.fleeUntil || 0; m.fleeFrom = m.fleeFrom || null;
  m.alertUntil = m.alertUntil || 0;
  return m;
}
const aiDist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
function aiMove(m, tx, ty, speed, dt, field){
  const d = Math.hypot(tx-m.x, ty-m.y);
  m.moving = d > 2;
  if (!m.moving) return d;
  const step = Math.min(d, speed*dt);
  const nx = m.x + (tx-m.x)/d*step, ny = m.y + (ty-m.y)/d*step;
  if (field && isSafeZone(nx,ny)){ m.moving = false; return d; } // 怪物不進安全區
  m.face = tx >= m.x ? 1 : -1;
  m.x = Math.max(24, Math.min((field?WORLD.W:WORLD.SW)-24, nx));
  m.y = Math.max(24, Math.min((field?WORLD.H:WORLD.SH)-24, ny));
  return Math.hypot(tx-m.x, ty-m.y);
}
export function monsterAggroR(m){
  if (m.boss || m.worldBoss) return MON_AI.bossAggroR;
  if (m.region === "elite" || m.region === "boss") return MON_AI.eliteAggroR;
  return MON_AI.aggroR;
}
export function monsterLeashR(m){
  return (m.boss || m.worldBoss) ? MON_AI.bossLeashR : MON_AI.leashR;
}
// 受擊登記仇恨；膽小怪低血逃跑；群體怪呼叫同類支援（peers 為同場怪物清單）
export function damageMonsterThreat(m, attackerId, dmg, peers=null, now=Date.now()){
  initMonsterAI(m);
  m.threat.set(attackerId, (m.threat.get(attackerId)||0) + Math.max(1,dmg));
  m.alertUntil = now + 1600;
  if (temperOf(m) === "coward" && m.hp <= m.max*MON_AI.fleeHpPct){
    m.state = "flee"; m.fleeUntil = now + 2600; m.fleeFrom = attackerId;
  } else if (m.state !== "return"){
    m.state = "chase"; m.targetId = attackerId;
  }
  if (m.pack && peers){
    let called = 0;
    for (const p of peers){
      if (called >= MON_AI.packMax) break;
      if (p === m || p.boss || p.name !== m.name || temperOf(p) === "coward") continue;
      if (aiDist(p,m) > MON_AI.packR) continue;
      initMonsterAI(p);
      if (p.state === "return" || p.state === "flee") continue;
      p.threat.set(attackerId, (p.threat.get(attackerId)||0) + Math.max(1,dmg)*0.6);
      p.state = "chase"; p.targetId = attackerId; p.alertUntil = now + 1600;
      called++;
    }
  }
}
// 生態 AI 單步（伺服器權威；players=[{id,x,y,hp?,safe?}]，回傳 {attack:player|null}）
// field=true 為野外大世界（安全區/領地/脫戰規則），副本/攻城為封閉場地（全主動、長脫戰）
export function stepMonsterAI(m, players, dt, opts={}){
  const now = opts.now ?? Date.now();
  const field = opts.field !== false;
  initMonsterAI(m);
  m.moving = false;
  if (m.tower || now < (m.stunUntil||0)) return { attack:null };
  const home = { x:m.homeX, y:m.homeY };
  const valid = p => p && p.hp !== 0 && !(field && (p.safe || isSafeZone(p.x,p.y)));
  const byId = id => players.find(p => p.id === id && valid(p));
  // 膽小逃跑：往遠離攻擊者方向跑一段，之後停下回血（recover）
  if (m.state === "flee"){
    const from = byId(m.fleeFrom) || players.find(p=>p.id===m.fleeFrom);
    if (now < m.fleeUntil && from){
      const d = Math.max(1, aiDist(m,from));
      aiMove(m, m.x+(m.x-from.x)/d*220, m.y+(m.y-from.y)/d*220, MON_AI.fleeSpeed, dt, field);
      return { attack:null };
    }
    m.state = "recover";
  }
  if (m.state === "recover"){
    m.hp = Math.min(m.max, m.hp + m.max*0.04*dt);
    if (m.hp >= m.max*0.7){ m.state = "patrol"; m.threat.clear(); m.targetId = null; }
    return { attack:null };
  }
  // 脫戰返回：回領地並回血，到家或滿血後恢復巡邏
  if (m.state === "return"){
    m.hp = Math.min(m.max, m.hp + m.max*0.09*dt);
    const d = aiMove(m, home.x, home.y, MON_AI.returnSpeed, dt, field);
    if (d <= 6 || m.hp >= m.max){
      m.hp = Math.max(m.hp, m.max*0.999); m.state = "patrol";
      m.threat.clear(); m.targetId = null; m.patrolWaitUntil = now + 800;
    }
    return { attack:null };
  }
  // 目標選擇：仇恨最高者；主動怪另掃警戒範圍
  let target = null, bestThreat = 0;
  for (const [id,t] of m.threat){
    const p = byId(id);
    if (!p){ m.threat.delete(id); continue; }
    const focus = t * (p.maxHp && p.hp < p.maxHp*0.35 ? 1.8 : 1); // v8.76 集火低血
    if (focus > bestThreat){ bestThreat = focus; target = p; }
  }
  if (!target && (temperOf(m) === "aggro" || !field)){
    const r = field ? monsterAggroR(m) : 320;
    let nd = 1e9;
    for (const p of players){
      if (!valid(p)) continue;
      const d = aiDist(m,p);
      if (d <= r && d < nd){ nd = d; target = p; }
    }
    if (target){ m.threat.set(target.id, 1); m.alertUntil = now + 1600; }
  }
  if (target){
    const leash = field ? monsterLeashR(m) : 1200;
    const tooFar = aiDist(m,home) > leash || aiDist(target,home) > leash + 90;
    if (field && tooFar){
      m.state = "return"; m.threat.clear(); m.targetId = null;
      return { attack:null };
    }
    m.state = "chase"; m.targetId = target.id;
    const d = aiDist(m,target);
    // v8.76 AI進階：殘血逃跑求援（非BOSS、20%血以下機率逃跑）
    if (field && !m.boss && m.hp < m.max*0.2 && Math.random() < dt*0.25){
      m.state = "flee"; m.fleeFrom = target.id; m.fleeUntil = now + 2200;
      m.calledAllies = true; return { attack:null }; }
    if (d > MON_AI.attackR){
      // 包抄站位：依怪物 id 分散角度圍攻，不疊同一點
      const ang = ([...String(m.id)].reduce((a,c)=>a+c.charCodeAt(0),0) % 8) * Math.PI/4;
      const gx = target.x + Math.cos(ang)*46, gy = target.y + Math.sin(ang)*46;
      // 菁英衝鋒：距離遠時周期性加速衝刺
      const elite = m.region === "elite" || m.boss;
      const charging = elite && d > 220 && (now % 4000) < 900;
      aiMove(m, gx, gy,
        MON_AI.chaseSpeed * (m.boss?0.92:1) * (charging?1.9:1), dt, field);
      return { attack:null };
    }
    m.face = target.x >= m.x ? 1 : -1;
    if ((m.cd||0) <= 0){ m.cd = 1.1; m.atkAt = now; return { attack:target }; }
    return { attack:null };
  }
  // 無目標：領地內巡邏（隨機走動、停頓、轉向）
  m.state = "patrol"; m.targetId = null;
  if (field && m.hp < m.max && aiDist(m,home) > MON_AI.territoryR + 60){
    m.state = "return"; return { attack:null };
  }
  if (now < m.patrolWaitUntil) return { attack:null };
  const pd = Math.hypot(m.patrolX-m.x, m.patrolY-m.y);
  if (pd <= 6){
    // 挑新巡邏點：領地半徑內、不進安全區
    for (let i=0;i<12;i++){
      const a = Math.random()*Math.PI*2, r = Math.sqrt(Math.random())*MON_AI.territoryR;
      const x = home.x + Math.cos(a)*r, y = home.y + Math.sin(a)*r;
      if (x<40||y<40||x>WORLD.W-40||y>WORLD.H-40) continue;
      if (field && isSafeZone(x,y)) continue;
      m.patrolX = x; m.patrolY = y; break;
    }
    m.patrolWaitUntil = now + 1400 + Math.random()*2600; // 停頓
    return { attack:null };
  }
  aiMove(m, m.patrolX, m.patrolY, MON_AI.patrolSpeed, dt, field);
  return { attack:null };
}
export const RARITIES = [["white","白",.55,1,2],["green","綠",.30,2.2,5],["blue","藍",.11,5,11],["purple","紫",.033,14,22],["red","紅",.007,40,42]];
const GEAR = [["長劍","weapon","🗡️"],["雙手劍","weapon","⚔️"],["匕首","weapon","🔪"],["長弓","weapon","🏹"],["法杖","weapon","🪄"],
  ["盾牌","armor","🛡️"],["鎧甲","armor","🥋"],["頭盔","armor","⛑️"],["長靴","armor","🥾"],["戒指","accessory","💍"]];
const AFFIX_TYPES = ["atk","def","crit","hp"];
const GUARDIANS = [["小火龍","🦎","green",3],["水精靈","🧚","green",3],["風妖精","🦋","blue",6],
  ["石巨人","🗿","blue",6],["暗影貓","🐈‍⬛","purple",12],["蒼穹龍","🐲","red",25]];
export const MAINQUESTS = [
  {name:"初入試煉平原",desc:"擊敗任意怪物 5 隻",need:5,type:"kills",reward:{gold:200,potions:3}},
  {name:"第一件裝備",desc:"取得任意裝備 1 件",need:1,type:"items",reward:{gold:300}},
  {name:"委託新手",desc:"完成委託任務 1 次",need:1,type:"commissions",reward:{seal:2,gold:200}},
  {name:"平原霸主",desc:"累計擊敗 30 隻怪物",need:30,type:"kills",reward:{gold:800,diamond:2}},
  {name:"前往蛙沼澤",desc:"等級達到 8 級",need:8,type:"level",reward:{gold:1000,potions:5}},
  {name:"圖鑑收藏家",desc:"圖鑑解鎖 3 種怪物血條",need:3,type:"codex",reward:{seal:5,diamond:3}},
  {name:"古鎮探險",desc:"等級達到 18 級",need:18,type:"level",reward:{gold:3000,diamond:5}},
  {name:"盟約之路",desc:"等級達到 30 級",need:30,type:"level",reward:{gold:8000,diamond:10}},
  {name:"雲端花園之門",desc:"等級達到 45 級，前往雲端花園",need:45,type:"level",reward:{gold:15000,diamond:15}},
  {name:"花園巡禮",desc:"在雲端花園擊敗怪物 30 隻",need:30,type:"cloudKills",reward:{gold:20000,diamond:20,seal:10}},
  {name:"星空溫泉鄉",desc:"通關副本「星空溫泉鄉」1 次（建議 45 級＋組隊）",need:1,type:"onsenClears",reward:{gold:25000,diamond:25,seal:15}},
  {name:"星淵之門",desc:"等級達到 60 級，前往星淵裂隙",need:60,type:"level",reward:{gold:30000,diamond:25}},
  {name:"裂隙巡獵",desc:"在星淵裂隙擊敗怪物 30 隻",need:30,type:"riftKills",reward:{gold:40000,diamond:30,seal:15}},
  {name:"星淵碎片",desc:"累計收集裂隙碎片 20 個",need:20,type:"riftShards",reward:{gold:50000,diamond:40,seal:20}},
  {name:"蒼穹神殿之門",desc:"等級達到 75 級，前往蒼穹神殿",need:75,type:"level",reward:{gold:60000,diamond:50}},
  {name:"神殿巡禮",desc:"在蒼穹神殿擊敗怪物 30 隻",need:30,type:"templeKills",reward:{gold:80000,diamond:60,seal:25}},
  {name:"神殿徽記",desc:"累計收集神殿徽記 20 個",need:20,type:"templeSeals",reward:{gold:100000,diamond:80,seal:30}},
];
const DAILY = [
  {id:"dk30",name:"狩獵 30 隻怪物",need:30,key:"dailyKills",reward:{gold:600}},
  {id:"dc1",name:"完成委託 1 次",need:1,key:"dailyCommissions",reward:{seal:2,gold:300}},
  {id:"dk100",name:"狩獵 100 隻怪物",need:100,key:"dailyKills",reward:{diamond:3,gold:1000}},
  {id:"dlife5",name:"生活操作 5 次（釣魚/採集/烹飪）",need:5,key:"dailyLife",reward:{gold:400,seal:1}}];
// 每週任務：台灣時間（UTC+8）週一 00:00 重置
export const WEEKLY = [
  {id:"wk500",name:"狩獵 500 隻怪物",need:500,key:"weeklyKills",reward:{gold:8000,diamond:10}},
  {id:"wd3",name:"副本通關 3 次",need:3,key:"weeklyDungeon",reward:{gold:6000,seal:10,diamond:8}},
  {id:"wc10",name:"完成委託 10 次",need:10,key:"weeklyCommissions",reward:{gold:5000,seal:12}},
  {id:"we10",name:"強化武器 10 次",need:10,key:"weeklyEnhance",reward:{gold:4000,diamond:6}},
  {id:"wm5",name:"交易所成交 5 次",need:5,key:"weeklyMarket",reward:{gold:6000,seal:8,diamond:5}}];
// 通行證：免費軌 10 階，賽季＝台灣時間自然月（每月 1 日重置，未領獎勵不保留）
// 經驗來源：擊殺 +1、委託完成 +5、副本通關 +30、每日任務領取每項 +20、每週任務領取每項 +80
export const PASS_TIERS = [
  {exp:100,reward:{gold:1000}},{exp:250,reward:{seal:5}},{exp:450,reward:{gold:2000,potions:5}},
  {exp:700,reward:{diamond:5}},{exp:1000,reward:{gold:3000,seal:8}},{exp:1350,reward:{diamond:8}},
  {exp:1750,reward:{gold:5000}},{exp:2200,reward:{seal:15,diamond:5}},{exp:2700,reward:{gold:8000,diamond:10}},
  {exp:3300,reward:{gold:12000,seal:20,diamond:20}}];
const taipei = (t=Date.now()) => new Date(t + 8*3600*1000); // 台灣無夏令時間，固定 UTC+8
export function weekKeyOf(t=Date.now()){
  const d = taipei(t); d.setUTCHours(0,0,0,0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay()+6)%7)); // 回到本週一
  return d.toISOString().slice(0,10);
}
export const seasonKeyOf = (t=Date.now()) => taipei(t).toISOString().slice(0,7); // YYYY-MM
const ACHIEVEMENTS = [
  {id:"k100",name:"百人斬",test:c=>c.kills>=100,reward:{gold:1000}},
  {id:"k500",name:"千錘百鍊",test:c=>c.kills>=500,reward:{gold:5000,diamond:5}},
  {id:"lv20",name:"嶄露頭角",test:c=>c.level>=20,reward:{diamond:5}},
  {id:"siege1",name:"攻城先鋒",test:c=>c.siegeWins>=1,reward:{diamond:10,seal:5}},
  {id:"card6",name:"收藏家",test:c=>Object.keys(c.cards).length>=6,reward:{seal:8}},
  {id:"wb1",name:"屠龍者",test:c=>c.worldBossKills>=1,reward:{diamond:15}},
  {id:"cloud50",name:"雲端漫步者",test:c=>(c.cloudKills||0)>=50,reward:{diamond:10,seal:8}},
  {id:"rift50",name:"裂隙行者",test:c=>(c.riftKills||0)>=50,reward:{diamond:20,seal:15}},
  {id:"k2000",name:"萬夫莫敵",test:c=>c.kills>=2000,reward:{diamond:30,gold:20000}},
  {id:"lv60",name:"覺醒者",test:c=>c.level>=60,reward:{diamond:25}},
  {id:"rich",name:"富可敵國",test:c=>c.gold>=100000,reward:{diamond:20}},
  {id:"mount1",name:"有車一族",test:c=>!!c.mount,reward:{diamond:5}},
  {id:"lv60",name:"畢業生",test:c=>c.level>=60,reward:{diamond:15}},
  {id:"onsen3",name:"溫泉達人",test:c=>(c.onsenClears||0)>=3,reward:{diamond:15,seal:10}},
  {id:"arena10",name:"競技新星",test:c=>(c.pvp?.wins||0)>=10,reward:{diamond:10,seal:8}},
  {id:"arenaGold",name:"黃金鬥士",test:c=>(c.pvp?.rating||0)>=1400,reward:{diamond:20,seal:15}}];
// 裝備製作：分解得材料，合成指定部位藍/紫裝（失敗：金幣全耗、材料耗一半無條件進位）
export const MATERIALS = { iron:{name:"鐵片",icon:"🔩"}, steel:{name:"精鋼",icon:"⚙️"},
  mithril:{name:"秘銀",icon:"✨"}, dragonscale:{name:"龍鱗片",icon:"🐉"} };
export const DISMANTLE_YIELD = { white:{iron:2}, green:{iron:4,steel:1},
  blue:{steel:4,mithril:1}, purple:{mithril:4,dragonscale:1}, red:{mithril:6,dragonscale:4} };
export const CRAFT_RECIPES = {
  blue:{rarName:"藍", rate:0.85, gold:800, mats:{steel:12,mithril:2}},
  purple:{rarName:"紫", rate:0.65, gold:3000, mats:{mithril:10,dragonscale:3}} };
// 稱號：條件達成即解鎖（衍生判定，不另存清單），佩戴存 ch.title
export const TITLES = [
  {id:"newbie",name:"初入蒼穹",desc:"建立角色",test:c=>true},
  {id:"k100",name:"百人斬",desc:"累計擊殺 100",test:c=>c.kills>=100},
  {id:"k500",name:"千錘百鍊",desc:"累計擊殺 500",test:c=>c.kills>=500},
  {id:"lv20",name:"嶄露頭角",desc:"等級 20",test:c=>c.level>=20},
  {id:"lv30",name:"盟約行者",desc:"等級 30",test:c=>c.level>=30},
  {id:"card6",name:"圖鑑收藏家",desc:"收集 6 種怪物卡",test:c=>Object.keys(c.cards||{}).length>=6},
  {id:"wb1",name:"屠龍者",desc:"擊敗世界 BOSS 1 次",test:c=>c.worldBossKills>=1},
  {id:"siege1",name:"攻城先鋒",desc:"攻城勝利 1 次",test:c=>c.siegeWins>=1},
  {id:"craft1",name:"鍛造師",desc:"合成裝備成功 1 次",test:c=>(c.crafts||0)>=1},
  {id:"craft10",name:"宗師鍛造師",desc:"合成裝備成功 10 次",test:c=>(c.crafts||0)>=10},
  {id:"lv45",name:"雲端旅人",desc:"等級 45",test:c=>c.level>=45},
  {id:"riftwalker",name:"裂隙行者",desc:"在星淵裂隙擊敗怪物 30 隻",test:c=>(c.riftKills||0)>=30},
  {id:"lv75",name:"星淵征服者",desc:"等級 75",test:c=>c.level>=75},
  {id:"templewalker",name:"神殿巡禮者",desc:"在蒼穹神殿擊敗怪物 30 隻",test:c=>(c.templeKills||0)>=30},
  {id:"lv90",name:"蒼穹神使挑戰者",desc:"等級 90",test:c=>c.level>=90},
  {id:"castle",name:"城邦之主",desc:"所屬血盟為目前城主",test:(c,st)=>!!(c.guildId&&st&&st.castle&&st.castle.ownerGuildId===c.guildId)},
  {id:"newyear2027",name:"跨年星火使者",desc:"蒼穹跨年祭限定兌換",event:true,
    test:c=>(c.event?.exchanged||[]).includes("title")},
  {id:"arenaGold",name:"黃金鬥士",desc:"競技場積分達 1400（黃金段位）",test:c=>(c.pvp?.rating||0)>=1400},
  {id:"arenaKing",name:"蒼穹王者",desc:"競技場積分達 2100（蒼穹王者）",test:c=>(c.pvp?.rating||0)>=2100}];
// 外觀色票：披風/盔甲主色，金幣購買永久解鎖
export const PALETTES = [
  {id:"default",name:"職業原色",color:null,cost:0},
  {id:"crimson",name:"緋紅",color:"#dc2626",cost:2000},
  {id:"azure",name:"蒼藍",color:"#2563eb",cost:2000},
  {id:"emerald",name:"翡翠",color:"#059669",cost:3000},
  {id:"violet",name:"紫晶",color:"#7c3aed",cost:5000},
  {id:"golden",name:"鎏金",color:"#d97706",cost:10000},
  {id:"starlight",name:"跨年星火",color:"#f59e0b",cost:0,event:true}];
// 副本設定：沉沒神殿每日 3 次、星空溫泉鄉每日 2 次（分開計算）；組隊實例機制共用
export const DUNGEONS = {
  temple:{id:"temple",name:"沉沒神殿",icon:"🛕",rec:15,daily:3,countKey:"dungeonCount",dateKey:"dungeonDate",
    floors:[["神殿守衛","💂"],["沉沒祭司","🧙"],["深海魔像","🗿"]],boss:["深海祭司王","🐙"],
    hpMul:1,atkMul:1,expMul:1,passExp:30,purpleRate:0.3,reward:{gold:3000,diamond:10,seal:6},mats:null},
  onsen:{id:"onsen",name:"星空溫泉鄉",icon:"♨️",rec:45,daily:2,countKey:"onsenCount",dateKey:"onsenDate",
    floors:[["溫泉小精靈","🧚"],["星屑守衛","⭐"],["燈籠妖","🏮"]],boss:["月見溫泉女王","🌙"],
    hpMul:1.9,atkMul:1.45,expMul:2.2,passExp:50,purpleRate:0.55,
    reward:{gold:8000,diamond:20,seal:12},mats:{mithril:3,dragonscale:1}},
  abyss:{id:"abyss",name:"無盡深淵",icon:"🕳️",rec:60,daily:2,countKey:"abyssCount",dateKey:"abyssDate",
    floors:[["深淵爬行者","🕷️"],["深淵祭司","🧙"],["深淵騎士","♞"]],boss:["深淵守門人","👹"],
    hpMul:2.6,atkMul:1.9,expMul:3,passExp:60,purpleRate:0.6,
    reward:{gold:0,diamond:0,seal:0},mats:null},
  skytrial:{id:"skytrial",name:"蒼穹神殿試煉",icon:"🏛️",rec:75,daily:2,countKey:"skytrialCount",dateKey:"skytrialDate",
    floors:[["神殿騎士","⚔️"],["審判天使","👼"],["祭壇聖獸","🦁"]],boss:["蒼穹神使","🌟"],
    hpMul:3.4,atkMul:2.3,expMul:4,passExp:80,purpleRate:0.75,
    reward:{gold:30000,diamond:50,seal:30},mats:{mithril:8,dragonscale:5}},
};
// v4.0 無盡深淵：每層數值 +6%，每 5 層 BOSS，結算深淵幣
export const abyssFloorMul = floor => Math.pow(1.06, floor-1);
export const ABYSS_SHOP = [
  {id:"diamond",name:"鑽石 x10",coins:50,shards:0,reward:{diamond:10}},
  {id:"potions",name:"藥水 x20",coins:30,shards:0,reward:{potions:20}},
  {id:"scrolls",name:"瞬移卷 x10",coins:30,shards:5,reward:{scrolls:10}},
  {id:"gear",name:"星淵裝備（紫裝保底）",coins:200,shards:20,reward:{gear:true}},
  {id:"seal",name:"印章 x20",coins:80,shards:10,reward:{seal:20}},
];

// ---------- 生活系統（v2.4）：釣魚/採集/烹飪 ----------
// 經濟平衡：生活產出期望收益約同級打怪的 60-80%（魚價/材料價依地圖分級，見下方表）
export const LIFE_SKILLS = { fish:{name:"釣魚",icon:"🎣"}, gather:{name:"採集",icon:"🧺"}, cook:{name:"烹飪",icon:"🍳"} };
export const lifeExpNeed = lv => Math.floor(40 * Math.pow(lv, 1.5)); // 熟練度升級曲線，上限 20 級
export const LIFE_MAX_LV = 20;
// 每地圖 3 種魚：[普通, 稀有, 傳說]；價格＝普通價 ×[1, 2.8, 10]
export const FISH = [
  [["小溪魚","🐟",8],["彩鱗魚","🐠",22],["金鬚鯉","🎏",80]],
  [["沼澤鯰","🐟",20],["青玉魚","🐠",56],["月光鰻","🌙",200]],
  [["石紋魚","🐟",40],["古銅鯉","🐠",112],["星砂魚","✨",400]],
  [["熔岩蝦","🦐",75],["火紋魚","🔥",210],["龍息魚","🐲",750]],
  [["雲朵魚","☁️",130],["彩虹魚","🌈",364],["蒼穹錦鯉","🎏",1300]],
];
// 採集產出：花草/礦石/木材，價格依地圖分級（礦石較貴、木材較便宜）
export const GATHER_ITEMS = {
  herb:{name:"香草",icon:"🌿",prices:[6,14,28,52,90]},
  ore:{name:"礦石",icon:"⛏️",prices:[9,20,40,75,130]},
  wood:{name:"原木",icon:"🪵",prices:[5,12,24,45,78]},
};
const GATHER_ZONE_NAME = ["平原","沼澤","古鎮","熔火","雲端"];
// 採集/釣魚點（每地圖 2 釣點＋花草/礦石/木材各 1，大世界座標，散佈各區）
export const LIFE_NODES = ZONES.map((z,zi)=>{
  const o = zi*53 % 120;
  return [
    {id:`z${zi}-fish1`,kind:"fish",x:576+o,y:896},
    {id:`z${zi}-fish2`,kind:"fish",x:2848-o,y:960},
    {id:`z${zi}-herb`,kind:"herb",x:896,y:1520-o},
    {id:`z${zi}-ore`,kind:"ore",x:2656-o,y:1504},
    {id:`z${zi}-wood`,kind:"wood",x:480+o,y:1616},
  ];
});
export const NODE_ICON = { fish:"🎣", herb:"🌿", ore:"⛏️", wood:"🪵" };
export const GATHER_COOLDOWN_MS = 45000; // 採集點全服共享冷卻
// 烹飪配方：食材以類別＋最低地圖階級判定；buff 同時只生效一種（新食物取代舊的）
export const RECIPES = [
  {id:"grilled",name:"田園烤魚",icon:"🍢",cookLv:1,price:60,
    needs:[{kind:"fish",n:2,minTier:0},{kind:"herb",n:1,minTier:0}],
    buff:{kind:"atk",pct:5,mins:10},desc:"攻擊 +5%（10 分鐘）"},
  {id:"salad",name:"採集者沙拉",icon:"🥗",cookLv:2,price:110,
    needs:[{kind:"herb",n:3,minTier:0}],
    buff:{kind:"exp",pct:10,mins:20},desc:"經驗 +10%（20 分鐘）"},
  {id:"soup",name:"香草魚湯",icon:"🍲",cookLv:2,price:95,
    needs:[{kind:"fish",n:2,minTier:0},{kind:"herb",n:2,minTier:0}],
    buff:{kind:"regen",pct:0.5,mins:5,healPct:20},desc:"立即回復 20% HP＋每秒回復 0.5%（5 分鐘）"},
  {id:"smoked",name:"木柴燻魚",icon:"🐟",cookLv:3,price:150,
    needs:[{kind:"fish",n:2,minTier:1},{kind:"wood",n:2,minTier:0}],
    buff:{kind:"atk",pct:8,mins:15},desc:"攻擊 +8%（15 分鐘）"},
  {id:"steak",name:"星空魚排",icon:"🍽️",cookLv:5,price:280,
    needs:[{kind:"fish",n:3,minTier:2},{kind:"herb",n:2,minTier:1},{kind:"ore",n:1,minTier:0}],
    buff:{kind:"atk",pct:12,mins:20},desc:"攻擊 +12%（20 分鐘）"},
  {id:"feast",name:"蒼穹盛宴",icon:"🍱",cookLv:8,price:520,
    needs:[{kind:"fish",n:4,minTier:3},{kind:"herb",n:3,minTier:2},{kind:"wood",n:2,minTier:1}],
    buff:{kind:"exp",pct:20,mins:30},desc:"經驗 +20%（30 分鐘）"},
];
export const cookRate = (cookLv, recipe) =>
  Math.min(0.95, 0.70 + cookLv*0.03 - recipe.cookLv*0.02);
// ---------- 家園＋寵物（v2.5）----------
// 經濟：家具/種子/寵物蛋為金幣回收；種植期望收益低於生活系統（種子價約售價 40%，
// 成長時間拉長）；寵物加成克制（攻擊類上限 +5%）。
export const HOME_GRID = { cols:8, rows:5 };
export const FURNITURE = [
  {id:"chair",name:"藤編椅",icon:"🪑",price:200,comfort:2},
  {id:"plant",name:"盆栽",icon:"🪴",price:300,comfort:3},
  {id:"rug",name:"花紋地毯",icon:"🧶",price:500,comfort:4},
  {id:"table",name:"木餐桌",icon:"🍽️",price:800,comfort:5},
  {id:"lamp",name:"紙燈籠",icon:"🏮",price:900,comfort:6},
  {id:"painting",name:"風景掛畫",icon:"🖼️",price:1200,comfort:7},
  {id:"bookshelf",name:"書櫃",icon:"📚",price:1600,comfort:9},
  {id:"bed",name:"軟床",icon:"🛏️",price:2000,comfort:11},
  {id:"sofa",name:"布沙發",icon:"🛋️",price:2600,comfort:13},
  {id:"fireplace",name:"壁爐",icon:"🔥",price:3500,comfort:16},
  {id:"piano",name:"小鋼琴",icon:"🎹",price:5000,comfort:22},
  {id:"fountain",name:"庭院噴泉",icon:"⛲",price:6500,comfort:26},
  {id:"hottub",name:"露天溫泉桶",icon:"♨️",price:8000,comfort:30},
  {id:"treehouse",name:"樹屋平台",icon:"🌳",price:12000,comfort:40},
  {id:"newyear-arch",name:"跨年燈籠拱門",icon:"🏮",price:0,comfort:18,event:true},
];
export const HOME_LEVELS = [0,15,40,80,140,220]; // 舒適度門檻 -> 家園 Lv.1-6
export const homeLevelOf = comfort => HOME_LEVELS.filter(t=>comfort>=t).length;
export const restBuffPct = comfort => Math.min(12, 3 + homeLevelOf(comfort)*1.5); // 每日休息經驗 buff
export const SEEDS = [
  {id:"sunflower",name:"向日葵",icon:"🌻",seedPrice:20,growMins:10,sellPrice:48,tier:0},
  {id:"tomato",name:"番茄",icon:"🍅",seedPrice:35,growMins:20,sellPrice:84,tier:0},
  {id:"pumpkin",name:"南瓜",icon:"🎃",seedPrice:70,growMins:45,sellPrice:168,tier:1},
  {id:"strawberry",name:"草莓",icon:"🍓",seedPrice:110,growMins:60,sellPrice:264,tier:1},
  {id:"moonflower",name:"月見花",icon:"🌙",seedPrice:200,growMins:120,sellPrice:480,tier:2},
  {id:"rainbowmelon",name:"彩虹瓜",icon:"🌈",seedPrice:350,growMins:240,sellPrice:840,tier:2},
];
export const GARDEN_PLOTS = 6;
export const PET_SPECIES = [
  {id:"cat",name:"小貓",icon:"🐱",weight:30,bonus:"atk",desc:"攻擊加成"},
  {id:"dog",name:"小狗",icon:"🐶",weight:26,bonus:"gold",desc:"自動拾取金幣（擊殺金幣加成）"},
  {id:"bird",name:"小鳥",icon:"🐦",weight:18,bonus:"exp",desc:"經驗加成"},
  {id:"slime",name:"史萊姆寶寶",icon:"🟢",weight:12,bonus:"hp",desc:"生命上限加成"},
  {id:"fox",name:"小狐狸",icon:"🦊",weight:9,bonus:"crit",desc:"暴擊率加成"},
  {id:"cloudsheep",name:"雲朵羊寶寶",icon:"🐑",weight:5,bonus:"def",desc:"防禦加成"},
];
// v5.0 寵物進化：Lv10 一階、Lv20 二階，進化消耗金幣＋星淵碎片，加成倍率 1/1.5/2
export const PET_EVOLUTIONS = {
  cat:[["影爪貓","🐈‍⬛"],["月影靈貓","🌙"]],
  dog:[["忠誠獵犬","🐕"],["蒼穹守衛犬","🦮"]],
  bird:[["疾風隼","🦅"],["蒼穹鳳凰","🔥"]],
  slime:[["水晶史萊姆","💎"],["星核史萊姆王","👑"]],
  fox:[["三尾靈狐","🦊"],["九尾天狐","✨"]],
  cloudsheep:[["彩虹雲羊","🌈"],["蒼穹聖羊","☁️"]],
};
export const PET_EVOLVE_COST = [ {lv:10, gold:20000, shards:5}, {lv:20, gold:80000, shards:20} ];
export function petStageName(kind, stage){
  const sp = PET_SPECIES.find(x=>x.id===kind); if (!sp) return "";
  return stage>0 && PET_EVOLUTIONS[kind]?.[stage-1] ? PET_EVOLUTIONS[kind][stage-1][0] : sp.name;
}
export function petStageIcon(kind, stage){
  const sp = PET_SPECIES.find(x=>x.id===kind); if (!sp) return "🐾";
  return stage>0 && PET_EVOLUTIONS[kind]?.[stage-1] ? PET_EVOLUTIONS[kind][stage-1][1] : sp.icon;
}
export const PET_EGG_PRICE = 800;
export const PET_MAX_LV = 20;
export const petExpNeed = lv => Math.floor(30 * Math.pow(lv, 1.4));
// 加成隨等級成長、克制上限：atk/exp/hp/def 3%->5%，gold 5%->10%（拾取），crit 1.5%->3.5%
export function petBonusPct(speciesId, lv, stage=0){
  const sp = PET_SPECIES.find(x=>x.id===speciesId); if (!sp) return 0;
  const t = Math.min(1, Math.max(0,(lv-1)/(PET_MAX_LV-1)));
  const mul = [1, 1.5, 2][Math.min(2, stage||0)];
  if (sp.bonus==="gold") return +((5 + t*5)*mul).toFixed(1);
  if (sp.bonus==="crit") return +((1.5 + t*2)*mul).toFixed(1);
  return +((3 + t*2)*mul).toFixed(1);
}

// ---------- 節慶活動系統（v2.9）：伺服器權威，台灣時間排程 ----------
// 經濟平衡：活動 5 天，活躍玩家每日任務 90＋登入 20，累計任務 360、跨年禮包 50，
// 理論上限約 960 星火幣；稱號 300＋色票 350＝650 活躍可換，家具 600 努力可換，
// 鑽石/印章禮包刻意小額，不破壞既有經濟。結束後兌換寬限 7 天。
export const EVENT_DEF = {
  id:"newyear2027", name:"蒼穹跨年祭", icon:"🎆", currency:"星火幣", currencyIcon:"✨",
  startAt:Date.UTC(2026,11,29,16,0,0), endAt:Date.UTC(2027,0,3,15,59,59),
  graceDays:7, warmupDays:7, newYearAt:Date.UTC(2026,11,31,16,0,0), // v8.76 暖身期
  loginReward:{coins:20,gold:1000}, newYearGift:{coins:50,diamond:10},
};
export const EVENT_TASKS = [
  {id:"d-kill30",scope:"daily",kind:"kill",name:"每日狩獵 30 隻怪物",need:30,coins:30},
  {id:"d-life5",scope:"daily",kind:"life",name:"每日生活操作 5 次（釣魚/採集/烹飪）",need:5,coins:20},
  {id:"d-visit1",scope:"daily",kind:"visit",name:"每日拜訪其他玩家家園 1 次",need:1,coins:15},
  {id:"d-dungeon1",scope:"daily",kind:"dungeon",name:"每日副本通關 1 次",need:1,coins:25},
  {id:"t-kill300",scope:"total",kind:"kill",name:"活動期間累計狩獵 300 隻",need:300,coins:120},
  {id:"t-life30",scope:"total",kind:"life",name:"活動期間生活操作 30 次",need:30,coins:80},
  {id:"t-dungeon5",scope:"total",kind:"dungeon",name:"活動期間副本通關 5 次",need:5,coins:100},
  {id:"t-visit5",scope:"total",kind:"visit",name:"活動期間拜訪家園 5 次",need:5,coins:60},
  {id:"t-kill1000",scope:"total",kind:"kill",name:"活動期間累計狩獵 1000 隻（跨年衝刺）",need:1000,coins:200},
  {id:"t-dungeon10",scope:"total",kind:"dungeon",name:"活動期間副本通關 10 次（跨年衝刺）",need:10,coins:150},
];
export const WARMUP_TASKS = [ // v8.76 跨年祭暖身每日任務（活動前 7 天）
  {id:"w-kill20",scope:"daily",kind:"kill",name:"暖身狩獵 20 隻怪物",need:20,coins:15},
  {id:"w-life3",scope:"daily",kind:"life",name:"暖身生活操作 3 次",need:3,coins:10},
  {id:"w-dungeon1",scope:"daily",kind:"dungeon",name:"暖身副本通關 1 次",need:1,coins:15},
];
export const EVENT_SHOP = [
  {id:"title",name:"限定稱號【跨年星火使者】",icon:"🏷️",cost:300,unique:true,desc:"永久稱號"},
  {id:"palette",name:"限定色票【跨年星火】",icon:"🎨",cost:350,unique:true,desc:"披風/盔甲星火橘金色"},
  {id:"furniture",name:"限定家具【跨年燈籠拱門】",icon:"🏮",cost:600,unique:true,desc:"舒適度 +18"},
  {id:"egg",name:"寵物蛋 x1",icon:"🥚",cost:250,desc:"可重複兌換"},
  {id:"diamond",name:"鑽石禮包 x10",icon:"💎",cost:200,desc:"可重複兌換"},
  {id:"seal",name:"印章禮包 x10",icon:"🔖",cost:150,desc:"可重複兌換"},
  {id:"firework",name:"星火煙火 x3",icon:"🎆",cost:60,desc:"施放後全地圖玩家可見"},
  {id:"shards",name:"星淵碎片 x10",icon:"🌌",cost:180,desc:"寵物進化/深淵商店材料，可重複兌換"},
  {id:"abysscoins",name:"深淵幣 x50",icon:"🕳️",cost:150,desc:"無盡深淵商店貨幣，可重複兌換"},
  {id:"potions",name:"藥水禮包 x30",icon:"🧪",cost:80,desc:"掛機補給，可重複兌換"},
];

// ---------- PvP 競技場（v3.0）：1v1 匹配、Elo 段位、屬性壓制、觀戰 ----------
// 平衡原則：競技場內不吃寵物/食物/家園/血盟/收藏/套裝加成，裝備與等級只保留
// 壓縮後的差距（上限封頂），避免高戰秒殺；技能冷卻 +25%、控制縮短、藥水限 2 瓶。
export const ARENA = { durationMs:180000, countdownMs:3000, queueNpcMs:8000,
  minLevel:5, potions:2, potionHealPct:0.25, skillCdMul:1.25, stunMs:1000 };
export const ARENA_RANKS = [
  {id:"bronze",name:"青銅",icon:"🥉",min:0,weekly:{gold:1000,diamond:2,seal:2}},
  {id:"silver",name:"白銀",icon:"🥈",min:1100,weekly:{gold:2000,diamond:4,seal:4}},
  {id:"gold",name:"黃金",icon:"🥇",min:1400,weekly:{gold:4000,diamond:8,seal:8}},
  {id:"platinum",name:"白金",icon:"💠",min:1700,weekly:{gold:7000,diamond:14,seal:14}},
  {id:"diamond",name:"鑽石",icon:"💎",min:1900,weekly:{gold:12000,diamond:24,seal:24}},
  {id:"king",name:"蒼穹王者",icon:"👑",min:2100,weekly:{gold:20000,diamond:40,seal:40}},
];
export function arenaRankOf(rating=1000){
  let cur = ARENA_RANKS[0], idx = 0;
  ARENA_RANKS.forEach((r,i)=>{ if (rating >= r.min){ cur = r; idx = i; } });
  const next = ARENA_RANKS[idx+1] || null;
  return { ...cur, index:idx, next: next ? { ...next, need:next.min-rating } : null };
}
export const eloExpected = (a,b) => 1/(1+Math.pow(10,(b-a)/400));
// Elo 增減：前 10 場定級 K=40，之後 K=32；同對手 1 小時內重複對戰遞減（防刷分），
// NPC 補位場再打 5 折並封頂，避免靠 NPC 刷高段位。
export function eloDelta(rating, oppRating, score, opts={}){
  const k = (opts.matches||0) < 10 ? 40 : 32;
  let d = k * (score - eloExpected(rating, oppRating));
  const repeat = Math.max(0, opts.repeat||0);
  if (repeat) d *= Math.max(0.35, 1 - repeat*0.18);
  if (opts.npc) d = Math.max(-8, Math.min(12, d*0.5));
  d = Math.round(d);
  if (score === 1 && d < 1) d = 1;
  if (score === 0 && d > -1) d = -1;
  return d;
}
export function arenaWinnerByHp(a, b){
  const pa = a.hp/a.maxHp, pb = b.hp/b.maxHp;
  if (Math.abs(pa-pb) < 0.001) return null; // 平手
  return pa > pb ? a : b;
}
const ARENA_CLASS = { knight:{hp:1.12,atk:0.95,def:1.1}, ranger:{hp:0.94,atk:1.0,def:0.92},
  warlock:{hp:0.90,atk:1.06,def:0.88}, monarch:{hp:1.04,atk:0.94,def:1.02} };
// 屬性壓制：等級以 60 封頂、裝備/詞綴貢獻封頂，總量再夾在區間內
export function arenaStatsFor(src){
  const cls = CLASSES[src.cls] ? src.cls : "knight";
  const c = CLASSES[cls], m = ARENA_CLASS[cls];
  const lv = Math.max(1, Math.min(60, src.level|0 || 1));
  const gear = src.gear || {}; // {weapon,armor,accessory} 已壓縮前的裝備貢獻
  const aff = src.affix || {};
  const hp = Math.round(Math.max(900, Math.min(1700,
    (850 + lv*10 + Math.min(180, aff.hp||0)) * m.hp)));
  const atk = Math.round(Math.max(35, Math.min(145,
    (c.atk + lv*2.2 + Math.min(55,(gear.weapon||0)+(gear.accessory||0)/2)
      + Math.min(20, aff.atk||0)) * m.atk)));
  const def = Math.round(Math.max(8, Math.min(65,
    (c.def + lv*0.45 + Math.min(35, gear.armor||0) + Math.min(15, aff.def||0)) * m.def)));
  return { hp, maxHp:hp, atk, def, crit:Math.min(0.25, 0.12 + Math.min(13, aff.crit||0)/100),
    range:c.range, speed:c.speed, maxMp:c.mp + Math.min(60,lv)*9 };
}
export function arenaDamage(attacker, defender, mult, opts={}){
  const kind = opts.kind || "single";
  let mm = mult;
  if (kind === "aoe") mm *= 0.78;                    // 範圍技 PvP 衰減
  if (mm > 2.6) mm = 2.6 + (mm-2.6)*0.35;           // 大招倍率壓縮，防秒殺
  const crit = opts.crit != null ? opts.crit
    : Math.random() < (attacker.crit ?? 0.12);
  const defMul = defender.buffKind === "def" && Date.now() < (defender.buffUntil||0) ? 1.3 : 1;
  const dmg = Math.max(1, Math.floor(attacker.atk * mm * 0.72
    * (100/(100 + defender.def*defMul*1.35))
    * (0.88 + Math.random()*0.24) * (crit ? 1.45 : 1)));
  return { dmg, crit };
}
const ARENA_NPC_NAMES = ["影刃・夜嵐","白銀騎士・洛恩","疾風・小滿","焰術士・紅蓮",
  "蒼藍遊俠・澪","鐵壁・巴頓","星詠者・希爾","狂戰士・雷克斯","月影・朧","聖騎士・艾琳"];
export const expNeed = lv => Math.floor(60 * Math.pow(lv, 1.9));
const uid = () => crypto.randomUUID().slice(0, 8);
const todayStr = () => new Date().toDateString();

// ---------- 狀態與持久化（DATABASE_URL 有設用 PostgreSQL，否則本機 JSON）----------
const storage = createStorage({ dataFile: DATA_FILE });
let state = { accounts:{}, characters:{}, market:[], marketHistory:[], guilds:{}, ledger:[], audit:[],
  castle:{ ownerGuildId:null, ownerName:"夜幕盟約", lastSiegeAt:0, lastSiegeWinner:"" }, worldBossNextAt:0, worldBossWarnedFor:0,
  econSnapshots:[], clientErrors:[], meta:{ createdAt:0, lastBackupAt:0, lastRestoreAt:0 },
  event:{ id:EVENT_DEF.id, enabled:true, startAt:EVENT_DEF.startAt, endAt:EVENT_DEF.endAt,
    phaseSeen:"", countdownFired:[], newYearGiftFired:false } };
{
  // PostgreSQL 連不上時重試幾次（Render 冷啟動 DB 可能慢一點），仍失敗就退出讓平台重啟，
  // 絕不默默用空世界開服、之後又把空狀態寫回 DB 蓋掉真存檔。
  let loaded = null, lastErr = null;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try { loaded = await storage.load(); lastErr = null; break; }
    catch (e) {
      lastErr = e;
      console.error(`⚠️ 存檔讀取失敗（第 ${attempt}/6 次）：${e.message}`);
      if (attempt < 6) await new Promise(r => setTimeout(r, attempt * 3000));
    }
  }
  if (lastErr) {
    console.error("❌ 無法連接存檔資料庫，伺服器退出（平台會自動重啟重試）");
    process.exit(1);
  }
  if (loaded && typeof loaded === "object") state = { ...state, ...loaded };
  if (storage.kind === "json") console.log(`💾 存檔模式：本機 JSON 檔（${DATA_FILE}）`);
}
state.marketHistory ??= []; state.castle ??= { ownerGuildId:null, ownerName:"夜幕盟約" };
state.castle.lastSiegeAt ??= 0; state.castle.lastSiegeWinner ??= "";
state.worldBossNextAt ??= 0; state.worldBossWarnedFor ??= 0;
state.audit = Array.isArray(state.audit) ? state.audit : [];
state.econSnapshots = Array.isArray(state.econSnapshots) ? state.econSnapshots : [];
state.clientErrors = Array.isArray(state.clientErrors) ? state.clientErrors : []; // v3.5 前端錯誤回報（GM 後台可見）
state.meta = state.meta && typeof state.meta === "object" ? state.meta : {};
state.meta.createdAt ||= Date.now(); // v3.8 存檔建立時間（DB 年齡估算基準）
state.meta.lastBackupAt ||= 0; state.meta.lastRestoreAt ||= 0;

state.ledger = Array.isArray(state.ledger) ? state.ledger : [];
state.event = state.event && typeof state.event === "object" ? state.event : {};
state.event.id = EVENT_DEF.id;
state.event.enabled = state.event.enabled !== false;
state.event.startAt = Number.isFinite(+state.event.startAt) ? +state.event.startAt : EVENT_DEF.startAt;
state.event.endAt = Number.isFinite(+state.event.endAt) && +state.event.endAt > state.event.startAt
  ? +state.event.endAt : EVENT_DEF.endAt;
if (typeof state.event.phaseSeen !== "string") state.event.phaseSeen = "";
state.event.countdownFired = Array.isArray(state.event.countdownFired)
  ? state.event.countdownFired.filter(x=>Number.isFinite(+x)).map(Number) : [];
state.event.newYearGiftFired = !!state.event.newYearGiftFired;
// 帳號 migration：封號/最後登入欄位自動補齊（舊帳號 lastLoginAt=0，下次登入起記錄）
for (const acc of Object.values(state.accounts)){
  if (!acc || typeof acc !== "object") continue;
  acc.banned ??= false; acc.banReason ??= ""; acc.bannedAt ??= 0;
  acc.lastLoginAt ??= 0; acc.createdAt ??= 0;
}
function save(){ storage.scheduleSave(() => state); }
export const __storage = storage; // 測試/關機 flush 用
function ledger(charId, currency, delta, reason){
  state.ledger.push({ t:Date.now(), charId, currency, delta, reason });
  if (state.ledger.length > 5000) state.ledger = state.ledger.slice(-5000);
}
// ---------- GM 後台 / 營運 ----------
const taipeiDateStr = (t=Date.now()) => taipei(t).toISOString().slice(0,10);
function auditLog(action, target, detail=""){
  state.audit.push({ t:Date.now(), action, target:String(target||""), detail:String(detail||"").slice(0,200) });
  if (state.audit.length > 500) state.audit = state.audit.slice(-500);
}
function econTotals(){
  const chars = Object.values(state.characters);
  return { gold:chars.reduce((a,c)=>a+(c.gold||0),0),
    diamond:chars.reduce((a,c)=>a+(c.diamond||0),0),
    seal:chars.reduce((a,c)=>a+(c.seal||0),0),
    listings:state.market.length,
    listingValue:state.market.reduce((a,l)=>a+(l.price||0),0) };
}
// 每日經濟快照（台灣日期）：總量取當下值，金幣產出/回收依 ledger 當日彙總
// （交易所買賣雙邊入帳屬玩家間轉移，排除以免放大流水；ledger 只保留最近 5000 筆，
//   更早的歷史無法回溯，快照自 v2.3 上線起累積，最多保留 90 天）
function takeEconSnapshot(){
  const date = taipeiDateStr();
  let goldIn = 0, goldOut = 0;
  for (const e of state.ledger){
    if (e.currency !== "gold" || taipeiDateStr(e.t) !== date) continue;
    if (e.reason === "market:buy" || e.reason === "market:sell") continue;
    if (e.delta > 0) goldIn += e.delta; else goldOut += -e.delta;
  }
  const marketVolume = state.marketHistory
    .filter(h => taipeiDateStr(h.t) === date).reduce((a,h)=>a+(h.price||0),0);
  const snap = { date, t:Date.now(), ...econTotals(), goldIn, goldOut, marketVolume };
  const i = state.econSnapshots.findIndex(x => x.date === date);
  if (i >= 0) state.econSnapshots[i] = snap; else state.econSnapshots.push(snap);
  state.econSnapshots.sort((a,b)=>a.date<b.date?-1:1);
  if (state.econSnapshots.length > 90) state.econSnapshots = state.econSnapshots.slice(-90);
  return snap;
}

// ---------- 舊存檔 migration（Lai 的 john 等舊角色欄位自動補齊，不壞檔）----------
function migrateItem(it, level=1){
  if (!it || typeof it !== "object") return null;
  const g = GEAR.find(x => x[0] === it.name) || GEAR[0];
  const rar = RARITIES.find(r => r[0] === it.rar) || RARITIES[0];
  it.id ??= uid(); it.slot ??= g[1]; it.icon ??= g[2];
  it.rar = rar[0]; it.rarName ??= rar[1];
  it.price ??= Math.floor((20 + level*8) * rar[3]);
  it.weight ??= rar[0] === "white" ? 2 : 3;
  if (it.affix === undefined) it.affix = rollAffix(rar);
  return it;
}
function migrateChar(ch){
  if (!ch) return ch;
  const legacyWorld = ch.worldVer !== 3; const scaleWorld = ch.worldVer === 2; // v8.76 地圖擴大座標等比放大 // 須在 defs 補預設前判定（v2.6 大世界 migration）
  const c = CLASSES[ch.cls] || CLASSES.knight;
  ch.cls = CLASSES[ch.cls] ? ch.cls : "knight";
  const defs = { level:1, exp:0, hp:c.hp, mp:c.mp, gold:500, diamond:0, seal:0, potions:10, scrolls:3,
    x:WORLD.SAFE.x, y:WORLD.SAFE.y, zone:0, weaponPlus:0, armorPlus:0, weaponScroll:0, armorScroll:0, blessScroll:0, protectScroll:0, inv:[], equipped:{weapon:null,armor:null,accessory:null},
    codex:{}, kills:0, guildId:null, questKills:0, questNeed:10, questTier:1, commissionsDone:0, mainIdx:0,
    cards:{}, guardians:{}, guardianEquipped:null, achievements:[], dungeonDate:"", dungeonCount:0,
    worldBossKills:0, dailyDate:"", dailyKills:0, dailyCommissions:0, dailyClaimed:[],
    signinDate:"", signinStreak:0, siegeWins:0, tutorialStep:undefined, lastReturnAt:0, returnPending:null, guildClaimDate:"", guildPoints:0, guildQuestClaimDate:"", atkCd:0,
    weeklyKey:"", weeklyKills:0, weeklyDungeon:0, weeklyCommissions:0, weeklyEnhance:0,
    weeklyMarket:0, weeklyClaimed:[], passSeason:"", passExp:0, passClaimed:[],
    passPremium:false, passPremiumClaimed:[],
    mats:{iron:0,steel:0,mithril:0,dragonscale:0}, title:"", palette:"default",
    cloudKills:0, riftKills:0, templeKills:0, templeSeals:0, templeSealsTotal:0, riftShards:0, riftShardsTotal:0, friends:[], paragon:0, paragonExp:0, abyssCoins:0, abyssBest:0, abyssWeek:"", abyssWeekBest:0, abyssCount:0, abyssDate:"", treasureDate:"", treasureMaps:0, treasureDigs:0, treasureTotal:0, treasureBest:0, treasureChestKills:0, onsenClears:0, onsenDate:"", onsenCount:0,
    palettes:["default"], crafts:0, dailyLife:0, lifeInv:[], foodBuff:null,
    life:{fish:{lv:1,exp:0},gather:{lv:1,exp:0},cook:{lv:1,exp:0}},
    home:{furniture:[],garden:[],messages:[],likes:0,restDate:""},
    seeds:{}, homeBuff:null, pets:[], petActive:null, petEggs:0,
    homeLikesGiven:{date:"",names:[]}, homeMsgsGiven:{date:"",count:0}, worldVer:3, awakening:"",
    event:{coins:0,totalEarned:0,progress:{},claimed:[],dailyDate:"",dailyProgress:{},
      dailyClaimed:[],loginDate:"",exchanged:[],fireworks:0,fireworkCdAt:0},
    pvp:{rating:1000,wins:0,losses:0,draws:0,streak:0,bestStreak:0,season:"",
      seasonWins:0,seasonLosses:0,weekKey:"",weekMatches:0,weeklyClaimed:false,
      history:[],recent:{},lastResult:null} }; // passPremium 預留付費軌欄位（未開放付費）
  for (const [k,v] of Object.entries(defs)) if (ch[k] === undefined) ch[k] = v;
  // v3.6 新手任務鏈：老角色（Lv5+ 或擊殺 20+）直接視為完成，不打擾
  if (ch.tutorialStep === undefined || ch.tutorialStep === null)
    ch.tutorialStep = (ch.level >= 5 || ch.kills >= 20) ? 5 : 0; // = TUTORIAL_STEPS.length
  ch.zone = Math.max(0, Math.min(ZONES.length-1, ch.zone|0));
  ch.inv = (Array.isArray(ch.inv) ? ch.inv : []).map(i => migrateItem(i, ch.level)).filter(Boolean);
  ch.equipped = ch.equipped && typeof ch.equipped === "object" ? ch.equipped : {};
  for (const slot of ["weapon","armor","accessory"])
    ch.equipped[slot] = ch.equipped[slot] ? migrateItem(ch.equipped[slot], ch.level) : null;
  for (const k of ["weeklyClaimed","passClaimed","passPremiumClaimed","dailyClaimed","achievements","palettes"])
    if (!Array.isArray(ch[k])) ch[k] = [];
  if (!ch.palettes.includes("default")) ch.palettes.push("default");
  ch.mats = ch.mats && typeof ch.mats === "object" ? ch.mats : {};
  for (const k of Object.keys(MATERIALS)) ch.mats[k] = Math.max(0, ch.mats[k]|0);
  if (!PALETTES.some(p=>p.id===ch.palette) || !ch.palettes.includes(ch.palette)) ch.palette = "default";
  if (typeof ch.title !== "string") ch.title = "";
  // 生活系統 migration（v2.4）：熟練度/生活背包/食物 buff 自動補齊
  ch.life = ch.life && typeof ch.life === "object" ? ch.life : {};
  for (const k of Object.keys(LIFE_SKILLS)){
    const sk = ch.life[k] && typeof ch.life[k] === "object" ? ch.life[k] : {};
    ch.life[k] = { lv:Math.max(1,Math.min(LIFE_MAX_LV,sk.lv|0||1)), exp:Math.max(0,sk.exp|0) };
  }
  ch.lifeInv = (Array.isArray(ch.lifeInv) ? ch.lifeInv : [])
    .filter(i => i && typeof i === "object" && ["fish","herb","ore","wood","food"].includes(i.kind))
    .map(i => ({ id:i.id||uid(), kind:i.kind, name:String(i.name||"生活物品"), icon:i.icon||"🧺",
      rar:i.rar||"white", rarName:i.rarName||"白", slot:"life", tier:i.tier|0,
      price:Math.max(1,i.price|0||1), weight:1, buff:i.buff||null, recipeId:i.recipeId||null }));
  if (ch.foodBuff && (typeof ch.foodBuff !== "object" || !(ch.foodBuff.until > Date.now()))) ch.foodBuff = null;
  // 家園＋寵物 migration（v2.5）
  ch.home = ch.home && typeof ch.home === "object" ? ch.home : {};
  ch.home.furniture = (Array.isArray(ch.home.furniture) ? ch.home.furniture : [])
    .filter(f => f && FURNITURE.some(x=>x.id===f.fid))
    .map(f => ({ id:f.id||uid(), fid:f.fid,
      x: f.x==null ? null : Math.max(0,Math.min(HOME_GRID.cols-1,f.x|0)),
      y: f.y==null ? null : Math.max(0,Math.min(HOME_GRID.rows-1,f.y|0)) }));
  { const seen = new Set(); // 同格重疊的舊資料自動收回
    for (const f of ch.home.furniture){ if (f.x==null) continue;
      const k = f.x+","+f.y; if (seen.has(k)){ f.x = f.y = null; } else seen.add(k); } }
  ch.home.garden = Array.from({length:GARDEN_PLOTS}, (_,i)=>{
    const g = Array.isArray(ch.home.garden) ? ch.home.garden[i] : null;
    return g && SEEDS.some(x=>x.id===g.seedId)
      ? { seedId:g.seedId, plantedAt:+g.plantedAt||0, readyAt:+g.readyAt||0, watered:!!g.watered }
      : { seedId:null, plantedAt:0, readyAt:0, watered:false }; });
  ch.home.messages = (Array.isArray(ch.home.messages) ? ch.home.messages : [])
    .filter(m => m && typeof m.text === "string").slice(-30)
    .map(m => ({ from:String(m.from||"?").slice(0,16), text:m.text.slice(0,60), t:+m.t||0 }));
  ch.home.likes = Math.max(0, ch.home.likes|0);
  if (typeof ch.home.restDate !== "string") ch.home.restDate = "";
  ch.seeds = ch.seeds && typeof ch.seeds === "object" ? ch.seeds : {};
  for (const sd of SEEDS) ch.seeds[sd.id] = Math.max(0, ch.seeds[sd.id]|0);
  if (ch.homeBuff && (typeof ch.homeBuff !== "object" || !(ch.homeBuff.until > Date.now()))) ch.homeBuff = null;
  ch.pets = (Array.isArray(ch.pets) ? ch.pets : [])
    .filter(p => p && PET_SPECIES.some(x=>x.id===p.kind))
    .map(p => { p.id ||= uid();
      p.name = String(p.name||PET_SPECIES.find(x=>x.id===p.kind).name).slice(0,8);
      p.lv = Math.max(1,Math.min(PET_MAX_LV,p.lv|0||1));
      p.exp = Math.max(0,p.exp|0); p.intimacy = Math.max(0,p.intimacy|0);
      return p; });
  // petActive=null 是玩家主動讓寵物休息，不可自動重新出戰；undefined（舊存檔）才補第一隻
  if (ch.petActive === undefined) ch.petActive = ch.pets[0]?.id || null;
  else if (ch.petActive !== null && !ch.pets.some(p=>p.id===ch.petActive))
    ch.petActive = ch.pets[0]?.id || null;
  ch.petEggs = Math.max(0, ch.petEggs|0);
  if (!ch.homeLikesGiven || typeof ch.homeLikesGiven !== "object")
    ch.homeLikesGiven = { date:"", names:[] };
  if (!Array.isArray(ch.homeLikesGiven.names)) ch.homeLikesGiven.names = [];
  if (!ch.homeMsgsGiven || typeof ch.homeMsgsGiven !== "object")
    ch.homeMsgsGiven = { date:"", count:0 };
  // 大世界 migration（v2.6）：舊座標（960x600）角色移到該圖村莊安全區，進度不遺失；
  // 已是新版座標者只做邊界夾制。worldVer 缺失＝舊存檔。
  if (scaleWorld){ ch.x = Math.round((+ch.x||WORLD.SAFE.x) * 1.6); ch.y = Math.round((+ch.y||WORLD.SAFE.y) * 1.6); ch.worldVer = 3; }
  else if (legacyWorld){ ch.x = WORLD.SAFE.x; ch.y = WORLD.SAFE.y; ch.worldVer = 3; }
  else { ch.x = Math.max(24,Math.min(WORLD.W-24,+ch.x||WORLD.SAFE.x));
         ch.y = Math.max(24,Math.min(WORLD.H-24,+ch.y||WORLD.SAFE.y)); }

  ch.event = ch.event && typeof ch.event === "object" ? ch.event : {};
  ch.event.coins = Math.max(0, ch.event.coins|0);
  ch.event.totalEarned = Math.max(0, ch.event.totalEarned|0);
  ch.event.progress = ch.event.progress && typeof ch.event.progress === "object" ? ch.event.progress : {};
  ch.event.dailyProgress = ch.event.dailyProgress && typeof ch.event.dailyProgress === "object"
    ? ch.event.dailyProgress : {};
  for (const t of EVENT_TASKS){
    const bag = t.scope === "daily" ? ch.event.dailyProgress : ch.event.progress;
    bag[t.id] = Math.max(0, Math.min(t.need, bag[t.id]|0));
  }
  ch.event.claimed = (Array.isArray(ch.event.claimed) ? ch.event.claimed : [])
    .filter(id=>EVENT_TASKS.some(t=>t.scope==="total"&&t.id===id));
  ch.event.dailyClaimed = (Array.isArray(ch.event.dailyClaimed) ? ch.event.dailyClaimed : [])
    .filter(id=>EVENT_TASKS.some(t=>t.scope==="daily"&&t.id===id));
  if (typeof ch.event.dailyDate !== "string") ch.event.dailyDate = "";
  if (typeof ch.event.loginDate !== "string") ch.event.loginDate = "";
  ch.event.exchanged = (Array.isArray(ch.event.exchanged) ? ch.event.exchanged : [])
    .filter(id=>EVENT_SHOP.some(x=>x.id===id&&x.unique));
  ch.event.fireworks = Math.max(0, ch.event.fireworks|0);
  ch.event.fireworkCdAt = Math.max(0, +ch.event.fireworkCdAt || 0);
  // PvP 競技場 migration（v3.0）：段位/戰績/賽季/每週結算欄位自動補齊
  ch.pvp = ch.pvp && typeof ch.pvp === "object" ? ch.pvp : {};
  { const pv = ch.pvp;
    pv.rating = Math.max(0, Math.min(3000, Math.round(+pv.rating || 1000)));
    for (const k of ["wins","losses","draws","streak","bestStreak","seasonWins","seasonLosses","weekMatches"])
      pv[k] = Math.max(0, pv[k]|0);
    if (typeof pv.season !== "string") pv.season = "";
    if (typeof pv.weekKey !== "string") pv.weekKey = "";
    pv.weeklyClaimed = !!pv.weeklyClaimed;
    pv.history = (Array.isArray(pv.history) ? pv.history : []).slice(0,20)
      .filter(h => h && typeof h === "object")
      .map(h => ({ t:+h.t||0, opponent:String(h.opponent||"?").slice(0,24),
        result:["win","lose","draw"].includes(h.result) ? h.result : "draw",
        delta:Math.round(+h.delta||0), rating:Math.round(+h.rating||pv.rating),
        reason:String(h.reason||"").slice(0,24), npc:!!h.npc }));
    pv.recent = pv.recent && typeof pv.recent === "object" ? pv.recent : {};
    for (const [k,v] of Object.entries(pv.recent))
      if (!v || typeof v !== "object" || Date.now()-(+v.lastAt||0) > 86400000) delete pv.recent[k];
      else pv.recent[k] = { count:Math.max(0,v.count|0), lastAt:+v.lastAt||0 };
    if (pv.lastResult && typeof pv.lastResult !== "object") pv.lastResult = null;
    // 賽季（台灣自然月）：換季積分向 1000 回歸一半（部分保留），賽季戰績歸零
    const season = seasonKeyOf();
    if (!pv.season) pv.season = season;
    else if (pv.season !== season){
      pv.rating = Math.round(1000 + (pv.rating-1000)*0.5);
      pv.season = season; pv.seasonWins = 0; pv.seasonLosses = 0; pv.streak = 0;
    }
    // 每週結算（台灣週一）：新週重置本週場次與領取狀態
    const wk = weekKeyOf();
    if (pv.weekKey !== wk){ pv.weekKey = wk; pv.weekMatches = 0; pv.weeklyClaimed = false; }
  }
  ch.skillCd = Array.isArray(ch.skillCd) && ch.skillCd.length === 5 ? ch.skillCd : [0,0,0,0,0];
  ch.buffUntil ??= 0; ch.buffKind ??= "";
  delete ch.s1Cd; delete ch.s2Cd;
  return ch;
}
function migrateGuild(g){
  g.level ??= 1; g.contrib ??= 0; g.members ??= []; g.taxClaimedAt ??= 0;
  g.questDate ??= ""; g.questKills ??= 0; // v8.76 公會每日任務
  return g;
}
// v8.76 公會每日任務：全盟共同擊殺目標，達成後成員各領獎＋個人貢獻點
export const guildQuestTarget = g => 100 + g.level * 50;
export function ensureGuildQuest(g){
  migrateGuild(g);
  if (g.questDate !== todayStr()){ g.questDate = todayStr(); g.questKills = 0; }
  return g;
}
export const GUILD_SHOP = [
  {id:"potion",name:"藥水 x20",icon:"🧪",cost:50,reward:{potions:20}},
  {id:"scroll",name:"傳送卷軸 x10",icon:"📜",cost:80,reward:{scrolls:10}},
  {id:"seal",name:"印章 x10",icon:"🔖",cost:120,reward:{seal:10}},
  {id:"diamond",name:"鑽石 x10",icon:"💎",cost:200,reward:{diamond:10}},
  {id:"gear",name:"血盟裝備（紫裝保底）",icon:"🛡️",cost:400,reward:{gear:true}},
];
for (const ch of Object.values(state.characters)) migrateChar(ch);
for (const g of Object.values(state.guilds)) migrateGuild(g);
for (const l of state.market) if (l.item && !l.item.kind) migrateItem(l.item);

// ---------- 帳號 ----------
export const __state = state; // 測試注入用
// v3.4 登入持久化：HMAC 簽章 session token，伺服器重啟/重新部署後仍有效（30 天）。
// 金鑰優先 SESSION_SECRET；未設定時由 DATABASE_URL 衍生（Render 上跨重啟穩定、
// 不外露），再退 ADMIN_TOKEN；都沒有才隨機（本機開發，重啟即失效）。
// 封號/GM 踢下線時 sessionEpoch+1，舊 token 全面撤銷。
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;
const sessionSecret = process.env.SESSION_SECRET
  || (process.env.DATABASE_URL
    ? crypto.createHash("sha256").update("aetheria-session:" + process.env.DATABASE_URL).digest("hex")
    : process.env.ADMIN_TOKEN || crypto.randomBytes(32).toString("hex"));
const b64url = buf => Buffer.from(buf).toString("base64url");
export function signSession(username, now = Date.now()){
  const acc = state.accounts[username] || {};
  const payload = b64url(JSON.stringify(
    { u:username, exp:now + SESSION_TTL_MS, ep:acc.sessionEpoch || 0 }));
  const sig = crypto.createHmac("sha256", sessionSecret).update(payload).digest("base64url");
  return `v1.${payload}.${sig}`;
}
export function verifySession(token, now = Date.now()){
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  const expect = crypto.createHmac("sha256", sessionSecret).update(parts[1]).digest();
  let given; try { given = Buffer.from(parts[2], "base64url"); } catch { return null; }
  if (given.length !== expect.length || !crypto.timingSafeEqual(given, expect)) return null;
  let data; try { data = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")); }
  catch { return null; }
  const acc = state.accounts[data.u];
  if (!acc || !data.exp || data.exp < now) return null;
  if ((data.ep || 0) !== (acc.sessionEpoch || 0)) return null; // 已被封號/踢下線撤銷
  return data.u;
}
function revokeSessions(username){
  const acc = state.accounts[username];
  if (acc) acc.sessionEpoch = (acc.sessionEpoch || 0) + 1;
}
function hashPw(pw, salt = crypto.randomBytes(16).toString("hex")){
  return { salt, hash: crypto.scryptSync(pw, salt, 32).toString("hex") };
}
function makeCharacter(username, name, cls){
  const c = CLASSES[cls];
  const ch = migrateChar({ id:uid(), username, name, cls, level:1, exp:0, hp:c.hp, mp:c.mp,
    gold:500, diamond:0, seal:0, potions:10, scrolls:3, cityScrolls:2, x:WORLD.SAFE.x, y:WORLD.SAFE.y, zone:7, weaponPlus:0, armorPlus:0, weaponScroll:2, armorScroll:2, blessScroll:0, protectScroll:0,
    inv:[], codex:{}, kills:0, guildId:null });
  state.characters[username] = ch; save(); return ch;
}
function rollAffix(rar){
  if (rar[0] === "white") return null;
  const type = AFFIX_TYPES[Math.floor(Math.random()*AFFIX_TYPES.length)];
  const base = rar[4];
  return { type, val: type==="crit" ? Math.max(1,Math.round(base/3)) : type==="hp" ? base*8 : base };
}
function makeItem(level, forceRar, forceSlot, rarBoost=0, prefix=""){
  let rar = forceRar || RARITIES[0];
  if (!forceRar){ let r = Math.random();
    if (rarBoost) r = 1 - Math.pow(1-r, 1+rarBoost); // 高階地圖掉落品質提升
    for (const x of RARITIES){ if (r < x[2]){ rar = x; break; } r -= x[2]; } }
  const pool = forceSlot ? GEAR.filter(x=>x[1]===forceSlot) : GEAR;
  const g = pool[Math.floor(Math.random()*pool.length)];
  return { id:uid(), name:prefix+g[0], slot:g[1], icon:g[2], rar:rar[0], rarName:rar[1],
    affix:rollAffix(rar), price:Math.floor((20+level*8)*rar[3]*(prefix?1.5:1)), weight:rar[0]==="white"?2:3 };
}
const affixSum = (ch,type) => Object.values(ch.equipped).filter(Boolean)
  .reduce((a,it) => a + (it.affix && it.affix.type===type ? it.affix.val : 0), 0);
const gearBonus = (ch,slot) => { const it = ch.equipped[slot]; if (!it) return 0;
  const rar = RARITIES.find(r=>r[0]===it.rar) || RARITIES[0];
  return rar[4] + (slot==="weapon" ? (ch.weaponPlus||0)*4 : slot==="armor" ? (ch.armorPlus||0)*3 : 0); }; // v8.76 防具強化
const guildOf = ch => ch.guildId ? state.guilds[ch.guildId] : null;
const guildBuff = ch => { const g = guildOf(ch); return g ? 1 + Math.min(0.15, g.level*0.02) : 1; };
const collectionBuff = ch => 1 + Math.min(0.10, Object.keys(ch.cards||{}).length*0.005)
  + (ch.guardianEquipped ? (GUARDIANS.find(g=>g[0]===ch.guardianEquipped)?.[3]||0)
     * (1+((ch.guardians[ch.guardianEquipped]||1)-1)*0.3)/100 : 0);
// v5.2 裝備套裝：同稀有度 3 件 +8% 攻擊；星淵套 2 件 +5%、3 件 +12% 攻擊與 +10% 生命
export function gearSetInfo(ch){
  const items = Object.values(ch.equipped||{}).filter(Boolean);
  const riftCount = items.filter(i=>String(i.name||"").startsWith("星淵")).length;
  const rars = items.map(i=>i.rar);
  const sameRar = rars.length===3 && new Set(rars).size===1;
  return { riftCount, sameRar,
    atkMul: riftCount>=3 ? 1.12 : riftCount===2 ? 1.05 : sameRar ? 1.08 : 1,
    hpMul: riftCount>=3 ? 1.10 : 1,
    label: riftCount>=3 ? "🌌 星淵套裝（3/3）：攻擊 +12%、生命 +10%"
      : riftCount===2 ? "🌌 星淵套裝（2/3）：攻擊 +5%（湊滿 3 件再 +生命）"
      : sameRar ? "✨ 同稀有度套裝（3/3）：攻擊 +8%"
      : riftCount===1 ? "🌌 星淵套裝（1/3）：湊 2 件啟動攻擊 +5%" : "" };
}
const setBonus = ch => gearSetInfo(ch).atkMul;
export const gearFxOf = ch => { const g=gearSetInfo(ch);
  return { rift:g.riftCount, sameRar:g.sameRar, paragon:ch.paragon||0 }; }; // v8.76 裝備外觀
export const paragonMul = ch => 1 + Math.min(100, ch.paragon||0) * 0.002;
// v8.76 職業覺醒：Lv60 選路線（100,000 金＋20 裂隙碎片），攻擊/生命加成＋大招強化
export const AWAKENINGS = {
  knight:[{id:"paladin",name:"聖騎士",icon:"🛡️",atk:1.08,hp:1.15,desc:"攻擊 +8%、生命 +15%"},
          {id:"darkknight",name:"暗黑騎士",icon:"🗡️",atk:1.18,hp:1.05,desc:"攻擊 +18%、生命 +5%"}],
  ranger:[{id:"sharpshooter",name:"神射手",icon:"🏹",atk:1.18,hp:1.05,desc:"攻擊 +18%、生命 +5%"},
          {id:"shadowdancer",name:"影舞者",icon:"🌑",atk:1.12,hp:1.10,desc:"攻擊 +12%、生命 +10%"}],
  warlock:[{id:"archmage",name:"大法師",icon:"🔮",atk:1.20,hp:1.03,desc:"攻擊 +20%、生命 +3%"},
           {id:"necromancer",name:"死靈法師",icon:"💀",atk:1.12,hp:1.12,desc:"攻擊 +12%、生命 +12%"}],
  monarch:[{id:"emperor",name:"皇帝",icon:"👑",atk:1.15,hp:1.10,desc:"攻擊 +15%、生命 +10%"},
           {id:"overlord",name:"霸主",icon:"⚔️",atk:1.22,hp:1.03,desc:"攻擊 +22%、生命 +3%"}],
};
export const awakeningOf = ch => (AWAKENINGS[ch.cls]||[]).find(a => a.id === ch.awakening) || null;
export const awakenAtkMul = ch => awakeningOf(ch)?.atk || 1;
export const awakenHpMul = ch => awakeningOf(ch)?.hp || 1;
const maxHp = ch => Math.floor((CLASSES[ch.cls].hp + (ch.level-1)*28 + affixSum(ch,"hp")) * petMul(ch,"hp") * paragonMul(ch) * gearSetInfo(ch).hpMul * awakenHpMul(ch));
const maxMp = ch => CLASSES[ch.cls].mp + (ch.level-1)*9;
const foodBuffOf = ch => (ch.foodBuff && Date.now() < ch.foodBuff.until) ? ch.foodBuff : null;
const homeBuffOf = ch => (ch.homeBuff && Date.now() < ch.homeBuff.until) ? ch.homeBuff : null;
const activePetOf = ch => (ch.pets||[]).find(p=>p.id===ch.petActive) || null;
function petBonusOf(ch){ const p = activePetOf(ch); if (!p) return null;
  const sp = PET_SPECIES.find(x=>x.id===p.kind); if (!sp) return null;
  return { kind:sp.bonus, pct:petBonusPct(p.kind, p.lv, p.stage), pet:p, species:sp }; }
const petMul = (ch,kind) => { const b = petBonusOf(ch);
  return b && b.kind===kind ? 1 + b.pct/100 : 1; };
const comfortOf = ch => (ch.home?.furniture||[]).filter(f=>f.x!=null)
  .reduce((a,f)=>a+(FURNITURE.find(x=>x.id===f.fid)?.comfort||0),0);
const atkOf = ch => { const fb = foodBuffOf(ch);
  return Math.floor((CLASSES[ch.cls].atk + ch.level*2.6 + gearBonus(ch,"weapon")
  + Math.floor(gearBonus(ch,"accessory")/2)) * guildBuff(ch) * collectionBuff(ch) * setBonus(ch)
  * (fb && fb.kind === "atk" ? 1 + fb.pct/100 : 1) * petMul(ch,"atk") * paragonMul(ch) * awakenAtkMul(ch)) + affixSum(ch,"atk"); };
const defOf = ch => Math.floor((CLASSES[ch.cls].def + Math.floor(ch.level*0.8) + gearBonus(ch,"armor")
  + affixSum(ch,"def")) * (ch.buffKind==="def" && Date.now()<ch.buffUntil ? 1.5 : 1) * petMul(ch,"def"));
export const titleUnlocked = (ch,id) => { const t=TITLES.find(x=>x.id===id);
  return !!t && t.test(ch, state); };
export const titleNameOf = ch => titleUnlocked(ch,ch.title)
  ? TITLES.find(x=>x.id===ch.title).name : "";
export const paletteColorOf = ch => PALETTES.find(p=>p.id===ch.palette)?.color || null;
// 同步瘦身：AOI 半徑外的野外怪物只送小地圖圓點需要的 id/x/y（BOSS 例外，永遠完整送）。
// 半徑必須大於畫面可視世界距離：等角投影 SCALE 0.62、含 170px 邊距時角落約 1303，
// 太小會讓「只有圓點資料的怪」出現在畫面內被當完整怪繪製。1400 涵蓋可視範圍與索敵上限 900。
export const SYNC_AOI_R = 1400;
// 怪物同步 payload：false/0/null 的預設欄位一律省略（舊前端以 truthiness 判斷，相容）。
// far=true 時只回小地圖圓點欄位（僅 proto>=2 的前端會收到，見 tick 狀態同步）。
export function monsterPayload(m, now, far = false, dynamicOnly = false){
  const x = Math.round(m.x), y = Math.round(m.y);
  if (far) return { id:m.id, x, y };
  // dynamicOnly：靜態欄位（name/level/icon/max/temper/region/boss 旗標）已送過，
  // 只送會變的欄位，前端以 id 合併上一份（proto>=2 專用）。
  const o = dynamicOnly
    ? { id:m.id, state:m.state || "patrol", face:m.face || 1,
        x, y, hp:Math.max(0, Math.floor(m.hp)) }
    : { id:m.id, name:m.name, level:m.level, icon:m.icon,
        temper:m.temper || "aggro", state:m.state || "patrol", face:m.face || 1,
        x, y, hp:Math.max(0, Math.floor(m.hp)), max:m.max };
  if (!dynamicOnly && m.boss) o.boss = true;
  if (!dynamicOnly && m.worldBoss) o.worldBoss = true;
  if (!dynamicOnly && m.tower) o.tower = true;
  if (!dynamicOnly && m.region) o.region = m.region;
  if (m.moving) o.moving = true;
  if (m.alertUntil && m.alertUntil > now) o.alert = true;
  if (m.flashUntil) o.flashUntil = m.flashUntil;
  if (m.stunUntil) o.stunUntil = m.stunUntil;
  if (m.atkAt && now - m.atkAt < 1000) o.atkAt = m.atkAt; // 前端只用 260ms 內的揮擊動畫
  return o;
}
const pubChar = ch => ({ id:ch.id, name:ch.name, cls:ch.cls, level:ch.level, hp:Math.floor(ch.hp),
  maxHp:maxHp(ch), mp:Math.floor(ch.mp), maxMp:maxMp(ch), exp:ch.exp, expNeed:expNeed(ch.level),
  gold:ch.gold, diamond:ch.diamond, seal:ch.seal, potions:ch.potions, scrolls:ch.scrolls,
  autoPotionPct:ch.autoPotionPct||0, pkMode:!!ch.pkMode,
  x:Math.round(ch.x), y:Math.round(ch.y), zone:ch.zone, weaponPlus:ch.weaponPlus, mount:ch.mount||null, riding:!!ch.riding,
  weaponRar:ch.equipped.weapon?.rar || null, costume:ch.costume||null, hair:ch.hair||null,
  transformed:!!(ch.transformUntil&&ch.transformUntil>Date.now()), guildId:ch.guildId,
  guildName:guildOf(ch)?.name || null, atk:atkOf(ch), def:defOf(ch),
  title:titleNameOf(ch), palette:ch.palette, paletteColor:paletteColorOf(ch), gearFx:gearFxOf(ch),
  pet:(()=>{ const p=activePetOf(ch); return p ? { kind:p.kind, name:p.name, lv:p.lv, stage:p.stage||0 } : null; })() });
// 同步瘦身：其他玩家只送畫面需要的欄位（貨幣/經驗/藥水/攻防不外送，也少一點資訊洩漏）。
// 自己仍送完整 pubChar（HUD 用）；僅 proto>=2 前端啟用，舊前端維持全量。
const pubCharOther = ch => ({ id:ch.id, name:ch.name, cls:ch.cls, level:ch.level,
  hp:Math.floor(ch.hp), maxHp:maxHp(ch),
  x:Math.round(ch.x), y:Math.round(ch.y), zone:ch.zone, weaponPlus:ch.weaponPlus,
  weaponRar:ch.equipped.weapon?.rar || null,
  guildName:guildOf(ch)?.name || null,
  title:titleNameOf(ch), palette:ch.palette, paletteColor:paletteColorOf(ch), gearFx:gearFxOf(ch),
  pet:(()=>{ const p=activePetOf(ch); return p ? { kind:p.kind, name:p.name, lv:p.lv, stage:p.stage||0 } : null; })() });
function ensureDaily(ch){
  const t = todayStr();
  if (ch.dailyDate !== t){ ch.dailyDate = t; ch.dailyKills = 0; ch.dailyCommissions = 0; ch.dailyLife = 0; ch.dailyClaimed = []; }
}
// v8.76 寶藏獵人：每日藏寶圖 3 張，挖寶獎勵隨等級成長
function ensureTreasure(ch){
  if (typeof ch.treasureMaps !== "number") ch.treasureMaps = 0;
  if (typeof ch.treasureDigs !== "number") ch.treasureDigs = 0;
  if (typeof ch.treasureTotal !== "number") ch.treasureTotal = 0;
  if (typeof ch.treasureBest !== "number") ch.treasureBest = 0;
  if (typeof ch.treasureChestKills !== "number") ch.treasureChestKills = 0;
  if (typeof ch.treasureDate !== "string") ch.treasureDate = "";
}
function treasureLeaderboard(){
  return Object.values(state.characters)
    .filter(c => (c.treasureTotal||0) > 0)
    .sort((a,b) => (b.treasureTotal||0) - (a.treasureTotal||0))
    .slice(0,10)
    .map(c => ({ name:c.name, level:c.level, total:c.treasureTotal||0, digs:c.treasureDigs||0 }));
}
function ensureWeekly(ch){
  const k = weekKeyOf();
  if (ch.weeklyKey !== k){ ch.weeklyKey = k; ch.weeklyKills = 0; ch.weeklyDungeon = 0;
    ch.weeklyCommissions = 0; ch.weeklyEnhance = 0; ch.weeklyMarket = 0; ch.weeklyClaimed = []; }
}
function ensurePass(ch){
  const k = seasonKeyOf();
  if (ch.passSeason !== k){ ch.passSeason = k; ch.passExp = 0; ch.passClaimed = []; ch.passPremiumClaimed = []; }
}
const passTierOf = ch => PASS_TIERS.filter(t => ch.passExp >= t.exp).length;
function grantPassExp(ch, n){ ensurePass(ch); ch.passExp += n; }
function grantReward(ch, r){
  if (r.gold){ ch.gold += r.gold; ledger(ch.id,"gold",r.gold,"reward"); }
  if (r.diamond){ ch.diamond += r.diamond; ledger(ch.id,"diamond",r.diamond,"reward"); }
  if (r.seal){ ch.seal += r.seal; ledger(ch.id,"seal",r.seal,"reward"); }

  if (r.potions) ch.potions += r.potions;
}
// ---------- 節慶活動執行期（可注入時鐘，供跨年倒數測試）----------
let eventClockOverride = null;
export const eventNow = () => eventClockOverride ?? Date.now();
export function eventPhase(now = eventNow()){
  const ev = state.event;
  if (!ev.enabled) return "disabled";
  if (now < ev.startAt) return now >= ev.startAt - EVENT_DEF.warmupDays*86400000 ? "warmup" : "scheduled";
  if (now <= ev.endAt) return "active";
  if (now <= ev.endAt + EVENT_DEF.graceDays*86400000) return "grace";
  return "ended";
}
export const eventActive = (now = eventNow()) => eventPhase(now) === "active";
export const eventWarmup = (now = eventNow()) => eventPhase(now) === "warmup";
function ensureEventDaily(ch, now = eventNow()){
  const d = taipeiDateStr(now);
  if (ch.event.dailyDate !== d){
    ch.event.dailyDate = d; ch.event.dailyProgress = {}; ch.event.dailyClaimed = [];
    for (const t of [...EVENT_TASKS, ...WARMUP_TASKS]) if (t.scope === "daily") ch.event.dailyProgress[t.id] = 0;
  }
}
function grantEventCoins(ch, n, reason){
  if (!(n > 0)) return;
  ch.event.coins += n; ch.event.totalEarned += n;
  ledger(ch.id, "spark", n, "event:"+reason);
}
function addEventProgress(ch, kind, n = 1, client = null){
  if (!ch || !(eventActive() || eventWarmup())) return;
  migrateChar(ch); ensureEventDaily(ch);
  for (const t of eventWarmup() ? WARMUP_TASKS : EVENT_TASKS){
    if (t.kind !== kind) continue;
    const bag = t.scope === "daily" ? ch.event.dailyProgress : ch.event.progress;
    const claimed = t.scope === "daily" ? ch.event.dailyClaimed : ch.event.claimed;
    const before = bag[t.id] || 0;
    bag[t.id] = Math.min(t.need, before + n);
    if (before < t.need && bag[t.id] >= t.need && !claimed.includes(t.id))
      eventTo(client, "event", `🎆 活動任務完成：${t.name}（可領 ${t.coins} 星火幣）`);
  }
}
function eventTaskRows(ch, now = eventNow()){
  ensureEventDaily(ch, now);
  const list = eventPhase(now) === "warmup" ? WARMUP_TASKS : EVENT_TASKS;
  return list.map(t => {
    const progress = (t.scope === "daily" ? ch.event.dailyProgress : ch.event.progress)[t.id] || 0;
    const claimed = (t.scope === "daily" ? ch.event.dailyClaimed : ch.event.claimed).includes(t.id);
    return { ...t, progress, claimed,
      ready:(eventActive(now)||eventWarmup(now)) && progress >= t.need && !claimed };
  });
}
function eventPayload(ch, now = eventNow()){
  migrateChar(ch);
  const phase = eventPhase(now), tasks = eventTaskRows(ch, now);
  const loginReady = (phase === "active" || phase === "warmup") && ch.event.loginDate !== taipeiDateStr(now);
  return { id:EVENT_DEF.id, name:EVENT_DEF.name, icon:EVENT_DEF.icon,
    currency:EVENT_DEF.currency, currencyIcon:EVENT_DEF.currencyIcon,
    enabled:state.event.enabled, phase, active:phase === "active",
    startAt:state.event.startAt, endAt:state.event.endAt,
    graceUntil:state.event.endAt + EVENT_DEF.graceDays*86400000,
    newYearAt:EVENT_DEF.newYearAt, serverNow:now,
    coins:ch.event.coins, totalEarned:ch.event.totalEarned, fireworks:ch.event.fireworks,
    loginReady, loginReward:EVENT_DEF.loginReward,
    readyCount:tasks.filter(t=>t.ready).length + (loginReady ? 1 : 0), tasks,
    leaderboard:Object.values(state.characters).map(c=>({name:c.name,total:c.event?.totalEarned||0}))
      .sort((a,b)=>b.total-a.total).slice(0,10), // v8.76 活動排行榜
    shop:EVENT_SHOP.map(item => ({ ...item,
      owned:!!item.unique && ch.event.exchanged.includes(item.id),
      affordable:ch.event.coins >= item.cost })) };
}
function eventSummary(now = eventNow()){
  const phase = eventPhase(now);
  return { id:EVENT_DEF.id, name:EVENT_DEF.name, phase, active:phase === "active",
    startAt:state.event.startAt, endAt:state.event.endAt, serverNow:now };
}
export function eventTick(now = eventNow()){
  const ev = state.event, phase = eventPhase(now);
  if (ev.phaseSeen !== phase){
    const prev = ev.phaseSeen; ev.phaseSeen = phase;
    if (phase === "active" && prev)
      broadcast({ type:"event", kind:"festival",
        text:`🎆【${EVENT_DEF.name}】活動開始！完成活動任務收集星火幣，兌換限定稱號/色票/家具` });
    if ((phase === "grace" || phase === "ended") && prev === "active")
      broadcast({ type:"event", kind:"festival",
        text:`🎆【${EVENT_DEF.name}】活動任務已結束，星火幣兌換寬限 ${EVENT_DEF.graceDays} 天` });
    save();
  }
  if (!ev.enabled) return;
  const leftMs = EVENT_DEF.newYearAt - now;
  if (phase === "active" && leftMs > 0 && leftMs <= 60000){
    const sec = Math.ceil(leftMs/1000);
    if ([60,30,10,5,4,3,2,1].includes(sec) && !ev.countdownFired.includes(sec)){
      ev.countdownFired.push(sec);
      broadcast({ type:"event", kind:"countdown", seconds:sec, text:`🎆 蒼穹跨年倒數 ${sec} 秒！` });
      save();
    }
  }
  if (!ev.newYearGiftFired && now >= EVENT_DEF.newYearAt &&
      now <= ev.endAt + EVENT_DEF.graceDays*86400000 && phase !== "scheduled"){
    ev.newYearGiftFired = true;
    let count = 0;
    for (const ch of Object.values(state.characters)){
      migrateChar(ch);
      grantEventCoins(ch, EVENT_DEF.newYearGift.coins, "newyear-gift");
      ch.diamond += EVENT_DEF.newYearGift.diamond;
      ledger(ch.id, "diamond", EVENT_DEF.newYearGift.diamond, "event:newyear-gift");
      count++;
    }
    broadcast({ type:"event", kind:"firework", allMaps:true, x:WORLD.SAFE.x, y:WORLD.SAFE.y, zone:-1,
      text:`🎆🎉 新年快樂！蒼穹跨年祭煙火綻放，全服禮包已發放：+${EVENT_DEF.newYearGift.coins} 星火幣、+${EVENT_DEF.newYearGift.diamond} 鑽石（${count} 位角色）` });
    save();
  }
}
export const __event = { setClock:t => { eventClockOverride = t; },
  clearClock:() => { eventClockOverride = null; }, tick:eventTick, phase:eventPhase };


// ---------- 生活系統執行期（釣魚判定/採集冷卻全在伺服器，防作弊）----------
const gatherReadyAt = new Map();   // nodeId -> 可再採集時間（全服共享）
const fishSessions = new Map();    // username -> {nodeId, biteAt, windowMs, zone}
export const __life = { gatherReadyAt, fishSessions }; // 測試注入用
function gainLifeExp(ch, skill, n, client){
  const sk = ch.life[skill]; if (!sk || sk.lv >= LIFE_MAX_LV) return;
  sk.exp += n;
  while (sk.lv < LIFE_MAX_LV && sk.exp >= lifeExpNeed(sk.lv)){
    sk.exp -= lifeExpNeed(sk.lv); sk.lv++;
    eventTo(client, "life", `${LIFE_SKILLS[skill].icon} ${LIFE_SKILLS[skill].name}熟練度升級！Lv.${sk.lv}`);
  }
  if (sk.lv >= LIFE_MAX_LV) sk.exp = 0;
}
function lifeItem(kind, name, icon, price, tier, rar="white", extra={}){
  const rarName = {white:"白",green:"綠",blue:"藍",purple:"紫",red:"紅"}[rar] || "白";
  return { id:uid(), kind, name, icon, price, tier, rar, rarName, slot:"life", weight:1, ...extra };
}
// 釣魚產出：稀有/傳說機率隨釣魚等級提升（傳說上限 8%）
function rollFish(zone, fishLv, now = Date.now()){
  const table = FISH[zone];
  const wb = Weather.bonusesAt(now, ZONES[zone].id); // v3.2 雨天釣魚稀有率提升
  const legendRate = Math.min(0.14, (0.03 + fishLv*0.0025) * wb.fishLegendMul);
  const rareRate = Math.min(0.52, (0.22 + fishLv*0.008) * wb.fishRareMul);
  const r = Math.random();
  const idx = r < legendRate ? 2 : r < legendRate + rareRate ? 1 : 0;
  const [name, icon, price] = table[idx];
  return lifeItem("fish", name, icon, price, zone, idx===2?"purple":idx===1?"blue":"white");
}
function rollGather(kind, zone, gatherLv, now = Date.now()){
  const g = GATHER_ITEMS[kind];
  const count = 1 + (Math.random() < 0.55 + gatherLv*0.01 ? 1 : 0)
                  + (Math.random() < 0.15 + gatherLv*0.008 ? 1 : 0)
                  + (Math.random() < Weather.bonusesAt(now, ZONES[zone].id).gatherExtraChance ? 1 : 0); // v3.2 雪天採集加成
  return { count, item:() => lifeItem(kind, `${GATHER_ZONE_NAME[zone]}${g.name}`, g.icon,
    g.prices[zone], zone, zone>=3?"blue":zone>=1?"green":"white") };
}
const lifeNodeOf = (zone, nodeId) => (LIFE_NODES[zone]||[]).find(n => n.id === nodeId);
const nearNode = (ch, node) => Math.hypot(ch.x-node.x, ch.y-node.y) <= 120;
function lifeNodesPayload(zone){
  const now = Date.now();
  return (LIFE_NODES[zone]||[]).map(n => ({ ...n, icon:NODE_ICON[n.kind],
    readyIn: n.kind === "fish" ? 0 : Math.max(0, Math.ceil(((gatherReadyAt.get(n.id)||0)-now)/1000)) }));
}
function recipeEligible(ch, need){
  return ch.lifeInv.filter(i => i.kind === need.kind && (i.tier|0) >= (need.minTier|0));
}
function lifePayload(ch){
  return { skills:Object.entries(LIFE_SKILLS).map(([id,sk]) => ({ id, ...sk,
      lv:ch.life[id].lv, exp:ch.life[id].exp,
      expNeed:ch.life[id].lv >= LIFE_MAX_LV ? null : lifeExpNeed(ch.life[id].lv) })),
    recipes:RECIPES.map(r => ({ ...r, rate:cookRate(ch.life.cook.lv, r),
      unlocked:ch.life.cook.lv >= r.cookLv,
      needs:r.needs.map(n => ({ ...n, have:recipeEligible(ch,n).length,
        label:n.kind==="fish" ? "魚" : GATHER_ITEMS[n.kind].name })) })),
    nodes:lifeNodesPayload(ch.zone),
    foodBuff:foodBuffOf(ch) ? { ...ch.foodBuff,
      leftSec:Math.max(0, Math.ceil((ch.foodBuff.until-Date.now())/1000)) } : null };
}
// ---------- 世界模擬（分區 / 副本實例 / 攻城實例 / 世界BOSS）----------
const clients = new Set(); // {socket, username, char, move, scope, msgAt, chatAt}
let monSeq = 0;
const fieldMonsters = ZONES.map(() => []);       // 每地圖怪物
const dungeons = new Map();
export const __dungeons = dungeons; // 測試檢視副本實例用                      // instanceId -> {id,leader,partyId,floor,monsters,members:Set,rewarded:Set}
let siege = null;                                // {guildId, phase, monsters, crown, holdUntil, endsAt, waveAt, participants:Set}
let worldBoss = null;                            // 怪物物件（在試煉平原，全服共享）
const parties = new Map();                       // partyId -> {leader, members:[username]}
const partyOf = new Map();                       // username -> partyId
const partyInvites = new Map();                  // target username -> {from, fromName, partyId}

// ---------- PvP 競技場執行期（v3.0，伺服器權威）----------
const arenaQueue = [];                 // [{username, joinedAt, rating}]
const arenaMatches = new Map();        // id -> match
let arenaSeq = 0;
export const __arena = { queue:arenaQueue, matches:arenaMatches,
  tick:now => arenaTick(now), finish:(m,w,r) => finishArena(m,w,r) };
const arenaClientOf = username => [...clients].find(c => c.username === username);
function arenaGearOf(ch){
  return { weapon:gearBonus(ch,"weapon"), armor:gearBonus(ch,"armor"),
    accessory:gearBonus(ch,"accessory") };
}
function makeArenaFighter(client, side){
  const ch = client.char;
  migrateChar(ch);
  const st = arenaStatsFor({ cls:ch.cls, level:ch.level, gear:arenaGearOf(ch),
    affix:{ atk:affixSum(ch,"atk"), def:affixSum(ch,"def"),
      crit:affixSum(ch,"crit"), hp:affixSum(ch,"hp") } });
  return { id:"p:"+ch.username, username:ch.username, name:ch.name, cls:ch.cls,
    level:ch.level, rating:ch.pvp.rating, npc:false, client,
    x:side===0?300:660, y:300, face:side===0?1:-1, moving:false,
    hp:st.hp, maxHp:st.maxHp, mp:st.maxMp, maxMp:st.maxMp, atk:st.atk, def:st.def,
    crit:st.crit, range:st.range, speed:st.speed, atkCd:0, skillCd:[0,0,0,0,0],
    buffKind:"", buffUntil:0, stunUntil:0, flashUntil:0, potionsLeft:ARENA.potions,
    weaponRar:ch.equipped.weapon?.rar || null, weaponPlus:ch.weaponPlus,
    title:titleNameOf(ch), palette:ch.palette, paletteColor:paletteColorOf(ch), gearFx:gearFxOf(ch) };
}
function makeArenaNpc(opponent){
  const classes = Object.keys(CLASSES);
  const cls = classes[Math.floor(Math.random()*classes.length)];
  const level = Math.max(5, Math.min(60, opponent.level + Math.floor(Math.random()*7)-3));
  const rating = Math.max(700, Math.min(2400,
    opponent.rating + Math.floor(Math.random()*161)-80));
  // NPC 裝備貢獻隨積分成長，但同樣吃屬性壓制上限
  const gearV = Math.max(0, Math.min(50, (rating-800)/22));
  const st = arenaStatsFor({ cls, level,
    gear:{ weapon:gearV, armor:gearV*0.8, accessory:gearV*0.5 },
    affix:{ atk:gearV*0.3, def:gearV*0.25, crit:gearV*0.15, hp:gearV*2.4 } });
  const name = ARENA_NPC_NAMES[Math.floor(Math.random()*ARENA_NPC_NAMES.length)];
  return { id:"npc:"+uid(), username:null, name, cls, level, rating, npc:true, client:null,
    x:660, y:300, face:-1, moving:false, hp:st.hp, maxHp:st.maxHp,
    mp:st.maxMp, maxMp:st.maxMp, atk:st.atk, def:st.def, crit:st.crit,
    range:st.range, speed:st.speed, atkCd:0, skillCd:[0,0,0,0,0], buffKind:"",
    buffUntil:0, stunUntil:0, flashUntil:0, potionsLeft:ARENA.potions,
    weaponRar:rating>=1700?"purple":rating>=1300?"blue":"green", weaponPlus:0,
    title:"競技場守衛", palette:"default", paletteColor:null,
    aiAt:0, aiStrafe:Math.random()<0.5?1:-1 };
}
function arenaMatchOf(client){
  if (!client) return null;
  if (client.arenaId) return arenaMatches.get(client.arenaId) || null;
  if (client.arenaSpectateId) return arenaMatches.get(client.arenaSpectateId) || null;
  return null;
}
function arenaFighterOf(client){
  const m = client?.arenaId ? arenaMatches.get(client.arenaId) : null;
  return m ? m.fighters.find(f => f.username === client.username) || null : null;
}
function arenaAudience(m){
  const out = [];
  for (const f of m.fighters) if (f.client && clients.has(f.client)) out.push(f.client);
  for (const u of m.spectators){ const c = arenaClientOf(u); if (c) out.push(c); }
  return out;
}
function arenaSend(m, obj){ for (const c of arenaAudience(m)) sendTo(c, obj); }
function arenaPubFighter(f){
  return { id:f.id, name:f.name, cls:f.cls, level:f.level, npc:!!f.npc,
    rating:f.rating, rank:arenaRankOf(f.rating).name, rankIcon:arenaRankOf(f.rating).icon,
    hp:Math.max(0,Math.ceil(f.hp)), maxHp:f.maxHp, mp:Math.floor(f.mp), maxMp:f.maxMp,
    x:Math.round(f.x), y:Math.round(f.y), face:f.face, moving:!!f.moving,
    atk:f.atk, def:f.def, potionsLeft:f.potionsLeft, flashUntil:f.flashUntil||0,
    stunUntil:f.stunUntil||0, weaponRar:f.weaponRar, weaponPlus:f.weaponPlus||0,
    title:f.title||"", palette:f.palette, paletteColor:f.paletteColor,
    gold:0, diamond:0, seal:0, potions:f.potionsLeft, scrolls:0, exp:0, expNeed:1,
    zone:0, guildId:null, guildName:null, pet:null };
}
function arenaSummary(m, now=Date.now()){
  if (!m) return null;
  return { id:m.id, phase:m.phase, startedAt:m.startedAt, endsAt:m.endsAt,
    countdownLeft:Math.max(0, Math.ceil((m.fightAt-now)/1000)),
    leftSec:Math.max(0, Math.ceil((m.endsAt-now)/1000)),
    fighters:m.fighters.map(arenaPubFighter), spectators:m.spectators.size,
    winner:m.winnerName || null, reason:m.reason || null };
}
function arenaLeaderboard(){
  const rows = Object.values(state.characters).map(ch => { migrateChar(ch);
    return { name:ch.name, cls:ch.cls, level:ch.level, rating:ch.pvp.rating,
      rank:arenaRankOf(ch.pvp.rating).name, rankIcon:arenaRankOf(ch.pvp.rating).icon,
      wins:ch.pvp.wins, losses:ch.pvp.losses, draws:ch.pvp.draws,
      streak:ch.pvp.streak, username:ch.username }; })
    .sort((a,b)=>b.rating-a.rating || b.wins-a.wins);
  return rows;
}
function arenaPayload(ch){
  migrateChar(ch);
  const client = arenaClientOf(ch.username);
  const match = client ? arenaMatchOf(client) : null;
  const q = arenaQueue.find(x => x.username === ch.username);
  const board = arenaLeaderboard();
  const myIdx = board.findIndex(r => r.username === ch.username);
  const rank = arenaRankOf(ch.pvp.rating);
  return { rating:ch.pvp.rating, rank:rank.name, rankIcon:rank.icon, rankId:rank.id,
    nextRank:rank.next ? { name:rank.next.name, icon:rank.next.icon, need:rank.next.need } : null,
    wins:ch.pvp.wins, losses:ch.pvp.losses, draws:ch.pvp.draws,
    streak:ch.pvp.streak, bestStreak:ch.pvp.bestStreak, season:ch.pvp.season,
    seasonWins:ch.pvp.seasonWins, seasonLosses:ch.pvp.seasonLosses,
    weekMatches:ch.pvp.weekMatches,
    weeklyReward:rank.weekly,
    weeklyClaimable:ch.pvp.weekMatches>0 && !ch.pvp.weeklyClaimed,
    weeklyClaimed:ch.pvp.weeklyClaimed,
    queued:!!q, queueWaitSec:q ? Math.floor((Date.now()-q.joinedAt)/1000) : 0,
    queueSize:arenaQueue.length,
    inMatch:!!(client?.arenaId), spectating:!!(client?.arenaSpectateId),
    match:arenaSummary(match),
    activeMatches:[...arenaMatches.values()].filter(m=>m.phase!=="finished")
      .map(m=>({ id:m.id, phase:m.phase,
        fighters:m.fighters.map(f=>({ name:f.name, cls:f.cls, level:f.level,
          rating:f.rating, rank:arenaRankOf(f.rating).name, npc:!!f.npc,
          hp:Math.max(0,Math.ceil(f.hp)), maxHp:f.maxHp })),
        spectators:m.spectators.size,
        leftSec:Math.max(0,Math.ceil((m.endsAt-Date.now())/1000)) })),
    leaderboard:board.slice(0,50).map(({username,...r})=>r),
    myRank:myIdx>=0 ? myIdx+1 : null,
    history:ch.pvp.history.slice(0,10), lastResult:ch.pvp.lastResult,
    rules:{ durationSec:ARENA.durationMs/1000, potions:ARENA.potions, minLevel:ARENA.minLevel,
      npcAfterSec:ARENA.queueNpcMs/1000 } };
}
function startArenaMatch(clientA, clientB){ // clientB=null 表示 NPC 補位
  const now = Date.now();
  const fa = makeArenaFighter(clientA, 0);
  const fb = clientB ? makeArenaFighter(clientB, 1) : makeArenaNpc(fa);
  const m = { id:"arena"+(++arenaSeq), fighters:[fa,fb], spectators:new Set(),
    phase:"countdown", startedAt:now, fightAt:now+ARENA.countdownMs,
    endsAt:now+ARENA.countdownMs+ARENA.durationMs, finished:false,
    winnerName:null, reason:null, log:[] };
  arenaMatches.set(m.id, m);
  for (const f of m.fighters){
    if (!f.client) continue;
    const ch = f.client.char;
    f.client.arenaReturn = { zone:ch.zone, x:ch.x, y:ch.y, hp:ch.hp, mp:ch.mp };
    f.client.arenaId = m.id; f.client.arenaSpectateId = null;
    f.client.scope = "arena"; f.client.move = { dx:0, dy:0 };
    ch.x = f.x; ch.y = f.y; ch.hp = f.hp; ch.mp = f.mp; ch.skillCd = [0,0,0,0,0];
    eventTo(f.client, "arena",
      `🏟️ 競技場對戰開始！對手【${f===fa?fb.name:fa.name}】${arenaRankOf(f===fa?fb.rating:fa.rating).icon}${arenaRankOf(f===fa?fb.rating:fa.rating).name} ${f===fa?fb.rating:fa.rating} 分，3 秒後開打（限時 3 分鐘、藥水限 ${ARENA.potions} 瓶）`,
      { matchId:m.id });
  }
  broadcast({ type:"event", kind:"arena-announce",
    text:`🏟️ 競技場開打：【${fa.name}】${arenaRankOf(fa.rating).icon}${fa.rating} vs 【${fb.name}】${arenaRankOf(fb.rating).icon}${fb.rating}（競技面板可觀戰）` });
  save();
  return m;
}
function tryArenaMatchmaking(now=Date.now()){
  // 依積分接近配對：等待越久可接受差距越大（250 起、每秒 +40，上限 900）
  for (let i=0;i<arenaQueue.length;i++){
    const a = arenaQueue[i], ca = arenaClientOf(a.username);
    if (!ca){ arenaQueue.splice(i,1); i--; continue; }
    let best = -1, bestDiff = 1e9;
    for (let j=0;j<arenaQueue.length;j++){
      if (j===i) continue;
      const b = arenaQueue[j];
      if (!arenaClientOf(b.username)) continue;
      const diff = Math.abs(a.rating-b.rating);
      const allow = Math.min(900, 250 + Math.floor((now-a.joinedAt)/1000)*40
        + Math.floor((now-b.joinedAt)/1000)*40);
      if (diff <= allow && diff < bestDiff){ best = j; bestDiff = diff; }
    }
    if (best >= 0){
      const b = arenaQueue[best];
      const cb = arenaClientOf(b.username);
      arenaQueue.splice(Math.max(i,best),1); arenaQueue.splice(Math.min(i,best),1);
      startArenaMatch(ca, cb);
      return true;
    }
  }
  // 逾時 NPC 補位，確保隨時可打
  for (let i=0;i<arenaQueue.length;i++){
    const a = arenaQueue[i];
    if (now - a.joinedAt >= ARENA.queueNpcMs){
      const ca = arenaClientOf(a.username);
      arenaQueue.splice(i,1);
      if (ca) startArenaMatch(ca, null);
      return true;
    }
  }
  return false;
}
function arenaRewardFor(rankIdx, outcome, streak){
  if (outcome === "win") return { gold:600+rankIdx*500+Math.min(1000,Math.max(0,streak-1)*200),
    diamond:2+rankIdx*2, seal:2+rankIdx*2 };
  if (outcome === "draw") return { gold:300+rankIdx*200, diamond:1, seal:1 };
  return { gold:150+rankIdx*80, diamond:0, seal:1 };
}
function finishArena(m, winner, reason){
  if (!m || m.finished) return;
  m.finished = true; m.phase = "finished"; m.reason = reason;
  m.winnerName = winner ? winner.name : null;
  const [fa, fb] = m.fighters;
  const now = Date.now();
  const results = new Map();
  for (const f of m.fighters){
    if (f.npc || !f.client) continue;
    const ch = f.client.char, opp = f===fa ? fb : fa;
    migrateChar(ch);
    const outcome = !winner ? "draw" : winner===f ? "win" : "lose";
    const score = outcome==="win" ? 1 : outcome==="draw" ? 0.5 : 0;
    const matches = ch.pvp.wins + ch.pvp.losses + ch.pvp.draws;
    const oppKey = opp.npc ? "npc" : opp.username;
    const recent = ch.pvp.recent[oppKey];
    const repeat = recent && now-recent.lastAt < 3600000 ? recent.count : 0;
    const before = ch.pvp.rating;
    const delta = eloDelta(before, opp.rating, score,
      { matches, repeat, npc:opp.npc });
    ch.pvp.rating = Math.max(0, Math.min(3000, before+delta));
    if (outcome==="win"){ ch.pvp.wins++; ch.pvp.seasonWins++;
      ch.pvp.streak++; ch.pvp.bestStreak = Math.max(ch.pvp.bestStreak, ch.pvp.streak); }
    else if (outcome==="lose"){ ch.pvp.losses++; ch.pvp.seasonLosses++; ch.pvp.streak = 0; }
    else ch.pvp.streak = 0;
    if (outcome==="draw") ch.pvp.draws++;
    ch.pvp.weekMatches++;
    ch.pvp.recent[oppKey] = { count:repeat+1, lastAt:now };
    const rank = arenaRankOf(ch.pvp.rating);
    const reward = arenaRewardFor(rank.index, outcome, ch.pvp.streak);
    grantReward(ch, reward);
    const result = { t:now, opponent:opp.name, opponentCls:opp.cls,
      opponentRating:opp.rating, npc:!!opp.npc, outcome, reason,
      delta, ratingBefore:before, rating:ch.pvp.rating,
      rank:rank.name, rankIcon:rank.icon, reward, streak:ch.pvp.streak,
      hpPct:Math.round(f.hp/f.maxHp*100), oppHpPct:Math.round(opp.hp/opp.maxHp*100) };
    ch.pvp.lastResult = result;
    ch.pvp.history.unshift({ t:now, opponent:opp.name, result:outcome==="win"?"win":outcome==="lose"?"lose":"draw",
      delta, rating:ch.pvp.rating, reason, npc:!!opp.npc });
    ch.pvp.history = ch.pvp.history.slice(0,20);
    results.set(f.username, result);
  }
  const text = winner
    ? `🏆 競技場【${winner.name}】獲勝！（${reason}）${fa.name} ${Math.ceil(fa.hp)}/${fa.maxHp} vs ${fb.name} ${Math.ceil(fb.hp)}/${fb.maxHp}`
    : `🤝 競技場平手（${reason}）${fa.name} ${Math.ceil(fa.hp)}/${fa.maxHp} vs ${fb.name} ${Math.ceil(fb.hp)}/${fb.maxHp}`;
  for (const c of arenaAudience(m)){
    const r = results.get(c.username);
    sendTo(c, { type:"event", kind:"arena-result", text:text + (r
      ? `｜積分 ${r.delta>=0?"+":""}${r.delta} → ${r.rating}（${r.rankIcon}${r.rank}）獎勵 ${r.reward.gold}金${r.reward.diamond?`/${r.reward.diamond}鑽`:""}/${r.reward.seal}印章${r.streak>=2?`｜${r.streak} 連勝🔥`:""}`
      : ""), result:r || null, matchId:m.id });
  }
  broadcast({ type:"event", kind:"arena-announce", text });
  // 還原參賽者與觀眾位置/狀態（血魔回復至進場前，不扣死亡懲罰）
  for (const f of m.fighters){
    if (!f.client) continue;
    const ret = f.client.arenaReturn || { x:WORLD.SAFE.x, y:WORLD.SAFE.y };
    f.client.scope = null; f.client.arenaId = null; f.client.arenaReturn = null;
    f.client.move = { dx:0, dy:0 };
    f.client.char.x = ret.x; f.client.char.y = ret.y;
    if (ret.zone != null) f.client.char.zone = ret.zone;
    f.client.char.hp = Math.max(1, ret.hp ?? f.client.char.hp);
    f.client.char.mp = ret.mp ?? f.client.char.mp;
  }
  for (const u of [...m.spectators]){
    const c = arenaClientOf(u);
    if (c && c.arenaSpectateId === m.id){
      const ret = c.arenaReturn || { x:WORLD.SAFE.x, y:WORLD.SAFE.y };
      c.scope = null; c.arenaSpectateId = null; c.arenaReturn = null;
      c.char.x = ret.x; c.char.y = ret.y;
      if (ret.zone != null) c.char.zone = ret.zone;
    }
  }
  arenaMatches.delete(m.id);
  save();
}
function arenaDealDamage(m, attacker, defender, mult, label, opts={}){
  if (m.finished || m.phase !== "fighting") return;
  const { dmg, crit } = arenaDamage(attacker, defender, mult, opts);
  defender.hp = Math.max(0, defender.hp-dmg);
  defender.flashUntil = Date.now()+140;
  if (opts.stun) defender.stunUntil = Date.now()+ARENA.stunMs;
  arenaSend(m, { type:"event", kind:"arena-damage", targetId:defender.id,
    x:Math.round(defender.x), y:Math.round(defender.y), dmg, crit,
    attacker:attacker.name,
    text:`🏟️ ${attacker.name} ${label} ${defender.name} -${dmg}${crit?"（暴擊）":""}${opts.stun?" 💫暈眩1秒":""}` });
  if (defender.client) defender.client.char.hp = defender.hp;
  if (defender.hp <= 0) finishArena(m, attacker, "擊倒");
}
function arenaAttack(client){
  const m = client.arenaId ? arenaMatches.get(client.arenaId) : null;
  const f = arenaFighterOf(client);
  if (!m || !f || m.phase !== "fighting" || f.atkCd > 0) return;
  if (Date.now() < f.stunUntil) return eventTo(client,"arena","💫 暈眩中，無法行動");
  const opp = m.fighters.find(x => x !== f);
  if (Math.hypot(opp.x-f.x, opp.y-f.y) > f.range + 40)
    return eventTo(client,"arena","目標太遠，靠近對手再攻擊");
  f.atkCd = 0.9; f.face = opp.x >= f.x ? 1 : -1;
  arenaDealDamage(m, f, opp, 1, "普攻");
}
function arenaCast(client, idx){
  const m = client.arenaId ? arenaMatches.get(client.arenaId) : null;
  const f = arenaFighterOf(client);
  if (!m || !f || m.phase !== "fighting") return;
  if (Date.now() < f.stunUntil) return eventTo(client,"arena","💫 暈眩中，無法施放技能");
  const sk = CLASSES[f.cls].skills[idx]; if (!sk) return;
  const [name, kind, mult, cost, cd] = sk;
  if (f.skillCd[idx] > 0)
    return eventTo(client,"arena",`⏳ ${name} 冷卻中 ${f.skillCd[idx].toFixed(0)} 秒（競技場冷卻 +25%）`);
  if (f.mp < cost) return eventTo(client,"arena",`🔵 MP 不足，${name} 需 ${cost}`);
  const opp = m.fighters.find(x => x !== f);
  const pvpCd = Math.ceil(cd * ARENA.skillCdMul);
  if (kind === "buff"){
    f.mp -= cost; f.skillCd[idx] = pvpCd;
    if (f.cls === "ranger"){ f.buffKind = "speed"; f.buffUntil = Date.now()+5000; }
    else { f.buffKind = "def"; f.buffUntil = Date.now()+6000; }
    client.char.mp = f.mp; client.char.skillCd = [...f.skillCd];
    return arenaSend(m, { type:"event", kind:"arena",
      text:`✨ ${f.name} 施放 ${name}（競技場效果調整）` });
  }
  if (kind === "heal"){
    f.mp -= cost; f.skillCd[idx] = pvpCd;
    const heal = Math.floor(f.maxHp*0.20); // 競技場回復 35%→20%
    f.hp = Math.min(f.maxHp, f.hp+heal);
    client.char.hp = f.hp; client.char.mp = f.mp; client.char.skillCd = [...f.skillCd];
    return arenaSend(m, { type:"event", kind:"arena-heal", x:Math.round(f.x),
      y:Math.round(f.y), dmg:-heal, text:`💛 ${f.name} ${name} 回復 ${heal} HP` });
  }
  const range = kind === "aoe" ? 230 : f.range + 60;
  if (Math.hypot(opp.x-f.x, opp.y-f.y) > range)
    return eventTo(client,"arena","目標太遠");
  f.mp -= cost; f.skillCd[idx] = pvpCd; f.face = opp.x >= f.x ? 1 : -1;
  client.char.mp = f.mp; client.char.skillCd = [...f.skillCd];
  arenaDealDamage(m, f, opp, mult, "✨"+name,
    { kind, stun:f.cls==="knight" && idx===0 });
}
function arenaPotion(client){
  const m = client.arenaId ? arenaMatches.get(client.arenaId) : null;
  const f = arenaFighterOf(client);
  if (!m || !f) return false;
  if (m.phase !== "fighting") return eventTo(client,"arena","🏟️ 倒數中，開打後才能喝藥水"), true;
  if (f.potionsLeft <= 0)
    return eventTo(client,"arena",`🧪 競技場藥水已用完（每場限 ${ARENA.potions} 瓶，不消耗背包藥水）`), true;
  if (f.hp >= f.maxHp) return eventTo(client,"arena","HP 已滿"), true;
  f.potionsLeft--;
  const heal = Math.floor(f.maxHp*ARENA.potionHealPct);
  f.hp = Math.min(f.maxHp, f.hp+heal);
  client.char.hp = f.hp;
  arenaSend(m, { type:"event", kind:"arena-heal", x:Math.round(f.x), y:Math.round(f.y),
    dmg:-heal, text:`🧪 ${f.name} 使用競技藥水 +${heal} HP（剩 ${f.potionsLeft} 瓶）` });
  return true;
}
function arenaNpcStep(m, npc, opp, dt, now){
  if (now < npc.stunUntil) { npc.moving = false; return; }
  const d = Math.hypot(opp.x-npc.x, opp.y-npc.y);
  const want = npc.range > 100 ? npc.range*0.72 : npc.range*0.82;
  npc.moving = false;
  if (d > want || (npc.range > 100 && d < 105)){
    const dir = d > want ? 1 : -1;
    const strafe = Math.sin(now/900 + npc.aiStrafe) * 0.35;
    let dx = (opp.x-npc.x)/(d||1)*dir - (opp.y-npc.y)/(d||1)*strafe;
    let dy = (opp.y-npc.y)/(d||1)*dir + (opp.x-npc.x)/(d||1)*strafe;
    const n = Math.hypot(dx,dy) || 1;
    npc.x = Math.max(70, Math.min(890, npc.x + dx/n*npc.speed*0.92*dt));
    npc.y = Math.max(90, Math.min(510, npc.y + dy/n*npc.speed*0.92*dt));
    npc.face = opp.x >= npc.x ? 1 : -1; npc.moving = true;
  }
  if (npc.hp < npc.maxHp*0.35 && npc.potionsLeft > 0 && now >= npc.aiAt){
    npc.potionsLeft--; npc.aiAt = now+2500;
    const heal = Math.floor(npc.maxHp*ARENA.potionHealPct);
    npc.hp = Math.min(npc.maxHp, npc.hp+heal);
    arenaSend(m, { type:"event", kind:"arena-heal", x:Math.round(npc.x),
      y:Math.round(npc.y), dmg:-heal,
      text:`🧪 ${npc.name} 使用競技藥水 +${heal} HP（剩 ${npc.potionsLeft} 瓶）` });
    return;
  }
  if (now < npc.aiAt) return;
  // 技能優先：大招/控制/範圍在距離內且 MP 足夠時施放（同樣吃 PvP 調整）
  const skills = CLASSES[npc.cls].skills;
  for (const idx of [3,0,1,2]){
    const [name,kind,mult,cost,cd] = skills[idx];
    if (npc.skillCd[idx] > 0 || npc.mp < cost) continue;
    if (kind === "buff"){
      if (npc.hp > npc.maxHp*0.75 && idx !== 2) continue;
      npc.mp -= cost; npc.skillCd[idx] = Math.ceil(cd*ARENA.skillCdMul);
      npc.buffKind = npc.cls==="ranger" ? "speed" : "def";
      npc.buffUntil = now + (npc.cls==="ranger" ? 5000 : 6000);
      npc.aiAt = now+700;
      arenaSend(m, { type:"event", kind:"arena", text:`✨ ${npc.name} 施放 ${name}` });
      return;
    }
    if (kind === "heal"){
      if (npc.hp > npc.maxHp*0.55) continue;
      npc.mp -= cost; npc.skillCd[idx] = Math.ceil(cd*ARENA.skillCdMul);
      const heal = Math.floor(npc.maxHp*0.20);
      npc.hp = Math.min(npc.maxHp, npc.hp+heal); npc.aiAt = now+700;
      arenaSend(m, { type:"event", kind:"arena-heal", x:Math.round(npc.x),
        y:Math.round(npc.y), dmg:-heal, text:`💛 ${npc.name} ${name} 回復 ${heal} HP` });
      return;
    }
    const range = kind === "aoe" ? 230 : npc.range+60;
    if (d > range) continue;
    if (idx === 3 && opp.hp > opp.maxHp*0.72 && Math.random() < 0.55) continue; // 大招留斬殺
    npc.mp -= cost; npc.skillCd[idx] = Math.ceil(cd*ARENA.skillCdMul);
    npc.aiAt = now+650; npc.face = opp.x >= npc.x ? 1 : -1;
    arenaDealDamage(m, npc, opp, mult, "✨"+name,
      { kind, stun:npc.cls==="knight" && idx===0 });
    return;
  }
  if (d <= npc.range+40 && npc.atkCd <= 0){
    npc.atkCd = 0.95; npc.aiAt = now+420; npc.face = opp.x >= npc.x ? 1 : -1;
    arenaDealDamage(m, npc, opp, 1, "普攻");
  }
}
function arenaTick(now=Date.now()){
  tryArenaMatchmaking(now);
  for (const m of [...arenaMatches.values()]){
    if (m.finished) continue;
    if (m.phase === "countdown" && now >= m.fightAt){
      m.phase = "fighting";
      arenaSend(m, { type:"event", kind:"arena", text:"⚔️ 開打！" });
    }
    if (m.phase === "fighting" && now >= m.endsAt){
      const w = arenaWinnerByHp(m.fighters[0], m.fighters[1]);
      finishArena(m, w, w ? "時間到，血量%較高" : "時間到，血量%相同");
      continue;
    }
    for (const f of m.fighters){
      f.atkCd -= 0.1;
      f.skillCd = f.skillCd.map(v => v-0.1);
      f.mp = Math.min(f.maxMp, f.mp + 0.45);
      if (f.client){
        f.x = f.client.char.x; f.y = f.client.char.y;
        f.client.char.hp = f.hp; f.client.char.mp = f.mp;
        f.client.char.skillCd = [...f.skillCd];
        f.moving = !!(f.client.move.dx || f.client.move.dy);
        if (f.moving) f.face = f.client.move.dx >= 0 ? 1 : -1;
      }
    }
    if (m.phase === "fighting"){
      const npc = m.fighters.find(f => f.npc);
      if (npc) arenaNpcStep(m, npc, m.fighters.find(f => f !== npc), 0.1, now);
    }
  }
}

function newMonster(t, zone, boss=false, region="training"){
  const pos = boss ? { ...WORLD.BOSS } : spawnPoint(region);
  // v8.76 菁英變體 8% / 稀有怪 1.5%
  const roll = boss ? 1 : Math.random();
  const elite = !boss && roll < 0.08, rare = !boss && roll >= 0.08 && roll < 0.095;
  const mul = rare ? 3 : elite ? 2 : 1;
  return { id:"m"+(++monSeq), name:boss?"★"+t[0]+"王":rare?"🌈"+t[0]:elite?"✨"+t[0]:t[0],
    level:t[1]+(boss?3:0), elite, rare,
    hp:boss?t[2]*6:t[2]*mul, max:boss?t[2]*6:t[2]*mul,
    atk:boss?Math.floor(t[3]*1.6):Math.floor(t[3]*(rare?1.4:elite?1.25:1)),
    exp:boss?t[4]*8:t[4]*mul, icon:boss?"👑":t[5], zone, boss, region:boss?"boss":region,
    temper:boss?"aggro":(t[6]||"passive"), pack:!!t[7],
    x:pos.x, y:pos.y, homeX:pos.x, homeY:pos.y,
    cd:0, stunUntil:0, flashUntil:0, atkAt:0, participants:new Set() };
}
function spawnZone(zi){
  const z = ZONES[zi], list = fieldMonsters[zi];
  if (z.id === "city") return; // v8.76 主城非戰鬥區不刷怪
  // 分區補怪：練功區 14（弱/中怪，主動怪稀疏加權）、菁英區 7（強怪）、BOSS 區守衛 3
  for (const [region,area] of Object.entries(SPAWN_AREAS)){
    while (list.filter(m=>!m.boss && !m.worldBoss && m.region===region).length < area.n){
      let pool;
      if (region==="training"){
        pool = [];
        for (const t of z.mons.slice(0,7)) // 弱/中段 7 種
          for (let i=0;i<(t[6]==="aggro"?1:3);i++) pool.push(t); // 主動怪密度克制
      } else if (region==="elite") pool = z.mons.slice(-3);
      else pool = z.mons.slice(-2);
      list.push(initMonsterAI(newMonster(pool[Math.floor(Math.random()*pool.length)], zi, false, region)));
    }
  }
  const bossCdUntil = (globalThis.__bossCd ||= {})[zi] || 0; // v8.76 BOSS 重生冷卻 10 分鐘
  if (!list.some(m=>m.boss && !m.worldBoss) && Date.now() > bossCdUntil && Math.random() < 0.25){
    (globalThis.__bossCd ||= {})[zi] = Date.now() + 10*60*1000;
    list.push(initMonsterAI(newMonster(z.mons[z.mons.length-1], zi, true)));
    broadcast({ type:"event", kind:"boss", text:`⚠️ ${z.name} BOSS 區稀有 BOSS 出現了！` });
  }
}
for (let i=0;i<ZONES.length;i++) spawnZone(i);

function scopeOf(client){ return client.scope || ("zone:"+client.char.zone); }
// 同場識別：副本以實例區分（不同隊伍/單人實例互不干擾），其餘同 scope
function scopeKey(client){
  if (scopeOf(client) === "dungeon") return "dungeon:"+(client.dungeonId||"none");
  if (scopeOf(client) === "arena")
    return "arena:"+((client.arenaId||client.arenaSpectateId)||"none");
  return scopeOf(client);
}
function monstersOf(client){
  const s = scopeOf(client);
  if (s === "dungeon") return dungeons.get(client.dungeonId)?.monsters || [];
  if (s === "siege") return siege?.monsters || [];
  if (s === "arena") return [];
  return fieldMonsters[client.char.zone];
}
const dungeonOf = client => client.dungeonId ? dungeons.get(client.dungeonId) : null;
const dungeonPresent = d => [...clients].filter(c => c.dungeonId === d.id && scopeOf(c) === "dungeon");
function broadcast(obj){
  const s = JSON.stringify(obj);
  for (const c of clients) wsSend(c.socket, s);
}
function sendTo(client, obj){ wsSend(client.socket, JSON.stringify(obj)); }
function eventTo(client, kind, text, extra={}){ if (client) sendTo(client, { type:"event", kind, text, ...extra }); }

function gainExp(ch, n, client){
  const fb = foodBuffOf(ch);
  if (fb && fb.kind === "exp") n = Math.floor(n * (1 + fb.pct/100));
  const hb = homeBuffOf(ch);
  if (hb) n = Math.floor(n * (1 + hb.pct/100));
  n = Math.floor(n * petMul(ch,"exp"));
  if (ch.level >= 60 && (ch.paragon||0) < 100){ // v4.1 巔峰等級
    ch.paragonExp = (ch.paragonExp||0) + Math.floor(n*0.1);
    while (ch.paragonExp >= 10000 && ch.paragon < 100){
      ch.paragonExp -= 10000; ch.paragon++;
      eventTo(client,"levelup",`⭐ 巔峰等級提升！巔峰 ${ch.paragon}（攻擊/生命 +${(ch.paragon*0.2).toFixed(1)}%）`);
    }
  }
  ch.exp += n;
  while (ch.exp >= expNeed(ch.level)){
    ch.exp -= expNeed(ch.level); ch.level++; ch.hp = maxHp(ch); ch.mp = maxMp(ch);
    eventTo(client, "levelup", `🎉 升級！Lv.${ch.level}`);
  }
}
function partyMembersOnline(username){
  const pid = partyOf.get(username); if (!pid) return [];
  const p = parties.get(pid); if (!p) return [];
  return [...clients].filter(c => p.members.includes(c.username));
}
function dungeonFloorSpawn(d){
  const cfg = DUNGEONS[d.kind] || DUNGEONS.temple;
  if (d.kind === "abyss"){ // v4.0 無盡深淵無限層數
    const present = dungeonPresent(d);
    const lv = Math.max(60, ...present.map(c=>c.char.level));
    const scale = 1 + 0.6*Math.max(0, present.length-1);
    const mul = abyssFloorMul(d.floor), bossFloor = d.floor % 5 === 0;
    d.monsters = [];
    const n = bossFloor ? 1 : 4 + Math.min(6, d.floor);
    for (let i=0;i<n;i++){
      const mob = bossFloor ? cfg.boss : cfg.floors[i % cfg.floors.length];
      const hp = Math.floor((bossFloor ? 9000+lv*320 : 1400+lv*90) * mul * scale);
      d.monsters.push({ id:"m"+(++monSeq), name:mob[0]+(bossFloor?`・第${d.floor}層`:""),
        level:lv+d.floor, hp, max:hp, atk:(30+lv*2.4)*mul*(bossFloor?1.5:1),
        exp:Math.floor((500+lv*40)*mul), icon:mob[1], zone:-1, boss:bossFloor,
        dungeon:true, temper:"aggro", x:bossFloor?480:120+Math.random()*720,
        y:bossFloor?150:80+Math.random()*300, cd:0, stunUntil:0, flashUntil:0,
        atkAt:0, participants:new Set() });
      const dm = d.monsters[d.monsters.length-1];
      dm.homeX = dm.x; dm.homeY = dm.y; initMonsterAI(dm);
    }
    for (const c of present) eventTo(c, bossFloor?"boss":"dungeon",
      `🕳️ 無盡深淵 第 ${d.floor} 層${bossFloor?"：深淵守門人出現！":"：擊敗全部守衛"}`);
    return;
  }
  const present = dungeonPresent(d);
  const lv = Math.max(cfg.rec, ...present.map(c=>c.char.level), 10);
  const scale = 1 + 0.6*Math.max(0, present.length-1); // 人多怪血量等比提升
  const f = d.floor;
  d.monsters = [];
  if (f < 3){
    for (let i=0;i<4+f*2;i++){
      const hp = Math.floor((300+lv*55)*(1+f*0.35)*scale*cfg.hpMul);
      // 星空溫泉鄉第 2 層：星屑守衛與燈籠妖混編
      const mob = (cfg.id==="onsen" && f===2 && i%2) ? cfg.floors[2] : cfg.floors[f-1];
      d.monsters.push({ id:"m"+(++monSeq), name:mob[0],
        level:lv+f*2, hp, max:hp, atk:(12+lv*1.8+f*4)*cfg.atkMul,
        exp:Math.floor((120+lv*22)*cfg.expMul),
        icon:mob[1], zone:-1, boss:false, dungeon:true, temper:"aggro",
        x:120+Math.random()*720, y:80+Math.random()*300, cd:0, stunUntil:0, flashUntil:0, atkAt:0, participants:new Set() });
      const dm = d.monsters[d.monsters.length-1]; dm.homeX = dm.x; dm.homeY = dm.y; initMonsterAI(dm);
    }
    for (const c of present) eventTo(c,"dungeon",`${cfg.icon} ${cfg.name} 第 ${f} 層：擊敗全部守衛（在場 ${present.length} 人）`);
  } else {
    const hp = Math.floor((2200+lv*260)*scale*cfg.hpMul);
    d.monsters.push({ id:"m"+(++monSeq), name:cfg.boss[0], level:lv+6, hp, max:hp,
      atk:(20+lv*2.2)*cfg.atkMul, exp:Math.floor((900+lv*90)*cfg.expMul),
      icon:cfg.boss[1], zone:-1, boss:true, dungeon:true, temper:"aggro",
      x:480, y:150, homeX:480, homeY:150, cd:0, stunUntil:0, flashUntil:0, atkAt:0, participants:new Set() });
    initMonsterAI(d.monsters[d.monsters.length-1]);
    for (const c of present) eventTo(c,"boss",`${cfg.icon} 最終層：${cfg.boss[0]}出現！`);
  }
}
// 離開副本實例（主動離開/死亡/斷線共用）：實例還有其他人在場就保留，
// 本人仍是實例成員，實例存續期間可免費重進（不重扣每日次數）；全員離場實例銷毀。
function exitDungeon(client, reason){
  const d = dungeonOf(client);
  if (client.scope === "dungeon") client.scope = null;
  client.dungeonId = null;
  client.char.x = WORLD.SAFE.x; client.char.y = WORLD.SAFE.y;
  if (d && dungeonPresent(d).length === 0) dungeons.delete(d.id);
  if (reason) eventTo(client,"dungeon",((d&&DUNGEONS[d.kind]?.icon)||"🛕")+" "+reason);
  save();
}
function siegeWave(n){
  if (!siege) return;
  const lv = Math.max(5, Math.max(...[...clients].filter(c=>scopeOf(c)==="siege").map(c=>c.char.level), 5));
  for (let i=0;i<n;i++){
    const hp = 140+lv*34;
    siege.monsters.push({ id:"m"+(++monSeq), name:"守城軍", level:lv, hp, max:hp,
      atk:8+lv*1.7, exp:40+lv*6, icon:"💂", zone:-2, boss:false, siege:true, temper:"aggro",
      x:120+Math.random()*720, y:70+Math.random()*160, cd:0, stunUntil:0, flashUntil:0, atkAt:0, participants:new Set() });
    const sm = siege.monsters[siege.monsters.length-1]; sm.homeX = sm.x; sm.homeY = sm.y; initMonsterAI(sm);
  }
  broadcast({ type:"event", kind:"siege", text:`⚔️ 守城軍增援 ${n} 名！` });
}
export function siegeSeasonBoard(){
  const key = seasonKeyOf();
  if (!state.siegeSeason || state.siegeSeason.key !== key)
    state.siegeSeason = { key, points:{} };
  return Object.entries(state.siegeSeason.points)
    .map(([gid,pts]) => ({ guild:state.guilds[gid]?.name||gid, points:pts }))
    .sort((a,b)=>b.points-a.points).slice(0,10);
}
function endSiege(win, reason){
  if (!siege) return;
  state.castle.lastSiegeAt = Date.now();
  const g = state.guilds[siege.guildId];
  const parts = [...clients].filter(c => scopeOf(c) === "siege");
  if (win && g){
    state.castle = { ...state.castle, ownerGuildId:g.id, ownerName:g.name, lastSiegeWinner:g.name };
    g.taxClaimedAt = Date.now();
    for (const c of parts){
      c.char.siegeWins++; grantReward(c.char, { gold:5000, diamond:20, seal:10 });
      eventTo(c,"siege",`👑 攻城勝利！【${g.name}】佔領城邦，+5000 金、+20 鑽、+10 印章`);
    }
    siegeSeasonBoard(); // 確保賽季資料為本月
    state.siegeSeason.points[g.id] = (state.siegeSeason.points[g.id]||0) + 10;
    broadcast({ type:"event", kind:"siege", text:`👑【全服公告】血盟【${g.name}】攻城勝利，成為新城主！賽季積分 +10（目前 ${state.siegeSeason.points[g.id]} 分）` });
  } else {
    for (const c of parts) eventTo(c,"siege",`🏰 攻城結束：${reason}`);
  }
  for (const c of parts){ c.scope = null; c.char.x = WORLD.SAFE.x; c.char.y = WORLD.SAFE.y; }
  siege = null; save();
}
function spawnWorldBoss(){
  if (worldBoss) return worldBoss;
  const lv = Math.max(15, ...Object.values(state.characters).map(c=>c.level), 15);
  const hp = 3500+lv*320;
  worldBoss = { id:"m"+(++monSeq), name:"蒼穹古龍", level:lv+8, hp, max:hp,
    atk:22+lv*2.4, exp:1500+lv*120, icon:"🐲", zone:0, boss:true, worldBoss:true, temper:"aggro",
    x:WORLD.BOSS.x, y:WORLD.BOSS.y, homeX:WORLD.BOSS.x, homeY:WORLD.BOSS.y, region:"boss",
    cd:0, stunUntil:0, flashUntil:0, atkAt:0, participants:new Set() };
  initMonsterAI(worldBoss);
  fieldMonsters[0].push(worldBoss);
  broadcast({ type:"event", kind:"boss", text:"📢【全服公告】世界 BOSS「蒼穹古龍」降臨試煉平原！討伐成功有拍賣分紅！" });
  return worldBoss;
}

function killMonster(client, m){
  const ch = client.char, scope = scopeOf(client);
  // 從所在清單移除
  const list = monstersOf(client);
  const idx = list.indexOf(m); if (idx >= 0) list.splice(idx,1);
  if (m.tower){
    if (siege){ siege.phase = "crown"; siege.crown = { x:m.x, y:m.y+50 };
      broadcast({ type:"event", kind:"siege", text:"🏰 守護塔摧毀！盟約冠冕掉落，快去拾取！" }); }
    save(); return;
  }
  ch.kills++; ch.questKills++; ch.codex[m.name] = (ch.codex[m.name]||0)+1;
  if (scope === "zone:4") ch.cloudKills = (ch.cloudKills||0)+1;
  let shardText = "";
  if (scope === "zone:5"){ ch.riftKills = (ch.riftKills||0)+1;
    if (m.boss || Math.random() < 0.35){ const n = m.boss ? 5 : 1;
      ch.riftShards = (ch.riftShards||0)+n; ch.riftShardsTotal = (ch.riftShardsTotal||0)+n;
      shardText = `，裂隙碎片 x${n}（持有 ${ch.riftShards}）`; } }
  if (scope === "zone:6"){ ch.templeKills = (ch.templeKills||0)+1;
    if (m.boss || Math.random() < 0.35){ const n = m.boss ? 5 : 1;
      ch.templeSeals = (ch.templeSeals||0)+n; ch.templeSealsTotal = (ch.templeSealsTotal||0)+n;
      shardText += `，神殿徽記 x${n}（持有 ${ch.templeSeals}）`; } }
  ensureDaily(ch); ensureWeekly(ch); if (!m.siege){ ch.dailyKills++; ch.weeklyKills++; grantPassExp(ch,1); addEventProgress(ch,"kill",1,client); }
  let extra = "";
  if (!m.siege && Math.random() < 0.18){
    const base = m.name.replace("★","").replace(/王$/,"");
    ch.cards[base] = (ch.cards[base]||0)+1;
    extra += `，怪物卡【${base}】x${ch.cards[base]}`;
  }
  if (m.worldBoss){
    worldBoss = null; state.worldBossNextAt = Date.now() + 10*60*1000;
    const bid = 3000 + Math.floor(Math.random()*4000);
    const parts = [...m.participants];
    const share = Math.max(1, Math.floor(bid*0.6/Math.max(1,parts.length)));
    for (const uname of parts){
      const pc = state.characters[uname]; if (!pc) continue;
      pc.worldBossKills++; pc.gold += share; pc.diamond += 15;
      ledger(pc.id,"gold",share,"worldboss:auction"); ledger(pc.id,"diamond",15,"worldboss");
      const cl = [...clients].find(c=>c.username===uname);
      eventTo(cl,"boss",`🐲 世界 BOSS 討伐成功！拍賣成交 ${bid} 金，你分紅 ${share} 金＋15 鑽石`);
    }
    const dmgRank = Object.entries(m.dmgBy||{}).sort((a,b)=>b[1]-a[1]).slice(0,3);
    const rankBonus = [30,20,10];
    dmgRank.forEach(([uname,dmg],i)=>{
      const pc = state.characters[uname]; if (!pc) return;
      pc.diamond += rankBonus[i]; ledger(pc.id,"diamond",rankBonus[i],"worldboss:rank");
      eventTo([...clients].find(c=>c.username===uname),"boss",
        `🏆 世界 BOSS 傷害第 ${i+1} 名（${dmg} 傷害），額外 +${rankBonus[i]} 鑽石`);
    });
    broadcast({ type:"event", kind:"boss", text:`🐲【全服公告】蒼穹古龍已被討伐！拍賣成交 ${bid} 金，${parts.length} 位參與者分紅${dmgRank.length?`；傷害王：${state.characters[dmgRank[0][0]]?.name||dmgRank[0][0]}`:""}` });
  }
  const mates = partyMembersOnline(client.username).filter(c => c !== client && scopeKey(c) === scopeKey(client));
  const lucky = Date.now() < (ch.luckyUntil||0); // v5.5 幸運時刻：60 秒金幣/經驗/掉落翻倍
  const partyGoldMul = 1 + Math.min(0.3, mates.length * 0.1); // v8.76 組隊金幣加成
  const gold = Math.floor(m.exp*(0.9+Math.random()*0.9) * petMul(ch,"gold") * (lucky?2:1) * partyGoldMul);
  ch.gold += gold; ledger(ch.id,"gold",gold,"kill:"+m.name);
  // 組隊經驗：擊殺者 +10%/同場隊員，其他同場隊員分享 30%
    const nightMul = scope.startsWith("zone:")
    ? Weather.bonusesAt(Date.now(), ZONES[+scope.slice(5)].id).expMul : 1; // v3.2 夜晚經驗 +10%
  const eventMul = (Date.now()>=EVENT_DEF.startAt && Date.now()<=EVENT_DEF.endAt) ? 2 : 1; // v8.76 跨年祭雙倍經驗
  gainExp(ch, Math.floor(m.exp*(1+mates.length*0.1)*nightMul*(lucky?2:1)*eventMul), client);
  for (const mate of mates) gainExp(mate.char, Math.floor(m.exp*0.3*nightMul), mate);
  const g = guildOf(ch);
  if (g && !m.siege){ ensureGuildQuest(g); g.questKills++; g.contrib++;
    if (g.contrib >= g.level*100){ g.contrib = 0; g.level++;
      broadcast({ type:"event", kind:"guild", text:`🩸 血盟【${g.name}】升級！Lv.${g.level}` }); } }
  let lootText = "", lootRar = null;
  if (Math.random() < (m.boss ? 1 : lucky ? 0.9 : 0.45)){
    const inRift = scope === "zone:5", inTemple = scope === "zone:6";
    const item = makeItem(ch.level,
      (inRift||inTemple) && m.boss ? RARITIES[Math.random()<0.4?4:3] : null, null,
      inTemple ? 0.8 : inRift ? 0.6 : scope==="zone:4" ? 0.35 : 0,
      inTemple ? "神殿" : inRift ? "星淵" : ""); // v8.76 蒼穹神殿裝備
    ch.inv.push(item); lootRar = item.rar;
    lootText = `，掉落【${item.rarName}】${item.icon}${item.name}`;
  }
  if (m.boss && !m.worldBoss){ ch.diamond += 5; ch.seal += 3; ledger(ch.id,"diamond",5,"boss");
    const sk = Math.random()<0.5 ? "weaponScroll" : "armorScroll"; // v8.76 BOSS 必掉強化卷
    ch[sk]=(ch[sk]||0)+1; shardText += ` 📜${sk==="weaponScroll"?"武器":"防具"}強化卷+1`; }
  if (m.rare){ ch.diamond += 10; ch.weaponScroll=(ch.weaponScroll||0)+1; // v8.76 稀有怪必掉
    shardText += " 🌈稀有怪獎勵：鑽石+10、武器卷+1"; }
  else if (m.elite){ ch.diamond += 2; shardText += " ✨菁英獎勵：鑽石+2"; }
  else if (!m.boss && Math.random() < 0.01){ const sk = Math.random()<0.5 ? "weaponScroll" : "armorScroll";
    ch[sk]=(ch[sk]||0)+1; shardText += ` 📜${sk==="weaponScroll"?"武器":"防具"}強化卷+1`; }
  if (m.treasureChest){ ensureTreasure(ch); ch.treasureChestKills++;
    ch.diamond += 8; ch.seal += 5; ledger(ch.id,"diamond",8,"treasure-chest"); }
  let eggText = "";
  if (!m.siege && Math.random() < (m.boss ? 0.10 : 0.02)){
    ch.petEggs = (ch.petEggs||0)+1; eggText = "，掉落🥚寵物蛋！（寵物面板孵化）"; }
  eventTo(client,"kill",`⚔️ 擊敗 ${m.name}，+${m.exp} 經驗、+${gold} 金${lootText}${extra}${eggText}${shardText}`,
    { x:Math.round(m.x), y:Math.round(m.y), lootRar });
  if (!lucky && !m.siege && Math.random() < 0.015){
    ch.luckyUntil = Date.now() + 60000;
    eventTo(client,"announce","🍀 幸運時刻！接下來 60 秒金幣、經驗、裝備掉落率全部翻倍，衝啊！");
  }
  // 副本進層 / 通關（組隊實例：在場隊員各得一份獎勵，rewarded 防重領）
  if (scope === "dungeon"){
    const d = dungeonOf(client);
    if (d && d.kind === "abyss" && d.monsters.length === 0){
      const present = dungeonPresent(d);
      const coins = d.floor * 2 + (d.floor % 5 === 0 ? 20 : 0);
      for (const c of present){
        ensureAbyssWeek(c.char);
        c.char.abyssCoins = (c.char.abyssCoins||0) + coins;
        c.char.abyssBest = Math.max(c.char.abyssBest||0, d.floor);
        c.char.abyssWeekBest = Math.max(c.char.abyssWeekBest||0, d.floor);
        c.char.hp = Math.min(maxHp(c.char), c.char.hp + maxHp(c.char)*0.2);
        eventTo(c,"dungeon",`🕳️ 深淵第 ${d.floor} 層突破！+${coins} 深淵幣（持有 ${c.char.abyssCoins}），回復 20% HP，前往第 ${d.floor+1} 層`);
      }
      d.floor++; dungeonFloorSpawn(d); save();
    } else if (d && d.monsters.length === 0){
      const cfg = DUNGEONS[d.kind] || DUNGEONS.temple;
      const present = dungeonPresent(d);
      if (d.floor >= 3){
        for (const c of present){
          if (d.rewarded.has(c.username)) continue;
          d.rewarded.add(c.username);
          ensureWeekly(c.char); c.char.weeklyDungeon++; addEventProgress(c.char,"dungeon",1,c);
          if (d.kind === "onsen") c.char.onsenClears = (c.char.onsenClears||0)+1;
          grantPassExp(c.char, cfg.passExp);
          grantReward(c.char, cfg.reward);
          let matText = "";
          if (cfg.mats){ const parts = [];
            for (const [k,n] of Object.entries(cfg.mats)){ c.char.mats[k] += n;
              parts.push(`${MATERIALS[k].icon}${MATERIALS[k].name}x${n}`); }
            matText = `，材料 ${parts.join("、")}`; }
          const item = makeItem(c.char.level, RARITIES[Math.random()<cfg.purpleRate?3:2]);
          c.char.inv.push(item);
          eventTo(c,"dungeon",`${cfg.icon} ${cfg.name}通關！+${cfg.reward.gold} 金、+${cfg.reward.diamond} 鑽、+${cfg.reward.seal} 印章${matText}，專屬掉落【${item.rarName}】${item.icon}${item.name}`);
        }
        for (const c of [...present]) exitDungeon(c, null);
        dungeons.delete(d.id);
      } else {
        d.floor++;
        for (const c of present){
          c.char.hp = Math.min(maxHp(c.char), c.char.hp + maxHp(c.char)*0.25);
          eventTo(c,"dungeon",`${cfg.icon} 前往第 ${d.floor} 層（回復 25% HP）`);
        }
        dungeonFloorSpawn(d);
      }
    }
  }
  if (scope.startsWith("zone:")) spawnZone(ch.zone);
  save();
}
function dealDamage(client, m, mult, label, stun=false){
  const ch = client.char;
  m.participants?.add(client.username);
  const crit = Math.random() < 0.12 + affixSum(ch,"crit")/100
    + (petBonusOf(ch)?.kind==="crit" ? petBonusOf(ch).pct/100 : 0);
  // v8.76 元素克制：職業元素克地圖元素 +30%
  const CLS_ELEM={knight:"光",ranger:"風",warlock:"暗",monarch:"光",assassin:"暗"};
  const ZONE_ELEM=["風","水","暗","火","光","暗","光","光","水"];
  const BEATS={光:"暗",暗:"光",火:"風",風:"水",水:"火"};
  const elemMul = BEATS[CLS_ELEM[ch.cls]]===ZONE_ELEM[ch.zone] ? 1.3 : 1;
  const transMul = ch.transformUntil && ch.transformUntil>Date.now() ? 1.3 : 1; // v8.76 變身
  const dmg = Math.max(1, Math.floor(atkOf(ch)*mult*(0.85+Math.random()*0.3)*(crit?1.6:1)*elemMul*transMul));
  m.hp -= dmg; m.flashUntil = Date.now()+140;
  if (m.worldBoss){
    m.dmgBy = m.dmgBy || {};
    m.dmgBy[client.username] = (m.dmgBy[client.username]||0) + dmg;
    if (!m.enraged && m.hp > 0 && m.hp < m.max*0.3){ // v4.1 二階狂暴
      m.enraged = true; m.atk = Math.floor(m.atk*1.5); m.name = "蒼穹古龍・狂暴";
      broadcast({ type:"event", kind:"boss",
        text:"🔥【全服公告】蒼穹古龍血量低於 30%，進入狂暴形態並召喚龍裔！" });
      for (let i=0;i<3;i++){
        const minion = { id:"m"+(++monSeq), name:"狂暴龍裔", level:m.level-4,
          hp:Math.floor(m.max*0.04), max:Math.floor(m.max*0.04), atk:Math.floor(m.atk*0.5),
          exp:800, icon:"🐉", zone:0, boss:false, temper:"aggro", region:"boss",
          x:m.x+(Math.random()*240-120), y:m.y+(Math.random()*160-40),
          cd:0, stunUntil:0, flashUntil:0, atkAt:0, participants:new Set() };
        minion.homeX = minion.x; minion.homeY = minion.y;
        initMonsterAI(minion); fieldMonsters[0].push(minion);
      }
    }
  }
  damageMonsterThreat(m, client.username, dmg, monstersOf(client)); // 仇恨/膽小逃跑/群體支援
  if (stun) m.stunUntil = Date.now()+2000;
  const s = scopeKey(client);
  for (const c of clients) if (scopeKey(c) === s)
    sendTo(c, { type:"event", kind:"damage", targetId:m.id, x:Math.round(m.x), y:Math.round(m.y),
      dmg, crit, attacker:ch.name, text:`${ch.name} ${label} ${m.name} -${dmg}${crit?"（暴擊）":""}` });
  if (m.hp <= 0) killMonster(client, m);
}
function playerAttack(client, targetId){
  if (scopeOf(client) === "arena") return arenaAttack(client);
  const ch = client.char, c = CLASSES[ch.cls];
  if (ch.atkCd > 0) return;
  const m = monstersOf(client).find(x => x.id === targetId);
  if (!m) return;
  if (Math.hypot(m.x-ch.x, m.y-ch.y) > c.range + 40) return;
  ch.atkCd = 0.65; // v8.76 連擊：攻速提升
  const now = Date.now();
  ch.combo = (now - (ch.comboAt||0) < 1600) ? (ch.combo||0)+1 : 1;
  ch.comboAt = now;
  const third = ch.combo % 3 === 0;
  dealDamage(client, m, third ? 1.6 : 1, third ? "連擊終結" : "普攻");
  if (third){ const d = Math.hypot(m.x-ch.x,m.y-ch.y)||1; // 第三下擊退
    m.x += (m.x-ch.x)/d*70; m.y += (m.y-ch.y)/d*70;
    eventTo(client,"combo",`⚔️ ${ch.combo} 連擊！終結擊退`); }
}
function castSkill(client, idx, targetId){
  if (scopeOf(client) === "arena") return arenaCast(client, idx);
  const ch = client.char, c = CLASSES[ch.cls];
  ch.atkCd = 0; // v8.76 技能取消普攻後搖
  const sk = c.skills[idx]; if (!sk) return;
  const [name, kind, mult, cost, cd] = sk;
  if (ch.skillCd[idx] > 0) return eventTo(client,"skill",`⏳ ${name} 冷卻中 ${ch.skillCd[idx].toFixed(0)} 秒`);
  if (ch.mp < cost) return eventTo(client,"skill",`🔵 MP 不足，${name} 需 ${cost}`);
  if (kind === "buff"){
    ch.mp -= cost; ch.skillCd[idx] = cd;
    if (ch.cls === "ranger"){ ch.buffKind = "speed"; ch.buffUntil = Date.now()+6000; }
    else { ch.buffKind = "def"; ch.buffUntil = Date.now()+8000; }
    return eventTo(client,"skill",`✨ 施放 ${name}`);
  }
  if (kind === "heal"){
    ch.mp -= cost; ch.skillCd[idx] = cd;
    const heal = Math.floor(maxHp(ch)*0.35);
    ch.hp = Math.min(maxHp(ch), ch.hp+heal);
    return eventTo(client,"skill",`💛 ${name} 回復 ${heal} HP`);
  }
  const list = monstersOf(client);
  if (kind === "aoe"){
    const targets = list.filter(m => Math.hypot(m.x-ch.x, m.y-ch.y) < 210);
    if (!targets.length) return eventTo(client,"skill","範圍內沒有目標");
    ch.mp -= cost; ch.skillCd[idx] = cd;
    eventTo(client,"skill",`💥 ${name}！範圍攻擊`);
    for (const m of [...targets]) if (list.includes(m)) dealDamage(client, m, mult, "✨"+name);
    return;
  }
  const m = list.find(x => x.id === targetId) ||
    list.reduce((a,b)=> !a || Math.hypot(b.x-ch.x,b.y-ch.y)<Math.hypot(a.x-ch.x,a.y-ch.y) ? b : a, null);
  if (!m) return eventTo(client,"skill","沒有目標");
  if (Math.hypot(m.x-ch.x, m.y-ch.y) > c.range + 60)
    return eventTo(client,"skill","目標太遠");
  ch.mp -= cost; ch.skillCd[idx] = cd;
  dealDamage(client, m, mult, "✨"+name, ch.cls==="knight" && idx===0);
}

let lastEconAt = 0;
const tickTimer = setInterval(() => {  // 10 Hz tick
  const dt = 0.1, now = Date.now();
  if (now - lastEconAt > 3600*1000){ lastEconAt = now; takeEconSnapshot(); save(); }
  eventTick();
  arenaTick(now);
  for (const client of clients){
    const ch = client.char, c = CLASSES[ch.cls];
    ch.atkCd -= dt;
    ch.skillCd = ch.skillCd.map(v => v - dt);
    // v8.76 自動技能：每 10 秒扣 1 鑽，鑽石不足自動關閉；有怪在範圍自動輪放技能
    if (ch.autoSkill){
      if (!ch.autoSkillNextAt) ch.autoSkillNextAt = now + 10000;
      if (now >= ch.autoSkillNextAt){
        if ((ch.diamond||0) < 1){ ch.autoSkill = false;
          eventTo(client,"skill","💎 鑽石不足，自動技能已關閉"); }
        else { ch.diamond -= 1; ch.autoSkillNextAt = now + 10000;
          ledger(ch.id,"diamond",-1,"autoskill"); save(); }
      }
      if (ch.autoSkill && scopeOf(client).startsWith("zone:") && ZONES[ch.zone].id !== "city"){
        const near = monstersOf(client).some(m=>Math.hypot(m.x-ch.x,m.y-ch.y)<260);
        if (near){ const idx = ch.skillCd.findIndex(v=>v<=0);
          if (idx>=0 && ch.mp >= CLASSES[ch.cls].skills[idx][3]) castSkill(client, idx, ""); } }
    }
    ch.mp = Math.min(maxMp(ch), ch.mp + dt*4.5);
    let { dx, dy } = client.move;
    const arenaM = scopeOf(client)==="arena" ? arenaMatchOf(client) : null;
    if (client.arenaSpectateId || (arenaM && arenaM.phase !== "fighting")){ dx = 0; dy = 0; }
    const n = Math.hypot(dx, dy);
    if (n > 0){
      const weight = ch.inv.reduce((a,i)=>a+(i.weight||2),0), cap = 60+ch.level*4;
      const fighter = arenaM ? arenaFighterOf(client) : null;
      const speed = (fighter ? fighter.speed : c.speed) * (ch.riding ? 1.6 : 1) // v8.76 坐騎移速+60%
        * (!fighter && weight>cap?0.45:1)
        * ((fighter ? fighter.buffKind==="speed"&&now<fighter.buffUntil
                     : ch.buffKind==="speed"&&now<ch.buffUntil) ? (fighter?1.3:1.4) : 1);
      const small = scopeOf(client)==="dungeon" || scopeOf(client)==="siege" || scopeOf(client)==="arena";
      ch.x = Math.max(24, Math.min((small?WORLD.SW:WORLD.W)-24, ch.x + dx/n * speed * dt));
      ch.y = Math.max(24, Math.min((small?WORLD.SH:WORLD.H)-24, ch.y + dy/n * speed * dt));
    }
    if (scopeOf(client) !== "arena"){ // 競技場血魔由 fighter 狀態權威同步，不吃食物回復
      const fb = foodBuffOf(ch);
      ch.hp = Math.min(maxHp(ch), ch.hp + dt*1.2 + (fb && fb.kind === "regen" ? maxHp(ch)*fb.pct/100*dt : 0));
    }
  }
  // 攻城流程
  if (siege){
    if (now > siege.endsAt) endSiege(false, "時間到，未能守住冠冕");
    else {
      if (now > siege.waveAt){ siege.waveAt = now+30000; siegeWave(siege.phase==="hold"?5:3); }
      if (siege.phase === "crown" && siege.crown){
        const picker = [...clients].find(c => scopeOf(c)==="siege" &&
          Math.hypot(siege.crown.x-c.char.x, siege.crown.y-c.char.y) < 46);
        if (picker){
          siege.phase = "hold"; siege.holdUntil = now+60000; siege.crown = null;
          broadcast({ type:"event", kind:"siege", text:`👑 ${picker.char.name} 拾起盟約冠冕！守住 60 秒獲勝！` });
          siegeWave(5);
        }
      }
      if (siege && siege.phase === "hold" && now >= siege.holdUntil) endSiege(true);
      if (siege && ![...clients].some(c=>scopeOf(c)==="siege")) endSiege(false, "攻城方全員離場");
    }
  }
  // 世界 BOSS 定時刷新（刷新前 1 分鐘全服公告預告一次）
  if (!worldBoss && state.worldBossNextAt){
    if (now >= state.worldBossNextAt) spawnWorldBoss();
    else if (state.worldBossNextAt - now <= 300000 && state.worldBossNextAt - now > 60000
        && state.worldBossWarned5For !== state.worldBossNextAt){
      state.worldBossWarned5For = state.worldBossNextAt;
      broadcast({ type:"event", kind:"boss", text:"📢【全服公告】世界 BOSS「蒼穹古龍」將於 5 分鐘後降臨試煉平原，組隊集合！" });
    }
    else if (state.worldBossNextAt - now <= 60000 && state.worldBossWarnedFor !== state.worldBossNextAt){
      state.worldBossWarnedFor = state.worldBossNextAt;
      broadcast({ type:"event", kind:"boss", text:"📢【全服公告】世界 BOSS「蒼穹古龍」將於 1 分鐘後降臨試煉平原！" });
    }
  }
  // v5.5 整點幸運抽獎：在線玩家隨機抽 1 人得 20 鑽石
  const hourKey = Math.floor(now/3600000);
  if (state.luckyDrawHour !== hourKey){
    const first = state.luckyDrawHour === undefined;
    state.luckyDrawHour = hourKey;
    const online = [...clients].filter(c=>c.char);
    if (!first && online.length){
      const winner = online[Math.floor(Math.random()*online.length)];
      winner.char.diamond += 20;
      ledger(winner.char.id,"diamond",20,"lucky:hourly");
      save();
      broadcast({ type:"event", kind:"announce",
        text:`🎰 整點幸運抽獎：恭喜【${winner.char.name}】抽中 20 鑽石！在線就有機會，下個整點再抽` });
    }
  }
  // 怪物 AI（依 scope 分組，只追同場玩家）
  const groups = new Map(); // scope -> {monsters, clients}
  for (let zi=0; zi<ZONES.length; zi++) groups.set("zone:"+zi, { monsters:fieldMonsters[zi], clients:[] });
  for (const d of dungeons.values()) groups.set("dungeon:"+d.id, { monsters:d.monsters, clients:[] });
  if (siege) groups.set("siege", { monsters:siege.monsters, clients:[] });
  for (const client of clients){
    const key = scopeKey(client);
    if (!groups.has(key)) groups.set(key, { monsters:monstersOf(client), clients:[] });
    groups.get(key).clients.push(client);
  }
  for (const [gkey, { monsters, clients:here }] of groups.entries()){
    if (!here.length) continue; // 無玩家在場整區不運算（區域啟用）
    const field = gkey.startsWith("zone:");
    const positions = here.map(c=>c.char);
    const players = here.map(c => ({ id:c.username, x:c.char.x, y:c.char.y,
      hp:c.char.hp, client:c }));
    for (const m of [...monsters]){
      m.cd -= dt;
      if (m.tower) continue;
      if (field && !monsterActive(m, positions)) continue; // 區域啟用：附近無人不運算
      const { attack } = stepMonsterAI(m, players, dt, { field, now });
      if (!attack) continue;
      const nearest = attack.client, ch = nearest.char;
      let dmg = Math.max(1, Math.floor(m.atk*(0.8+Math.random()*0.4) - defOf(ch)*0.55));
      if (m.boss && m.hp < m.max*0.3) dmg = Math.floor(dmg*1.5); // v8.76 BOSS狂暴
      if (Date.now() < (ch.dodgeUntil||0)) dmg = 0; // v8.76 翻滾無敵幀
      ch.hp -= dmg;
      sendTo(nearest, { type:"event", kind:"hurt", x:Math.round(ch.x), y:Math.round(ch.y), dmg,
        text:`💥 ${m.name} 攻擊你 -${dmg}` });
      if (ch.hp <= 0){
        // 目標死亡：怪物脫戰返回領地
        m.threat?.delete(nearest.username);
        if (field && !m.boss){ m.state = "return"; m.targetId = null; }
        if (scopeOf(nearest) === "dungeon"){ ch.hp = maxHp(ch); exitDungeon(nearest, "你在副本中倒下，已傳送回村莊"); }
        else if (scopeOf(nearest) === "siege"){ ch.hp = maxHp(ch); nearest.scope = null;
          ch.x = WORLD.SAFE.x; ch.y = WORLD.SAFE.y; eventTo(nearest,"death","💀 你在攻城中倒下，已退出攻城"); }
        else {
          if (ch.level >= 30) ch.exp = Math.max(0, ch.exp - Math.floor(expNeed(ch.level)*0.01));
          ch.hp = maxHp(ch); ch.x = WORLD.SAFE.x; ch.y = WORLD.SAFE.y;
          eventTo(nearest,"death","💀 你倒下了，已在村莊復活");
        }
        save();
      }
    }
  }
  // 狀態同步（只送同場玩家與怪物）
  // 同步瘦身：proto>=2 前端啟用 AOI 遠距圓點、其他玩家精簡欄位、慢變欄位「有變才送」；
  // 舊前端（GitHub Pages 更新較慢時）維持全量欄位，僅省略 false/0 預設值（相容）。
  for (const client of clients){
    const s = scopeOf(client);
    const here = [...clients].filter(c => scopeKey(c) === scopeKey(client));
    const arenaM2 = s==="arena" ? arenaMatchOf(client) : null;
    const slim = (client.proto || 1) >= 2;
    const field = s.startsWith("zone:");
    const payload = { type:"state", scope:s, zone:client.char.zone,
      zoneName: s==="dungeon" ? (DUNGEONS[dungeonOf(client)?.kind]?.name || "副本")
        : s==="siege" ? "城邦攻城戰" : s==="arena" ? "🏟️ 競技場" : ZONES[client.char.zone].name,
      players: arenaM2 ? arenaM2.fighters.map(arenaPubFighter)
        : here.map(c => (slim && c !== client) ? pubCharOther(c.char) : pubChar(c.char)),
      arena: arenaSummary(arenaM2),
      arenaQueue: arenaQueue.some(q=>q.username===client.username)
        ? { size:arenaQueue.length,
            waitSec:Math.floor((now-arenaQueue.find(q=>q.username===client.username).joinedAt)/1000) }
        : null,
      monsters: monstersOf(client).map(m => {
        const far = slim && field && !m.boss && !m.worldBoss &&
          Math.hypot(m.x - client.char.x, m.y - client.char.y) > SYNC_AOI_R;
        if (!slim || far) return monsterPayload(m, now, far);
        // 靜態欄位只送一次：以簽名判斷重生/換圖後同 id 是否已換物種，換了就重送完整版
        client.monStatic = client.monStatic || new Map();
        const sig = [m.name, m.level, m.max, m.icon, m.temper || "", m.region || "",
          m.boss ? 1 : 0, m.worldBoss ? 1 : 0, m.tower ? 1 : 0].join("|");
        const seen = client.monStatic.get(m.id) === sig;
        if (!seen) client.monStatic.set(m.id, sig);
        return monsterPayload(m, now, false, seen);
      }),
      siege: siege ? { phase:siege.phase, crown:siege.crown,
        holdLeft: siege.phase==="hold" ? Math.max(0,Math.ceil((siege.holdUntil-now)/1000)) : 0,
        left: Math.max(0,Math.ceil((siege.endsAt-now)/1000)), castleOwner:state.castle.ownerName } : null,
      dungeon: s==="dungeon" ? { floor:dungeonOf(client)?.floor || 1,
        kind:dungeonOf(client)?.kind || "temple",
        name:DUNGEONS[dungeonOf(client)?.kind]?.name || "副本",
        party:!!dungeonOf(client)?.partyId,
        members:dungeonOf(client) ? dungeonPresent(dungeonOf(client)).map(c=>c.char.name) : [] } : null,
      worldBoss: { active:!!worldBoss, nextAt:state.worldBossNextAt },
      event: eventSummary(),
      lifeNodes: field ? lifeNodesPayload(client.char.zone) : [],
      region: field ? regionAt(client.char.x, client.char.y) : null,
      world: { w:WORLD.W, h:WORLD.H },
      party: (()=>{ const pid=partyOf.get(client.username); const p=pid&&parties.get(pid);
        return p ? { leader:p.leader, members:p.members.map(u=>state.characters[u]?.name||u) } : null; })(),
    };
    if (slim){
      // 慢變欄位有變才送，前端保留上一份（event 倒數靠 serverNow+收到時間推算，不受影響）。
      // world/party/region 前端未讀取，proto2 直接不送。
      delete payload.world; delete payload.party; delete payload.region;
      client.slowCache = client.slowCache || {};
      for (const k of ["lifeNodes", "event", "worldBoss"]){
        const v = payload[k];
        const sig = k === "event"
          ? JSON.stringify({ ...v, serverNow:0 }) : JSON.stringify(v);
        if (client.slowCache[k] === sig) delete payload[k];
        else client.slowCache[k] = sig;
      }
    }
    sendTo(client, payload);
  }
}, 100);
tickTimer.unref?.();

// ---------- WebSocket（RFC6455 最小實作，零依賴）----------
function wsAccept(req, socket){
  const key = req.headers["sec-websocket-key"];
  if (!key) return socket.destroy();
  const accept = crypto.createHash("sha1")
    .update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  const proto = req.headers["sec-websocket-protocol"];
  socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n" +
    `Sec-WebSocket-Accept: ${accept}\r\n` +
    (proto ? `Sec-WebSocket-Protocol: ${String(proto).split(",")[0].trim()}\r\n` : "") + "\r\n");
}
function wsSend(socket, text){
  if (socket.destroyed) return;
  const data = Buffer.from(text);
  let header;
  if (data.length < 126){ header = Buffer.from([0x81, data.length]); }
  else if (data.length < 65536){ header = Buffer.alloc(4); header[0]=0x81; header[1]=126; header.writeUInt16BE(data.length,2); }
  else { header = Buffer.alloc(10); header[0]=0x81; header[1]=127; header.writeBigUInt64BE(BigInt(data.length),2); }
  socket.write(Buffer.concat([header, data]));
}
function wsParser(socket, onText, onClose){
  let buf = Buffer.alloc(0);
  socket.on("data", chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2){
      const opcode = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126){ if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127){ if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 16384) return socket.destroy();
      const maskLen = masked ? 4 : 0;
      if (buf.length < off + maskLen + len) return;
      let payload = buf.subarray(off+maskLen, off+maskLen+len);
      if (masked){ const mask = buf.subarray(off, off+4);
        payload = Buffer.from(payload.map((b,i) => b ^ mask[i%4])); }
      buf = buf.subarray(off+maskLen+len);
      if (opcode === 8) return onClose();
      if (opcode === 9){ socket.write(Buffer.from([0x8a, 0])); continue; }
      if (opcode === 1) onText(payload.toString("utf8"));
    }
  });
  socket.on("close", onClose); socket.on("error", onClose);
}

// ---------- HTTP / REST ----------
const rate = new Map();
const loginFails = new Map(); // v4.3 登入失敗限流
function rateOk(ip){
  const now = Date.now(), arr = (rate.get(ip) || []).filter(t => now-t < 60000);
  arr.push(now); rate.set(ip, arr); return arr.length <= 240;
}
function json(res, code, obj){
  const headers = { "Content-Type":"application/json; charset=utf-8",
    "X-Content-Type-Options":"nosniff", "X-Frame-Options":"DENY",
    "Referrer-Policy":"no-referrer",
    "Access-Control-Allow-Headers":"Content-Type,Authorization,X-Admin-Token",
    "Access-Control-Allow-Methods":"GET,POST,OPTIONS", "Vary":"Origin" };
  if (res.__corsOrigin) headers["Access-Control-Allow-Origin"] = res.__corsOrigin;
  res.writeHead(code, headers);
  res.end(JSON.stringify(obj));
}
const readBody = (req, limit = 16384) => new Promise(resolve => {
  let s = ""; req.on("data", c => { s += c; if (s.length > limit) req.destroy(); });
  req.on("end", () => { try { resolve(JSON.parse(s || "{}")); } catch { resolve({}); } });
});
const authUser = req => verifySession((req.headers.authorization || "").replace("Bearer ", ""));
const validName = s => typeof s === "string" && /^[A-Za-z0-9_\u4e00-\u9fff]{2,16}$/.test(s);
const clientOf = username => [...clients].find(c => c.username === username);
const charByName = name => Object.values(state.characters).find(c => c.name === name);
function retentionPayload(ch){
  ensureDaily(ch); ensureWeekly(ch); ensurePass(ch);
  const weekly = WEEKLY.map(w => ({ id:w.id, name:w.name, need:w.need,
    progress:Math.min(ch[w.key], w.need), claimed:ch.weeklyClaimed.includes(w.id),
    ready:ch[w.key] >= w.need && !ch.weeklyClaimed.includes(w.id), reward:w.reward }));
  const tier = passTierOf(ch);
  const pass = { season:ch.passSeason, exp:ch.passExp, tier,
    tiers:PASS_TIERS.map((t,i) => ({ tier:i+1, exp:t.exp, reward:t.reward,
      claimed:ch.passClaimed.includes(i+1), ready:tier >= i+1 && !ch.passClaimed.includes(i+1) })),
    nextExp: tier < PASS_TIERS.length ? PASS_TIERS[tier].exp : null, premium:!!ch.passPremium };
  const dailyReady = DAILY.filter(d => ch[d.key] >= d.need && !ch.dailyClaimed.includes(d.id)).length;
  const claimable = dailyReady + weekly.filter(w=>w.ready).length + pass.tiers.filter(t=>t.ready).length;
  const nextMile = [3,7,14,30].find(n=>n>ch.signinStreak) || null;
  return { weekly, pass, claimable,
    signin:{ streak:ch.signinStreak, doneToday:ch.signinDate===todayStr(), nextMilestone:nextMile },
    dailyAllClear: ch.dailyClaimed.includes("allclear") };
}
function gardenPayload(ch){
  const now = Date.now();
  return ch.home.garden.map((g,i)=>{
    const sd = SEEDS.find(x=>x.id===g.seedId);
    return { plot:i, seedId:g.seedId, name:sd?.name||null, icon:sd?.icon||null,
      watered:g.watered, ready:!!sd && now>=g.readyAt,
      leftSec:sd ? Math.max(0,Math.ceil((g.readyAt-now)/1000)) : 0,
      progress:sd ? Math.min(1,Math.max(0,(now-g.plantedAt)/Math.max(1,g.readyAt-g.plantedAt))) : 0 };
  });
}
function homePayload(ch){
  const comfort = comfortOf(ch);
  return { grid:HOME_GRID, furniture:ch.home.furniture.map(f=>({ ...f,
      ...(()=>{ const c=FURNITURE.find(x=>x.id===f.fid);
        return { name:c.name, icon:c.icon, comfort:c.comfort }; })() })),
    catalog:FURNITURE, comfort, level:homeLevelOf(comfort),
    nextLevelAt:HOME_LEVELS[homeLevelOf(comfort)] ?? null,
    restPct:restBuffPct(comfort), restClaimedToday:ch.home.restDate===todayStr(),
    homeBuff:homeBuffOf(ch) ? { ...ch.homeBuff,
      leftSec:Math.max(0,Math.ceil((ch.homeBuff.until-Date.now())/1000)) } : null,
    garden:gardenPayload(ch),
    seeds:SEEDS.map(sd=>({ ...sd, count:ch.seeds[sd.id]||0 })),
    messages:ch.home.messages.slice(-20), likes:ch.home.likes };
}
function petPayload(ch){
  return { species:PET_SPECIES.map(sp=>({ ...sp,
      bonusPctAtLv1:petBonusPct(sp.id,1), bonusPctMax:petBonusPct(sp.id,PET_MAX_LV) })),
    eggPrice:PET_EGG_PRICE, eggs:ch.petEggs, activeId:ch.petActive,
    pets:ch.pets.map(p=>{ const sp=PET_SPECIES.find(x=>x.id===p.kind);
      return { ...p, stage:p.stage||0, speciesName:petStageName(p.kind,p.stage||0),
        icon:petStageIcon(p.kind,p.stage||0), bonus:sp.bonus, bonusDesc:sp.desc,
        evolveCost:(p.stage||0)<2 ? PET_EVOLVE_COST[p.stage||0] : null,
        nextForm:(p.stage||0)<2 ? PET_EVOLUTIONS[p.kind][p.stage||0][0] : null,
        bonusPct:petBonusPct(p.kind,p.lv,p.stage),
        expNeed:p.lv>=PET_MAX_LV ? null : petExpNeed(p.lv) }; }) };
}
function publicHome(ch){
  const comfort = comfortOf(ch);
  const p = activePetOf(ch);
  return { owner:ch.name, cls:ch.cls, level:ch.level, comfort,
    homeLevel:homeLevelOf(comfort), likes:ch.home.likes,
    furniture:ch.home.furniture.filter(f=>f.x!=null).map(f=>{
      const c=FURNITURE.find(x=>x.id===f.fid);
      return { fid:f.fid, name:c.name, icon:c.icon, x:f.x, y:f.y }; }),
    garden:gardenPayload(ch), messages:ch.home.messages.slice(-20),
    pet:p ? { kind:p.kind, name:p.name, lv:p.lv } : null };
}
// v3.6 新手任務鏈：5 步帶完前 5 分鐘，逐步發獎勵；可驗證的條件由伺服器把關
export const TUTORIAL_STEPS = [
  { id:"move",   title:"踏出第一步", hint:"用 WASD 或點地面移動，離開村莊安全區", reward:{ gold:100 } },
  { id:"kill",   title:"初試身手",   hint:"擊殺任意 1 隻怪物（點怪物或按空白鍵攻擊）", reward:{ gold:200, potions:5 },
    check:ch => ch.kills >= 1 },
  { id:"skill",  title:"施展技能",   hint:"按 1–4 施放一次技能，或按 E 喝一瓶藥水", reward:{ gold:200 } },
  { id:"level2", title:"成長之路",   hint:"升到 Lv2（打怪與主線任務都有經驗）", reward:{ gold:300, diamond:2 },
    check:ch => ch.level >= 2 },
  { id:"signin", title:"每日簽到",   hint:"開啟每日面板完成今日簽到，明天記得再來", reward:{ gold:500, diamond:5, scrolls:3 },
    check:ch => ch.signinDate === todayStr() || ch.signinDate === taipeiDateStr() },
];
export function tutorialPayload(ch){
  const step = Math.min(ch.tutorialStep || 0, TUTORIAL_STEPS.length);
  const cur = TUTORIAL_STEPS[step] || null;
  return { step, total:TUTORIAL_STEPS.length, done:!cur,
    current: cur ? { id:cur.id, title:cur.title, hint:cur.hint, reward:cur.reward,
      claimable: cur.check ? !!cur.check(ch) : true } : null };
}
// v3.6 回流獎勵：離線 3 天以上回來，依等級發一包補給（每 3 天最多一次）
export const RETURN_GAP_MS = 3 * 24 * 3600 * 1000;
export function checkReturnReward(ch, prevLoginAt, now = Date.now()){
  if (!ch || !prevLoginAt || now - prevLoginAt < RETURN_GAP_MS) return null;
  if (ch.lastReturnAt && now - ch.lastReturnAt < RETURN_GAP_MS) return null;
  const days = Math.floor((now - prevLoginAt) / 86400000);
  const reward = { days, gold:Math.min(5000, 500 + 100 * ch.level),
    diamond:5, potions:10, scrolls:3, at:now };
  ch.gold += reward.gold; ch.diamond += reward.diamond;
  ch.potions += reward.potions; ch.scrolls += reward.scrolls;
  ch.lastReturnAt = now; ch.returnPending = reward;
  return reward;
}
export function claimOffline(ch, prevAt, now = Date.now()){
  if (!ch || !prevAt) return null;
  const gapMs = now - prevAt;
  if (gapMs < 30*60*1000) return null;              // 離線未滿 30 分鐘不結算
  const hours = Math.min(12, gapMs/3600000);          // 上限 12 小時
  const reward = { hours:Math.round(hours*10)/10,
    exp:Math.floor(hours * ch.level * 120),
    gold:Math.floor(hours * ch.level * 40),
    potions:Math.floor(hours/2), at:now };
  ch.gold += reward.gold; ch.potions += reward.potions;
  ch.exp += reward.exp;
  while (ch.exp >= expNeed(ch.level)){ ch.exp -= expNeed(ch.level); ch.level++; }
  ch.offlinePending = reward;
  return reward;
}
export function ensureAbyssWeek(ch){
  const wk = weekKeyOf();
  if (ch.abyssWeek !== wk){ ch.abyssWeek = wk; ch.abyssWeekBest = 0; }
}
export function abyssLeaderboard(){
  return Object.values(state.characters)
    .map(c => { ensureAbyssWeek(c);
      return { name:c.name, level:c.level, weekBest:c.abyssWeekBest||0, best:c.abyssBest||0 }; })
    .filter(x => x.weekBest > 0)
    .sort((a,b) => b.weekBest - a.weekBest).slice(0, 10);
}
// v3.8 資料備份＋DB 期限防護：Render 免費 PostgreSQL 90 天到期刪庫
export function gmStats(){
  const chars = Object.values(state.characters);
  const accs = Object.values(state.accounts);
  const now = Date.now();
  const levelDist = [0,0,0,0,0,0,0,0];
  const classDist = {}, zoneDist = {};
  let goldTotal = 0, diamondTotal = 0;
  for (const c of chars){
    levelDist[Math.min(7, Math.floor((c.level||1)/10))]++;
    classDist[c.cls] = (classDist[c.cls]||0)+1;
    const zn = ZONES[c.zone]?.name || ("zone"+c.zone);
    zoneDist[zn] = (zoneDist[zn]||0)+1;
    goldTotal += c.gold||0; diamondTotal += c.diamond||0;
  }
  const days = [];
  for (let i=6;i>=0;i--){
    const d = taipeiDateStr(now - i*86400000);
    days.push({ date:d.slice(5),
      newAccounts:accs.filter(a=>a.createdAt && taipeiDateStr(a.createdAt)===d).length,
      active:accs.filter(a=>a.lastLoginAt && taipeiDateStr(a.lastLoginAt)===d).length });
  }
  return { levelDist, classDist, zoneDist, goldTotal, diamondTotal,
    avgLevel:chars.length ? Math.round(chars.reduce((a,c)=>a+(c.level||1),0)/chars.length*10)/10 : 0,
    maxLevel:chars.reduce((a,c)=>Math.max(a,c.level||1),0),
    new7d:accs.filter(a=>a.createdAt && now-a.createdAt<7*86400000).length,
    active7d:accs.filter(a=>a.lastLoginAt && now-a.lastLoginAt<7*86400000).length,
    days };
}
export function backupStatus(now = Date.now()){
  const envCreated = Date.parse(process.env.DB_CREATED_AT || "");
  const earliestAccount = Math.min(...Object.values(state.accounts)
    .map(a => a.createdAt || Infinity), Infinity);
  const createdAt = Number.isFinite(envCreated) ? envCreated
    : Math.min(state.meta?.createdAt || now,
        Number.isFinite(earliestAccount) ? earliestAccount : now);
  const ageDays = Math.floor((now - createdAt) / 86400000);
  const daysLeft = 90 - ageDays;
  return { storage:storage.kind, createdAt, ageDays, daysLeft,
    createdAtSource: Number.isFinite(envCreated) ? "DB_CREATED_AT 環境變數" : "存檔/帳號建立時間估算",
    lastBackupAt: state.meta?.lastBackupAt || 0,
    lastRestoreAt: state.meta?.lastRestoreAt || 0,
    backupAgeDays: state.meta?.lastBackupAt
      ? Math.floor((now - state.meta.lastBackupAt) / 86400000) : null,
    warning: storage.kind !== "postgres" ? "local"
      : daysLeft <= 10 ? "critical" : daysLeft <= 25 ? "warn" : "ok" };
}
function mePayload(ch){
  ensureDaily(ch);
  const pid = partyOf.get(ch.username), p = pid && parties.get(pid);
  return { character:ch, guild:(()=>{ const g=guildOf(ch); if(g)ensureGuildQuest(g); return g; })(),
    guildQuest:(()=>{ const g=guildOf(ch); return g?{ kills:g.questKills||0, target:guildQuestTarget(g),
      claimed:ch.guildQuestClaimDate===todayStr(), points:ch.guildPoints||0, shop:GUILD_SHOP }:null; })(),
    castle:state.castle,
    worldBoss:{ active:!!worldBoss, nextAt:state.worldBossNextAt },
    siege: siege ? { phase:siege.phase, guildId:siege.guildId } : null,
    party: p ? { leader:p.leader, members:p.members.map(u=>state.characters[u]?.name||u) } : null,
    partyInvite: partyInvites.get(ch.username) || null,
    inviteCount: ch.inviteCount||0, gearSet: gearSetInfo(ch),
    friends: (ch.friends||[]).map(un => { const f = state.characters[un];
      return f ? { name:f.name, level:f.level, online:!!clientOf(un) } : null; }).filter(Boolean),
    guilds: Object.values(state.guilds).map(g=>({ id:g.id, name:g.name, level:g.level, members:g.members.length })),
    atk:atkOf(ch), def:defOf(ch), maxHp:maxHp(ch), maxMp:maxMp(ch), expNeed:expNeed(ch.level),
    retention: retentionPayload(ch), tutorial: tutorialPayload(ch), returnPending: ch.returnPending || null, offlinePending: ch.offlinePending || null,
    season: { key:seasonKeyOf(), siegeBoard:siegeSeasonBoard(),
      paragon:ch.paragon||0, paragonExp:ch.paragonExp||0 },
    abyss: (()=>{ ensureAbyssWeek(ch); return { coins:ch.abyssCoins||0,
      shards:ch.riftShards||0, best:ch.abyssBest||0, weekBest:ch.abyssWeekBest||0,
      shop:ABYSS_SHOP, leaderboard:abyssLeaderboard() }; })(),
    awakening: { current: ch.awakening || "", options: AWAKENINGS[ch.cls] || [],
      needLevel:60, costGold:100000, costShards:20 },
    treasure: (()=>{ ensureTreasure(ch); return { maps:ch.treasureMaps,
      claimedToday: ch.treasureDate === todayStr(), digs:ch.treasureDigs,
      total:ch.treasureTotal, best:ch.treasureBest, chestKills:ch.treasureChestKills,
      leaderboard:treasureLeaderboard() }; })(),
    dungeonParty: (()=>{ const pid=partyOf.get(ch.username);
      const d = pid ? [...dungeons.values()].find(x=>x.partyId===pid) : null;
      return d ? { floor:d.floor, kind:d.kind||"temple",
        name:DUNGEONS[d.kind]?.name||"副本", leader:state.characters[d.leader]?.name||d.leader,
        present:dungeonPresent(d).map(c=>c.char.name), isMember:d.members.has(ch.username) } : null; })(),
    crafting:{ materials:Object.entries(MATERIALS).map(([id,m])=>({id,...m,count:ch.mats[id]||0})),
      dismantleYield:DISMANTLE_YIELD,
      recipes:Object.entries(CRAFT_RECIPES).map(([rar,r])=>({rar,...r})) },
    appearance:{ title:ch.title, titleName:titleNameOf(ch),
      titles:TITLES.map(t=>({id:t.id,name:t.name,desc:t.desc,unlocked:titleUnlocked(ch,t.id)})),
      palette:ch.palette,
      palettes:PALETTES.map(p=>({id:p.id,name:p.name,color:p.color,cost:p.cost,event:!!p.event,
        owned:ch.palettes.includes(p.id)})) },
    life: lifePayload(ch), home: homePayload(ch), pet: petPayload(ch), event: eventPayload(ch),
    arena: arenaPayload(ch),
    enhanceRate: ch.weaponPlus<6 ? 1 : Math.max(0.35, 0.9-(ch.weaponPlus-6)*0.15),
    enhanceCost: 100 + ch.weaponPlus*80, version:VERSION };
}
function mainQuestProgress(ch, q){
  if (!q) return 0;
  if (q.type==="kills") return ch.kills;
  if (q.type==="items") return ch.inv.length + Object.values(ch.equipped).filter(Boolean).length;
  if (q.type==="commissions") return ch.commissionsDone;
  if (q.type==="level") return ch.level;
  if (q.type==="codex") return Object.values(ch.codex).filter(v=>v>=3).length;
  if (q.type==="cloudKills") return ch.cloudKills||0;
  if (q.type==="onsenClears") return ch.onsenClears||0;
  if (q.type==="riftKills") return ch.riftKills||0;
  if (q.type==="riftShards") return ch.riftShardsTotal||0;
  if (q.type==="templeKills") return ch.templeKills||0;
  if (q.type==="templeSeals") return ch.templeSealsTotal||0;
  return 0;
}

// GM 驗證：ADMIN_TOKEN 環境變數（未設定或太短＝後台停用，絕不預設弱密碼）
const adminToken = () => process.env.ADMIN_TOKEN || "";
const adminEnabled = () => adminToken().length >= 8;
function tokenEq(a, b){
  const ha = crypto.createHash("sha256").update(String(a)).digest();
  const hb = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
const adminFails = new Map(); // ip -> [失敗時間]，10 分鐘內失敗 10 次鎖定
function adminAuth(req, res){
  if (!adminEnabled()){
    json(res, 503, { error:"GM 後台未啟用：請先在伺服器環境變數設定 ADMIN_TOKEN（至少 8 字）" });
    return false;
  }
  const ip = req.socket.remoteAddress || "?";
  const now = Date.now();
  const fails = (adminFails.get(ip) || []).filter(t => now-t < 10*60*1000);
  if (fails.length >= 10){
    adminFails.set(ip, fails);
    json(res, 429, { error:"GM 登入失敗次數過多，請 10 分鐘後再試" });
    return false;
  }
  if (!tokenEq(req.headers["x-admin-token"] || "", adminToken())){
    fails.push(now); adminFails.set(ip, fails);
    json(res, 401, { error:"GM token 不正確" });
    return false;
  }
  adminFails.delete(ip);
  return true;
}
const GRANT_CAPS = { gold:1000000, diamond:10000, seal:10000 };
function kickClient(client, text){
  if (!client) return false;
  eventTo(client, "kick", text);
  setTimeout(() => client.socket.destroy(), 60); // 讓訊息先送出；close 處理器負責清理
  return true;
}
function adminPlayerRow(ch){
  const acc = state.accounts[ch.username] || {};
  return { name:ch.name, username:ch.username, cls:ch.cls, clsName:CLASSES[ch.cls]?.name || ch.cls,
    level:ch.level, gold:ch.gold, diamond:ch.diamond, seal:ch.seal, kills:ch.kills,
    guildName:guildOf(ch)?.name || null, online:!!clientOf(ch.username),
    banned:!!acc.banned, banReason:acc.banReason || "", lastLoginAt:acc.lastLoginAt || 0 };
}

export function createServer(){
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    res.__corsOrigin = corsOriginFor(req.headers.origin);
    if (req.method === "OPTIONS") return json(res, 204, {});
    if (!rateOk(req.socket.remoteAddress || "?")) return json(res, 429, { error:"too many requests" });
    const body = req.method === "POST" ? await readBody(req, url.pathname === "/api/admin/restore" ? 20*1024*1024 : 16384) : {};
    let user = authUser(req);
    if (user && state.accounts[user]?.banned) user = null; // 被封帳號既有 token 一律失效
    const ch = user ? migrateChar(state.characters[user]) : null;
    const need = () => { if (!ch){ json(res, 401, { error:"請先登入並建立角色" }); return true; } return false; };
    const ok = (extra={}) => json(res, 200, { ok:true, ...extra, me: ch ? mePayload(ch) : undefined });

    if (url.pathname === "/health")
      return json(res, 200, { ok:true, version:VERSION, storage:storage.kind, ccu:clients.size,
        monsters:fieldMonsters.reduce((a,l)=>a+l.length,0), uptime:Math.floor(process.uptime()) });

    if (url.pathname === "/api/client-error" && req.method === "POST"){
      // v3.5 前端錯誤回報：需登入（防灌水）、同帳號同訊息 60 秒去重、只留最近 100 筆
      if (!user) return json(res, 401, { error:"請先登入" });
      const kind = ["draw","error","rejection"].includes(body.kind) ? body.kind : "error";
      const message = String(body.message || "").slice(0, 300);
      if (!message) return json(res, 400, { error:"message required" });
      if (message.includes("ResizeObserver loop")) // 瀏覽器良性通知，非遊戲錯誤
        return json(res, 200, { ok:true, ignored:true });
      const now = Date.now();
      const dup = state.clientErrors.some(e => e.user === user && e.message === message && now - e.at < 60000);
      if (!dup){
        state.clientErrors.push({ at:now, user, kind, message,
          version:String(body.version || "").slice(0, 16),
          zone:String(body.zone || "").slice(0, 32),
          ua:String(req.headers["user-agent"] || "").slice(0, 120) });
        if (state.clientErrors.length > 100) state.clientErrors.splice(0, state.clientErrors.length - 100);
        save();
      }
      return json(res, 200, { ok:true, deduped:dup });
    }
    if (url.pathname === "/api/register" && req.method === "POST"){
      if (!validName(body.username) || typeof body.password !== "string" || body.password.length < 6)
        return json(res, 400, { error:"帳號 2-16 字、密碼至少 6 字" });
      if (state.accounts[body.username]) return json(res, 409, { error:"帳號已存在" });
      const inviter = (typeof body.invite === "string" && body.invite !== body.username
        && state.accounts[body.invite] && state.characters[body.invite]) ? body.invite : "";
      state.accounts[body.username] = { ...hashPw(body.password), banned:false, banReason:"", bannedAt:0, lastLoginAt:0, sessionEpoch:0, createdAt:Date.now(), invitedBy:inviter }; save();
      return json(res, 201, { ok:true });
    }
    if (url.pathname === "/api/login" && req.method === "POST"){
      const acc = state.accounts[body.username];
      const failKey = (req.socket.remoteAddress||"?") + "|" + String(body.username||"");
      const fails = (loginFails.get(failKey) || []).filter(t => Date.now()-t < 600000);
      if (fails.length >= 10)
        return json(res, 429, { error:"登入失敗次數過多，請 10 分鐘後再試" });
      if (!acc || hashPw(String(body.password||""), acc.salt).hash !== acc.hash){
        fails.push(Date.now()); loginFails.set(failKey, fails);
        return json(res, 401, { error:"帳號或密碼錯誤" });
      }
      loginFails.delete(failKey);
      if (acc.banned)
        return json(res, 403, { error:"此帳號已被封鎖"+(acc.banReason?`（${acc.banReason}）`:"")+"，如有疑問請聯絡管理員" });
      const prevLoginAt = acc.lastLoginAt || 0;
      acc.lastLoginAt = Date.now();
      const retCh = state.characters[body.username]
        ? migrateChar(state.characters[body.username]) : null;
      const returnReward = retCh ? checkReturnReward(retCh, prevLoginAt) : null;
      const offlineReward = retCh ? claimOffline(retCh, retCh.lastOfflineAt || prevLoginAt) : null;
      if (retCh) retCh.lastOfflineAt = Date.now();
      save();
      const token = signSession(body.username);
      return json(res, 200, { token, hasCharacter: !!state.characters[body.username], returnReward, offlineReward });
    }
    if (url.pathname === "/api/character" && req.method === "POST"){
      if (!user) return json(res, 401, { error:"請先登入" });
      if (state.characters[user]) return json(res, 200, { character: migrateChar(state.characters[user]) });
      if (!validName(body.name) || !CLASSES[body.cls]) return json(res, 400, { error:"角色名或職業不合法" });
      if (Object.values(state.characters).some(c => c.name === body.name))
        return json(res, 409, { error:"角色名已被使用（全世界唯一）" });
      const newCh = makeCharacter(user, body.name, body.cls);
      const invBy = state.accounts[user]?.invitedBy;
      if (invBy && state.characters[invBy]){ // v4.9 邀請獎勵：雙方鑽石＋自動好友
        const invCh = migrateChar(state.characters[invBy]);
        newCh.diamond = (newCh.diamond||0) + 30;
        newCh.potions = (newCh.potions||0) + 10;
        invCh.diamond = (invCh.diamond||0) + 30;
        invCh.inviteCount = (invCh.inviteCount||0) + 1;
        const tier = {1:50,3:150,5:300,10:800}[invCh.inviteCount]; // v8.76 邀請階梯獎勵
        if (tier){ invCh.diamond += tier; invCh.gold += tier*100; }
        if (!newCh.friends.includes(invBy)) newCh.friends.push(invBy);
        if (!invCh.friends.includes(user) && invCh.friends.length < 50) invCh.friends.push(user);
        for (const c of clients.values())
          if (c.username === invBy)
            eventTo(c, "social", `🎁 你邀請的 ${newCh.name} 加入了蒼穹盟約！邀請獎勵 +30 鑽石`);
        save();
      }
      return json(res, 201, { character: newCh });
    }
    if (url.pathname === "/api/me"){
      if (need()) return;
      // 自動登入不經 /api/login：用帳號上次登入時間判斷回流（發放後更新時間避免重複）
      const acc = state.accounts[user];
      if (acc && checkReturnReward(ch, acc.lastLoginAt || 0)){ acc.lastLoginAt = Date.now(); save(); }
      if (claimOffline(ch, ch.lastOfflineAt || 0)){ ch.lastOfflineAt = Date.now(); save(); }
      return json(res, 200, mePayload(ch));
    }
    if (url.pathname === "/api/tutorial" && req.method === "POST"){
      if (need()) return;
      const step = ch.tutorialStep || 0, cur = TUTORIAL_STEPS[step];
      if (!cur) return json(res, 400, { error:"新手任務已全部完成" });
      if (cur.check && !cur.check(ch)) return json(res, 400, { error:"尚未達成："+cur.hint });
      for (const [k,v] of Object.entries(cur.reward)) ch[k] = (ch[k] || 0) + v;
      ch.tutorialStep = step + 1; save();
      return ok({ text:`🎓 新手任務「${cur.title}」完成！獎勵已發放`,
        tutorial:tutorialPayload(ch) });
    }
    if (url.pathname === "/api/awaken" && req.method === "POST"){
      if (need()) return;
      const opt = (AWAKENINGS[ch.cls]||[]).find(a => a.id === body.id);
      if (!opt) return json(res, 400, { error:"覺醒路線不存在" });
      if (ch.awakening) return json(res, 400, { error:"已完成覺醒，無法更改路線" });
      if (ch.level < 60) return json(res, 400, { error:`需要 Lv60 才能覺醒（目前 Lv${ch.level}）` });
      if (ch.gold < 100000 || (ch.riftShards||0) < 20)
        return json(res, 400, { error:"需要 100,000 金＋20 裂隙碎片" });
      ch.gold -= 100000; ch.riftShards -= 20; ch.awakening = opt.id;
      ch.hp = maxHp(ch); save();
      broadcast({ type:"event", kind:"announce",
        text:`🌟【全服公告】${ch.name} 覺醒為【${opt.name}】！${opt.desc}` });
      return ok({ text:`🌟 覺醒成功！成為【${opt.name}】，${opt.desc}，生命全回復` });
    }
    if (url.pathname === "/api/pk/toggle" && req.method === "POST"){ // v8.76 PK紅名
      if (need()) return;
      ch.pkMode=!ch.pkMode; save();
      return ok({ text:ch.pkMode?"🔴 PK模式開啟：攻擊玩家將變紅名，死亡可能掉裝！":"🟢 PK模式關閉" });
    }
    if (url.pathname === "/api/autohunt" && req.method === "POST"){ // v8.76 自動狩獵設定
      if (need()) return;
      ch.autoPotionPct=body.pct||50; save();
      return ok({ text:`🤖 自動狩獵：血量低於 ${ch.autoPotionPct}% 自動喝藥水` });
    }
    if (url.pathname === "/api/siege/claim" && req.method === "POST"){ // v8.76 攻城戰
      if (need()) return;
      if (!ch.guildId) return json(res,400,{error:"需要加入公會才能攻城"});
      const today=new Date().toDateString();
      if (ch.siegeDay===today) return json(res,400,{error:"今天已參加攻城戰"});
      ch.siegeDay=today;
      const gold=5000+ch.level*100, diamond=20;
      ch.gold+=gold; ch.diamond+=diamond; save();
      return ok({ text:`🏰 攻城戰勝利！城主稅收金幣 +${gold}、鑽石 +${diamond}` });
    }
    if (url.pathname === "/api/card/draw" && req.method === "POST"){ // v8.76 變身卡/娃娃抽卡
      if (need()) return;
      if (ch.diamond<30) return json(res,400,{error:"鑽石不足（30鑽一抽）"});
      ch.diamond-=30;
      const pool=["🐺 狼人變身卡","🦇 吸血鬼變身卡","🐉 幼龍娃娃","🧚 精靈娃娃","👹 鬼王變身卡","🦄 獨角獸娃娃"];
      const card=pool[Math.floor(Math.random()*pool.length)];
      ch.cards=ch.cards||[]; ch.cards.push(card); save();
      return ok({ text:`🎴 抽到【${card}】！已收藏 ${ch.cards.length} 張` });
    }
    if (url.pathname === "/api/transform" && req.method === "POST"){ // v8.76 變身系統
      if (need()) return;
      if (ch.transformUntil && ch.transformUntil>Date.now())
        return json(res,400,{error:"變身中"});
      if (ch.transformCd && ch.transformCd>Date.now())
        return json(res,400,{error:"變身冷卻中"});
      const form={knight:"⚜️ 聖騎士形態",ranger:"🌪️ 疾風獵手形態",warlock:"😈 魔王形態",monarch:"👑 帝王形態",assassin:"🌑 影主形態"}[ch.cls]||"覺醒形態";
      ch.transformUntil=Date.now()+30000; ch.transformCd=Date.now()+120000; save();
      return ok({ text:`✨ 變身【${form}】30 秒，攻擊 +30%！` });
    }
    if (url.pathname === "/api/dungeon/ticket" && req.method === "POST"){ // v8.76 副本門票
      if (need()) return;
      const today=new Date().toDateString();
      if (ch.dungeonTicketDay!==today){ ch.dungeonTicketDay=today; ch.dungeonTickets=3; }
      if (ch.dungeonTickets<=0){
        if (ch.diamond<10) return json(res,400,{error:"今日免費次數用完，鑽石不足買門票"});
        ch.diamond-=10; ch.dungeonTickets=1; save();
        return ok({ text:"🎟️ 用 10 鑽石買了 1 張副本門票" }); }
      ch.dungeonTickets--; save();
      return ok({ text:`🎟️ 使用副本門票，今日剩 ${ch.dungeonTickets} 次` });
    }
    if (url.pathname === "/api/dungeon/difficulty" && req.method === "POST"){ // v8.76 難度獎勵
      if (need()) return;
      const diff=body.diff||"normal";
      const mul={normal:1,hard:2,hell:4}[diff]||1;
      const gold=1000*mul, diamond=5*mul;
      ch.gold+=gold; ch.diamond+=diamond; save();
      return ok({ text:`⚔️ 副本${diff==="hell"?"地獄":diff==="hard"?"困難":"普通"}通關獎勵：金幣 +${gold}、鑽石 +${diamond}` });
    }
    if (url.pathname === "/api/newbie/claim" && req.method === "POST"){ // v8.76 新手禮包
      if (need()) return;
      if (ch.newbieClaimed) return json(res,400,{error:"新手禮包已領取"});
      ch.newbieClaimed=true;
      ch.gold+=10000; ch.diamond+=50; ch.potions=(ch.potions||0)+20; save();
      return ok({ text:"🎁 新手禮包：金幣 +10000、鑽石 +50、藥水 +20！跟著主線走，傳送門在地圖上下方。" });
    }
    if (url.pathname === "/api/quest/claimall" && req.method === "POST"){ // v8.76 任務一鍵全領
      if (need()) return;
      ensureDaily(ch); ensureWeekly(ch); ensurePass(ch);
      let n=0;
      for (const d of DAILY) if (ch[d.key]>=d.need && !ch.dailyClaimed.includes(d.id)){
        ch.dailyClaimed.push(d.id); grantReward(ch,d.reward); grantPassExp(ch,20); n++; }
      for (const w of WEEKLY) if (ch[w.key]>=w.need && !ch.weeklyClaimed.includes(w.id)){
        ch.weeklyClaimed.push(w.id); grantReward(ch,w.reward); grantPassExp(ch,80); n++; }
      const tier=passTierOf(ch);
      for (let i=1;i<=tier;i++) if (!ch.passClaimed.includes(i)){
        ch.passClaimed.push(i); grantReward(ch,PASS_TIERS[i-1].reward); n++; }
      if (!n) return json(res,400,{error:"目前沒有可領取的任務獎勵"});
      save(); return ok({ text:`📜 一鍵全領完成：${n} 項任務獎勵` });
    }
    if (url.pathname === "/api/tower/claim" && req.method === "POST"){ // v8.76 每日挑戰塔
      if (need()) return;
      const today = new Date().toDateString();
      if (ch.towerDay === today) return json(res,400,{error:"今天已挑戰挑戰塔"});
      ch.towerDay = today;
      const floor = Math.min(30, 1 + Math.floor(ch.level/3) + Math.floor(Math.random()*5));
      const gold = floor*300, diamond = Math.floor(floor/2);
      ch.gold += gold; ch.diamond += diamond; save();
      return ok({ text:`🗼 每日挑戰塔爬到 ${floor} 層：金幣 +${gold}、鑽石 +${diamond}` });
    }
    if (url.pathname === "/api/guildwar/claim" && req.method === "POST"){ // v8.76 公會戰週獎勵
      if (need()) return;
      const g = guildOf(ch);
      if (!g) return json(res,400,{error:"先加入公會"});
      const week = Math.floor(Date.now()/(7*86400000));
      if (ch.guildWarWeek === week) return json(res,400,{error:"本週公會戰獎勵已領"});
      ch.guildWarWeek = week;
      const gold = 2000 + g.level*1000, diamond = 10 + g.level*5;
      ch.gold += gold; ch.diamond += diamond; save();
      return ok({ text:`⚔️ 公會戰週獎勵【${g.name} Lv.${g.level}】：金幣 +${gold}、鑽石 +${diamond}` });
    }
    if (url.pathname === "/api/arena/season" && req.method === "POST"){ // v8.76 競技場賽季獎勵
      if (need()) return;
      const rating = ch.pvp?.rating || 1000;
      const week = Math.floor(Date.now()/(7*86400000));
      if (ch.arenaSeasonWeek === week) return json(res,400,{error:"本週賽季獎勵已領"});
      ch.arenaSeasonWeek = week;
      const diamond = Math.max(5, Math.floor((rating-900)/20));
      ch.diamond += diamond; save();
      return ok({ text:`🏟️ 競技場賽季獎勵（積分 ${rating}）：鑽石 +${diamond}` });
    }
    if (url.pathname === "/api/pet/train" && req.method === "POST"){ // v8.76 寵物訓練師
      if (need()) return;
      if (ch.zone !== 7) return json(res,400,{error:"寵物訓練師在蒼穹之城"});
      const p = activePetOf(ch);
      if (!p) return json(res,400,{error:"先孵化並啟用寵物"});
      if (ch.gold < 500) return json(res,400,{error:"訓練需 500 金"});
      ch.gold -= 500; p.lv = (p.lv||1)+1; save();
      return ok({ text:`🐾 訓練師特訓完成：${p.name} Lv.${p.lv}（進化請到寵物頁）` });
    }
    if (url.pathname === "/api/retention/claim" && req.method === "POST"){ // v8.76 留人每日鏈
      if (need()) return;
      const today = new Date().toDateString();
      if (ch.retentionDay === today) return json(res,400,{error:"今天已領留人獎勵，明天再來"});
      const yesterday = new Date(Date.now()-86400000).toDateString();
      ch.retentionStreak = ch.retentionDay === yesterday ? (ch.retentionStreak||0)+1 : 1;
      ch.retentionDay = today;
      const day = Math.min(7, ch.retentionStreak);
      const gold = day*800, diamond = day*3;
      ch.gold += gold; ch.diamond += diamond;
      if (day===7){ ch.weaponScroll=(ch.weaponScroll||0)+1; ch.armorScroll=(ch.armorScroll||0)+1; }
      save();
      return ok({ text:`🎯 連續登入第 ${ch.retentionStreak} 天：金幣 +${gold}、鑽石 +${diamond}${day===7?"、武器卷+1、防具卷+1":""}` });
    }
    if (url.pathname === "/api/shout" && req.method === "POST"){ // v8.76 世界喊話
      if (need()) return;
      const text = String(body.text||"").slice(0,80).trim();
      if (!text) return json(res,400,{error:"喊話內容不能空"});
      if (ch.gold < 100) return json(res,400,{error:"世界喊話需 100 金"});
      ch.gold -= 100; ledger(ch.id,"gold",-100,"shout"); save();
      broadcast({ type:"chat", from:"📢"+ch.name, text });
      return ok({ text:"📢 世界喊話已送出" });
    }
    if (url.pathname === "/api/treasure/claim" && req.method === "POST"){
      if (need()) return;
      ensureTreasure(ch);
      if (ch.treasureDate === todayStr())
        return json(res, 400, { error:"今日藏寶圖已領取，明天再來" });
      ch.treasureDate = todayStr(); ch.treasureMaps += 3; save();
      return ok({ text:`🗺️ 領取每日藏寶圖 x3（持有 ${ch.treasureMaps} 張）` });
    }
    if (url.pathname === "/api/treasure/dig" && req.method === "POST"){
      if (need()) return;
      ensureTreasure(ch);
      if (ch.treasureMaps <= 0)
        return json(res, 400, { error:"沒有藏寶圖，先領取每日藏寶圖" });
      ch.treasureMaps--; ch.treasureDigs++;
      const roll = Math.random();
      let text;
      if (roll < 0.15){
        const hp = Math.floor(600 + ch.level * 180);
        const chest = { id:"m"+(++monSeq), name:"寶箱怪", level:ch.level,
          hp, max:hp, atk:Math.floor(8 + ch.level * 1.2),
          exp:Math.floor(120 + ch.level * 60), icon:"🎁", zone:ch.zone,
          boss:false, temper:"aggro", treasureChest:true,
          x:Math.max(60,Math.min(2080,ch.x + 90)), y:Math.max(60,Math.min(1280,ch.y + 40)),
          cd:0, stunUntil:0, flashUntil:0, atkAt:0, participants:new Set() };
        chest.homeX = chest.x; chest.homeY = chest.y;
        initMonsterAI(chest); fieldMonsters[ch.zone].push(chest);
        text = "🎁 挖到寶箱怪！它就在你旁邊，擊敗它拿 8 鑽＋5 印章！";
      } else if (roll < 0.25){
        const gear = makeItem(ch.level, RARITIES[Math.random()<0.3?4:3]);
        ch.inv.push(gear);
        const gold = Math.floor(ch.level * 150); ch.gold += gold;
        ch.treasureTotal += gold; ch.treasureBest = Math.max(ch.treasureBest, gold);
        ledger(ch.id,"gold",gold,"treasure");
        text = `💎 史詩寶藏！+${gold} 金，挖出【${gear.rarName}】${gear.icon}${gear.name}！`;
      } else if (roll < 0.55){
        const gold = Math.floor(ch.level * (200 + Math.random()*150));
        ch.gold += gold; ch.diamond += 3; ch.seal += 3;
        ch.treasureTotal += gold; ch.treasureBest = Math.max(ch.treasureBest, gold);
        ledger(ch.id,"gold",gold,"treasure"); ledger(ch.id,"diamond",3,"treasure");
        text = `✨ 稀有寶藏！+${gold} 金、+3 鑽、+3 印章`;
      } else {
        const gold = Math.floor(ch.level * (80 + Math.random()*80));
        ch.gold += gold; ch.potions += 3;
        ch.treasureTotal += gold; ch.treasureBest = Math.max(ch.treasureBest, gold);
        ledger(ch.id,"gold",gold,"treasure");
        text = `🪙 挖到金幣袋！+${gold} 金、+3 藥水`;
      }
      save(); return ok({ text });
    }
    if (url.pathname === "/api/abyss/shop" && req.method === "POST"){
      if (need()) return;
      const item = ABYSS_SHOP.find(x => x.id === body.item);
      if (!item) return json(res, 400, { error:"商品不存在" });
      if ((ch.abyssCoins||0) < item.coins || (ch.riftShards||0) < item.shards)
        return json(res, 400, { error:`需要 ${item.coins} 深淵幣${item.shards?`＋${item.shards} 裂隙碎片`:""}` });
      ch.abyssCoins -= item.coins; ch.riftShards -= item.shards;
      let text = `🕳️ 兌換「${item.name}」成功`;
      if (item.reward.gear){
        const gear = makeItem(ch.level, RARITIES[Math.random()<0.3?4:3], null, 0, "星淵");
        ch.inv.push(gear); text += `：【${gear.rarName}】${gear.icon}${gear.name}`;
      } else for (const [k,v] of Object.entries(item.reward)) ch[k] = (ch[k]||0) + v;
      save(); return ok({ text });
    }
    if (url.pathname === "/api/offline-ack" && req.method === "POST"){
      if (need()) return;
      ch.offlinePending = null; save();
      return json(res, 200, { ok:true });
    }
    if (url.pathname === "/api/return-ack" && req.method === "POST"){
      if (need()) return;
      ch.returnPending = null; save();
      return ok({});
    }
    // ----- 裝備 -----
    if (url.pathname === "/api/equip" && req.method === "POST"){
      if (need()) return;
      const idx = ch.inv.findIndex(i => i.id === body.itemId);
      if (idx < 0) return json(res, 400, { error:"物品不存在" });
      const [item] = ch.inv.splice(idx,1);
      const slot = item.slot || "weapon";
      if (ch.equipped[slot]) ch.inv.push(ch.equipped[slot]);
      ch.equipped[slot] = item;
      if (slot === "weapon") ch.weaponPlus = 0;
      ch.hp = Math.min(ch.hp, maxHp(ch)); save();
      return ok({ text:`🛡️ 穿上【${item.rarName}】${item.name}` });
    }
    if (url.pathname === "/api/unequip" && req.method === "POST"){
      if (need()) return;
      const slot = body.slot;
      if (!["weapon","armor","accessory"].includes(slot) || !ch.equipped[slot])
        return json(res, 400, { error:"該欄位沒有裝備" });
      ch.inv.push(ch.equipped[slot]); ch.equipped[slot] = null;
      if (slot === "weapon") ch.weaponPlus = 0;
      save(); return ok();
    }
    if (url.pathname === "/api/enhance" && req.method === "POST"){
      if (need()) return;
      const slot = body.slot === "armor" ? "armor" : "weapon"; // v8.76 強化卷軸
      if (!ch.equipped[slot]) return json(res, 400, { error:slot==="armor"?"先穿上防具再強化":"先穿上武器再強化" });
      const plusKey = slot==="armor" ? "armorPlus" : "weaponPlus";
      const scrollKey = slot==="armor" ? "armorScroll" : "weaponScroll";
      ch[plusKey] = ch[plusKey]||0; ch[scrollKey] = ch[scrollKey]||0;
      ch.blessScroll = ch.blessScroll||0; ch.protectScroll = ch.protectScroll||0;
      if (ch[scrollKey] < 1) return json(res, 400, { error:`沒有${slot==="armor"?"防具":"武器"}強化卷（商人・小梅販售、菁英/BOSS 掉落）` });
      if (body.useBless && ch.blessScroll < 1) return json(res, 400, { error:"沒有祝福卷" });
      if (body.useProtect && ch.protectScroll < 1) return json(res, 400, { error:"沒有保護卷" });
      const cost = 100 + ch[plusKey]*80;
      if (ch.gold < cost) return json(res, 400, { error:`金幣不足，強化需 ${cost} 金` });
      ch[scrollKey]--; if (body.useBless) ch.blessScroll--; if (body.useProtect) ch.protectScroll--;
      ch.gold -= cost; ledger(ch.id,"gold",-cost,"enhance");
      ensureWeekly(ch); ch.weeklyEnhance++;
      const nearSmith = Math.hypot(ch.x-2072, ch.y-1640) < 320;
      let rate = ch[plusKey]<6 ? 1 : Math.max(0.35, 0.9-(ch[plusKey]-6)*0.15);
      if (body.useBless) rate = Math.min(1, rate + 0.2);
      if (nearSmith) rate = Math.min(1, rate + 0.05);
      let success = Math.random() < rate;
      if (success) ch[plusKey]++;
      else if (!body.useProtect) ch[plusKey] = Math.max(6, ch[plusKey]-1);
      save();
      return ok({ success, rate, weaponPlus:ch.weaponPlus, armorPlus:ch.armorPlus,
        text: success ? `🔨 強化成功！${slot==="armor"?"防具":"武器"} +${ch[plusKey]}`
          : `💥 強化失敗，${body.useProtect?"保護卷生效不降級":"降回 +"+ch[plusKey]}（成功率 ${Math.round(rate*100)}%）` });
    }
    if (url.pathname === "/api/reroll" && req.method === "POST"){
      if (need()) return;
      if (body.itemId && ch.lifeInv.some(i=>i.id===body.itemId))
        return json(res, 400, { error:"生活物品沒有詞綴，不能洗練" });
      const item = ch.inv.find(i=>i.id===body.itemId) || ch.equipped.weapon;
      if (!item) return json(res, 400, { error:"先選取物品或穿上武器" });
      if (item.rar === "white") return json(res, 400, { error:"白裝沒有詞綴，綠裝以上才能洗練" });
      if (ch.gold < 300) return json(res, 400, { error:"金幣不足（洗練需 300 金）" });
      ch.gold -= 300; ledger(ch.id,"gold",-300,"reroll");
      item.affix = rollAffix(RARITIES.find(r=>r[0]===item.rar));
      save(); return ok({ item, text:`🎲 洗練完成：【${item.rarName}】${item.name}` });
    }
    if (url.pathname === "/api/sell" && req.method === "POST"){
      if (need()) return;
      if (body.all){
        const sell = ch.inv.filter(i=>i.rar==="white"||i.rar==="green");
        const sum = sell.reduce((a,i)=>a+i.price,0);
        ch.inv = ch.inv.filter(i=>!(i.rar==="white"||i.rar==="green"));
        ch.gold += sum; ledger(ch.id,"gold",sum,"sell:all"); save();
        return ok({ text:`💰 賣出 ${sell.length} 件白/綠裝，+${sum} 金` });
      }
      let idx = ch.inv.findIndex(i=>i.id===body.itemId);
      let bag = ch.inv;
      if (idx < 0){ idx = ch.lifeInv.findIndex(i=>i.id===body.itemId); bag = ch.lifeInv; }
      if (idx < 0) return json(res, 400, { error:"物品不存在" });
      const [item] = bag.splice(idx,1);
      ch.gold += item.price; ledger(ch.id,"gold",item.price,"sell"); save();
      return ok({ text:`💰 賣出【${item.rarName}】${item.icon||""}${item.name}，+${item.price} 金` });
    }
    if (url.pathname === "/api/dismantle" && req.method === "POST"){
      if (need()) return;
      const idx = ch.inv.findIndex(i=>i.id===body.itemId);
      if (idx < 0) return json(res, 400, { error:"物品不存在" });
      const [item] = ch.inv.splice(idx,1);
      const y = DISMANTLE_YIELD[item.rar] || DISMANTLE_YIELD.white;
      let total = 0; const parts = [];
      for (const [k,n] of Object.entries(y)){ ch.mats[k] += n; total += n;
        parts.push(`${MATERIALS[k].icon}${MATERIALS[k].name}x${n}`); }
      const gold = total*5; ch.gold += gold; ledger(ch.id,"gold",gold,"dismantle"); save();
      return ok({ gained:y, text:`♻️ 分解【${item.rarName}】${item.name}，得 ${parts.join("、")}（+${gold} 金）` });
    }
    if (url.pathname === "/api/dismantle/batch" && req.method === "POST"){ // v8.76 整批分解
      if (need()) return;
      const rars=Array.isArray(body.rars)?body.rars:[];
      if (!rars.length) return json(res,400,{error:"請勾選要分解的稀有度"});
      const targets=ch.inv.filter(i=>rars.includes(i.rar));
      if (!targets.length) return json(res,400,{error:"背包沒有該稀有度裝備"});
      let gold=0; const gained={};
      for (const item of targets){
        const y=DISMANTLE_YIELD[item.rar]||DISMANTLE_YIELD.white;
        for (const [k,n] of Object.entries(y)){ ch.mats[k]+=n; gained[k]=(gained[k]||0)+n; gold+=n*5; } }
      ch.inv=ch.inv.filter(i=>!rars.includes(i.rar));
      ch.gold+=gold; ledger(ch.id,"gold",gold,"dismantle:batch"); save();
      const parts=Object.entries(gained).map(([k,n])=>`${MATERIALS[k].icon}${MATERIALS[k].name}x${n}`);
      return ok({ text:`♻️ 整批分解 ${targets.length} 件，得 ${parts.join("、")}（+${gold} 金）` });
    }
    if (url.pathname === "/api/craft" && req.method === "POST"){
      if (need()) return;
      const recipe = CRAFT_RECIPES[body.rar];
      if (!recipe || !["weapon","armor","accessory"].includes(body.slot))
        return json(res, 400, { error:"請選擇合成部位與藍/紫裝" });
      const lack = Object.entries(recipe.mats).filter(([k,n]) => (ch.mats[k]||0) < n);
      if (lack.length) return json(res, 400, { error:"材料不足："+lack.map(([k,n])=>
        `${MATERIALS[k].name} ${ch.mats[k]||0}/${n}`).join("、") });
      if (ch.gold < recipe.gold) return json(res, 400, { error:`金幣不足，合成需 ${recipe.gold} 金` });
      ch.gold -= recipe.gold; ledger(ch.id,"gold",-recipe.gold,"craft:"+body.rar);
      const success = Math.random() < recipe.rate;
      for (const [k,n] of Object.entries(recipe.mats))
        ch.mats[k] -= success ? n : Math.ceil(n/2); // 失敗：材料耗一半（進位），金幣全耗
      if (!success){ save();
        return ok({ success:false, rate:recipe.rate,
          text:`💥 合成【${recipe.rarName}】失敗（成功率 ${Math.round(recipe.rate*100)}%），金幣全耗、材料耗一半` }); }
      const item = makeItem(ch.level, RARITIES.find(r=>r[0]===body.rar), body.slot);
      ch.inv.push(item); ch.crafts = (ch.crafts||0)+1; save();
      return ok({ success:true, rate:recipe.rate, item,
        text:`🔨 合成成功！【${item.rarName}】${item.icon}${item.name} 已放入背包` });
    }
    if (url.pathname === "/api/title" && req.method === "POST"){
      if (need()) return;
      const id = typeof body.title === "string" ? body.title : "";
      if (id && !titleUnlocked(ch,id)) return json(res, 400, { error:"尚未解鎖這個稱號" });
      ch.title = id; save();
      return ok({ text: id ? `🏷️ 稱號佩戴：【${titleNameOf(ch)}】` : "🏷️ 已卸下稱號" });
    }
    if (url.pathname === "/api/palette" && req.method === "POST"){
      if (need()) return;
      const pal = PALETTES.find(p=>p.id===body.palette);
      if (!pal) return json(res, 400, { error:"未知色票" });
      if (pal.event && !ch.event.exchanged.includes("palette") && !ch.palettes.includes(pal.id))
        return json(res, 400, { error:"限定色票需在節慶活動兌換" });
      let bought = false;
      if (!ch.palettes.includes(pal.id)){
        if (ch.gold < pal.cost) return json(res, 400, { error:`金幣不足，解鎖【${pal.name}】需 ${pal.cost} 金` });
        ch.gold -= pal.cost; ledger(ch.id,"gold",-pal.cost,"palette:"+pal.id);
        ch.palettes.push(pal.id); bought = true;
      }
      ch.palette = pal.id; save();
      return ok({ bought, text:`🎨 外觀色票：【${pal.name}】${bought?`（-${pal.cost} 金解鎖）`:""}` });
    }
    // ----- 商人 -----
    if (url.pathname === "/api/treasure/claim" && req.method === "POST"){ // v8.76 隱藏寶箱
      if (need()) return;
      const spots = {0:[320,320],1:[3100,320],2:[320,1900],3:[3100,1900],4:[1712,300],5:[320,1050],6:[3100,1050],8:[1712,1920]};
      const sp = spots[ch.zone];
      if (!sp || Math.hypot(ch.x-sp[0],ch.y-sp[1]) > 260)
        return json(res,400,{error:"附近沒有隱藏寶箱（地圖角落找找）"});
      const key = "treasure"+ch.zone+"Day";
      const today = new Date().toDateString();
      if (ch[key] === today) return json(res,400,{error:"今天已開過此地圖寶箱"});
      ch[key] = today;
      const gold = 1000 + ch.level*100;
      ch.gold += gold; ch.diamond += 5; save();
      return ok({ text:`🗺️ 隱藏寶箱開啟：金幣 +${gold}、鑽石 +5` });
    }
    if (url.pathname === "/api/welcome/claim" && req.method === "POST"){ // v8.76 新手7日/回流禮
      if (need()) return;
      const today = new Date().toDateString();
      if (ch.welcomeDay === today) return json(res,400,{error:"今天已領新手/回流禮"});
      ch.welcomeDay = today;
      ch.welcomeCount = (ch.welcomeCount||0)+1;
      const day = Math.min(7, ch.welcomeCount);
      const gold = day*500, diamond = day*2;
      ch.gold += gold; ch.diamond += diamond; ch.potions += 3; ch.cityScrolls=(ch.cityScrolls||0)+1;
      ledger(ch.id,"gold",gold,"welcome"); save();
      return ok({ text:`🎁 第 ${day} 天禮包：金幣 +${gold}、鑽石 +${diamond}、藥水 +3、回城卷 +1` });
    }
    if (url.pathname === "/api/audience" && req.method === "POST"){ // v8.76 每日覲見國王
      if (need()) return;
      if (Math.hypot(ch.x-1712, ch.y-760) > 420)
        return json(res,400,{error:"請到蒼穹城堡前覲見國王"});
      const today = new Date().toDateString();
      if (ch.audienceDay === today) return json(res,400,{error:"今天已覲見過國王，明天再來"});
      ch.audienceDay = today;
      const gold = 500 + ch.level*50, diamond = 2;
      ch.gold += gold; ch.diamond += diamond;
      ledger(ch.id,"gold",gold,"audience"); save();
      return ok({ text:`👑 國王賜福：金幣 +${gold}、鑽石 +${diamond}` });
    }
    if (url.pathname === "/api/race/bet" && req.method === "POST"){ // v8.76 賽狗下注
      if (need()) return;
      const bet = Math.floor(+body.bet||0), pick = Math.max(0,Math.min(3,+body.pick||0));
      if (bet<10||bet>10000) return json(res,400,{error:"下注 10~10000 金"});
      if (ch.gold<bet) return json(res,400,{error:"金幣不足"});
      ch.gold-=bet;
      const dogs=["閃電","旋風","奶油","黑豹"];
      const winner=(Math.random()*4)|0;
      const win = winner===pick;
      const payout = win ? bet*3 : 0;
      ch.gold+=payout; ledger(ch.id,"gold",payout-bet,"race");
      save();
      return ok({ winner, dogs, win, payout,
        text: win?`🏁 ${dogs[winner]} 奪冠！你贏得 ${payout} 金（3 倍）`:`🏁 ${dogs[winner]} 奪冠，你押的 ${dogs[pick]} 輸了` });
    }
    if (url.pathname === "/api/shop" && req.method === "POST"){
      if (need()) return;
      // v8.76 購買找 NPC：必須在村莊商人・小梅附近
      if (Math.hypot(ch.x-1352, ch.y-1640) > 320)
        return json(res,400,{error:"請到村莊找商人・小梅購買（大地圖 🏪 標記）"});
      const kind = body.kind;
      if (kind === "potion"){ if (ch.gold<30) return json(res,400,{error:"金幣不足"});
        ch.gold-=30; ch.potions++; }
      else if (kind === "scroll"){ if (ch.gold<20) return json(res,400,{error:"金幣不足"});
        ch.gold-=20; ch.scrolls++; }
      else if (kind === "heal"){ if (ch.gold<50) return json(res,400,{error:"金幣不足"});
        ch.gold-=50; ch.hp=maxHp(ch); ch.mp=maxMp(ch); }
      else if (kind === "blessScroll" || kind === "protectScroll"){ // v8.76 鑽石商店
        const price = kind==="blessScroll" ? 20 : 30;
        if ((ch.diamond||0)<price) return json(res,400,{error:"鑽石不足"});
        ch.diamond-=price; ch[kind]=(ch[kind]||0)+1; save();
        return ok({ text:`💎 購買${kind==="blessScroll"?"祝福卷":"保護卷"} x1` }); }
      else if (kind.startsWith("hair:")){ // v8.76 髮型髮色
        if (ch.gold<3000) return json(res,400,{error:"金幣不足"});
        ch.gold-=3000; ch.hair=kind.slice(5); save();
        return ok({ text:`💇 換髮型髮色【${ch.hair}】` }); }
      else if (kind.startsWith("costume:")){ // v8.76 時裝
        const COSTUMES={santa:["聖誕裝",20000],knight:["騎士禮服",30000],mage:["星空法袍",40000],royal:["王室華服",80000]};
        const cst=COSTUMES[kind.slice(8)]; if(!cst) return json(res,400,{error:"未知時裝"});
        if (ch.gold<cst[1]) return json(res,400,{error:"金幣不足"});
        ch.gold-=cst[1]; ch.costume=kind.slice(8); save();
        return ok({ text:`👗 購買時裝【${cst[0]}】，已穿上` }); }
      else if (kind === "cityscroll"){
        if (ch.gold<50) return json(res,400,{error:"金幣不足"});
        ch.gold-=50; ch.cityScrolls=(ch.cityScrolls||0)+1; save();
        return ok({ text:"🏰 購買回城卷 x1（傳回蒼穹之城）" }); }
      else if (kind.startsWith("mount:")){ // v8.76 馬廄買坐騎（商人代售）
        const MOUNTS={horse:["戰馬",8000],wolf:["巨狼",15000],lion:["金獅",25000],unicorn:["獨角獸",40000],
          bird:["機關鳥",60000],phoenix:["鳳凰",90000],dragon:["紅龍",150000],slime:["史萊姆坐騎",3000]};
        const m=MOUNTS[kind.slice(6)]; if(!m) return json(res,400,{error:"未知坐騎"});
        if (ch.gold<m[1]) return json(res,400,{error:`金幣不足，${m[0]}需 ${m[1]} 金`});
        ch.gold-=m[1]; ch.mount=kind.slice(6); ch.riding=true; save();
        return ok({ text:`🐴 購買坐騎【${m[0]}】，已騎上（移速 +60%）` }); }
      else if (kind === "weaponScroll" || kind === "armorScroll"){
        const price = kind==="weaponScroll" ? 5000 : 4000;
        if (ch.gold<price) return json(res,400,{error:"金幣不足"});
        ch.gold-=price; ch[kind]=(ch[kind]||0)+1;
        save(); return ok({ text:`📜 購買${kind==="weaponScroll"?"武器":"防具"}強化卷 x1` }); }
      else if (kind === "sealbox"){ if (ch.seal<5) return json(res,400,{error:"印章不足（完成委託取得）"});
        ch.seal-=5; const item=makeItem(ch.level, RARITIES[1]); ch.inv.push(item);
        save(); return ok({ item, text:`🔖 刻印箱開啟：【綠】${item.icon}${item.name}（保底綠裝）` }); }
      else return json(res, 400, { error:"未知商品" });
      ledger(ch.id,"gold",-(kind==="potion"?30:kind==="scroll"?20:50),"shop:"+kind);
      save(); return ok({ text:"🏪 購買完成" });
    }
    // ----- 任務 / 每日 / 簽到 -----
    if (url.pathname === "/api/quest/main/claim" && req.method === "POST"){
      if (need()) return;
      let q = MAINQUESTS[ch.mainIdx];
      if (!q) return json(res, 400, { error:"主線已全部完成" });
      if (mainQuestProgress(ch,q) < q.need) return json(res, 400, { error:`主線「${q.name}」尚未完成` });
      const done = [];
      while (q && mainQuestProgress(ch,q) >= q.need){
        grantReward(ch, q.reward); done.push(q.name); ch.mainIdx++;
        q = MAINQUESTS[ch.mainIdx];
      }
      save();
      return ok({ text: done.length > 1
        ? `📜 主線一次完成 ${done.length} 個（${done.join("、")}），獎勵已全部發放`
        : `📜 主線「${done[0]}」完成！獎勵已發放` });
    }
    if (url.pathname === "/api/quest/commission/claim" && req.method === "POST"){
      if (need()) return;
      if (ch.questKills < ch.questNeed) return json(res, 400, { error:"委託尚未完成" });
      const tier = ch.questTier;
      grantReward(ch, { gold:200*tier, seal:tier, ...(tier>=3?{diamond:2}:{}) });
      ch.commissionsDone++; ensureDaily(ch); ch.dailyCommissions++;
      ensureWeekly(ch); ch.weeklyCommissions++; grantPassExp(ch, 5);
      ch.questKills = 0; ch.questTier = Math.min(7, tier+1); /* 高階委託至 7 階 */ ch.questNeed = 10*ch.questTier;
      save(); return ok({ text:`📋 委託完成！+${200*tier} 金、+${tier} 印章` });
    }
    if (url.pathname === "/api/daily/claim" && req.method === "POST"){
      if (need()) return;
      ensureDaily(ch);
      const ready = DAILY.filter(d => ch[d.key] >= d.need && !ch.dailyClaimed.includes(d.id));
      if (!ready.length) return json(res, 400, { error:"目前沒有可領取的每日獎勵" });
      for (const d of ready){ ch.dailyClaimed.push(d.id); grantReward(ch, d.reward); grantPassExp(ch, 20); }
      let chestText = "";
      if (DAILY.every(d=>ch.dailyClaimed.includes(d.id)) && !ch.dailyClaimed.includes("allclear")){
        ch.dailyClaimed.push("allclear");
        grantReward(ch, { diamond:5, seal:5, potions:5 });
        chestText = " 🎁 每日全清寶箱：+5 鑽石、+5 封印石、+5 藥水！";
      }
      save(); return ok({ claimed:ready.map(d=>d.id), text:`📅 每日獎勵已發放（${ready.length} 項，通行證 +${ready.length*20} 經驗）${chestText}` });
    }
    if (url.pathname === "/api/weekly/claim" && req.method === "POST"){
      if (need()) return;
      ensureWeekly(ch);
      const ready = WEEKLY.filter(w => ch[w.key] >= w.need && !ch.weeklyClaimed.includes(w.id));
      if (!ready.length) return json(res, 400, { error:"目前沒有可領取的每週獎勵" });
      for (const w of ready){ ch.weeklyClaimed.push(w.id); grantReward(ch, w.reward); grantPassExp(ch, 80); }
      save(); return ok({ claimed:ready.map(w=>w.id),
        text:`📆 每週獎勵已發放（${ready.length} 項，通行證 +${ready.length*80} 經驗）` });
    }
    if (url.pathname === "/api/pass/claim" && req.method === "POST"){
      if (need()) return;
      ensurePass(ch);
      const tier = passTierOf(ch);
      const ready = PASS_TIERS.map((t,i)=>i+1).filter(n => n <= tier && !ch.passClaimed.includes(n));
      if (!ready.length) return json(res, 400, { error:"目前沒有可領取的通行證獎勵" });
      for (const n of ready){ ch.passClaimed.push(n); grantReward(ch, PASS_TIERS[n-1].reward); }
      save(); return ok({ claimed:ready, text:`🎫 通行證獎勵已發放（第 ${ready.join("、")} 階）` });
    }
    if (url.pathname === "/api/signin" && req.method === "POST"){
      if (need()) return;
      const t = todayStr();
      if (ch.signinDate === t) return json(res, 400, { error:"今日已簽到" });
      const yesterday = new Date(Date.now()-86400000).toDateString();
      ch.signinStreak = ch.signinDate === yesterday ? ch.signinStreak+1 : 1;
      ch.signinDate = t;
      const gold = 200*ch.signinStreak, dia = ch.signinStreak%7===0 ? 10 : 1;
      grantReward(ch, { gold, diamond:dia });
      const MILESTONES = { 3:{diamond:5}, 7:{diamond:20,scrolls:5}, 14:{diamond:40,seal:10}, 30:{diamond:100,seal:20} };
      let mileText = "";
      if (MILESTONES[ch.signinStreak]){
        grantReward(ch, MILESTONES[ch.signinStreak]);
        mileText = ` 🏆 連續 ${ch.signinStreak} 天里程碑大獎已發放！`;
      }
      save();
      return ok({ text:`📅 簽到成功！連續 ${ch.signinStreak} 天，+${gold} 金、+${dia} 鑽石${mileText}` });
    }
    // ----- 收藏 -----
    if (url.pathname === "/api/collection/draw" && req.method === "POST"){
      if (need()) return;
      if (ch.gold < 1000) return json(res, 400, { error:"金幣不足（抽取需 1000 金）" });
      ch.gold -= 1000; ledger(ch.id,"gold",-1000,"guardian:draw");
      const r = Math.random();
      const pool = r<0.55 ? GUARDIANS.filter(g=>g[2]==="green")
        : r<0.85 ? GUARDIANS.filter(g=>g[2]==="blue")
        : r<0.97 ? GUARDIANS.filter(g=>g[2]==="purple") : GUARDIANS.filter(g=>g[2]==="red");
      const g = pool[Math.floor(Math.random()*pool.length)];
      let text;
      if (ch.guardians[g[0]]){ ch.guardians[g[0]] = Math.min(5, ch.guardians[g[0]]+1);
        text = `🧚 重複獲得【${g[0]}】，合成升星 ★${ch.guardians[g[0]]}`; }
      else { ch.guardians[g[0]] = 1; text = `🧚 獲得守護精靈【${g[1]}${g[0]}】（攻擊 +${g[3]}%）`; }
      save(); return ok({ guardian:g[0], text });
    }
    if (url.pathname === "/api/collection/guardian" && req.method === "POST"){
      if (need()) return;
      if (!ch.guardians[body.name]) return json(res, 400, { error:"尚未擁有這隻守護精靈" });
      ch.guardianEquipped = body.name; save();
      return ok({ text:`🧚 守護精靈【${body.name}】出戰` });
    }
    if (url.pathname === "/api/achievement/claim" && req.method === "POST"){
      if (need()) return;
      const ready = ACHIEVEMENTS.filter(a => a.test(ch) && !ch.achievements.includes(a.id));
      if (!ready.length) return json(res, 400, { error:"目前沒有可領取的成就" });
      for (const a of ready){ ch.achievements.push(a.id); grantReward(ch, a.reward); }
      save(); return ok({ claimed:ready.map(a=>a.id), text:`🏆 成就獎勵已發放（${ready.length} 項）` });
    }
    // ----- 副本 / 世界BOSS / 攻城 -----
    if (url.pathname === "/api/dungeon/start" && req.method === "POST"){
      if (need()) return;
      const cfg = DUNGEONS[body.dungeon] || DUNGEONS.temple;
      const client = clientOf(user);
      if (!client) return json(res, 409, { error:"請先進入世界（WebSocket 連線）再進副本" });
      if (scopeOf(client)==="dungeon" || scopeOf(client)==="siege" || scopeOf(client)==="arena")
        return json(res, 400, { error:"已在副本/攻城/競技場中" });
      if (arenaQueue.some(q=>q.username===user))
        return json(res, 400, { error:"競技場匹配中，先取消匹配再進副本" });
      const pid = partyOf.get(user), party = pid && parties.get(pid);
      // 隊伍已有實例：同副本隊員加入同一實例（曾是成員者免費重進，不重扣次數）
      const existing = pid ? [...dungeons.values()].find(d => d.partyId === pid) : null;
      if (existing && existing.kind !== cfg.id)
        return json(res, 400, { error:`隊伍副本「${DUNGEONS[existing.kind].name}」進行中，先完成或離開再進${cfg.name}` });
      const t = todayStr();
      if (ch[cfg.dateKey] !== t){ ch[cfg.dateKey] = t; ch[cfg.countKey] = 0; }
      const rejoin = existing && existing.members.has(user);
      if (!rejoin){
        if (ch[cfg.countKey] >= cfg.daily)
          return json(res, 400, { error:`今日${cfg.name}次數已用完（${cfg.daily}/${cfg.daily}）` });
        ch[cfg.countKey]++; // 進場扣次數（單人/組隊相同；兩副本分開計算）
      }
      let d = existing;
      if (!d){
        if (party && party.members.length > 1 && party.leader !== user){
          ch[cfg.countKey]--; // 退回剛扣的次數
          return json(res, 400, { error:`組隊副本由隊長開啟，請隊長先進入${cfg.name}` });
        }
        d = { id:uid(), kind:cfg.id, leader:user, partyId:pid||null, floor:1, monsters:[],
          members:new Set(), rewarded:new Set() };
        dungeons.set(d.id, d);
        client.dungeonId = d.id; client.scope = "dungeon"; ch.x = 480; ch.y = 520;
        d.members.add(user);
        dungeonFloorSpawn(d);
        if (party) for (const mate of partyMembersOnline(user))
          if (mate !== client) eventTo(mate,"dungeon",`${cfg.icon} 隊長已開啟${cfg.name}，任務分頁按「進入副本」加入同一實例`);
        save();
        return ok({ text:`${cfg.icon} ${party?"組隊":"單人"}進入${cfg.name}（今日 ${ch[cfg.countKey]}/${cfg.daily}）${ch.level<cfg.rec?` ⚠️ 建議 ${cfg.rec} 級＋組隊`:""}` });
      }
      client.dungeonId = d.id; client.scope = "dungeon"; ch.x = 480; ch.y = 520;
      d.members.add(user);
      for (const c of dungeonPresent(d)) if (c !== client)
        eventTo(c,"dungeon",`${cfg.icon} ${ch.name} 加入副本實例（第 ${d.floor} 層）`);
      save();
      return ok({ text:`${cfg.icon} 加入隊伍副本實例（第 ${d.floor} 層${rejoin?"，重進不扣次數":`，今日 ${ch[cfg.countKey]}/${cfg.daily}`}）` });
    }
    if (url.pathname === "/api/dungeon/exit" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (client) exitDungeon(client, "離開副本");
      return ok();
    }
    if (url.pathname === "/api/worldboss/challenge" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (!client) return json(res, 409, { error:"請先進入世界再挑戰世界 BOSS" });
      if (scopeOf(client) !== "zone:"+ch.zone) return json(res, 400, { error:"副本/攻城中不能挑戰世界 BOSS" });
      if (!worldBoss){
        if (Date.now() < state.worldBossNextAt)
          return json(res, 400, { error:`世界 BOSS 冷卻中，約 ${Math.ceil((state.worldBossNextAt-Date.now())/60000)} 分鐘後刷新` });
        spawnWorldBoss();
      }
      ch.zone = 0; ch.x = WORLD.BOSS.x; ch.y = 752; save();
      return ok({ text:"🐲 前往試煉平原討伐蒼穹古龍！" });
    }
    if (url.pathname === "/api/siege/start" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (!client) return json(res, 409, { error:"請先進入世界再攻城" });
      const g = guildOf(ch);
      if (!g) return json(res, 400, { error:"先加入或創立血盟才能攻城" });
      if (scopeOf(client)==="dungeon") return json(res, 400, { error:"副本中不能攻城" });
      if (!siege){
        const towerHp = 1800 + ch.level*160;
        siege = { guildId:g.id, phase:"tower", crown:null, holdUntil:0,
          endsAt:Date.now()+5*60*1000, waveAt:Date.now()+25000,
          monsters:[{ id:"m"+(++monSeq), name:"守護塔", level:ch.level+5, hp:towerHp, max:towerHp, temper:"passive",
            atk:0, exp:0, icon:"🏰", zone:-2, boss:true, tower:true, siege:true,
            x:480, y:120, cd:0, stunUntil:0, flashUntil:0, atkAt:0, participants:new Set() }] };
        client.scope = "siege"; ch.x = 480; ch.y = 520;
        siegeWave(4);
        broadcast({ type:"event", kind:"siege", text:`🏰【全服公告】血盟【${g.name}】發起攻城戰！同盟成員可加入` });
        return ok({ text:"🏰 攻城開始！摧毀守護塔→拾取冠冕→守住 60 秒（測試版）" });
      }
      if (siege.guildId !== g.id) return json(res, 400, { error:"已有其他血盟正在攻城" });
      client.scope = "siege"; ch.x = 480; ch.y = 520;
      return ok({ text:"🏰 加入攻城戰！" });
    }
    if (url.pathname === "/api/siege/quit" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (client && scopeOf(client)==="siege"){ client.scope = null; ch.x=WORLD.SAFE.x; ch.y=WORLD.SAFE.y; }
      return ok();
    }
    if (url.pathname === "/api/siege/tax" && req.method === "POST"){
      if (need()) return;
      const g = guildOf(ch);
      if (!g || state.castle.ownerGuildId !== g.id)
        return json(res, 400, { error:"你的血盟不是城主，先打下城邦" });
      const hours = Math.floor((Date.now()-(g.taxClaimedAt||0))/3600000);
      if (hours < 1) return json(res, 400, { error:"稅收每小時可領一次，尚未到時間" });
      const gold = 500 + hours*200;
      grantReward(ch, { gold, diamond:2 });
      g.taxClaimedAt = Date.now(); save();
      return ok({ text:`🏰 領取城邦稅收 +${gold} 金、+2 鑽石` });
    }
    // ----- 組隊 -----
    if (url.pathname === "/api/friend/add" && req.method === "POST"){
      if (need()) return;
      const target = charByName(String(body.name||""));
      if (!target) return json(res, 404, { error:"找不到該角色" });
      if (target.username === user) return json(res, 400, { error:"不能加自己為好友" });
      ch.friends = ch.friends || [];
      if (ch.friends.includes(target.username))
        return json(res, 400, { error:"已是好友" });
      if (ch.friends.length >= 50) return json(res, 400, { error:"好友上限 50 人" });
      ch.friends.push(target.username); save();
      eventTo(clientOf(target.username),"social",`💌 ${ch.name} 把你加為好友`);
      return ok({ text:`💌 已加 ${target.name} 為好友，上線時會通知你` });
    }
    if (url.pathname === "/api/friend/remove" && req.method === "POST"){
      if (need()) return;
      const target = charByName(String(body.name||""));
      if (target) ch.friends = (ch.friends||[]).filter(u => u !== target.username);
      save(); return ok({ text:"已移除好友" });
    }
    if (url.pathname === "/api/party/invite" && req.method === "POST"){
      if (need()) return;
      const target = charByName(String(body.name||""));
      if (!target) return json(res, 404, { error:"找不到該角色" });
      if (target.username === user) return json(res, 400, { error:"不能邀請自己" });
      let pid = partyOf.get(user);
      if (!pid){ pid = uid(); parties.set(pid, { leader:user, members:[user] }); partyOf.set(user, pid); }
      const p = parties.get(pid);
      if (p.members.length >= 4) return json(res, 400, { error:"隊伍已滿（最多 4 人）" });
      if (p.members.includes(target.username)) return json(res, 400, { error:"對方已在隊伍中" });
      partyInvites.set(target.username, { from:user, fromName:ch.name, partyId:pid, t:Date.now() });
      const tc = clientOf(target.username);
      eventTo(tc,"party",`👥 ${ch.name} 邀請你組隊（社交分頁接受）`);
      return ok({ text:`👥 已邀請 ${target.name} 組隊` });
    }
    if (url.pathname === "/api/party/accept" && req.method === "POST"){
      if (need()) return;
      const inv = partyInvites.get(user);
      if (!inv) return json(res, 400, { error:"沒有待接受的組隊邀請" });
      const p = parties.get(inv.partyId);
      if (!p) { partyInvites.delete(user); return json(res, 400, { error:"隊伍已解散" }); }
      if (p.members.length >= 4) return json(res, 400, { error:"隊伍已滿" });
      const old = partyOf.get(user);
      if (old && parties.get(old)) parties.get(old).members =
        parties.get(old).members.filter(u=>u!==user);
      p.members.push(user); partyOf.set(user, inv.partyId);
      partyInvites.delete(user);
      broadcast({ type:"event", kind:"party", text:`👥 ${ch.name} 加入隊伍` });
      return ok({ text:"👥 加入隊伍成功！同場打怪有經驗加成" });
    }
    if (url.pathname === "/api/party/leave" && req.method === "POST"){
      if (need()) return;
      const pid = partyOf.get(user);
      if (pid && parties.get(pid)){
        const p = parties.get(pid);
        p.members = p.members.filter(u=>u!==user);
        if (p.members.length <= 1){ for (const u of p.members) partyOf.delete(u); parties.delete(pid); }
        else if (p.leader === user) p.leader = p.members[0];
      }
      partyOf.delete(user);
      return ok({ text:"👥 已離開隊伍" });
    }
    // ----- 交易所 -----
    if (url.pathname === "/api/market" && req.method === "GET"){
      const q = (url.searchParams.get("q")||"").trim();
      const rar = url.searchParams.get("rar")||"";
      const slot = url.searchParams.get("slot")||"";
      const kind = url.searchParams.get("kind")||"";
      let listings = state.market;
      if (kind === "gear") listings = listings.filter(l => !l.item.kind);
      else if (kind) listings = listings.filter(l => l.item.kind === kind);
      if (q) listings = listings.filter(l => l.item.name.includes(q) || l.seller.includes(q));
      if (rar) listings = listings.filter(l => l.item.rar === rar);
      if (slot) listings = listings.filter(l => l.item.slot === slot);
      return json(res, 200, { listings, history: state.marketHistory.slice(-30) });
    }
    if (url.pathname === "/api/market/list" && req.method === "POST"){
      if (need()) return;
      let idx = ch.inv.findIndex(i => i.id === body.itemId);
      let bag = ch.inv;
      if (idx < 0){ idx = ch.lifeInv.findIndex(i => i.id === body.itemId); bag = ch.lifeInv; }
      const price = Math.floor(body.price);
      if (idx < 0 || !(price > 0)) return json(res, 400, { error:"物品不存在或價格不合法" });
      const fee = Math.max(1, Math.floor(price * 0.01));
      if (ch.gold < fee) return json(res, 400, { error:`上架費需 ${fee} 金` });
      ch.gold -= fee; ledger(ch.id, "gold", -fee, "market:list-fee");
      const [item] = bag.splice(idx, 1);
      const listing = { id:uid(), seller:ch.name, sellerId:ch.id, item, price, t:Date.now() };
      state.market.push(listing); save();
      return json(res, 201, { listing });
    }
    if (url.pathname === "/api/market/buy" && req.method === "POST"){
      if (need()) return;
      const idx = state.market.findIndex(l => l.id === body.listingId);
      if (idx < 0) return json(res, 404, { error:"商品已售出或不存在" });
      const listing = state.market[idx];
      if (listing.sellerId === ch.id) return json(res, 400, { error:"不能買自己的商品" });
      if (ch.gold < listing.price) return json(res, 400, { error:"金幣不足" });
      const tax = Math.floor(listing.price * 0.08); // v8.76 交易所稅 8% 金幣回收
      ch.gold -= listing.price; ledger(ch.id, "gold", -listing.price, "market:buy");
      (listing.item.kind ? ch.lifeInv : ch.inv).push(listing.item);
      const seller = Object.values(state.characters).find(c => c.id === listing.sellerId);
      ensureWeekly(ch); ch.weeklyMarket++;
      if (seller){ seller.gold += listing.price - tax; ledger(seller.id, "gold", listing.price-tax, "market:sell");
        migrateChar(seller); ensureWeekly(seller); seller.weeklyMarket++; }
      state.market.splice(idx, 1);
      state.marketHistory.push({ name:listing.item.name, rar:listing.item.rar, price:listing.price,
        seller:listing.seller, buyer:ch.name, t:Date.now() });
      if (state.marketHistory.length > 200) state.marketHistory = state.marketHistory.slice(-200);
      save();
      return json(res, 200, { ok:true, item:listing.item, tax, me:mePayload(ch) });
    }
    // ----- 血盟 -----
    if (url.pathname === "/api/guild/create" && req.method === "POST"){
      if (need()) return;
      if (ch.cls !== "monarch" || ch.level < 20) return json(res, 403, { error:"只有 20 級以上君主可創立血盟" });
      if (ch.gold < 50000) return json(res, 400, { error:"創盟需 50,000 金" });
      if (!validName(body.name)) return json(res, 400, { error:"血盟名不合法" });
      if (Object.values(state.guilds).some(g=>g.name===body.name)) return json(res, 409, { error:"血盟名已被使用" });
      ch.gold -= 50000; ledger(ch.id, "gold", -50000, "guild:create");
      const guild = migrateGuild({ id:uid(), name:body.name, leader:ch.name, members:[ch.name], level:1, contrib:0 });
      state.guilds[guild.id] = guild; ch.guildId = guild.id; save();
      return json(res, 201, { guild });
    }
    if (url.pathname === "/api/guild/join" && req.method === "POST"){
      if (need()) return;
      const guild = state.guilds[body.guildId] ||
        Object.values(state.guilds).find(g=>g.name===body.name);
      if (!guild) return json(res, 404, { error:"血盟不存在" });
      migrateGuild(guild);
      const old = guildOf(ch);
      if (old && old.id !== guild.id) old.members = old.members.filter(n=>n!==ch.name);
      if (!guild.members.includes(ch.name)) guild.members.push(ch.name);
      ch.guildId = guild.id; save();
      return json(res, 200, { guild, me:mePayload(ch) });
    }
    if (url.pathname === "/api/guild/donate" && req.method === "POST"){
      if (need()) return;
      const g = guildOf(ch); if (!g) return json(res, 400, { error:"先加入血盟" });
      if (ch.gold < 500) return json(res, 400, { error:"金幣不足" });
      ch.gold -= 500; ledger(ch.id,"gold",-500,"guild:donate");
      g.contrib += 50; ch.guildPoints = (ch.guildPoints||0) + 50;
      let text = `🩸 捐獻成功，貢獻 ${g.contrib}/${g.level*100}`;
      if (g.contrib >= g.level*100){ g.contrib = 0; g.level++; text = `🩸 血盟升級！Lv.${g.level}`; }
      save(); return ok({ text });
    }
    if (url.pathname === "/api/guild/claim" && req.method === "POST"){
      if (need()) return;
      const g = guildOf(ch); if (!g) return json(res, 400, { error:"先加入血盟" });
      if (ch.guildClaimDate === todayStr()) return json(res, 400, { error:"今日已領取血盟獎勵" });
      ch.guildClaimDate = todayStr();
      const gold = 300*g.level;
      grantReward(ch, { gold, seal:2 }); save();
      return ok({ text:`🩸 血盟獎勵：+${gold} 金、+2 印章` });
    }
    if (url.pathname === "/api/guild/quest/claim" && req.method === "POST"){
      if (need()) return;
      const g = guildOf(ch); if (!g) return json(res, 400, { error:"先加入血盟" });
      ensureGuildQuest(g);
      if (g.questKills < guildQuestTarget(g))
        return json(res, 400, { error:`公會任務未完成（${g.questKills}/${guildQuestTarget(g)}）` });
      if (ch.guildQuestClaimDate === todayStr()) return json(res, 400, { error:"今日已領取公會任務獎勵" });
      ch.guildQuestClaimDate = todayStr();
      ch.guildPoints = (ch.guildPoints||0) + 100;
      grantReward(ch, { gold:500*g.level, diamond:5, seal:5 }); save();
      return ok({ text:`🩸 公會任務完成！+${500*g.level} 金、+5 鑽石、+5 印章、+100 貢獻點` });
    }
    if (url.pathname === "/api/guild/shop" && req.method === "POST"){
      if (need()) return;
      const g = guildOf(ch); if (!g) return json(res, 400, { error:"先加入血盟" });
      const item = GUILD_SHOP.find(x => x.id === body.id);
      if (!item) return json(res, 400, { error:"商品不存在" });
      if ((ch.guildPoints||0) < item.cost) return json(res, 400, { error:"貢獻點不足" });
      ch.guildPoints -= item.cost;
      if (item.reward.gear){
        const gear = makeItem(ch.level, RARITIES[Math.random()<0.25?4:3], null, 0.4, "血盟");
        ch.inv.push(gear); save();
        return ok({ text:`🩸 血盟商店：獲得【${gear.rarName}】${gear.icon}${gear.name}` });
      }
      grantReward(ch, item.reward); save();
      return ok({ text:`🩸 血盟商店：兌換 ${item.icon}${item.name}（剩 ${ch.guildPoints} 貢獻點）` });
    }
    if (url.pathname === "/api/guild/leave" && req.method === "POST"){
      if (need()) return;
      const g = guildOf(ch); if (!g) return json(res, 400, { error:"尚未加入血盟" });
      g.members = g.members.filter(n=>n!==ch.name);
      ch.guildId = null; save();
      return ok({ text:`🩸 退出血盟【${g.name}】` });
    }
    if (url.pathname === "/api/rankings")
      return json(res, 200, { rankings: Object.values(state.characters)
        .sort((a,b) => b.level-a.level || b.kills-a.kills).slice(0,50)
        .map(c => { migrateChar(c); return { name:c.name, cls:c.cls, level:c.level, kills:c.kills,
          pvpRating:c.pvp.rating, pvpRank:arenaRankOf(c.pvp.rating).name }; }) });



    // ----- 生活系統（v2.4）：釣魚/採集/烹飪/食用，結果全由伺服器判定 -----
    if (url.pathname === "/api/life/fish/start" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (client && !scopeOf(client).startsWith("zone:"))
        return json(res, 400, { error:"副本/攻城中不能釣魚" });
      const node = lifeNodeOf(ch.zone, String(body.nodeId||""));
      if (!node || node.kind !== "fish") return json(res, 400, { error:"這裡沒有釣魚點" });
      if (!nearNode(ch, node)) return json(res, 400, { error:"走近釣魚點（🎣）再拋竿" });
      const biteIn = 1200 + Math.floor(Math.random()*1400); // 咬鉤時機由伺服器決定
      const windowMs = Math.min(1400, 800 + ch.life.fish.lv*40); // 等級越高判定窗越寬
      fishSessions.set(user, { nodeId:node.id, zone:ch.zone, biteAt:Date.now()+biteIn, windowMs });
      return ok({ biteIn, windowMs, text:"🎣 拋竿！等浮標沉下（❗）瞬間按收竿" });
    }
    if (url.pathname === "/api/life/fish/reel" && req.method === "POST"){
      if (need()) return;
      const sess = fishSessions.get(user);
      if (!sess) return json(res, 400, { error:"還沒拋竿，先按釣魚" });
      fishSessions.delete(user);
      const now = Date.now();
      if (now < sess.biteAt - 150)
        return ok({ success:false, text:"🎣 太早收竿，魚還沒咬鉤…" });
      if (now > sess.biteAt + sess.windowMs)
        return ok({ success:false, text:"🎣 太晚了，魚跑掉了…" });
      const node = lifeNodeOf(sess.zone, sess.nodeId);
      if (ch.zone !== sess.zone || !node || !nearNode(ch, node))
        return json(res, 400, { error:"離開釣魚點太遠，釣魚取消" });
      const fish = rollFish(sess.zone, ch.life.fish.lv);
      ch.lifeInv.push(fish);
      ensureDaily(ch); ch.dailyLife++; addEventProgress(ch,"life",1,clientOf(user));
      gainLifeExp(ch, "fish", fish.rar==="purple"?30:fish.rar==="blue"?16:8, clientOf(user));
      save();
      return ok({ success:true, item:fish,
        text:`🎣 釣到【${fish.rarName}】${fish.icon}${fish.name}（約 ${fish.price} 金）` });
    }
    if (url.pathname === "/api/life/gather" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (client && !scopeOf(client).startsWith("zone:"))
        return json(res, 400, { error:"副本/攻城中不能採集" });
      const node = lifeNodeOf(ch.zone, String(body.nodeId||""));
      if (!node || node.kind === "fish") return json(res, 400, { error:"這裡沒有採集點" });
      if (!nearNode(ch, node)) return json(res, 400, { error:`走近採集點（${NODE_ICON[node.kind]}）再採集` });
      const readyAt = gatherReadyAt.get(node.id) || 0;
      if (Date.now() < readyAt)
        return json(res, 400, { error:`採集點刷新中，還要 ${Math.ceil((readyAt-Date.now())/1000)} 秒` });
      gatherReadyAt.set(node.id, Date.now() + GATHER_COOLDOWN_MS);
      const { count, item } = rollGather(node.kind, ch.zone, ch.life.gather.lv);
      const got = [];
      for (let i=0;i<count;i++){ const it = item(); ch.lifeInv.push(it); got.push(it); }
      ensureDaily(ch); ch.dailyLife++; addEventProgress(ch,"life",1,client);
      gainLifeExp(ch, "gather", 6 + count*3, client);
      save();
      return ok({ items:got,
        text:`${NODE_ICON[node.kind]} 採集到 ${got[0].icon}${got[0].name} x${count}（約 ${got[0].price*count} 金）` });
    }
    if (url.pathname === "/api/life/cook" && req.method === "POST"){
      if (need()) return;
      const recipe = RECIPES.find(r => r.id === body.recipeId);
      if (!recipe) return json(res, 400, { error:"未知配方" });
      if (ch.life.cook.lv < recipe.cookLv)
        return json(res, 400, { error:`烹飪 Lv.${recipe.cookLv} 解鎖【${recipe.name}】（目前 Lv.${ch.life.cook.lv}）` });
      const pools = recipe.needs.map(n => recipeEligible(ch, n));
      const lack = recipe.needs.filter((n,i) => pools[i].length < n.n);
      if (lack.length) return json(res, 400, { error:"食材不足："+lack.map(n =>
        `${n.kind==="fish"?"魚":GATHER_ITEMS[n.kind].name}${n.minTier?`（${ZONES[n.minTier].name}階以上）`:""} ${recipeEligible(ch,n).length}/${n.n}`).join("、") });
      // 消耗食材（優先用低階的，保留高階食材）
      for (let i=0;i<recipe.needs.length;i++){
        const use = pools[i].slice().sort((a,b)=>(a.tier|0)-(b.tier|0)).slice(0, recipe.needs[i].n);
        const ids = new Set(use.map(x=>x.id));
        ch.lifeInv = ch.lifeInv.filter(x => !ids.has(x.id));
      }
      const rate = cookRate(ch.life.cook.lv, recipe);
      const success = Math.random() < rate;
      ensureDaily(ch); ch.dailyLife++; addEventProgress(ch,"life",1,clientOf(user));
      gainLifeExp(ch, "cook", success?14:6, clientOf(user));
      if (!success){ save();
        return ok({ success:false, rate,
          text:`🍳 【${recipe.name}】烹飪失敗（成功率 ${Math.round(rate*100)}%），食材耗損` }); }
      const food = lifeItem("food", recipe.name, recipe.icon, recipe.price,
        Math.max(...recipe.needs.map(n=>n.minTier||0)), "green",
        { buff:recipe.buff, recipeId:recipe.id });
      ch.lifeInv.push(food); save();
      return ok({ success:true, rate, item:food,
        text:`🍳 烹飪成功！${recipe.icon}【${recipe.name}】（${recipe.desc}）` });
    }
    if (url.pathname === "/api/life/eat" && req.method === "POST"){
      if (need()) return;
      const idx = ch.lifeInv.findIndex(i => i.id === body.itemId && i.kind === "food");
      if (idx < 0) return json(res, 400, { error:"背包裡沒有這道食物" });
      const [food] = ch.lifeInv.splice(idx,1);
      const b = food.buff || { kind:"atk", pct:5, mins:10 };
      ch.foodBuff = { kind:b.kind, pct:b.pct, until:Date.now()+b.mins*60000,
        name:food.name, icon:food.icon };
      let healText = "";
      if (b.healPct){ const heal = Math.floor(maxHp(ch)*b.healPct/100);
        ch.hp = Math.min(maxHp(ch), ch.hp+heal); healText = `，回復 ${heal} HP`; }
      save();
      return ok({ foodBuff:ch.foodBuff,
        text:`${food.icon} 吃下【${food.name}】${healText}，增益 ${b.mins} 分鐘（取代舊食物增益）` });
    }

    // ----- 家園＋寵物（v2.5）-----
    if (url.pathname === "/api/home/buy-furniture" && req.method === "POST"){
      if (need()) return;
      const cat = FURNITURE.find(f=>f.id===body.fid);
      if (!cat) return json(res, 400, { error:"未知家具" });
      if (cat.event) return json(res, 400, { error:"限定家具需在節慶活動兌換" });
      if (ch.home.furniture.length >= 60) return json(res, 400, { error:"家具持有上限 60 件" });
      if (ch.gold < cat.price) return json(res, 400, { error:`金幣不足，【${cat.name}】需 ${cat.price} 金` });
      ch.gold -= cat.price; ledger(ch.id,"gold",-cat.price,"home:furniture");
      const item = { id:uid(), fid:cat.id, x:null, y:null };
      ch.home.furniture.push(item); save();
      return ok({ item, text:`🛋️ 購買【${cat.icon}${cat.name}】（舒適度 +${cat.comfort}，點選後在場景格子擺放）` });
    }
    if (url.pathname === "/api/home/place" && req.method === "POST"){
      if (need()) return;
      const item = ch.home.furniture.find(f=>f.id===body.itemId);
      if (!item) return json(res, 400, { error:"家具不存在" });
      const x = body.x|0, y = body.y|0;
      if (x<0||x>=HOME_GRID.cols||y<0||y>=HOME_GRID.rows)
        return json(res, 400, { error:"擺放位置超出家園範圍" });
      if (ch.home.furniture.some(f=>f!==item && f.x===x && f.y===y))
        return json(res, 400, { error:"這格已有家具，先收回或換一格" });
      item.x = x; item.y = y; save();
      const cat = FURNITURE.find(f=>f.id===item.fid);
      return ok({ comfort:comfortOf(ch),
        text:`🏡 擺放【${cat.icon}${cat.name}】，家園舒適度 ${comfortOf(ch)}（Lv.${homeLevelOf(comfortOf(ch))}）` });
    }
    if (url.pathname === "/api/home/unplace" && req.method === "POST"){
      if (need()) return;
      const item = ch.home.furniture.find(f=>f.id===body.itemId);
      if (!item) return json(res, 400, { error:"家具不存在" });
      item.x = item.y = null; save();
      return ok({ comfort:comfortOf(ch), text:"🏡 家具已收回倉庫" });
    }
    if (url.pathname === "/api/home/rest" && req.method === "POST"){
      if (need()) return;
      if (ch.home.restDate === todayStr())
        return json(res, 400, { error:"今日已在家園休息過，明天再來" });
      const comfort = comfortOf(ch), pct = restBuffPct(comfort);
      ch.home.restDate = todayStr();
      ch.hp = maxHp(ch); ch.mp = maxMp(ch);
      ch.homeBuff = { pct, until:Date.now()+60*60000 };
      save();
      return ok({ pct, text:`🏡 在家園休息：HP/MP 全回復，經驗 +${pct}%（60 分鐘，舒適度 ${comfort}）` });
    }
    if (url.pathname === "/api/home/seed/buy" && req.method === "POST"){
      if (need()) return;
      const sd = SEEDS.find(x=>x.id===body.seedId);
      if (!sd) return json(res, 400, { error:"未知種子" });
      if (ch.gold < sd.seedPrice) return json(res, 400, { error:`金幣不足，種子需 ${sd.seedPrice} 金` });
      ch.gold -= sd.seedPrice; ledger(ch.id,"gold",-sd.seedPrice,"home:seed");
      ch.seeds[sd.id] = (ch.seeds[sd.id]||0)+1; save();
      return ok({ text:`🌱 購買【${sd.icon}${sd.name}種子】x1（成長 ${sd.growMins} 分鐘，收成約 ${sd.sellPrice} 金）` });
    }
    if (url.pathname === "/api/home/plant" && req.method === "POST"){
      if (need()) return;
      const plot = body.plot|0, sd = SEEDS.find(x=>x.id===body.seedId);
      if (plot<0||plot>=GARDEN_PLOTS||!sd) return json(res, 400, { error:"花圃或種子不合法" });
      if (ch.home.garden[plot].seedId) return json(res, 400, { error:"這格花圃已種了東西" });
      if (!(ch.seeds[sd.id]>0)) return json(res, 400, { error:`沒有【${sd.name}種子】，先向種子商人購買` });
      ch.seeds[sd.id]--;
      const now = Date.now();
      ch.home.garden[plot] = { seedId:sd.id, plantedAt:now,
        readyAt:now+sd.growMins*60000, watered:false };
      save();
      return ok({ text:`🌱 種下【${sd.icon}${sd.name}】，約 ${sd.growMins} 分鐘後收成（離線也會成長，澆水可加速）` });
    }
    if (url.pathname === "/api/home/water" && req.method === "POST"){
      if (need()) return;
      const plot = body.plot|0;
      const g = ch.home.garden[plot];
      if (!g || !g.seedId) return json(res, 400, { error:"這格花圃沒有作物" });
      if (g.watered) return json(res, 400, { error:"這株已澆過水" });
      if (Date.now() >= g.readyAt) return json(res, 400, { error:"已可收成，不用澆水" });
      g.watered = true;
      g.readyAt = Date.now() + Math.floor((g.readyAt-Date.now())*0.7); // 剩餘時間 -30%
      save();
      return ok({ text:`💧 澆水完成，成長加速（剩約 ${Math.ceil((g.readyAt-Date.now())/60000)} 分鐘）` });
    }
    if (url.pathname === "/api/home/harvest" && req.method === "POST"){
      if (need()) return;
      const plot = body.plot|0;
      const g = ch.home.garden[plot];
      if (!g || !g.seedId) return json(res, 400, { error:"這格花圃沒有作物" });
      if (Date.now() < g.readyAt)
        return json(res, 400, { error:`還沒成熟，剩約 ${Math.ceil((g.readyAt-Date.now())/60000)} 分鐘` });
      const sd = SEEDS.find(x=>x.id===g.seedId);
      ch.home.garden[plot] = { seedId:null, plantedAt:0, readyAt:0, watered:false };
      const crop = lifeItem("herb", sd.name, sd.icon, sd.sellPrice, sd.tier,
        sd.tier>=2?"blue":sd.tier>=1?"green":"white");
      ch.lifeInv.push(crop); save();
      return ok({ item:crop,
        text:`🧺 收成【${sd.icon}${sd.name}】（約 ${sd.sellPrice} 金，可賣商人/上交易所/當烹飪香草食材）` });
    }
    if (url.pathname === "/api/home/list" && req.method === "GET"){
      if (need()) return;
      const homes = Object.values(state.characters).map(c=>{ migrateChar(c);
        return { owner:c.name, level:c.level, comfort:comfortOf(c),
          homeLevel:homeLevelOf(comfortOf(c)), likes:c.home.likes,
          furnitureCount:c.home.furniture.filter(f=>f.x!=null).length }; })
        .sort((a,b)=>b.likes-a.likes||b.comfort-a.comfort).slice(0,30);
      return json(res, 200, { homes });
    }
    if (url.pathname === "/api/home/visit" && req.method === "GET"){
      if (need()) return;
      const target = charByName(url.searchParams.get("name")||"");
      if (!target) return json(res, 404, { error:"找不到該玩家的家園" });
      migrateChar(target);
      if (target.username !== user){ addEventProgress(ch,"visit",1,clientOf(user)); save(); }
      return json(res, 200, { home:publicHome(target), mine:target.username===user });
    }
    if (url.pathname === "/api/home/message" && req.method === "POST"){
      if (need()) return;
      const target = charByName(String(body.name||""));
      if (!target) return json(res, 404, { error:"找不到該玩家的家園" });
      const text = String(body.text||"").trim().slice(0,60);
      if (!text) return json(res, 400, { error:"留言不可空白" });
      const t = todayStr();
      if (ch.homeMsgsGiven.date !== t) ch.homeMsgsGiven = { date:t, count:0 };
      if (ch.homeMsgsGiven.count >= 5)
        return json(res, 400, { error:"今日留言已達上限（5 則）" });
      migrateChar(target);
      ch.homeMsgsGiven.count++;
      target.home.messages.push({ from:ch.name, text, t:Date.now() });
      if (target.home.messages.length > 30)
        target.home.messages = target.home.messages.slice(-30);
      eventTo(clientOf(target.username), "home", `🏡 ${ch.name} 在你的家園留言：「${text}」`);
      save();
      return ok({ home:publicHome(target), text:"🏡 留言已送出" });
    }
    if (url.pathname === "/api/home/like" && req.method === "POST"){
      if (need()) return;
      const target = charByName(String(body.name||""));
      if (!target) return json(res, 404, { error:"找不到該玩家的家園" });
      if (target.username === user) return json(res, 400, { error:"不能給自己的家園點讚" });
      const t = todayStr();
      if (ch.homeLikesGiven.date !== t) ch.homeLikesGiven = { date:t, names:[] };
      if (ch.homeLikesGiven.names.includes(target.name))
        return json(res, 400, { error:"今天已給這個家園點過讚" });
      if (ch.homeLikesGiven.names.length >= 5)
        return json(res, 400, { error:"今日點讚已達上限（5 個家園）" });
      migrateChar(target);
      ch.homeLikesGiven.names.push(target.name);
      target.home.likes++;
      eventTo(clientOf(target.username), "home", `❤️ ${ch.name} 給你的家園點讚（累計 ${target.home.likes}）`);
      save();
      return ok({ home:publicHome(target), likes:target.home.likes,
        text:`❤️ 已給【${target.name}】的家園點讚（累計 ${target.home.likes}）` });
    }
    if (url.pathname === "/api/pet/buy-egg" && req.method === "POST"){
      if (need()) return;
      if (ch.gold < PET_EGG_PRICE) return json(res, 400, { error:`金幣不足，寵物蛋需 ${PET_EGG_PRICE} 金` });
      ch.gold -= PET_EGG_PRICE; ledger(ch.id,"gold",-PET_EGG_PRICE,"pet:egg");
      ch.petEggs++; save();
      return ok({ eggs:ch.petEggs, text:`🥚 購買寵物蛋 x1（持有 ${ch.petEggs} 顆，野外打怪也有機會掉蛋）` });
    }
    if (url.pathname === "/api/pet/hatch" && req.method === "POST"){
      if (need()) return;
      if (!(ch.petEggs>0)) return json(res, 400, { error:"沒有寵物蛋（商人購買或打怪掉落）" });
      if (ch.pets.length >= 12) return json(res, 400, { error:"寵物收藏上限 12 隻" });
      ch.petEggs--;
      const total = PET_SPECIES.reduce((a,x)=>a+x.weight,0);
      let r = Math.random()*total, sp = PET_SPECIES[0];
      for (const x of PET_SPECIES){ if (r < x.weight){ sp = x; break; } r -= x.weight; }
      const pet = { id:uid(), kind:sp.id, name:sp.name, lv:1, exp:0, intimacy:0 };
      ch.pets.push(pet);
      if (!ch.petActive) ch.petActive = pet.id;
      save();
      return ok({ pet, text:`🐣 孵化出【${sp.icon}${sp.name}】！${sp.desc}（出戰後生效，可改名）` });
    }
    if (url.pathname === "/api/pet/feed" && req.method === "POST"){
      if (need()) return;
      const pet = ch.pets.find(p=>p.id===body.petId);
      if (!pet) return json(res, 404, { error:"找不到這隻寵物" });
      const idx = ch.lifeInv.findIndex(i=>i.id===body.itemId
        && (i.kind==="fish"||i.kind==="food"));
      if (idx < 0) return json(res, 400, { error:"餵食需要生活背包的魚或食物" });
      const [food] = ch.lifeInv.splice(idx,1);
      const gain = food.kind==="food" ? 30 : 12 + (food.tier|0)*6
        + (food.rar==="purple"?20:food.rar==="blue"?8:0);
      pet.intimacy += food.kind==="food" ? 3 : 1;
      let lvText = "";
      if (pet.lv < PET_MAX_LV){
        pet.exp += gain;
        while (pet.lv < PET_MAX_LV && pet.exp >= petExpNeed(pet.lv)){
          pet.exp -= petExpNeed(pet.lv); pet.lv++;
          lvText = `，升級 Lv.${pet.lv}！加成提升至 ${petBonusPct(pet.kind,pet.lv)}%`;
        }
        if (pet.lv >= PET_MAX_LV) pet.exp = 0;
      }
      save();
      const sp = PET_SPECIES.find(x=>x.id===pet.kind);
      return ok({ pet, gain,
        text:`${sp.icon} 餵【${pet.name}】吃${food.icon}${food.name}，經驗 +${gain}、親密度 ${pet.intimacy}${lvText}` });
    }
    if (url.pathname === "/api/pet/active" && req.method === "POST"){
      if (need()) return;
      if (body.petId == null){ ch.petActive = null; save();
        return ok({ text:"🐾 寵物已休息（加成暫停）" }); }
      const pet = ch.pets.find(p=>p.id===body.petId);
      if (!pet) return json(res, 404, { error:"找不到這隻寵物" });
      ch.petActive = pet.id; save();
      const sp = PET_SPECIES.find(x=>x.id===pet.kind);
      return ok({ pet, text:`${sp.icon} 【${pet.name}】出戰跟隨（${sp.desc} +${petBonusPct(pet.kind,pet.lv)}%）` });
    }
    if (url.pathname === "/api/pet/evolve" && req.method === "POST"){
      if (need()) return;
      const pet = ch.pets.find(p=>p.id===body.petId);
      if (!pet) return json(res, 404, { error:"找不到這隻寵物" });
      const stage = pet.stage||0;
      if (stage >= 2) return json(res, 400, { error:"已是最高進化形態" });
      const cost = PET_EVOLVE_COST[stage];
      if (pet.lv < cost.lv) return json(res, 400, { error:`需要寵物 Lv${cost.lv} 才能進化（目前 Lv${pet.lv}）` });
      if (ch.gold < cost.gold) return json(res, 400, { error:`金幣不足，需要 ${cost.gold.toLocaleString()}` });
      if ((ch.riftShards||0) < cost.shards) return json(res, 400, { error:`星淵碎片不足，需要 ${cost.shards}（星淵裂隙掉落）` });
      ch.gold -= cost.gold; ch.riftShards -= cost.shards;
      ledger(ch.id,"gold",-cost.gold,"pet:evolve");
      pet.stage = stage + 1; save();
      return ok({ pet, text:`🌟 進化成功！【${pet.name}】進化為 ${petStageIcon(pet.kind,pet.stage)} ${petStageName(pet.kind,pet.stage)}，加成提升至 ${petBonusPct(pet.kind,pet.lv,pet.stage)}%` });
    }
    if (url.pathname === "/api/pet/rename" && req.method === "POST"){
      if (need()) return;
      const pet = ch.pets.find(p=>p.id===body.petId);
      if (!pet) return json(res, 404, { error:"找不到這隻寵物" });
      const name = String(body.name||"").trim();
      if (!/^[A-Za-z0-9_\u4e00-\u9fff]{1,8}$/.test(name))
        return json(res, 400, { error:"寵物名 1-8 字（中英數）" });
      pet.name = name; save();
      return ok({ pet, text:`🐾 寵物改名為【${name}】` });
    }


    // ----- 節慶活動（v2.9）：任務領幣/登入禮包/兌換/煙火，伺服器權威 -----
    if (url.pathname === "/api/event/claim" && req.method === "POST"){
      if (need()) return;
      if (!eventActive() && !eventWarmup()) return json(res, 400, { error:"活動尚未開始或已結束（寬限期只能兌換）" });
      const rows = eventTaskRows(ch).filter(t=>t.ready && (!body.taskId || t.id === body.taskId));
      if (!rows.length) return json(res, 400, { error:"目前沒有可領取的活動任務獎勵" });
      let coins = 0;
      for (const t of rows){
        (t.scope === "daily" ? ch.event.dailyClaimed : ch.event.claimed).push(t.id);
        coins += t.coins;
      }
      grantEventCoins(ch, coins, "task"); save();
      return ok({ claimed:rows.map(t=>t.id), coins,
        text:`🎆 活動任務獎勵已發放：+${coins} 星火幣（持有 ${ch.event.coins}）` });
    }
    if (url.pathname === "/api/event/login-gift" && req.method === "POST"){
      if (need()) return;
      if (!eventActive() && !eventWarmup()) return json(res, 400, { error:"活動尚未開始或已結束" });
      const today = taipeiDateStr(eventNow());
      if (ch.event.loginDate === today)
        return json(res, 400, { error:"今日登入禮包已領取，明天再來" });
      ch.event.loginDate = today;
      grantEventCoins(ch, EVENT_DEF.loginReward.coins, "login-gift");
      ch.gold += EVENT_DEF.loginReward.gold;
      ledger(ch.id,"gold",EVENT_DEF.loginReward.gold,"event:login-gift");
      save();
      return ok({ text:`🎁 活動登入禮包：+${EVENT_DEF.loginReward.coins} 星火幣、+${EVENT_DEF.loginReward.gold} 金（持有 ${ch.event.coins} 星火幣）` });
    }
    if (url.pathname === "/api/event/exchange" && req.method === "POST"){
      if (need()) return;
      const phase = eventPhase();
      if (phase !== "active" && phase !== "grace" && phase !== "warmup")
        return json(res, 400, { error:phase==="scheduled" ? "活動尚未開始" : "活動兌換已結束" });
      const item = EVENT_SHOP.find(x=>x.id===body.itemId);
      if (!item) return json(res, 400, { error:"未知兌換品" });
      if (item.unique && ch.event.exchanged.includes(item.id))
        return json(res, 400, { error:`【${item.name}】為限定品，已兌換過` });
      if (ch.event.coins < item.cost)
        return json(res, 400, { error:`星火幣不足，【${item.name}】需 ${item.cost}（持有 ${ch.event.coins}）` });
      ch.event.coins -= item.cost;
      ledger(ch.id,"spark",-item.cost,"event:exchange:"+item.id);
      if (item.unique) ch.event.exchanged.push(item.id);
      let text = "";
      if (item.id === "title"){ ch.title = "newyear2027"; text = "🏷️ 兌換並佩戴限定稱號【跨年星火使者】"; }
      else if (item.id === "palette"){
        if (!ch.palettes.includes("starlight")) ch.palettes.push("starlight");
        ch.palette = "starlight"; text = "🎨 兌換並套用限定色票【跨年星火】";
      } else if (item.id === "furniture"){
        ch.home.furniture.push({ id:uid(), fid:"newyear-arch", x:null, y:null });
        text = "🏮 兌換限定家具【跨年燈籠拱門】，已放入家園倉庫（舒適度 +18）";
      } else if (item.id === "egg"){ ch.petEggs++; text = `🥚 兌換寵物蛋 x1（持有 ${ch.petEggs} 顆）`; }
      else if (item.id === "diamond"){ ch.diamond += 10; ledger(ch.id,"diamond",10,"event:exchange");
        text = "💎 兌換鑽石禮包：+10 鑽石"; }
      else if (item.id === "seal"){ ch.seal += 10; ledger(ch.id,"seal",10,"event:exchange");
        text = "🔖 兌換印章禮包：+10 印章"; }
      else if (item.id === "shards"){ ch.riftShards = (ch.riftShards||0) + 10;
        text = `🌌 兌換星淵碎片 x10（持有 ${ch.riftShards}）`; }
      else if (item.id === "abysscoins"){ ch.abyssCoins = (ch.abyssCoins||0) + 50;
        text = `🕳️ 兌換深淵幣 x50（持有 ${ch.abyssCoins}）`; }
      else if (item.id === "potions"){ ch.potions += 30;
        text = `🧪 兌換藥水禮包 x30（持有 ${ch.potions} 瓶）`; }
      else if (item.id === "firework"){ ch.event.fireworks += 3;
        text = `🎆 兌換星火煙火 x3（持有 ${ch.event.fireworks} 發，活動面板施放）`; }
      save();
      return ok({ item:item.id, coins:ch.event.coins,
        text:`${text}（-${item.cost} 星火幣，剩 ${ch.event.coins}）` });
    }
    if (url.pathname === "/api/event/firework" && req.method === "POST"){
      if (need()) return;
      const phase = eventPhase();
      if (phase !== "active" && phase !== "grace")
        return json(res, 400, { error:"活動期間才能施放煙火" });
      if (!(ch.event.fireworks > 0))
        return json(res, 400, { error:"沒有煙火，先用星火幣兌換" });
      const now = eventNow();
      if (now < ch.event.fireworkCdAt)
        return json(res, 400, { error:"煙火施放冷卻中，稍等一下" });
      ch.event.fireworks--; ch.event.fireworkCdAt = now + 3000; save();
      broadcast({ type:"event", kind:"firework", allMaps:false,
        x:Math.round(ch.x), y:Math.round(ch.y), zone:ch.zone, from:ch.name,
        text:`🎆 ${ch.name} 施放了星火煙火！` });
      return ok({ fireworks:ch.event.fireworks,
        text:`🎆 煙火綻放！同地圖玩家都看得到（剩 ${ch.event.fireworks} 發）` });
    }


    // ----- PvP 競技場（v3.0）：匹配/投降/觀戰/每週結算，伺服器權威 -----
    if (url.pathname === "/api/arena" && req.method === "GET"){
      if (need()) return;
      return json(res, 200, { ok:true, arena:arenaPayload(ch) });
    }
    if (url.pathname === "/api/arena/queue" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (!client) return json(res, 409, { error:"請先進入世界（WebSocket 連線）再匹配競技場" });
      if (ch.level < ARENA.minLevel)
        return json(res, 400, { error:`競技場需 Lv.${ARENA.minLevel} 以上（目前 Lv.${ch.level}）` });
      if (client.arenaId || client.arenaSpectateId)
        return json(res, 400, { error:"已在競技場對戰/觀戰中" });
      if (scopeOf(client) === "dungeon" || scopeOf(client) === "siege")
        return json(res, 400, { error:"副本/攻城中不能匹配競技場" });
      if (arenaQueue.some(q => q.username === user))
        return json(res, 400, { error:"已在匹配佇列中" });
      arenaQueue.push({ username:user, joinedAt:Date.now(), rating:ch.pvp.rating });
      tryArenaMatchmaking();
      save();
      return ok({ queued:!client.arenaId, inMatch:!!client.arenaId,
        text:client.arenaId ? "🏟️ 匹配成功，進入競技場！"
          : `🏟️ 匹配中…依積分接近配對，${ARENA.queueNpcMs/1000} 秒無對手將由 NPC 守衛補位` });
    }
    if (url.pathname === "/api/arena/cancel" && req.method === "POST"){
      if (need()) return;
      const i = arenaQueue.findIndex(q => q.username === user);
      if (i < 0) return json(res, 400, { error:"不在匹配佇列中" });
      arenaQueue.splice(i,1); save();
      return ok({ text:"🏟️ 已取消競技場匹配" });
    }
    if (url.pathname === "/api/arena/surrender" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      const m = client?.arenaId ? arenaMatches.get(client.arenaId) : null;
      const f = client ? arenaFighterOf(client) : null;
      if (!m || !f) return json(res, 400, { error:"不在競技場對戰中" });
      const opp = m.fighters.find(x => x !== f);
      finishArena(m, opp, `${f.name} 投降`);
      return ok({ text:"🏳️ 你已投降，積分結算完成" });
    }
    if (url.pathname === "/api/arena/spectate" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (!client) return json(res, 409, { error:"請先進入世界再觀戰" });
      if (client.arenaId) return json(res, 400, { error:"對戰中不能觀戰其他場次" });
      if (scopeOf(client) === "dungeon" || scopeOf(client) === "siege")
        return json(res, 400, { error:"副本/攻城中不能觀戰" });
      const m = arenaMatches.get(String(body.matchId||""));
      if (!m || m.finished) return json(res, 404, { error:"該對戰不存在或已結束" });
      if (client.arenaSpectateId === m.id) return ok({ text:"👀 觀戰中" });
      if (client.arenaSpectateId){
        const old = arenaMatches.get(client.arenaSpectateId);
        old?.spectators.delete(user);
      } else {
        client.arenaReturn = { zone:ch.zone, x:ch.x, y:ch.y, hp:ch.hp, mp:ch.mp };
      }
      const qi = arenaQueue.findIndex(q => q.username === user);
      if (qi >= 0) arenaQueue.splice(qi,1);
      client.arenaSpectateId = m.id; client.scope = "arena";
      client.move = { dx:0, dy:0 };
      ch.x = 480; ch.y = 520;
      m.spectators.add(user);
      arenaSend(m, { type:"event", kind:"arena",
        text:`👀 ${ch.name} 進入觀眾席（目前 ${m.spectators.size} 人觀戰）` });
      return ok({ text:`👀 觀戰【${m.fighters[0].name}】vs【${m.fighters[1].name}】（唯讀，競技面板可離開）` });
    }
    if (url.pathname === "/api/arena/leave-spectate" && req.method === "POST"){
      if (need()) return;
      const client = clientOf(user);
      if (!client?.arenaSpectateId) return json(res, 400, { error:"不在觀戰中" });
      const m = arenaMatches.get(client.arenaSpectateId);
      m?.spectators.delete(user);
      const ret = client.arenaReturn || { x:WORLD.SAFE.x, y:WORLD.SAFE.y };
      client.scope = null; client.arenaSpectateId = null; client.arenaReturn = null;
      ch.x = ret.x; ch.y = ret.y; if (ret.zone != null) ch.zone = ret.zone;
      return ok({ text:"👀 已離開觀眾席" });
    }
    if (url.pathname === "/api/arena/weekly/claim" && req.method === "POST"){
      if (need()) return;
      migrateChar(ch);
      if (ch.pvp.weekMatches <= 0)
        return json(res, 400, { error:"本週尚未打競技場，打滿 1 場即可依段位領每週結算獎勵" });
      if (ch.pvp.weeklyClaimed)
        return json(res, 400, { error:"本週競技場結算獎勵已領取，下週一（台灣時間）重置" });
      const rank = arenaRankOf(ch.pvp.rating);
      ch.pvp.weeklyClaimed = true;
      grantReward(ch, rank.weekly); save();
      return ok({ reward:rank.weekly,
        text:`🏟️ 每週結算（${rank.icon}${rank.name} ${ch.pvp.rating} 分）：+${rank.weekly.gold} 金、+${rank.weekly.diamond} 鑽、+${rank.weekly.seal} 印章` });
    }

    // ----- GM 後台 API（全部需 X-Admin-Token；未設 ADMIN_TOKEN 時停用）-----
    if (url.pathname === "/api/admin/status")
      return json(res, 200, { enabled:adminEnabled(), version:VERSION });
    if (url.pathname.startsWith("/api/admin/")){
      if (!adminAuth(req, res)) return;
      const route = url.pathname;
      if (route === "/api/admin/overview" && req.method === "GET"){
        takeEconSnapshot();
        const today = taipeiDateStr();
        return json(res, 200, { ok:true, version:VERSION, storage:storage.kind,
          uptime:Math.floor(process.uptime()), ccu:clients.size,
          accounts:Object.keys(state.accounts).length,
          characters:Object.keys(state.characters).length,
          guilds:Object.keys(state.guilds).length,
          banned:Object.values(state.accounts).filter(a=>a.banned).length,
          // 今日活躍：今日（台灣時間）有登入紀錄的帳號數（v2.3 前舊帳號下次登入起才有紀錄）
          activeToday:Object.values(state.accounts)
            .filter(a=>a.lastLoginAt && taipeiDateStr(a.lastLoginAt)===today).length,
          clientErrors24h:state.clientErrors.filter(e=>Date.now()-e.at<86400000).length,
          clientErrors:state.clientErrors.slice(-10).reverse(), backup:backupStatus(),
          econ:econTotals(), stats:gmStats() });
      }
      if (route === "/api/admin/players" && req.method === "GET"){
        const q = (url.searchParams.get("q")||"").trim();
        const sort = url.searchParams.get("sort")||"level";
        let rows = Object.values(state.characters).map(c=>adminPlayerRow(migrateChar(c)));
        if (q) rows = rows.filter(r => r.name.includes(q) || r.username.includes(q) ||
          (r.guildName||"").includes(q));
        const by = { level:(a,b)=>b.level-a.level||b.kills-a.kills,
          gold:(a,b)=>b.gold-a.gold, diamond:(a,b)=>b.diamond-a.diamond,
          lastLogin:(a,b)=>b.lastLoginAt-a.lastLoginAt,
          name:(a,b)=>a.name.localeCompare(b.name,"zh-Hant") };
        rows.sort(by[sort] || by.level);
        return json(res, 200, { players:rows.slice(0,500), total:rows.length });
      }
      if (route === "/api/admin/player" && req.method === "GET"){
        const target = charByName(url.searchParams.get("name")||"");
        if (!target) return json(res, 404, { error:"找不到該角色" });
        migrateChar(target); ensureDaily(target); ensureWeekly(target); ensurePass(target);
        const q = MAINQUESTS[target.mainIdx];
        const itemBrief = it => it ? { name:it.name, icon:it.icon, rar:it.rar, rarName:it.rarName,
          slot:it.slot, affix:it.affix } : null;
        return json(res, 200, { player:{ ...adminPlayerRow(target),
          exp:target.exp, expNeed:expNeed(target.level), hp:Math.floor(target.hp), maxHp:maxHp(target),
          zone:ZONES[target.zone]?.name, weaponPlus:target.weaponPlus, title:titleNameOf(target),
          palette:target.palette, potions:target.potions, scrolls:target.scrolls,
          equipped:{ weapon:itemBrief(target.equipped.weapon), armor:itemBrief(target.equipped.armor),
            accessory:itemBrief(target.equipped.accessory) },
          invCount:target.inv.length,
          invRarity:target.inv.reduce((a,i)=>(a[i.rar]=(a[i.rar]||0)+1,a),{}),
          mats:target.mats, cards:Object.keys(target.cards||{}).length,
          guardians:Object.keys(target.guardians||{}).length,
          mainQuest:q ? { idx:target.mainIdx, name:q.name, progress:mainQuestProgress(target,q), need:q.need }
            : { idx:target.mainIdx, name:"主線已全部完成", progress:0, need:0 },
          commissionsDone:target.commissionsDone, signinStreak:target.signinStreak,
          daily:{ kills:target.dailyKills, claimed:target.dailyClaimed.length },
          weekly:{ kills:target.weeklyKills, dungeon:target.weeklyDungeon, claimed:target.weeklyClaimed.length },
          pass:{ season:target.passSeason, exp:target.passExp, tier:passTierOf(target) },
          life:Object.fromEntries(Object.entries(target.life).map(([k,v])=>[k,v.lv])),
          lifeInvCount:target.lifeInv.length,
          dungeonToday:{ temple:target.dungeonDate===todayStr()?target.dungeonCount:0,
            onsen:target.onsenDate===todayStr()?target.onsenCount:0 } } });
      }
      if (route === "/api/admin/announce" && req.method === "POST"){
        const text = String(body.text||"").trim().slice(0,200);
        if (!text) return json(res, 400, { error:"公告內容不可空白" });
        broadcast({ type:"event", kind:"announce", text:`📢【全服公告】${text}` });
        auditLog("announce", "全服", text); save();
        return json(res, 200, { ok:true, delivered:clients.size });
      }
      if (route === "/api/admin/ban" && req.method === "POST"){
        const target = charByName(String(body.name||"")) ||
          (state.accounts[body.username] ? { username:body.username,
            name:state.characters[body.username]?.name || body.username } : null);
        if (!target) return json(res, 404, { error:"找不到該角色/帳號" });
        const acc = state.accounts[target.username];
        if (!acc) return json(res, 404, { error:"帳號不存在" });
        const banned = !!body.banned;
        acc.banned = banned;
        acc.banReason = banned ? String(body.reason||"").trim().slice(0,100) : "";
        acc.bannedAt = banned ? Date.now() : 0;
        let kicked = false;
        if (banned){
          revokeSessions(target.username);
          kicked = kickClient(clientOf(target.username),
            "⛔ 你的帳號已被管理員封鎖"+(acc.banReason?`（${acc.banReason}）`:""));
        }
        auditLog(banned?"ban":"unban", target.name, acc.banReason); save();
        return json(res, 200, { ok:true, name:target.name, banned, kicked });
      }
      if (route === "/api/admin/kick" && req.method === "POST"){
        const target = charByName(String(body.name||""));
        if (!target) return json(res, 404, { error:"找不到該角色" });
        revokeSessions(target.username); // 踢下線同時撤銷自動登入，需重新輸入密碼
        const kicked = kickClient(clientOf(target.username), "👋 你已被管理員請離線");
        auditLog("kick", target.name, kicked?"線上踢除":"不在線上"); save();
        return json(res, 200, { ok:true, name:target.name, kicked });
      }
      if (route === "/api/admin/grant" && req.method === "POST"){
        const amounts = {};
        for (const k of ["gold","diamond","seal"]){
          const v = body[k] === undefined ? 0 : Math.floor(+body[k]);
          if (!Number.isFinite(v) || v < 0 || v > GRANT_CAPS[k])
            return json(res, 400, { error:`${k} 金額不合法（單次上限 ${GRANT_CAPS[k]}）` });
          amounts[k] = v;
        }
        if (!amounts.gold && !amounts.diamond && !amounts.seal)
          return json(res, 400, { error:"至少填一種貨幣（大於 0）" });
        const all = body.target === "all";
        const targets = all ? Object.values(state.characters)
          : [charByName(String(body.target||""))].filter(Boolean);
        if (!targets.length) return json(res, 404, { error:"找不到發放對象" });
        const label = [amounts.gold&&`${amounts.gold} 金`, amounts.diamond&&`${amounts.diamond} 鑽`,
          amounts.seal&&`${amounts.seal} 印章`].filter(Boolean).join("、");
        for (const t of targets){
          migrateChar(t);
          for (const k of ["gold","diamond","seal"]) if (amounts[k]){
            t[k] += amounts[k]; ledger(t.id, k, amounts[k], "admin:grant"); }
          eventTo(clientOf(t.username), "announce", `🎁 管理員發放補償：+${label}`);
        }
        auditLog("grant", all?"全服":targets[0].name, `${label}（${targets.length} 人）`); save();
        return json(res, 200, { ok:true, count:targets.length, amounts });
      }

      if (route === "/api/admin/event" && req.method === "GET"){
        return json(res, 200, { ok:true, event:{ ...eventSummary(),
          enabled:state.event.enabled,
          graceUntil:state.event.endAt+EVENT_DEF.graceDays*86400000,
          newYearAt:EVENT_DEF.newYearAt, newYearGiftFired:state.event.newYearGiftFired,
          currency:EVENT_DEF.currency, tasks:EVENT_TASKS, shop:EVENT_SHOP,
          participants:Object.values(state.characters).filter(c=>(c.event?.totalEarned||0)>0).length,
          coinsOutstanding:Object.values(state.characters).reduce((a,c)=>a+(c.event?.coins||0),0) } });
      }
      if (route === "/api/admin/event" && req.method === "POST"){
        const ev = state.event;
        const startAt = body.startAt == null ? ev.startAt : +body.startAt;
        const endAt = body.endAt == null ? ev.endAt : +body.endAt;
        if (!Number.isFinite(startAt) || !Number.isFinite(endAt) || endAt <= startAt)
          return json(res, 400, { error:"活動起訖時間不合法（結束需晚於開始）" });
        if (body.enabled != null && typeof body.enabled !== "boolean")
          return json(res, 400, { error:"enabled 需為 true/false" });
        ev.startAt = startAt; ev.endAt = endAt;
        if (body.enabled != null) ev.enabled = body.enabled;
        ev.phaseSeen = eventPhase();
        auditLog("event", EVENT_DEF.name,
          `${ev.enabled?"啟用":"停用"} ${new Date(ev.startAt).toISOString()} ~ ${new Date(ev.endAt).toISOString()}`);
        save();
        return json(res, 200, { ok:true, event:eventSummary() });
      }
      if (route === "/api/admin/event/announce" && req.method === "POST"){
        const text = String(body.text || "").trim().slice(0,200);
        if (!text) return json(res, 400, { error:"活動公告內容不可空白" });
        broadcast({ type:"event", kind:"festival", text:`🎆【${EVENT_DEF.name}】${text}` });
        auditLog("event-announce", EVENT_DEF.name, text); save();
        return json(res, 200, { ok:true, delivered:clients.size });
      }
      if (route === "/api/admin/economy" && req.method === "GET"){
        takeEconSnapshot(); save();
        return json(res, 200, { ok:true, totals:econTotals(),
          snapshots:state.econSnapshots.slice(-7),
          recentTrades:state.marketHistory.slice(-20).reverse(),
          note:"金幣產出/回收依 ledger 當日彙總（排除交易所買賣轉移）；快照自 v2.3 上線起累積，ledger 僅保留最近 5000 筆" });
      }
      if (route === "/api/admin/audit" && req.method === "GET")
        return json(res, 200, { audit:state.audit.slice(-100).reverse() });
      if (route === "/api/admin/backup" && req.method === "GET"){
        state.meta.lastBackupAt = Date.now();
        auditLog("backup", "存檔匯出", ""); save();
        const date = taipeiDateStr();
        res.writeHead(200, { "Content-Type":"application/json; charset=utf-8",
          "Content-Disposition":`attachment; filename="aetheria-backup-${date}.json"`,
          ...(res.__corsOrigin ? { "Access-Control-Allow-Origin":res.__corsOrigin } : {}) });
        return res.end(JSON.stringify({ exportedAt:new Date().toISOString(), version:VERSION, state }));
      }
      if (route === "/api/admin/restore" && req.method === "POST"){
        // v3.8 還原：需輸入確認字串、驗證備份結構，覆蓋前先把現況記入 audit
        if (body.confirm !== "RESTORE")
          return json(res, 400, { error:"請輸入確認字串 RESTORE" });
        const incoming = body.backup?.state || body.state;
        if (!incoming || typeof incoming !== "object" ||
            !incoming.accounts || typeof incoming.accounts !== "object" ||
            !incoming.characters || typeof incoming.characters !== "object")
          return json(res, 400, { error:"備份格式不正確（需含 state.accounts 與 state.characters）" });
        const before = { accounts:Object.keys(state.accounts).length,
          characters:Object.keys(state.characters).length };
        const keepMeta = { ...state.meta, lastRestoreAt:Date.now() };
        for (const k of Object.keys(state)) delete state[k];
        Object.assign(state, incoming, { meta:keepMeta }); // 原地替換，__state 參照不失效
        state.audit = Array.isArray(state.audit) ? state.audit : [];
        state.clientErrors = Array.isArray(state.clientErrors) ? state.clientErrors : [];
        for (const ch of Object.values(state.characters)) migrateChar(ch);
        auditLog("restore", "存檔還原",
          `帳號 ${before.accounts}→${Object.keys(state.accounts).length}、角色 ${before.characters}→${Object.keys(state.characters).length}`);
        save();
        for (const c of clients) eventTo(c, "announce", "🛠️ 伺服器已還原存檔，請重新整理頁面");
        return json(res, 200, { ok:true, before,
          after:{ accounts:Object.keys(state.accounts).length,
            characters:Object.keys(state.characters).length } });
      }
      return json(res, 404, { error:"unknown admin route" });
    }

    const STATIC = { "/":"online.html", "/online.html":"online.html", "/index.html":"index.html", "/single.html":"single.html",
      "/src/game.js":"src/game.js", "/src/style.css":"src/style.css", "/src/art.js":"src/art.js", "/src/audio.js":"src/audio.js", "/src/immersive.js":"src/immersive.js", "/src/ui.js":"src/ui.js", "/src/weather.js":"src/weather.js",
      "/src/bundle.js":"src/bundle.js", "/src/style.min.css":"src/style.min.css", "/sw.js":"sw.js",
      "/admin":"admin.html", "/manifest.webmanifest":"manifest.webmanifest", "/icon-192.png":"icon-192.png", "/icon-512.png":"icon-512.png" };
    if (req.method === "GET" && /^\/assets\/[a-z0-9-]+\.(webp|png|jpg)$/.test(url.pathname))
      STATIC[url.pathname] = url.pathname.slice(1); // v5.9 sprite 圖
    if (req.method === "GET" && STATIC[url.pathname]){
      const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
      const rel = STATIC[url.pathname];
      // v3.7：優先供應 dist/ 打包版（bundle+壓縮），沒有 dist 時退回原始檔
      const distFile = path.join(root, "dist", rel);
      const file = rel !== "admin.html" && fs.existsSync(distFile) ? distFile : path.join(root, rel);
      const type = file.endsWith(".css") ? "text/css" : file.endsWith(".js") ? "text/javascript"
        : file.endsWith(".webmanifest") ? "application/manifest+json" : file.endsWith(".webp") ? "image/webp" : file.endsWith(".png") ? "image/png" : file.endsWith(".jpg") ? "image/jpeg" : "text/html";
      // v3.7 快取：帶 ?v= 版號的資產長快取；HTML 與 sw.js 不快取，確保拿到新版
      const cache = url.searchParams.has("v") ? "public, max-age=31536000, immutable"
        : (rel.endsWith(".html") || rel === "sw.js") ? "no-cache"
        : "public, max-age=3600";
      try { const content = fs.readFileSync(file);
        res.writeHead(200, { "Content-Type": type === "image/png" ? type : type + "; charset=utf-8",
          "Cache-Control": cache }); return res.end(content);
      } catch { return json(res, 404, { error:"frontend file missing" }); }
    }
    return json(res, 404, { error:"not found" });
  });

  server.on("upgrade", (req, socket) => {
    const url = new URL(req.url, "http://x");
    // v4.3：token 改走 Sec-WebSocket-Protocol 標頭，不再出現在網址（舊版 query 仍相容）
    const wsToken = String(req.headers["sec-websocket-protocol"] || "").split(",")[0].trim()
      || url.searchParams.get("token") || "";
    const username = verifySession(wsToken);
    const ch = username && !state.accounts[username]?.banned
      ? migrateChar(state.characters[username]) : null;
    if (url.pathname !== "/ws" || !ch) return socket.destroy();
    wsAccept(req, socket);
    const client = { socket, username, char:ch, move:{dx:0,dy:0}, scope:null, msgAt:[], chatAt:0,
      proto: Math.min(2, Math.max(1, +url.searchParams.get("proto") || 1)), slowCache:{} };
    clients.add(client);
    sendTo(client, { type:"welcome", you:pubChar(ch), zone:ZONES[ch.zone].name, version:VERSION });
    broadcast({ type:"event", kind:"join", text:`👋 ${ch.name} 進入世界` });
    for (const c of clients){ // v4.4 社交通知
      if (c.username === username) continue;
      if ((c.char.friends||[]).includes(username))
        eventTo(c,"social",`🟢 好友 ${ch.name}（Lv${ch.level}）上線了`);
      else if (ch.guildId && c.char.guildId === ch.guildId)
        eventTo(c,"social",`🩸 血盟成員 ${ch.name} 上線了`);
    }
    let closed = false;
    const onClose = () => { if (closed) return; closed = true;
      // 競技場：排隊中移除；對戰中斷線判負；觀戰中離席（先結算再刪 client）
      { const qi = arenaQueue.findIndex(q => q.username === username);
        if (qi >= 0) arenaQueue.splice(qi,1);
        if (client.arenaSpectateId){
          arenaMatches.get(client.arenaSpectateId)?.spectators.delete(username);
          client.arenaSpectateId = null; client.scope = null;
        }
        if (client.arenaId){
          const m = arenaMatches.get(client.arenaId);
          const f = m?.fighters.find(x => x.username === username);
          const opp = m?.fighters.find(x => x !== f);
          if (m && f && opp) finishArena(m, opp, `${ch.name} 斷線判負`);
        } }
      if (client.char) client.char.lastOfflineAt = Date.now();
      clients.delete(client);
      if (client.dungeonId){ const d = dungeons.get(client.dungeonId);
        client.scope = null; client.dungeonId = null;
        if (d && dungeonPresent(d).length === 0) dungeons.delete(d.id); }
      save(); socket.destroy();
      broadcast({ type:"event", kind:"leave", text:`👋 ${ch.name} 離開世界` }); };
    wsParser(socket, text => {
      const now = Date.now();
      client.msgAt = client.msgAt.filter(t => now-t < 1000); client.msgAt.push(now);
      if (client.msgAt.length > 30) return;
      let msg; try { msg = JSON.parse(text); } catch { return; }
      if (msg.type === "move")
        client.move = { dx:Math.max(-1,Math.min(1,+msg.dx||0)), dy:Math.max(-1,Math.min(1,+msg.dy||0)) };
      else if (msg.type === "dodge"){ // v8.76 閃避翻滾
        const now = Date.now();
        if (now < (ch.dodgeCdUntil||0)) eventTo(client,"dodge","🤸 翻滾冷卻中");
        else { ch.dodgeCdUntil = now + 2500; ch.dodgeUntil = now + 450;
          const mv = client.move, n = Math.hypot(mv.dx,mv.dy);
          const dx = n>0 ? mv.dx/n : 1, dy = n>0 ? mv.dy/n : 0;
          const small = scopeOf(client)==="dungeon"||scopeOf(client)==="siege"||scopeOf(client)==="arena";
          ch.x = Math.max(24, Math.min((small?WORLD.SW:WORLD.W)-24, ch.x + dx*170));
          ch.y = Math.max(24, Math.min((small?WORLD.SH:WORLD.H)-24, ch.y + dy*170));
          eventTo(client,"dodge","🤸 翻滾閃避！"); save(); } }
      else if (msg.type === "autoskill"){ // v8.76 自動技能開關
        if (!ch.autoSkill && (ch.diamond||0) < 1)
          eventTo(client,"skill","💎 鑽石不足，無法開啟自動技能（每 10 秒扣 1 鑽）");
        else { ch.autoSkill = !ch.autoSkill;
          ch.autoSkillNextAt = Date.now() + 10000;
          eventTo(client,"skill",ch.autoSkill?"✨ 自動技能開啟（每 10 秒扣 1 鑽）":"✨ 自動技能關閉");
          save(); } }
      else if (msg.type === "mount"){ // v8.76 上下坐騎
        if (!ch.mount) eventTo(client,"mount","🐴 還沒有坐騎，去村莊馬廄購買");
        else { ch.riding = !ch.riding; eventTo(client,"mount",ch.riding?"🐴 騎上坐騎，移速 +60%":"🐴 下馬"); save(); } }
      else if (msg.type === "attack") playerAttack(client, String(msg.targetId||""));
      else if (msg.type === "skill"){
        const idx = msg.idx !== undefined ? +msg.idx : (+msg.slot||1)-1;
        castSkill(client, Math.max(0,Math.min(4,idx)), String(msg.targetId||""));
      }
      else if (msg.type === "zone"){
        const zi = Math.max(0, Math.min(ZONES.length-1, +msg.zone||0));
        if (scopeOf(client) === "arena") eventTo(client,"arena","🏟️ 競技場中不能切換地圖（投降或打完再離開）");
        else if (scopeOf(client).startsWith("zone:")){
          ch.zone = zi; ch.x = WORLD.SAFE.x; ch.y = WORLD.SAFE.y; spawnZone(zi);
          eventTo(client,"zone",`🗺️ 前往 ${ZONES[zi].name}（${ZONES[zi].lv}）${ch.level<ZONES[zi].rec?" ⚠️ 等級低於建議":""}`);
          save();
        }
      }
      else if (msg.type === "potion"){
        if (scopeOf(client) === "arena" && client.arenaId) arenaPotion(client);
        else if (scopeOf(client) === "arena") eventTo(client,"arena","👀 觀戰中不能使用藥水");
        else if (ch.potions > 0 && ch.hp < maxHp(ch)){
          ch.potions--;
          ch.hp = Math.min(maxHp(ch), ch.hp + Math.floor(maxHp(ch)*0.45));
          eventTo(client,"potion",`🧪 使用藥水，剩 ${ch.potions} 瓶`); save();
        }
      }
      else if (msg.type === "cityscroll"){ // v8.76 回城卷
        if (scopeOf(client) === "arena") eventTo(client,"arena","🏟️ 競技場中禁用回城卷");
        else if (scopeOf(client).startsWith("zone:") && (ch.cityScrolls||0) > 0){
          ch.cityScrolls--; ch.zone = 7; ch.x = WORLD.SAFE.x; ch.y = WORLD.SAFE.y;
          eventTo(client,"teleport","🏰 使用回城卷，傳回蒼穹之城"); save();
        } else eventTo(client,"teleport","🏰 沒有回城卷（商人・小梅販售 50 金）");
      }
      else if (msg.type === "teleport"){
        if (scopeOf(client) === "arena") eventTo(client,"arena","🏟️ 競技場中禁用瞬移卷");
        else if (scopeOf(client).startsWith("zone:") && ch.scrolls > 0){
          ch.scrolls--; ch.x = WORLD.SAFE.x; ch.y = WORLD.SAFE.y;
          ch.hp = Math.min(maxHp(ch), ch.hp+50);
          eventTo(client,"teleport","🌀 瞬間移動回村莊安全區"); save();
        } else eventTo(client,"teleport","🌀 沒有瞬移卷或目前不能瞬移");
      }
      else if (msg.type === "chat" && now - client.chatAt > 2000){
        client.chatAt = now;
        broadcast({ type:"chat", from:ch.name, text:String(msg.text||"").slice(0,120) });
      }
      else if (msg.type === "ping") sendTo(client, { type:"pong" });
    }, onClose);
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)){
  const server = createServer();
  server.listen(PORT, () =>
    console.log(`⚔️ 蒼穹盟約多人版 v${VERSION} 後端啟動 http://localhost:${PORT}  (health: /health, ws: /ws, storage: ${storage.kind})`));
  // Render 重新部署/休眠會送 SIGTERM：先 flush 最後一次存檔再退出（最多等 10 秒）。
  let shuttingDown = false;
  for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, async () => {
    if (shuttingDown) return; shuttingDown = true;
    console.log(`🛑 收到 ${sig}，寫入最後一次存檔後關閉…`);
    server.close();
    await Promise.race([storage.close(), new Promise(r => setTimeout(r, 10000))]);
    process.exit(0);
  });
}
