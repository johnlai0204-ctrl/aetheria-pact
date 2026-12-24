"use strict";
/* 蒼穹盟約 Aetheria Pact — 單機測試版 v8.63（角色與怪物精緻化＋天氣晝夜＋光影氛圍包＋PvP 競技場 NPC 對手版＋分類按鈕抽屜＋節慶活動・蒼穹跨年祭；選單 HUD；生態 AI；大世界；家園寵物；生活系統；吉卜力水彩）
   多人架構保留在 server/ + online.html，本檔為零依賴單機版。 */
const CLASSES = {
  knight:  {name:"騎士", hp:340, mp:80,  atk:16, def:12, range:56,  speed:2.7, color:"#f59e0b",
    skills:[["衝鋒暈","single",2.0,12,4,"暈眩2秒"],["旋風斬","aoe",1.5,20,8,"範圍攻擊"],["鐵壁","buff",0,15,20,"防禦+50% 8秒"],["審判之劍","single",3.6,35,25,"大招"]]},
  ranger:  {name:"遊俠", hp:240, mp:110, atk:15, def:7,  range:200, speed:3.2, color:"#4ade80",
    skills:[["穿透箭","single",2.0,10,4,"無視部分防禦"],["箭雨","aoe",1.4,22,9,"範圍攻擊"],["疾風步","buff",0,12,18,"移速+40% 6秒"],["狙擊","single",3.8,30,25,"大招"]]},
  warlock: {name:"術士", hp:210, mp:210, atk:18, def:5,  range:180, speed:2.8, color:"#c084fc",
    skills:[["火球術","single",2.1,14,4,""],["隕石術","aoe",1.7,28,10,"範圍攻擊"],["魔力護盾","buff",0,20,20,"防禦+50% 8秒"],["末日審判","aoe",2.8,45,30,"大招範圍"]]},
  monarch: {name:"君主", hp:290, mp:140, atk:13, def:10, range:56,  speed:2.8, color:"#ffd970",
    skills:[["王者之劍","single",1.9,12,4,""],["盟約祝福","heal",0,25,12,"回復35% HP"],["威嚴","aoe",1.3,20,9,"範圍攻擊"],["天命降臨","single",3.4,35,25,"大招"]]},
};
// 怪物資料：[名稱,等級,HP,攻擊,經驗,圖示,性格,群體支援?]；性格 aggro 主動 / passive 被動 / coward 膽小
const ZONES = [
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
];
// 副本設定：沉沒神殿每日 3 次、星空溫泉鄉每日 2 次（分開計算），與多人版相同
const DUNGEONS={
  temple:{id:"temple",name:"沉沒神殿",icon:"🛕",rec:15,daily:3,countKey:"dungeonCount",dateKey:"dungeonDate",
    floors:[["神殿守衛","💂"],["沉沒祭司","🧙"],["深海魔像","🗿"]],boss:["深海祭司王","🐙"],
    hpMul:1,atkMul:1,expMul:1,passExp:30,purpleRate:0.3,reward:{gold:3000,diamond:10,seal:6},mats:null},
  onsen:{id:"onsen",name:"星空溫泉鄉",icon:"♨️",rec:45,daily:2,countKey:"onsenCount",dateKey:"onsenDate",
    floors:[["溫泉小精靈","🧚"],["星屑守衛","⭐"],["燈籠妖","🏮"]],boss:["月見溫泉女王","🌙"],
    hpMul:1.9,atkMul:1.45,expMul:2.2,passExp:50,purpleRate:0.55,
    reward:{gold:8000,diamond:20,seal:12},mats:{mithril:3,dragonscale:1}},
};
const RARITIES = [["white","白",.55,1,2],["green","綠",.30,2.2,5],["blue","藍",.11,5,11],["purple","紫",.033,14,22],["red","紅",.007,40,42]];
const GEAR = [ // [名稱, 部位, 圖示]
  ["長劍","weapon","🗡️"],["雙手劍","weapon","⚔️"],["匕首","weapon","🔪"],["長弓","weapon","🏹"],["法杖","weapon","🪄"],
  ["盾牌","armor","🛡️"],["鎧甲","armor","🥋"],["頭盔","armor","⛑️"],["長靴","armor","🥾"],["戒指","accessory","💍"]];
const SLOTNAME = {weapon:"武器",armor:"防具",accessory:"飾品"};
const MAINQUESTS = [
  {name:"初入試煉平原", desc:"擊敗任意怪物 5 隻", need:5, type:"kills", reward:{gold:200,potions:3}},
  {name:"第一件裝備", desc:"取得任意裝備 1 件（打怪掉落）", need:1, type:"items", reward:{gold:300}},
  {name:"委託新手", desc:"完成委託任務 1 次", need:1, type:"commissions", reward:{seal:2,gold:200}},
  {name:"平原霸主", desc:"累計擊敗 30 隻怪物", need:30, type:"kills", reward:{gold:800,diamond:2}},
  {name:"前往蛙沼澤", desc:"等級達到 8 級", need:8, type:"level", reward:{gold:1000,potions:5}},
  {name:"圖鑑收藏家", desc:"圖鑑解鎖 3 種怪物血條（各擊殺3隻）", need:3, type:"codex", reward:{seal:5,diamond:3}},
  {name:"古鎮探險", desc:"等級達到 18 級", need:18, type:"level", reward:{gold:3000,diamond:5}},
  {name:"盟約之路", desc:"等級達到 30 級，準備挑戰熔火礦坑", need:30, type:"level", reward:{gold:8000,diamond:10}},
  {name:"雲端花園之門", desc:"等級達到 45 級，前往雲端花園", need:45, type:"level", reward:{gold:15000,diamond:15}},
  {name:"花園巡禮", desc:"在雲端花園擊敗怪物 30 隻", need:30, type:"cloudKills", reward:{gold:20000,diamond:20,seal:10}},
  {name:"星淵之門", desc:"等級達到 60 級，前往星淵裂隙", need:60, type:"level", reward:{gold:30000,diamond:25}},
  {name:"裂隙巡獵", desc:"在星淵裂隙擊敗怪物 30 隻", need:30, type:"riftKills", reward:{gold:40000,diamond:30,seal:15}},
  {name:"星淵碎片", desc:"累計收集裂隙碎片 20 個", need:20, type:"riftShards", reward:{gold:50000,diamond:40,seal:20}},
  {name:"星空溫泉鄉", desc:"通關副本「星空溫泉鄉」1 次（建議 45 級＋組隊）", need:1, type:"onsenClears", reward:{gold:25000,diamond:25,seal:15}},
  {name:"蒼穹神殿之門", desc:"等級達到 75 級，前往蒼穹神殿", need:75, type:"level", reward:{gold:60000,diamond:50}},
  {name:"神殿巡禮", desc:"在蒼穹神殿擊敗怪物 30 隻", need:30, type:"templeKills", reward:{gold:80000,diamond:60,seal:25}},
  {name:"神殿徽記", desc:"累計收集神殿徽記 20 個", need:20, type:"templeSeals", reward:{gold:100000,diamond:80,seal:30}},
];
const $ = id => document.getElementById(id);
const cv = $("game"), ctx = cv.getContext("2d");
let S, monsters = [], keys = {}, last = performance.now(), saveTimer = 0;
let floaters = [], particles = [], selectedInv = -1, joyVec = {dx:0,dy:0};
let allies = [], siege = null, dungeonRun = null, arenaRun = null, marketListings = [];
let slashes = [], souls = [], skillFx = [], heroFace = 1, heroAtkAt = 0, shakeUntil = 0;
/* v3.3 精緻化演出狀態（純前端）：技能姿勢/受擊表情/連擊/死亡消散/掉落光柱/BOSS 登場 */
let heroSkillIdx = -1, heroSkillAt = 0, heroHurtAt = 0, heroLastMoveAt = Date.now(), heroLevelUpAt = 0, heroDeathAt = 0;
let heroPrevPos = null, heroMotion = {moving:false,speed:0};
let comboState = {count:0,lastAt:0,shownAt:0};
let deathFx = [], lootFx = [], bossBanner = null;
const bossSeen = new WeakSet(), bossEntranceAt = new WeakMap(), bossEnragedSeen = new WeakSet();
function registerComboHit(){ const now=Date.now();
  comboState.count = now-comboState.lastAt<=2600 ? comboState.count+1 : 1;
  comboState.lastAt=now; comboState.shownAt=now; return comboState.count; }
function slowMoIfEnabled(ms){ if(!window.AetheriaUI||AetheriaUI.settings.slowMo!==false)Feel.slowMo(ms); }
const Iso=Art.Iso; let cam=null, lastRegionId="", regionToast=null; // v2.6 大世界鏡頭跟隨
const AFFIXES=[["atk","攻擊"],["def","防禦"],["crit","暴擊率"],["hp","生命"]];
const affixText=it=>it&&it.affix?`｜詞綴 ${AFFIXES.find(a=>a[0]===it.affix.type)[1]} +${it.affix.val}${it.affix.type==="crit"?"%":""}`:"";
function rollAffix(rar){
  if(rar[0]==="white") return null;
  const type=AFFIXES[Math.floor(Math.random()*AFFIXES.length)][0];
  const base=rar[4];
  return {type, val:type==="crit"?Math.max(1,Math.round(base/3)):type==="hp"?base*8:base};
}
function affixSum(type){ return Object.values(S.equipped).filter(Boolean)
  .reduce((a,it)=>a+(it.affix&&it.affix.type===type?it.affix.val:0),0); }
const setBonus=()=>{ const rars=Object.values(S.equipped).filter(Boolean).map(i=>i.rar);
  return rars.length===3&&new Set(rars).size===1?1.08:1; }; // 三件同稀有度套裝 +8%
const GUARDIANS=[["小火龍","🦎","green",3],["水精靈","🧚","green",3],["風妖精","🦋","blue",6],
 ["石巨人","🗿","blue",6],["暗影貓","🐈‍⬛","purple",12],["蒼穹龍","🐲","red",25]];
const ACHIEVEMENTS=[
 {id:"k100",name:"百人斬",desc:"累計擊殺 100",test:()=>S.kills>=100,reward:{gold:1000}},
 {id:"k500",name:"千錘百鍊",desc:"累計擊殺 500",test:()=>S.kills>=500,reward:{gold:5000,diamond:5}},
 {id:"lv20",name:"嶄露頭角",desc:"等級 20",test:()=>S.level>=20,reward:{diamond:5}},
 {id:"siege1",name:"攻城先鋒",desc:"攻城勝利 1 次",test:()=>S.siegeWins>=1,reward:{diamond:10,seal:5}},
 {id:"card6",name:"收藏家",desc:"收集 6 種怪物卡",test:()=>Object.keys(S.cards).length>=6,reward:{seal:8}},
 {id:"wb1",name:"屠龍者",desc:"擊敗世界 BOSS 1 次",test:()=>S.worldBossKills>=1,reward:{diamond:15}},
 {id:"cloud50",name:"雲端漫步者",desc:"雲端花園擊殺 50",test:()=>(S.cloudKills||0)>=50,reward:{diamond:10,seal:8}},
 {id:"onsen3",name:"溫泉達人",desc:"星空溫泉鄉通關 3 次",test:()=>(S.onsenClears||0)>=3,reward:{diamond:15,seal:10}},
 {id:"arena10",name:"競技新星",desc:"競技場勝場 10",test:()=>(S.pvp?.wins||0)>=10,reward:{diamond:10,seal:8}},
 {id:"arenaGold",name:"黃金鬥士",desc:"競技場積分達 1400",test:()=>(S.pvp?.rating||0)>=1400,reward:{diamond:20,seal:15}}]; // siege: {phase:'tower'|'crown'|'hold', holdUntil, endsAt, waveAt}
const MATERIALS={iron:{name:"鐵片",icon:"🔩"},steel:{name:"精鋼",icon:"⚙️"},
  mithril:{name:"秘銀",icon:"✨"},dragonscale:{name:"龍鱗片",icon:"🐉"}};
const DISMANTLE_YIELD={white:{iron:2},green:{iron:4,steel:1},blue:{steel:4,mithril:1},
  purple:{mithril:4,dragonscale:1},red:{mithril:6,dragonscale:4}};
const CRAFT_RECIPES={blue:{rarName:"藍",rate:0.85,gold:800,mats:{steel:12,mithril:2}},
  purple:{rarName:"紫",rate:0.65,gold:3000,mats:{mithril:10,dragonscale:3}}};
const TITLES=[
 {id:"newbie",name:"初入蒼穹",desc:"建立角色",test:()=>true},
 {id:"k100",name:"百人斬",desc:"累計擊殺 100",test:()=>S.kills>=100},
 {id:"k500",name:"千錘百鍊",desc:"累計擊殺 500",test:()=>S.kills>=500},
 {id:"lv20",name:"嶄露頭角",desc:"等級 20",test:()=>S.level>=20},
 {id:"lv30",name:"盟約行者",desc:"等級 30",test:()=>S.level>=30},
 {id:"card6",name:"圖鑑收藏家",desc:"收集 6 種怪物卡",test:()=>Object.keys(S.cards||{}).length>=6},
 {id:"wb1",name:"屠龍者",desc:"擊敗世界 BOSS 1 次",test:()=>S.worldBossKills>=1},
 {id:"siege1",name:"攻城先鋒",desc:"攻城勝利 1 次",test:()=>S.siegeWins>=1},
 {id:"craft1",name:"鍛造師",desc:"合成裝備成功 1 次",test:()=>(S.crafts||0)>=1},
 {id:"craft10",name:"宗師鍛造師",desc:"合成裝備成功 10 次",test:()=>(S.crafts||0)>=10},
 {id:"lv45",name:"雲端旅人",desc:"等級 45",test:()=>S.level>=45},
 {id:"castle",name:"城邦之主",desc:"所屬血盟為目前城主",test:()=>!!(S.guild&&S.castleOwner===S.guild.name)},
 {id:"newyear2027",name:"跨年星火使者",desc:"蒼穹跨年祭限定兌換",test:()=>(S.event?.exchanged||[]).includes("title")},
 {id:"arenaGold",name:"黃金鬥士",desc:"競技場積分達 1400（黃金段位）",test:()=>(S.pvp?.rating||0)>=1400},
 {id:"arenaKing",name:"蒼穹王者",desc:"競技場積分達 2100（蒼穹王者）",test:()=>(S.pvp?.rating||0)>=2100}];
const PALETTES=[
 {id:"default",name:"職業原色",color:null,cost:0},
 {id:"crimson",name:"緋紅",color:"#dc2626",cost:2000},
 {id:"azure",name:"蒼藍",color:"#2563eb",cost:2000},
 {id:"emerald",name:"翡翠",color:"#059669",cost:3000},
 {id:"violet",name:"紫晶",color:"#7c3aed",cost:5000},
 {id:"golden",name:"鎏金",color:"#d97706",cost:10000},
 {id:"starlight",name:"跨年星火",color:"#f59e0b",cost:0,event:true}];

// ===== PvP 競技場 v3.0（單機 NPC 對手版，規則與多人版一致）=====
const ARENA_RANKS=[
 {name:"青銅",icon:"🥉",min:0,weekly:{gold:1000,diamond:2,seal:2}},
 {name:"白銀",icon:"🥈",min:1100,weekly:{gold:2000,diamond:4,seal:4}},
 {name:"黃金",icon:"🥇",min:1400,weekly:{gold:4000,diamond:8,seal:8}},
 {name:"白金",icon:"💠",min:1700,weekly:{gold:7000,diamond:14,seal:14}},
 {name:"鑽石",icon:"💎",min:1900,weekly:{gold:12000,diamond:24,seal:24}},
 {name:"蒼穹王者",icon:"👑",min:2100,weekly:{gold:20000,diamond:40,seal:40}}];
function arenaRankOf(rating=1000){ let cur=ARENA_RANKS[0],idx=0;
  ARENA_RANKS.forEach((r,i)=>{ if(rating>=r.min){cur=r;idx=i;} });
  const next=ARENA_RANKS[idx+1]||null;
  return {...cur,index:idx,next:next?{...next,need:next.min-rating}:null}; }
const eloExpected=(a,b)=>1/(1+Math.pow(10,(b-a)/400));
function eloDelta(rating,oppRating,score,opts={}){
  const k=(opts.matches||0)<10?40:32;
  let d=k*(score-eloExpected(rating,oppRating));
  if(opts.repeat)d*=Math.max(0.35,1-opts.repeat*0.18);
  if(opts.npc)d=Math.max(-8,Math.min(12,d*0.5));
  d=Math.round(d);
  if(score===1&&d<1)d=1; if(score===0&&d>-1)d=-1;
  return d; }
const ARENA_CLASS={knight:{hp:1.12,atk:0.95,def:1.1},ranger:{hp:0.94,atk:1.0,def:0.92},
  warlock:{hp:0.90,atk:1.06,def:0.88},monarch:{hp:1.04,atk:0.94,def:1.02}};
function arenaStatsFor(src){ // 屬性壓制：等級/裝備/詞綴封頂，不吃寵物食物等增益
  const c=CLASSES[src.cls],m=ARENA_CLASS[src.cls];
  const lv=Math.max(1,Math.min(60,src.level|0||1)),gear=src.gear||{},aff=src.affix||{};
  const hp=Math.round(Math.max(900,Math.min(1700,(850+lv*10+Math.min(180,aff.hp||0))*m.hp)));
  return {hp,maxHp:hp,
    atk:Math.round(Math.max(35,Math.min(145,(c.atk+lv*2.2+
      Math.min(55,(gear.weapon||0)+(gear.accessory||0)/2)+Math.min(20,aff.atk||0))*m.atk))),
    def:Math.round(Math.max(8,Math.min(65,(c.def+lv*0.45+
      Math.min(35,gear.armor||0)+Math.min(15,aff.def||0))*m.def))),
    crit:Math.min(0.25,0.12+Math.min(13,aff.crit||0)/100),
    range:c.range,speed:c.speed*60,maxMp:c.mp+Math.min(60,lv)*9}; }
function arenaDamageCalc(attacker,defender,mult,kind="single"){
  let mm=mult; if(kind==="aoe")mm*=0.78;
  if(mm>2.6)mm=2.6+(mm-2.6)*0.35;
  const crit=Math.random()<(attacker.crit??0.12);
  const defMul=defender.buffKind==="def"&&Date.now()<(defender.buffUntil||0)?1.3:1;
  return {crit,dmg:Math.max(1,Math.floor(attacker.atk*mm*0.72*
    (100/(100+defender.def*defMul*1.35))*(0.88+Math.random()*0.24)*(crit?1.45:1)))}; }
const ARENA_NPC_NAMES=["影刃・夜嵐","白銀騎士・洛恩","疾風・小滿","焰術士・紅蓮",
  "蒼藍遊俠・澪","鐵壁・巴頓","星詠者・希爾","狂戰士・雷克斯","月影・朧","聖騎士・艾琳"];
const ARENA_LADDER=[["蒼穹王者・無雙","monarch",60,2280],["鑽石・夜刃","ranger",58,2010],
  ["白金・紅蓮","warlock",55,1810],["白金・鐵壁","knight",53,1740],
  ["黃金・小滿","ranger",48,1520],["黃金・洛恩","knight",46,1440],
  ["白銀・澪","warlock",40,1240],["白銀・巴頓","knight",36,1150],
  ["青銅・阿土","knight",28,980],["青銅・小草","ranger",24,900]];
function ensurePvp(){ // 賽季（台灣自然月）/每週結算重置，與多人版一致
  S.pvp=S.pvp&&typeof S.pvp==="object"?S.pvp:{};
  const pv=S.pvp;
  pv.rating=Math.max(0,Math.min(3000,Math.round(+pv.rating||1000)));
  for(const k of ["wins","losses","draws","streak","bestStreak","seasonWins","seasonLosses","weekMatches"])
    pv[k]=Math.max(0,pv[k]|0);
  if(typeof pv.season!=="string")pv.season="";
  if(typeof pv.weekKey!=="string")pv.weekKey="";
  pv.weeklyClaimed=!!pv.weeklyClaimed;
  pv.history=(Array.isArray(pv.history)?pv.history:[]).slice(0,20);
  pv.recent=pv.recent&&typeof pv.recent==="object"?pv.recent:{};
  const season=seasonKeyOf();
  if(!pv.season)pv.season=season;
  else if(pv.season!==season){ pv.rating=Math.round(1000+(pv.rating-1000)*0.5);
    pv.season=season; pv.seasonWins=0; pv.seasonLosses=0; pv.streak=0; }
  const wk=weekKeyOf();
  if(pv.weekKey!==wk){ pv.weekKey=wk; pv.weekMatches=0; pv.weeklyClaimed=false; }
  return pv; }

// ===== 生活系統 v2.4（釣魚/採集/烹飪，規則與多人版一致）=====
const LIFE_SKILLS={fish:{name:"釣魚",icon:"🎣"},gather:{name:"採集",icon:"🧺"},cook:{name:"烹飪",icon:"🍳"}};
const lifeExpNeed=lv=>Math.floor(40*Math.pow(lv,1.5)), LIFE_MAX_LV=20;
const FISH=[
 [["小溪魚","🐟",8],["彩鱗魚","🐠",22],["金鬚鯉","🎏",80]],
 [["沼澤鯰","🐟",20],["青玉魚","🐠",56],["月光鰻","🌙",200]],
 [["石紋魚","🐟",40],["古銅鯉","🐠",112],["星砂魚","✨",400]],
 [["熔岩蝦","🦐",75],["火紋魚","🔥",210],["龍息魚","🐲",750]],
 [["雲朵魚","☁️",130],["彩虹魚","🌈",364],["蒼穹錦鯉","🎏",1300]]];
const GATHER_ITEMS={herb:{name:"香草",icon:"🌿",prices:[6,14,28,52,90]},
 ore:{name:"礦石",icon:"⛏️",prices:[9,20,40,75,130]},
 wood:{name:"原木",icon:"🪵",prices:[5,12,24,45,78]}};
const GATHER_ZONE_NAME=["平原","沼澤","古鎮","熔火","雲端"];
const LIFE_NODES=ZONES.map((z,zi)=>{const o=zi*53%120;return[
 {id:`z${zi}-fish1`,kind:"fish",x:360+o,y:560},{id:`z${zi}-fish2`,kind:"fish",x:1780-o,y:600},
 {id:`z${zi}-herb`,kind:"herb",x:560,y:950-o},{id:`z${zi}-ore`,kind:"ore",x:1660-o,y:940},
 {id:`z${zi}-wood`,kind:"wood",x:300+o,y:1010}];});
const NODE_ICON={fish:"🎣",herb:"🌿",ore:"⛏️",wood:"🪵"};
const KINDNAME={fish:"魚",herb:"花草",ore:"礦石",wood:"木材",food:"食物"};
const RECIPES=[
 {id:"grilled",name:"田園烤魚",icon:"🍢",cookLv:1,price:60,needs:[{kind:"fish",n:2,minTier:0},{kind:"herb",n:1,minTier:0}],buff:{kind:"atk",pct:5,mins:10},desc:"攻擊 +5%（10 分鐘）"},
 {id:"salad",name:"採集者沙拉",icon:"🥗",cookLv:2,price:110,needs:[{kind:"herb",n:3,minTier:0}],buff:{kind:"exp",pct:10,mins:20},desc:"經驗 +10%（20 分鐘）"},
 {id:"soup",name:"香草魚湯",icon:"🍲",cookLv:2,price:95,needs:[{kind:"fish",n:2,minTier:0},{kind:"herb",n:2,minTier:0}],buff:{kind:"regen",pct:0.5,mins:5,healPct:20},desc:"立即回復 20% HP＋每秒回復 0.5%（5 分鐘）"},
 {id:"smoked",name:"木柴燻魚",icon:"🐟",cookLv:3,price:150,needs:[{kind:"fish",n:2,minTier:1},{kind:"wood",n:2,minTier:0}],buff:{kind:"atk",pct:8,mins:15},desc:"攻擊 +8%（15 分鐘）"},
 {id:"steak",name:"星空魚排",icon:"🍽️",cookLv:5,price:280,needs:[{kind:"fish",n:3,minTier:2},{kind:"herb",n:2,minTier:1},{kind:"ore",n:1,minTier:0}],buff:{kind:"atk",pct:12,mins:20},desc:"攻擊 +12%（20 分鐘）"},
 {id:"feast",name:"蒼穹盛宴",icon:"🍱",cookLv:8,price:520,needs:[{kind:"fish",n:4,minTier:3},{kind:"herb",n:3,minTier:2},{kind:"wood",n:2,minTier:1}],buff:{kind:"exp",pct:20,mins:30},desc:"經驗 +20%（30 分鐘）"}];
const cookRate=(lv,r)=>Math.min(0.95,0.70+lv*0.03-r.cookLv*0.02);
let gatherReadyAt={}, fishing=null;
const foodBuffOf=()=>(S.foodBuff&&Date.now()<S.foodBuff.until)?S.foodBuff:null;
function lifeItem(kind,name,icon,price,tier,rar="white",extra={}){
  const rarName={white:"白",green:"綠",blue:"藍",purple:"紫",red:"紅"}[rar]||"白";
  return {id:"life"+Date.now()+Math.floor(Math.random()*1e6),kind,name,icon,price,tier,rar,rarName,slot:"life",weight:1,...extra};}
function gainLifeExp(skill,n){
  const sk=S.life[skill]; if(!sk||sk.lv>=LIFE_MAX_LV)return;
  sk.exp+=n;
  while(sk.lv<LIFE_MAX_LV&&sk.exp>=lifeExpNeed(sk.lv)){sk.exp-=lifeExpNeed(sk.lv);sk.lv++;
    log(`${LIFE_SKILLS[skill].icon} ${LIFE_SKILLS[skill].name}熟練度升級！Lv.${sk.lv}`);SFX.levelup();}
  if(sk.lv>=LIFE_MAX_LV)sk.exp=0;}
function rollFish(zone){
  const wb=AetheriaWeather.bonusesAt(Date.now(),ZONES[zone].id); // v3.2 雨天釣魚加成
  const legendRate=Math.min(0.14,(0.03+S.life.fish.lv*0.0025)*wb.fishLegendMul);
  const rareRate=Math.min(0.52,(0.22+S.life.fish.lv*0.008)*wb.fishRareMul);
  const r=Math.random(), idx=r<legendRate?2:r<legendRate+rareRate?1:0;
  const [name,icon,price]=FISH[zone][idx];
  return lifeItem("fish",name,icon,price,zone,idx===2?"purple":idx===1?"blue":"white");}
const nearestLifeNode=()=>{
  if(siege||dungeonRun)return null;
  let best=null,bd=1e9;
  for(const n of LIFE_NODES[S.zone]){const d=Math.hypot(n.x-S.x,n.y-S.y);
    if(d<bd){bd=d;best=n;}}
  return bd<=120?best:null;};
