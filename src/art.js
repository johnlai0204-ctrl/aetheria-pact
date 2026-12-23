"use strict";
/* 蒼穹盟約 程序美術共用檔（零外部資源）— 多人版 online.html 使用；
   單機版 src/game.js 內含同一套繪圖邏輯，兩邊獨立不互相破壞。 */
const Art = (() => {
const ART_CLASSES = { knight:{color:"#f59e0b"}, ranger:{color:"#4ade80"},
  warlock:{color:"#c084fc"}, monarch:{color:"#ffd970"} };
function seededRand(seed){ let x=seed||1; return ()=>{ x=(x*1103515245+12345)%2147483648; return x/2147483648; }; }
function shadow(ctx,x,y,w){ ctx.fillStyle="rgba(0,0,0,.32)";
  ctx.beginPath(); ctx.ellipse(x,y+6,w,w*0.32,0,0,7); ctx.fill(); }
function shade(hex,f){ const n=parseInt(hex.slice(1),16);
  const r=Math.min(255,((n>>16)&255)*f),g=Math.min(255,((n>>8)&255)*f),b=Math.min(255,(n&255)*f);
  return `rgb(${r|0},${g|0},${b|0})`; }
function rr(c,x,y,w,h,r){ c.beginPath();
  if(c.roundRect) c.roundRect(x,y,w,h,r); else c.rect(x,y,w,h); } // 舊版 Safari 相容
let mapCache={key:"",cv:null};
function drawMapLayer(z, mode){
  const key=mode==="siege"?"siege":mode==="dungeon"?"dungeon":z.id;
  if(mapCache.key===key) return mapCache.cv;
  const cv=document.createElement("canvas"); cv.width=960; cv.height=600;
  const c=cv.getContext("2d"), rnd=seededRand(key.length*997+(z.rec||7)*131);
  const base=mode==="siege"?"#3a2a2e":mode==="dungeon"?"#1b3049":z.bg;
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
  const kind=mode==="siege"?"siege":mode==="dungeon"?"dungeon":z.id;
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
function drawHero(ctx,x,y,cls,bob,face=1,opts={}){
  const col=opts.color||(ART_CLASSES[cls]||ART_CLASSES.knight).color, t=Date.now()/160;
  shadow(ctx,x,y+4,22);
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
  const atkAge=(Date.now()-(opts.atkAt||0))/1000;
  const swing=atkAge<0.28?Math.sin(atkAge/0.28*Math.PI)*1.9:0;
  ctx.save(); ctx.translate(18,-20+Math.sin(t*2)*2);
  ctx.rotate(0.5+Math.sin(t*2)*0.08-swing);
  // 武器光效：稀有度底光＋強化分段（+7 微光、+9 明亮光暈、+11 強光+粒子）
  const rarGlow={green:"rgba(74,222,128,.85)",blue:"rgba(96,165,250,.9)",
    purple:"rgba(192,132,252,.95)",red:"rgba(248,113,113,1)"}[opts.weaponRar];
  const plus=opts.weaponPlus||0;
  const glowCol=rarGlow||"rgba(250,204,21,.95)";
  if(rarGlow||plus>=7){
    const tier=plus>=11?3:plus>=9?2:plus>=7?1:0;
    ctx.strokeStyle=glowCol; ctx.lineCap="round";
    ctx.lineWidth=tier===3?11:tier===2?8:tier===1?6.5:6;
    ctx.globalAlpha=(tier===3?0.75:tier===2?0.62:tier===1?0.45:0.4)+0.25*Math.sin(Date.now()/200);
    ctx.beginPath(); ctx.moveTo(0,2); ctx.lineTo(0,-28); ctx.stroke();
    if(tier>=2){ ctx.lineWidth=3; ctx.globalAlpha=0.85;
      ctx.beginPath(); ctx.moveTo(0,2); ctx.lineTo(0,-28); ctx.stroke(); }
    ctx.globalAlpha=1;
    if(tier===3){ // 強光粒子（時間函數定位，不配置物件，手機效能可控）
      ctx.fillStyle=glowCol;
      for(let i=0;i<7;i++){ const ph=(Date.now()/420+i/7)%1;
        ctx.globalAlpha=1-ph;
        ctx.beginPath();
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
function drawMonster(ctx,m,now,playerX=480){
  const kind=monKind(m), sc=m.boss?1.55:1;
  const bob=Math.sin(now/280+m.x)*2.2;
  let hash=0; for(const ch of m.name) hash=(hash*31+ch.charCodeAt(0))%997;
  const col=MON_PALETTE[hash%MON_PALETTE.length];
  shadow(ctx,m.x,m.y+4,24*sc);
  const lunge=m.atkAt&&now-m.atkAt<260?Math.sin((now-m.atkAt)/260*Math.PI)*14:0;
  const ldx=playerX>m.x?lunge:-lunge;
  const kb=now<m.flashUntil?6:0;
  ctx.save(); ctx.translate(m.x+ldx+(playerX>m.x?-kb:kb),m.y+bob); ctx.scale(sc*(playerX<m.x?-1:1),sc);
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
return { drawMapLayer, drawHero, drawMonster, seededRand, shadow, shade, rr };
})();
if (typeof module !== "undefined") module.exports = Art;
