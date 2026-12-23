"use strict";
/* 蒼穹盟約 Aetheria Pact — 單機測試版 v1.4（裝備製作＋外觀）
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
const ZONES = [
  {id:"plain", name:"試煉平原", lv:"Lv1-10", rec:1, bg:"#2c4423", mons:[["野狼",1,60,8,18,"🐺"],["史萊姆",2,80,6,22,"🟢"],["野豬",4,130,11,34,"🐗"]]},
  {id:"swamp", name:"蛙沼澤", lv:"Lv8-20", rec:8, bg:"#1f3d33", mons:[["毒蛙",9,240,15,90,"🐸"],["沼澤蜥",13,380,20,145,"🦎"],["水妖",17,540,25,210,"🧜"]]},
  {id:"ruin", name:"古鎮廢墟", lv:"Lv18-32", rec:18, bg:"#3d3423", mons:[["骸骨兵",20,700,30,320,"💀"],["石像鬼",26,1050,38,500,"🗿"],["亡靈法師",31,1350,47,720,"🧙"]]},
  {id:"mine", name:"熔火礦坑", lv:"Lv30-45", rec:30, bg:"#40231f", mons:[["熔岩怪",33,1800,54,1050,"🌋"],["火蜥蜴",38,2400,64,1500,"🦖"],["礦坑魔像",44,3600,78,2200,"🤖"]]},
];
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
];
const $ = id => document.getElementById(id);
const cv = $("game"), ctx = cv.getContext("2d");
let S, monsters = [], keys = {}, last = performance.now(), saveTimer = 0;
let floaters = [], particles = [], selectedInv = -1, joyVec = {dx:0,dy:0};
let allies = [], siege = null, dungeonRun = null, marketListings = [];
let slashes = [], heroFace = 1, heroAtkAt = 0, shakeUntil = 0;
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
 {id:"wb1",name:"屠龍者",desc:"擊敗世界 BOSS 1 次",test:()=>S.worldBossKills>=1,reward:{diamond:15}}]; // siege: {phase:'tower'|'crown'|'hold', holdUntil, endsAt, waveAt}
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
 {id:"castle",name:"城邦之主",desc:"所屬血盟為目前城主",test:()=>!!(S.guild&&S.castleOwner===S.guild.name)}];
const PALETTES=[
 {id:"default",name:"職業原色",color:null,cost:0},
 {id:"crimson",name:"緋紅",color:"#dc2626",cost:2000},
 {id:"azure",name:"蒼藍",color:"#2563eb",cost:2000},
 {id:"emerald",name:"翡翠",color:"#059669",cost:3000},
 {id:"violet",name:"紫晶",color:"#7c3aed",cost:5000},
 {id:"golden",name:"鎏金",color:"#d97706",cost:10000}];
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
    x:480, y:480, tx:480, ty:480, target:null, auto:false, zone:0, weaponPlus:0,
    inv:[], equipped:{weapon:null,armor:null,accessory:null}, codex:{}, kills:0,
    questKills:0, questNeed:10, questTier:1, commissionsDone:0, mainIdx:0,
    atkCd:0, skillCd:[0,0,0,0], buffUntil:0, buffKind:"",
    guild:null, party:[], castleOwner:"夜幕盟約", siegeWins:0, taxClaimedAt:0,
    cards:{}, guardians:{}, guardianEquipped:null, achievements:[],
    dungeonDate:"", dungeonCount:0, worldBossAt:0, worldBossKills:0,
    marketHistory:[], dailyDate:"", dailyKills:0, dailyCommissions:0, dailyClaimed:[],
    signinDate:"", signinStreak:0,
    weeklyKey:"", weeklyKills:0, weeklyDungeon:0, weeklyCommissions:0, weeklyEnhance:0,
    weeklyMarket:0, weeklyClaimed:[], passSeason:"", passExp:0, passClaimed:[],
    passPremium:false, passPremiumClaimed:[],
    mats:{iron:0,steel:0,mithril:0,dragonscale:0}, title:"", palette:"default",
    palettes:["default"], crafts:0};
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
      return out; } }catch(e){}
  return fresh();
}
const expNeed = lv => Math.floor(60 * Math.pow(lv, 1.9)); // 平衡模擬後調整，見 tools/balance-sim.mjs
const maxHp = () => CLASSES[S.cls].hp + (S.level-1)*28 + affixSum("hp");
const maxMp = () => CLASSES[S.cls].mp + (S.level-1)*9;
const gearBonus = slot => { const it = S.equipped[slot]; if(!it) return 0;
  const rar = RARITIES.find(r=>r[0]===it.rar) || RARITIES[0];
  return rar[4] + (slot==="weapon" ? S.weaponPlus*4 : 0); };
const guildBuff = () => S.guild ? 1 + Math.min(0.15, S.guild.level*0.02) : 1;
const collectionBuff = () => 1 + Math.min(0.10, Object.keys(S.cards||{}).length*0.005)
  + (S.guardianEquipped ? (GUARDIANS.find(g=>g[0]===S.guardianEquipped)?.[3]||0)
     * (1+((S.guardians[S.guardianEquipped]||1)-1)*0.3)/100 : 0);
const atk = () => Math.floor((CLASSES[S.cls].atk + S.level*2.6 + gearBonus("weapon") + Math.floor(gearBonus("accessory")/2)) * guildBuff() * collectionBuff() * setBonus()) + affixSum("atk");
const def = () => Math.floor((CLASSES[S.cls].def + Math.floor(S.level*0.8) + gearBonus("armor") + affixSum("def")) *
  (S.buffKind==="def" && Date.now()<S.buffUntil ? 1.5 : 1));
function log(msg){ const li=document.createElement("li"); li.textContent=msg; const ul=$("log");
  ul.prepend(li); while(ul.children.length>40) ul.lastChild.remove(); }
function floater(x,y,text,color="#fff",size=16){ floaters.push({x,y,text,color,size,t:Date.now()}); }
function burst(x,y,color,n=14){ for(let i=0;i<n;i++){ const a=Math.random()*7,v=40+Math.random()*110;
  particles.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-40,color,t:Date.now(),life:500+Math.random()*400}); } }
// 音效走共用 src/audio.js（BGM＋分職業音效＋打擊感）
const beep=()=>AU.SFX.boss();
const SFX={atk:()=>AU.SFX.attack(S.cls),skill:()=>{},
  crit:()=>AU.SFX.crit(),loot:()=>AU.SFX.loot("green"),rare:()=>AU.SFX.loot("purple"),
  levelup:()=>AU.SFX.levelup(),potion:()=>AU.SFX.potion(),equip:()=>AU.SFX.equip(),
  coin:()=>AU.SFX.coin()};
function syncTrack(){
  AU.setTrack(AU.trackFor(S.zone,siege?"siege":dungeonRun?"dungeon":null,
    monsters.some(m=>m.worldBoss))); }
function spawn(){
  if(siege||dungeonRun) return; // 攻城/副本中不刷野怪
  const z = ZONES[S.zone]; monsters = [];
  for(let i=0;i<9;i++){
    const m = z.mons[Math.floor(Math.random()*z.mons.length)];
    monsters.push({name:m[0], level:m[1], hp:m[2], max:m[2], atk:m[3], exp:m[4], icon:m[5],
      x:60+Math.random()*840, y:60+Math.random()*400, cd:0, boss:false, stunUntil:0, flashUntil:0});
  }
  if(Math.random()<0.25){ const m=z.mons[z.mons.length-1];
    monsters.push({name:"★"+m[0]+"王", level:m[1]+3, hp:m[2]*6, max:m[2]*6, atk:Math.floor(m[3]*1.6),
      exp:m[4]*8, icon:"👑", x:480, y:110, cd:0, boss:true, stunUntil:0, flashUntil:0});
    log("⚠️ 稀有 BOSS 出現了！"); beep(110,.6,"sawtooth",.07,55); }
}
function makeItem(forceRar, forceSlot){
  let rar = forceRar || RARITIES[0];
  if(!forceRar){ let r=Math.random();
    for(const x of RARITIES){ if(r<x[2]){ rar=x; break; } r-=x[2]; } }
  const pool=forceSlot?GEAR.filter(x=>x[1]===forceSlot):GEAR;
  const g = pool[Math.floor(Math.random()*pool.length)];
  return {name:g[0], slot:g[1], icon:g[2], rar:rar[0], rarName:rar[1], affix:rollAffix(rar),
    price:Math.floor((20+S.level*8)*rar[3]), weight:rar[0]==="white"?2:3};
}
function rollLoot(m){
  if(Math.random() > (m.boss?1:0.45)) return;
  const item = makeItem(); S.inv.push(item);
  log(`🎁 掉落【${item.rarName}】${item.icon}${item.name}（${SLOTNAME[item.slot]}，約 ${item.price} 金）`);
  burst(m.x,m.y,item.rar==="red"?"#f87171":item.rar==="purple"?"#c084fc":"#ffd970",item.rar==="white"?8:22);
  AU.SFX.loot(item.rar);
  if(item.rar==="purple"||item.rar==="red") floater(m.x,m.y-60,"🌟 稀有掉落！","#facc15",22);
}
function gainExp(n){
  S.exp += n;
  while(S.exp >= expNeed(S.level)){ S.exp -= expNeed(S.level); S.level++; S.hp=maxHp(); S.mp=maxMp();
    log(`🎉 升級！Lv.${S.level}`); SFX.levelup(); burst(S.x,S.y,"#facc15",40);
    floater(S.x,S.y-56,"LEVEL UP!","#facc15",26);
    if(S.level===20) log("👑 君主 20 級可創立血盟（多人版功能）。"); }
}
function kill(m){
  AU.SFX.monsterDeath(); Feel.slowMo(m.boss?380:200);
  if(m.tower){ monsters = monsters.filter(x=>x!==m); if(S.target===m)S.target=null;
    siege.phase = "crown"; siege.crown = {x:m.x, y:m.y+50};
    burst(m.x,m.y,"#facc15",60); SFX.rare();
    log("🏰 守護塔摧毀！盟約冠冕掉落，快去拾取！"); return; }
  S.kills++; S.questKills++; S.codex[m.name]=(S.codex[m.name]||0)+1;
  ensureDaily(); ensureWeekly(); if(!m.siege){ S.dailyKills++; S.weeklyKills++; grantPassExp(1); }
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
  const gold = Math.floor(m.exp*(0.9+Math.random()*0.9));
  S.gold += gold;
  gainExp(Math.floor(m.exp * (1 + S.party.length*0.1))); // 組隊經驗加成
  if(S.guild && !m.siege){ S.guild.contrib += 1;
    if(S.guild.contrib >= S.guild.level*100){ S.guild.contrib = 0; S.guild.level++;
      log(`🩸 血盟升級！Lv.${S.guild.level}，全盟增益提升`); } } burst(m.x,m.y,"#ffd970",16); rollLoot(m);
  if(m.boss){ S.diamond+=5; S.seal+=3; log(`👑 擊敗 BOSS！+${gold} 金、+5 鑽石、+3 印章`); }
  else log(`⚔️ 擊敗 ${m.name}，+${m.exp} 經驗、+${gold} 金`);
  monsters = monsters.filter(x=>x!==m); if(S.target===m)S.target=null;
  if(monsters.length<4) spawn();
}
function damage(m, mult=1, label="攻擊", stun=false){
  heroAtkAt=Date.now(); heroFace=m.x>=S.x?1:-1;
  slashes.push({x:m.x,y:m.y-24,dir:heroFace,t:Date.now(),
    color:S.cls==="warlock"?"#c084fc":S.cls==="ranger"?"#4ade80":"#fde68a"});
  const crit = Math.random() < 0.12 + affixSum("crit")/100;
  const dmg = Math.max(1, Math.floor(atk()*mult*(0.85+Math.random()*0.3)*(crit?1.6:1)));
  m.hp -= dmg; m.flashUntil = Date.now()+140;
  if(stun){ m.stunUntil = Date.now()+2000; floater(m.x,m.y-58,"💫 暈眩","#93c5fd",15); }
  floater(m.x,m.y-34,(crit?"💥":"")+dmg,crit?"#facc15":"#fff",crit?24:16);
  if(crit){ SFX.crit(); Feel.hitStop(70); shakeUntil=Date.now()+260; }
  else { SFX.atk(); AU.SFX.hit(); }
  log(`${label} 對 ${m.name} 造成 ${dmg}${crit?"（暴擊！）":""} 傷害`);
  if(m.hp<=0) kill(m);
}
const nearest = () => { let best=null,bd=1e9;
  for(const m of monsters){ const d=Math.hypot(m.x-S.x,m.y-S.y); if(d<bd){bd=d;best=m;} } return best; };
function cast(idx){
  const sk = CLASSES[S.cls].skills[idx]; if(!sk) return;
  const [name,kind,mult,cost,cd] = sk;
  if(S.skillCd[idx]>0){ log(`⏳ ${name} 冷卻中 ${S.skillCd[idx].toFixed(0)} 秒`); return; }
  if(S.mp<cost){ log(`🔵 MP 不足，${name} 需 ${cost}`); return; }
  if(kind==="buff"){ S.mp-=cost; S.skillCd[idx]=cd; AU.SFX.skill(S.cls,idx);
    if(S.cls==="ranger"){ S.buffKind="speed"; S.buffUntil=Date.now()+6000; }
    else { S.buffKind="def"; S.buffUntil=Date.now()+8000; }
    floater(S.x,S.y-50,"✨ "+name,"#93c5fd",18); log(`✨ 施放 ${name}`); return; }
  if(kind==="heal"){ S.mp-=cost; S.skillCd[idx]=cd; AU.SFX.skill(S.cls,idx);
    const heal=Math.floor(maxHp()*0.35); S.hp=Math.min(maxHp(),S.hp+heal);
    floater(S.x,S.y-50,"+"+heal,"#4ade80",20); log(`💛 ${name} 回復 ${heal} HP`); return; }
  const m = S.target || nearest(); if(!m){ log("沒有目標"); return; }
  S.mp-=cost; S.skillCd[idx]=cd; AU.SFX.skill(S.cls,idx);
  if(kind==="aoe"){ log(`💥 ${name}！範圍攻擊`);
    Feel.telegraph(S.x,S.y,idx===3?200:150,420,S.cls==="warlock"?"#c084fc":"#f87171");
    [...monsters].filter(x=>Math.hypot(x.x-S.x,x.y-S.y)<210).forEach(x=>damage(x,mult,name)); }
  else damage(m,mult,"✨"+name, S.cls==="knight"&&idx===0);
}
function potion(){ if(S.potions>0 && S.hp<maxHp()){ S.potions--;
  const heal=Math.floor(maxHp()*0.45); S.hp=Math.min(maxHp(),S.hp+heal);
  floater(S.x,S.y-50,"+"+heal,"#4ade80",20); SFX.potion(); log("🧪 使用藥水回復"); renderPanels(); } }
function teleport(){
  if(S.scrolls<=0){ log("🌀 沒有瞬移卷了，去村莊商人買（20金）"); return; }
  S.scrolls--; S.x=S.tx=480; S.y=S.ty=520; S.target=null;
  S.hp=Math.min(maxHp(),S.hp+50); AU.SFX.teleport(); log("🌀 瞬間移動回村莊安全區"); renderPanels();
}
function mainQuestProgress(q){
  if(!q) return 0;
  if(q.type==="kills") return S.kills;
  if(q.type==="items") return S.inv.length + Object.values(S.equipped).filter(Boolean).length;
  if(q.type==="commissions") return S.commissionsDone;
  if(q.type==="level") return S.level;
  if(q.type==="codex") return Object.values(S.codex).filter(v=>v>=3).length;
  return 0;
}
function syncAllies(){
  allies = S.party.map((id,i)=>{ const c=COMPANIONS[id];
    const max=Math.floor(maxHp()*c.hpMul);
    return {id, ...c, x:S.x-60+i*60, y:S.y+50, hp:max, max, cd:0, healCd:0}; });
}
function allyDamage(a,m){
  const dmg=Math.max(1,Math.floor(atk()*a.atkMul*(0.85+Math.random()*0.3)));
  m.hp-=dmg; m.flashUntil=Date.now()+120;
  floater(m.x,m.y-34,dmg,"#93c5fd",14);
  if(m.hp<=0) kill(m);
}
function dungeonFloorSpawn(){
  const f=dungeonRun.floor, lv=Math.max(10,S.level);
  monsters=[];
  if(f<3){ for(let i=0;i<4+f*2;i++)
    monsters.push({name:["神殿守衛","沉沒祭司","深海魔像"][f-1], level:lv+f*2,
      hp:(300+lv*55)*(1+f*0.35), max:(300+lv*55)*(1+f*0.35), atk:12+lv*1.8+f*4,
      exp:120+lv*22, icon:["💂","🧙","🗿"][f-1], x:120+Math.random()*720, y:80+Math.random()*300,
      cd:0, boss:false, dungeon:true, stunUntil:0, flashUntil:0});
    log(`🛕 沉沒神殿 第 ${f} 層：擊敗全部守衛`); }
  else { const hp=2200+lv*260;
    monsters.push({name:"深海祭司王", level:lv+6, hp, max:hp, atk:20+lv*2.2,
      exp:900+lv*90, icon:"🐙", x:480, y:150, cd:0, boss:true, dungeon:true, stunUntil:0, flashUntil:0});
    log("🛕 最終層：深海祭司王出現！"); beep(110,.6,"sawtooth",.07,55); }
}
function startDungeon(){
  if(siege||dungeonRun) return log("已在攻城/副本中");
  const today=new Date().toDateString();
  if(S.dungeonDate!==today){ S.dungeonDate=today; S.dungeonCount=0; }
  if(S.dungeonCount>=3) return log("🛕 今日副本次數已用完（3/3），明天再來");
  S.dungeonCount++; dungeonRun={floor:1}; syncTrack();
  S.x=S.tx=480; S.y=S.ty=520; S.target=null; S.auto=false; syncAllies();
  dungeonFloorSpawn();
  if(S.level<15) log("⚠️ 建議 15 級＋組隊挑戰");
  log(`🛕 進入沉沒神殿（今日 ${S.dungeonCount}/3）`); renderPanels();
}
function dungeonNextFloor(){
  if(!dungeonRun) return;
  if(dungeonRun.floor>=3){ dungeonRun=null;
    S.gold+=3000; S.diamond+=10; S.seal+=6;
    ensureWeekly(); S.weeklyDungeon++; grantPassExp(30);
    const item=makeItem(RARITIES[Math.random()<0.3?3:2]); S.inv.push(item);
    log(`🛕 副本通關！+3000 金、+10 鑽、+6 印章，專屬掉落【${item.rarName}】${item.icon}${item.name}`);
    SFX.levelup(); S.x=S.tx=480; S.y=S.ty=520; spawn(); save(); renderPanels(); return; }
  dungeonRun.floor++; S.hp=Math.min(maxHp(),S.hp+maxHp()*0.25);
  log(`🛕 前往第 ${dungeonRun.floor} 層（回復 25% HP）`); dungeonFloorSpawn(); renderPanels();
}
function exitDungeon(reason){
  if(!dungeonRun) return; dungeonRun=null; monsters=[]; S.target=null;
  S.x=S.tx=480; S.y=S.ty=520; spawn(); syncTrack(); log("🛕 "+reason); save(); renderPanels();
}
function summonWorldBoss(){
  if(siege||dungeonRun) return log("攻城/副本中不能挑戰世界 BOSS");
  if(monsters.some(m=>m.worldBoss)) return log("🐲 世界 BOSS 已在場上");
  if(Date.now()<S.worldBossAt) return log(`🐲 世界 BOSS 冷卻中，約 ${Math.ceil((S.worldBossAt-Date.now())/60000)} 分鐘後刷新（測試版）`);
  const lv=Math.max(15,S.level), hp=3500+lv*320;
  monsters.push({name:"蒼穹古龍", level:lv+8, hp, max:hp, atk:22+lv*2.4,
    exp:1500+lv*120, icon:"🐲", x:480, y:140, cd:0, boss:true, worldBoss:true, stunUntil:0, flashUntil:0});
  log("📢【全服公告】世界 BOSS「蒼穹古龍」降臨！討伐成功有拍賣分紅！");
  AU.SFX.boss(); syncTrack(); renderPanels();
}
function ensureDaily(){
  const today=new Date().toDateString();
  if(S.dailyDate!==today){ S.dailyDate=today; S.dailyKills=0; S.dailyCommissions=0; S.dailyClaimed=[]; }
}
const DAILY=[
 {id:"dk30",name:"狩獵 30 隻怪物",need:30,get:()=>S.dailyKills,reward:{gold:600}},
 {id:"dc1",name:"完成委託 1 次",need:1,get:()=>S.dailyCommissions,reward:{seal:2,gold:300}},
 {id:"dk100",name:"狩獵 100 隻怪物",need:100,get:()=>S.dailyKills,reward:{diamond:3,gold:1000}}];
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
    if(goal){ const d=Math.hypot(goal.x-a.x,goal.y-a.y)||1;
      a.x+=(goal.x-a.x)/d*175*dt; a.y+=(goal.y-a.y)/d*175*dt; }
    a.hp=Math.min(a.max,a.hp+dt*2);
  }
}
function siegeWave(n){
  for(let i=0;i<n;i++){
    const lv=Math.max(5,S.level);
    monsters.push({name:"守城軍", level:lv, hp:140+lv*34, max:140+lv*34,
      atk:8+lv*1.7, exp:40+lv*6, icon:"💂", x:120+Math.random()*720, y:70+Math.random()*160,
      cd:0, boss:false, siege:true, stunUntil:0, flashUntil:0});
  }
  log(`⚔️ 守城軍增援 ${n} 名！`);
}
function startSiege(){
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
  S.x=S.tx=480; S.y=S.ty=520; spawn();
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
function update(dt){
  const c=CLASSES[S.cls], now=Date.now();
  S.atkCd-=dt; S.skillCd=S.skillCd.map(v=>v-dt);
  S.mp=Math.min(maxMp(),S.mp+dt*4.5); S.hp=Math.min(maxHp(),S.hp+dt*1.2);
  let dx=joyVec.dx, dy=joyVec.dy;
  if(keys["a"]||keys["arrowleft"])dx-=1; if(keys["d"]||keys["arrowright"])dx+=1;
  if(keys["w"]||keys["arrowup"])dy-=1; if(keys["s"]||keys["arrowdown"])dy+=1;
  const weight=S.inv.reduce((a,i)=>a+(i.weight||2),0), cap=60+S.level*4;
  const speed=c.speed*(weight>cap?0.45:1)*(S.buffKind==="speed"&&now<S.buffUntil?1.4:1);
  if(dx||dy){ const n=Math.hypot(dx,dy); S.x+=dx/n*speed*60*dt; S.y+=dy/n*speed*60*dt;
    S.tx=S.x; S.ty=S.y; S.target=null; }
  else{
    if(S.auto && !S.target) S.target=nearest();
    if(S.auto && S.hp<maxHp()*0.4) potion();
    const goal=S.target||{x:S.tx,y:S.ty};
    const d=Math.hypot(goal.x-S.x,goal.y-S.y), want=S.target?c.range*0.85:4;
    if(d>want){ S.x+=(goal.x-S.x)/d*speed*60*dt; S.y+=(goal.y-S.y)/d*speed*60*dt; }
    else if(S.target && S.atkCd<=0){ S.atkCd=0.85; damage(S.target,1,"⚔️普攻"); }
  }
  S.x=Math.max(24,Math.min(936,S.x)); S.y=Math.max(24,Math.min(576,S.y));
  for(const m of [...monsters]){
    if(now<m.stunUntil) continue;
    const d=Math.hypot(S.x-m.x,S.y-m.y); m.cd-=dt;
    if(m.tower) continue;
    if(d<230 && d>38){ m.x+=(S.x-m.x)/d*55*dt; m.y+=(S.y-m.y)/d*55*dt; }
    else if(d<=44 && m.cd<=0){ m.cd=1.1;
      m.atkAt=Date.now();
      const dmg=Math.max(1,Math.floor(m.atk*(0.8+Math.random()*0.4)-def()*0.55));
      S.hp-=dmg; floater(S.x,S.y-44,"-"+dmg,"#f87171",15);
      AU.SFX.hurt(); Feel.hurtFrom(Math.atan2(m.y-S.y,m.x-S.x));
      if(S.hp<=0){ S.hp=maxHp();
        if(siege){ endSiege(false,"你在攻城中倒下"); }
        else if(dungeonRun){ exitDungeon("你在副本中倒下，已傳送回村莊"); }
        else { AU.SFX.death(); log("💀 你倒下了…在村莊復活（30 級前免死亡懲罰）");
          S.x=S.tx=480; S.y=S.ty=520; S.target=null; } }
    }
  }
  updateAllies(dt); updateSiege(dt);
  saveTimer+=dt; if(saveTimer>2){ saveTimer=0; save(); renderPanels(); }
}
// ===== v0.8 程序美術：零外部素材、離屏快取地圖（手機效能優先）=====
function seededRand(seed){ let x=seed||1; return ()=>{ x=(x*1103515245+12345)%2147483648; return x/2147483648; }; }
function shadow(x,y,w){ ctx.fillStyle="rgba(0,0,0,.32)";
  ctx.beginPath(); ctx.ellipse(x,y+6,w,w*0.32,0,0,7); ctx.fill(); }
function shade(hex,f){ const n=parseInt(hex.slice(1),16);
  const r=Math.min(255,((n>>16)&255)*f),g=Math.min(255,((n>>8)&255)*f),b=Math.min(255,(n&255)*f);
  return `rgb(${r|0},${g|0},${b|0})`; }
function rr(c,x,y,w,h,r){ c.beginPath();
  if(c.roundRect) c.roundRect(x,y,w,h,r); else c.rect(x,y,w,h); } // 舊版 Safari 相容
let mapCache={key:"",cv:null};
function drawMapLayer(z){
  const key=siege?"siege":dungeonRun?"dungeon"+dungeonRun.floor:z.id;
  if(mapCache.key===key) return mapCache.cv;
  const cv=document.createElement("canvas"); cv.width=960; cv.height=600;
  const c=cv.getContext("2d"), rnd=seededRand(key.length*997+(z.rec||7)*131);
  const base=siege?"#3a2a2e":dungeonRun?"#1b3049":z.bg;
  const g=c.createLinearGradient(0,0,0,600);
  g.addColorStop(0,shade(base.startsWith("#")?base:"#2a3a2a",1.25));
  g.addColorStop(1,shade(base.startsWith("#")?base:"#2a3a2a",0.55));
  c.fillStyle=g; c.fillRect(0,0,960,600);
  // 地表質地：色塊＋碎石/草叢筆觸
  for(let i=0;i<260;i++){ const x=rnd()*960,y=rnd()*600,r=14+rnd()*46;
    c.globalAlpha=0.05+rnd()*0.08; c.fillStyle=rnd()<0.5?"#ffffff":"#000000";
    c.beginPath(); c.ellipse(x,y,r,r*0.45,rnd()*3,0,7); c.fill(); }
  c.globalAlpha=1;
  // 通往村莊的土路
  c.strokeStyle="rgba(214,178,116,.28)"; c.lineWidth=44; c.lineCap="round";
  c.beginPath(); c.moveTo(480,600); c.quadraticCurveTo(430+rnd()*100,380,480,120); c.stroke();
  c.strokeStyle="rgba(214,178,116,.16)"; c.lineWidth=26;
  c.beginPath(); c.moveTo(480,600); c.quadraticCurveTo(430,380,480,120); c.stroke();
  // 主題造景（形狀繪製，取代 emoji 散佈）
  const kind=siege?"siege":dungeonRun?"dungeon":z.id;
  const spots=[]; for(let i=0;i<34;i++) spots.push([20+rnd()*920,50+rnd()*500,0.7+rnd()*0.9]);
  spots.sort((a,b)=>a[1]-b[1]);
  for(const [x,y,sc] of spots){
    c.fillStyle="rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(x,y+4,20*sc,6*sc,0,0,7); c.fill();
    if(kind==="plain"){ // 樹
      c.fillStyle="#5a3d22"; c.fillRect(x-3*sc,y-16*sc,6*sc,18*sc);
      for(const [dx,dy,r,col] of [[0,-34,20,"#2f6b33"],[-13,-24,14,"#38823d"],[13,-24,14,"#27602c"],[0,-46,13,"#43a047"]]){
        c.fillStyle=col; c.beginPath(); c.arc(x+dx*sc,y+dy*sc,r*sc,0,7); c.fill(); }
      c.fillStyle="rgba(255,255,255,.18)"; c.beginPath(); c.arc(x-7*sc,y-42*sc,7*sc,0,7); c.fill();
    } else if(kind==="swamp"){ // 沼澤水窪＋蘆葦
      c.fillStyle="rgba(56,130,140,.5)"; c.beginPath(); c.ellipse(x,y,30*sc,11*sc,0,0,7); c.fill();
      c.fillStyle="rgba(190,240,255,.35)"; c.beginPath(); c.ellipse(x-8*sc,y-3*sc,14*sc,4*sc,0,0,7); c.fill();
      c.strokeStyle="#4d7c4f"; c.lineWidth=2.4*sc;
      for(let k=-2;k<=2;k++){ c.beginPath(); c.moveTo(x+k*6*sc,y);
        c.quadraticCurveTo(x+k*8*sc,y-20*sc,x+k*11*sc,y-30*sc); c.stroke(); }
    } else if(kind==="ruin"||kind==="dungeon"){ // 石柱/殘牆
      const h=(34+rnd()*36)*sc;
      c.fillStyle="#8b8fa3"; c.fillRect(x-9*sc,y-h,18*sc,h);
      c.fillStyle="#a7abc0"; c.fillRect(x-12*sc,y-h-7*sc,24*sc,8*sc);
      c.fillRect(x-12*sc,y-6*sc,24*sc,7*sc);
      c.strokeStyle="rgba(40,44,60,.55)"; c.lineWidth=1.4;
      for(let k=1;k<4;k++){ c.beginPath(); c.moveTo(x-9*sc,y-h+k*h/4); c.lineTo(x+9*sc,y-h+k*h/4); c.stroke(); }
      if(kind==="dungeon"){ c.fillStyle="rgba(96,200,255,.75)";
        c.beginPath(); c.arc(x,y-h-16*sc,4*sc,0,7); c.fill(); }
    } else if(kind==="mine"){ // 水晶＋熔岩裂縫
      for(const [dx,h,col] of [[-10,26,"#7c3aed"],[0,40,"#a855f7"],[10,22,"#6d28d9"]]){
        c.fillStyle=col; c.beginPath();
        c.moveTo(x+(dx-7)*sc,y); c.lineTo(x+dx*sc,y-h*sc); c.lineTo(x+(dx+7)*sc,y); c.closePath(); c.fill();
        c.fillStyle="rgba(255,255,255,.35)"; c.beginPath();
        c.moveTo(x+dx*sc,y-h*sc); c.lineTo(x+(dx+7)*sc,y); c.lineTo(x+dx*sc,y); c.closePath(); c.fill(); }
      c.strokeStyle="rgba(249,115,22,.8)"; c.lineWidth=2.4*sc;
      c.beginPath(); c.moveTo(x-26*sc,y+8*sc); c.lineTo(x-6*sc,y+3*sc); c.lineTo(x+14*sc,y+9*sc); c.stroke();
    } else { // 攻城：拒馬＋旗幟
      c.strokeStyle="#6b4a2a"; c.lineWidth=4*sc; c.lineCap="round";
      for(const a of [-0.7,0,0.7]){ c.beginPath();
        c.moveTo(x-Math.sin(a)*22*sc,y); c.lineTo(x+Math.sin(a)*22*sc,y-30*sc); c.stroke(); }
      c.fillStyle="#b91c1c"; c.beginPath();
      c.moveTo(x,y-52*sc); c.lineTo(x+24*sc,y-44*sc); c.lineTo(x,y-36*sc); c.closePath(); c.fill();
      c.strokeStyle="#4a3421"; c.lineWidth=3*sc;
      c.beginPath(); c.moveTo(x,y); c.lineTo(x,y-54*sc); c.stroke();
    }
  }
  // 村莊安全區光圈
  const vg=c.createRadialGradient(480,520,10,480,520,86);
  vg.addColorStop(0,"rgba(255,217,112,.30)"); vg.addColorStop(1,"rgba(255,217,112,0)");
  c.fillStyle=vg; c.beginPath(); c.arc(480,520,86,0,7); c.fill();
  // 暗角
  const vn=c.createRadialGradient(480,290,240,480,300,640);
  vn.addColorStop(0,"rgba(0,0,0,0)"); vn.addColorStop(1,"rgba(0,0,0,.42)");
  c.fillStyle=vn; c.fillRect(0,0,960,600);
  mapCache={key,cv}; return cv;
}
function drawHero(x,y,cls,bob,face=1,opts={}){
  const c=CLASSES[cls], col=opts.color||c.color, t=Date.now()/160;
  shadow(x,y+4,22);
  ctx.save(); ctx.translate(x,y+bob); ctx.scale(face,1);
  // 披風（擺動）
  ctx.fillStyle=shade(col,0.62); ctx.beginPath();
  ctx.moveTo(-4,-36); ctx.quadraticCurveTo(-24+Math.sin(t)*3,-12,-17,6);
  ctx.lineTo(6,6); ctx.quadraticCurveTo(-2,-14,-4,-36); ctx.fill();
  // 腿（走路擺動）
  const leg=Math.sin(t*2)*5;
  ctx.strokeStyle="#333a52"; ctx.lineWidth=6; ctx.lineCap="round";
  ctx.beginPath(); ctx.moveTo(-4,-8); ctx.lineTo(-4+leg,4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5,-8); ctx.lineTo(5-leg,4); ctx.stroke();
  // 身體鎧甲（漸層＋描邊＋腰帶）
  const bg=ctx.createLinearGradient(0,-38,0,-4);
  bg.addColorStop(0,shade(col,1.35)); bg.addColorStop(1,shade(col,0.7));
  ctx.fillStyle=bg; rr(ctx,-11,-38,22,30,7); ctx.fill();
  ctx.strokeStyle="rgba(10,12,20,.65)"; ctx.lineWidth=1.6; ctx.stroke();
  ctx.fillStyle="#c9a227"; ctx.fillRect(-11,-15,22,4);
  ctx.fillStyle="rgba(255,255,255,.5)"; ctx.beginPath(); ctx.arc(0,-27,3.4,0,7); ctx.fill();
  // 手臂＋武器
  ctx.strokeStyle=shade(col,0.85); ctx.lineWidth=5.4;
  ctx.beginPath(); ctx.moveTo(9,-32); ctx.lineTo(17,-20+Math.sin(t*2)*2); ctx.stroke();
  const atkAge=(Date.now()-heroAtkAt)/1000;
  const swing=atkAge<0.28?Math.sin(atkAge/0.28*Math.PI)*1.9:0;
  ctx.save(); ctx.translate(18,-20+Math.sin(t*2)*2);
  ctx.rotate(0.5+Math.sin(t*2)*0.08-swing);
  const rarGlow={green:"rgba(74,222,128,.85)",blue:"rgba(96,165,250,.9)",
    purple:"rgba(192,132,252,.95)",red:"rgba(248,113,113,1)"}[opts.weaponRar];
  const plus=opts.weaponPlus||0, glowCol=rarGlow||"rgba(250,204,21,.95)";
  if(rarGlow||plus>=7){ // +7 微光、+9 明亮光暈、+11 強光+粒子
    const tier=plus>=11?3:plus>=9?2:plus>=7?1:0;
    ctx.strokeStyle=glowCol; ctx.lineCap="round";
    ctx.lineWidth=tier===3?11:tier===2?8:tier===1?6.5:6;
    ctx.globalAlpha=(tier===3?0.75:tier===2?0.62:tier===1?0.45:0.4)+0.25*Math.sin(Date.now()/200);
    ctx.beginPath(); ctx.moveTo(0,2); ctx.lineTo(0,-28); ctx.stroke();
    if(tier>=2){ ctx.lineWidth=3; ctx.globalAlpha=0.85;
      ctx.beginPath(); ctx.moveTo(0,2); ctx.lineTo(0,-28); ctx.stroke(); }
    ctx.globalAlpha=1;
    if(tier===3){ ctx.fillStyle=glowCol;
      for(let i=0;i<7;i++){ const ph=(Date.now()/420+i/7)%1;
        ctx.globalAlpha=1-ph; ctx.beginPath();
        ctx.arc(Math.sin(i*2.4+Date.now()/300)*7,-4-ph*30,1.6+ph*1.6,0,7); ctx.fill(); }
      ctx.globalAlpha=1; } }
  if(cls==="ranger"){ ctx.strokeStyle="#8a5a2b"; ctx.lineWidth=3;
    ctx.beginPath(); ctx.arc(0,0,15,-1.25,1.25); ctx.stroke();
    ctx.strokeStyle="rgba(255,255,255,.8)"; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(4.7,-14.2); ctx.lineTo(4.7,14.2); ctx.stroke(); }
  else if(cls==="warlock"){ ctx.strokeStyle="#6b4a2a"; ctx.lineWidth=3.4;
    ctx.beginPath(); ctx.moveTo(0,12); ctx.lineTo(3,-18); ctx.stroke();
    ctx.fillStyle="#c084fc"; ctx.beginPath(); ctx.arc(3,-21,5.4,0,7); ctx.fill();
    ctx.fillStyle="rgba(255,255,255,.75)"; ctx.beginPath(); ctx.arc(1.4,-23,1.8,0,7); ctx.fill(); }
  else { const L=cls==="monarch"?30:26;
    ctx.fillStyle="#dbe4f0"; ctx.beginPath();
    ctx.moveTo(-2.4,2); ctx.lineTo(0,-L); ctx.lineTo(2.4,2); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#c9a227"; ctx.fillRect(-6,2,12,3.4);
    ctx.fillStyle="#5a3d22"; ctx.fillRect(-1.8,5,3.6,8); }
  ctx.restore();
  if(cls==="knight"){ // 盾
    ctx.fillStyle="#94a3b8"; ctx.beginPath();
    ctx.moveTo(-18,-34); ctx.lineTo(-7,-34); ctx.lineTo(-7,-16);
    ctx.quadraticCurveTo(-12,-9,-18,-16); ctx.closePath(); ctx.fill();
    ctx.strokeStyle="#c9a227"; ctx.lineWidth=1.8; ctx.stroke(); }
  // 頭＋髮型/頭盔/冠冕＋眼睛
  ctx.fillStyle="#f2c99a"; ctx.beginPath(); ctx.arc(0,-46,10.5,0,7); ctx.fill();
  ctx.strokeStyle="rgba(10,12,20,.5)"; ctx.lineWidth=1.2; ctx.stroke();
  if(cls==="knight"){ ctx.fillStyle="#aeb9cc"; ctx.beginPath(); ctx.arc(0,-48,11,Math.PI,0); ctx.fill();
    ctx.fillRect(-11,-49,22,4); ctx.fillStyle="#dc2626";
    ctx.beginPath(); ctx.ellipse(0,-60,3,6,0,0,7); ctx.fill(); }
  else { ctx.fillStyle=cls==="warlock"?"#3b2a5e":cls==="monarch"?"#8a6d1f":"#2b2118";
    ctx.beginPath(); ctx.arc(0,-49,10.5,Math.PI*0.95,Math.PI*2.05); ctx.fill();
    ctx.fillRect(-10.5,-50,4,12); }
  if(cls==="monarch"){ ctx.fillStyle="#facc15"; ctx.beginPath();
    ctx.moveTo(-9,-54); ctx.lineTo(-9,-62); ctx.lineTo(-4,-56); ctx.lineTo(0,-64);
    ctx.lineTo(4,-56); ctx.lineTo(9,-62); ctx.lineTo(9,-54); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle="#1c1c22";
  ctx.beginPath(); ctx.arc(3.6,-45,1.5,0,7); ctx.arc(8,-45,1.5,0,7); ctx.fill();
  ctx.restore();
}
const MON_PALETTE=["#7a9e43","#9e6b43","#6b7f9e","#9e4360","#5e9e8a","#8a6bb8"];
function monKind(m){
  if(m.tower) return "tower";
  if(m.worldBoss||/龍/.test(m.name)) return "dragon";
  if(/祭司王|章魚|海/.test(m.name)) return "octopus";
  if(/魔像|巨人|石/.test(m.name)) return "golem";
  if(/史萊姆|蛙|沼|泥/.test(m.name)) return "slime";
  if(/骷髏|亡|屍|幽/.test(m.name)) return "undead";
  if(/狼|犬|虎|豹|熊|豬|獸/.test(m.name)) return "beast";
  return "brute";
}
function drawMonster(m,now){
  const kind=monKind(m), sc=m.boss?1.55:1;
  const bob=Math.sin(now/280+m.x)*2.2;
  let hash=0; for(const ch of m.name) hash=(hash*31+ch.charCodeAt(0))%997;
  const col=MON_PALETTE[hash%MON_PALETTE.length];
  shadow(m.x,m.y+4,24*sc);
  const lunge=m.atkAt&&now-m.atkAt<260?Math.sin((now-m.atkAt)/260*Math.PI)*14:0;
  const ldx=S.x>m.x?lunge:-lunge;
  const kb=now<m.flashUntil?6:0;
  ctx.save(); ctx.translate(m.x+ldx+(S.x>m.x?-kb:kb),m.y+bob); ctx.scale(sc*(S.x<m.x?-1:1),sc);
  ctx.lineWidth=1.6; ctx.strokeStyle="rgba(10,12,20,.6)";
  const body=(x,y,rx,ry,fill)=>{ const g=ctx.createLinearGradient(0,y-ry,0,y+ry);
    g.addColorStop(0,shade(fill,1.3)); g.addColorStop(1,shade(fill,0.62));
    ctx.fillStyle=g; ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,7); ctx.fill(); ctx.stroke(); };
  const eye=(x,y,r=2.4)=>{ ctx.fillStyle="#fff"; ctx.beginPath(); ctx.arc(x,y,r+1.4,0,7); ctx.fill();
    ctx.fillStyle="#b91c1c"; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill(); };
  if(kind==="tower"){
    ctx.fillStyle="#7d8499"; ctx.fillRect(-26,-78,52,82); ctx.strokeRect(-26,-78,52,82);
    ctx.fillStyle="#98a0b5"; for(let i=-2;i<=2;i++) ctx.fillRect(i*11-4,-90,8,14);
    ctx.fillStyle="#b91c1c"; ctx.beginPath();
    ctx.moveTo(0,-90); ctx.lineTo(26,-82); ctx.lineTo(0,-74); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#2a2e40"; rr(ctx,-9,-34,18,38,8); ctx.fill();
    ctx.fillStyle="#facc15"; ctx.beginPath(); ctx.arc(0,-58,6,0,7); ctx.fill();
  } else if(kind==="dragon"){
    const flap=Math.sin(now/190)*9;
    ctx.fillStyle=shade(col,0.7);
    for(const dir of [-1,1]){ ctx.beginPath(); ctx.moveTo(dir*8,-30);
      ctx.quadraticCurveTo(dir*46,-52-flap,dir*52,-22-flap);
      ctx.quadraticCurveTo(dir*30,-26,dir*14,-12); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    body(0,-16,20,24,col);
    ctx.fillStyle=shade(col,1.45); ctx.beginPath(); ctx.ellipse(0,-10,11,17,0,0,7); ctx.fill();
    body(0,-46,14,12,col);
    ctx.fillStyle="#e8e0c8";
    for(const dir of [-1,1]){ ctx.beginPath(); ctx.moveTo(dir*9,-55);
      ctx.lineTo(dir*16,-68); ctx.lineTo(dir*3,-57); ctx.closePath(); ctx.fill(); }
    eye(-5,-47); eye(5,-47);
    ctx.fillStyle="#fff"; for(const dx of [-6,0,6]){ ctx.beginPath();
      ctx.moveTo(dx-2,-37); ctx.lineTo(dx,-31); ctx.lineTo(dx+2,-37); ctx.closePath(); ctx.fill(); }
  } else if(kind==="octopus"){
    ctx.strokeStyle=shade(col,0.8); ctx.lineWidth=6; ctx.lineCap="round";
    for(let i=-3;i<=3;i++){ ctx.beginPath(); ctx.moveTo(i*7,-12);
      ctx.quadraticCurveTo(i*11,2+Math.sin(now/240+i)*4,i*13,8); ctx.stroke(); }
    body(0,-30,21,22,col); eye(-7,-34,3); eye(7,-34,3);
    ctx.strokeStyle="#1c1c22"; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,-22,6,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
  } else if(kind==="golem"){
    ctx.fillStyle=shade(col,0.85); rr(ctx,-24,-40,13,30,5); ctx.fill(); ctx.stroke();
    rr(ctx,11,-40,13,30,5); ctx.fill(); ctx.stroke();
    const g=ctx.createLinearGradient(0,-56,0,0);
    g.addColorStop(0,shade(col,1.3)); g.addColorStop(1,shade(col,0.6));
    ctx.fillStyle=g; rr(ctx,-18,-56,36,52,8); ctx.fill(); ctx.stroke();
    ctx.strokeStyle="rgba(20,24,36,.6)"; ctx.lineWidth=1.4;
    ctx.beginPath(); ctx.moveTo(-12,-40); ctx.lineTo(-2,-28); ctx.lineTo(-9,-16); ctx.stroke();
    ctx.fillStyle="#facc15"; ctx.beginPath(); ctx.arc(0,-30,5,0,7); ctx.fill();
    eye(-6,-48,2); eye(6,-48,2);
  } else if(kind==="slime"){
    const sq=1+Math.sin(now/220+m.x)*0.07;
    ctx.scale(sq,2-sq>0?1/Math.sqrt(sq):1);
    body(0,-16,22,18,col);
    ctx.fillStyle="rgba(255,255,255,.45)"; ctx.beginPath();
    ctx.ellipse(-8,-26,7,4,-0.5,0,7); ctx.fill();
    eye(-7,-19); eye(7,-19);
    ctx.strokeStyle="#1c1c22"; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,-12,5,0.1*Math.PI,0.9*Math.PI); ctx.stroke();
  } else if(kind==="beast"){
    ctx.strokeStyle=shade(col,0.75); ctx.lineWidth=5.4; ctx.lineCap="round";
    const run=Math.sin(now/150+m.x)*4;
    for(const [lx,ph] of [[-14,0],[-7,1],[10,1],[16,0]]){
      ctx.beginPath(); ctx.moveTo(lx,-12); ctx.lineTo(lx+(ph?run:-run),3); ctx.stroke(); }
    body(0,-22,25,15,col);
    ctx.strokeStyle=shade(col,0.8); ctx.lineWidth=4.6;
    ctx.beginPath(); ctx.moveTo(-24,-28);
    ctx.quadraticCurveTo(-36,-36,-34,-20+Math.sin(now/200)*4); ctx.stroke();
    body(24,-34,12,10,col);
    ctx.fillStyle=shade(col,0.8);
    for(const dx of [17,27]){ ctx.beginPath(); ctx.moveTo(dx,-42);
      ctx.lineTo(dx+3,-52); ctx.lineTo(dx+7,-42); ctx.closePath(); ctx.fill(); }
    eye(27,-36,2);
    ctx.fillStyle="#fff"; ctx.beginPath();
    ctx.moveTo(31,-28); ctx.lineTo(33,-22); ctx.lineTo(35,-28); ctx.closePath(); ctx.fill();
  } else if(kind==="undead"){
    ctx.strokeStyle="#d8d4c4"; ctx.lineWidth=4.6; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(-9,-30); ctx.lineTo(-17,-14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(9,-30); ctx.lineTo(17,-16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4,-8); ctx.lineTo(-6,4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4,-8); ctx.lineTo(7,4); ctx.stroke();
    ctx.strokeStyle="#e8e4d4"; ctx.lineWidth=2.6;
    for(let i=0;i<3;i++){ ctx.beginPath(); ctx.arc(0,-28+i*7,10-i,0.15*Math.PI,0.85*Math.PI); ctx.stroke(); }
    ctx.fillStyle="#efe9d8"; ctx.beginPath(); ctx.arc(0,-46,11,0,7); ctx.fill(); ctx.stroke();
    ctx.fillStyle="#14141c";
    ctx.beginPath(); ctx.arc(-4,-47,3,0,7); ctx.arc(4,-47,3,0,7); ctx.fill();
    ctx.fillRect(-4,-38,8,3);
  } else { // brute：壯碩人形怪＋角＋獠牙
    ctx.strokeStyle=shade(col,0.78); ctx.lineWidth=7; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(-13,-32); ctx.lineTo(-21,-13); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(13,-32); ctx.lineTo(21,-15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6,-8); ctx.lineTo(-8,4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6,-8); ctx.lineTo(9,4); ctx.stroke();
    body(0,-24,17,19,col);
    ctx.fillStyle=shade(col,1.4); ctx.beginPath(); ctx.ellipse(0,-18,10,12,0,0,7); ctx.fill();
    body(0,-48,12,11,col);
    ctx.fillStyle="#e8e0c8";
    for(const dir of [-1,1]){ ctx.beginPath(); ctx.moveTo(dir*9,-55);
      ctx.lineTo(dir*17,-66); ctx.lineTo(dir*3,-57); ctx.closePath(); ctx.fill(); }
    eye(-4.4,-49,2); eye(4.4,-49,2);
    ctx.fillStyle="#fff";
    for(const dx of [-5,5]){ ctx.beginPath(); ctx.moveTo(dx-2,-39);
      ctx.lineTo(dx,-45); ctx.lineTo(dx+2,-39); ctx.closePath(); ctx.fill(); }
  }
  if(now<m.flashUntil){ ctx.globalAlpha=0.55; ctx.fillStyle="#fff";
    ctx.beginPath(); ctx.ellipse(0,-26,26,30,0,0,7); ctx.fill(); ctx.globalAlpha=1; }
  if(now<m.stunUntil){ ctx.font="18px serif"; ctx.fillText("💫",0,-66); }
  ctx.restore();
}
function draw(){
  const z=ZONES[S.zone], now=Date.now();
  ctx.save();
  if(now<shakeUntil)ctx.translate((Math.random()-.5)*8,(Math.random()-.5)*8);
  ctx.drawImage(drawMapLayer(z),0,0);
  Feel.drawTelegraphs(ctx,now);
  { const hr=new Date().getHours(); // 依真實時間的晨昏色調
    const tint=hr<6||hr>=19?"rgba(30,40,90,.20)":hr<9?"rgba(255,170,90,.10)":hr>=17?"rgba(255,120,60,.12)":"rgba(255,255,230,.03)";
    ctx.fillStyle=tint; ctx.fillRect(0,0,960,600); }
  // 環境漂浮粒子（花粉/餘燼/水氣，依地圖變色）
  ctx.fillStyle=dungeonRun?"rgba(147,197,253,.7)":z.id==="mine"?"rgba(251,146,60,.8)":"rgba(255,240,190,.65)";
  for(let i=0;i<26;i++){ const px=(i*173+now/38*(1+i%3))%960;
    const py=(i*97+Math.sin(now/700+i)*16+600)%600;
    ctx.globalAlpha=0.35+0.4*Math.abs(Math.sin(now/500+i));
    ctx.beginPath(); ctx.arc(px,py,1.8,0,7); ctx.fill(); }
  ctx.globalAlpha=1;
  ctx.fillStyle="#ffd970"; ctx.font="14px sans-serif"; ctx.textAlign="center";
  ctx.fillText("🏠 村莊安全區（商人在右側面板）",480,585);
  ctx.fillStyle="#fff"; ctx.font="bold 17px sans-serif";
  ctx.fillText(siege?"🏰 城邦攻城戰":dungeonRun?`🛕 沉沒神殿 第 ${dungeonRun.floor} 層`:`${z.name}（${z.lv}）`,480,28);
  for(const m of monsters){
    if(S.target===m){ ctx.strokeStyle="#f87171"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.arc(m.x,m.y-8,m.boss?36:28,0,7); ctx.stroke(); ctx.lineWidth=1;
      ctx.fillStyle="#f87171"; ctx.font="14px sans-serif"; ctx.fillText("▼",m.x,m.y-(m.boss?52:44)); }
    if(m.boss&&!m.tower){ ctx.strokeStyle="rgba(250,204,21,.65)"; ctx.lineWidth=3;
      ctx.beginPath(); ctx.arc(m.x,m.y-24,52+5*Math.sin(now/220),0,7); ctx.stroke(); ctx.lineWidth=1; }
    drawMonster(m,now);
    ctx.font="bold 12px sans-serif"; ctx.fillStyle="#fff";
    ctx.strokeStyle="rgba(0,0,0,.7)"; ctx.lineWidth=3;
    const labelY=m.y-(m.tower?102:m.boss?92:70);
    ctx.strokeText(`${m.name} Lv.${m.level}`,m.x,labelY);
    ctx.fillText(`${m.name} Lv.${m.level}`,m.x,labelY); ctx.lineWidth=1;
    if((S.codex[m.name]||0)>=3 || m.boss){ const bw=m.boss?76:52;
      ctx.fillStyle="rgba(10,10,16,.78)"; rr(ctx,m.x-bw/2-1,m.y+7,bw+2,8,4); ctx.fill();
      const hg=ctx.createLinearGradient(m.x-bw/2,0,m.x+bw/2,0);
      hg.addColorStop(0,"#b91c1c"); hg.addColorStop(1,"#f87171");
      ctx.fillStyle=hg; rr(ctx,m.x-bw/2,m.y+8,bw*Math.max(0,m.hp/m.max),6,3); ctx.fill(); }
  }
  if(siege && siege.crown){ ctx.font="40px serif"; ctx.fillText("👑",siege.crown.x,siege.crown.y);
    ctx.strokeStyle="#facc15"; ctx.beginPath();
    ctx.arc(siege.crown.x,siege.crown.y-12,30+4*Math.sin(now/200),0,7); ctx.stroke(); }
  for(const a of allies){
    drawHero(a.x,a.y,a.role==="healer"?"warlock":a.role==="archer"?"ranger":"knight",Math.sin(now/170+a.x)*2.2);
    ctx.font="bold 12px sans-serif"; ctx.fillStyle="#93c5fd";
    ctx.strokeStyle="rgba(0,0,0,.7)"; ctx.lineWidth=3;
    ctx.strokeText(a.name,a.x,a.y-64); ctx.fillText(a.name,a.x,a.y-64); ctx.lineWidth=1;
    ctx.fillStyle="#400"; ctx.fillRect(a.x-24,a.y+8,48,5);
    ctx.fillStyle="#22c55e"; ctx.fillRect(a.x-24,a.y+8,48*Math.max(0,a.hp/a.max),5); }
  if(siege){ ctx.fillStyle="rgba(10,12,20,.78)"; ctx.fillRect(230,44,500,34);
    ctx.fillStyle="#ffd970"; ctx.font="bold 16px sans-serif";
    const left=Math.max(0,Math.ceil((siege.endsAt-now)/1000));
    ctx.fillText(siege.phase==="tower"?"🏰 目標：摧毀守護塔":
      siege.phase==="crown"?"👑 目標：拾取盟約冠冕":
      `👑 守住冠冕 ${Math.max(0,Math.ceil((siege.holdUntil-now)/1000))} 秒`,480,58);
    ctx.font="12px sans-serif"; ctx.fillStyle="#fff";
    ctx.fillText(`攻城剩餘 ${Math.floor(left/60)}:${String(left%60).padStart(2,"0")}`,480,74); }
  const c=CLASSES[S.cls];
  ctx.strokeStyle="#ffd970"; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(S.x,S.y-8,26,0,7); ctx.stroke(); ctx.lineWidth=1;
  if(Math.abs(S.tx-S.x)>4) heroFace=S.tx>S.x?1:-1;
  drawHero(S.x,S.y,S.cls,Math.sin(now/160)*2.5,heroFace,{color:paletteColorOf(),weaponRar:S.equipped.weapon?.rar,weaponPlus:S.weaponPlus});
  ctx.fillStyle=c.color; ctx.font="bold 13px sans-serif";
  ctx.strokeStyle="rgba(0,0,0,.7)"; ctx.lineWidth=3;
  ctx.strokeText(`${c.name} Lv.${S.level}${S.equipped.weapon?" +"+S.weaponPlus:""}`,S.x,S.y-66);
  ctx.fillText(`${c.name} Lv.${S.level}${S.equipped.weapon?" +"+S.weaponPlus:""}`,S.x,S.y-66); ctx.lineWidth=1;
  const tn=titleNameOf();
  if(tn){ ctx.font="bold 11px sans-serif"; ctx.fillStyle="#facc15";
    ctx.strokeStyle="rgba(0,0,0,.7)"; ctx.lineWidth=3;
    ctx.strokeText("【"+tn+"】",S.x,S.y-80); ctx.fillText("【"+tn+"】",S.x,S.y-80); ctx.lineWidth=1; }
  // 雲影緩慢漂移（光影層）
  ctx.fillStyle="rgba(8,12,20,.16)";
  for(let i=0;i<3;i++){ const cx=((now/90)+i*380)%1250-150, cy=90+i*170;
    ctx.beginPath(); ctx.ellipse(cx,cy,150,44,0,0,7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx+80,cy+16,110,34,0,0,7); ctx.fill(); }
  // 前景草叢/碎石（景深，畫在單位之後）
  { const frnd=seededRand(4242+(z.rec||7));
    for(let i=0;i<46;i++){ const fx=frnd()*960, fy=470+frnd()*126, fs=0.7+frnd()*0.8;
      ctx.strokeStyle=z.id==="mine"?"rgba(249,115,22,.55)":z.id==="swamp"?"rgba(77,160,120,.7)":"rgba(74,140,74,.75)";
      ctx.lineWidth=2.2*fs; ctx.lineCap="round";
      for(let k=-2;k<=2;k++){ ctx.beginPath(); ctx.moveTo(fx+k*3*fs,fy);
        ctx.quadraticCurveTo(fx+k*5*fs,fy-12*fs,fx+k*8*fs+Math.sin(now/600+i)*2,fy-19*fs); ctx.stroke(); }
      if(i%7===0){ ctx.fillStyle=["#f9a8d4","#fde68a","#c4b5fd"][i%3];
        ctx.beginPath(); ctx.arc(fx,fy-16*fs,3.2*fs,0,7); ctx.fill(); } } }
  // 斬擊弧光
  slashes=slashes.filter(sl=>now-sl.t<240);
  for(const sl of slashes){ const age=(now-sl.t)/240;
    ctx.save(); ctx.translate(sl.x,sl.y); ctx.scale(sl.dir,1);
    ctx.globalAlpha=(1-age)*0.9; ctx.strokeStyle=sl.color; ctx.lineCap="round";
    ctx.lineWidth=7*(1-age)+2;
    ctx.beginPath(); ctx.arc(0,0,34,-1.5+age*2.2,-0.4+age*2.2); ctx.stroke();
    ctx.lineWidth=3; ctx.strokeStyle="#ffffff";
    ctx.beginPath(); ctx.arc(0,0,28,-1.4+age*2.2,-0.5+age*2.2); ctx.stroke();
    ctx.restore(); }
  ctx.globalAlpha=1;
  particles=particles.filter(p=>now-p.t<p.life);
  for(const p of particles){ const age=(now-p.t)/1000;
    ctx.globalAlpha=1-(now-p.t)/p.life; ctx.fillStyle=p.color;
    ctx.beginPath(); ctx.arc(p.x+p.vx*age,p.y+p.vy*age+90*age*age,3,0,7); ctx.fill(); }
  ctx.globalAlpha=1;
  floaters=floaters.filter(f=>now-f.t<950);
  for(const f of floaters){ const age=(now-f.t)/1000;
    ctx.globalAlpha=1-age; ctx.font=`bold ${f.size}px sans-serif`;
    ctx.strokeStyle="#000"; ctx.lineWidth=3;
    ctx.strokeText(f.text,f.x,f.y-age*52); ctx.fillStyle=f.color; ctx.fillText(f.text,f.x,f.y-age*52); }
  ctx.globalAlpha=1; ctx.lineWidth=1;
  $("lowhp").style.opacity = S.hp<maxHp()*0.3 ? String(0.55+0.35*Math.sin(now/180)) : "0";
  const mm=$("minimap").getContext("2d");
  mm.fillStyle="rgba(16,24,16,.88)"; mm.fillRect(0,0,160,100);
  mm.strokeStyle="#c9a227"; mm.strokeRect(0,0,160,100);
  for(const m of monsters){ mm.fillStyle=m.boss?"#facc15":"#ef4444";
    mm.beginPath(); mm.arc(m.x/6,m.y/6,m.boss?4:2.5,0,7); mm.fill(); }
  mm.fillStyle="#ffd970"; mm.beginPath(); mm.arc(S.x/6,S.y/6,3.5,0,7); mm.fill();
  Feel.drawHurt(ctx,now);
  ctx.restore();
}
function renderSkillbar(){
  $("skillbar").innerHTML = CLASSES[S.cls].skills.map((sk,i)=>
    `<button data-skill="${i}">${["✨","💥","🛡️","🌟"][i]} ${sk[0]}<small>按鍵 ${i+1} · MP ${sk[3]}${sk[5]?" · "+sk[5]:""}</small><i class="cd">${S.skillCd[i]>0?Math.ceil(S.skillCd[i]):""}</i></button>`).join("");
  document.querySelectorAll("[data-skill]").forEach(b=>b.onclick=()=>cast(+b.dataset.skill));
}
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
  $("nameplate").textContent=`${titleNameOf()?"【"+titleNameOf()+"】":""}${c.name} Lv.${S.level}　💰${S.gold} 💎${S.diamond} 🔖${S.seal} 🧪x${S.potions}`;
  $("hpbar").style.width=(100*S.hp/maxHp())+"%"; $("hptext").textContent=`HP ${Math.floor(S.hp)} / ${maxHp()}`;
  $("mpbar").style.width=(100*S.mp/maxMp())+"%"; $("mptext").textContent=`MP ${Math.floor(S.mp)} / ${maxMp()}`;
  $("expbar").style.width=(100*S.exp/expNeed(S.level))+"%"; $("exptext").textContent=`EXP ${S.exp} / ${expNeed(S.level)}`;
  $("char").innerHTML=`職業：${c.name}｜攻擊 ${atk()}｜防禦 ${def()}${S.buffKind&&Date.now()<S.buffUntil?"（增益中）":""}<br>擊殺 ${S.kills}｜負重 ${weight} / ${cap}${weight>cap?' <b style="color:#f87171">超重！移速下降</b>':""}`;
  const mq=MAINQUESTS[S.mainIdx];
  $("mainquest").innerHTML = mq ? `<b>${mq.name}</b><br>${mq.desc}<br>進度 ${Math.min(mainQuestProgress(mq),mq.need)} / ${mq.need}`
    : "主線已完成，自由狩獵與收集圖鑑吧！";
  $("quest").innerHTML=`委託階級 ${S.questTier}：擊敗任意怪物 ${Math.min(S.questKills,S.questNeed)} / ${S.questNeed}<br>獎勵：${200*S.questTier} 金、${S.questTier} 印章${S.questTier>=3?"、2 鑽石（進階委託）":""}`;
  $("equip").innerHTML = ["weapon","armor","accessory"].map(slot=>{
    const it=S.equipped[slot];
    return `${SLOTNAME[slot]}：${it?`<span class="r-${it.rar}">【${it.rarName}】${it.icon}${it.name}${slot==="weapon"?" +"+S.weaponPlus:""}</span>（+${gearBonus(slot)}${affixText(it)}） <button data-unequip="${slot}">卸下</button>`:"（空）"}`;
  }).join("<br>");
  document.querySelectorAll("[data-unequip]").forEach(b=>b.onclick=()=>{
    const slot=b.dataset.unequip; S.inv.push(S.equipped[slot]); S.equipped[slot]=null;
    if(slot==="weapon")S.weaponPlus=0; save(); renderPanels(); });
  $("inv").innerHTML = S.inv.length ? S.inv.map((it,i)=>
    `<button class="invcell ${i===selectedInv?"sel":""}" data-inv="${i}" title="【${it.rarName}】${it.name}（${SLOTNAME[it.slot]}）約${it.price}金">
      <span class="r-${it.rar}">${it.icon||"🎒"}</span><small>${it.rarName}</small></button>`).join("")
    : "（空）打怪掉落裝備，白裝別強化、綠武再小幅強化。";
  document.querySelectorAll("[data-inv]").forEach(b=>b.onclick=()=>{ selectedInv=+b.dataset.inv; renderPanels(); });
  const sel=S.inv[selectedInv];
  $("invsel").innerHTML = sel ? `選取：<span class="r-${sel.rar}">【${sel.rarName}】${sel.icon||""}${sel.name}</span>（${SLOTNAME[sel.slot||"weapon"]}）約 ${sel.price} 金${affixText(sel)}` : "尚未選取物品";
  { const matName=id=>MATERIALS[id].icon+MATERIALS[id].name;
    $("craft").innerHTML=
      `材料：${Object.entries(MATERIALS).map(([id,m])=>`${m.icon}${m.name} <b>${S.mats[id]||0}</b>`).join("｜")}<br>`+
      `<small>分解得材料：白=鐵片x2、綠=鐵片x4+精鋼x1、藍=精鋼x4+秘銀x1、紫=秘銀x4+龍鱗片x1、紅=秘銀x6+龍鱗片x4（另得少量金幣）</small><br>`+
      Object.entries(CRAFT_RECIPES).map(([rar,r])=>`【${r.rarName}裝】成功率 ${Math.round(r.rate*100)}%｜${Object.entries(r.mats).map(([k,n])=>`${matName(k)}x${n}`).join("＋")}＋${r.gold}金<br>`+
        ["weapon","armor","accessory"].map(slot=>
          `<button data-craft="${rar}:${slot}">合成${r.rarName}${SLOTNAME[slot]}</button>`).join("")).join("<br>")+
      `<br><small>失敗：金幣全耗、材料耗一半（無條件進位）。合成裝帶隨機詞綴。已成功合成 ${S.crafts||0} 次</small>`;
    document.querySelectorAll("[data-craft]").forEach(b=>b.onclick=()=>{
      const [rar,slot]=b.dataset.craft.split(":"); craftItem(rar,slot); });
    $("appearance").innerHTML=
      `稱號：${titleNameOf()?"【"+titleNameOf()+"】":"（未佩戴）"}<br>`+
      TITLES.map(t=>t.test()
        ?`<button data-title="${t.id}">${S.title===t.id?"✅":""}【${t.name}】</button>`
        :`<button disabled title="${t.desc}">🔒${t.name}</button>`).join(" ")+
      ` <button data-title="">卸下稱號</button><br>`+
      `<small>${TITLES.filter(t=>!t.test()).map(t=>`${t.name}：${t.desc}`).join("｜")||"稱號全解鎖！"}</small><br>`+
      `色票（披風/盔甲主色）：`+
      PALETTES.map(pa=>`<button data-palette="${pa.id}">${S.palette===pa.id?"✅":""}${pa.color?`<i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${pa.color}"></i>`:""}${pa.name}${S.palettes.includes(pa.id)?"":`（${pa.cost}金）`}</button>`).join(" ")+
      `<br><small>武器光效：強化 +7 微光、+9 明亮光暈、+11 強光＋粒子</small>`;
    document.querySelectorAll("[data-title]").forEach(b=>b.onclick=()=>{
      S.title=b.dataset.title; SFX.equip();
      log(S.title?`🏷️ 稱號佩戴：【${titleNameOf()}】`:"🏷️ 已卸下稱號"); save(); renderPanels(); });
    document.querySelectorAll("[data-palette]").forEach(b=>b.onclick=()=>{
      const pa=PALETTES.find(x=>x.id===b.dataset.palette);
      if(!S.palettes.includes(pa.id)){
        if(S.gold<pa.cost) return log(`金幣不足，解鎖【${pa.name}】需 ${pa.cost} 金`);
        S.gold-=pa.cost; S.palettes.push(pa.id); log(`🎨 解鎖色票【${pa.name}】，-${pa.cost} 金`); }
      S.palette=pa.id; SFX.equip(); save(); renderPanels(); });
  }
  $("shop").innerHTML=`藥水 ${S.potions} 瓶｜瞬移卷 ${S.scrolls} 張｜印章 ${S.seal}（5 印章換刻印裝備箱，保底綠裝）`;
  const entries=Object.entries(S.codex);
  $("codex").innerHTML=entries.length?entries.map(([n,k])=>`${n}：${k} 隻${k>=3?" ✅ 血條顯示":"（3 隻解鎖血條）"}`).join("<br>")
    :"擊殺怪物累積圖鑑，專注刷同一隻效率最高。";
  $("party").innerHTML = allies.length ? allies.map(a=>
    `${a.icon} ${a.name}（${a.role==="healer"?"治療":a.role==="tank"?"前排":"輸出"}）HP ${Math.floor(a.hp)}/${a.max}`).join("<br>") +
    `<br>組隊經驗加成 +${S.party.length*10}%`
    : "尚未組隊。招募 NPC 夥伴一起打怪/攻城，補師會自動治療你。";
  $("guild").innerHTML = S.guild ?
    `【${S.guild.name}】Lv.${S.guild.level}｜貢獻 ${S.guild.contrib}/${S.guild.level*100}<br>全盟增益 攻擊 +${Math.min(15,S.guild.level*2)}%｜成員 ${S.guild.members.join("、")}`
    : "尚未加入血盟。君主 10 級＋5000 金可創盟（測試版門檻，正式版 20 級＋50000），或直接加入 NPC 血盟。";
  $("siege").innerHTML = siege ?
    `攻城進行中：${siege.phase==="tower"?"摧毀守護塔":siege.phase==="crown"?"拾取冠冕":"守住冠冕"}`
    : `目前城主：【${S.castleOwner}】｜你的攻城勝場 ${S.siegeWins}<br>流程：摧毀守護塔→拾取冠冕→守住 60 秒（測試版）。需先有血盟，建議組隊＋15 級。`;
  const today=new Date().toDateString();
  $("dungeon").innerHTML=dungeonRun?`副本進行中：第 ${dungeonRun.floor} 層，剩餘怪物 ${monsters.length}`
    :`3 層＋最終 BOSS，通關獎勵金幣/鑽石/印章＋專屬裝備<br>今日次數 ${S.dungeonDate===today?S.dungeonCount:0}/3，建議 15 級＋組隊`;
  const wbLeft=Math.max(0,Math.ceil((S.worldBossAt-Date.now())/1000));
  $("worldboss").innerHTML=monsters.some(m=>m.worldBoss)?"🐲 蒼穹古龍討伐進行中！"
    :wbLeft>0?`下次刷新約 ${Math.floor(wbLeft/60)}:${String(wbLeft%60).padStart(2,"0")}｜討伐次數 ${S.worldBossKills}`
    :`蒼穹古龍可挑戰！討伐成功拍賣分紅＋鑽石｜討伐次數 ${S.worldBossKills}`;
  const cardList=Object.entries(S.cards||{});
  const gList=Object.entries(S.guardians||{});
  $("collection").innerHTML=
    `怪物卡 ${cardList.length} 種（攻擊 +${Math.min(10,cardList.length*0.5).toFixed(1)}%）${cardList.length?"："+cardList.map(([n,c])=>`${n}x${c}`).join("、"):"（打怪 18% 掉卡）"}<br>`+
    `守護精靈：${gList.length?gList.map(([n,star])=>{const g=GUARDIANS.find(x=>x[0]===n);
      return `<button data-guardian="${n}">${g?g[1]:""}${n} ${"★".repeat(star)}${S.guardianEquipped===n?"（出戰）":""}</button>`;}).join(" "):"尚未擁有，抽取獲得"}<br>`+
    `成就：${ACHIEVEMENTS.map(a=>`${S.achievements.includes(a.id)?"✅":a.test()?"🎁":"⬜"}${a.name}`).join("、")}`;
  document.querySelectorAll("[data-guardian]").forEach(b=>b.onclick=()=>{
    S.guardianEquipped=b.dataset.guardian; SFX.equip();
    log(`🧚 守護精靈【${S.guardianEquipped}】出戰`); save(); renderPanels(); });
  if(!marketListings.length) refreshMarket();
  const hist=S.marketHistory, spark=hist.map(v=>v>=115?"📈":v<=85?"📉":"➡️").join("");
  $("market").innerHTML=
    `行情指數 ${hist[hist.length-1]||100} ${spark}<br>`+
    marketListings.map((l,i)=>`<span class="r-${l.item.rar}">【${l.item.rarName}】${l.item.icon}${l.item.name}</span>${affixText(l.item)} ${l.price}金（${l.seller}） <button data-buy="${i}">購買</button>`).join("<br>")+
    `<br><small>市價賣出選取物品：行情好時賣更賺（抽 5% 稅）</small>`;
  document.querySelectorAll("[data-buy]").forEach(b=>b.onclick=()=>{
    const l=marketListings[+b.dataset.buy]; if(!l)return;
    if(S.gold<l.price) return log("金幣不足");
    S.gold-=l.price; S.inv.push(l.item); marketListings.splice(+b.dataset.buy,1);
    ensureWeekly(); S.weeklyMarket++;
    SFX.coin(); log(`📈 交易所買入【${l.item.rarName}】${l.item.name}，-${l.price} 金`);
    save(); renderPanels(); });
  ensureDaily();
  $("daily").innerHTML=
    `簽到連續 ${S.signinStreak} 天${S.signinDate===new Date().toDateString()?"（今日已簽）":""}<br>`+
    DAILY.map(d=>`${S.dailyClaimed.includes(d.id)?"✅":d.get()>=d.need?"🎁":"⬜"} ${d.name} ${Math.min(d.get(),d.need)}/${d.need}`).join("<br>");
  ensureWeekly(); ensurePass();
  $("weekly").innerHTML=WEEKLY.map(w=>`${S.weeklyClaimed.includes(w.id)?"✅":w.get()>=w.need?"🎁":"⬜"} ${w.name} ${Math.min(w.get(),w.need)}/${w.need}（${rewardText(w.reward)}）`).join("<br>")+
    `<br><small>台灣時間週一 00:00 重置</small>`;
  const tier=passTierOf(), nextExp=tier<PASS_TIERS.length?PASS_TIERS[tier].exp:null;
  $("pass").innerHTML=`賽季 ${S.passSeason}｜第 ${tier}/10 階｜經驗 ${S.passExp}${nextExp?`（下一階 ${nextExp}）`:"（已滿階）"}<br>`+
    PASS_TIERS.map((t,i)=>`${S.passClaimed.includes(i+1)?"✅":tier>=i+1?"🎁":"⬜"}${i+1}`).join(" ")+
    `<br><small>擊殺+1、委託+5、副本通關+30、每日領取每項+20、每週領取每項+80；每月 1 日重置</small>`;
  const prevExp=tier>0?PASS_TIERS[tier-1].exp:0;
  $("passbar").style.width=(nextExp?Math.min(100,Math.max(0,(S.passExp-prevExp)/(nextExp-prevExp)*100)):100)+"%";
  $("passtext").textContent=nextExp?`通行證 ${S.passExp}/${nextExp}`:"通行證已滿階";
  const claimable=DAILY.filter(d=>d.get()>=d.need&&!S.dailyClaimed.includes(d.id)).length
    +WEEKLY.filter(w=>w.get()>=w.need&&!S.weeklyClaimed.includes(w.id)).length
    +PASS_TIERS.filter((t,i)=>tier>=i+1&&!S.passClaimed.includes(i+1)).length;
  const badge=$("quest-badge"); if(badge){ badge.hidden=!claimable; badge.textContent=claimable||""; }
  const menuBtn=document.getElementById("immersive-menu");
  if(menuBtn)menuBtn.classList.toggle("has-badge",!!claimable);
  $("btn-auto").textContent="🤖 自動狩獵："+(S.auto?"開":"關");
  $("btn-bgm").textContent=AU.settings.bgm?"🎵 音樂":"🔇 音樂";
  $("btn-sound").textContent=AU.settings.sfx?"🔊 音效":"🔇 音效";
  $("zone").value=String(S.zone); $("cls").value=S.cls;
  renderSkillbar();
}
let trackCheckAt=0;
function loop(now){ const dt=Math.min(0.05,(now-last)/1000)*Feel.timeScale(); last=now;
  if(now>trackCheckAt){ trackCheckAt=now+1500; syncTrack(); }
  try{ update(dt); draw(); }
  catch(e){ // 繪圖出錯時保底：至少畫出地圖底色與角色位置，不讓畫面全空
    ctx.fillStyle="#2c4423"; ctx.fillRect(0,0,960,600);
    ctx.font="40px serif"; ctx.textAlign="center";
    for(const m of monsters) ctx.fillText(m.icon||"👹",m.x,m.y);
    ctx.fillText("⚔️",S.x,S.y);
    ctx.fillStyle="#fff"; ctx.font="14px sans-serif";
    ctx.fillText("簡易顯示模式（瀏覽器相容）",480,28);
  }
  requestAnimationFrame(loop); }

cv.addEventListener("pointerdown",e=>{
  const r=cv.getBoundingClientRect(), x=(e.clientX-r.left)*960/r.width, y=(e.clientY-r.top)*600/r.height;
  const m=monsters.find(m=>Math.hypot(m.x-x,m.y-y)<40);
  if(m){ S.target=m; log(`🎯 鎖定 ${m.name}`); } else { S.target=null; S.tx=x; S.ty=y; }
});
addEventListener("keydown",e=>{
  if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName||"")) return;
  const k=e.key.toLowerCase(); keys[k]=true;
  if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(k)) e.preventDefault();
  if(k>="1"&&k<="4") cast(+k-1);
  if(k==="e") potion(); if(k==="t") teleport();
  if(k===" "){ const m=nearest(); if(m)S.target=m; }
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
$("zone").onchange=e=>{ S.zone=+e.target.value; S.target=null; spawn(); syncTrack();
  const z=ZONES[S.zone];
  log(`🗺️ 前往 ${z.name}（${z.lv}）${S.level<z.rec?" ⚠️ 等級低於建議，先練等或帶滿藥水":""}`);
  renderPanels(); };
$("btn-new").onclick=()=>{ S=fresh($("cls").value); selectedInv=-1; spawn(); save(); renderPanels();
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
  S.questKills=0; S.questTier=Math.min(5,S.questTier+1); S.questNeed=10*S.questTier; save(); renderPanels(); };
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

$("btn-dungeon").onclick=startDungeon;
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
    ["quest",["主線","委託","每日","每週","通行證","副本","世界 BOSS"]],
    ["social",["組隊","血盟","攻城"]],
    ["more",["紀錄"]]];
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
})();
S=load(); syncAllies(); spawn(); renderPanels();
log("👋 歡迎來到蒼穹盟約單機測試版 v1.4。組隊、加血盟，然後挑戰攻城！");
requestAnimationFrame(loop);