const nodeReadyIn=n=>n.kind==="fish"?0:Math.max(0,Math.ceil(((gatherReadyAt[n.id]||0)-Date.now())/1000));
function lifeAction(){
  if(fishing){ const f=fishing; fishing=null; const now=Date.now();
    if(now<f.biteAt-150){log("🎣 太早收竿，魚還沒咬鉤…");renderPanels();return;}
    if(now>f.biteAt+f.windowMs){log("🎣 太晚了，魚跑掉了…");renderPanels();return;}
    const fish=rollFish(S.zone); S.lifeInv.push(fish);
    ensureDaily(); S.dailyLife=(S.dailyLife||0)+1; addEventProgress("life");
    gainLifeExp("fish",fish.rar==="purple"?30:fish.rar==="blue"?16:8);
    AU.SFX.loot(fish.rar); floater(S.x,S.y-50,fish.icon+" "+fish.name,"#7fc86e",18);
    log(`🎣 釣到【${fish.rarName}】${fish.icon}${fish.name}（約 ${fish.price} 金）`);
    save(); renderPanels(); return; }
  const n=nearestLifeNode();
  if(!n)return log("走近釣魚點（🎣）或採集點（🌿⛏️🪵）再操作");
  if(n.kind==="fish"){
    const biteIn=1200+Math.floor(Math.random()*1400);
    fishing={nodeId:n.id,biteAt:Date.now()+biteIn,
      windowMs:Math.min(1400,800+S.life.fish.lv*40)};
    log("🎣 拋竿！等浮標沉下（❗）瞬間按收竿"); renderPanels();
    setTimeout(()=>{if(fishing&&Date.now()>fishing.biteAt+fishing.windowMs+300){
      fishing=null;log("🎣 魚跑掉了…（太晚收竿）");renderPanels();}},biteIn+fishing.windowMs+400);
    return; }
  const ready=nodeReadyIn(n);
  if(ready)return log(`採集點刷新中，還要 ${ready} 秒`);
  gatherReadyAt[n.id]=Date.now()+45000;
  const g=GATHER_ITEMS[n.kind];
  const count=1+(Math.random()<0.55+S.life.gather.lv*0.01?1:0)
               +(Math.random()<0.15+S.life.gather.lv*0.008?1:0)
               +(Math.random()<AetheriaWeather.bonusesAt(Date.now(),ZONES[S.zone].id).gatherExtraChance?1:0); // v3.2 雪天採集加成
  for(let i=0;i<count;i++)S.lifeInv.push(lifeItem(n.kind,
    `${GATHER_ZONE_NAME[S.zone]}${g.name}`,g.icon,g.prices[S.zone],S.zone,
    S.zone>=3?"blue":S.zone>=1?"green":"white"));
  ensureDaily(); S.dailyLife=(S.dailyLife||0)+1; addEventProgress("life");
  gainLifeExp("gather",6+count*3);
  floater(S.x,S.y-50,`${g.icon} x${count}`,"#7fc86e",18);
  log(`${NODE_ICON[n.kind]} 採集到 ${g.icon}${GATHER_ZONE_NAME[S.zone]}${g.name} x${count}（約 ${g.prices[S.zone]*count} 金）`);
  save(); renderPanels();
}
const recipeEligible=need=>S.lifeInv.filter(i=>i.kind===need.kind&&(i.tier|0)>=(need.minTier|0));
function cookRecipe(recipe){
  if(S.life.cook.lv<recipe.cookLv)
    return log(`烹飪 Lv.${recipe.cookLv} 解鎖【${recipe.name}】（目前 Lv.${S.life.cook.lv}）`);
  const pools=recipe.needs.map(recipeEligible);
  const lack=recipe.needs.filter((n,i)=>pools[i].length<n.n);
  if(lack.length)return log("食材不足："+lack.map(n=>
    `${KINDNAME[n.kind]}${n.minTier?`（${ZONES[n.minTier].name}階以上）`:""} ${recipeEligible(n).length}/${n.n}`).join("、"));
  for(let i=0;i<recipe.needs.length;i++){
    const use=pools[i].slice().sort((a,b)=>(a.tier|0)-(b.tier|0)).slice(0,recipe.needs[i].n);
    const ids=new Set(use.map(x=>x.id));
    S.lifeInv=S.lifeInv.filter(x=>!ids.has(x.id)); }
  const rate=cookRate(S.life.cook.lv,recipe), success=Math.random()<rate;
  ensureDaily(); S.dailyLife=(S.dailyLife||0)+1; addEventProgress("life");
  gainLifeExp("cook",success?14:6);
  if(!success){log(`🍳 【${recipe.name}】烹飪失敗（成功率 ${Math.round(rate*100)}%），食材耗損`);}
  else{ S.lifeInv.push(lifeItem("food",recipe.name,recipe.icon,recipe.price,
      Math.max(...recipe.needs.map(n=>n.minTier||0)),"green",{buff:recipe.buff,recipeId:recipe.id}));
    SFX.equip(); log(`🍳 烹飪成功！${recipe.icon}【${recipe.name}】（${recipe.desc}）`); }
  save(); renderPanels();
}
function eatFood(id){
  const idx=S.lifeInv.findIndex(i=>i.id===id&&i.kind==="food");
  if(idx<0)return;
  const [food]=S.lifeInv.splice(idx,1);
  const b=food.buff||{kind:"atk",pct:5,mins:10};
  S.foodBuff={kind:b.kind,pct:b.pct,until:Date.now()+b.mins*60000,name:food.name,icon:food.icon};
  let healText="";
  if(b.healPct){const heal=Math.floor(maxHp()*b.healPct/100);
    S.hp=Math.min(maxHp(),S.hp+heal);healText=`，回復 ${heal} HP`;}
  SFX.potion(); log(`${food.icon} 吃下【${food.name}】${healText}，增益 ${b.mins} 分鐘（取代舊食物增益）`);
  save(); renderPanels();
}
let lifeFabSig="";
function updateLifeFab(){
  const btn=$("fab-life"); if(!btn)return;
  const n=fishing?null:nearestLifeNode();
  const sig=fishing?(Date.now()>=fishing.biteAt?"fish!":"fish"):n?n.kind:"";
  if(sig===lifeFabSig)return; lifeFabSig=sig; // 未變不碰 DOM
  if(fishing){btn.hidden=false;btn.textContent=Date.now()>=fishing.biteAt?"❗":"🎣";return;}
  btn.hidden=!n;
  if(n)btn.textContent=n.kind==="fish"?"🎣":NODE_ICON[n.kind];
}
// ===== 家園＋寵物 v2.5（規則與多人版一致）=====
const HOME_GRID={cols:8,rows:5};
const FURNITURE=[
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
  {id:"newyear-arch",name:"跨年燈籠拱門",icon:"🏮",price:0,comfort:18,event:true}];
const HOME_LEVELS=[0,15,40,80,140,220];
const homeLevelOf=c=>HOME_LEVELS.filter(t=>c>=t).length;
const restBuffPct=c=>Math.min(12,3+homeLevelOf(c)*1.5);
const SEEDS=[
  {id:"sunflower",name:"向日葵",icon:"🌻",seedPrice:20,growMins:10,sellPrice:48,tier:0},
  {id:"tomato",name:"番茄",icon:"🍅",seedPrice:35,growMins:20,sellPrice:84,tier:0},
  {id:"pumpkin",name:"南瓜",icon:"🎃",seedPrice:70,growMins:45,sellPrice:168,tier:1},
  {id:"strawberry",name:"草莓",icon:"🍓",seedPrice:110,growMins:60,sellPrice:264,tier:1},
  {id:"moonflower",name:"月見花",icon:"🌙",seedPrice:200,growMins:120,sellPrice:480,tier:2},
  {id:"rainbowmelon",name:"彩虹瓜",icon:"🌈",seedPrice:350,growMins:240,sellPrice:840,tier:2}];
const PET_SPECIES=[
  {id:"cat",name:"小貓",icon:"🐱",weight:30,bonus:"atk",desc:"攻擊加成"},
  {id:"dog",name:"小狗",icon:"🐶",weight:26,bonus:"gold",desc:"自動拾取金幣（擊殺金幣加成）"},
  {id:"bird",name:"小鳥",icon:"🐦",weight:18,bonus:"exp",desc:"經驗加成"},
  {id:"slime",name:"史萊姆寶寶",icon:"🟢",weight:12,bonus:"hp",desc:"生命上限加成"},
  {id:"fox",name:"小狐狸",icon:"🦊",weight:9,bonus:"crit",desc:"暴擊率加成"},
  {id:"cloudsheep",name:"雲朵羊寶寶",icon:"🐑",weight:5,bonus:"def",desc:"防禦加成"}];
const PET_EGG_PRICE=800, PET_MAX_LV=20;
const petExpNeed=lv=>Math.floor(30*Math.pow(lv,1.4));
function petBonusPct(kind,lv){ const sp=PET_SPECIES.find(x=>x.id===kind); if(!sp)return 0;
  const t=Math.min(1,Math.max(0,(lv-1)/(PET_MAX_LV-1)));
  if(sp.bonus==="gold")return +(5+t*5).toFixed(1);
  if(sp.bonus==="crit")return +(1.5+t*2).toFixed(1);
  return +(3+t*2).toFixed(1); }
const comfortOf=()=>(S.home?.furniture||[]).filter(f=>f.x!=null)
  .reduce((a,f)=>a+(FURNITURE.find(x=>x.id===f.fid)?.comfort||0),0);
const homeBuffOf=()=>(S.homeBuff&&Date.now()<S.homeBuff.until)?S.homeBuff:null;
const activePetOf=()=>(S.pets||[]).find(p=>p.id===S.petActive)||null;
function petBonusOf(){ const p=activePetOf(); if(!p)return null;
  const sp=PET_SPECIES.find(x=>x.id===p.kind);
  return sp?{kind:sp.bonus,pct:petBonusPct(p.kind,p.lv),pet:p,species:sp}:null; }

const petMul=kind=>{ const b=petBonusOf(); return b&&b.kind===kind?1+b.pct/100:1; };
// ===== 節慶活動 v2.9（單機：本機時間判定，排程/任務/兌換與多人版一致）=====
const EVENT_DEF={id:"newyear2027",name:"蒼穹跨年祭",icon:"🎆",
  startAt:Date.UTC(2026,11,29,16,0,0),endAt:Date.UTC(2027,0,3,15,59,59),
  graceDays:7,newYearAt:Date.UTC(2026,11,31,16,0,0),
  loginReward:{coins:20,gold:1000},newYearGift:{coins:50,diamond:10}};
const EVENT_TASKS=[
  {id:"d-kill30",scope:"daily",kind:"kill",name:"每日狩獵 30 隻怪物",need:30,coins:30},
  {id:"d-life5",scope:"daily",kind:"life",name:"每日生活操作 5 次（釣魚/採集/烹飪）",need:5,coins:20},
  {id:"d-visit1",scope:"daily",kind:"visit",name:"每日拜訪家園 1 次",need:1,coins:15},
  {id:"d-dungeon1",scope:"daily",kind:"dungeon",name:"每日副本通關 1 次",need:1,coins:25},
  {id:"t-kill300",scope:"total",kind:"kill",name:"活動期間累計狩獵 300 隻",need:300,coins:120},
  {id:"t-life30",scope:"total",kind:"life",name:"活動期間生活操作 30 次",need:30,coins:80},
  {id:"t-dungeon5",scope:"total",kind:"dungeon",name:"活動期間副本通關 5 次",need:5,coins:100},
  {id:"t-visit5",scope:"total",kind:"visit",name:"活動期間拜訪家園 5 次",need:5,coins:60}];
const EVENT_SHOP=[
  {id:"title",name:"限定稱號【跨年星火使者】",icon:"🏷️",cost:300,unique:true,desc:"永久稱號"},
  {id:"palette",name:"限定色票【跨年星火】",icon:"🎨",cost:350,unique:true,desc:"披風/盔甲星火橘金色"},
  {id:"furniture",name:"限定家具【跨年燈籠拱門】",icon:"🏮",cost:600,unique:true,desc:"舒適度 +18"},
  {id:"egg",name:"寵物蛋 x1",icon:"🥚",cost:250,desc:"可重複兌換"},
  {id:"diamond",name:"鑽石禮包 x10",icon:"💎",cost:200,desc:"可重複兌換"},
  {id:"seal",name:"印章禮包 x10",icon:"🔖",cost:150,desc:"可重複兌換"},
  {id:"firework",name:"星火煙火 x3",icon:"🎆",cost:60,desc:"施放煙火慶祝"}];
const taipeiDateStr=(t=Date.now())=>new Date(t+8*3600*1000).toISOString().slice(0,10);
function eventPhase(now=Date.now()){
  if(now<EVENT_DEF.startAt)return "scheduled";
  if(now<=EVENT_DEF.endAt)return "active";
  if(now<=EVENT_DEF.endAt+EVENT_DEF.graceDays*86400000)return "grace";
  return "ended"; }
const eventActive=()=>eventPhase()==="active";
function ensureEventDaily(){
  const d=taipeiDateStr();
  if(S.event.dailyDate!==d){ S.event.dailyDate=d; S.event.dailyProgress={}; S.event.dailyClaimed=[];
    for(const t of EVENT_TASKS)if(t.scope==="daily")S.event.dailyProgress[t.id]=0; } }
function grantEventCoins(n){ S.event.coins+=n; S.event.totalEarned+=n; }
function addEventProgress(kind,n=1){
  if(!S||!S.event||!eventActive())return;
  ensureEventDaily();
  for(const t of EVENT_TASKS){ if(t.kind!==kind)continue;
    const bag=t.scope==="daily"?S.event.dailyProgress:S.event.progress;
    const claimed=t.scope==="daily"?S.event.dailyClaimed:S.event.claimed;
    const before=bag[t.id]||0;
    bag[t.id]=Math.min(t.need,before+n);
    if(before<t.need&&bag[t.id]>=t.need&&!claimed.includes(t.id))
      log(`🎆 活動任務完成：${t.name}（可領 ${t.coins} 星火幣）`); } }
function eventTaskRows(){
  ensureEventDaily();
  return EVENT_TASKS.map(t=>{ const progress=(t.scope==="daily"?S.event.dailyProgress:S.event.progress)[t.id]||0;
    const claimed=(t.scope==="daily"?S.event.dailyClaimed:S.event.claimed).includes(t.id);
    return {...t,progress,claimed,ready:eventActive()&&progress>=t.need&&!claimed}; }); }
const eventReadyCount=()=>eventTaskRows().filter(t=>t.ready).length+
  (eventActive()&&S.event.loginDate!==taipeiDateStr()?1:0);
let eventCountdownFired=new Set();
function eventTickLocal(){
  if(!S||!S.event)return;
  const now=Date.now(), left=EVENT_DEF.newYearAt-now;
  if(eventActive()&&left>0&&left<=60000){
    const sec=Math.ceil(left/1000);
    if([60,30,10,5,4,3,2,1].includes(sec)&&!eventCountdownFired.has(sec)){
      eventCountdownFired.add(sec); log(`🎆 蒼穹跨年倒數 ${sec} 秒！`);
      floater(S.x,S.y-120,"🎆 倒數 "+sec,"#f4c95d",34); } }
  if(!S.event.newYearGiftClaimed&&now>=EVENT_DEF.newYearAt&&
     now<=EVENT_DEF.endAt+EVENT_DEF.graceDays*86400000){
    S.event.newYearGiftClaimed=true;
    grantEventCoins(EVENT_DEF.newYearGift.coins); S.diamond+=EVENT_DEF.newYearGift.diamond;
    const cols=["#f4c95d","#ff9eb5","#7fc8e8","#a5dd82","#c4b0e8","#e86a5e"];
    for(let i=0;i<7;i++)burst(S.x+(Math.random()*520-260),S.y-160+(Math.random()*180-90),cols[i%cols.length],34);
    floater(S.x,S.y-190,"🎆 新年快樂！","#f4c95d",30);
    log(`🎆🎉 新年快樂！跨年禮包：+${EVENT_DEF.newYearGift.coins} 星火幣、+${EVENT_DEF.newYearGift.diamond} 鑽石`);
    save(); renderPanels(); } }
setInterval(eventTickLocal,500);
let homeSelFurn=null, homeVisit=null, homeMsgText="", petRename={}, petFollow=null;
const NPC_HOMES=[
  {owner:"補師・小祈",comfort:86,homeLevel:4,likes:12,
   furniture:[{fid:"bed",x:1,y:0},{fid:"bookshelf",x:2,y:0},{fid:"lamp",x:3,y:1},
     {fid:"sofa",x:4,y:2},{fid:"plant",x:5,y:1},{fid:"rug",x:3,y:3},{fid:"table",x:5,y:3}],
   garden:[{seedId:"sunflower",icon:"🌻",ready:true,progress:1},{seedId:"tomato",icon:"🍅",ready:false,progress:.6,watered:true},
     {seedId:null},{seedId:"strawberry",icon:"🍓",ready:true,progress:1},{seedId:null},{seedId:null}],
   pet:{kind:"cat",name:"小祈的貓",lv:6}},
  {owner:"弓手・阿嵐",comfort:52,homeLevel:3,likes:7,
   furniture:[{fid:"chair",x:2,y:1},{fid:"table",x:3,y:1},{fid:"plant",x:4,y:0},
     {fid:"painting",x:5,y:1},{fid:"fireplace",x:6,y:2},{fid:"rug",x:4,y:3}],
   garden:[{seedId:"pumpkin",icon:"🎃",ready:false,progress:.4},{seedId:null},
     {seedId:"sunflower",icon:"🌻",ready:true,progress:1},{seedId:null},{seedId:null},{seedId:null}],
   pet:{kind:"bird",name:"阿嵐的鳥",lv:4}}];
function gardenView(){
  const now=Date.now();
  return S.home.garden.map((g,i)=>{ const sd=SEEDS.find(x=>x.id===g.seedId);
    return {plot:i,seedId:g.seedId,name:sd?.name||null,icon:sd?.icon||null,
      watered:g.watered,ready:!!sd&&now>=g.readyAt,
      leftSec:sd?Math.max(0,Math.ceil((g.readyAt-now)/1000)):0,
      progress:sd?Math.min(1,Math.max(0,(now-g.plantedAt)/Math.max(1,g.readyAt-g.plantedAt))):0}; });
}
const titleNameOf=()=>{const t=TITLES.find(x=>x.id===S.title);return t&&t.test()?t.name:"";};
const paletteColorOf=()=>PALETTES.find(p=>p.id===S.palette)?.color||null;
const COMPANIONS = {
  healer:{name:"補師・小祈", icon:"🧙‍♀️", role:"healer", atkMul:0.5, hpMul:0.8, range:170},
  archer:{name:"弓手・阿嵐", icon:"🏹", role:"dps", atkMul:0.9, hpMul:0.9, range:190},
  tank:{name:"騎士・鐵壁", icon:"🛡️", role:"tank", atkMul:0.7, hpMul:1.6, range:56},
};
const AU=window.AetheriaAudio, Feel=AU.Feel;

function fresh(cls="knight"){
  const c = CLASSES[cls];
  return {cls, level:1, exp:0, hp:c.hp, mp:c.mp, gold:500, diamond:0, seal:0, potions:10, scrolls:3,
    x:Iso.SAFE.x, y:Iso.SAFE.y, tx:Iso.SAFE.x, ty:Iso.SAFE.y, worldVer:3, target:null, auto:false, zone:0, weaponPlus:0,
    inv:[], equipped:{weapon:null,armor:null,accessory:null}, codex:{}, kills:0,
    questKills:0, questNeed:10, questTier:1, commissionsDone:0, mainIdx:0,
    atkCd:0, skillCd:[0,0,0,0], buffUntil:0, buffKind:"",
    guild:null, party:[], castleOwner:"夜幕盟約", siegeWins:0, taxClaimedAt:0,
    cards:{}, guardians:{}, guardianEquipped:null, achievements:[],
    dungeonDate:"", dungeonCount:0, worldBossAt:0, worldBossKills:0,
    cloudKills:0, riftKills:0, templeKills:0, templeSeals:0, templeSealsTotal:0, riftShards:0, riftShardsTotal:0, onsenClears:0, onsenDate:"", onsenCount:0,
    marketHistory:[], dailyDate:"", dailyKills:0, dailyCommissions:0, dailyClaimed:[],
    signinDate:"", signinStreak:0,
    weeklyKey:"", weeklyKills:0, weeklyDungeon:0, weeklyCommissions:0, weeklyEnhance:0,
    weeklyMarket:0, weeklyClaimed:[], passSeason:"", passExp:0, passClaimed:[],
    passPremium:false, passPremiumClaimed:[],
    mats:{iron:0,steel:0,mithril:0,dragonscale:0}, title:"", palette:"default",
    palettes:["default"], crafts:0, dailyLife:0, lifeInv:[], foodBuff:null,
    life:{fish:{lv:1,exp:0},gather:{lv:1,exp:0},cook:{lv:1,exp:0}},
    home:{furniture:[],garden:Array.from({length:6},()=>({seedId:null,plantedAt:0,readyAt:0,watered:false})),
      messages:[],likes:0,restDate:""},
    seeds:{},homeBuff:null,pets:[],petActive:null,petEggs:0,
    event:{coins:0,totalEarned:0,progress:{},claimed:[],dailyDate:"",dailyProgress:{},
      dailyClaimed:[],loginDate:"",exchanged:[],fireworks:0,newYearGiftClaimed:false},
    npcHomeState:{},
    pvp:{rating:1000,wins:0,losses:0,draws:0,streak:0,bestStreak:0,season:"",
      seasonWins:0,seasonLosses:0,weekKey:"",weekMatches:0,weeklyClaimed:false,
      history:[],recent:{},lastResult:null}};
}
function save(){ localStorage.setItem("aetheria-save", JSON.stringify(S)); }
function load(){
  try{ const s = JSON.parse(localStorage.getItem("aetheria-save"));
    if(s && CLASSES[s.cls]){ const out=Object.assign(fresh(s.cls), s);
      out.mats=Object.assign({iron:0,steel:0,mithril:0,dragonscale:0}, s.mats||{});
      if(!Array.isArray(out.palettes)||!out.palettes.length) out.palettes=["default"];
      if(!out.palettes.includes("default")) out.palettes.push("default");
      if(!PALETTES.some(p=>p.id===out.palette)||!out.palettes.includes(out.palette)) out.palette="default";
      if(typeof out.title!=="string") out.title="";
      out.life=out.life&&typeof out.life==="object"?out.life:{};
      for(const k of Object.keys(LIFE_SKILLS)){
        const sk=out.life[k]&&typeof out.life[k]==="object"?out.life[k]:{};
        out.life[k]={lv:Math.max(1,Math.min(LIFE_MAX_LV,sk.lv|0||1)),exp:Math.max(0,sk.exp|0)};}
      if(!Array.isArray(out.lifeInv))out.lifeInv=[];
      out.lifeInv=out.lifeInv.filter(i=>i&&["fish","herb","ore","wood","food"].includes(i.kind));
      if(out.foodBuff&&!(out.foodBuff.until>Date.now()))out.foodBuff=null;
      out.dailyLife=out.dailyLife|0;
      // 家園＋寵物 migration（v2.5）
      out.home=out.home&&typeof out.home==="object"?out.home:{};
      out.home.furniture=(Array.isArray(out.home.furniture)?out.home.furniture:[])
        .filter(f=>f&&FURNITURE.some(x=>x.id===f.fid))
        .map(f=>({id:f.id||Math.random().toString(36).slice(2,10),fid:f.fid,
          x:f.x==null?null:Math.max(0,Math.min(HOME_GRID.cols-1,f.x|0)),
          y:f.y==null?null:Math.max(0,Math.min(HOME_GRID.rows-1,f.y|0))}));
      { const seen=new Set();
        for(const f of out.home.furniture){ if(f.x==null)continue;
          const k=f.x+","+f.y; if(seen.has(k)){f.x=f.y=null;} else seen.add(k); } }
      out.home.garden=Array.from({length:6},(_,i)=>{
        const g=Array.isArray(out.home.garden)?out.home.garden[i]:null;
        return g&&SEEDS.some(x=>x.id===g.seedId)
          ?{seedId:g.seedId,plantedAt:+g.plantedAt||0,readyAt:+g.readyAt||0,watered:!!g.watered}
          :{seedId:null,plantedAt:0,readyAt:0,watered:false}; });
      out.home.messages=Array.isArray(out.home.messages)?out.home.messages.slice(-30):[];
      out.home.likes=Math.max(0,out.home.likes|0);
      if(typeof out.home.restDate!=="string")out.home.restDate="";
      out.seeds=out.seeds&&typeof out.seeds==="object"?out.seeds:{};
      for(const sd of SEEDS)out.seeds[sd.id]=Math.max(0,out.seeds[sd.id]|0);
      if(out.homeBuff&&!(out.homeBuff.until>Date.now()))out.homeBuff=null;
      out.pets=(Array.isArray(out.pets)?out.pets:[])
        .filter(pt=>pt&&PET_SPECIES.some(x=>x.id===pt.kind))
        .map(pt=>({id:pt.id||Math.random().toString(36).slice(2,10),kind:pt.kind,
          name:String(pt.name||PET_SPECIES.find(x=>x.id===pt.kind).name).slice(0,8),
          lv:Math.max(1,Math.min(PET_MAX_LV,pt.lv|0||1)),exp:Math.max(0,pt.exp|0),
          intimacy:Math.max(0,pt.intimacy|0)}));
      if(out.petActive===undefined)out.petActive=out.pets[0]?.id||null;
      else if(out.petActive!==null&&!out.pets.some(pt=>pt.id===out.petActive))
        out.petActive=out.pets[0]?.id||null;

      out.petEggs=Math.max(0,out.petEggs|0);
      out.event=out.event&&typeof out.event==="object"?out.event:{};
      out.event.coins=Math.max(0,out.event.coins|0);
      out.event.totalEarned=Math.max(0,out.event.totalEarned|0);
      out.event.progress=out.event.progress&&typeof out.event.progress==="object"?out.event.progress:{};
      out.event.dailyProgress=out.event.dailyProgress&&typeof out.event.dailyProgress==="object"?out.event.dailyProgress:{};
      for(const t of EVENT_TASKS){ const bag=t.scope==="daily"?out.event.dailyProgress:out.event.progress;
        bag[t.id]=Math.max(0,Math.min(t.need,bag[t.id]|0)); }
      out.event.claimed=(Array.isArray(out.event.claimed)?out.event.claimed:[])
        .filter(id=>EVENT_TASKS.some(t=>t.scope==="total"&&t.id===id));
      out.event.dailyClaimed=(Array.isArray(out.event.dailyClaimed)?out.event.dailyClaimed:[])
        .filter(id=>EVENT_TASKS.some(t=>t.scope==="daily"&&t.id===id));
      if(typeof out.event.dailyDate!=="string")out.event.dailyDate="";
      if(typeof out.event.loginDate!=="string")out.event.loginDate="";
      out.event.exchanged=(Array.isArray(out.event.exchanged)?out.event.exchanged:[])
        .filter(id=>EVENT_SHOP.some(x=>x.id===id&&x.unique));
      out.event.fireworks=Math.max(0,out.event.fireworks|0);
      out.event.newYearGiftClaimed=!!out.event.newYearGiftClaimed;
      if(!out.npcHomeState||typeof out.npcHomeState!=="object")out.npcHomeState={};
      { const keepS=S; S=out; ensurePvp(); S=keepS; } // 競技場 migration（v3.0）
      if(out.worldVer===2){ out.x=out.tx=Math.round((+out.x||Iso.SAFE.x)*1.6); out.y=out.ty=Math.round((+out.y||Iso.SAFE.y)*1.6); out.worldVer=3; }
      else if(out.worldVer!==3){ out.x=out.tx=Iso.SAFE.x; out.y=out.ty=Iso.SAFE.y; out.worldVer=3; }
      else { const cl=Iso.clampWorld(+out.x||Iso.SAFE.x,+out.y||Iso.SAFE.y,false);
        out.x=out.tx=cl.x; out.y=out.ty=cl.y; }
      return out; } }catch(e){}
  return fresh();
}
const expNeed = lv => Math.floor(60 * Math.pow(lv, 1.9)); // 平衡模擬後調整，見 tools/balance-sim.mjs
const maxHp = () => arenaRun&&arenaRun.me ? arenaRun.me.maxHp
  : Math.floor((CLASSES[S.cls].hp + (S.level-1)*28 + affixSum("hp")) * petMul("hp"));
const maxMp = () => arenaRun&&arenaRun.me ? arenaRun.me.maxMp
  : CLASSES[S.cls].mp + (S.level-1)*9;
const gearBonus = slot => { const it = S.equipped[slot]; if(!it) return 0;
  const rar = RARITIES.find(r=>r[0]===it.rar) || RARITIES[0];
  return rar[4] + (slot==="weapon" ? S.weaponPlus*4 : 0); };
const guildBuff = () => S.guild ? 1 + Math.min(0.15, S.guild.level*0.02) : 1;
const collectionBuff = () => 1 + Math.min(0.10, Object.keys(S.cards||{}).length*0.005)
  + (S.guardianEquipped ? (GUARDIANS.find(g=>g[0]===S.guardianEquipped)?.[3]||0)
     * (1+((S.guardians[S.guardianEquipped]||1)-1)*0.3)/100 : 0);
const atk = () => { const fb=foodBuffOf();
  return Math.floor((CLASSES[S.cls].atk + S.level*2.6 + gearBonus("weapon") + Math.floor(gearBonus("accessory")/2)) * guildBuff() * collectionBuff() * setBonus() * (fb&&fb.kind==="atk"?1+fb.pct/100:1) * petMul("atk")) + affixSum("atk"); };
const def = () => Math.floor((CLASSES[S.cls].def + Math.floor(S.level*0.8) + gearBonus("armor") + affixSum("def")) *
  (S.buffKind==="def" && Date.now()<S.buffUntil ? 1.5 : 1) * petMul("def"));
function log(msg){ const li=document.createElement("li"); li.textContent=msg; const ul=$("log");
  ul.prepend(li); while(ul.children.length>40) ul.lastChild.remove(); }
function floater(x,y,text,color="#fff",size=16,opts={}){
  floaters.push({x,y,text,color,size,t:Date.now(),crit:!!opts.crit});
  if(floaters.length>48)floaters.splice(0,floaters.length-48); }
function burst(x,y,color,n=14){ const fx=window.AetheriaUI?AetheriaUI.settings.effects:"high";
  if(n>=22)Art.addLight({x,y:y+120,groundY:y+150,color,radius:90+n*2.2,
    strength:0.42,life:620,quality:fx}); // 煙火/稀有掉落照亮地面
  n=Math.round(n*(window.AetheriaUI?AetheriaUI.effectScale():1));
  for(let i=0;i<n;i++){ const a=Math.random()*7,v=40+Math.random()*110;
  particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-40,color,t:Date.now(),life:500+Math.random()*400}); }
  if(particles.length>420)particles.splice(0,particles.length-420); } // 粒子上限
function spawnSkillFx(cls,idx,from,to){ if(!from)return; const target=to||from;
  skillFx.push({cls,idx,from:{x:from.x,y:from.y},to:{x:target.x,y:target.y},t:Date.now()});
  if(skillFx.length>24)skillFx.splice(0,skillFx.length-24); } // v7.3 技能特效包
function skillLight(x,y,cls,idx=0,pillar=false){
  const colors={knight:"rgba(255,224,160,1)",ranger:"rgba(165,221,130,1)",
    warlock:"rgba(196,176,232,1)",monarch:"rgba(255,209,102,1)"};
  Art.addLight({x,y,color:colors[cls]||colors.knight,radius:idx===3?230:150,
    strength:idx===3?0.62:0.46,life:pillar?1100:560,pillar,
    quality:window.AetheriaUI?AetheriaUI.settings.effects:"high"}); }
// 音效走共用 src/audio.js（BGM＋分職業音效＋打擊感）
const beep=()=>AU.SFX.boss();
const SFX={atk:()=>AU.SFX.attack(S.cls),skill:()=>{},
  crit:()=>AU.SFX.crit(),loot:()=>AU.SFX.loot("green"),rare:()=>AU.SFX.loot("purple"),
  levelup:()=>AU.SFX.levelup(),potion:()=>AU.SFX.potion(),equip:()=>AU.SFX.equip(),
  coin:()=>AU.SFX.coin()};
function syncTrack(){
  AU.setTrack(AU.trackFor(S.zone,siege||arenaRun?"siege":dungeonRun?"dungeon":null,
    monsters.some(m=>m.worldBoss),dungeonRun?dungeonRun.kind:null)); }
const SPAWN_AREAS={training:{n:14,x:[140,1380],y:[480,1240]},
  elite:{n:7,x:[1500,2020],y:[180,1240]},boss:{n:3,x:[760,1380],y:[120,400]}};
function spawnPoint(region){ const a=SPAWN_AREAS[region];
  for(let i=0;i<20;i++){ const x=a.x[0]+Math.random()*(a.x[1]-a.x[0]),
      y=a.y[0]+Math.random()*(a.y[1]-a.y[0]);
    if(!Iso.isSafe(x,y))return{x,y}; } return{x:960,y:1120}; }

// ===== 怪物生態 AI（v2.7，與多人版伺服器同一套規則）=====
const MON_AI={territoryR:170,aggroR:165,eliteAggroR:205,bossAggroR:260,leashR:430,
  bossLeashR:570,attackR:44,patrolSpeed:34,chaseSpeed:80,fleeSpeed:108,returnSpeed:112,
  fleeHpPct:0.35,packR:230,packMax:3};
const TEMPER_LABEL={aggro:"⚠ 主動攻擊",passive:"🌿 被動",coward:"🐾 膽小"};
function initMonAI(m){ m.temper=m.temper||"aggro"; m.homeX=m.homeX??m.x; m.homeY=m.homeY??m.y;
  m.state=m.state||"patrol"; m.patrolX=m.patrolX??m.x; m.patrolY=m.patrolY??m.y;
  m.patrolWaitUntil=m.patrolWaitUntil||0; m.face=m.face||1; m.moving=false;
  m.aggroed=!!m.aggroed; m.fleeUntil=m.fleeUntil||0; m.alertUntil=m.alertUntil||0; return m; }
function monThreat(m,dmg){ initMonAI(m); const now=Date.now(); m.alertUntil=now+1600;
  if(m.temper==="coward"&&m.hp<=m.max*MON_AI.fleeHpPct){ m.state="flee"; m.fleeUntil=now+2600; }
  else if(m.state!=="return"){ m.state="chase"; m.aggroed=true; }
  if(m.pack){ let called=0;
    for(const p of monsters){ if(called>=MON_AI.packMax)break;
      if(p===m||p.boss||p.name!==m.name||p.temper==="coward")continue;
      if(Math.hypot(p.x-m.x,p.y-m.y)>MON_AI.packR)continue;
      initMonAI(p); if(p.state==="return"||p.state==="flee")continue;
      p.state="chase"; p.aggroed=true; p.alertUntil=now+1600; called++; } } }
function monMove(m,tx,ty,speed,dt,field){ const d=Math.hypot(tx-m.x,ty-m.y);
  m.moving=d>2; if(!m.moving)return d;
  const step=Math.min(d,speed*dt), nx=m.x+(tx-m.x)/d*step, ny=m.y+(ty-m.y)/d*step;
  if(field&&Iso.isSafe(nx,ny)){ m.moving=false; return d; }
  m.face=tx>=m.x?1:-1;
  const cl=Iso.clampWorld(nx,ny,!field); m.x=cl.x; m.y=cl.y;
  return Math.hypot(tx-m.x,ty-m.y); }
function spawn(){
  if(siege||dungeonRun) return; // 攻城/副本中不刷野怪
  const z = ZONES[S.zone];
  monsters = monsters.filter(m=>m.worldBoss); // 保留世界 BOSS，其餘依分區補滿
  for(const [region,area] of Object.entries(SPAWN_AREAS)){
    while(monsters.filter(m=>!m.boss&&m.region===region).length<area.n){
      let pool;
      if(region==="training"){ pool=[];
        for(const t of z.mons.slice(0,7)) for(let i=0;i<(t[6]==="aggro"?1:3);i++) pool.push(t);
      } else pool=region==="elite"?z.mons.slice(-3):z.mons.slice(-2);
      const m=pool[Math.floor(Math.random()*pool.length)], pos=spawnPoint(region);
      monsters.push(initMonAI({name:m[0], level:m[1], hp:m[2], max:m[2], atk:m[3], exp:m[4], icon:m[5],
        temper:m[6]||"passive", pack:!!m[7],
        x:pos.x, y:pos.y, homeX:pos.x, homeY:pos.y, region,
        cd:0, boss:false, stunUntil:0, flashUntil:0}));
    } }
  if(!monsters.some(m=>m.boss&&!m.worldBoss)&&Math.random()<0.25){
    const m=z.mons[z.mons.length-1];
    monsters.push(initMonAI({name:"★"+m[0]+"王", level:m[1]+3, hp:m[2]*6, max:m[2]*6,
      atk:Math.floor(m[3]*1.6), exp:m[4]*8, icon:"👑", temper:"aggro",
      x:Iso.BOSS_POS.x, y:Iso.BOSS_POS.y, homeX:Iso.BOSS_POS.x, homeY:Iso.BOSS_POS.y,
      region:"boss", cd:0, boss:true, stunUntil:0, flashUntil:0}));
    log("⚠️ BOSS 區稀有 BOSS 出現了！"); beep(110,.6,"sawtooth",.07,55); }
}
function makeItem(forceRar, forceSlot, rarBoost=0){
  let rar = forceRar || RARITIES[0];
  if(!forceRar){ let r=Math.random();
    if(rarBoost) r=1-Math.pow(1-r,1+rarBoost); // 雲端花園掉落品質提升
    for(const x of RARITIES){ if(r<x[2]){ rar=x; break; } r-=x[2]; } }
  const pool=forceSlot?GEAR.filter(x=>x[1]===forceSlot):GEAR;
  const g = pool[Math.floor(Math.random()*pool.length)];
  return {name:g[0], slot:g[1], icon:g[2], rar:rar[0], rarName:rar[1], affix:rollAffix(rar),
    price:Math.floor((20+S.level*8)*rar[3]), weight:rar[0]==="white"?2:3};
}
function rollLoot(m){
  if(Math.random() > (m.boss?1:0.45)) return;
  const item = makeItem(null,null,(!dungeonRun&&S.zone===4)?0.35:0); S.inv.push(item);
  log(`🎁 掉落【${item.rarName}】${item.icon}${item.name}（${SLOTNAME[item.slot]}，約 ${item.price} 金）`);
  burst(m.x,m.y,item.rar==="red"?"#f87171":item.rar==="purple"?"#c084fc":"#ffd970",item.rar==="white"?8:22);
  AU.SFX.loot(item.rar);
  if(item.rar==="purple"||item.rar==="red"){
    lootFx.push({x:m.x,y:m.y,rar:item.rar,t:Date.now()});
    if(lootFx.length>12)lootFx.splice(0,lootFx.length-12);
    floater(m.x,m.y-60,"🌟 稀有掉落！","#facc15",22); }
}
function gainExp(n){
  const fb=foodBuffOf();
  if(fb&&fb.kind==="exp")n=Math.floor(n*(1+fb.pct/100));
  const hb=homeBuffOf(); if(hb)n=Math.floor(n*(1+hb.pct/100));
  n=Math.floor(n*petMul("exp"));
  S.exp += n;
  while(S.exp >= expNeed(S.level)){ S.exp -= expNeed(S.level); S.level++; S.hp=maxHp(); S.mp=maxMp();
    log(`🎉 升級！Lv.${S.level}`); SFX.levelup(); heroLevelUpAt=Date.now(); burst(S.x,S.y,"#facc15",40);
    skillLight(S.x,S.y,S.cls,3,true); // 升級光柱
    floater(S.x,S.y-56,"LEVEL UP!","#facc15",26);
    if(S.level===20) log("👑 君主 20 級可創立血盟（多人版功能）。"); }
}
function kill(m){
  AU.SFX.monsterDeath(); slowMoIfEnabled(m.boss?380:200);
  deathFx.push({x:m.x,y:m.y,t:Date.now(),name:m.name,boss:!!m.boss});
  if(deathFx.length>24)deathFx.splice(0,deathFx.length-24);
  if(m.tower){ monsters = monsters.filter(x=>x!==m); if(S.target===m)S.target=null;
    siege.phase = "crown"; siege.crown = {x:m.x, y:m.y+50};
    burst(m.x,m.y,"#facc15",60); SFX.rare();
    log("🏰 守護塔摧毀！盟約冠冕掉落，快去拾取！"); return; }
  S.kills++; S.questKills++; S.codex[m.name]=(S.codex[m.name]||0)+1;
  if(!dungeonRun&&!siege&&S.zone===4) S.cloudKills=(S.cloudKills||0)+1;
  if(!dungeonRun&&!siege&&S.zone===5){ S.riftKills=(S.riftKills||0)+1;
    if(m.boss||Math.random()<0.35){ const n=m.boss?5:1;
      S.riftShards=(S.riftShards||0)+n; S.riftShardsTotal=(S.riftShardsTotal||0)+n;
      log(`🔮 裂隙碎片 x${n}（持有 ${S.riftShards}）`); } }
  if(!dungeonRun&&!siege&&S.zone===6){ S.templeKills=(S.templeKills||0)+1;
    if(m.boss||Math.random()<0.35){ const n=m.boss?5:1;
      S.templeSeals=(S.templeSeals||0)+n; S.templeSealsTotal=(S.templeSealsTotal||0)+n;
      log(`🏛️ 神殿徽記 x${n}（持有 ${S.templeSeals}）`); } }
  ensureDaily(); ensureWeekly(); if(!m.siege){ S.dailyKills++; S.weeklyKills++; grantPassExp(1); addEventProgress("kill"); }
  if(!m.siege && Math.random()<0.18){ const base=m.name.replace("★","").replace(/王$/,"");
    S.cards[base]=(S.cards[base]||0)+1;
    log(`🃏 獲得怪物卡【${base}】x${S.cards[base]}（收藏攻擊加成累積中）`); }
  if(m.worldBoss){ S.worldBossKills++; S.worldBossAt=Date.now()+10*60*1000;
    const bid=3000+Math.floor(Math.random()*4000), share=Math.floor(bid*0.6);
    S.gold+=share; S.diamond+=15;
    log(`🐲 世界 BOSS 討伐成功！掉落拍賣成交 ${bid} 金，你分紅 ${share} 金＋15 鑽石`);
    AU.SFX.loot("red"); burst(m.x,m.y,"#facc15",70); }
  if(dungeonRun && monsters.filter(x=>x!==m).length===0){
    monsters=monsters.filter(x=>x!==m); if(S.target===m)S.target=null;
    return dungeonNextFloor(); }
  const gold = Math.floor(m.exp*(0.9+Math.random()*0.9)*petMul("gold")); // 小狗自動拾取
  S.gold += gold;
  gainExp(Math.floor(m.exp * (1 + S.party.length*0.1) *
    (dungeonRun||siege?1:AetheriaWeather.bonusesAt(Date.now(),ZONES[S.zone].id).expMul))); // 組隊＋v3.2 夜晚經驗加成
  if(S.guild && !m.siege){ S.guild.contrib += 1;
    if(S.guild.contrib >= S.guild.level*100){ S.guild.contrib = 0; S.guild.level++;
      log(`🩸 血盟升級！Lv.${S.guild.level}，全盟增益提升`); } } burst(m.x,m.y,"#ffd970",16); rollLoot(m);
  souls.push({x:m.x,y:m.y,t:Date.now()}); if(souls.length>16)souls.shift(); // v8.63 靈魂光點
  if(m.boss){ S.diamond+=5; S.seal+=3; log(`👑 擊敗 BOSS！+${gold} 金、+5 鑽石、+3 印章`); }
  if(!m.siege && Math.random()<(m.boss?0.10:0.02)){ S.petEggs=(S.petEggs||0)+1;
    log("🥚 掉落寵物蛋！到寵物面板孵化"); SFX.rare(); }
  else log(`⚔️ 擊敗 ${m.name}，+${m.exp} 經驗、+${gold} 金`);
  monsters = monsters.filter(x=>x!==m); if(S.target===m)S.target=null;
  if(monsters.filter(m=>!m.boss).length<20) spawn(); // 分區補怪
}
function damage(m, mult=1, label="攻擊", stun=false){
  heroAtkAt=Date.now(); heroFace=m.x>=S.x?1:-1;
  const crit = Math.random() < 0.12 + affixSum("crit")/100
    + (petBonusOf()?.kind==="crit"?petBonusOf().pct/100:0);
  const dmg = Math.max(1, Math.floor(atk()*mult*(0.85+Math.random()*0.3)*(crit?1.6:1)));
  slashes.push({x:m.x,y:m.y-24,dir:heroFace,t:Date.now(),cls:S.cls,crit,
    color:S.cls==="warlock"?"#c084fc":S.cls==="ranger"?"#4ade80":"#fde68a"});
  m.hp -= dmg; m.flashUntil = Date.now()+140; m.kbAt=Date.now(); m.kbDir=heroFace;
  monThreat(m,dmg);
  if(stun){ m.stunUntil = Date.now()+2000; floater(m.x,m.y-58,"💫 暈眩","#93c5fd",15); }
  registerComboHit();
  floater(m.x,m.y-34,(crit?"💥":"")+dmg,crit?"#facc15":"#fff",crit?24:16,{crit});
  if(crit){ SFX.crit(); Feel.hitStop(90); shakeUntil=Date.now()+260;
    Art.addLight({x:m.x,y:m.y,color:"rgba(255,240,190,1)",radius:170,strength:0.66,
      life:300,quality:window.AetheriaUI?AetheriaUI.settings.effects:"high"}); }
  else { SFX.atk(); AU.SFX.hit(); }
  log(`${label} 對 ${m.name} 造成 ${dmg}${crit?"（暴擊！）":""} 傷害`);
  if(m.hp<=0) kill(m);
}
const nearest = () => { let best=null,bs=1e9; // 大世界只鎖附近怪；自動狩獵避開膽小/逃跑怪
  const autoR=window.AetheriaUI?AetheriaUI.settings.autoRange:560; // v2.8 索敵範圍可調
  for(const m of monsters){ const d=Math.hypot(m.x-S.x,m.y-S.y); if(d>autoR)continue;
    const score=d+(m.temper==="coward"?260:0)+(m.state==="flee"?400:0)+(m.boss?120:0);
    if(score<bs){bs=score;best=m;} } return best; };
function cast(idx){
  if(arenaRun)return arenaCast(idx);
  const sk = CLASSES[S.cls].skills[idx]; if(!sk) return;
  const [name,kind,mult,cost,cd] = sk;
  if(S.skillCd[idx]>0){ log(`⏳ ${name} 冷卻中 ${S.skillCd[idx].toFixed(0)} 秒`); return; }
  if(S.mp<cost){ log(`🔵 MP 不足，${name} 需 ${cost}`); return; }
  const markSkill=()=>{heroSkillIdx=idx;heroSkillAt=Date.now();heroAtkAt=Date.now();};
  if(kind==="buff"){ markSkill(); S.mp-=cost; S.skillCd[idx]=cd; AU.SFX.skill(S.cls,idx);
    skillLight(S.x,S.y,S.cls,idx); spawnSkillFx(S.cls,idx,S,S);
    if(S.cls==="ranger"){ S.buffKind="speed"; S.buffUntil=Date.now()+6000; }
    else { S.buffKind="def"; S.buffUntil=Date.now()+8000; }
    floater(S.x,S.y-50,"✨ "+name,"#93c5fd",18); log(`✨ 施放 ${name}`); return; }
  if(kind==="heal"){ markSkill(); S.mp-=cost; S.skillCd[idx]=cd; AU.SFX.skill(S.cls,idx);
    spawnSkillFx(S.cls,idx,S,S);
    Art.addLight({x:S.x,y:S.y,color:"rgba(165,240,180,1)",radius:150,strength:0.5,
      life:700,pillar:true,quality:window.AetheriaUI?AetheriaUI.settings.effects:"high"});
    const heal=Math.floor(maxHp()*0.35); S.hp=Math.min(maxHp(),S.hp+heal);
    floater(S.x,S.y-50,"+"+heal,"#4ade80",20); log(`💛 ${name} 回復 ${heal} HP`); return; }
  const m = S.target || nearest(); if(!m){ log("沒有目標"); return; }
  markSkill(); S.mp-=cost; S.skillCd[idx]=cd; AU.SFX.skill(S.cls,idx);
  skillLight(kind==="aoe"?S.x:m.x,kind==="aoe"?S.y:m.y,S.cls,idx);
  spawnSkillFx(S.cls,idx,S,kind==="aoe"?S:m);
  if(kind==="aoe"){ log(`💥 ${name}！範圍攻擊`);
    Feel.telegraph(S.x,S.y,idx===3?200:150,420,S.cls==="warlock"?"#c084fc":"#f87171");
    [...monsters].filter(x=>Math.hypot(x.x-S.x,x.y-S.y)<210).forEach(x=>damage(x,mult,name)); }
  else damage(m,mult,"✨"+name, S.cls==="knight"&&idx===0);
}
function potion(){ if(arenaRun)return arenaPotion();
  if(S.potions>0 && S.hp<maxHp()){ S.potions--;
  const heal=Math.floor(maxHp()*0.45); S.hp=Math.min(maxHp(),S.hp+heal);
  floater(S.x,S.y-50,"+"+heal,"#4ade80",20); SFX.potion(); log("🧪 使用藥水回復"); renderPanels(); } }
function teleport(){
  if(arenaRun)return log("🏟️ 競技場中禁用瞬移卷（投降或打完再離開）");
  if(S.scrolls<=0){ log("🌀 沒有瞬移卷了，去村莊商人買（20金）"); return; }
  S.scrolls--; skillLight(S.x,S.y,S.cls,2,true);
  S.x=S.tx=Iso.SAFE.x; S.y=S.ty=Iso.SAFE.y; S.target=null;
  skillLight(S.x,S.y,S.cls,2,true);
  S.hp=Math.min(maxHp(),S.hp+50); AU.SFX.teleport(); log("🌀 瞬間移動回村莊安全區"); renderPanels();
  if(window.AetheriaUI)AetheriaUI.showLoading("village","🌀 瞬間移動回村莊"); // v8.63
}
function mainQuestProgress(q){
  if(!q) return 0;
  if(q.type==="kills") return S.kills;
  if(q.type==="items") return S.inv.length + Object.values(S.equipped).filter(Boolean).length;
  if(q.type==="commissions") return S.commissionsDone;
  if(q.type==="level") return S.level;
  if(q.type==="codex") return Object.values(S.codex).filter(v=>v>=3).length;
  if(q.type==="cloudKills") return S.cloudKills||0;
  if(q.type==="riftKills") return S.riftKills||0;
  if(q.type==="riftShards") return S.riftShardsTotal||0;
  if(q.type==="templeKills") return S.templeKills||0;
  if(q.type==="templeSeals") return S.templeSealsTotal||0;
  if(q.type==="onsenClears") return S.onsenClears||0;
  return 0;
}
function syncAllies(){
  allies = S.party.map((id,i)=>{ const c=COMPANIONS[id];
    const max=Math.floor(maxHp()*c.hpMul);
    return {id, ...c, x:S.x-60+i*60, y:S.y+50, hp:max, max, cd:0, healCd:0}; });
}
function allyDamage(a,m){
  a.atkAt=Date.now(); a.face=m.x>=a.x?1:-1;
  const dmg=Math.max(1,Math.floor(atk()*a.atkMul*(0.85+Math.random()*0.3)));
  m.hp-=dmg; m.flashUntil=Date.now()+120; monThreat(m,dmg);
  floater(m.x,m.y-34,dmg,"#93c5fd",14);
  if(m.hp<=0) kill(m);
}
function dungeonFloorSpawn(){
  const cfg=DUNGEONS[dungeonRun.kind]||DUNGEONS.temple;
  const f=dungeonRun.floor, lv=Math.max(cfg.rec,S.level);
  monsters=[];
  if(f<3){ for(let i=0;i<4+f*2;i++){ const hp=Math.floor((300+lv*55)*(1+f*0.35)*cfg.hpMul);
    const mob=(cfg.id==="onsen"&&f===2&&i%2)?cfg.floors[2]:cfg.floors[f-1]; // 溫泉鄉第2層混編燈籠妖
    monsters.push({name:mob[0], level:lv+f*2, hp, max:hp,
      atk:(12+lv*1.8+f*4)*cfg.atkMul, exp:Math.floor((120+lv*22)*cfg.expMul),
      icon:mob[1], temper:"aggro", x:120+Math.random()*720, y:80+Math.random()*300,
      cd:0, boss:false, dungeon:true, stunUntil:0, flashUntil:0});
      const dm=monsters[monsters.length-1]; dm.homeX=dm.x; dm.homeY=dm.y; initMonAI(dm); }
    log(`${cfg.icon} ${cfg.name} 第 ${f} 層：擊敗全部守衛`); }
  else { const hp=Math.floor((2200+lv*260)*cfg.hpMul);
    monsters.push({name:cfg.boss[0], level:lv+6, hp, max:hp, atk:(20+lv*2.2)*cfg.atkMul,
      exp:Math.floor((900+lv*90)*cfg.expMul), icon:cfg.boss[1], temper:"aggro",
      x:480, y:150, homeX:480, homeY:150,
      cd:0, boss:true, dungeon:true, stunUntil:0, flashUntil:0});
    initMonAI(monsters[monsters.length-1]);
    log(`${cfg.icon} 最終層：${cfg.boss[0]}出現！`); beep(110,.6,"sawtooth",.07,55); }
}
function startDungeon(kind="temple"){
  if(arenaRun) return log("競技場匹配/對戰中不能進副本");
  if(siege||dungeonRun) return log("已在攻城/副本中");
  const cfg=DUNGEONS[kind]||DUNGEONS.temple;
  const today=new Date().toDateString();
  if(S[cfg.dateKey]!==today){ S[cfg.dateKey]=today; S[cfg.countKey]=0; }
  if(S[cfg.countKey]>=cfg.daily)
    return log(`${cfg.icon} 今日${cfg.name}次數已用完（${cfg.daily}/${cfg.daily}），明天再來`);
  S[cfg.countKey]++; dungeonRun={floor:1,kind:cfg.id}; syncTrack();
  S.x=S.tx=480; S.y=S.ty=520; S.target=null; S.auto=false; syncAllies();
  dungeonFloorSpawn();
  if(S.level<cfg.rec) log(`⚠️ 建議 ${cfg.rec} 級＋組隊挑戰`);
  log(`${cfg.icon} 進入${cfg.name}（今日 ${S[cfg.countKey]}/${cfg.daily}）`); renderPanels();
}
function dungeonNextFloor(){
  if(!dungeonRun) return;
  const cfg=DUNGEONS[dungeonRun.kind]||DUNGEONS.temple;
  if(dungeonRun.floor>=3){ dungeonRun=null;
    S.gold+=cfg.reward.gold; S.diamond+=cfg.reward.diamond; S.seal+=cfg.reward.seal;
    ensureWeekly(); S.weeklyDungeon++; grantPassExp(cfg.passExp); addEventProgress("dungeon");
    if(cfg.id==="onsen") S.onsenClears=(S.onsenClears||0)+1;
    let matText="";
    if(cfg.mats){ const parts=[];
      for(const [k,n] of Object.entries(cfg.mats)){ S.mats[k]+=n;
        parts.push(`${MATERIALS[k].icon}${MATERIALS[k].name}x${n}`); }
      matText=`，材料 ${parts.join("、")}`; }
    const item=makeItem(RARITIES[Math.random()<cfg.purpleRate?3:2]); S.inv.push(item);
    log(`${cfg.icon} ${cfg.name}通關！+${cfg.reward.gold} 金、+${cfg.reward.diamond} 鑽、+${cfg.reward.seal} 印章${matText}，專屬掉落【${item.rarName}】${item.icon}${item.name}`);
    SFX.levelup(); S.x=S.tx=Iso.SAFE.x; S.y=S.ty=Iso.SAFE.y; spawn(); syncTrack(); save(); renderPanels(); return; }
  dungeonRun.floor++; S.hp=Math.min(maxHp(),S.hp+maxHp()*0.25);
  log(`${cfg.icon} 前往第 ${dungeonRun.floor} 層（回復 25% HP）`); dungeonFloorSpawn(); renderPanels();
}
function exitDungeon(reason){
  if(!dungeonRun) return;
  const cfg=DUNGEONS[dungeonRun.kind]||DUNGEONS.temple;
  dungeonRun=null; monsters=[]; S.target=null;
  S.x=S.tx=Iso.SAFE.x; S.y=S.ty=Iso.SAFE.y; spawn(); syncTrack(); log(cfg.icon+" "+reason); save(); renderPanels();
}
function summonWorldBoss(){
  if(arenaRun) return log("競技場中不能挑戰世界 BOSS");
  if(siege||dungeonRun) return log("攻城/副本中不能挑戰世界 BOSS");
  if(monsters.some(m=>m.worldBoss)) return log("🐲 世界 BOSS 已在場上");
  if(Date.now()<S.worldBossAt) return log(`🐲 世界 BOSS 冷卻中，約 ${Math.ceil((S.worldBossAt-Date.now())/60000)} 分鐘後刷新（測試版）`);
  const lv=Math.max(15,S.level), hp=3500+lv*320;
  monsters.push({name:"蒼穹古龍", level:lv+8, hp, max:hp, atk:22+lv*2.4,
    exp:1500+lv*120, icon:"🐲", temper:"aggro", x:Iso.BOSS_POS.x, y:Iso.BOSS_POS.y,
    homeX:Iso.BOSS_POS.x, homeY:Iso.BOSS_POS.y, region:"boss", cd:0, boss:true, worldBoss:true, stunUntil:0, flashUntil:0});
  initMonAI(monsters[monsters.length-1]);
  log("📢【全服公告】世界 BOSS「蒼穹古龍」降臨！討伐成功有拍賣分紅！");
  AU.SFX.boss(); syncTrack(); renderPanels();
}
function ensureDaily(){
  const today=new Date().toDateString();
  if(S.dailyDate!==today){ S.dailyDate=today; S.dailyKills=0; S.dailyCommissions=0; S.dailyLife=0; S.dailyClaimed=[]; }
}
const DAILY=[
 {id:"dk30",name:"狩獵 30 隻怪物",need:30,get:()=>S.dailyKills,reward:{gold:600}},
 {id:"dc1",name:"完成委託 1 次",need:1,get:()=>S.dailyCommissions,reward:{seal:2,gold:300}},
 {id:"dk100",name:"狩獵 100 隻怪物",need:100,get:()=>S.dailyKills,reward:{diamond:3,gold:1000}},
 {id:"dlife5",name:"生活操作 5 次（釣魚/採集/烹飪）",need:5,get:()=>S.dailyLife||0,reward:{gold:400,seal:1}}];
// 每週任務（台灣時間週一重置）與通行證（月賽季 10 階），規則與多人版一致
const taipei=()=>new Date(Date.now()+8*3600*1000);
function weekKeyOf(){ const d=taipei(); d.setUTCHours(0,0,0,0);
  d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7)); return d.toISOString().slice(0,10); }
const seasonKeyOf=()=>taipei().toISOString().slice(0,7);
const WEEKLY=[
 {id:"wk500",name:"狩獵 500 隻怪物",need:500,get:()=>S.weeklyKills,reward:{gold:8000,diamond:10}},
 {id:"wd3",name:"副本通關 3 次",need:3,get:()=>S.weeklyDungeon,reward:{gold:6000,seal:10,diamond:8}},
 {id:"wc10",name:"完成委託 10 次",need:10,get:()=>S.weeklyCommissions,reward:{gold:5000,seal:12}},
 {id:"we10",name:"強化武器 10 次",need:10,get:()=>S.weeklyEnhance,reward:{gold:4000,diamond:6}},
 {id:"wm5",name:"交易所成交 5 次",need:5,get:()=>S.weeklyMarket,reward:{gold:6000,seal:8,diamond:5}}];
const PASS_TIERS=[
 {exp:100,reward:{gold:1000}},{exp:250,reward:{seal:5}},{exp:450,reward:{gold:2000,potions:5}},
 {exp:700,reward:{diamond:5}},{exp:1000,reward:{gold:3000,seal:8}},{exp:1350,reward:{diamond:8}},
 {exp:1750,reward:{gold:5000}},{exp:2200,reward:{seal:15,diamond:5}},{exp:2700,reward:{gold:8000,diamond:10}},
 {exp:3300,reward:{gold:12000,seal:20,diamond:20}}];
function ensureWeekly(){ const k=weekKeyOf();
  if(S.weeklyKey!==k){ S.weeklyKey=k; S.weeklyKills=0; S.weeklyDungeon=0; S.weeklyCommissions=0;
    S.weeklyEnhance=0; S.weeklyMarket=0; S.weeklyClaimed=[]; } }
function ensurePass(){ const k=seasonKeyOf();
  if(S.passSeason!==k){ S.passSeason=k; S.passExp=0; S.passClaimed=[]; S.passPremiumClaimed=[]; } }
const passTierOf=()=>PASS_TIERS.filter(t=>S.passExp>=t.exp).length;
function grantPassExp(n){ ensurePass(); S.passExp+=n; }
function grantReward(r){ if(r.gold)S.gold+=r.gold; if(r.diamond)S.diamond+=r.diamond;
  if(r.seal)S.seal+=r.seal; if(r.potions)S.potions+=r.potions; }
const rewardText=r=>Object.entries(r||{}).map(([k,v])=>({gold:v+"金",diamond:v+"鑽",seal:v+"印章",potions:"藥水x"+v}[k]||k+v)).join("＋");
function refreshMarket(){
  marketListings=[];
  const sellers=["阿嵐","小祈","鐵壁","老陳","夜幕商人","蒼穹商會"];
  for(let i=0;i<6;i++){
    const item=makeItem(); const mult=0.7+Math.random()*0.9;
    marketListings.push({item, seller:sellers[i%sellers.length],
      price:Math.max(10,Math.floor(item.price*mult)), mult});
  }
  // 生活物品也上模擬市場（魚/食材/食物，依目前地圖階級）
  const lifePool=[()=>rollFish(S.zone),
    ()=>{const k=["herb","ore","wood"][Math.floor(Math.random()*3)];const g=GATHER_ITEMS[k];
      return lifeItem(k,`${GATHER_ZONE_NAME[S.zone]}${g.name}`,g.icon,g.prices[S.zone],S.zone,
        S.zone>=3?"blue":S.zone>=1?"green":"white");},
    ()=>{const r=RECIPES[Math.floor(Math.random()*RECIPES.length)];
      return lifeItem("food",r.name,r.icon,r.price,0,"green",{buff:r.buff,recipeId:r.id});}];
  for(let i=0;i<3;i++){ const item=lifePool[i](); const mult=0.8+Math.random()*0.7;
    marketListings.push({item, seller:sellers[(i+2)%sellers.length],
      price:Math.max(5,Math.floor(item.price*mult)), mult}); }
  const avg=Math.round(marketListings.reduce((a,l)=>a+l.mult,0)/marketListings.length*100);
  S.marketHistory.push(avg); if(S.marketHistory.length>14)S.marketHistory.shift();
  return avg;
}
function updateAllies(dt){
  for(const a of allies){
    a.cd-=dt; a.healCd-=dt;
    const m = monsters.length ? monsters.reduce((x,y)=>
      Math.hypot(y.x-a.x,y.y-a.y)<Math.hypot(x.x-a.x,x.y-a.y)?y:x) : null;
    if(a.role==="healer" && S.hp<maxHp()*0.65 && a.healCd<=0){
      a.healCd=4; const heal=Math.floor(maxHp()*0.18);
      S.hp=Math.min(maxHp(),S.hp+heal);
      floater(S.x,S.y-50,"+"+heal+" 💚","#4ade80",17); log(`💚 ${a.name} 治療你 ${heal} HP`); }
    let goal=null;
    if(m && Math.hypot(m.x-S.x,m.y-S.y)<420){
      if(Math.hypot(m.x-a.x,m.y-a.y)>a.range) goal=m;
      else if(a.cd<=0){ a.cd=1.0; allyDamage(a,m); }
    }
    if(!goal && Math.hypot(S.x-a.x,S.y-a.y)>90) goal={x:S.x,y:S.y+40};
    a.moving=!!goal;
    if(goal){ const d=Math.hypot(goal.x-a.x,goal.y-a.y)||1;
      a.face=goal.x>=a.x?1:-1;
      a.x+=(goal.x-a.x)/d*175*dt; a.y+=(goal.y-a.y)/d*175*dt; }
    a.hp=Math.min(a.max,a.hp+dt*2);
  }
}
function siegeWave(n){
  for(let i=0;i<n;i++){
    const lv=Math.max(5,S.level);
    monsters.push({name:"守城軍", level:lv, hp:140+lv*34, max:140+lv*34,
      atk:8+lv*1.7, exp:40+lv*6, icon:"💂", temper:"aggro", x:120+Math.random()*720, y:70+Math.random()*160,
      cd:0, boss:false, siege:true, stunUntil:0, flashUntil:0});
    const sm=monsters[monsters.length-1]; sm.homeX=sm.x; sm.homeY=sm.y; initMonAI(sm);
  }
  log(`⚔️ 守城軍增援 ${n} 名！`);
}
function startSiege(){
  if(arenaRun){ log("競技場匹配/對戰中不能攻城"); return; }
  if(siege){ log("已在攻城中"); return; }
  if(!S.guild){ log("🏰 先加入或創立血盟才能攻城（可用傭兵身分？本測試版需血盟）"); return; }
  siege={phase:"tower", crown:null, holdUntil:0, endsAt:Date.now()+5*60*1000, waveAt:Date.now()+25000};
  S.x=S.tx=480; S.y=S.ty=520; S.target=null; S.auto=false;
  const towerHp=1800+S.level*160;
  monsters=[{name:"守護塔", level:S.level+5, hp:towerHp, max:towerHp, atk:0, exp:0,
    icon:"🏰", x:480, y:120, cd:0, boss:true, tower:true, siege:true, stunUntil:0, flashUntil:0}];
  siegeWave(4); syncAllies();
  log("🏰 攻城開始！摧毀守護塔→拾取冠冕→守住 60 秒（測試版縮短，正式版 20 分鐘）");
  if(S.level<15) log("⚠️ 建議 15 級以上並帶夥伴，現在挑戰會很硬");
  AU.SFX.horn(); syncTrack(); renderPanels();
}
function endSiege(win, reason){
  const wasSiege=siege; siege=null; monsters=[]; S.target=null; syncTrack();
  S.x=S.tx=Iso.SAFE.x; S.y=S.ty=Iso.SAFE.y; spawn();
  if(win){ S.siegeWins++; S.castleOwner=S.guild.name;
    S.gold+=5000; S.diamond+=20; S.seal+=10; S.taxClaimedAt=Date.now();
    log(`👑 攻城勝利！【${S.guild.name}】佔領城邦，+5000 金、+20 鑽、+10 印章，之後可領稅收`);
    AU.SFX.victory(); burst(S.x,S.y,"#facc15",60);
  } else log(`🏰 攻城結束：${reason}`);
  save(); renderPanels();
}
function updateSiege(dt){
  if(!siege) return;
  const now=Date.now();
  if(now>siege.endsAt) return endSiege(false,"時間到，未能守住冠冕");
  if(now>siege.waveAt){ siege.waveAt=now+30000; siegeWave(siege.phase==="hold"?5:3); }
  if(siege.phase==="crown" && siege.crown &&
     Math.hypot(siege.crown.x-S.x,siege.crown.y-S.y)<46){
    siege.phase="hold"; siege.holdUntil=now+60000; siege.crown=null;
    log("👑 你拾起盟約冠冕！守住 60 秒就獲勝，守城軍會全力進攻！");
    SFX.rare(); siegeWave(5);
  }
  if(siege.phase==="hold" && now>=siege.holdUntil) return endSiege(true);
}

// ===== PvP 競技場執行期（v3.0 單機 NPC 對手版）=====
function makeArenaMe(){
  const st=arenaStatsFor({cls:S.cls,level:S.level,
    gear:{weapon:gearBonus("weapon"),armor:gearBonus("armor"),accessory:gearBonus("accessory")},
    affix:{atk:affixSum("atk"),def:affixSum("def"),crit:affixSum("crit"),hp:affixSum("hp")}});
  return {name:"你",cls:S.cls,level:S.level,rating:S.pvp.rating,npc:false,
    x:300,y:300,face:1,hp:st.hp,maxHp:st.maxHp,mp:st.maxMp,maxMp:st.maxMp,
    atk:st.atk,def:st.def,crit:st.crit,range:st.range,speed:st.speed,
    atkCd:0,skillCd:[0,0,0,0],buffKind:"",buffUntil:0,stunUntil:0,
    potionsLeft:2,weaponRar:S.equipped.weapon?.rar||null,weaponPlus:S.weaponPlus,
    paletteColor:paletteColorOf()};
}
function makeArenaNpc(){
  const classes=Object.keys(CLASSES);
  const cls=classes[Math.floor(Math.random()*classes.length)];
  const level=Math.max(5,Math.min(60,S.level+Math.floor(Math.random()*7)-3));
  const rating=Math.max(700,Math.min(2400,S.pvp.rating+Math.floor(Math.random()*161)-80));
  const gearV=Math.max(0,Math.min(50,(rating-800)/22));
  const st=arenaStatsFor({cls,level,gear:{weapon:gearV,armor:gearV*0.8,accessory:gearV*0.5},
    affix:{atk:gearV*0.3,def:gearV*0.25,crit:gearV*0.15,hp:gearV*2.4}});
  return {name:ARENA_NPC_NAMES[Math.floor(Math.random()*ARENA_NPC_NAMES.length)],
    cls,level,rating,npc:true,arenaNpc:true,x:660,y:300,face:-1,moving:false,
    hp:st.hp,maxHp:st.maxHp,max:st.maxHp,mp:st.maxMp,maxMp:st.maxMp,atk:st.atk,def:st.def,
    crit:st.crit,range:st.range,speed:st.speed,atkCd:0,skillCd:[0,0,0,0],
    buffKind:"",buffUntil:0,stunUntil:0,flashUntil:0,potionsLeft:2,aiAt:0,
    weaponRar:rating>=1700?"purple":rating>=1300?"blue":"green",weaponPlus:0,
    temper:"aggro",state:"chase",boss:false,icon:"🏟️"};
}
function startArenaQueue(){
  ensurePvp();
  if(arenaRun) return log(arenaRun.phase==="queue"?"⏳ 競技場匹配中…":"🏟️ 已在競技場對戰中");
  if(siege||dungeonRun) return log("副本/攻城中不能匹配競技場");
  if(S.level<5) return log(`競技場需 Lv.5 以上（目前 Lv.${S.level}）`);
  arenaRun={phase:"queue",queueUntil:Date.now()+1600,me:null,opp:null,spectators:0};
  log("🏟️ 競技場匹配中…依積分接近配對（單機版由 NPC 守衛應戰）");
  renderPanels();
}
function cancelArenaQueue(){
  if(!arenaRun||arenaRun.phase!=="queue")return log("不在匹配佇列中");
  arenaRun=null; log("🏟️ 已取消競技場匹配"); renderPanels();
}
function startArenaMatch(){
  const me=makeArenaMe(), opp=makeArenaNpc();
  arenaRun={phase:"countdown",me,opp,fightAt:Date.now()+3000,
    endsAt:Date.now()+3000+180000,spectators:12+Math.floor(Math.random()*40),
    ret:{zone:S.zone,x:S.x,y:S.y,hp:S.hp,mp:S.mp}};
  monsters=[]; allies=[]; S.target=opp; S.auto=false;
  S.x=S.tx=me.x; S.y=S.ty=me.y; S.hp=me.hp; S.mp=me.mp; S.skillCd=[0,0,0,0];
  const r=arenaRankOf(opp.rating);
  log(`🏟️ 競技場對戰開始！對手【${opp.name}】${r.icon}${r.name} ${opp.rating} 分（${CLASSES[opp.cls].name} Lv.${opp.level}），3 秒後開打，限時 3 分鐘、藥水限 2 瓶`);
  AU.SFX.horn(); syncTrack(); renderPanels();
}
function arenaRewardFor(rankIdx,outcome,streak){
  if(outcome==="win")return{gold:600+rankIdx*500+Math.min(1000,Math.max(0,streak-1)*200),
    diamond:2+rankIdx*2,seal:2+rankIdx*2};
  if(outcome==="draw")return{gold:300+rankIdx*200,diamond:1,seal:1};
  return{gold:150+rankIdx*80,diamond:0,seal:1};
}
function finishArena(winner,reason){
  if(!arenaRun||arenaRun.phase==="queue")return;
  const {me,opp,ret}=arenaRun, now=Date.now();
  ensurePvp();
  const outcome=!winner?"draw":winner===me?"win":"lose";
  const score=outcome==="win"?1:outcome==="draw"?0.5:0;
  const matches=S.pvp.wins+S.pvp.losses+S.pvp.draws;
  const recent=S.pvp.recent.npc;
  const repeat=recent&&now-recent.lastAt<3600000?recent.count:0;
  const before=S.pvp.rating;
  const delta=eloDelta(before,opp.rating,score,{matches,repeat,npc:true});
  S.pvp.rating=Math.max(0,Math.min(3000,before+delta));
  if(outcome==="win"){S.pvp.wins++;S.pvp.seasonWins++;S.pvp.streak++;
    S.pvp.bestStreak=Math.max(S.pvp.bestStreak,S.pvp.streak);}
  else if(outcome==="lose"){S.pvp.losses++;S.pvp.seasonLosses++;S.pvp.streak=0;}
  else {S.pvp.draws++;S.pvp.streak=0;}
  S.pvp.weekMatches++;
  S.pvp.recent.npc={count:repeat+1,lastAt:now};
  const rank=arenaRankOf(S.pvp.rating);
  const reward=arenaRewardFor(rank.index,outcome,S.pvp.streak);
  grantReward(reward);
  const result={t:now,opponent:opp.name,opponentCls:opp.cls,opponentRating:opp.rating,
    npc:true,outcome,reason,delta,ratingBefore:before,rating:S.pvp.rating,
    rank:rank.name,rankIcon:rank.icon,reward,streak:S.pvp.streak,
    hpPct:Math.round(me.hp/me.maxHp*100),oppHpPct:Math.round(opp.hp/opp.maxHp*100)};
  S.pvp.lastResult=result;
  S.pvp.history.unshift({t:now,opponent:opp.name,
    result:outcome==="win"?"win":outcome==="lose"?"lose":"draw",
    delta,rating:S.pvp.rating,reason,npc:true});
  S.pvp.history=S.pvp.history.slice(0,20);
  log(`${outcome==="win"?"🏆 競技場勝利！":outcome==="draw"?"🤝 競技場平手":"💀 競技場敗北"}（${reason}）積分 ${delta>=0?"+":""}${delta} → ${S.pvp.rating}（${rank.icon}${rank.name}），獎勵 ${reward.gold}金${reward.diamond?"/"+reward.diamond+"鑽":""}/${reward.seal}印章${S.pvp.streak>=2?"，"+S.pvp.streak+" 連勝🔥":""}`);
  arenaRun=null;
  S.zone=ret.zone; S.x=S.tx=ret.x; S.y=S.ty=ret.y;
  S.hp=Math.max(1,ret.hp); S.mp=ret.mp; S.target=null; S.skillCd=[0,0,0,0];
  syncAllies(); spawn(); syncTrack(); save();
  showArenaResult(result); renderPanels();
}
function showArenaResult(r){
  const el=$("arena-result"); if(!el||!r)return;
  const title=r.outcome==="win"?"🏆 勝利！":r.outcome==="draw"?"🤝 平手":"💀 敗北";
  el.innerHTML=`<div class="ar-card"><div class="ar-title">${title}</div>
    <div class="ar-line">對手【${r.opponent}】（${CLASSES[r.opponentCls].name} ${r.opponentRating} 分・NPC 守衛）</div>
    <div class="ar-line">${r.reason}｜我方血量 ${r.hpPct}% vs 對方 ${r.oppHpPct}%</div>
    <div class="ar-delta" style="color:${r.delta>=0?"#3f9c4e":"#c0392b"}">
      積分 ${r.delta>=0?"+":""}${r.delta} → ${r.rating}（${r.rankIcon} ${r.rank}）</div>
    <div class="ar-line">獎勵：💰${r.reward.gold}${r.reward.diamond?` 💎${r.reward.diamond}`:""} 🔖${r.reward.seal}
      ${r.streak>=2?`｜🔥 ${r.streak} 連勝`:""}</div>
    <button id="arena-result-close">確認</button>
    <button id="arena-result-again">🏟️ 再來一場</button></div>`;
  el.hidden=false;
  $("arena-result-close").onclick=()=>{el.hidden=true;};
  $("arena-result-again").onclick=()=>{el.hidden=true;startArenaQueue();};
  setTimeout(()=>{el.hidden=true;},15000);
  AU.SFX.victory();
}
function arenaDeal(attacker,defender,mult,label,kind="single",stun=false){
  if(!arenaRun||arenaRun.phase!=="fighting")return;
  const {dmg,crit}=arenaDamageCalc(attacker,defender,mult,kind);
  defender.hp=Math.max(0,defender.hp-dmg);
  defender.flashUntil=Date.now()+140;
  if(stun){defender.stunUntil=Date.now()+1000;
    floater(defender.x,defender.y-58,"💫 暈眩1秒","#93c5fd",15);}
  if(attacker===arenaRun.me)registerComboHit();
  if(defender===arenaRun.me)heroHurtAt=Date.now();
  attacker.atkAt=Date.now();
  floater(defender.x,defender.y-40,(crit?"💥":"")+dmg,crit?"#facc15":"#fff",crit?26:18,{crit});
  slashes.push({x:defender.x,y:defender.y-24,dir:attacker.face||heroFace,t:Date.now(),
    cls:attacker.cls||"knight",crit,
    color:attacker===arenaRun.me?"#fde68a":"#f87171"});
  if(crit)Art.addLight({x:defender.x,y:defender.y,color:"rgba(255,240,190,1)",
    radius:170,strength:0.66,life:300,
    quality:window.AetheriaUI?AetheriaUI.settings.effects:"high"});
  if(attacker===arenaRun.me){heroAtkAt=Date.now();
    if(crit){SFX.crit();Feel.hitStop(90);shakeUntil=Date.now()+260;}
    else {SFX.atk();AU.SFX.hit();}}
  else {AU.SFX.hurt();Feel.hurtFrom(Math.atan2(attacker.y-defender.y,attacker.x-defender.x));}
  log(`🏟️ ${attacker.name} ${label} ${defender.name} -${dmg}${crit?"（暴擊）":""}`);
  if(defender===arenaRun.me)S.hp=defender.hp;
  if(defender.hp<=0)finishArena(attacker,"擊倒");
}
function arenaAttack(){
  if(!arenaRun||arenaRun.phase!=="fighting")return;
  const {me,opp}=arenaRun, now=Date.now();
  if(now<me.stunUntil)return log("💫 暈眩中，無法行動");
  if(me.atkCd>0)return;
  if(Math.hypot(opp.x-me.x,opp.y-me.y)>me.range+40)
    return log("目標太遠，靠近對手再攻擊");
  me.atkCd=0.9; heroFace=opp.x>=me.x?1:-1; me.face=heroFace;
  arenaDeal(me,opp,1,"普攻");
}
function arenaCast(idx){
  if(!arenaRun||arenaRun.phase!=="fighting")return;
  const {me,opp}=arenaRun, now=Date.now();
  if(now<me.stunUntil)return log("💫 暈眩中，無法施放技能");
  const [name,kind,mult,cost,cd]=CLASSES[me.cls].skills[idx];
  if(me.skillCd[idx]>0)return log(`⏳ ${name} 冷卻中 ${me.skillCd[idx].toFixed(0)} 秒（競技場冷卻 +25%）`);
  if(me.mp<cost)return log(`🔵 MP 不足，${name} 需 ${cost}`);
  const markSkill=()=>{heroSkillIdx=idx;heroSkillAt=Date.now();heroAtkAt=Date.now();};
  const pvpCd=Math.ceil(cd*1.25);
  if(kind==="buff"){ markSkill(); me.mp-=cost; me.skillCd[idx]=pvpCd; AU.SFX.skill(me.cls,idx);
    skillLight(me.x,me.y,me.cls,idx); spawnSkillFx(me.cls,idx,me,me);
    if(me.cls==="ranger"){me.buffKind="speed";me.buffUntil=now+5000;}
    else {me.buffKind="def";me.buffUntil=now+6000;}
    S.mp=me.mp; S.skillCd=[...me.skillCd];
    floater(me.x,me.y-50,"✨ "+name,"#93c5fd",18); log(`✨ 施放 ${name}（競技場效果調整）`); return; }
  if(kind==="heal"){ markSkill(); me.mp-=cost; me.skillCd[idx]=pvpCd; AU.SFX.skill(me.cls,idx);
    skillLight(me.x,me.y,me.cls,idx,true); spawnSkillFx(me.cls,idx,me,me);
    const heal=Math.floor(me.maxHp*0.20);
    me.hp=Math.min(me.maxHp,me.hp+heal); S.hp=me.hp; S.mp=me.mp; S.skillCd=[...me.skillCd];
    floater(me.x,me.y-50,"+"+heal,"#4ade80",20); log(`💛 ${name} 回復 ${heal} HP（競技場 20%）`); return; }
  const range=kind==="aoe"?230:me.range+60;
  if(Math.hypot(opp.x-me.x,opp.y-me.y)>range)return log("目標太遠");
  markSkill(); me.mp-=cost; me.skillCd[idx]=pvpCd; AU.SFX.skill(me.cls,idx);
  skillLight(kind==="aoe"?me.x:opp.x,kind==="aoe"?me.y:opp.y,me.cls,idx);
  spawnSkillFx(me.cls,idx,me,kind==="aoe"?me:opp);
  S.mp=me.mp; S.skillCd=[...me.skillCd]; heroFace=opp.x>=me.x?1:-1; me.face=heroFace;
  if(kind==="aoe")Feel.telegraph(me.x,me.y,150,420,me.cls==="warlock"?"#c084fc":"#f87171");
  arenaDeal(me,opp,mult,"✨"+name,kind,me.cls==="knight"&&idx===0);
}
function arenaPotion(){
  if(!arenaRun||arenaRun.phase==="queue")return false;
  const me=arenaRun.me;
  if(arenaRun.phase!=="fighting"){log("🏟️ 倒數中，開打後才能喝藥水");return true;}
  if(me.potionsLeft<=0){log("🧪 競技場藥水已用完（每場限 2 瓶，不消耗背包藥水）");return true;}
  if(me.hp>=me.maxHp){log("HP 已滿");return true;}
  me.potionsLeft--;
  const heal=Math.floor(me.maxHp*0.25);
  me.hp=Math.min(me.maxHp,me.hp+heal); S.hp=me.hp;
  floater(me.x,me.y-50,"+"+heal,"#4ade80",20); SFX.potion();
  log(`🧪 使用競技藥水 +${heal} HP（剩 ${me.potionsLeft} 瓶）`); renderPanels();
  return true;
}
function surrenderArena(){
  if(!arenaRun||arenaRun.phase==="queue")return log("不在競技場對戰中");
  finishArena(arenaRun.opp,"你投降");
}
function claimArenaWeekly(){
  ensurePvp();
  if(S.pvp.weekMatches<=0)return log("本週尚未打競技場，打滿 1 場即可依段位領每週結算獎勵");
  if(S.pvp.weeklyClaimed)return log("本週競技場結算獎勵已領取，下週一（台灣時間）重置");
  const rank=arenaRankOf(S.pvp.rating);
  S.pvp.weeklyClaimed=true; grantReward(rank.weekly);
  log(`🏟️ 每週結算（${rank.icon}${rank.name} ${S.pvp.rating} 分）：+${rank.weekly.gold} 金、+${rank.weekly.diamond} 鑽、+${rank.weekly.seal} 印章`);
  AU.SFX.quest(); save(); renderPanels();
}
function updateArena(dt){
  const now=Date.now();
  if(arenaRun.phase==="queue"){
    if(now>=arenaRun.queueUntil)startArenaMatch();
    return;
  }
  const {me,opp}=arenaRun;
  if(arenaRun.phase==="countdown"&&now>=arenaRun.fightAt){
    arenaRun.phase="fighting"; log("⚔️ 開打！"); AU.SFX.horn();
  }
  if(arenaRun.phase==="fighting"&&now>=arenaRun.endsAt){
    const pa=me.hp/me.maxHp,pb=opp.hp/opp.maxHp;
    finishArena(Math.abs(pa-pb)<0.001?null:pa>pb?me:opp,
      Math.abs(pa-pb)<0.001?"時間到，血量%相同":"時間到，血量%較高");
    return;
  }
  for(const f of [me,opp]){
    f.atkCd-=dt; f.skillCd=f.skillCd.map(v=>v-dt);
    f.mp=Math.min(f.maxMp,f.mp+dt*4.5);
  }
  S.skillCd=[...me.skillCd];
  // 玩家移動（倒數/暈眩不能動；競技場不吃負重/食物/寵物）
  let sdx=joyVec.dx,sdy=joyVec.dy;
  if(keys["a"]||keys["arrowleft"])sdx-=1; if(keys["d"]||keys["arrowright"])sdx+=1;
  if(keys["w"]||keys["arrowup"])sdy-=1; if(keys["s"]||keys["arrowdown"])sdy+=1;
  const wv=Iso.screenVecToWorld(sdx,sdy);
  let dx=wv.dx,dy=wv.dy;
  if(sdx)heroFace=sdx>0?1:-1;
  const speed=me.speed*(me.buffKind==="speed"&&now<me.buffUntil?1.3:1);
  if(arenaRun.phase==="fighting"&&now>=me.stunUntil){
    if(dx||dy){const n=Math.hypot(dx,dy);me.x+=dx/n*speed*dt;me.y+=dy/n*speed*dt;
      S.tx=me.x;S.ty=me.y;}
    else if(S.auto){
      const d=Math.hypot(opp.x-me.x,opp.y-me.y);
      if(d>me.range*0.85){me.x+=(opp.x-me.x)/d*speed*dt;me.y+=(opp.y-me.y)/d*speed*dt;}
      else arenaAttack();
      if(window.AetheriaUI&&AetheriaUI.settings.autoPotion>0&&
         me.hp<me.maxHp*AetheriaUI.settings.autoPotion/100)arenaPotion();
    } else if(Math.hypot(S.tx-me.x,S.ty-me.y)>8){
      const d=Math.hypot(S.tx-me.x,S.ty-me.y);
      me.x+=(S.tx-me.x)/d*speed*dt;me.y+=(S.ty-me.y)/d*speed*dt;
    }
  }
  const cl=Iso.clampWorld(me.x,me.y,true); me.x=cl.x; me.y=cl.y;
  S.x=me.x; S.y=me.y; S.hp=me.hp; S.mp=me.mp; me.face=heroFace;
  if(arenaRun.phase!=="fighting")return;
  // NPC AI：走位/技能/藥水（同多人版規則）
  if(now<opp.stunUntil){opp.moving=false;return;}
  const d=Math.hypot(me.x-opp.x,me.y-opp.y);
  const want=opp.range>100?opp.range*0.72:opp.range*0.82;
  opp.moving=false;
  if(d>want||(opp.range>100&&d<105)){
    const dir=d>want?1:-1, strafe=Math.sin(now/900)*0.35;
    let mx=(me.x-opp.x)/(d||1)*dir-(me.y-opp.y)/(d||1)*strafe;
    let my=(me.y-opp.y)/(d||1)*dir+(me.x-opp.x)/(d||1)*strafe;
    const n=Math.hypot(mx,my)||1;
    opp.x=Math.max(70,Math.min(890,opp.x+mx/n*opp.speed*0.92*dt));
    opp.y=Math.max(90,Math.min(510,opp.y+my/n*opp.speed*0.92*dt));
    opp.face=me.x>=opp.x?1:-1; opp.moving=true;
  }
  if(opp.hp<opp.maxHp*0.35&&opp.potionsLeft>0&&now>=opp.aiAt){
    opp.potionsLeft--; opp.aiAt=now+2500;
    const heal=Math.floor(opp.maxHp*0.25);
    opp.hp=Math.min(opp.maxHp,opp.hp+heal);
    floater(opp.x,opp.y-50,"+"+heal,"#4ade80",17);
    log(`🧪 ${opp.name} 使用競技藥水 +${heal} HP（剩 ${opp.potionsLeft} 瓶）`); return;
  }
  if(now<opp.aiAt)return;
  const skills=CLASSES[opp.cls].skills;
  for(const idx of [3,0,1,2]){
    const [name,kind,mult,cost,cd]=skills[idx];
    if(opp.skillCd[idx]>0||opp.mp<cost)continue;
    if(kind==="buff"){
      if(opp.hp>opp.maxHp*0.75&&idx!==2)continue;
      opp.mp-=cost; opp.skillCd[idx]=Math.ceil(cd*1.25);
      opp.buffKind=opp.cls==="ranger"?"speed":"def";
      opp.buffUntil=now+(opp.cls==="ranger"?5000:6000); opp.aiAt=now+700;
      floater(opp.x,opp.y-50,"✨ "+name,"#93c5fd",16);
      log(`✨ ${opp.name} 施放 ${name}`); return;
    }
    if(kind==="heal"){
      if(opp.hp>opp.maxHp*0.55)continue;
      opp.mp-=cost; opp.skillCd[idx]=Math.ceil(cd*1.25);
      const heal=Math.floor(opp.maxHp*0.20);
      opp.hp=Math.min(opp.maxHp,opp.hp+heal); opp.aiAt=now+700;
      floater(opp.x,opp.y-50,"+"+heal,"#4ade80",17);
      log(`💛 ${opp.name} ${name} 回復 ${heal} HP`); return;
    }
    const range=kind==="aoe"?230:opp.range+60;
    if(d>range)continue;
    if(idx===3&&me.hp>me.maxHp*0.72&&Math.random()<0.55)continue;
    opp.mp-=cost; opp.skillCd[idx]=Math.ceil(cd*1.25);
    opp.aiAt=now+650; opp.face=me.x>=opp.x?1:-1;
    arenaDeal(opp,me,mult,"✨"+name,kind,opp.cls==="knight"&&idx===0);
    return;
  }
  if(d<=opp.range+40&&opp.atkCd<=0){
    opp.atkCd=0.95; opp.aiAt=now+420; opp.face=me.x>=opp.x?1:-1;
    arenaDeal(opp,me,1,"普攻");
  }
}
let arenaHudSig="";
function updateArenaHud(){
  const el=$("arena-hud"); if(!el)return;
  if(!arenaRun||arenaRun.phase==="queue"){if(!el.hidden)el.hidden=true;arenaHudSig="";return;}
  const {me,opp}=arenaRun, now=Date.now();
  const timer=arenaRun.phase==="countdown"
    ?"⏳ "+Math.max(0,Math.ceil((arenaRun.fightAt-now)/1000))
    :(()=>{const s=Math.max(0,Math.ceil((arenaRun.endsAt-now)/1000));
      return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");})();
  const sig=[arenaRun.phase,timer,Math.ceil(me.hp),Math.ceil(opp.hp),me.potionsLeft].join("|");
  if(sig===arenaHudSig&&!el.hidden)return; arenaHudSig=sig;
  const side=(f,cls)=>{const r=arenaRankOf(f.rating);
    return `<div class="ah-side ${cls}">
    <div class="ah-name">${r.icon} ${f.name}（${CLASSES[f.cls].name} Lv.${f.level}）${f.npc?" 🤖":""}</div>
    <div class="ah-bar"><div class="ah-fill" style="width:${Math.max(0,100*f.hp/f.maxHp)}%"></div></div>
    <div class="ah-sub">${Math.ceil(f.hp)}/${f.maxHp}｜${f.rating} 分 ${r.name}｜🧪x${f.potionsLeft}</div></div>`;};
  el.innerHTML=`<div class="ah-top"><span>🏟️ 競技場</span>
    <span class="ah-timer">${timer}</span><span>👀 ${arenaRun.spectators}</span></div>
    <div class="ah-bars">${side(me,"left")}<div class="ah-vs">VS</div>${side(opp,"right")}</div>
    <div class="ah-sub">${arenaRun.phase==="countdown"?"準備開打…屬性已壓制、藥水限 2 瓶、寵物/食物增益失效"
      :"擊倒或時間到血量%高者勝｜技能冷卻 +25%、控制 1 秒｜投降在🏟️競技面板"}</div>`;
  el.hidden=false;
}
function renderArena(){
  const el=$("arena"); if(!el)return;
  ensurePvp();
  const pv=S.pvp, rank=arenaRankOf(pv.rating);
  const ladder=[...ARENA_LADDER.map(([name,cls,level,rating])=>
      ({name,cls,level,rating,me:false})),
    {name:"你",cls:S.cls,level:S.level,rating:pv.rating,me:true}]
    .sort((a,b)=>b.rating-a.rating);
  const myRank=ladder.findIndex(r=>r.me)+1;
  el.innerHTML=
    `<div class="arena-rank">${rank.icon} ${rank.name}｜積分 <b>${pv.rating}</b>`+
    (rank.next?`（距 ${rank.next.icon}${rank.next.name} 還差 ${rank.next.need} 分）`:"（最高段位）")+
    `｜天梯第 ${myRank} 名</div>`+
    `戰績：${pv.wins} 勝 ${pv.losses} 敗 ${pv.draws} 和｜目前連勝 ${pv.streak}🔥（最佳 ${pv.bestStreak}）<br>`+
    `賽季 ${pv.season}：${pv.seasonWins} 勝 ${pv.seasonLosses} 敗（每月重置，積分向 1000 回歸一半）<br>`+
    (arenaRun&&arenaRun.phase==="queue"
      ?`<b>⏳ 匹配中…</b>（依積分接近配對，NPC 守衛應戰） <button data-arena="cancel">取消匹配</button><br>`
      :arenaRun?`<b>🏟️ 對戰進行中</b> <button data-arena="surrender">🏳️ 投降</button><br>`
      :`<button data-arena="queue">🏟️ 開始匹配（Lv.5+，1v1 段位戰）</button><br>`)+
    `每週結算獎勵（${rank.icon}${rank.name}）：💰${rank.weekly.gold} 💎${rank.weekly.diamond} 🔖${rank.weekly.seal}`+
    (pv.weekMatches>0&&!pv.weeklyClaimed?` <button data-arena="weekly">🎁 領取本週獎勵</button>`
      :pv.weeklyClaimed?`（本週已領，下週一重置）`
      :`（本週打滿 1 場可領，目前 ${pv.weekMatches} 場）`)+`<br>`+
    `<b>🏆 競技天梯（NPC 高手＋你）</b>`+
    `<table class="arena-board"><tr><th>#</th><th>角色</th><th>段位</th><th>積分</th></tr>`+
    ladder.map((r,i)=>{const rr=arenaRankOf(r.rating);
      return `<tr class="${r.me?"arena-me":""}"><td>${i+1}</td>
        <td>${r.name}（${CLASSES[r.cls].name} Lv.${r.level}）</td>
        <td>${rr.icon}${rr.name}</td><td>${r.rating}</td></tr>`;}).join("")+`</table>`+
    `<b>最近對戰</b>：`+(pv.history.length
      ?pv.history.slice(0,10).map(h=>`<br>${h.result==="win"?"🏆勝":h.result==="lose"?"💀敗":"🤝和"} vs ${h.opponent}（NPC）｜積分 ${h.delta>=0?"+":""}${h.delta} → ${h.rating}｜${h.reason}`).join("")
      :"（還沒打過，來一場吧）")+
    `<br><small>規則：3 分鐘限時，擊倒或時間到血量%高者勝（相同平手）；單機版由積分接近的 NPC 守衛應戰（NPC 場積分折半封頂），多人版為真人匹配＋逾時 NPC 補位。`+
    `平衡：競技場屬性壓制封頂（裝備/等級差距壓縮）、寵物/食物/家園/血盟/收藏增益失效、夥伴不參戰、技能冷卻 +25%、暈眩 1 秒、回復技 20%、藥水限 2 瓶（不耗背包）、禁用瞬移。`+
    `防刷：同對手 1 小時內重複對戰積分遞減；投降判負。段位：🥉青銅 0／🥈白銀 1100／🥇黃金 1400／💠白金 1700／💎鑽石 1900／👑蒼穹王者 2100。</small>`;
  el.querySelectorAll("[data-arena]").forEach(b=>b.onclick=()=>{
    const a=b.dataset.arena;
    if(a==="queue")startArenaQueue();
    else if(a==="cancel")cancelArenaQueue();
    else if(a==="weekly")claimArenaWeekly();
    else if(a==="surrender"&&confirm("確定投降？將判負並扣積分。"))surrenderArena();
  });
}
function update(dt){
  if(arenaRun){ updateArena(dt); updateArenaHud();
    saveTimer+=dt; if(saveTimer>2){saveTimer=0;renderPanels();} return; }
  updateArenaHud();
  const c=CLASSES[S.cls], now=Date.now();
  S.atkCd-=dt; S.skillCd=S.skillCd.map(v=>v-dt);
  S.mp=Math.min(maxMp(),S.mp+dt*4.5);
  { const fb=foodBuffOf();
    S.hp=Math.min(maxHp(),S.hp+dt*1.2+(fb&&fb.kind==="regen"?maxHp()*fb.pct/100*dt:0)); }
  let sdx=joyVec.dx, sdy=joyVec.dy;
  if(keys["a"]||keys["arrowleft"])sdx-=1; if(keys["d"]||keys["arrowright"])sdx+=1;
  if(keys["w"]||keys["arrowup"])sdy-=1; if(keys["s"]||keys["arrowdown"])sdy+=1;
  const wv=Iso.screenVecToWorld(sdx,sdy); // 搖桿/鍵盤方向＝畫面方向
  let dx=wv.dx, dy=wv.dy;
  if(sdx)heroFace=sdx>0?1:-1;
  const weight=S.inv.reduce((a,i)=>a+(i.weight||2),0), cap=60+S.level*4;
  const speed=c.speed*(weight>cap?0.45:1)*(S.buffKind==="speed"&&now<S.buffUntil?1.4:1);
  if(dx||dy){ const n=Math.hypot(dx,dy); S.x+=dx/n*speed*60*dt; S.y+=dy/n*speed*60*dt;
    S.tx=S.x; S.ty=S.y; S.target=null; }
  else{
    if(S.auto && !S.target) S.target=nearest();
    if(S.auto && window.AetheriaUI && AetheriaUI.settings.autoPotion>0 && S.hp<maxHp()*AetheriaUI.settings.autoPotion/100) potion();
    const goal=S.target||{x:S.tx,y:S.ty};
    const d=Math.hypot(goal.x-S.x,goal.y-S.y), want=S.target?c.range*0.85:4;
    if(d>want){ S.x+=(goal.x-S.x)/d*speed*60*dt; S.y+=(goal.y-S.y)/d*speed*60*dt; }
    else if(S.target && S.atkCd<=0){ S.atkCd=0.85; damage(S.target,1,"⚔️普攻"); }
  }
  { const cl=Iso.clampWorld(S.x,S.y,!!(siege||dungeonRun)); S.x=cl.x; S.y=cl.y; }
  for(const m of [...monsters]){
    initMonAI(m); m.moving=false; m.cd-=dt;
    if(m.tower||now<m.stunUntil) continue;
    const field=!siege&&!dungeonRun;
    const d=Math.hypot(S.x-m.x,S.y-m.y);
    if(field&&d>640&&m.state==="patrol") continue; // 區域啟用：遠處怪不運算
    const playerSafe=field&&Iso.isSafe(S.x,S.y);
    if(m.state==="flee"){
      if(now<m.fleeUntil){ const dd=Math.max(1,d);
        monMove(m,m.x+(m.x-S.x)/dd*220,m.y+(m.y-S.y)/dd*220,MON_AI.fleeSpeed,dt,field); continue; }
      m.state="recover";
    }
    if(m.state==="recover"){ m.hp=Math.min(m.max,m.hp+m.max*0.04*dt);
      if(m.hp>=m.max*0.7){ m.state="patrol"; m.aggroed=false; } continue; }
    if(m.state==="return"){ m.hp=Math.min(m.max,m.hp+m.max*0.09*dt);
      const hd=monMove(m,m.homeX,m.homeY,MON_AI.returnSpeed,dt,field);
      if(hd<=6||m.hp>=m.max){ m.hp=Math.max(m.hp,m.max*0.999);
        m.state="patrol"; m.aggroed=false; m.patrolWaitUntil=now+800; } continue; }
    // 目標判定：主動怪警戒範圍內追擊；被動/膽小被打才還手
    let want=false;
    if(!playerSafe){
      if(m.aggroed) want=true;
      else if(m.temper==="aggro"||!field){
        const r=!field?320:m.boss?MON_AI.bossAggroR:
          (m.region==="elite"||m.region==="boss")?MON_AI.eliteAggroR:MON_AI.aggroR;
        if(d<=r){ want=true; m.aggroed=true; m.alertUntil=now+1600; } }
    }
    if(want){
      const leash=m.boss?MON_AI.bossLeashR:MON_AI.leashR;
      if(field&&(Math.hypot(m.x-m.homeX,m.y-m.homeY)>leash||
                 Math.hypot(S.x-m.homeX,S.y-m.homeY)>leash+90)){
        m.state="return"; m.aggroed=false; continue; }
      m.state="chase";
      if(d>MON_AI.attackR){ monMove(m,S.x,S.y,MON_AI.chaseSpeed*(m.boss?0.92:1),dt,field); continue; }
      m.face=S.x>=m.x?1:-1;
      if(m.cd<=0){ m.cd=1.1; m.atkAt=Date.now();
        const dmg=Math.max(1,Math.floor(m.atk*(0.8+Math.random()*0.4)-def()*0.55));
        S.hp-=dmg; heroHurtAt=Date.now(); floater(S.x,S.y-44,"-"+dmg,"#f87171",15);
        if(!S.target||S.target.hp<=0)S.target=m; // v8.63 被攻擊自動反擊
        AU.SFX.hurt(); Feel.hurtFrom(Math.atan2(m.y-S.y,m.x-S.x));
        if(S.hp<=0){ S.hp=maxHp(); m.aggroed=false;
          if(field&&!m.boss)m.state="return";
          if(siege){ endSiege(false,"你在攻城中倒下"); }
          else if(dungeonRun){ exitDungeon("你在副本中倒下，已傳送回村莊"); }
          else { AU.SFX.death(); heroDeathAt=Date.now(); log("💀 你倒下了…在村莊復活（30 級前免死亡懲罰）");
            S.x=S.tx=Iso.SAFE.x; S.y=S.ty=Iso.SAFE.y; S.target=null; } } }
      continue;
    }
    // 無目標：領地巡邏（隨機走動、停頓）
    m.state="patrol";
    if(field&&m.hp<m.max&&Math.hypot(m.x-m.homeX,m.y-m.homeY)>MON_AI.territoryR+60){
      m.state="return"; continue; }
    if(now<m.patrolWaitUntil) continue;
    if(Math.hypot(m.patrolX-m.x,m.patrolY-m.y)<=6){
      for(let i=0;i<12;i++){ const a=Math.random()*Math.PI*2,
          r=Math.sqrt(Math.random())*MON_AI.territoryR;
        const x=m.homeX+Math.cos(a)*r, y=m.homeY+Math.sin(a)*r;
        if(x<40||y<40||x>Iso.W-40||y>Iso.H-40)continue;
        if(field&&Iso.isSafe(x,y))continue;
        m.patrolX=x; m.patrolY=y; break; }
      m.patrolWaitUntil=now+1400+Math.random()*2600; continue; }
    monMove(m,m.patrolX,m.patrolY,MON_AI.patrolSpeed,dt,field);
  }
  updateAllies(dt); updateSiege(dt);
  saveTimer+=dt; if(saveTimer>2){ saveTimer=0; save(); renderPanels(); }
}
// ===== v2.1 吉卜力風美術共用 src/art.js（等角地面/造景/角色/怪物）=====
function draw(){
  const z=ZONES[S.zone], now=Date.now();
  cam=Iso.cameraFor(S.x,S.y,cam,{fit:!!(siege||dungeonRun||arenaRun)});
  const P=(x,y)=>Iso.project(x,y,cam);
  const mode=arenaRun?"arena":siege?"siege":dungeonRun?(dungeonRun.kind==="onsen"?"onsen":"dungeon"):null;
  // v8.63 手機效能：單機版也自適應降特效
  window.__fpsN=(window.__fpsN||0)+1;
  if(now-(window.__fpsAt||0)>=1500){ const fps=window.__fpsN*1000/(now-(window.__fpsAt||now));
    window.__fpsN=0; window.__fpsAt=now;
    const want=fps<24?"off":fps<40?"low":"high", rank={off:0,low:1,high:2};
    if(window.__autoCap==null)
      window.__autoCap=(window.matchMedia&&matchMedia("(pointer:coarse)").matches)?"low":"high";
    if(rank[want]<rank[window.__autoCap]){window.__autoCap=want;window.__upStreak=0;}
    else if(rank[want]>rank[window.__autoCap]&&fps>52){
      if((window.__upStreak=(window.__upStreak||0)+1)>=2){window.__autoCap=want;window.__upStreak=0;} }
    else window.__upStreak=0; }
  const _setQ=window.AetheriaUI?AetheriaUI.settings.effects:"high";
  const _autoQ=window.__autoCap||"high";
  const fxQ=(_setQ==="off"||_autoQ==="off")?"off":(_setQ==="low"||_autoQ==="low")?"low":"high";
  Art.beginLightingFrame(fxQ);
  const env=AetheriaWeather.envAt(now,z.id,mode,
    {clockMode:window.AetheriaUI?AetheriaUI.settings.clockMode:"game"}); // v3.2 天氣＋晝夜
  if(window.AetheriaUI&&now-(window.__wxAt||0)>500){ window.__wxAt=now;
    AetheriaUI.setWeather(AetheriaWeather.hudText(env)); }
  AU.setWeather(env.outdoor?env.weather.id:"clear",env.intensity,env.thunderId);
  ctx.save();
  if((!window.AetheriaUI||AetheriaUI.settings.shake)&&now<shakeUntil)ctx.translate((Math.random()-.5)*8,(Math.random()-.5)*8);
  ctx.fillStyle="#cdeef7"; ctx.fillRect(0,0,960,600);
  Art.drawGround(ctx,z,mode,cam,now,{quality:fxQ,env});
  const sceneryList=Art.isoScenery(z,mode);
  Art.drawSceneryShadows(ctx,z,mode,cam,{quality:fxQ,scenery:sceneryList});
  Art.drawEnvironmentLight(ctx,z,mode,cam,now,{quality:fxQ,env,scenery:sceneryList,
    nodes:(!siege&&!dungeonRun&&!arenaRun)?LIFE_NODES[S.zone]:[]});
  if(eventActive()&&!siege&&!dungeonRun&&!arenaRun)Art.drawFestival(ctx,cam,now,{quality:fxQ});
  Feel.drawTelegraphs(ctx,now,P);
  Art.drawAmbientMotes(ctx,z,mode,now,{quality:fxQ,env});
  if(!arenaRun){ const sv=P(siege||dungeonRun?480:Iso.SAFE.x,siege||dungeonRun?520:Iso.SAFE.y);
    ctx.fillStyle="#a9744f"; ctx.font="bold 14px sans-serif"; ctx.textAlign="center";
    ctx.strokeStyle="rgba(255,250,238,.92)"; ctx.lineWidth=3;
    ctx.strokeText("🏠 村莊安全區（商人在右側面板）",sv.x,sv.y+58);
    ctx.fillText("🏠 村莊安全區（商人在右側面板）",sv.x,sv.y+58); ctx.lineWidth=1; }
  ctx.fillStyle="#7a5c33"; ctx.font="bold 17px sans-serif";
  ctx.strokeStyle="rgba(255,250,238,.92)"; ctx.lineWidth=3;
  const rg0=(!siege&&!dungeonRun&&!arenaRun)?Iso.regionAt(S.x,S.y):null;
  if(rg0&&rg0.id!==lastRegionId){ if(lastRegionId)regionToast={text:`${rg0.icon} ${z.name} · ${rg0.name}`,until:now+2400};
    lastRegionId=rg0.id; }
  const ttl=arenaRun?"🏟️ PvP 競技場":siege?"🏰 城邦攻城戰":dungeonRun?`${DUNGEONS[dungeonRun.kind].icon} ${DUNGEONS[dungeonRun.kind].name} 第 ${dungeonRun.floor} 層`:`${z.name}（${z.lv}） · ${rg0.icon}${rg0.name}`;
  ctx.strokeText(ttl,480,28); ctx.fillText(ttl,480,28); ctx.lineWidth=1;
  if(regionToast&&now<regionToast.until){ ctx.font="bold 26px sans-serif";
    ctx.fillStyle="#7a5c33"; ctx.strokeStyle="rgba(255,250,238,.95)"; ctx.lineWidth=5;
    ctx.strokeText(regionToast.text,480,86); ctx.fillText(regionToast.text,480,86); ctx.lineWidth=1; }
  if(siege && siege.crown){ const cp=P(siege.crown.x,siege.crown.y);
    ctx.font="40px serif"; ctx.fillText("👑",cp.x,cp.y);
    ctx.strokeStyle="#facc15"; ctx.beginPath();
    ctx.ellipse(cp.x,cp.y+4,34+4*Math.sin(now/200),17+2*Math.sin(now/200),0,0,7); ctx.stroke(); }
  // 深度排序：造景＋怪物＋夥伴＋玩家（遮擋正確，玩家被擋時造景半透明）
  if(!siege&&!dungeonRun&&!arenaRun)for(const n of LIFE_NODES[S.zone]){const np=P(n.x,n.y); if(!Iso.inView(np,80))continue;
    const ready=nodeReadyIn(n);
    ctx.fillStyle=n.kind==="fish"?"rgba(140,210,240,.55)":"rgba(255,250,238,.65)";
    ctx.beginPath();ctx.ellipse(np.x,np.y,30,15,0,0,7);ctx.fill();
    ctx.strokeStyle=ready?"rgba(169,140,100,.5)":"rgba(122,92,51,.75)";ctx.lineWidth=1.6;
    ctx.beginPath();ctx.ellipse(np.x,np.y,30,15,0,0,7);ctx.stroke();ctx.lineWidth=1;
    ctx.globalAlpha=ready?0.4:1;ctx.font="24px serif";
    ctx.fillText(NODE_ICON[n.kind],np.x,np.y-6+Math.sin(now/450+n.x)*2.5);ctx.globalAlpha=1;
    if(ready){ctx.font="bold 11px sans-serif";ctx.fillStyle="#7a6248";
      ctx.fillText(ready+"s",np.x,np.y+16);}
    if(fishing&&fishing.nodeId===n.id){ctx.font="26px serif";
      ctx.fillText(Date.now()>=fishing.biteAt?"❗":"💧",np.x+22,np.y-30);}}
  const myP=P(S.x,S.y), myDepth=Iso.depth(S.x,S.y);
  { const dist=heroPrevPos?Math.hypot(S.x-heroPrevPos.x,S.y-heroPrevPos.y):0;
    heroMotion={moving:dist>0.35,speed:Math.min(1.6,dist/4.2)};
    if(heroMotion.moving)heroLastMoveAt=now;
    heroPrevPos={x:S.x,y:S.y}; }
  const ents=[];
  for(const sc of sceneryList){if(Iso.inView(P(sc.x,sc.y),170))ents.push({d:Iso.depth(sc.x,sc.y),sc});}
  for(const m of monsters){if(Iso.inView(P(m.x,m.y),170))ents.push({d:Iso.depth(m.x,m.y),m});}
  if(arenaRun&&arenaRun.opp)ents.push({d:Iso.depth(arenaRun.opp.x,arenaRun.opp.y),opp:arenaRun.opp});
  if(!arenaRun)for(const a of allies)ents.push({d:Iso.depth(a.x,a.y),a});
  { const pet=arenaRun?null:activePetOf();
    if(pet){ if(!petFollow)petFollow={x:S.x-38,y:S.y+20};
      const tx=S.x-38,ty=S.y+20,dd=Math.hypot(tx-petFollow.x,ty-petFollow.y);
      if(dd>260){petFollow.x=tx;petFollow.y=ty;}
      else if(dd>4){const sp=Math.min(dd,3.2+dd*0.06);
        petFollow.speed=Math.min(1.8,sp/3.4); petFollow.moving=true;
        petFollow.x+=(tx-petFollow.x)/dd*sp;petFollow.y+=(ty-petFollow.y)/dd*sp;}
      else { petFollow.moving=false; petFollow.speed=0; }
      ents.push({d:Iso.depth(petFollow.x,petFollow.y)-0.001,pet}); } }
  if(!["arena","siege","onsen","dungeon"].includes(mode))
    for(const npc of Art.VILLAGE_NPCS){ const np=Art.villageNpcPos(npc,now);
      if(Iso.inView(P(np.x,np.y),170))ents.push({d:Iso.depth(np.x,np.y),npc,np}); }
  ents.push({d:myDepth,me:true});
  ents.sort((p,q)=>p.d-q.d);
  for(const e of ents){
    if(e.npc){ Art.drawVillageNpc(ctx,e.npc,P(e.np.x,e.np.y),now); continue; }
    if(e.sc){ const sp=P(e.sc.x,e.sc.y);
      const occludes=e.d>myDepth&&Math.abs(sp.x-myP.x)<76&&sp.y>myP.y-120&&sp.y<myP.y+30;
      Art.drawIsoScenery(ctx,e.sc,cam,occludes?0.45:1,{quality:fxQ,skipShadow:true}); continue; }
    if(e.m){ const m=e.m, sp=P(m.x,m.y);
      if(S.target===m){ ctx.strokeStyle="#e86a5e"; ctx.lineWidth=2;
        ctx.beginPath(); ctx.ellipse(sp.x,sp.y+2,m.boss?44:34,m.boss?22:17,0,0,7); ctx.stroke(); ctx.lineWidth=1;
        ctx.fillStyle="#e86a5e"; ctx.font="14px sans-serif"; ctx.fillText("▼",sp.x,sp.y-(m.boss?96:76)); }
      if(m.boss&&!m.tower){ ctx.strokeStyle="rgba(244,201,93,.8)"; ctx.lineWidth=3;
        const rr2=54+5*Math.sin(now/220);
        ctx.beginPath(); ctx.ellipse(sp.x,sp.y+2,rr2,rr2/2,0,0,7); ctx.stroke(); ctx.lineWidth=1; }
      if(m.boss&&!m.tower&&m.hp>0&&m.hp<=m.max*0.3&&!bossEnragedSeen.has(m)){
        bossEnragedSeen.add(m);
        bossBanner={name:m.name,t:now,x:m.x,y:m.y,world:!!m.worldBoss,enrage:true};
        if(!window.AetheriaUI||AetheriaUI.settings.shake)shakeUntil=now+520;
        burst(m.x,m.y-40,"#ef4444",42);
        Art.addLight({x:m.x,y:m.y,color:"rgba(239,68,68,1)",radius:260,
          strength:0.8,life:1200,pillar:true,quality:fxQ}); }
      if(m.boss&&!m.tower&&!bossSeen.has(m)){ bossSeen.add(m);
        bossEntranceAt.set(m,now); bossBanner={name:m.name,t:now,x:m.x,y:m.y,world:!!m.worldBoss};
        if(!window.AetheriaUI||AetheriaUI.settings.shake)shakeUntil=now+320;
        Art.addLight({x:m.x,y:m.y,color:"rgba(255,217,112,1)",radius:240,
          strength:0.72,life:1100,pillar:true,quality:fxQ}); }
      Art.drawMonster(ctx,m,now,S.x,sp,{quality:fxQ,night:env.darkness>0.55,
        monKbAge:m.kbAt?now-m.kbAt:null,monKbDir:m.kbDir||1,
        entranceAge:m.boss?now-(bossEntranceAt.get(m)||now):9999});
      ctx.font="bold 12px sans-serif";
      ctx.fillStyle=m.temper==="aggro"?"#d94f4f":"#5b4636"; // 主動怪紅名警告
      ctx.strokeStyle="rgba(255,250,238,.92)"; ctx.lineWidth=3;
      const labelY=sp.y-(m.tower?112:m.boss?100:78);
      const mlabel=`${m.temper==="aggro"?"⚠ ":""}${m.name} Lv.${m.level}`+
        (m.state==="flee"?" 💨":m.state==="chase"&&now<m.alertUntil?" ❗":"");
      ctx.strokeText(mlabel,sp.x,labelY);
      ctx.fillText(mlabel,sp.x,labelY); ctx.lineWidth=1;
      if((S.codex[m.name]||0)>=3 || m.boss){ const bw=m.boss?76:52;
        ctx.fillStyle="rgba(255,250,238,.88)"; Art.rr(ctx,sp.x-bw/2-1,sp.y+9,bw+2,8,4); ctx.fill();
        const hg=ctx.createLinearGradient(sp.x-bw/2,0,sp.x+bw/2,0);
        hg.addColorStop(0,"#e86a5e"); hg.addColorStop(1,"#f49a6e");
        ctx.fillStyle=hg; Art.rr(ctx,sp.x-bw/2,sp.y+10,bw*Math.max(0,m.hp/m.max),6,3); ctx.fill(); }
      continue; }
    if(e.opp){ const o=e.opp, sp=P(o.x,o.y);
      ctx.strokeStyle="#e86a5e"; ctx.lineWidth=2; ctx.beginPath();
      ctx.ellipse(sp.x,sp.y+2,34,17,0,0,7); ctx.stroke(); ctx.lineWidth=1;
      ctx.fillStyle="#e86a5e"; ctx.font="14px sans-serif"; ctx.fillText("▼",sp.x,sp.y-84);
      Art.drawHero(ctx,sp.x,sp.y,o.cls,Math.sin(now/160+o.x)*2.5,o.face,
        {weaponRar:o.weaponRar,weaponPlus:o.weaponPlus,quality:fxQ,now,
         moving:!!o.moving,speed:o.moving?1:0,atkAt:o.atkAt||0,
         hurtAt:now<o.flashUntil?now-80:0,hpRatio:o.hp/o.maxHp,seed:o.name,
         wind:env.outdoor?env.intensity*0.7:0});
      const orr=arenaRankOf(o.rating);
      ctx.font="bold 12px sans-serif"; ctx.fillStyle="#d94f4f";
      ctx.strokeStyle="rgba(255,250,238,.92)"; ctx.lineWidth=3;
      const olabel=`${orr.icon} ${o.name} Lv.${o.level}｜${o.rating}分`;
      ctx.strokeText(olabel,sp.x,sp.y-68); ctx.fillText(olabel,sp.x,sp.y-68); ctx.lineWidth=1;
      ctx.fillStyle="rgba(255,250,238,.88)"; Art.rr(ctx,sp.x-31,sp.y+9,62,8,4); ctx.fill();
      ctx.fillStyle="#e86a5e"; Art.rr(ctx,sp.x-30,sp.y+10,60*Math.max(0,o.hp/o.maxHp),6,3); ctx.fill();
      continue; }
    if(e.a){ const a=e.a, sp=P(a.x,a.y);
      Art.drawHero(ctx,sp.x,sp.y,a.role==="healer"?"warlock":a.role==="archer"?"ranger":"knight",
        Math.sin(now/170+a.x)*2.2,a.face||1,{quality:fxQ,now,moving:!!a.moving,
         speed:a.moving?0.9:0,atkAt:a.atkAt||0,hpRatio:a.hp/a.max,seed:a.name,
         wind:env.outdoor?env.intensity*0.7:0});
      ctx.font="bold 12px sans-serif"; ctx.fillStyle="#4e9cc9";
      ctx.strokeStyle="rgba(255,250,238,.92)"; ctx.lineWidth=3;
      ctx.strokeText(a.name,sp.x,sp.y-66); ctx.fillText(a.name,sp.x,sp.y-66); ctx.lineWidth=1;
      ctx.fillStyle="rgba(255,250,238,.85)"; ctx.fillRect(sp.x-24,sp.y+10,48,5);
      ctx.fillStyle="#7fc86e"; ctx.fillRect(sp.x-24,sp.y+10,48*Math.max(0,a.hp/a.max),5);
      continue; }
    if(e.pet){ const sp=P(petFollow.x,petFollow.y);
      Art.drawPet(ctx,sp.x,sp.y,e.pet.kind,heroFace,Math.abs(Math.sin(now/180+petFollow.x))*2.2,now,
        {quality:fxQ,moving:!!petFollow.moving,speed:petFollow.speed||0,seed:e.pet.name,
         stage:e.pet.stage||0,atkAge:heroAtkAt?now-heroAtkAt:null});
      ctx.font="bold 11px sans-serif"; ctx.fillStyle="#a9744f";
      ctx.strokeStyle="rgba(255,250,238,.92)"; ctx.lineWidth=3;
      ctx.strokeText(e.pet.name+" Lv."+e.pet.lv,sp.x,sp.y-44);
      ctx.fillText(e.pet.name+" Lv."+e.pet.lv,sp.x,sp.y-44); ctx.lineWidth=1;
      continue; }
    // 玩家
    const c=CLASSES[S.cls];
    ctx.strokeStyle="#f4c95d"; ctx.lineWidth=2.6; ctx.beginPath();
    ctx.ellipse(myP.x,myP.y+2,30,15,0,0,7); ctx.stroke(); ctx.lineWidth=1;
    Art.drawHero(ctx,myP.x,myP.y,S.cls,Math.sin(now/160)*2.5,heroFace,
      {color:paletteColorOf(),weaponRar:S.equipped.weapon?.rar,weaponPlus:S.weaponPlus,
       gearFx:{rift:Object.values(S.equipped).filter(i=>i&&String(i.name||"").startsWith("星淵")).length,
         sameRar:Object.values(S.equipped).filter(Boolean).length===3&&
           new Set(Object.values(S.equipped).filter(Boolean).map(i=>i.rar)).size===1,
         paragon:S.paragon||0},
       atkAt:heroAtkAt,quality:fxQ,now,moving:heroMotion.moving,speed:heroMotion.speed,
       skillIdx:heroSkillIdx,skillAt:heroSkillAt,hurtAt:heroHurtAt,
       levelUpAt:heroLevelUpAt,deathAt:heroDeathAt,
       sitting:!heroMotion.moving&&now-heroLastMoveAt>20000,
       hpRatio:S.hp/maxHp(),seed:S.cls,wind:env.outdoor?env.intensity*0.8:0});
    ctx.fillStyle=c.color; ctx.font="bold 13px sans-serif";
    ctx.strokeStyle="rgba(255,250,238,.92)"; ctx.lineWidth=3;
    ctx.strokeText(`${c.name} Lv.${S.level}${S.equipped.weapon?" +"+S.weaponPlus:""}`,myP.x,myP.y-68);
    ctx.fillText(`${c.name} Lv.${S.level}${S.equipped.weapon?" +"+S.weaponPlus:""}`,myP.x,myP.y-68); ctx.lineWidth=1;
    const tn=titleNameOf();
    if(tn){ ctx.font="bold 11px sans-serif"; ctx.fillStyle="#d99a2b";
      ctx.strokeStyle="rgba(255,250,238,.92)"; ctx.lineWidth=3;
      ctx.strokeText("【"+tn+"】",myP.x,myP.y-82);
      ctx.fillText("【"+tn+"】",myP.x,myP.y-82); ctx.lineWidth=1; }
  }
  if(window.AetheriaUI)AetheriaUI.setTarget(arenaRun&&arenaRun.opp
    ? {...arenaRun.opp,max:arenaRun.opp.maxHp,temper:"aggro",state:"chase",alert:true}
    : S.target&&monsters.includes(S.target)?S.target:null); // v2.8 DOM 目標資訊窗
  if(siege){ ctx.fillStyle="rgba(255,250,238,.9)"; ctx.fillRect(230,44,500,34);
    ctx.fillStyle="#a9744f"; ctx.font="bold 16px sans-serif";
    const left=Math.max(0,Math.ceil((siege.endsAt-now)/1000));
    ctx.fillText(siege.phase==="tower"?"🏰 目標：摧毀守護塔":
      siege.phase==="crown"?"👑 目標：拾取盟約冠冕":
      `👑 守住冠冕 ${Math.max(0,Math.ceil((siege.holdUntil-now)/1000))} 秒`,480,58);
    ctx.font="12px sans-serif"; ctx.fillStyle="#7a6248";
    ctx.fillText(`攻城剩餘 ${Math.floor(left/60)}:${String(left%60).padStart(2,"0")}`,480,74); }
  deathFx=deathFx.filter(f=>now-f.t<(f.boss?1250:900));
  for(const f of deathFx){ const sp=P(f.x,f.y);
    if(Iso.inView(sp,180))Art.drawDeathDissolve(ctx,sp.x,sp.y,now-f.t,
      {quality:fxQ,name:f.name,boss:f.boss}); }
  lootFx=lootFx.filter(f=>now-f.t<2600);
  for(const f of lootFx){ const sp=P(f.x,f.y);
    if(Iso.inView(sp,180))Art.drawLootPillar(ctx,sp.x,sp.y,f.rar,now-f.t,fxQ); }
  Art.drawAmbientGlows(ctx,z,mode,cam,now,{quality:fxQ,env,scenery:sceneryList});
  Art.drawDynamicLights(ctx,cam,now,{quality:fxQ});
  if(bossBanner&&now-bossBanner.t<2400){ const sp=P(bossBanner.x,bossBanner.y);
    Art.drawBossEntrance(ctx,sp.x,sp.y,bossBanner.name,now-bossBanner.t,
      {quality:fxQ,world:bossBanner.world,enrage:bossBanner.enrage}); }
  else bossBanner=null;
  // 斬擊弧光（世界座標投影）
  slashes=slashes.filter(sl=>now-sl.t<300);
  for(const sl of slashes)Art.drawSlashFx(ctx,sl,P(sl.x,sl.y+24),now); // v8.63 打擊感
  souls=souls.filter(s=>now-s.t<780);
  for(const s of souls)Art.drawSoulFx(ctx,s,P(s.x,s.y),P(S.x,S.y),now);
  ctx.globalAlpha=1;
  particles=particles.filter(p=>now-p.t<p.life);
  for(const p of particles){ const age=(now-p.t)/1000, sp=P(p.x+p.vx*age,p.y+p.vy*age);
    ctx.globalAlpha=1-(now-p.t)/p.life; ctx.fillStyle=p.color;
    ctx.beginPath(); ctx.arc(sp.x,sp.y-18+90*age*age,3,0,7); ctx.fill(); }
  ctx.globalAlpha=1;
  skillFx=skillFx.filter(f=>now-f.t<Art.skillFxDuration(f.cls,f.idx));
  for(const f of skillFx)Art.drawSkillFx(ctx,f,P,now,fxQ); // v7.3 技能專屬特效圖
  AetheriaWeather.draw(ctx,env,now,fxQ); // v3.2 雨雪霧/彩虹/雷閃/晝夜色罩
  Art.drawColorGrade(ctx,z,mode,now,{quality:fxQ,env});
  Art.drawForeground(ctx,z,mode,cam,now,{quality:fxQ});
  floaters=floaters.filter(f=>now-f.t<950);
  for(const f of floaters){ const age=(now-f.t)/1000, sp=P(f.x,f.y);
    const scale=Art.critFloaterScale(age,f.crit);
    ctx.globalAlpha=1-age; ctx.font=`bold ${Math.round(f.size*scale)}px sans-serif`;
    ctx.strokeStyle="rgba(255,250,238,.95)"; ctx.lineWidth=f.crit?4.6:3.4;
    ctx.strokeText(f.text,sp.x,sp.y-34-age*52); ctx.fillStyle=f.color;
    ctx.fillText(f.text,sp.x,sp.y-34-age*52); }
  ctx.globalAlpha=1; ctx.lineWidth=1;
  if(now-comboState.lastAt>2600)comboState.count=0;
  Art.drawCombo(ctx,comboState.count,now-comboState.shownAt,{quality:fxQ});
  $("lowhp").style.opacity = S.hp<maxHp()*0.3 ? String(0.55+0.35*Math.sin(now/180)) : "0";
  const mm=$("minimap").getContext("2d"); // 全圖縮圖：分區/道路/安全區/BOSS/夥伴/自己
  const small=!!(siege||dungeonRun||arenaRun);
  mm.fillStyle="rgba(253,246,227,.94)"; mm.fillRect(0,0,160,100);
  if(!small){ const M=(x,y)=>Iso.worldToMinimap(x,y,false);
    mm.fillStyle="rgba(244,160,90,.35)"; const e0=M(1450,0); mm.fillRect(e0.x,0,160-e0.x,100);
    mm.fillStyle="rgba(232,106,94,.35)"; const b0=M(650,0),b1=M(1490,430);
    mm.fillRect(b0.x,0,b1.x-b0.x,b1.y);
    mm.strokeStyle="rgba(169,140,100,.8)"; mm.lineWidth=2; mm.beginPath();
    let q=M(1712,2080); mm.moveTo(q.x,q.y); q=M(1712,384); mm.lineTo(q.x,q.y);
    q=M(220,760); mm.moveTo(q.x,q.y); q=M(1930,760); mm.lineTo(q.x,q.y); mm.stroke(); mm.lineWidth=1;
    const sv2=M(Iso.SAFE.x,Iso.SAFE.y);
    mm.fillStyle="rgba(255,233,168,.9)"; mm.beginPath();
    mm.arc(sv2.x,sv2.y,Iso.SAFE.r/Iso.W*160,0,7); mm.fill();
    mm.strokeStyle="#c9a86a"; mm.stroke();
    if(window.AetheriaUI)AetheriaUI.drawMapMarkers(mm,M); } // v8.63 小地圖標記
  mm.strokeStyle="#c9a86a"; mm.strokeRect(0,0,160,100);
  for(const m of monsters){ const q=Iso.worldToMinimap(m.x,m.y,small);
    mm.fillStyle=m.boss?"#f4c95d":"#e86a5e";
    if(m.boss&&window.AetheriaUI&&AetheriaUI.drawMapIcon(mm,"map-boss",q.x,q.y,14))continue;
    mm.beginPath(); mm.arc(q.x,q.y,m.boss?4:2,0,7); mm.fill();
    if(m.boss){mm.strokeStyle="#a9744f";mm.stroke();} }
  if(arenaRun&&arenaRun.opp){ const q=Iso.worldToMinimap(arenaRun.opp.x,arenaRun.opp.y,small);
    mm.fillStyle="#e86a5e"; mm.beginPath(); mm.arc(q.x,q.y,3.5,0,7); mm.fill();
    mm.strokeStyle="#7a5c33"; mm.stroke(); }
  for(const a of allies){ const q=Iso.worldToMinimap(a.x,a.y,small);
    mm.fillStyle="#60a5fa"; mm.beginPath(); mm.arc(q.x,q.y,3,0,7); mm.fill(); }
  { const q=Iso.worldToMinimap(S.x,S.y,small);
    mm.fillStyle="#ffd970"; mm.beginPath(); mm.arc(q.x,q.y,3.5,0,7); mm.fill();
    mm.strokeStyle="#7a5c33"; mm.stroke(); }
  if(!S.target&&(S.tx!==S.x||S.ty!==S.y)){ const q=Iso.worldToMinimap(S.tx,S.ty,small);
    mm.strokeStyle="#d99a2b"; mm.beginPath(); mm.arc(q.x,q.y,4,0,7); mm.stroke(); }
  Feel.drawHurt(ctx,now);
  ctx.restore();
}
let skillbarCls="";
function renderSkillbar(){
  const bar=$("skillbar");
  if(skillbarCls!==S.cls){ // v2.9.1：只在換職業時重建，冷卻只改文字節點
    skillbarCls=S.cls;
    const ICON={衝鋒暈:"icon-charge",旋風斬:"icon-whirl",鐵壁:"icon-ironwall",審判之劍:"icon-judgment",
      穿透箭:"icon-pierce",箭雨:"icon-arrowrain",疾風步:"icon-windstep",狙擊:"icon-snipe",
      火球術:"icon-fireball",隕石術:"icon-meteor",魔力護盾:"icon-manashield",末日審判:"icon-doomsday",
      王者之劍:"icon-kingsword",盟約祝福:"icon-blessing",威嚴:"icon-majesty",天命降臨:"icon-destiny"}; // v8.63 UI 圖示精緻包
    bar.innerHTML = `<button data-atk="1" class="atk-btn"><img class="skill-icon" src="assets/icon-sword.webp" alt="">普攻<small>空白鍵</small></button>`+
      CLASSES[S.cls].skills.map((sk,i)=>
      `<button data-skill="${i}"><img class="skill-icon" src="assets/${ICON[sk[0]]||"icon-sword"}.webp" alt="">${sk[0]}<small>按鍵 ${i+1} · MP ${sk[3]}${sk[5]?" · "+sk[5]:""}</small><i class="cd"></i></button>`).join("");
  }
  bar.querySelectorAll(".cd").forEach((cd,i)=>{
    const t=S.skillCd[i]>0?String(Math.ceil(S.skillCd[i])):"";
    if(cd.textContent!==t)cd.textContent=t;
  });
}
document.addEventListener("click",e=>{ // 事件委派：技能/背包格只綁一次
  if(e.target.closest("[data-atk]")){attack();return;} // v8.63 技能列普攻鈕
  const sk=e.target.closest("[data-skill]"); if(sk){cast(+sk.dataset.skill);return;}
  const inv=e.target.closest("[data-inv]");
  if(inv){selectedInv=+inv.dataset.inv;renderPanels();}
});
function craftItem(rar,slot){
  const r=CRAFT_RECIPES[rar]; if(!r) return;
  const lack=Object.entries(r.mats).filter(([k,n])=>(S.mats[k]||0)<n);
  if(lack.length) return log("材料不足："+lack.map(([k,n])=>`${MATERIALS[k].name} ${S.mats[k]||0}/${n}`).join("、"));
  if(S.gold<r.gold) return log(`金幣不足，合成需 ${r.gold} 金`);
  S.gold-=r.gold;
  const success=Math.random()<r.rate;
  for(const [k,n] of Object.entries(r.mats)) S.mats[k]-=success?n:Math.ceil(n/2);
  if(!success){ log(`💥 合成【${r.rarName}】失敗（成功率 ${Math.round(r.rate*100)}%），金幣全耗、材料耗一半`);
    save(); renderPanels(); return; }
  const item=makeItem(RARITIES.find(x=>x[0]===rar),slot);
  S.inv.push(item); S.crafts=(S.crafts||0)+1; SFX.equip();
  log(`🔨 合成成功！【${item.rarName}】${item.icon}${item.name} 已放入背包`);
  save(); renderPanels();
}
function renderPanels(){
  const c=CLASSES[S.cls], weight=S.inv.reduce((a,i)=>a+(i.weight||2),0), cap=60+S.level*4;
  $("hud").textContent=`Lv.${S.level}　💰 ${S.gold} 金　💎 ${S.diamond} 鑽　🔖 ${S.seal} 印章　🧪 x${S.potions}　🌀 x${S.scrolls}`;
  $("nameplate").innerHTML=(window.AetheriaUI?AetheriaUI.portraitHtml(S.cls,S.level,S.paragon||0):"")+
    `<span>${arenaRun&&arenaRun.me
    ?`${arenaRankOf(S.pvp.rating).icon} ${c.name} Lv.${S.level}　${S.pvp.rating} 分 ${arenaRankOf(S.pvp.rating).name}　🧪x${arenaRun.me.potionsLeft}`
    :`${window.AetheriaUI?AetheriaUI.titleBadge(titleNameOf()):""}${titleNameOf()?"【"+titleNameOf()+"】":""}${c.name} Lv.${S.level}　💰${S.gold} 💎${S.diamond} 🔖${S.seal} 🧪x${S.potions}`}</span>`; // v8.63 頭像稱號
  $("hpbar").style.width=(100*S.hp/maxHp())+"%"; $("hptext").textContent=`HP ${Math.floor(S.hp)} / ${maxHp()}`;
  $("mpbar").style.width=(100*S.mp/maxMp())+"%"; $("mptext").textContent=`MP ${Math.floor(S.mp)} / ${maxMp()}`;
  $("expbar").style.width=(100*S.exp/expNeed(S.level))+"%"; $("exptext").textContent=`EXP ${S.exp} / ${expNeed(S.level)}`;
  { const qt=$("quest-tracker"), mq=MAINQUESTS[S.mainIdx]; // v8.63 單機主線追蹤器與多人一致
    if(qt){ if(!mq)qt.hidden=true; else { qt.hidden=false;
      const prog=mainProgress(mq), ready=prog>=mq.need;
      qt.textContent=ready?`🎁 主線「${mq.name}」可領獎！`:`📜 主線「${mq.name}」 ${Math.min(prog,mq.need)}/${mq.need}`;
      qt.classList.toggle("ready",ready); } } }
  /* v2.9.1 懶渲染：只渲染開啟中的分類；關閉時只更新 HUD＋紅點（廉價計算） */
  const open=window.AetheriaUI?AetheriaUI.openCat():"";
  ensureDaily(); ensureWeekly(); ensurePass();
  { const tier0=passTierOf();
    const questClaim=DAILY.filter(d=>d.get()>=d.need&&!S.dailyClaimed.includes(d.id)).length
      +WEEKLY.filter(w=>w.get()>=w.need&&!S.weeklyClaimed.includes(w.id)).length
      +PASS_TIERS.filter((t,i)=>tier0>=i+1&&!S.passClaimed.includes(i+1)).length;
    const eventClaim=eventReadyCount();
    const badge=$("quest-badge");
    if(badge){badge.hidden=!(questClaim+eventClaim);badge.textContent=questClaim+eventClaim||"";}
    ensurePvp();
    if(window.AetheriaUI)AetheriaUI.setBadgeCounts({quest:questClaim,event:eventClaim,
      home:(S.home&&S.home.messages||[]).length,social:0,
      arena:S.pvp.weekMatches>0&&!S.pvp.weeklyClaimed?1:0});
  }
  if(open==="char")$("char").innerHTML=`職業：${c.name}｜攻擊 ${atk()}｜防禦 ${def()}${S.buffKind&&Date.now()<S.buffUntil?"（增益中）":""}<br>擊殺 ${S.kills}｜負重 ${weight} / ${cap}${weight>cap?' <b style="color:#f87171">超重！移速下降</b>':""}<br>`+
    Object.entries(LIFE_SKILLS).map(([id,sk])=>`${sk.icon}${sk.name} Lv.${S.life[id].lv}`).join("｜")+
    (foodBuffOf()?`<br>${S.foodBuff.icon}【${S.foodBuff.name}】增益剩 ${Math.max(0,Math.ceil((S.foodBuff.until-Date.now())/60000))} 分鐘`:"");
  const mq=MAINQUESTS[S.mainIdx];
  if(open==="quest")$("mainquest").innerHTML = mq ? `<b>${mq.name}</b><br>${mq.desc}<br>進度 ${Math.min(mainQuestProgress(mq),mq.need)} / ${mq.need}`
    : "主線已完成，自由狩獵與收集圖鑑吧！";
  if(open==="quest")$("quest").innerHTML=`委託階級 ${S.questTier}：擊敗任意怪物 ${Math.min(S.questKills,S.questNeed)} / ${S.questNeed}<br>獎勵：${200*S.questTier} 金、${S.questTier} 印章${S.questTier>=3?"、2 鑽石（進階委託）":""}`;
  if(open==="char")$("equip").innerHTML = ["weapon","armor","accessory"].map(slot=>{
    const it=S.equipped[slot];
    return `<img class="ui-icon" src="assets/icon-${slot==="weapon"?"sword":slot==="armor"?"armor":"ring"}.webp" alt="">${SLOTNAME[slot]}：${it?`<span class="r-${it.rar}">【${it.rarName}】${it.icon}${it.name}${slot==="weapon"?" +"+S.weaponPlus:""}</span>（+${gearBonus(slot)}${affixText(it)}） <button data-unequip="${slot}">卸下</button>`:"（空）"}`;
  }).join("<br>");
  if(open==="char")document.querySelectorAll("[data-unequip]").forEach(b=>b.onclick=()=>{
    const slot=b.dataset.unequip; S.inv.push(S.equipped[slot]); S.equipped[slot]=null;
    if(slot==="weapon")S.weaponPlus=0; save(); renderPanels(); });
  if(open==="bag"){ // 長列表分段：先 60 格，點「顯示更多」再加
    const pg=window.AetheriaUI?AetheriaUI.pageSlice("inv",S.inv.map((it,i)=>[it,i]),60)
      :{items:S.inv.map((it,i)=>[it,i]),moreHtml:""};
    $("inv").innerHTML = S.inv.length ? pg.items.map(([it,i])=>
      `<button class="invcell ${i===selectedInv?"sel":""}" data-inv="${i}" title="【${it.rarName}】${it.name}（${SLOTNAME[it.slot]}）約${it.price}金">
        <span class="r-${it.rar}">${it.icon||"🎒"}</span><small>${it.rarName}</small></button>`).join("")+pg.moreHtml
      : "（空）打怪掉落裝備，白裝別強化、綠武再小幅強化。";
  }
  const sel=S.inv[selectedInv];
  if(open==="bag")$("invsel").innerHTML = sel ? `選取：<span class="r-${sel.rar}">【${sel.rarName}】${sel.icon||""}${sel.name}</span>（${SLOTNAME[sel.slot||"weapon"]}）約 ${sel.price} 金${affixText(sel)}` : "尚未選取物品";
  if(open==="bag"||open==="char"){ const matName=id=>MATERIALS[id].icon+MATERIALS[id].name;
    if(open==="bag")$("craft").innerHTML=
      `材料：${Object.entries(MATERIALS).map(([id,m])=>`${m.icon}${m.name} <b>${S.mats[id]||0}</b>`).join("｜")}<br>`+
      `<small>分解得材料：白=鐵片x2、綠=鐵片x4+精鋼x1、藍=精鋼x4+秘銀x1、紫=秘銀x4+龍鱗片x1、紅=秘銀x6+龍鱗片x4（另得少量金幣）</small><br>`+
      Object.entries(CRAFT_RECIPES).map(([rar,r])=>`【${r.rarName}裝】成功率 ${Math.round(r.rate*100)}%｜${Object.entries(r.mats).map(([k,n])=>`${matName(k)}x${n}`).join("＋")}＋${r.gold}金<br>`+
        ["weapon","armor","accessory"].map(slot=>
          `<button data-craft="${rar}:${slot}">合成${r.rarName}${SLOTNAME[slot]}</button>`).join("")).join("<br>")+
      `<br><small>失敗：金幣全耗、材料耗一半（無條件進位）。合成裝帶隨機詞綴。已成功合成 ${S.crafts||0} 次</small>`;
    if(open==="bag")document.querySelectorAll("[data-craft]").forEach(b=>b.onclick=()=>{
      const [rar,slot]=b.dataset.craft.split(":"); craftItem(rar,slot); });
    if(open==="char")$("appearance").innerHTML=
      `稱號：${titleNameOf()?"【"+titleNameOf()+"】":"（未佩戴）"}<br>`+
      TITLES.map(t=>t.test()
        ?`<button data-title="${t.id}">${S.title===t.id?"✅":""}【${t.name}】</button>`
        :`<button disabled title="${t.desc}">🔒${t.name}</button>`).join(" ")+
      ` <button data-title="">卸下稱號</button><br>`+
      `<small>${TITLES.filter(t=>!t.test()).map(t=>`${t.name}：${t.desc}`).join("｜")||"稱號全解鎖！"}</small><br>`+
      `色票（披風/盔甲主色）：`+
      PALETTES.map(pa=>`<button data-palette="${pa.id}">${S.palette===pa.id?"✅":""}${pa.color?`<i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${pa.color}"></i>`:""}${pa.name}${S.palettes.includes(pa.id)?"":pa.event?"（活動限定）":`（${pa.cost}金）`}</button>`).join(" ")+
      `<br><small>武器光效：強化 +7 微光、+9 明亮光暈、+11 強光＋粒子</small>`;
    if(open==="char")document.querySelectorAll("[data-title]").forEach(b=>b.onclick=()=>{
      S.title=b.dataset.title; SFX.equip();
      log(S.title?`🏷️ 稱號佩戴：【${titleNameOf()}】`:"🏷️ 已卸下稱號"); save(); renderPanels(); });
    if(open==="char")document.querySelectorAll("[data-palette]").forEach(b=>b.onclick=()=>{
      const pa=PALETTES.find(x=>x.id===b.dataset.palette);
      if(!S.palettes.includes(pa.id)){
        if(pa.event) return log("限定色票需在節慶活動兌換");
        if(S.gold<pa.cost) return log(`金幣不足，解鎖【${pa.name}】需 ${pa.cost} 金`);
        S.gold-=pa.cost; S.palettes.push(pa.id); log(`🎨 解鎖色票【${pa.name}】，-${pa.cost} 金`); }
      S.palette=pa.id; SFX.equip(); save(); renderPanels(); });
  }
  if(open==="bag")$("shop").innerHTML=`藥水 ${S.potions} 瓶｜瞬移卷 ${S.scrolls} 張｜印章 ${S.seal}（5 印章換刻印裝備箱，保底綠裝）`;
  const entries=Object.entries(S.codex);
  const temperByName={}; for(const z of ZONES)for(const t of z.mons)temperByName[t[0]]=t[6];
  if(open==="char")$("codex").innerHTML=entries.length?(window.AetheriaUI?AetheriaUI.pageSlice("codex",entries,40).items:entries).map(([n,k])=>{
      const base=n.replace("★","").replace(/王$/,"");
      const tp=temperByName[base]?`（${TEMPER_LABEL[temperByName[base]]}）`:"";
      return `${n}${tp}：${k} 隻${k>=3?" ✅ 血條顯示":"（3 隻解鎖血條）"}`;}).join("<br>")
      +(window.AetheriaUI?AetheriaUI.pageSlice("codex",entries,40).moreHtml:"")
    :"擊殺怪物累積圖鑑。⚠紅名為主動攻擊怪，🌿被動、🐾膽小受傷會逃跑。";
  if(open==="social")$("party").innerHTML = allies.length ? allies.map(a=>
    `${a.icon} ${a.name}（${a.role==="healer"?"治療":a.role==="tank"?"前排":"輸出"}）HP ${Math.floor(a.hp)}/${a.max}`).join("<br>") +
    `<br>組隊經驗加成 +${S.party.length*10}%`
    : "尚未組隊。招募 NPC 夥伴一起打怪/攻城，補師會自動治療你。";
  if(open==="social")$("guild").innerHTML = S.guild ?
    `【${S.guild.name}】Lv.${S.guild.level}｜貢獻 ${S.guild.contrib}/${S.guild.level*100}<br>全盟增益 攻擊 +${Math.min(15,S.guild.level*2)}%｜成員 ${S.guild.members.join("、")}`
    : "尚未加入血盟。君主 10 級＋5000 金可創盟（測試版門檻，正式版 20 級＋50000），或直接加入 NPC 血盟。";
  if(open==="social")$("siege").innerHTML = siege ?
    `攻城進行中：${siege.phase==="tower"?"摧毀守護塔":siege.phase==="crown"?"拾取冠冕":"守住冠冕"}`
    : `目前城主：【${S.castleOwner}】｜你的攻城勝場 ${S.siegeWins}<br>流程：摧毀守護塔→拾取冠冕→守住 60 秒（測試版）。需先有血盟，建議組隊＋15 級。`;
  const today=new Date().toDateString();
  if(open==="quest")$("dungeon").innerHTML=dungeonRun?`${DUNGEONS[dungeonRun.kind].icon} ${DUNGEONS[dungeonRun.kind].name}進行中：第 ${dungeonRun.floor} 層，剩餘怪物 ${monsters.length}`
    :`🛕 沉沒神殿：3 層＋BOSS，獎勵 3000金/10鑽/6印章＋藍紫裝（紫 30%）<br>今日 ${S.dungeonDate===today?S.dungeonCount:0}/3，建議 15 級＋組隊<br>`+
     `♨️ 星空溫泉鄉：3 層＋月見溫泉女王，獎勵 8000金/20鑽/12印章＋藍紫裝（紫 55%）＋秘銀x3/龍鱗片x1<br>今日 ${S.onsenDate===today?S.onsenCount:0}/2（與神殿分開），建議 45 級＋組隊`;
  const wbLeft=Math.max(0,Math.ceil((S.worldBossAt-Date.now())/1000));
  if(open==="quest")$("worldboss").innerHTML=monsters.some(m=>m.worldBoss)?"🐲 蒼穹古龍討伐進行中！"
    :wbLeft>0?`下次刷新約 ${Math.floor(wbLeft/60)}:${String(wbLeft%60).padStart(2,"0")}｜討伐次數 ${S.worldBossKills}`
    :`蒼穹古龍可挑戰！討伐成功拍賣分紅＋鑽石｜討伐次數 ${S.worldBossKills}`;
  const cardList=Object.entries(S.cards||{});
  const gList=Object.entries(S.guardians||{});
  if(open==="char")$("collection").innerHTML=
    `怪物卡 ${cardList.length} 種（攻擊 +${Math.min(10,cardList.length*0.5).toFixed(1)}%）${cardList.length?"："+cardList.map(([n,c])=>`${n}x${c}`).join("、"):"（打怪 18% 掉卡）"}<br>`+
    `守護精靈：${gList.length?gList.map(([n,star])=>{const g=GUARDIANS.find(x=>x[0]===n);
      return `<button data-guardian="${n}">${g?g[1]:""}${n} ${"★".repeat(star)}${S.guardianEquipped===n?"（出戰）":""}</button>`;}).join(" "):"尚未擁有，抽取獲得"}<br>`+
    `成就：${ACHIEVEMENTS.map(a=>`${S.achievements.includes(a.id)?"✅":a.test()?"🎁":"⬜"}${a.name}`).join("、")}`;
  if(open==="char")document.querySelectorAll("[data-guardian]").forEach(b=>b.onclick=()=>{
    S.guardianEquipped=b.dataset.guardian; SFX.equip();
    log(`🧚 守護精靈【${S.guardianEquipped}】出戰`); save(); renderPanels(); });
  if(open==="bag"&&!marketListings.length) refreshMarket();
  const hist=S.marketHistory, spark=hist.map(v=>v>=115?"📈":v<=85?"📉":"➡️").join("");
  if(open==="bag")$("market").innerHTML=
    `行情指數 ${hist[hist.length-1]||100} ${spark}<br>`+
    (window.AetheriaUI?AetheriaUI.pageSlice("market",marketListings.map((l,i)=>[l,i]),30).items:marketListings.map((l,i)=>[l,i])).map(([l,i])=>`<span class="r-${l.item.rar}">【${l.item.rarName}】${l.item.icon}${l.item.name}</span>${l.item.kind?"（"+KINDNAME[l.item.kind]+"）":""}${affixText(l.item)} ${l.price}金（${l.seller}） <button data-buy="${i}">購買</button>`).join("<br>")+
    (window.AetheriaUI?AetheriaUI.pageSlice("market",marketListings,30).moreHtml:"")+
    `<br><small>市價賣出選取物品：行情好時賣更賺（抽 5% 稅）</small>`;
  if(open==="bag")document.querySelectorAll("[data-buy]").forEach(b=>b.onclick=()=>{
    const l=marketListings[+b.dataset.buy]; if(!l)return;
    if(S.gold<l.price) return log("金幣不足");
    S.gold-=l.price; (l.item.kind?S.lifeInv:S.inv).push(l.item); marketListings.splice(+b.dataset.buy,1);
    ensureWeekly(); S.weeklyMarket++;
    SFX.coin(); log(`📈 交易所買入【${l.item.rarName}】${l.item.name}，-${l.price} 金`);
    save(); renderPanels(); });
  ensureDaily();
  if(open==="quest")$("daily").innerHTML=
    `簽到連續 ${S.signinStreak} 天${S.signinDate===new Date().toDateString()?"（今日已簽）":""}<br>`+
    DAILY.map(d=>`${S.dailyClaimed.includes(d.id)?"✅":d.get()>=d.need?"🎁":"⬜"} ${d.name} ${Math.min(d.get(),d.need)}/${d.need}`).join("<br>");
  ensureWeekly(); ensurePass();
  if(open==="quest")$("weekly").innerHTML=WEEKLY.map(w=>`${S.weeklyClaimed.includes(w.id)?"✅":w.get()>=w.need?"🎁":"⬜"} ${w.name} ${Math.min(w.get(),w.need)}/${w.need}（${rewardText(w.reward)}）`).join("<br>")+
    `<br><small>台灣時間週一 00:00 重置</small>`;
  const tier=passTierOf(), nextExp=tier<PASS_TIERS.length?PASS_TIERS[tier].exp:null;
  if(open==="quest")$("pass").innerHTML=`賽季 ${S.passSeason}｜第 ${tier}/10 階｜經驗 ${S.passExp}${nextExp?`（下一階 ${nextExp}）`:"（已滿階）"}<br>`+
    PASS_TIERS.map((t,i)=>`${S.passClaimed.includes(i+1)?"✅":tier>=i+1?"🎁":"⬜"}${i+1}`).join(" ")+
    `<br><small>擊殺+1、委託+5、副本通關+30、每日領取每項+20、每週領取每項+80；每月 1 日重置</small>`;
  const prevExp=tier>0?PASS_TIERS[tier-1].exp:0;
  if(open==="quest")$("passbar").style.width=(nextExp?Math.min(100,Math.max(0,(S.passExp-prevExp)/(nextExp-prevExp)*100)):100)+"%";
  if(open==="quest")$("passtext").textContent=nextExp?`通行證 ${S.passExp}/${nextExp}`:"通行證已滿階";
  $("btn-auto").textContent="🤖 自動狩獵："+(S.auto?"開":"關");
  $("btn-bgm").textContent=AU.settings.bgm?"🎵 音樂":"🔇 音樂";
  $("btn-sound").textContent=AU.settings.sfx?"🔊 音效":"🔇 音效";
  $("zone").value=String(S.zone); $("cls").value=S.cls;
  if(window.AetheriaUI){ const buffs=[]; // v2.8 buff 圖示列
    const fb=foodBuffOf();
    if(fb)buffs.push({icon:"icon-buff-food",text:fb.name,label:"食物增益",until:fb.until});
    const hb=homeBuffOf();
    if(hb)buffs.push({icon:"icon-buff-home",text:"休息 經驗+"+hb.pct+"%",label:"家園休息增益",until:hb.until});
    if(S.buffKind&&Date.now()<S.buffUntil)
      buffs.push({icon:S.buffKind==="speed"?"icon-buff-speed":"icon-buff-shield",
        text:S.buffKind==="speed"?"疾風步":"防禦增益",label:"技能增益",until:S.buffUntil});
    const pb=petBonusOf();
    if(pb)buffs.push({icon:"icon-buff-pet",text:pb.pet.name+" Lv."+pb.pet.lv,label:"寵物跟隨加成"});
    AetheriaUI.setBuffs(buffs);
    AetheriaUI.setSelf(S.x,S.y,!!(siege||dungeonRun||arenaRun),arenaRun?"🏟️ 競技場":ZONES[S.zone].name,S.zone); }
  if(open==="arena")renderArena();
  if(open==="event")renderEvent();
  if(open==="life")renderLife();
  if(open==="home")renderHome();
  if(open==="pet")renderPets();
  renderSkillbar();
}

function fmtEventLeft(ms){
  if(ms<=0)return "已結束";
  const sec=Math.floor(ms/1000),d=Math.floor(sec/86400),h=Math.floor(sec%86400/3600),
    m=Math.floor(sec%3600/60),ss=sec%60;
  return (d?d+" 天 ":"")+String(h).padStart(2,"0")+":"+String(m).padStart(2,"0")+":"+String(ss).padStart(2,"0"); }
function renderEvent(){
  const el=$("event"); if(!el||!S||!S.event)return;
  const phase=eventPhase(), now=Date.now();
  const phaseText={scheduled:"⏳ 尚未開始",active:"🎆 活動進行中",grace:"🛍️ 兌換寬限期",ended:"活動已結束"}[phase];
  const target=phase==="scheduled"?EVENT_DEF.startAt:phase==="active"?EVENT_DEF.endAt
    :EVENT_DEF.endAt+EVENT_DEF.graceDays*86400000;
  const nyLeft=EVENT_DEF.newYearAt-now, tasks=eventTaskRows();
  const loginReady=phase==="active"&&S.event.loginDate!==taipeiDateStr();
  el.innerHTML=
    `<div class="event-head"><b>🎆 ${EVENT_DEF.name}</b><span>${phaseText}</span></div>`+
    `<div>✨ 星火幣 <b>${S.event.coins}</b>（累計獲得 ${S.event.totalEarned}）｜🎆 煙火 ${S.event.fireworks} 發</div>`+
    `<div class="event-countdown">${phase==="scheduled"?"距開始":phase==="active"?"距結束":"兌換剩餘"} ${fmtEventLeft(target-now)}`+
    (phase==="active"&&nyLeft>0?`<br>🎇 距跨年 0:00 煙火＋禮包 ${fmtEventLeft(nyLeft)}`:"")+
    `<br><small>2026-12-30 00:00 ~ 2027-01-03 23:59（台灣時間）；結束後兌換寬限 7 天。單機版以本機時間判定。</small></div>`+
    (loginReady?`<button data-event-action="login">🎁 領取今日登入禮包（+${EVENT_DEF.loginReward.coins} 星火幣、+${EVENT_DEF.loginReward.gold} 金）</button>`:"")+
    `<h3>活動任務</h3>`+
    tasks.map(t=>`${t.claimed?"✅":t.ready?"🎁":"⬜"} ${t.name} ${t.progress}/${t.need}（+${t.coins} 星火幣）`).join("<br>")+
    `<br><button data-event-action="claim" ${tasks.some(t=>t.ready)?"":"disabled"}>領取活動任務獎勵</button>`+
    `<h3>兌換商店</h3><div class="event-shop">`+
    EVENT_SHOP.map(item=>{ const owned=item.unique&&S.event.exchanged.includes(item.id);
      return `<button data-event-exchange="${item.id}" ${owned||S.event.coins<item.cost||!(phase==="active"||phase==="grace")?"disabled":""}>`+
      `${item.icon} ${item.name}<small>${item.desc}｜${item.cost} 星火幣${owned?"｜已兌換":""}</small></button>`; }).join("")+
    `</div><button data-event-action="firework" ${S.event.fireworks>0&&(phase==="active"||phase==="grace")?"":"disabled"}>🎆 施放煙火（剩 ${S.event.fireworks} 發）</button>`;
  el.querySelectorAll("[data-event-action]").forEach(btn=>btn.onclick=()=>{
    const act=btn.dataset.eventAction;
    if(act==="login"){
      if(!eventActive()||S.event.loginDate===taipeiDateStr())return log("今日登入禮包已領取或活動未進行");
      S.event.loginDate=taipeiDateStr(); grantEventCoins(EVENT_DEF.loginReward.coins);
      S.gold+=EVENT_DEF.loginReward.gold;
      log(`🎁 活動登入禮包：+${EVENT_DEF.loginReward.coins} 星火幣、+${EVENT_DEF.loginReward.gold} 金`);
    } else if(act==="claim"){
      const rows=eventTaskRows().filter(t=>t.ready);
      if(!rows.length)return log("目前沒有可領取的活動任務獎勵");
      let coins=0;
      for(const t of rows){ (t.scope==="daily"?S.event.dailyClaimed:S.event.claimed).push(t.id); coins+=t.coins; }
      grantEventCoins(coins); log(`🎆 活動任務獎勵：+${coins} 星火幣（持有 ${S.event.coins}）`);
    } else if(act==="firework"){
      if(!(S.event.fireworks>0))return log("沒有煙火，先用星火幣兌換");
      S.event.fireworks--;
      const cols=["#f4c95d","#ff9eb5","#7fc8e8","#a5dd82","#c4b0e8","#e86a5e"];
      for(let i=0;i<5;i++)burst(S.x+(Math.random()*360-180),S.y-150+(Math.random()*120-60),cols[i%cols.length],30);
      log(`🎆 煙火綻放！（剩 ${S.event.fireworks} 發）`);
    }
    SFX.levelup(); save(); renderPanels();
  });
  el.querySelectorAll("[data-event-exchange]").forEach(btn=>btn.onclick=()=>{
    const item=EVENT_SHOP.find(x=>x.id===btn.dataset.eventExchange);
    if(!item||!confirm(`確定用 ${item.cost} 星火幣兌換【${item.name}】？`))return;
    const phase2=eventPhase();
    if(phase2!=="active"&&phase2!=="grace")return log("活動兌換已結束");
    if(item.unique&&S.event.exchanged.includes(item.id))return log("限定品已兌換過");
    if(S.event.coins<item.cost)return log(`星火幣不足，需 ${item.cost}（持有 ${S.event.coins}）`);
    S.event.coins-=item.cost;
    if(item.unique)S.event.exchanged.push(item.id);
    let text="";
    if(item.id==="title"){ S.title="newyear2027"; text="🏷️ 兌換並佩戴限定稱號【跨年星火使者】"; }
    else if(item.id==="palette"){ if(!S.palettes.includes("starlight"))S.palettes.push("starlight");
      S.palette="starlight"; text="🎨 兌換並套用限定色票【跨年星火】"; }
    else if(item.id==="furniture"){ S.home.furniture.push({id:"f"+Date.now(),fid:"newyear-arch",x:null,y:null});
      text="🏮 兌換限定家具【跨年燈籠拱門】，已放入家園倉庫（舒適度 +18）"; }
    else if(item.id==="egg"){ S.petEggs++; text=`🥚 兌換寵物蛋 x1（持有 ${S.petEggs} 顆）`; }
    else if(item.id==="diamond"){ S.diamond+=10; text="💎 兌換鑽石禮包：+10 鑽石"; }
    else if(item.id==="seal"){ S.seal+=10; text="🔖 兌換印章禮包：+10 印章"; }
    else if(item.id==="firework"){ S.event.fireworks+=3; text=`🎆 兌換星火煙火 x3（持有 ${S.event.fireworks} 發）`; }
    log(`${text}（-${item.cost} 星火幣，剩 ${S.event.coins}）`);
    SFX.levelup(); save(); renderPanels();
  });
}
setInterval(()=>{ if(S&&S.event&&window.AetheriaUI&&AetheriaUI.isOpen("event"))renderEvent(); },1000);
function renderLife(){
  const el=$("life"); if(!el)return;
  const near=nearestLifeNode(), inv=S.lifeInv||[];
  const grouped={};
  for(const it of inv){const k=it.kind+":"+it.name;
    grouped[k]=grouped[k]||{it,n:0};grouped[k].n++;}
  const fb=foodBuffOf();
  el.innerHTML=
    Object.entries(LIFE_SKILLS).map(([id,sk])=>{const v=S.life[id];
      return `${sk.icon}${sk.name} <b>Lv.${v.lv}</b>${v.lv>=LIFE_MAX_LV?"（滿級）":`（${v.exp}/${lifeExpNeed(v.lv)}）`}`;}).join("｜")+"<br>"+
    (fb?`${fb.icon}【${fb.name}】增益剩 ${Math.floor((fb.until-Date.now())/60000)}:${String(Math.floor((fb.until-Date.now())/1000)%60).padStart(2,"0")}<br>`:"")+
    `<button id="btn-life-act">${fishing?"❗ 收竿！":near?(near.kind==="fish"?"🎣 在此釣魚":`${NODE_ICON[near.kind]} 在此採集${nodeReadyIn(near)?`（刷新 ${nodeReadyIn(near)} 秒）`:""}`):"🎣🌿 走近節點操作"}</button>`+
    `<br><small>各地圖有 🎣釣魚點（等 ❗ 出現瞬間收竿）與 🌿花草/⛏️礦石/🪵木材採集點（45 秒刷新）；產出可賣商人、上交易所（模擬市場市價賣）或烹飪。手機走近節點右下會出現浮動按鈕。</small><br>`+
    `<b>生活背包</b>（${inv.length} 件）：`+
    (inv.length?Object.values(grouped).map(({it,n})=>
      `<span class="r-${it.rar}">${it.icon}${it.name}</span>x${n}（約${it.price}金）`+
      (it.kind==="food"?` <button data-eat="${it.id}">食用</button>`:"")+
      ` <button data-lifesell="${it.id}">賣出1</button>`).join("<br>")
      :"（空）去釣魚採集吧")+
    `<br><b>烹飪配方</b>（失敗耗食材，成功率隨等級提升）：<br>`+
    RECIPES.map(r=>`${r.icon}【${r.name}】${r.desc}<br>`+
      `<small>需 ${r.needs.map(n=>`${KINDNAME[n.kind]}${n.minTier?`(${ZONES[n.minTier].name}階+)`:""} ${recipeEligible(n).length}/${n.n}`).join("＋")}`+
      `｜成功率 ${Math.round(cookRate(S.life.cook.lv,r)*100)}%｜售價約 ${r.price} 金</small> `+
      (S.life.cook.lv>=r.cookLv?`<button data-cook="${r.id}">烹飪</button>`
        :`<button disabled>🔒烹飪 Lv.${r.cookLv} 解鎖</button>`)).join("<br>");
  $("btn-life-act").onclick=lifeAction;
  document.querySelectorAll("[data-cook]").forEach(b=>b.onclick=()=>
    cookRecipe(RECIPES.find(r=>r.id===b.dataset.cook)));
  document.querySelectorAll("[data-eat]").forEach(b=>b.onclick=()=>eatFood(b.dataset.eat));
  document.querySelectorAll("[data-lifesell]").forEach(b=>b.onclick=()=>{
    const idx=S.lifeInv.findIndex(i=>i.id===b.dataset.lifesell); if(idx<0)return;
    const [it]=S.lifeInv.splice(idx,1); S.gold+=it.price; SFX.coin();
    log(`💰 賣出【${it.rarName}】${it.icon}${it.name}，+${it.price} 金`); save(); renderPanels(); });
  updateLifeFab();
}
function fmtLeft(sec){ if(sec<=0)return"可收成";
  if(sec<3600)return Math.ceil(sec/60)+" 分鐘";
  return Math.floor(sec/3600)+" 小時 "+Math.ceil(sec%3600/60)+" 分"; }
function drawHomeCanvas(){
  const cvh=$("home-canvas"); if(!cvh)return;
  const view=homeVisit||{furniture:S.home.furniture,garden:gardenView(),
    pet:activePetOf()};
  Art.drawHome(cvh.getContext("2d"),cvh.width,cvh.height,view,Date.now(),
    {quality:window.AetheriaUI?AetheriaUI.settings.effects:"high"});
}
setInterval(()=>{ if(window.AetheriaUI&&AetheriaUI.isOpen("home"))drawHomeCanvas(); },700);
function renderHome(){
  const el=$("home"); if(!el)return;
  const comfort=comfortOf(), lv=homeLevelOf(comfort);
  const owned=S.home.furniture, sel=owned.find(f=>f.id===homeSelFurn);
  const today=new Date().toDateString();
  el.innerHTML=
    `<canvas id="home-canvas" width="640" height="400" style="width:100%;height:auto;border-radius:10px;touch-action:manipulation"></canvas>`+
    (homeVisit?(()=>{ const st=S.npcHomeState[homeVisit.owner]||{likes:0,messages:[],likedDate:""};
      return `<br>👀 參觀【${homeVisit.owner}】的家園 Lv.${homeVisit.homeLevel}（舒適度 ${homeVisit.comfort}）❤️ ${homeVisit.likes+st.likes}`+
      (homeVisit.pet?`｜${homeVisit.pet.name} Lv.${homeVisit.pet.lv} 在庭院散步`:"")+
      ` <button id="btn-home-back">回我的家園</button>`+
      `<br><input id="home-msg" placeholder="留言給屋主（60字）" size="18" value="${homeMsgText.replace(/"/g,"&quot;")}">`+
      `<button id="btn-home-msg">留言</button><button id="btn-home-like">❤️ 點讚</button>`+
      `<br><b>留言板</b>：`+(st.messages.length
        ?st.messages.slice().reverse().map(m=>`<br>你：「${m}」`).join(""):"（還沒有留言）"); })()
    :`<br>🏡 我的家園 <b>Lv.${lv}</b>｜舒適度 <b>${comfort}</b>${HOME_LEVELS[lv]?`（下一級 ${HOME_LEVELS[lv]}）`:"（滿級）"}｜❤️ ${S.home.likes}`+
      `<br><button id="btn-home-rest" ${S.home.restDate===today?"disabled":""}>🛏️ 在家休息（每日一次：全回復＋經驗 +${restBuffPct(comfort)}% 60分）${S.home.restDate===today?"（今日已休息）":""}</button>`+
      (homeBuffOf()?`<br>🏡 休息增益：經驗 +${S.homeBuff.pct}%，剩 ${Math.ceil((S.homeBuff.until-Date.now())/60000)} 分鐘`:"")+
      `<br><small>擺放：先點下方家具，再點場景庭院格子放置/移動；已擺放的舒適度才計入。</small><br>`+
      `<b>我的家具</b>（${owned.length}）：`+(owned.length?owned.map(f=>{const c=FURNITURE.find(x=>x.id===f.fid);
        return `<button data-furn="${f.id}" class="${f.id===homeSelFurn?"on":""}">${c.icon}${c.name}${f.x!=null?"（已擺）":""}</button>`;}).join("")
        :"（空）先買家具吧")+
      (sel?(()=>{const c=FURNITURE.find(x=>x.id===sel.fid);
        return `<br>已選【${c.icon}${c.name}】舒適度 +${c.comfort}，點場景格子擺放`+
        (sel.x!=null?` <button id="btn-furn-unplace">收回倉庫</button>`:"");})():"")+
      `<br><b>家具商店</b>：<br>`+FURNITURE.map(c=>
        `<button data-buyfurn="${c.id}" ${c.event?"disabled":""}>${c.icon}${c.name} ${c.event?"活動限定":c.price+"金"}（舒適+${c.comfort}）</button>`).join("")+
      `<br><b>庭院花圃</b>（離線也成長，澆水剩餘時間 -30%）：<br>`+
      gardenView().map(g=>`格${g.plot+1}：`+(g.seedId
        ?`${g.icon}${g.name} ${g.ready?"<b>可收成！</b>":"剩 "+fmtLeft(g.leftSec)}${g.watered?"💧":""}`+
          (g.ready?` <button data-harvest="${g.plot}">收成</button>`
            :g.watered?"":` <button data-water="${g.plot}">澆水</button>`)
        :SEEDS.filter(sd=>S.seeds[sd.id]>0).map(sd=>
            `<button data-plant="${g.plot}:${sd.id}">種${sd.icon}${sd.name}(x${S.seeds[sd.id]})</button>`).join("")
          ||"（先買種子）")).join("<br>")+
      `<br><b>種子商人</b>：<br>`+SEEDS.map(sd=>
        `<button data-buyseed="${sd.id}">${sd.icon}${sd.name}種子 ${sd.seedPrice}金（${sd.growMins}分→約${sd.sellPrice}金）x${S.seeds[sd.id]||0}</button>`).join("")+
      `<br><b>拜訪鄰居</b>：`+NPC_HOMES.map(h=>
        `<button data-visithome="${h.owner}">${h.owner} Lv.${h.homeLevel}</button>`).join("")+
      `<br><small>單機版拜訪 NPC 夥伴家園；多人版可拜訪真玩家、留言點讚。</small>`);
  drawHomeCanvas();
  const cvh=$("home-canvas");
  if(cvh)cvh.onclick=e=>{
    if(homeVisit)return log("參觀模式唯讀，回自己家園才能擺放");
    if(!homeSelFurn)return log("先點選下方一件家具，再點格子擺放");
    const r=cvh.getBoundingClientRect();
    const cell=Art.homeCellAt((e.clientX-r.left)*cvh.width/r.width,
      (e.clientY-r.top)*cvh.height/r.height,cvh.width,cvh.height);
    if(!cell)return log("點庭院地板格子擺放");
    const item=S.home.furniture.find(f=>f.id===homeSelFurn);
    if(S.home.furniture.some(f=>f!==item&&f.x===cell.x&&f.y===cell.y))
      return log("這格已有家具，先收回或換一格");
    item.x=cell.x; item.y=cell.y;
    const c=FURNITURE.find(x=>x.id===item.fid);
    log(`🏡 擺放【${c.icon}${c.name}】，家園舒適度 ${comfortOf()}（Lv.${homeLevelOf(comfortOf())}）`);
    SFX.equip(); save(); renderPanels();
  };
  document.querySelectorAll("[data-furn]").forEach(b=>b.onclick=()=>{
    homeSelFurn=homeSelFurn===b.dataset.furn?null:b.dataset.furn; renderHome(); });
  document.querySelectorAll("[data-buyfurn]").forEach(b=>b.onclick=()=>{
    const c=FURNITURE.find(x=>x.id===b.dataset.buyfurn);
    if(S.home.furniture.length>=60)return log("家具持有上限 60 件");
    if(S.gold<c.price)return log(`金幣不足，【${c.name}】需 ${c.price} 金`);
    S.gold-=c.price;
    S.home.furniture.push({id:Math.random().toString(36).slice(2,10),fid:c.id,x:null,y:null});
    log(`🛋️ 購買【${c.icon}${c.name}】（舒適度 +${c.comfort}）`); SFX.coin(); save(); renderPanels(); });
  const un=$("btn-furn-unplace");
  if(un)un.onclick=()=>{ const item=S.home.furniture.find(f=>f.id===homeSelFurn);
    if(item){item.x=item.y=null; log("🏡 家具已收回倉庫"); save(); renderPanels();} };
  const rest=$("btn-home-rest");
  if(rest)rest.onclick=()=>{
    if(S.home.restDate===today)return log("今日已在家園休息過");
    S.home.restDate=today; S.hp=maxHp(); S.mp=maxMp();
    const pct=restBuffPct(comfortOf());
    S.homeBuff={pct,until:Date.now()+60*60000};
    log(`🏡 在家園休息：HP/MP 全回復，經驗 +${pct}%（60 分鐘）`);
    AU.SFX.quest(); save(); renderPanels(); };
  document.querySelectorAll("[data-buyseed]").forEach(b=>b.onclick=()=>{
    const sd=SEEDS.find(x=>x.id===b.dataset.buyseed);
    if(S.gold<sd.seedPrice)return log(`金幣不足，種子需 ${sd.seedPrice} 金`);
    S.gold-=sd.seedPrice; S.seeds[sd.id]=(S.seeds[sd.id]||0)+1;
    log(`🌱 購買【${sd.icon}${sd.name}種子】x1`); SFX.coin(); save(); renderPanels(); });
  document.querySelectorAll("[data-plant]").forEach(b=>b.onclick=()=>{
    const [plot,seedId]=b.dataset.plant.split(":");
    const sd=SEEDS.find(x=>x.id===seedId);
    if(S.home.garden[+plot].seedId)return log("這格花圃已種了東西");
    if(!(S.seeds[sd.id]>0))return log(`沒有【${sd.name}種子】`);
    S.seeds[sd.id]--;
    const now=Date.now();
    S.home.garden[+plot]={seedId:sd.id,plantedAt:now,readyAt:now+sd.growMins*60000,watered:false};
    log(`🌱 種下【${sd.icon}${sd.name}】，約 ${sd.growMins} 分鐘後收成（離線也會成長）`);
    save(); renderPanels(); });
  document.querySelectorAll("[data-water]").forEach(b=>b.onclick=()=>{
    const g=S.home.garden[+b.dataset.water];
    if(!g.seedId||g.watered||Date.now()>=g.readyAt)return;
    g.watered=true; g.readyAt=Date.now()+Math.floor((g.readyAt-Date.now())*0.7);
    log(`💧 澆水完成，成長加速（剩約 ${Math.ceil((g.readyAt-Date.now())/60000)} 分鐘）`);
    save(); renderPanels(); });
  document.querySelectorAll("[data-harvest]").forEach(b=>b.onclick=()=>{
    const g=S.home.garden[+b.dataset.harvest];
    if(!g.seedId)return;
    if(Date.now()<g.readyAt)return log(`還沒成熟，剩約 ${Math.ceil((g.readyAt-Date.now())/60000)} 分鐘`);
    const sd=SEEDS.find(x=>x.id===g.seedId);
    S.home.garden[+b.dataset.harvest]={seedId:null,plantedAt:0,readyAt:0,watered:false};
    S.lifeInv.push(lifeItem("herb",sd.name,sd.icon,sd.sellPrice,sd.tier,
      sd.tier>=2?"blue":sd.tier>=1?"green":"white"));
    log(`🧺 收成【${sd.icon}${sd.name}】（約 ${sd.sellPrice} 金，可賣商人/當烹飪香草食材）`);
    SFX.coin(); save(); renderPanels(); });
  document.querySelectorAll("[data-visithome]").forEach(b=>b.onclick=()=>{
    homeVisit=NPC_HOMES.find(h=>h.owner===b.dataset.visithome); addEventProgress("visit"); save(); renderHome(); renderEvent(); });
  const back=$("btn-home-back");
  if(back)back.onclick=()=>{homeVisit=null;renderHome();};
  const msg=$("home-msg");
  if(msg)msg.oninput=()=>{homeMsgText=msg.value;};
  const mb=$("btn-home-msg");
  if(mb)mb.onclick=()=>{
    const text=homeMsgText.trim().slice(0,60);
    if(!text)return log("留言不可空白");
    const st=S.npcHomeState[homeVisit.owner]||(S.npcHomeState[homeVisit.owner]={likes:0,messages:[],likedDate:""});
    st.messages.push(text); homeMsgText="";
    log(`🏡 在【${homeVisit.owner}】家園留言：「${text}」`); save(); renderHome(); };
  const lk=$("btn-home-like");
  if(lk)lk.onclick=()=>{
    const st=S.npcHomeState[homeVisit.owner]||(S.npcHomeState[homeVisit.owner]={likes:0,messages:[],likedDate:""});
    if(st.likedDate===today)return log("今天已給這個家園點過讚");
    st.likedDate=today; st.likes++;
    log(`❤️ 已給【${homeVisit.owner}】的家園點讚`); save(); renderHome(); };
}
function renderPets(){
  const el=$("pet"); if(!el)return;
  const foods=(S.lifeInv||[]).filter(i=>i.kind==="fish"||i.kind==="food");
  el.innerHTML=
    `🥚 寵物蛋 x${S.petEggs} <button id="btn-pet-egg">買蛋（${PET_EGG_PRICE}金）</button>`+
    `<button id="btn-pet-hatch" ${S.petEggs?"":"disabled"}>孵化</button>`+
    `<br><small>打怪 2%（BOSS 10%）掉寵物蛋；同時出戰 1 隻跟隨，加成克制上限攻擊 +5%。</small><br>`+
    PET_SPECIES.map(sp=>`${sp.icon}${sp.name}：${sp.desc} +${petBonusPct(sp.id,1)}%→+${petBonusPct(sp.id,PET_MAX_LV)}%`).join("｜")+"<br>"+
    (S.pets.length?S.pets.map(p=>{const sp=PET_SPECIES.find(x=>x.id===p.kind);
      return `<div>${sp.icon}<b>${p.name}</b>（${sp.name}）Lv.${p.lv}`+
      `${p.lv>=PET_MAX_LV?"（滿級）":`（${p.exp}/${petExpNeed(p.lv)}）`}｜親密度 ${p.intimacy}`+
      `｜${sp.desc} +${petBonusPct(p.kind,p.lv)}%`+
      (S.petActive===p.id?" <b>出戰中</b>":` <button data-petactive="${p.id}">出戰</button>`)+
      `<br><input data-petname="${p.id}" placeholder="新名字" size="8" value="${(petRename[p.id]||"").replace(/"/g,"&quot;")}">`+
      `<button data-petrename="${p.id}">改名</button>`+
      (foods.length?` 餵食：`+[...new Map(foods.map(f=>[f.name,f])).values()]
        .map(f=>`<button data-petfeed="${p.id}:${f.id}">${f.icon}${f.name}</button>`).join("")
        :"（生活背包沒有魚/食物可餵）")+"</div>";}).join("")
      :"（還沒有寵物，買顆蛋孵化吧）")+
    (S.petActive?`<br><button id="btn-pet-rest">讓寵物休息</button>`:"");
  $("btn-pet-egg").onclick=()=>{
    if(S.gold<PET_EGG_PRICE)return log(`金幣不足，寵物蛋需 ${PET_EGG_PRICE} 金`);
    S.gold-=PET_EGG_PRICE; S.petEggs++;
    log(`🥚 購買寵物蛋 x1（持有 ${S.petEggs} 顆）`); SFX.coin(); save(); renderPanels(); };
  $("btn-pet-hatch").onclick=()=>{
    if(!(S.petEggs>0))return log("沒有寵物蛋");
    if(S.pets.length>=12)return log("寵物收藏上限 12 隻");
    S.petEggs--;
    const total=PET_SPECIES.reduce((a,x)=>a+x.weight,0);
    let r=Math.random()*total, sp=PET_SPECIES[0];
    for(const x of PET_SPECIES){ if(r<x.weight){sp=x;break;} r-=x.weight; }
    const pet={id:Math.random().toString(36).slice(2,10),kind:sp.id,name:sp.name,lv:1,exp:0,intimacy:0};
    S.pets.push(pet); if(!S.petActive)S.petActive=pet.id;
    log(`🐣 孵化出【${sp.icon}${sp.name}】！${sp.desc}（出戰後生效，可改名）`);
    SFX.rare(); save(); renderPanels(); };
  const rest=$("btn-pet-rest");
  if(rest)rest.onclick=()=>{S.petActive=null;log("🐾 寵物已休息（加成暫停）");save();renderPanels();};
  document.querySelectorAll("[data-petactive]").forEach(b=>b.onclick=()=>{
    S.petActive=b.dataset.petactive;
    const p=activePetOf(), sp=PET_SPECIES.find(x=>x.id===p.kind);
    log(`${sp.icon} 【${p.name}】出戰跟隨（${sp.desc} +${petBonusPct(p.kind,p.lv)}%）`);
    save(); renderPanels(); });
  document.querySelectorAll("[data-petname]").forEach(inp=>
    inp.oninput=()=>{petRename[inp.dataset.petname]=inp.value;});
  document.querySelectorAll("[data-petrename]").forEach(b=>b.onclick=()=>{
    const p=S.pets.find(x=>x.id===b.dataset.petrename);
    const name=(petRename[p.id]||"").trim();
    if(!/^[A-Za-z0-9_\u4e00-\u9fff]{1,8}$/.test(name))return log("寵物名 1-8 字（中英數）");
    p.name=name; log(`🐾 寵物改名為【${name}】`); save(); renderPanels(); });
  document.querySelectorAll("[data-petfeed]").forEach(b=>b.onclick=()=>{
    const [petId,itemId]=b.dataset.petfeed.split(":");
    const pet=S.pets.find(x=>x.id===petId);
    const idx=S.lifeInv.findIndex(i=>i.id===itemId&&(i.kind==="fish"||i.kind==="food"));
    if(!pet||idx<0)return;
    const [food]=S.lifeInv.splice(idx,1);
    const gain=food.kind==="food"?30:12+(food.tier|0)*6+(food.rar==="purple"?20:food.rar==="blue"?8:0);
    pet.intimacy+=food.kind==="food"?3:1;
    let lvText="";
    if(pet.lv<PET_MAX_LV){ pet.exp+=gain;
      while(pet.lv<PET_MAX_LV&&pet.exp>=petExpNeed(pet.lv)){
        pet.exp-=petExpNeed(pet.lv); pet.lv++;
        lvText=`，升級 Lv.${pet.lv}！加成提升至 ${petBonusPct(pet.kind,pet.lv)}%`; }
      if(pet.lv>=PET_MAX_LV)pet.exp=0; }
    const sp=PET_SPECIES.find(x=>x.id===pet.kind);
    log(`${sp.icon} 餵【${pet.name}】吃${food.icon}${food.name}，經驗 +${gain}、親密度 ${pet.intimacy}${lvText}`);
    save(); renderPanels(); });
}
let trackCheckAt=0;
function loop(now){ const dt=Math.min(0.05,(now-last)/1000)*Feel.timeScale(); last=now;
  if(now>trackCheckAt){ trackCheckAt=now+1500; syncTrack(); }
  try{ update(dt); draw(); }
  catch(e){ // 繪圖出錯時保底：至少畫出地圖底色與角色位置，不讓畫面全空
    ctx.fillStyle="#2c4423"; ctx.fillRect(0,0,960,600);
    ctx.font="40px serif"; ctx.textAlign="center";
    for(const m of monsters){const sp=Iso.project(m.x,m.y,cam);ctx.fillText(m.icon||"👹",sp.x,sp.y);}
    {const sp=Iso.project(S.x,S.y,cam);ctx.fillText("⚔️",sp.x,sp.y);}
    ctx.fillStyle="#fff"; ctx.font="14px sans-serif";
    ctx.fillText("簡易顯示模式（瀏覽器相容）",480,28);
  }
  requestAnimationFrame(loop); }

cv.addEventListener("pointerdown",e=>{
  const r=cv.getBoundingClientRect(), sx=(e.clientX-r.left)*960/r.width, sy=(e.clientY-r.top)*600/r.height;
  if(arenaRun&&arenaRun.opp){ const op=Iso.project(arenaRun.opp.x,arenaRun.opp.y,cam);
    if(Math.hypot(op.x-sx,(op.y-26)-sy)<56){S.tx=S.x;S.ty=S.y;arenaAttack();return;} }
  const m=monsters.find(m=>{const p=Iso.project(m.x,m.y,cam);
    return Math.hypot(p.x-sx,(p.y-26)-sy)<50;});
  if(m){ S.target=m; log(`🎯 鎖定 ${m.name}`); }
  else { const w=Iso.unproject(sx,sy,cam); S.target=null;
    { const cl=Iso.clampWorld(w.x,w.y,!!(siege||dungeonRun||arenaRun)); S.tx=cl.x; S.ty=cl.y; } }
});
document.addEventListener("aetheria:mapgo",e=>{ // v2.8 大地圖點擊自動走路
  const cl=Iso.clampWorld(e.detail.x,e.detail.y,!!(siege||dungeonRun||arenaRun));
  S.target=null; S.tx=cl.x; S.ty=cl.y;
  if(!siege&&!dungeonRun){ const rg=Iso.regionAt(cl.x,cl.y);
    log(`🧭 自動前往${rg.icon}${rg.name}（手動移動可取消）`); } });
$("minimap").addEventListener("pointerdown",e=>{ // 點擊小地圖自動走路（直線移動）
  const r=e.currentTarget.getBoundingClientRect();
  const w=Iso.minimapToWorld((e.clientX-r.left)*160/r.width,(e.clientY-r.top)*100/r.height,
    !!(siege||dungeonRun||arenaRun));
  S.target=null; S.tx=w.x; S.ty=w.y;
  if(!siege&&!dungeonRun){ const rg=Iso.regionAt(w.x,w.y);
    log(`🧭 自動前往${rg.icon}${rg.name}（手動移動可取消）`); } });
addEventListener("keydown",e=>{
  if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||"")) return;
  const k=e.key.toLowerCase(); keys[k]=true;
  if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(k)) e.preventDefault();
  if(k>="1"&&k<="4") cast(+k-1);
  if(k==="e") potion(); if(k==="t") teleport();
  if(k===" "){ if(arenaRun)arenaAttack(); else { const m=nearest(); if(m)S.target=m; } }
});
addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);
// 虛擬搖桿
const joy=$("joy"),knob=$("joy-knob"); let joyId=null;
joy.addEventListener("pointerdown",e=>{joyId=e.pointerId;joy.setPointerCapture(e.pointerId);moveJoy(e);});
joy.addEventListener("pointermove",e=>{if(e.pointerId===joyId)moveJoy(e);});
const endJoy=e=>{if(e.pointerId===joyId){joyId=null;joyVec={dx:0,dy:0};knob.style.transform="translate(-50%,-50%)";}};
joy.addEventListener("pointerup",endJoy); joy.addEventListener("pointercancel",endJoy);
function moveJoy(e){ const r=joy.getBoundingClientRect();
  let dx=(e.clientX-(r.left+r.width/2))/(r.width/2), dy=(e.clientY-(r.top+r.height/2))/(r.height/2);
  const n=Math.hypot(dx,dy); if(n>1){dx/=n;dy/=n;} joyVec={dx,dy};
  knob.style.transform=`translate(calc(-50% + ${dx*32}px),calc(-50% + ${dy*32}px))`; }

$("btn-auto").onclick=()=>{S.auto=!S.auto; log("🤖 自動狩獵"+(S.auto?"開啟（效率約手動 70%）":"關閉")); renderPanels();};
$("btn-potion").onclick=potion; $("btn-teleport").onclick=teleport;
$("btn-bgm").onclick=()=>{AU.setBgm(!AU.settings.bgm); renderPanels();};
$("btn-sound").onclick=()=>{AU.setSfx(!AU.settings.sfx); renderPanels();};
document.addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(b&&!["btn-bgm","btn-sound"].includes(b.id))AU.SFX.click();});
$("zone").innerHTML=ZONES.map((z,i)=>`<option value="${i}">${z.name}（${z.lv}）</option>`).join("");
$("zone").onchange=e=>{ if(arenaRun){log("🏟️ 競技場中不能切換地圖");e.target.value=String(S.zone);return;}
  S.zone=+e.target.value; S.target=null; S.x=S.tx=Iso.SAFE.x; S.y=S.ty=Iso.SAFE.y; cam=null; spawn(); syncTrack();
  if(window.AetheriaUI)AetheriaUI.showLoading(ZONES[S.zone].id,"🗺️ "+ZONES[S.zone].name); // v8.63
  const z=ZONES[S.zone];
  log(`🗺️ 前往 ${z.name}（${z.lv}）${S.level<z.rec?" ⚠️ 等級低於建議，先練等或帶滿藥水":""}`);
  renderPanels(); };
$("btn-new").onclick=()=>{ if(arenaRun)return log("競技場中不能建立新角色");
  S=fresh($("cls").value); selectedInv=-1; spawn(); save(); renderPanels();
  log("✨ 新角色建立："+CLASSES[S.cls].name+"，先跟主線任務走。"); };
$("btn-mainclaim").onclick=()=>{
  const mq=MAINQUESTS[S.mainIdx]; if(!mq){ log("主線已全部完成"); return; }
  if(mainQuestProgress(mq)<mq.need){ log(`📜 主線「${mq.name}」尚未完成`); return; }
  const r=mq.reward;
  if(r.gold)S.gold+=r.gold; if(r.diamond)S.diamond+=r.diamond;
  if(r.seal)S.seal+=r.seal; if(r.potions)S.potions+=r.potions;
  log(`📜 主線「${mq.name}」完成！獎勵已發放`); AU.SFX.quest(); S.mainIdx++; save(); renderPanels(); };
$("btn-claim").onclick=()=>{
  if(S.questKills<S.questNeed){ log("📋 委託尚未完成"); return; }
  S.gold+=200*S.questTier; S.seal+=S.questTier; if(S.questTier>=3)S.diamond+=2;
  S.commissionsDone++; ensureDaily(); S.dailyCommissions++; ensureWeekly(); S.weeklyCommissions++; grantPassExp(5);
  log(`📋 委託完成！+${200*S.questTier} 金、+${S.questTier} 印章（印章先別急著換刻印箱）`);
  S.questKills=0; S.questTier=Math.min(7,S.questTier+1); /* 高階委託至 7 階 */ S.questNeed=10*S.questTier; save(); renderPanels(); };
$("btn-equip").onclick=()=>{
  const it=S.inv[selectedInv]; if(!it){ log("先點選背包物品"); return; }
  const slot=it.slot||"weapon";
  S.inv.splice(selectedInv,1);
  if(S.equipped[slot]) S.inv.push(S.equipped[slot]);
  S.equipped[slot]=it; if(slot==="weapon")S.weaponPlus=0;
  selectedInv=-1; SFX.equip(); log(`🛡️ 穿上【${it.rarName}】${it.name}，攻擊 ${atk()}、防禦 ${def()}`);
  save(); renderPanels(); };
$("btn-sellone").onclick=()=>{
  const it=S.inv[selectedInv]; if(!it){ log("先點選背包物品"); return; }
  S.inv.splice(selectedInv,1); S.gold+=it.price; selectedInv=-1; SFX.coin();
  log(`💰 賣出【${it.rarName}】${it.name}，+${it.price} 金`); save(); renderPanels(); };
$("btn-disone").onclick=()=>{
  const it=S.inv[selectedInv]; if(!it){ log("先點選背包物品"); return; }
  const y=DISMANTLE_YIELD[it.rar]||DISMANTLE_YIELD.white;
  let total=0; const parts=[];
  for(const [k,n] of Object.entries(y)){ S.mats[k]=(S.mats[k]||0)+n; total+=n;
    parts.push(`${MATERIALS[k].icon}${MATERIALS[k].name}x${n}`); }
  S.inv.splice(selectedInv,1); S.gold+=total*5; selectedInv=-1;
  log(`♻️ 分解【${it.rarName}】${it.name}，得 ${parts.join("、")}（+${total*5} 金）`); save(); renderPanels(); };
$("btn-enhance").onclick=()=>{
  if(!S.equipped.weapon){ log("🔨 先穿上武器再強化（白裝不建議，綠武再小幅強化）"); return; }
  const cost=100+S.weaponPlus*80;
  if(S.gold<cost){ log(`🔨 金幣不足，強化需 ${cost} 金`); return; }
  S.gold-=cost; ensureWeekly(); S.weeklyEnhance++;
  const rate=S.weaponPlus<6?1:Math.max(0.35,0.9-(S.weaponPlus-6)*0.15);
  if(Math.random()<rate){ S.weaponPlus++; SFX.equip(); log(`🔨 強化成功！武器 +${S.weaponPlus}`); }
  else{ S.weaponPlus=Math.max(6,S.weaponPlus-1); log(`💥 強化失敗，降回 +${S.weaponPlus}（成功率 ${Math.round(rate*100)}%）`); }
  save(); renderPanels(); };
$("btn-sell").onclick=()=>{
  const sell=S.inv.filter(i=>i.rar==="white"||i.rar==="green");
  const sum=sell.reduce((a,i)=>a+i.price,0);
  S.inv=S.inv.filter(i=>!(i.rar==="white"||i.rar==="green")); selectedInv=-1;
  S.gold+=sum; SFX.coin(); log(`💰 賣出 ${sell.length} 件白/綠裝，+${sum} 金`); save(); renderPanels(); };
$("btn-buy-potion").onclick=()=>{ if(S.gold<30)return log("金幣不足");
  S.gold-=30; S.potions++; SFX.coin(); log("🧪 買了 1 瓶藥水"); save(); renderPanels(); };
$("btn-buy-scroll").onclick=()=>{ if(S.gold<20)return log("金幣不足");
  S.gold-=20; S.scrolls++; SFX.coin(); log("🌀 買了 1 張瞬移卷"); save(); renderPanels(); };
$("btn-heal").onclick=()=>{ if(S.gold<50)return log("金幣不足");
  S.gold-=50; S.hp=maxHp(); S.mp=maxMp(); SFX.potion(); log("🏠 休息回復完成"); save(); renderPanels(); };
$("btn-seal").onclick=()=>{ if(S.seal<5)return log("印章不足（完成委託取得）");
  S.seal-=5; const item=makeItem(RARITIES[1]); S.inv.push(item); SFX.rare();
  log(`🔖 刻印箱開啟：【綠】${item.icon}${item.name}（保底綠裝）`); save(); renderPanels(); };

document.querySelectorAll("[data-recruit]").forEach(b=>b.onclick=()=>{
  const id=b.dataset.recruit;
  if(S.party.includes(id)) return log("這位夥伴已在隊伍中");
  if(S.party.length>=3) return log("隊伍已滿（最多 3 位夥伴）");
  S.party.push(id); syncAllies(); SFX.equip();
  log(`👥 ${COMPANIONS[id].name} 加入隊伍！經驗加成 +${S.party.length*10}%`);
  save(); renderPanels(); });
$("btn-party-clear").onclick=()=>{ S.party=[]; allies=[]; log("👥 隊伍解散"); save(); renderPanels(); };
function joinGuild(name){
  S.guild={name, level:3, contrib:0, members:["你","阿嵐","小祈","鐵壁","老陳"]};
  log(`🩸 加入血盟【${name}】，全盟攻擊增益生效`); SFX.levelup(); save(); renderPanels();
}
document.querySelectorAll("[data-join-guild]").forEach(b=>b.onclick=()=>{
  if(S.guild) return log("已在血盟中，先退出再加入"); joinGuild(b.dataset.joinGuild); });
$("btn-guild-create").onclick=()=>{
  const name=$("guildname").value.trim();
  if(S.guild) return log("已在血盟中");
  if(S.cls!=="monarch") return log("🩸 只有君主職業能創立血盟（可先加入 NPC 血盟）");
  if(S.level<10) return log("🩸 創盟需君主 10 級（測試版門檻）");
  if(S.gold<5000) return log("🩸 創盟需 5000 金");
  if(name.length<2) return log("請輸入血盟名稱（至少 2 字）");
  S.gold-=5000;
  S.guild={name, level:1, contrib:0, members:["你（君主）"]};
  log(`🩸 血盟【${name}】創立！招募夥伴、打怪累積貢獻升級`); SFX.levelup(); save(); renderPanels(); };
$("btn-guild-donate").onclick=()=>{
  if(!S.guild) return log("先加入血盟");
  if(S.gold<500) return log("金幣不足");
  S.gold-=500; S.guild.contrib+=50; SFX.coin();
  if(S.guild.contrib>=S.guild.level*100){ S.guild.contrib=0; S.guild.level++;
    log(`🩸 血盟升級！Lv.${S.guild.level}`); }
  else log(`🩸 捐獻成功，貢獻 ${S.guild.contrib}/${S.guild.level*100}`);
  save(); renderPanels(); };
$("btn-guild-claim").onclick=()=>{
  if(!S.guild) return log("先加入血盟");
  const gold=300*S.guild.level; S.gold+=gold; S.seal+=2; SFX.coin();
  log(`🩸 血盟獎勵：+${gold} 金、+2 印章`); save(); renderPanels(); };
$("btn-guild-leave").onclick=()=>{
  if(!S.guild) return log("尚未加入血盟");
  if(siege) return log("攻城中不能退出血盟");
  log(`🩸 退出血盟【${S.guild.name}】`); S.guild=null; save(); renderPanels(); };
$("btn-siege-start").onclick=startSiege;
$("btn-siege-quit").onclick=()=>{ if(siege) endSiege(false,"你主動撤退"); };
$("btn-tax").onclick=()=>{
  if(!S.guild || S.castleOwner!==S.guild.name) return log("🏰 你的血盟不是城主，先打下城邦");
  const hours=Math.floor((Date.now()-S.taxClaimedAt)/3600000);
  const gold=500+hours*200; S.gold+=gold; S.diamond+=2; S.taxClaimedAt=Date.now(); SFX.coin();
  log(`🏰 領取城邦稅收 +${gold} 金、+2 鑽石`); save(); renderPanels(); };

$("btn-dungeon").onclick=()=>startDungeon("temple");
$("btn-onsen").onclick=()=>startDungeon("onsen");
$("btn-dungeon-exit").onclick=()=>exitDungeon("離開副本");
$("btn-wboss").onclick=summonWorldBoss;
$("btn-draw").onclick=()=>{
  if(S.gold<1000) return log("金幣不足（抽取需 1000 金）");
  S.gold-=1000;
  const r=Math.random();
  const pool=r<0.55?GUARDIANS.filter(g=>g[2]==="green"):r<0.85?GUARDIANS.filter(g=>g[2]==="blue")
    :r<0.97?GUARDIANS.filter(g=>g[2]==="purple"):GUARDIANS.filter(g=>g[2]==="red");
  const g=pool[Math.floor(Math.random()*pool.length)];
  if(S.guardians[g[0]]){ S.guardians[g[0]]=Math.min(5,S.guardians[g[0]]+1);
    log(`🧚 重複獲得【${g[0]}】，合成升星 ★${S.guardians[g[0]]}`); }
  else { S.guardians[g[0]]=1; log(`🧚 獲得守護精靈【${g[1]}${g[0]}】（攻擊 +${g[3]}%），點收藏冊出戰`); }
  if(g[2]==="purple"||g[2]==="red")SFX.rare(); else SFX.loot();
  save(); renderPanels(); };
$("btn-achieve").onclick=()=>{
  const ready=ACHIEVEMENTS.filter(a=>a.test()&&!S.achievements.includes(a.id));
  if(!ready.length) return log("目前沒有可領取的成就（🎁 表示可領）");
  for(const a of ready){ S.achievements.push(a.id);
    if(a.reward.gold)S.gold+=a.reward.gold;
    if(a.reward.diamond)S.diamond+=a.reward.diamond;
    if(a.reward.seal)S.seal+=a.reward.seal;
    log(`🏆 成就【${a.name}】獎勵已發放`); }
  SFX.levelup(); save(); renderPanels(); };
$("btn-reroll").onclick=()=>{
  const it=S.inv[selectedInv]||S.equipped.weapon;
  if(it&&it.kind) return log("生活物品沒有詞綴，不能洗練");
  if(!it) return log("先點選背包物品（或穿上武器）再洗練");
  if(it.rar==="white") return log("白裝沒有詞綴，綠裝以上才能洗練");
  if(S.gold<300) return log("金幣不足（洗練需 300 金）");
  S.gold-=300; const rar=RARITIES.find(r=>r[0]===it.rar);
  it.affix=rollAffix(rar); SFX.equip();
  log(`🎲 洗練完成：【${it.rarName}】${it.name}${affixText(it)}`); save(); renderPanels(); };
$("btn-market-refresh").onclick=()=>{ const avg=refreshMarket();
  log(`📈 行情刷新，指數 ${avg}${avg>=115?"（偏高，適合賣出）":avg<=85?"（偏低，適合買入）":""}`);
  save(); renderPanels(); };
$("btn-market-sell").onclick=()=>{
  const it=S.inv[selectedInv]; if(!it) return log("先點選背包物品");
  const idx=S.marketHistory[S.marketHistory.length-1]||100;
  const price=Math.floor(it.price*idx/100*0.95);
  S.inv.splice(selectedInv,1); selectedInv=-1; S.gold+=price; SFX.coin();
  ensureWeekly(); S.weeklyMarket++;
  log(`📈 市價賣出【${it.rarName}】${it.name}，+${price} 金（行情指數 ${idx}，扣 5% 稅）`);
  save(); renderPanels(); };
$("btn-signin").onclick=()=>{
  const today=new Date().toDateString();
  if(S.signinDate===today) return log("今日已簽到");
  const yesterday=new Date(Date.now()-86400000).toDateString();
  S.signinStreak=S.signinDate===yesterday?S.signinStreak+1:1;
  S.signinDate=today;
  const gold=200*S.signinStreak, dia=S.signinStreak%7===0?10:1;
  S.gold+=gold; S.diamond+=dia; SFX.levelup();
  log(`📅 簽到成功！連續 ${S.signinStreak} 天，+${gold} 金、+${dia} 鑽石`);
  save(); renderPanels(); };
$("btn-daily-claim").onclick=()=>{
  ensureDaily();
  const ready=DAILY.filter(d=>d.get()>=d.need&&!S.dailyClaimed.includes(d.id));
  if(!ready.length) return log("目前沒有可領取的每日獎勵（🎁 表示可領）");
  for(const d of ready){ S.dailyClaimed.push(d.id);
    if(d.reward.gold)S.gold+=d.reward.gold;
    if(d.reward.diamond)S.diamond+=d.reward.diamond;
    if(d.reward.seal)S.seal+=d.reward.seal;
    grantPassExp(20);
    log(`📅 每日任務【${d.name}】獎勵已發放（通行證 +20 經驗）`); }
  SFX.levelup(); save(); renderPanels(); };
$("btn-weekly-claim").onclick=()=>{
  ensureWeekly();
  const ready=WEEKLY.filter(w=>w.get()>=w.need&&!S.weeklyClaimed.includes(w.id));
  if(!ready.length) return log("目前沒有可領取的每週獎勵（🎁 表示可領）");
  for(const w of ready){ S.weeklyClaimed.push(w.id); grantReward(w.reward); grantPassExp(80);
    log(`📆 每週任務【${w.name}】獎勵已發放（通行證 +80 經驗）`); }
  SFX.levelup(); save(); renderPanels(); };
$("btn-pass-claim").onclick=()=>{
  ensurePass();
  const tier=passTierOf();
  const ready=PASS_TIERS.map((t,i)=>i+1).filter(n=>n<=tier&&!S.passClaimed.includes(n));
  if(!ready.length) return log("目前沒有可領取的通行證獎勵（🎁 表示可領）");
  for(const n of ready){ S.passClaimed.push(n); grantReward(PASS_TIERS[n-1].reward); }
  log(`🎫 通行證獎勵已發放（第 ${ready.join("、")} 階）`);
  SFX.levelup(); save(); renderPanels(); };
// ===== v0.7 手機分頁導覽＋浮動快捷鍵 =====
(function setupMobile(){
  const groups=[["char",["角色","裝備欄","外觀","收藏冊","怪物圖鑑"]],
    ["bag",["背包","裝備製作","村莊商人","交易所"]],
    ["quest",["節慶","活動","跨年","主線","委託","每日","每週","通行證","副本","世界 BOSS"]],
    ["social",["組隊","血盟","攻城"]],
    ["more",["生活","家園","寵物","紀錄"]]];
  document.querySelectorAll("aside .card").forEach(card=>{
    const h=card.querySelector("h2")?.textContent||"";
    const g=groups.find(([,keys])=>keys.some(k=>h.includes(k)));
    card.dataset.group=g?g[0]:"more";
  });
  document.body.dataset.tab="battle";
  document.querySelectorAll("#tabbar button").forEach(b=>b.onclick=()=>{
    document.body.dataset.tab=b.dataset.tab;
    document.querySelectorAll("#tabbar button").forEach(x=>x.classList.toggle("on",x===b));
    window.scrollTo({top:0});
  });
  const fwd=(fab,btn)=>{ const f=$(fab); if(f) f.onclick=()=>$(btn).click(); };
  fwd("fab-auto","btn-auto"); fwd("fab-potion","btn-potion"); fwd("fab-teleport","btn-teleport");
  const fa=$("fab-atk"); if(fa)fa.onclick=()=>attack(); // v8.63 單機普攻鈕與多人一致
  const qt=$("quest-tracker"); if(qt)qt.onclick=()=>{ if(window.AetheriaUI)AetheriaUI.toggleCat("quest"); };
  const fl=$("fab-life"); if(fl)fl.onclick=lifeAction;
  setInterval(updateLifeFab,250);
})();
document.addEventListener("aetheria:drawer",()=>renderPanels());
document.addEventListener("aetheria:rerender",()=>renderPanels());
S=load(); syncAllies(); spawn(); renderPanels();
log("👋 歡迎來到蒼穹盟約單機測試版 v8.63（角色與怪物精緻化＋天氣晝夜＋光影氛圍包＋PvP 競技場＋分類按鈕抽屜＋節慶活動・蒼穹跨年祭＋家園寵物＋生活系統，吉卜力水彩）。點右邊🏟️競技開始 1v1 段位戰！");
requestAnimationFrame(loop);
