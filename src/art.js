"use strict";
/* 蒼穹盟約 程序美術共用檔（零外部資源）— 多人版 online.html 與單機版 src/game.js 共用；
   v3.3 角色與怪物精緻化：表情/髮束披風物理感/技能姿勢/武器殘影、寵物與怪物待機小動作、
   警戒逃跑受擊/BOSS 登場狂暴/死亡水彩消散/連擊與稀有掉落光柱（純前端、時間函數、數量封頂）；
   v3.2 天氣＋晝夜（src/weather.js 環境狀態餵入光影層）；v3.1 光影氛圍包：接觸/長投影、環境光、動態光、色彩分級、前景景深（純前端渲染）；
   v2.6 大世界：野外地圖 2140x1340（約舊 960x600 的 5 倍面積）＋鏡頭跟隨捲動；
   副本/攻城維持 960x600 全圖呈現。水彩暈染 blob＋柔和描邊＋粉彩色＋紙紋暖色（原創設計）。 */
const Art = (() => {
const ART_CLASSES = { knight:{color:"#e63b2e"}, ranger:{color:"#3fae2a"},
  warlock:{color:"#b79ce0"}, monarch:{color:"#f4c95d"} };
function seededRand(seed){ let x=seed||1; return ()=>{ x=(x*1103515245+12345)%2147483648; return x/2147483648; }; }
/* ===== v3.1 光影核心：離屏柔光/陰影精靈快取＋特效密度 =====
   靜態光斑/陰影/光暈共用 128px 徑向精靈，以 drawImage 縮放，避免每幀大量
   createRadialGradient；Node/stub 環境無 document 時自動退回漸層繪製。 */
let lightingQuality="high";
let lightingStats={quality:"high",shadows:0,dapples:0,beams:0,sparkles:0,glows:0,
  dynamicLights:0,foreground:0,grade:0,drawOps:0};
/* v3.3 精緻化計數：只做封頂驗證與效能報告，不保存逐幀物件。 */
let detailStats={heroes:0,monsters:0,pets:0,trails:0,expressions:0,idleActions:0,
  bossFx:0,deathFx:0,combo:0,lootPillars:0,drawOps:0};
const DETAIL_CAPS={hairStrands:{high:7,low:4,off:2},trailGhosts:{high:4,low:2,off:0},
  deathBlobs:{high:14,low:7,off:4},deathDust:{high:18,low:9,off:0},
  bossRings:{high:3,low:2,off:1},lootSparkles:{high:14,low:7,off:0},
  steam:{high:6,low:3,off:0},panic:{high:5,low:3,off:0}};
function detailCap(name,q){ const c=DETAIL_CAPS[name]; return c?c[normalizeQuality(q)]:0; }
function getDetailStats(){ return {...detailStats,caps:DETAIL_CAPS}; }
const softSpriteCache=new Map();
function normalizeQuality(q){ return q==="off"||q===0?"off":q==="low"||q===0.35?"low":"high"; }
function qualityScale(q){ q=normalizeQuality(q==null?lightingQuality:q);
  return q==="off"?0:q==="low"?0.35:1; }
function setLightingQuality(q){ lightingQuality=normalizeQuality(q); return lightingQuality; }
function getLightingQuality(){ return lightingQuality; }
function beginLightingFrame(q){ setLightingQuality(q);
  lightingStats={quality:lightingQuality,shadows:0,dapples:0,beams:0,sparkles:0,glows:0,
    dynamicLights:0,foreground:0,grade:0,drawOps:0};
  detailStats={heroes:0,monsters:0,pets:0,trails:0,expressions:0,idleActions:0,
    bossFx:0,deathFx:0,combo:0,lootPillars:0,drawOps:0};
  return lightingStats; }
function getLightingStats(){ return {...lightingStats,queuedLights:dynamicLights.length,
  spriteCache:softSpriteCache.size}; }
function softSprite(color){
  if(softSpriteCache.has(color))return softSpriteCache.get(color);
  let sprite=null;
  try{
    if(typeof document!=="undefined"&&document.createElement){
      sprite=document.createElement("canvas"); sprite.width=sprite.height=128;
      const g=sprite.getContext("2d");
      const grad=g.createRadialGradient(64,64,2,64,64,64);
      grad.addColorStop(0,color); grad.addColorStop(0.42,color);
      grad.addColorStop(1,"rgba(255,255,255,0)");
      // 以 alpha 遮罩上色：先畫色塊，再用 destination-in 套徑向 alpha
      g.fillStyle=color; g.fillRect(0,0,128,128);
      g.globalCompositeOperation="destination-in";
      const mask=g.createRadialGradient(64,64,2,64,64,64);
      mask.addColorStop(0,"rgba(0,0,0,1)"); mask.addColorStop(0.45,"rgba(0,0,0,.72)");
      mask.addColorStop(1,"rgba(0,0,0,0)"); g.fillStyle=mask; g.fillRect(0,0,128,128);
      void grad;
    }
  }catch(e){ sprite=null; }
  softSpriteCache.set(color,sprite); return sprite;
}
function drawSoftEllipse(ctx,x,y,rx,ry,color,alpha=1,rotation=0){
  if(alpha<=0||rx<=0||ry<=0)return;
  lightingStats.drawOps++;
  const sprite=softSprite(color);
  ctx.save(); ctx.globalAlpha*=Math.max(0,Math.min(1,alpha));
  if(sprite&&ctx.drawImage){
    ctx.translate(x,y); if(rotation)ctx.rotate(rotation);
    ctx.drawImage(sprite,-rx,-ry,rx*2,ry*2);
  }else{
    ctx.translate(x,y); if(rotation)ctx.rotate(rotation); ctx.scale(1,ry/rx);
    const grad=ctx.createRadialGradient(0,0,1,0,0,rx);
    grad.addColorStop(0,color); grad.addColorStop(0.48,color);
    grad.addColorStop(1,"rgba(255,255,255,0)");
    ctx.fillStyle=grad; ctx.beginPath(); ctx.arc(0,0,rx,0,7); ctx.fill();
  }
  ctx.restore();
}
/* 接觸陰影：光源固定右上，影子往左下延伸；lift 越高影子越大越淡（跳躍/受擊）。 */
function shadow(ctx,x,y,w,opts={}){
  const lift=Math.max(0,opts.lift||0), q=normalizeQuality(opts.quality);
  const baseAlpha=opts.alpha==null?0.34:opts.alpha;
  const fade=Math.max(0.42,1-lift/34), spread=1+Math.min(0.55,lift/42);
  lightingStats.shadows++;
  if(q==="off"){
    drawSoftEllipse(ctx,x-w*0.08,y+6,w*0.92,w*0.3,"rgba(74,58,86,1)",baseAlpha*0.72*fade,-0.08);
    return;
  }
  // 長尾（統一光源方向）＋核心接觸面，兩層柔邊不糊成一團
  drawSoftEllipse(ctx,x-w*(0.34+lift*0.012),y+7+lift*0.08,
    w*1.18*spread,w*0.34*spread,"rgba(74,58,86,1)",baseAlpha*0.5*fade,-0.16);
  drawSoftEllipse(ctx,x-w*0.06,y+6,w*0.78*spread,w*0.27*spread,
    "rgba(62,48,78,1)",baseAlpha*fade,-0.05);
}
function longShadow(ctx,x,y,w,h,opts={}){
  const q=normalizeQuality(opts.quality); if(q==="off")return;
  const len=w*0.9+h*0.52, alpha=(opts.alpha==null?0.24:opts.alpha)*(q==="low"?0.72:1);
  lightingStats.shadows++;
  drawSoftEllipse(ctx,x-len*0.42,y+h*0.07,len*0.72,Math.max(7,w*0.3),
    "rgba(74,58,86,1)",alpha,-0.24);
  drawSoftEllipse(ctx,x-w*0.12,y+5,w*0.82,Math.max(6,w*0.27),
    "rgba(62,48,78,1)",alpha*1.35,-0.06);
}
function shade(hex,f){ const n=parseInt(hex.slice(1),16);
  const r=Math.min(255,((n>>16)&255)*f),g=Math.min(255,((n>>8)&255)*f),b=Math.min(255,(n&255)*f);
  return `rgb(${r|0},${g|0},${b|0})`; }
function rr(c,x,y,w,h,r){ c.beginPath();
  if(c.roundRect) c.roundRect(x,y,w,h,r); else c.rect(x,y,w,h); } // 舊版 Safari 相容
/* ===== 水彩小工具（柔和描邊、暈染色塊）===== */
const INK="rgba(38,26,18,.88)";           // v5.8 美式卡通粗描邊
function ell(c,cx,cy,rx,ry,col,a){ c.save(); if(a!=null)c.globalAlpha=a;
  c.fillStyle=col; c.beginPath(); c.ellipse(cx,cy,rx,ry,0,0,7); c.fill(); c.restore(); }
function circ(c,cx,cy,r,col,a){ ell(c,cx,cy,r,r,col,a); }
function blob(c,cx,cy,r,col,a,seed){ c.save(); if(a!=null)c.globalAlpha=a;
  c.fillStyle=col; c.beginPath();
  for(let i=0;i<=14;i++){ const t=i/14*Math.PI*2;
    const rad=r*(1+0.16*Math.sin(t*3+seed)+0.09*Math.cos(t*5+seed*2));
    const px=cx+Math.cos(t)*rad, py=cy+Math.sin(t)*rad*0.82;
    i?c.lineTo(px,py):c.moveTo(px,py); }
  c.closePath(); c.fill(); c.restore(); }
function wline(c,x1,y1,x2,y2,col,w,a){ c.save(); if(a!=null)c.globalAlpha=a;
  c.strokeStyle=col; c.lineWidth=w; c.lineCap="round";
  c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2); c.stroke(); c.restore(); }
function softStroke(c,w){ c.strokeStyle=INK; c.lineWidth=(w||1.6)*1.7; c.stroke(); } // v5.8 粗描邊
/* v3.3 動畫小工具：全部以時間函數求值，不建立逐幀陣列/粒子物件。 */
const clamp01=v=>Math.max(0,Math.min(1,v));
const smooth01=v=>{ v=clamp01(v); return v*v*(3-2*v); };
function hashSeed(v){ let h=2166136261; const s=String(v==null?"aetheria":v);
  for(let i=0;i<s.length;i++){ h^=s.charCodeAt(i); h=Math.imul(h,16777619); }
  return (h>>>0)%10000/10000; }
function cyclePulse(nowMs,periodSec,startSec,durSec,seed=0){
  const c=((nowMs/1000+seed*periodSec)%periodSec+periodSec)%periodSec;
  if(c<startSec||c>startSec+durSec)return 0;
  return Math.sin((c-startSec)/durSec*Math.PI); }
function blinkAmount(nowMs,seed=0){
  return cyclePulse(nowMs,3.7,3.42,0.22,seed); }
function critFloaterScale(ageSec,crit){
  if(!crit)return 1+0.3*Math.exp(-Math.max(0,ageSec)*11); // v8.1 傷害數字彈跳
  const a=Math.max(0,ageSec);
  return 1+0.72*Math.exp(-a*7)*Math.abs(Math.cos(a*18))+(a<0.16?0.28*(1-a/0.16):0); }
function drawWeaponTrail(ctx,angle,length,color,progress,quality){
  const ghosts=detailCap("trailGhosts",quality);
  if(!ghosts||progress<=0||progress>=1)return 0;
  ctx.save(); ctx.lineCap="round"; ctx.globalCompositeOperation="lighter";
  for(let i=1;i<=ghosts;i++){
    const a=angle-i*0.22, alpha=(1-progress)*0.34*(1-i/(ghosts+1));
    ctx.globalAlpha=alpha; ctx.strokeStyle=color; ctx.lineWidth=7-i*1.1;
    ctx.beginPath(); ctx.moveTo(Math.sin(a)*8,-Math.cos(a)*8);
    ctx.lineTo(Math.sin(a)*length,-Math.cos(a)*length); ctx.stroke();
    detailStats.trails++; detailStats.drawOps++;
  }
  ctx.restore(); return ghosts;
}
const RARITY_FX={white:"#e8dcc0",green:"#86cc62",blue:"#7fc8e8",
  purple:"#c4b0e8",red:"#ff8fa8"};
function drawLootPillar(ctx,x,y,rarity,ageMs,quality){
  const q=normalizeQuality(quality), color=RARITY_FX[rarity]||RARITY_FX.purple;
  const life=2600, p=clamp01(ageMs/life); if(p>=1)return 0;
  const fade=Math.min(1,ageMs/180)*(1-smooth01((ageMs-1900)/700));
  ctx.save(); ctx.globalCompositeOperation="lighter";
  const h=150+Math.sin(ageMs/260)*8, w=rarity==="red"?30:23;
  const grad=ctx.createLinearGradient(0,y-h,0,y+8);
  grad.addColorStop(0,"rgba(255,255,255,0)"); grad.addColorStop(0.35,color);
  grad.addColorStop(1,"rgba(255,255,255,0)");
  ctx.globalAlpha=0.42*fade; ctx.fillStyle=grad;
  ctx.beginPath(); ctx.moveTo(x-w*0.28,y-h); ctx.lineTo(x+w*0.28,y-h);
  ctx.lineTo(x+w,y+8); ctx.lineTo(x-w,y+8); ctx.closePath(); ctx.fill();
  ctx.globalAlpha=0.75*fade; ctx.strokeStyle=color; ctx.lineWidth=2.4;
  for(let i=0;i<2;i++){ const rp=((ageMs/900)+i*0.5)%1;
    ctx.beginPath(); ctx.ellipse(x,y+4,16+rp*30,8+rp*15,0,0,7); ctx.stroke(); }
  const sparks=detailCap("lootSparkles",q);
  ctx.fillStyle="#fff8ea";
  for(let i=0;i<sparks;i++){ const ph=(ageMs/1150+i/Math.max(1,sparks))%1;
    const sx=x+Math.sin(i*2.39+ageMs/420)*(10+ph*18), sy=y-ph*h;
    ctx.globalAlpha=fade*(1-ph)*0.95;
    ctx.beginPath(); ctx.arc(sx,sy,1.5+ph*1.8,0,7); ctx.fill(); }
  ctx.restore();
  detailStats.lootPillars++; detailStats.drawOps+=3+sparks;
  return 3+sparks;
}
function drawDeathDissolve(ctx,x,y,ageMs,opts={}){
  const q=normalizeQuality(opts.quality), life=opts.boss?1250:900;
  const p=clamp01(ageMs/life); if(p>=1)return 0;
  const seed=hashSeed(opts.name||opts.kind||"monster");
  const base=opts.color||MON_PALETTE[Math.floor(seed*MON_PALETTE.length)];
  const blobs=detailCap("deathBlobs",q), dust=detailCap("deathDust",q);
  const scale=opts.boss?1.55:1, ease=1-Math.pow(1-p,2);
  ctx.save();
  if(opts.boss&&ageMs<780)drawFxSprite(ctx,"boss-explosion",x,y-52,
    150+190*clamp01(ageMs/780),0.95*(1-ageMs/780),ageMs/2600); // v7.4 BOSS 死亡爆炸
  for(let i=0;i<blobs;i++){
    const a=seed*19+i*2.399, dist=(8+i*2.1)*ease*scale;
    const bx=x+Math.cos(a)*dist, by=y-24*scale+Math.sin(a)*dist*0.45-p*(34+i%4*7)*scale;
    const r=(13-i*0.45)*(1-p*0.55)*scale;
    blob(ctx,bx,by,Math.max(2,r),i%3?base:"#fff3d6",(1-p)*0.62,seed*10+i);
  }
  ctx.globalCompositeOperation="lighter"; ctx.fillStyle="#ffe9a8";
  for(let i=0;i<dust;i++){
    const ph=(p*1.25+i/Math.max(1,dust))%1, a=seed*31+i*2.7;
    const dx=x+Math.cos(a)*(10+ph*42)*scale;
    const dy=y-12*scale-ph*(58+(i%5)*9)*scale;
    ctx.globalAlpha=(1-ph)*(1-p)*0.9;
    ctx.beginPath(); ctx.arc(dx,dy,1.2+ph*2.2,0,7); ctx.fill();
  }
  ctx.globalAlpha=(1-p)*0.5; ctx.strokeStyle=base; ctx.lineWidth=2.4;
  ctx.beginPath(); ctx.ellipse(x,y+4,(18+p*48)*scale,(9+p*24)*scale,0,0,7); ctx.stroke();
  ctx.restore();
  detailStats.deathFx++; detailStats.drawOps+=blobs+dust+1;
  return blobs+dust+1;
}
/* v7.4 BOSS 演出包：警示圈/光柱/震波/狂暴火焰/王冠/爪擊/傳送門/爆炸 */
function drawFxSprite(ctx,name,x,y,h,alpha=1,angle=0){
  if(!spriteReady(name))return false;
  const img=SPRITES[name], w=h*img.naturalWidth/img.naturalHeight;
  ctx.save(); ctx.globalAlpha=Math.max(0,Math.min(1,alpha));
  ctx.translate(x,y); ctx.rotate(angle); ctx.drawImage(img,-w/2,-h/2,w,h); ctx.restore();
  return true;
}
function drawBossAura(ctx,x,y,now=Date.now(),opts={}){
  const q=normalizeQuality(opts.quality); if(q==="off")return 0;
  const t=now/1000, enraged=!!opts.enraged; let ops=0;
  // 地面警示圈（常駐，狂暴時更快脈動）
  const pulse=1+Math.sin(t*(enraged?7:3.2))*0.045;
  if(drawFxSprite(ctx,"boss-warning",x,y+4,118*pulse,enraged?0.72:0.5,Math.sin(t*0.7)*0.03))ops++;
  if(enraged){ // 狂暴火焰環墊在身體後方
    if(drawFxSprite(ctx,"boss-enrage",x,y-42,176+Math.sin(t*9)*10,0.82,Math.sin(t*2.2)*0.04))ops++;
    drawSoftEllipse(ctx,x,y-52,82,76,"rgba(239,68,68,1)",0.20+0.08*Math.sin(t*9)); ops++;
  }
  return ops;
}
function drawBossEntrance(ctx,x,y,name,ageMs,opts={}){
  const q=normalizeQuality(opts.quality), life=2400, p=clamp01(ageMs/life);
  if(p>=1)return 0;
  const fade=Math.min(1,ageMs/180)*(1-smooth01((ageMs-1800)/600));
  const rings=detailCap("bossRings",q); let ops=0;
  ctx.save();
  if(q!=="off"){ ctx.globalCompositeOperation="lighter";
    const grad=ctx.createLinearGradient(0,y-230,0,y+10);
    grad.addColorStop(0,"rgba(255,240,190,0)"); grad.addColorStop(0.55,"rgba(255,217,112,.55)");
    grad.addColorStop(1,"rgba(255,240,190,0)");
    ctx.globalAlpha=fade*0.7; ctx.fillStyle=grad;
    ctx.beginPath(); ctx.moveTo(x-18,y-230); ctx.lineTo(x+18,y-230);
    ctx.lineTo(x+58,y+10); ctx.lineTo(x-58,y+10); ctx.closePath(); ctx.fill(); ops++; }
  ctx.globalCompositeOperation="source-over";
  if(q!=="off"){ // v7.4 警示圈→光柱→震波→傳送門
    const warnP=clamp01(ageMs/700);
    drawFxSprite(ctx,"boss-warning",x,y+5,90+150*warnP,fade*(1-warnP*0.35),0); ops++;
    drawFxSprite(ctx,"boss-pillar",x,y-105,245,fade*0.92,0); ops++;
    if(ageMs>320){ const sp=clamp01((ageMs-320)/900);
      drawFxSprite(ctx,"boss-shockwave",x,y+4,120+190*sp,fade*(1-sp)*0.9,0); ops++; }
    if(opts.world)drawFxSprite(ctx,"boss-portal",x,y-78,190,fade*0.55,ageMs/1400); ops++;
  }
  for(let i=0;i<rings;i++){ const rp=clamp01(ageMs/850-i*0.16);
    ctx.globalAlpha=fade*(1-rp)*0.85; ctx.strokeStyle=i?"#e86a5e":"#f4c95d";
    ctx.lineWidth=4-i; ctx.beginPath();
    ctx.ellipse(x,y+6,24+rp*118,12+rp*59,0,0,7); ctx.stroke(); ops++; }
  if(opts.banner!==false&&name){
    const slide=smooth01(ageMs/360), bx=480, by=72+slide*16;
    ctx.globalAlpha=fade;
    ctx.fillStyle=opts.enrage?"rgba(69,10,10,.92)":"rgba(24,16,12,.90)";
    rr(ctx,bx-205,by-32,410,64,16); ctx.fill();
    ctx.strokeStyle=opts.enrage?"#ef4444":"#f4c95d"; ctx.lineWidth=2.6; ctx.stroke();
    drawFxSprite(ctx,"boss-crown",bx-168,by,52,fade,0);
    drawFxSprite(ctx,"boss-crown",bx+168,by,52,fade,0);
    ctx.textAlign="center"; ctx.fillStyle=opts.enrage?"#fca5a5":"#ffe9a8";
    ctx.font="bold 13px sans-serif";
    ctx.fillText(opts.enrage?"🔥 BOSS 狂暴":opts.world?"🐲 世界 BOSS 登場":"👑 BOSS 登場",bx,by-9);
    ctx.font="bold 25px sans-serif"; ctx.fillStyle="#fff8ea";
    ctx.fillText(String(name),bx,by+19); ops+=5;
  }
  ctx.restore();
  detailStats.bossFx++; detailStats.drawOps+=ops;
  return ops;
}
function drawCombo(ctx,count,ageMs,opts={}){
  if(count<3||ageMs>2600)return 0;
  const q=normalizeQuality(opts.quality);
  const pop=1+0.38*Math.exp(-ageMs/180)*Math.abs(Math.cos(ageMs/90));
  const fade=ageMs>1900?1-(ageMs-1900)/700:1;
  const x=opts.x==null?842:opts.x, y=opts.y==null?96:opts.y;
  ctx.save(); ctx.translate(x,y); ctx.scale(pop,pop); ctx.globalAlpha=Math.max(0,fade);
  ctx.textAlign="center";
  ctx.font="bold 34px sans-serif"; ctx.lineWidth=6;
  ctx.strokeStyle="rgba(255,250,238,.95)"; ctx.strokeText(count+" 連擊",0,0);
  ctx.fillStyle=count>=15?"#d94f4f":count>=8?"#e8845a":"#d99a2b";
  ctx.fillText(count+" 連擊",0,0);
  if(q==="high"){ ctx.fillStyle="#ffd970";
    for(let i=0;i<6;i++){ const a=ageMs/260+i*1.047;
      ctx.globalAlpha=fade*0.75; ctx.beginPath();
      ctx.arc(Math.cos(a)*58,Math.sin(a)*18-10,2.4,0,7); ctx.fill(); } }
  ctx.restore();
  detailStats.combo++; detailStats.drawOps+=q==="high"?8:2;
  return q==="high"?8:2;
}
/* ===== 等角投影＋大世界鏡頭（v2.6）=====
   野外世界 2140x1340（面積約舊 960x600 的 4.98 倍），鏡頭跟隨角色捲動：
   sx=480+((x-y)-(cx-cy))*0.62，sy=300+((x+y)-(cx+cy))*0.31（菱形約 2:1）。
   副本/攻城小場景 960x600 用 fit 模式整圖呈現（舊投影公式）。
   分區：南村莊安全區 / 中西部練功區 / 東部菁英區 / 北部 BOSS 區。 */
const Iso = (() => {
  const W=3424,H=2144,SW=960,SH=600,SCALE=1.24; // v8.15 地圖擴大 // v5.7 地圖放大一倍（0.62→1.24）
  const SAFE={x:1712,y:1792,r:320}, BOSS_POS={x:1712,y:384};
  const REGIONS={safe:{id:"safe",name:"村莊安全區",icon:"🏠"},
    training:{id:"training",name:"練功區",icon:"🌿"},
    elite:{id:"elite",name:"菁英區",icon:"⚔️"},
    boss:{id:"boss",name:"BOSS 區",icon:"👑"}};
  const isSafe=(x,y)=>Math.hypot(x-SAFE.x,y-SAFE.y)<=SAFE.r;
  const regionAt=(x,y)=> isSafe(x,y)?REGIONS.safe
    : (y<=688&&x>=1040&&x<=2384)?REGIONS.boss
    : x>=2320?REGIONS.elite:REGIONS.training;
  const clampWorld=(x,y,small)=>({x:Math.max(24,Math.min((small?SW:W)-24,x)),
    y:Math.max(24,Math.min((small?SH:H)-24,y))});
  const project=(x,y,cam)=>{
    if(cam&&cam.fit){ const u=x/SW,v=y/SH;
      return {x:480+(u-v)*430+(cam.x||0), y:64+(u+v)*218+(cam.y||0)}; }
    const s=(cam&&cam.scale)||SCALE, cx=cam&&cam.cx!=null?cam.cx:W/2,
      cy=cam&&cam.cy!=null?cam.cy:H/2;
    return {x:480+((x-y)-(cx-cy))*s, y:300+((x+y)-(cx+cy))*s/2}; };
  const unproject=(sx,sy,cam)=>{
    if(cam&&cam.fit){ const a=(sx-(cam.x||0)-480)/430,b=(sy-(cam.y||0)-64)/218,
        u=(a+b)/2,v=(b-a)/2; return {x:u*SW,y:v*SH}; }
    const s=(cam&&cam.scale)||SCALE, cx=cam&&cam.cx!=null?cam.cx:W/2,
      cy=cam&&cam.cy!=null?cam.cy:H/2;
    const dxy=(sx-480)/s+(cx-cy), sum=(sy-300)/(s/2)+(cx+cy);
    return {x:(sum+dxy)/2, y:(sum-dxy)/2}; };
  const depth=(x,y)=>x+y;
  const sortByDepth=list=>list.slice().sort((p,q)=>depth(p.x,p.y)-depth(q.x,q.y));
  /* 螢幕方向（搖桿/鍵盤）→ 世界方向：搖桿上 = 畫面上方移動，無側漂 */
  const screenVecToWorld=(dx,dy)=>{ if(!dx&&!dy)return{dx:0,dy:0};
    const mag=Math.min(1,Math.hypot(dx,dy));
    const dxy=dx/SCALE, sum=dy/(SCALE/2);
    let wx=(sum+dxy)/2, wy=(sum-dxy)/2; const n=Math.hypot(wx,wy)||1;
    return {dx:wx/n*mag, dy:wy/n*mag}; };
  /* 鏡頭平滑跟隨＋邊界夾制；傳送/換圖距離過大時直接吸附，避免長距離滑動 */
  const cameraFor=(px,py,prev,opts)=>{
    if(opts&&opts.fit)return{fit:true,x:0,y:0};
    const tx=px, ty=py; // v8.17 鏡頭以主角為中心：舊夾制在地圖邊角會把主角推到畫面角落
    if(!prev||prev.fit||prev.cx==null||Math.hypot(tx-prev.cx,ty-prev.cy)>650)
      return{cx:tx,cy:ty,scale:SCALE};
    return{cx:prev.cx+(tx-prev.cx)*0.16, cy:prev.cy+(ty-prev.cy)*0.16, scale:SCALE}; };
  const inView=(p,margin=140)=>p.x>-margin&&p.x<960+margin&&p.y>-margin&&p.y<600+margin;
  /* 小地圖映射（160x100 平面俯視）：世界<->小地圖，點擊自動走路用 */
  const worldToMinimap=(x,y,small)=>({x:x/(small?SW:W)*160, y:y/(small?SH:H)*100});
  const minimapToWorld=(mx,my,small)=>clampWorld(mx/160*(small?SW:W),my/100*(small?SH:H),small);
  return {W,H,SW,SH,SCALE,SAFE,BOSS_POS,REGIONS,isSafe,regionAt,clampWorld,
    project,unproject,depth,sortByDepth,screenVecToWorld,cameraFor,inView,
    worldToMinimap,minimapToWorld};
})();
/* ===== v2.1 水彩場景配色（4 地圖＋副本＋攻城）===== */
const ISO_PALETTES={
  // 試煉平原＝夏日草原：藍天積雨雲、水彩綠意、紅瓦小屋
  plain:{sky:["#7ca9d1","#adc3dc","#cfc7c7"],sun:"#cec6a8",hills:["#8caa96","#70967a","#5b856b"],
    tile:"#77a26b",tile2:"#679a5d",wash:["#89b07d","#a9bf9b","#629358"],path:"#bcb4b2",
    edge:"#7a6351",edge2:"#635140",accent:"#9c5d4b",detail:"grass"},
  // 蛙沼澤＝晨霧濕地：柔和藍綠、水窪反光、蘆葦螢火蟲
  swamp:{sky:["#9bb5cb","#bac6d4","#cfc9cb"],sun:"#d0ccc6",hills:["#86a2a2","#6c918d","#537c78"],
    tile:"#6c9482",tile2:"#5d8573",wash:["#8daea2","#a4bcb6","#7aa098"],path:"#b3ada5",
    edge:"#676f5d",edge2:"#515948",accent:"#467b79",detail:"reed"},
  // 古鎮廢墟＝黃昏石鎮：暖橘石牆、藤蔓、燈火
  ruin:{sky:["#c4a68b","#c9b39f","#cfc5c9"],sun:"#ccb299",hills:["#ac8b75","#9b755d","#84644e"],
    tile:"#a49181",tile2:"#968472",wash:["#b3a393","#8a9e7e","#ae9884"],path:"#baaea4",
    edge:"#7a6351",edge2:"#635140",accent:"#9c5d4b",detail:"vine"},
  // 熔火礦坑＝晚霞礦山：暖紅岩壁、熔岩柔光、水晶
  mine:{sky:["#bf8d84","#c6a69d","#cdbfc1"],sun:"#cbab97",hills:["#9e746e","#895951","#6f443e"],
    tile:"#937369",tile2:"#86655b",wash:["#a58478","#9e746e","#b49587"],path:"#b6a098",
    edge:"#705147",edge2:"#5b4139",accent:"#b25b51",detail:"crystal"},
  // 副本＝海底神殿水彩藍
  dungeon:{sky:["#6f9fc2","#8fb4d2","#bcc8da"],sun:"#c1cfe5",hills:["#5d88aa","#467295","#355d80"],
    tile:"#6e94b0",tile2:"#6087a3",wash:["#8fb0ca","#a6c0d8","#7ba2be"],path:"#b2bfc7",
    edge:"#516983",edge2:"#40566c",accent:"#c188a6",detail:"coral"},
  // 雲端花園＝雲海花田：粉彩天空、彩虹、花田、浮島
  cloud:{sky:["#91b3da","#bdc7e3","#cfc5de"],sun:"#d0cabc",hills:["#a6b8b4","#8caa96","#749b7a"],
    tile:"#8bad82",tile2:"#7da273",wash:["#a9bf9b","#cfb5d1","#cdc59f"],path:"#cfc5c7",
    edge:"#bdb4b8",edge2:"#b0a49f",accent:"#c188a6",detail:"flower"},
  // 星空溫泉鄉＝夜空溫泉：深藍夜空、蒸氣、燈籠暖光
  onsen:{sky:["#27335e","#3d4b82","#655992"],sun:"#cfc7c7",hills:["#333d67","#273156","#1f2742"],
    tile:"#4c577f",tile2:"#424e71",wash:["#596792","#73679f","#487c9f"],path:"#a49690",
    edge:"#303859",edge2:"#272d47",accent:"#c9946e",detail:"steam"},
  // 攻城＝夕陽城堡
  siege:{sky:["#c09585","#c9aca0","#cfc5c9"],sun:"#ccb299",hills:["#9f7f75","#8b655b","#705147"],
    tile:"#939d79",tile2:"#869069",wash:["#a8b697","#8a9e7e","#b5b19d"],path:"#bcb4b2",
    edge:"#7a6351",edge2:"#635140",accent:"#a6464e",detail:"grass"},
  // 競技場＝水彩圓形競技場：暖砂場地、觀眾席、彩旗（v3.0）
  arena:{sky:["#c4a68b","#cbbbad","#cfc9cb"],sun:"#cdbfa0",hills:["#ac8b75","#9b755d","#84644e"],
    tile:"#b6a08c",tile2:"#ad957a",wash:["#c1ac9c","#c8bab0","#b8a088"],path:"#c4bab0",
    edge:"#84644e",edge2:"#6c513f",accent:"#a6464e",detail:"grass"}};
function isoPoly(c,pts,fill,stroke){ c.beginPath();
  pts.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y)); c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();} }
/* ===== v3.1 各場景光影色溫（暗部藍紫、亮部暖金，各圖專屬）===== */
const LIGHT_PROFILES={
  plain:{warm:"rgba(255,214,140,1)",cool:"rgba(92,110,190,1)",beam:0.16,dapple:0.13,
    gradeWarm:0.10,gradeCool:0.10,fog:"rgba(220,242,250,1)",shadowAlpha:0.30},
  swamp:{warm:"rgba(214,244,214,1)",cool:"rgba(64,128,150,1)",beam:0.10,dapple:0.10,
    gradeWarm:0.05,gradeCool:0.15,fog:"rgba(205,238,232,1)",shadowAlpha:0.26},
  ruin:{warm:"rgba(255,178,110,1)",cool:"rgba(96,82,150,1)",beam:0.15,dapple:0.11,
    gradeWarm:0.14,gradeCool:0.11,fog:"rgba(248,214,178,1)",shadowAlpha:0.32},
  mine:{warm:"rgba(255,150,96,1)",cool:"rgba(86,62,112,1)",beam:0.07,dapple:0.06,
    gradeWarm:0.15,gradeCool:0.12,fog:"rgba(240,190,160,1)",shadowAlpha:0.34},
  dungeon:{warm:"rgba(168,226,245,1)",cool:"rgba(38,74,140,1)",beam:0.09,dapple:0.07,
    gradeWarm:0.04,gradeCool:0.18,fog:"rgba(150,205,230,1)",shadowAlpha:0.30},
  cloud:{warm:"rgba(255,226,190,1)",cool:"rgba(130,140,220,1)",beam:0.14,dapple:0.12,
    gradeWarm:0.09,gradeCool:0.09,fog:"rgba(235,242,255,1)",shadowAlpha:0.24},
  onsen:{warm:"rgba(255,196,120,1)",cool:"rgba(54,66,140,1)",beam:0.06,dapple:0.05,
    gradeWarm:0.10,gradeCool:0.17,fog:"rgba(150,160,220,1)",shadowAlpha:0.34},
  siege:{warm:"rgba(255,190,120,1)",cool:"rgba(96,82,150,1)",beam:0.13,dapple:0.10,
    gradeWarm:0.13,gradeCool:0.11,fog:"rgba(248,220,190,1)",shadowAlpha:0.32},
  arena:{warm:"rgba(255,224,160,1)",cool:"rgba(110,110,180,1)",beam:0.15,dapple:0.09,
    gradeWarm:0.11,gradeCool:0.08,fog:"rgba(255,240,210,1)",shadowAlpha:0.30}};
function sceneKey(z,mode){
  return mode==="arena"?"arena":mode==="siege"?"siege":mode==="onsen"?"onsen"
    :mode==="dungeon"?"dungeon":(z&&z.id)||"plain";
}
function lightProfile(z,mode){ return LIGHT_PROFILES[sceneKey(z,mode)]||LIGHT_PROFILES.plain; }
function hash2(i,j,seed=0){ let x=(i*73856093)^(j*19349663)^(seed*83492791);
  x=(x^(x>>13))*1274126177; return ((x^(x>>16))>>>0)/4294967295; }
/* 造景長投影：在實體繪製前一次畫完（地面層），不覆蓋角色/怪物。 */
const SCENERY_SHADOW={house:[42,76],tower:[28,104],oak:[54,118],tree:[40,82],
  willow:[42,82],deadtree:[30,72],pillar:[24,76],wall:[42,42],crystal:[26,48],
  coral:[28,38],stand:[118,70],banner:[24,88],gate:[74,92],lamp:[20,58],
  chevaux:[32,32],flag:[24,62],windmill:[40,96],floatisland:[38,54],
  lanternpost:[24,62],bamboo:[30,66],rock:[30,30],hotspring:[46,18],
  fence:[38,34],signpost:[18,52],portal:[52,96],pond:[44,16],
  flowerbed:[40,18],cloudpuff:[48,14],lava:[38,44],fountain:[42,54],stall:[42,58]};
let shadowLayerCache={key:"",cx:null,cy:null,fit:false,canvas:null,count:0};
function drawSceneryShadows(ctx,z,mode,cam,opts={}){
  const q=normalizeQuality(opts.quality); if(q==="off")return 0;
  const prof=lightProfile(z,mode);
  const visible=[];
  for(const item of (opts.scenery||isoScenery(z,mode))){
    const dim=SCENERY_SHADOW[item.kind]; if(!dim)continue;
    const p=Iso.project(item.x,item.y,cam);
    if(Iso.inView(p,190))visible.push({item,p,dim});
  }
  // 低密度只畫最高的造景投影（建築/樹優先），上限 72；高密度上限 170
  visible.sort((a,b)=>b.dim[1]-a.dim[1]);
  const list=visible.slice(0,q==="low"?72:170);
  const renderInto=(target,offsetX=0,offsetY=0)=>{
    for(const {item,p,dim} of list){
      const sc=item.s||1;
      longShadow(target,p.x+offsetX,p.y+3+offsetY,dim[0]*sc,dim[1]*sc,
        {quality:q,alpha:prof.shadowAlpha*(q==="low"?0.8:1)});
    }
  };
  // 靜態陰影離屏快取：鏡頭小幅移動只平移貼圖，位移過大/換場景才重畫
  try{
    if(typeof document!=="undefined"&&document.createElement&&ctx.drawImage){
      const key=sceneKey(z,mode)+"|"+q+"|"+(cam&&cam.fit?"fit":"world");
      const refNow=Iso.project(1000,700,cam);
      const refOld=shadowLayerCache.canvas
        ?Iso.project(1000,700,shadowLayerCache.fit?{fit:true,x:0,y:0}
          :{cx:shadowLayerCache.cx,cy:shadowLayerCache.cy,scale:Iso.SCALE}):null;
      const dx=refOld?refNow.x-refOld.x:0, dy=refOld?refNow.y-refOld.y:0;
      if(shadowLayerCache.key!==key||!shadowLayerCache.canvas||Math.abs(dx)>72||Math.abs(dy)>72){
        const layer=document.createElement("canvas"); layer.width=960; layer.height=600;
        renderInto(layer.getContext("2d"));
        shadowLayerCache={key,cx:cam&&cam.cx,cy:cam&&cam.cy,fit:!!(cam&&cam.fit),
          canvas:layer,count:list.length};
        lightingStats.shadowCacheMisses=(lightingStats.shadowCacheMisses||0)+1;
        ctx.drawImage(layer,0,0); lightingStats.drawOps++;
      }else{
        ctx.drawImage(shadowLayerCache.canvas,dx,dy); lightingStats.drawOps++;
        lightingStats.shadowCacheHits=(lightingStats.shadowCacheHits||0)+1;
      }
      return shadowLayerCache.count;
    }
  }catch(e){ /* 退回直接繪製 */ }
  renderInto(ctx);
  return list.length;
}
/* 環境光：地面樹影光斑（世界格確定性，捲動不閃爍）＋斜射光柱＋水面波光。
   數量依特效密度封頂；低密度約 1/3，關閉完全跳過。 */
function drawEnvironmentLight(ctx,z,mode,cam,now=Date.now(),opts={}){
  const q=normalizeQuality(opts.quality); if(q==="off")return {dapples:0,beams:0,sparkles:0};
  const key=sceneKey(z,mode), prof=lightProfile(z,mode), t=now/1000;
  const env=opts.env||null; // v3.2：夜晚/雨天壓低陽光光斑與光柱
  const sunMul=env?Math.max(0.08,(1-env.darkness*0.85)*
    (env.weather.id==="rain"||env.weather.id==="storm"?0.3:
     env.weather.id==="cloudy"||env.weather.id==="fog"?0.55:1)):1;
  const cap=q==="low"?{dapple:16,beam:2,sparkle:12}:{dapple:42,beam:4,sparkle:30};
  let dapples=0,beams=0,sparkles=0;
  // 樹影斑駁：以世界格 hash 決定位置/大小，風吹時緩慢晃動
  const corners=[[0,0],[960,0],[0,600],[960,600]].map(([sx,sy])=>Iso.unproject(sx,sy,cam));
  const minX=Math.min(...corners.map(p=>p.x))-180,maxX=Math.max(...corners.map(p=>p.x))+180;
  const minY=Math.min(...corners.map(p=>p.y))-180,maxY=Math.max(...corners.map(p=>p.y))+180;
  const cell=190;
  ctx.save(); ctx.globalCompositeOperation="lighter";
  for(let j=Math.floor(minY/cell);j<=Math.floor(maxY/cell)&&dapples<cap.dapple;j++)
    for(let i=Math.floor(minX/cell);i<=Math.floor(maxX/cell)&&dapples<cap.dapple;i++){
      const h=hash2(i,j,key.length*17); if(h<0.34)continue;
      const wx=(i+h)*cell, wy=(j+hash2(j,i,9))*cell;
      const p=Iso.project(wx,wy,cam); if(!Iso.inView(p,90))continue;
      const sway=Math.sin(t*0.9+h*12)*7, swayY=Math.cos(t*0.7+h*9)*3;
      const a=prof.dapple*(0.55+0.45*Math.sin(t*1.3+h*20))*(q==="low"?0.8:1)*sunMul;
      drawSoftEllipse(ctx,p.x+sway,p.y+swayY,34+h*54,13+h*20,prof.warm,a,-0.22);
      dapples++;
    }
  // 斜射光柱：自右上灑落，緩慢漂移；夜/副本改淡藍月光柱
  const beamCount=key==="mine"||key==="onsen"?Math.min(2,cap.beam):cap.beam;
  for(let i=0;i<beamCount;i++){
    const drift=Math.sin(t*0.16+i*1.7)*36;
    const x=650+i*118+drift, w=54+i*17;
    const grad=ctx.createLinearGradient(x,0,x-260,600);
    const col=key==="onsen"||key==="dungeon"?"168,205,255":"255,226,160";
    grad.addColorStop(0,`rgba(${col},${prof.beam*sunMul})`);
    grad.addColorStop(0.55,`rgba(${col},${prof.beam*0.42*sunMul})`);
    grad.addColorStop(1,`rgba(${col},0)`);
    ctx.fillStyle=grad; ctx.beginPath();
    ctx.moveTo(x,-20); ctx.lineTo(x+w,-20); ctx.lineTo(x+w-300,620); ctx.lineTo(x-300,620);
    ctx.closePath(); ctx.fill(); lightingStats.drawOps++; beams++;
  }
  ctx.restore();
  // 水面波光：釣魚點＋水窪/溫泉造景＋水晶/熔岩閃點（封頂）
  const points=[];
  for(const n of (opts.nodes||[])) if(n.kind==="fish")points.push({x:n.x,y:n.y,kind:"water"});
  for(const item of (opts.scenery||isoScenery(z,mode))){
    if(["pond","hotspring","crystal","lava","coral"].includes(item.kind))
      points.push({x:item.x,y:item.y,kind:item.kind});
  }
  ctx.save(); ctx.globalCompositeOperation="lighter"; ctx.lineCap="round";
  for(const pt of points){
    if(sparkles>=cap.sparkle)break;
    const p=Iso.project(pt.x,pt.y,cam); if(!Iso.inView(p,90))continue;
    const base=hash2(Math.round(pt.x),Math.round(pt.y),31);
    const glints=q==="low"?2:3;
    for(let k=0;k<glints&&sparkles<cap.sparkle;k++){
      const ph=(t*0.7+base+k/glints)%1, tw=Math.sin(ph*Math.PI);
      if(tw<0.25)continue;
      const gx=p.x+Math.sin(base*40+k*2.4)*24, gy=p.y-4+Math.cos(base*31+k*1.9)*7;
      const len=5+tw*13;
      ctx.strokeStyle=pt.kind==="lava"?"rgba(255,190,110,.95)"
        :pt.kind==="crystal"?"rgba(220,240,255,.95)":"rgba(255,252,220,.95)";
      ctx.globalAlpha=tw*0.85; ctx.lineWidth=1.6;
      ctx.beginPath(); ctx.moveTo(gx-len,gy); ctx.lineTo(gx+len,gy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(gx,gy-len*0.36); ctx.lineTo(gx,gy+len*0.36); ctx.stroke();
      lightingStats.drawOps+=2; sparkles++;
    }
  }
  ctx.restore(); ctx.globalAlpha=1;
  lightingStats.dapples+=dapples; lightingStats.beams+=beams; lightingStats.sparkles+=sparkles;
  return {dapples,beams,sparkles};
}
/* 暖光暈染：燈籠/窗戶/壁爐感造景、熔岩、水晶、珊瑚自發光。
   實體之後以 lighter 疊加，數量封頂（高 20／低 8）。 */
const GLOW_KINDS={lamp:["rgba(255,205,120,1)",54,-44],lanternpost:["rgba(255,196,110,1)",62,-40],
  house:["rgba(255,220,150,1)",66,-34],tower:["rgba(255,220,150,1)",52,-58],
  gate:["rgba(255,214,150,1)",82,-72],banner:["rgba(255,220,170,1)",42,-70],
  crystal:["rgba(190,225,255,1)",52,-28],lava:["rgba(255,150,90,1)",64,-8],
  coral:["rgba(255,180,205,1)",48,-18],hotspring:["rgba(170,225,245,1)",66,-14],
  windmill:["rgba(255,226,170,1)",54,-48]};
function drawAmbientGlows(ctx,z,mode,cam,now=Date.now(),opts={}){
  const q=normalizeQuality(opts.quality); if(q==="off")return 0;
  const cap=q==="low"?8:20, t=now/1000; let drawn=0;
  const glowBoost=opts.env?1+opts.env.darkness*1.35:1; // v3.2 夜晚燈籠/窗戶更亮
  const visible=[];
  for(const item of (opts.scenery||isoScenery(z,mode))){
    const g=GLOW_KINDS[item.kind]; if(!g)continue;
    const p=Iso.project(item.x,item.y,cam);
    if(Iso.inView(p,150))visible.push({item,p,g});
  }
  visible.sort((a,b)=>b.g[1]-a.g[1]);
  ctx.save(); ctx.globalCompositeOperation="lighter";
  for(const {item,p,g} of visible.slice(0,cap)){
    const sc=item.s||1, flicker=0.86+0.14*Math.sin(t*5.2+(item.seed||0)*17);
    drawSoftEllipse(ctx,p.x,p.y+g[2]*sc,g[1]*sc,g[1]*0.72*sc,g[0],
      (q==="low"?0.16:0.22)*flicker*glowBoost);
    drawn++;
  }
  ctx.restore(); lightingStats.glows+=drawn; return drawn;
}
/* 動態光佇列：技能/爆擊/升級光柱/煙火/傳送。世界座標、數量上限 24，
   以 lighter 合成照亮周圍環境；特效關閉時不入列。 */
const dynamicLights=[];
const MAX_DYNAMIC_LIGHTS=24;
function addLight(light={}){
  if(normalizeQuality(light.quality)==="off"||lightingQuality==="off")return null;
  const now=light.t||Date.now();
  const entry={x:light.x||0,y:light.y||0,color:light.color||"rgba(255,224,160,1)",
    radius:Math.max(24,Math.min(340,light.radius||110)),
    strength:Math.max(0.05,Math.min(1,light.strength==null?0.5:light.strength)),
    life:Math.max(80,Math.min(2400,light.life||520)),t:now,
    pillar:!!light.pillar,groundY:light.groundY};
  dynamicLights.push(entry);
  while(dynamicLights.length>MAX_DYNAMIC_LIGHTS)dynamicLights.shift();
  return entry;
}
function clearDynamicLights(){ dynamicLights.length=0; }
function drawDynamicLights(ctx,cam,now=Date.now(),opts={}){
  const q=normalizeQuality(opts.quality);
  for(let i=dynamicLights.length-1;i>=0;i--)
    if(now-dynamicLights[i].t>dynamicLights[i].life)dynamicLights.splice(i,1);
  if(q==="off"||!dynamicLights.length)return 0;
  const list=q==="low"?dynamicLights.slice(-10):dynamicLights;
  let drawn=0;
  ctx.save(); ctx.globalCompositeOperation="lighter";
  for(const L of list){
    const age=(now-L.t)/L.life, fade=Math.sin(Math.min(1,age)*Math.PI);
    const p=Iso.project(L.x,L.y,cam);
    if(!Iso.inView(p,L.radius+80))continue;
    const gy=L.groundY==null?p.y:Iso.project(L.x,L.groundY,cam).y;
    // 地面光暈（照亮周圍環境）
    drawSoftEllipse(ctx,p.x,gy,L.radius,L.radius*0.46,L.color,
      L.strength*fade*(q==="low"?0.72:1));
    // 核心亮點
    drawSoftEllipse(ctx,p.x,p.y-24,L.radius*0.42,L.radius*0.42,L.color,
      L.strength*0.75*fade);
    if(L.pillar){ // 升級/傳送光柱
      const h=210*(0.7+0.3*fade), w=L.radius*0.34;
      const grad=ctx.createLinearGradient(0,gy-h,0,gy);
      grad.addColorStop(0,"rgba(255,255,255,0)");
      grad.addColorStop(0.35,L.color); grad.addColorStop(1,L.color);
      ctx.save(); ctx.globalAlpha=L.strength*0.5*fade; ctx.fillStyle=grad;
      ctx.beginPath();
      ctx.moveTo(p.x-w*0.45,gy); ctx.lineTo(p.x-w*0.2,gy-h);
      ctx.lineTo(p.x+w*0.2,gy-h); ctx.lineTo(p.x+w*0.45,gy);
      ctx.closePath(); ctx.fill(); ctx.restore(); lightingStats.drawOps++;
      ctx.save(); ctx.globalAlpha=L.strength*0.55*fade;
      ctx.strokeStyle=L.color; ctx.lineWidth=2.4;
      ctx.beginPath(); ctx.ellipse(p.x,gy,w*(1+age*1.6),w*0.42*(1+age*1.6),0,0,7);
      ctx.stroke(); ctx.restore(); lightingStats.drawOps++;
    }
    drawn++;
  }
  ctx.restore(); lightingStats.dynamicLights+=drawn; return drawn;
}
/* 色彩分級：上暖下冷漸層＋藍紫暗角＋暖金中心，強度克制不糊畫面。 */
function drawColorGrade(ctx,z,mode,now=Date.now(),opts={}){
  const q=normalizeQuality(opts.quality); if(q==="off")return 0;
  const prof=lightProfile(z,mode), mul=q==="low"?0.62:1;
  const env=opts.env||null; // v3.2 晝夜：以環境 darkness/warm 取代真實小時判斷
  const nightMul=env?1+env.darkness*0.55:1;
  const warmMul=env?1+env.warm*0.9:1;
  ctx.save();
  const lin=ctx.createLinearGradient(0,0,0,600);
  lin.addColorStop(0,prof.warm.replace(",1)",`,${prof.gradeWarm*mul*warmMul})`));
  lin.addColorStop(0.48,"rgba(255,250,238,0)");
  lin.addColorStop(1,prof.cool.replace(",1)",`,${prof.gradeCool*mul*nightMul})`));
  ctx.fillStyle=lin; ctx.fillRect(0,0,960,600);
  const rad=ctx.createRadialGradient(480,292,250,480,300,690);
  rad.addColorStop(0,prof.warm.replace(",1)",`,${0.05*mul*warmMul})`));
  rad.addColorStop(0.62,"rgba(255,250,238,0)");
  rad.addColorStop(1,prof.cool.replace(",1)",`,${0.16*mul*nightMul})`));
  ctx.fillStyle=rad; ctx.fillRect(0,0,960,600);
  ctx.restore(); lightingStats.grade++; lightingStats.drawOps+=2; return 1;
}
/* 前景景深＋遠景霧化：只在畫面邊緣，不擋戰鬥中心。 */
function drawForeground(ctx,z,mode,cam,now=Date.now(),opts={}){
  const q=normalizeQuality(opts.quality); if(q==="off")return 0;
  const key=sceneKey(z,mode), prof=lightProfile(z,mode), t=now/1000;
  let drawn=0;
  // 遠景大氣透視霧帶（上緣）
  ctx.save();
  for(let i=0;i<(q==="low"?1:2);i++){
    const fy=34+i*44+Math.sin(t*0.22+i*2)*5;
    drawSoftEllipse(ctx,480+Math.sin(t*0.12+i)*70,fy,560,34+i*12,prof.fog,
      (key==="onsen"||key==="dungeon"?0.16:0.11)*(q==="low"?0.7:1));
    drawn++;
  }
  ctx.restore();
  // 邊緣前景：草叢/花朵/竹影/珊瑚/砂草（依場景），左右下角與上緣葉影
  const count=q==="low"?14:30;
  const cols={plain:["#5da84e","#86cc62","#ff9eb5"],swamp:["#5f9c72","#8fc7a8","#fff3a6"],
    ruin:["#a8c686","#86cc62","#f2c48d"],mine:["#c98a72","#e8a87c","#ffd166"],
    cloud:["#86cc62","#ffd9e8","#fff3a6"],dungeon:["#f2a0b5","#7fc4de","#a8ddef"],
    onsen:["#5e9c62","#8fc7a8","#ffb36b"],siege:["#a8c686","#e8dcc0","#e86a5e"],
    arena:["#d8b67e","#e8c48d","#d94f4f"],rift:["#7c6bd9","#a78bfa","#67e8f9"]}[key]||["#86cc62"];
  ctx.save(); ctx.lineCap="round";
  for(let i=0;i<count;i++){
    const side=i%2?1:-1, h=hash2(i,key.length,77);
    const edgeX=side<0?h*118:960-h*118;
    const baseY=600-h*46, sway=Math.sin(t*1.5+i*1.7)*4;
    const len=26+h*54;
    ctx.strokeStyle=cols[i%cols.length]; ctx.globalAlpha=0.26+h*0.24;
    ctx.lineWidth=3+h*3.4;
    ctx.beginPath(); ctx.moveTo(edgeX,baseY+8);
    ctx.quadraticCurveTo(edgeX-side*8+sway,baseY-len*0.55,
      edgeX-side*(14+h*18)+sway,baseY-len);
    ctx.stroke(); lightingStats.drawOps++;
    if(i%4===0){ circ(ctx,edgeX-side*(14+h*18)+sway,baseY-len,3+h*3,
      cols[(i+2)%cols.length],0.75); lightingStats.drawOps++; }
    drawn++;
  }
  // 上緣垂葉/竹影（只壓邊角）
  const topCount=q==="low"?5:10;
  for(let i=0;i<topCount;i++){
    const side=i%2?1:-1,h=hash2(i,99,key.length);
    const x=side<0?h*150:960-h*150, sway=Math.sin(t*1.1+i)*5;
    drawSoftEllipse(ctx,x+sway,-14-h*16,34+h*30,22+h*18,cols[i%cols.length],
      0.34+h*0.2,side*0.35);
    ell(ctx,x-side*12+sway,2+h*16,10+h*8,5+h*4,cols[(i+1)%cols.length],0.4);
    lightingStats.drawOps++; drawn++;
  }
  ctx.restore(); ctx.globalAlpha=1;
  lightingStats.foreground+=drawn; return drawn;
}
/* v7.5 地圖氛圍細節包：各地圖專屬環境粒子（背景層、低透明、不遮戰鬥）
   平原落葉花瓣、沼澤泡泡螢火蟲、廢墟灰塵、礦坑火星、雲端花瓣、
   星淵碎片、副本泡泡、溫泉蒸氣、攻城火星灰塵、競技場塵瓣。 */
const AMBIENCE={
  plain:["amb-leaf","amb-petal","amb-leaf","amb-firefly"],
  swamp:["amb-bubble","amb-firefly","amb-bubble","amb-leaf"],
  ruin:["amb-dust","amb-leaf","amb-dust","amb-petal"],
  mine:["amb-ember","amb-dust","amb-ember","amb-shard"],
  cloud:["amb-petal","amb-leaf","amb-petal","amb-steam"],
  rift:["amb-shard","amb-shard","amb-bubble","amb-ember"],
  skytemple:["amb-firefly","amb-petal","amb-steam","amb-firefly"],
  dungeon:["amb-bubble","amb-shard","amb-bubble","amb-steam"],
  onsen:["amb-steam","amb-petal","amb-steam","amb-firefly"],
  siege:["amb-ember","amb-dust","amb-ember","amb-leaf"],
  arena:["amb-dust","amb-petal","amb-dust","amb-leaf"]};
function drawAmbientMotes(ctx,z,mode,now=Date.now(),opts={}){
  const q=normalizeQuality(opts.quality); if(q==="off")return 0;
  const key=sceneKey(z,mode);
  const night=opts.env?opts.env.darkness:0;
  const count=Math.round((q==="low"?9:26)*(night>0.55?1.5:1));
  const kinds=AMBIENCE[key]||AMBIENCE.plain;
  const t=now/1000;
  ctx.save();
  for(let i=0;i<count;i++){
    const kind=kinds[i%kinds.length];
    const h1=hash2(i,key.length,31), h2=hash2(i,17,key.length), h3=hash2(i,53,7);
    let x=(h1*960+t*(6+h3*10)*(kind==="amb-dust"?1.6:1))%1020-30;
    let y=(h2*600)%600, size=14+h3*14, alpha=0.34+h2*0.26, angle=0;
    if(kind==="amb-bubble"){ y=620-((h2*640+t*(22+h3*26))%660);
      x+=Math.sin(t*1.6+i)*10; size=12+h3*16; alpha=0.30+h2*0.30; }
    else if(kind==="amb-steam"){ y=620-((h2*640+t*(16+h3*18))%660);
      x+=Math.sin(t*0.9+i*1.7)*16; size=26+h3*24; alpha=0.20+h2*0.20; angle=Math.sin(t*0.7+i)*0.25; }
    else if(kind==="amb-ember"){ y=620-((h2*640+t*(34+h3*42))%660);
      x+=Math.sin(t*3+i*2.1)*8; size=10+h3*12;
      alpha=(0.38+h2*0.34)*(0.72+0.28*Math.sin(t*9+i*3)); angle=-0.5; }
    else if(kind==="amb-firefly"){ x=(h1*960+Math.sin(t*0.55+i*1.93)*46+960)%960;
      y=(h2*560+Math.cos(t*0.43+i*2.41)*34+600)%600;
      size=16+h3*12; alpha=(night>0.4?0.55:0.30)*(0.45+0.55*Math.abs(Math.sin(t*1.8+i*2.7))); }
    else if(kind==="amb-petal"||kind==="amb-leaf"){
      y=((h2*640+t*(13+h3*16))%660)-30; x+=Math.sin(t*1.25+i*1.8)*22;
      size=13+h3*13; alpha=0.34+h2*0.28; angle=t*(0.5+h3)+i; }
    else if(kind==="amb-shard"){ y=(h2*560+Math.sin(t*0.8+i*2.2)*18+600)%600;
      size=13+h3*15; alpha=0.36+h2*0.32; angle=Math.sin(t*0.9+i)*0.55; }
    else if(kind==="amb-dust"){ y=(h2*560+Math.sin(t*0.5+i)*12+600)%600;
      size=24+h3*26; alpha=0.16+h2*0.16; }
    if(!drawFxSprite(ctx,kind,x,y,size,alpha,angle)){
      ctx.globalAlpha=alpha; ctx.fillStyle="rgba(255,248,214,.92)";
      ctx.beginPath(); ctx.arc(x,y,1.8,0,7); ctx.fill();
    }
    lightingStats.drawOps++;
  }
  ctx.restore(); ctx.globalAlpha=1; return count;
}

/* ===== 地面：分塊繪製（v2.6）=====
   不再整圖離屏快取（大世界整圖快取記憶體過大）：只繪製視野內的等角地磚格
   （每格以座標種子決定明暗/暈染/細節，捲動時圖案固定不閃爍），
   每幀約 80-120 格，手機效能可控。道路/分區色塊/安全區以投影多邊形疊加。 */
const ISO_GROUND_OFF={x:0,y:0}; // 相容舊呼叫
function cellRand(seed){ let x=(seed%2147483646)+1;
  return ()=>{ x=(x*1103515245+12345)%2147483648; return x/2147483648; }; }
function drawGroundRaw(c,z,mode,cam,now=Date.now(),opts={}){
  const fxQ=normalizeQuality(opts.quality);
  const key=mode==="arena"?"arena":mode==="siege"?"siege":mode==="onsen"?"onsen":mode==="dungeon"?"dungeon":z.id;
  const pal=ISO_PALETTES[key]||ISO_PALETTES.plain;
  const small=!!(cam&&cam.fit), WW=small?Iso.SW:Iso.W, HH=small?Iso.SH:Iso.H;
  const P=(x,y)=>Iso.project(x,y,cam), t=now/1000;
  // 天空（世界外區域）＋太陽/月亮＋雲（視差慢速）
  const bg=c.createLinearGradient(0,0,0,600);
  bg.addColorStop(0,pal.sky[0]); bg.addColorStop(0.45,pal.sky[1]); bg.addColorStop(1,pal.sky[2]);
  c.fillStyle=bg; c.fillRect(0,0,960,600);
  const par=small?0:(cam.cx*0.015); // v8.0 雲視差放慢且不跳格
  const env=opts.env||null; // v3.2 晝夜天空：星空/月亮/太陽軌跡（weather.js）
  if(env&&typeof AetheriaWeather!=="undefined")AetheriaWeather.drawSky(c,env,now,fxQ);
  else if(fxQ!=="off")drawSoftEllipse(c,812,44,96,96,pal.sun,fxQ==="low"?0.20:0.30);
  if(!env){ circ(c,812,44,54,pal.sun,0.32); circ(c,812,44,33,"#fffbe8",0.95); }
  if(key==="onsen"){ circ(c,812,44,28,"#fdf3d8",0.95); circ(c,800,36,24,pal.sky[0],0.92);
    const rnd=cellRand(777); for(let i=0;i<110;i++)
      circ(c,rnd()*960,rnd()*240,0.8+rnd()*1.6,"#fffbe8",0.4+rnd()*0.55); }
  if(key==="cloud"){ const rb=["#f49a9a","#f7c48d","#f7e38d","#a5dd82","#8fd0f0","#c4b0e8"];
    rb.forEach((col,i)=>{ c.save(); c.globalAlpha=0.42; c.strokeStyle=col; c.lineWidth=10;
      c.beginPath(); c.arc(480-par*0.4,330,320-i*11,Math.PI*1.1,Math.PI*1.9); c.stroke(); c.restore(); }); }
  const cloudCol=env&&(env.weather.id==="rain"||env.weather.id==="storm")?"#9aa7ba"
    :env&&env.darkness>0.55?"#5a6690":env&&env.warm>0.5?"#ffd9c2":"#ffffff";
  const cloudN=env&&env.weather.id==="clear"?4:env?8:6;
  for(let i=0;i<cloudN;i++){ const cx=((i*210-par-now/60000*(env?1+env.intensity*0.15:1))%1150+1150)%1150-90, cy=30+(i*37)%64, sc=0.75+(i%3)*0.22;
    const skyName=env&&(env.weather.id==="rain"||env.weather.id==="storm")?"sky-cloud-storm"
      :env&&env.darkness>0.55?"sky-cloud-night"
      :env&&env.warm>0.5?(i%2?"sky-cloud-dusk":"sky-cloud-dawn")
      :"sky-cloud"+(1+i%4);
    if(!(spriteReady(skyName)&&drawSprite(c,skyName,cx,cy+26*sc,58*sc,false,{static:true,alpha:0.92,now}))){
      blob(c,cx,cy,40*sc,cloudCol,0.9,i*3); blob(c,cx+34*sc,cy+8,30*sc,cloudCol,0.88,i*5);
      blob(c,cx-36*sc,cy+10,26*sc,cloudCol,0.85,i*7); } }
  // 視野世界範圍（四角逆投影）→ 只畫範圍內的格
  const corners=[[0,0],[960,0],[0,600],[960,600]].map(([sx,sy])=>Iso.unproject(sx,sy,cam));
  const minX=Math.max(0,Math.min(...corners.map(q=>q.x))-160),
        maxX=Math.min(WW,Math.max(...corners.map(q=>q.x))+160),
        minY=Math.max(0,Math.min(...corners.map(q=>q.y))-160),
        maxY=Math.min(HH,Math.max(...corners.map(q=>q.y))+160);
  const GROUND_TEX={plain:"ground-grass",swamp:"ground-swamp",ruin:"ground-stone",mine:"ground-sand",
    cloud:"ground-grass",rift:"ground-stone",skytemple:"ground-stone",dungeon:"ground-stone",arena:"ground-sand",
    siege:"ground-stone",onsen:"ground-stone"};
  try{ // v6.8.1 地面貼圖防閃：快取 pattern、不用 DOMMatrix、失敗退回格子
    const texName=GROUND_TEX[key]||"ground-grass";
    if(spriteReady(texName)){
      if(!SPRITES._pat||SPRITES._patName!==texName){
        SPRITES._pat=c.createPattern(SPRITES[texName],"repeat"); SPRITES._patName=texName; }
      const pat=SPRITES._pat;
      if(pat){ c.save();
        try{
          const wp=[P(0,0),P(WW,0),P(WW,HH),P(0,HH)];
          c.beginPath(); wp.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y)); c.closePath(); c.clip();
          c.translate(-((cam?cam.cx:0)%384),-((cam?cam.cy:0)%384));
          c.globalAlpha=0.92; c.fillStyle=pat; c.fillRect(0,0,960+384,600+384);
        }finally{ c.restore(); } } }
  }catch(e){}
  const CW=small?96:107, CH=small?60:67;
  const i0=Math.floor(minX/CW), i1=Math.ceil(maxX/CW), j0=Math.floor(minY/CH), j1=Math.ceil(maxY/CH);
  const seedBase=key.length*997+(z.rec||7)*131;
  for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
    const x0=i*CW,y0=j*CH,x1=Math.min(WW,x0+CW),y1=Math.min(HH,y0+CH);
    if(x1<=0||y1<=0||x0>=WW||y0>=HH)continue;
    const rnd=cellRand(seedBase+i*73856093+j*19349663);
    const pts=[P(x0,y0),P(x1,y0),P(x1,y1),P(x0,y1)];
    isoPoly(c,pts,shade((i+j)%2?pal.tile:pal.tile2,0.94+rnd()*0.14),"rgba(255,250,238,.18)");
    const ctr=P((x0+x1)/2,(y0+y1)/2);
    if(rnd()<0.55)blob(c,ctr.x+(rnd()*40-20),ctr.y+(rnd()*16-8),26+rnd()*36,pal.wash[(i+j)%3],0.26,i*1.7+j);
    // 格內細節（草葉/花/蘆葦/水晶/珊瑚/蒸氣，依地圖）
    for(let k=0;k<4;k++){ const px=ctr.x+(rnd()*76-38), py=ctr.y+(rnd()*26-13);
      if(pal.detail==="grass"||pal.detail==="vine"||pal.detail==="flower"){
        wline(c,px,py,px+(rnd()*6-3),py-7-rnd()*8,k%3?"#5da84e":"#86cc62",2,0.75);
        if(rnd()<0.3){ for(let q=0;q<5;q++)
            circ(c,px+Math.cos(q/5*6.28)*3.2,py-5+Math.sin(q/5*6.28)*2.2,2.3,
              ["#ffffff","#ffd9e8","#fff3a6","#ff9eb5"][(i+k)%4],0.95);
          circ(c,px,py-5,1.8,"#f4c95d"); }
      } else if(pal.detail==="reed"){
        wline(c,px,py,px+(rnd()*8-4),py-13-rnd()*14,"#5f9c72",2.1,0.8);
        if(rnd()<0.22){ ell(c,px,py+2,14+rnd()*16,5.4,"rgba(210,240,248,.5)",0.75);
          if(fxQ!=="off"&&rnd()<0.5){ const tw=0.5+0.5*Math.sin(t*2.6+px*0.05);
            wline(c,px-8*tw,py,px+8*tw,py,"rgba(255,252,220,.95)",1.5,0.35+0.55*tw); } }
      } else if(pal.detail==="crystal"){
        if(rnd()<0.3){ c.fillStyle=k%2?"rgba(255,180,120,.9)":"rgba(186,230,253,.95)";
          c.beginPath(); c.moveTo(px-4,py); c.lineTo(px,py-12-rnd()*10);
          c.lineTo(px+4,py); c.closePath(); c.fill(); }
        else ell(c,px,py,4+rnd()*6,2.2,"rgba(255,250,238,.32)",0.75);
      } else if(pal.detail==="steam"){
        if(rnd()<0.3)ell(c,px,py,15+rnd()*18,6,"rgba(168,216,234,.45)",0.8);
        else if(rnd()<0.4)circ(c,px,py-6-rnd()*12,2.4+rnd()*2.6,"rgba(255,255,255,.5)",0.65);
      } else { // coral
        if(rnd()<0.26){ circ(c,px,py-4,4.2,"#f2a0b5",0.9); circ(c,px+6,py-2,3,"#f7c4d4",0.9); }
        else if(rnd()<0.4)circ(c,px,py-3,2,"rgba(255,255,255,.75)",0.75);
      } }
  }
  if(!small){
    // 分區色塊提示（菁英區暖橘、BOSS 區淡紅、安全區奶油柔光）
    isoPoly(c,[P(2320,0),P(WW,0),P(WW,HH),P(2320,HH)],"rgba(244,160,90,.10)");
    isoPoly(c,[P(1040,0),P(2384,0),P(2384,688),P(1040,688)],"rgba(232,106,94,.10)");
    const sv=P(Iso.SAFE.x,Iso.SAFE.y);
    const vg=c.createRadialGradient(sv.x,sv.y,8,sv.x,sv.y,190);
    vg.addColorStop(0,"rgba(255,244,200,.5)"); vg.addColorStop(1,"rgba(255,244,200,0)");
    c.save(); c.translate(sv.x,sv.y); c.scale(1,0.5); c.translate(-sv.x,-sv.y);
    c.fillStyle=vg; c.beginPath(); c.arc(sv.x,sv.y,190,0,7); c.fill(); c.restore();
    c.strokeStyle="rgba(201,168,106,.85)"; c.lineWidth=2.4; c.setLineDash([8,6]);
    c.beginPath(); c.ellipse(sv.x,sv.y,168,84,0,0,7); c.stroke(); c.setLineDash([]);
  }
  if(key==="arena"){
    // 圓形競技場：暖砂場心、雙色邊界環、中央盟約徽記、兩端出生點
    const ctr=P(480,300);
    ell(c,ctr.x,ctr.y,392,196,"rgba(243,226,188,.92)",1);
    c.strokeStyle="#c2553c"; c.lineWidth=7; c.globalAlpha=0.85;
    c.beginPath(); c.ellipse(ctr.x,ctr.y,392,196,0,0,7); c.stroke();
    c.strokeStyle="#f4c95d"; c.lineWidth=3;
    c.beginPath(); c.ellipse(ctr.x,ctr.y,368,184,0,0,7); c.stroke(); c.globalAlpha=1;
    ell(c,ctr.x,ctr.y,118,59,"rgba(255,250,238,.55)",1);
    c.strokeStyle="rgba(201,168,106,.8)"; c.lineWidth=2.4;
    c.beginPath(); c.ellipse(ctr.x,ctr.y,118,59,0,0,7); c.stroke();
    c.save(); c.translate(ctr.x,ctr.y); c.scale(1,0.5); c.rotate(Math.PI/4);
    c.strokeStyle="rgba(194,85,60,.65)"; c.lineWidth=5;
    c.strokeRect(-52,-52,104,104); c.restore();
    circ(c,ctr.x,ctr.y,9,"#d94f4f",0.85); circ(c,ctr.x,ctr.y,4,"#fff3c9",0.95);
    for(const sx of [300,660]){ const sp=P(sx,300);
      c.strokeStyle="rgba(94,158,196,.85)"; c.lineWidth=3; c.setLineDash([7,6]);
      c.beginPath(); c.ellipse(sp.x,sp.y,42,21,0,0,7); c.stroke(); c.setLineDash([]); }
    // 場邊彩旗串（隨風輕擺）
    const flagCols=["#f49a9a","#f7c48d","#f7e38d","#a5dd82","#8fd0f0","#c4b0e8"];
    for(let i=0;i<26;i++){ const a=i/26*Math.PI*2;
      const fx=ctr.x+Math.cos(a)*404, fy=ctr.y+Math.sin(a)*202-26+Math.sin(t*2+i)*2;
      if(fy>ctr.y+120)continue;
      c.fillStyle=flagCols[i%6]; c.globalAlpha=0.92; c.beginPath();
      c.moveTo(fx-8,fy); c.lineTo(fx+8,fy); c.lineTo(fx,fy+15); c.closePath(); c.fill(); }
    c.globalAlpha=1;
  }
  // 道路（連接村莊↔練功/菁英/BOSS；小場景單條主路）
  const roads=key==="arena"?[]:small?[[[480,600],[480,90]]]
    :[[[1712,2080],[1712,384]],[[352,1216],[3088,1216]],[[1712,1216],[896,1616]],[[1712,1216],[2592,1616]]];
  c.lineCap="round"; c.lineJoin="round";
  for(const road of roads){
    c.strokeStyle=pal.path; c.globalAlpha=0.85; c.lineWidth=small?30:40;
    c.beginPath(); road.forEach(([x,y],i)=>{ const p=P(x,y); i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y); });
    c.stroke(); c.globalAlpha=1;
    c.strokeStyle="rgba(255,250,238,.55)"; c.lineWidth=3; c.setLineDash([14,18]);
    c.beginPath(); road.forEach(([x,y],i)=>{ const p=P(x,y); i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y); });
    c.stroke(); c.setLineDash([]); }
  // 世界邊界崖線（南/東/西邊，暖土色）
  c.strokeStyle=pal.edge; c.lineWidth=5; c.globalAlpha=0.8;
  c.beginPath(); [[0,HH],[WW,HH],[WW,0]].forEach(([x,y],i)=>{ const p=P(x,y);
    i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y); }); c.stroke();
  c.beginPath(); [[0,0],[0,HH]].forEach(([x,y],i)=>{ const p=P(x,y);
    i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y); }); c.stroke(); c.globalAlpha=1;
  // 紙紋暖色暗角
  const vn=c.createRadialGradient(480,300,330,480,300,680);
  vn.addColorStop(0,"rgba(255,248,220,0)"); vn.addColorStop(1,"rgba(160,120,60,.18)");
  c.fillStyle=vn; c.fillRect(0,0,960,600);
}
// v8.18 效能：地面離屏快取（鏡頭量化 64 世界單位＋天氣/時段分桶，2 秒刷新雲層）
let groundCache={key:"",cv:null,cx:0,cy:0};
function drawGround(c,z,mode,cam,now=Date.now(),opts={}){
  if(!cam||cam.fit||typeof document==="undefined")return drawGroundRaw(c,z,mode,cam,now,opts);
  const env=opts.env||null;
  const key=[mode,z&&z.id,opts.quality||"",env?env.weather.id:"",env?Math.round(env.darkness*10):0,
    env?Math.round(env.warm*10):0,Math.floor(now/2000),
    Math.round(cam.cx/64),Math.round(cam.cy/64)].join("|");
  if(groundCache.key!==key){
    if(!groundCache.cv){ groundCache.cv=document.createElement("canvas");
      groundCache.cv.width=1120; groundCache.cv.height=760; }
    const g=groundCache.cv.getContext("2d");
    const cx0=Math.round(cam.cx/64)*64, cy0=Math.round(cam.cy/64)*64;
    g.save(); g.translate(80,80);
    drawGroundRaw(g,z,mode,{cx:cx0,cy:cy0,scale:cam.scale},now,opts);
    g.restore();
    groundCache={key,cv:groundCache.cv,cx:cx0,cy:cy0};
  }
  const s=cam.scale||Iso.SCALE;
  const dx=-((cam.cx-cam.cy)-(groundCache.cx-groundCache.cy))*s;
  const dy=-((cam.cx+cam.cy)-(groundCache.cx+groundCache.cy))*s/2;
  c.drawImage(groundCache.cv,dx-80,dy-80);
}
const drawIsoGround=drawGround; // 相容舊名（新簽名 drawGround(ctx,z,mode,cam)）
let isoSceneryCache={key:"",list:[]};
function isoScenery(z,mode){
  const key=mode==="arena"?"arena":mode==="siege"?"siege":mode==="onsen"?"onsen":mode==="dungeon"?"dungeon":z.id;
  if(isoSceneryCache.key===key)return isoSceneryCache.list;
  const small=key==="arena"||key==="siege"||key==="onsen"||key==="dungeon";
  const WW=small?Iso.SW:Iso.W, HH=small?Iso.SH:Iso.H;
  const rnd=seededRand(key.length*613+(z.rec||7)*197+31);
  const kinds={plain:["tree","tree","oak","house","tower","rock","fence","signpost"],
    swamp:["willow","pond","pond","rock","lamp","signpost","bamboo"],
    ruin:["pillar","wall","house","tree","lamp","gate","fence"],
    mine:["crystal","rock","crystal","lava","lamp","signpost"],
    cloud:["flowerbed","cloudpuff","tree","flowerbed","floatisland","lamp"],
    rift:["crystal","pillar","portal","rock","wall"],
    skytemple:["pillar","chapel","lamp","banner","fountain","gate"],
    city:["lamp","fence","signpost","flowerbed","tree"],
    dungeon:["pillar","crystal","coral","wall","portal"],
    onsen:["hotspring","lanternpost","bamboo","rock","lanternpost","lamp"],
    siege:["chevaux","flag","chevaux","wall","tower","gate","banner"],
    arena:["banner","lamp","banner","tree","gate"]}[key]||["tree"]; // v7.2 場景物件包
  const list=[];
  if(small){
    if(key==="arena"){
      // 觀眾席階梯（北側三排）＋入口拱門＋旗幟，場心留空對戰
      list.push({x:240,y:86,kind:"stand",s:1.25,seed:0.2},{x:480,y:64,kind:"stand",s:1.45,seed:0.5},
        {x:720,y:86,kind:"stand",s:1.25,seed:0.8},
        {x:120,y:210,kind:"stand",s:0.95,seed:0.35},{x:840,y:210,kind:"stand",s:0.95,seed:0.65},
        {x:480,y:548,kind:"gate",s:1.15,seed:0.4},
        {x:150,y:430,kind:"banner",s:1,seed:0.15},{x:810,y:430,kind:"banner",s:1,seed:0.55},
        {x:150,y:150,kind:"lamp",s:1,seed:0.25},{x:810,y:150,kind:"lamp",s:1,seed:0.75});
      isoSceneryCache={key,list}; return list;
    }
    if(key==="siege")list.push({x:480,y:120,kind:"tower",s:1.5});
    if(key==="onsen"){ list.push({x:300,y:170,kind:"hotspring",s:1.5});
      list.push({x:670,y:190,kind:"hotspring",s:1.25});
      list.push({x:480,y:110,kind:"lanternpost",s:1.3}); }
  }else{
    // 村莊建築群（安全區周邊）＋各區地標
    // v7.9 村莊與 NPC 包：八棟專屬建築圍繞廣場
    list.push({x:1712,y:1480,kind:"guildhall",s:1.12},
      {x:1352,y:1640,kind:"shop",s:1.05},{x:2072,y:1640,kind:"smithy",s:1.05},
      {x:1320,y:1928,kind:"chapel",s:1},{x:2104,y:1928,kind:"alchemy",s:1.05},
      {x:1432,y:2040,kind:"inn",s:1.05},{x:1992,y:2040,kind:"stable",s:1},
      {x:1712,y:2088,kind:"warehouse",s:1},
      {x:1712,y:1992,kind:"fountain",s:1.05},{x:1712,y:1656,kind:"lamp",s:1.1},
      {x:2112,y:1792,kind:"gate",s:1.05},
      {x:1520,y:2112,kind:"fence",s:1},{x:1904,y:2112,kind:"signpost",s:0.95});
    if(key==="cloud")list.push({x:1120,y:528,kind:"windmill",s:1.3},
      {x:2320,y:448,kind:"rainbow",s:1.2},{x:2128,y:1648,kind:"house",s:1});
    if(key==="plain")list.push({x:1712,y:688,kind:"tower",s:1.2});
    if(key==="ruin")list.push({x:1712,y:672,kind:"pillar",s:1.4});
    if(key==="mine")list.push({x:1712,y:672,kind:"crystal",s:1.5});
    if(key==="swamp")list.push({x:1712,y:688,kind:"willow",s:1.3});
    if(key==="skytemple")list.push({x:1712,y:672,kind:"chapel",s:1.6});
    if(key==="rift")list.push({x:1712,y:672,kind:"portal",s:1.45});
    if(key!=="city"){ // v8.48 上下大傳送門（夠大夠清楚）
      list.push({x:1712,y:260,kind:"portal",s:2.4},{x:1712,y:1920,kind:"portal",s:2.4}); }
    if(key==="city"){ list.length=0; // v8.33 蒼穹之城：城堡/商城/交易/賽狗/家園/傳送
      list.push({x:1712,y:560,kind:"city-castle",s:2.2},
        {x:760,y:1100,kind:"city-mall",s:1.7},{x:2664,y:1100,kind:"city-trade",s:1.7},
        {x:760,y:1700,kind:"city-race",s:1.7},{x:2664,y:1700,kind:"city-house",s:1.5},
        {x:1712,y:1792,kind:"city-fountain",s:1.3},
        {x:2112,y:1792,kind:"city-portal",s:1.4},
        {x:1352,y:1640,kind:"shop",s:1.05},{x:2072,y:1640,kind:"smithy",s:1.05},
        {x:1712,y:1480,kind:"guildhall",s:1.12},
        {x:1712,y:760,kind:"royal-throne",s:1.2},{x:1712,y:820,kind:"royal-king",s:1.15},
        {x:1500,y:800,kind:"royal-banner",s:1.1},{x:1924,y:800,kind:"royal-banner",s:1.1},
        {x:1560,y:880,kind:"royal-guard",s:1},{x:1864,y:880,kind:"royal-guard",s:1},
        {x:1150,y:1350,kind:"night-food",s:1.1},{x:1400,y:1350,kind:"night-lantern",s:1.1},
        {x:2024,y:1350,kind:"night-toy",s:1.1},{x:2274,y:1350,kind:"night-fortune",s:1.1}); } // v8.37 夜市攤位
  }
  const target=small?30:300; // v8.15 大地圖場景密度維持（視野內剔除保效能）
  let guard=0;
  while(list.length<target&&guard++<4000){
    const x=50+rnd()*(WW-100), y=50+rnd()*(HH-100);
    if(small){ if(Math.abs(x-480)<78)continue;
      if(y>430&&Math.abs(x-480)<170)continue; }
    else{ if(Math.abs(x-1712)<72||Math.abs(y-1216)<58)continue;   // 避開主道路
      if(Iso.isSafe(x,y))continue; }                              // 安全區留空
    if(list.some(o=>Math.hypot(o.x-x,o.y-y)<(small?74:92)))continue;
    list.push({x,y,kind:kinds[(rnd()*kinds.length)|0],s:0.75+rnd()*0.65,seed:rnd()});
  }
  isoSceneryCache={key,list}; return list;
}
function drawIsoScenery(ctx,item,cam,alpha=1,opts={}){
  const p=Iso.project(item.x,item.y,cam),s=item.s||1,kind=item.kind;
  const t=Date.now()/1000, seed=(item.seed||0.3)*10;
  if(!opts.skipShadow){ const dim=SCENERY_SHADOW[kind];
    if(dim)longShadow(ctx,p.x,p.y+3,dim[0]*s,dim[1]*s,{quality:opts.quality,alpha:0.27});
    else shadow(ctx,p.x,p.y+3,28*s,{quality:opts.quality}); }
  const BG_SPRITE={house:"bg-house",tree:"bg-tree",pine:"bg-tree",fountain:"bg-fountain",
    stand:"bg-stall",stall:"bg-stall",tower:"bg-tower",gate:"bg-gate",wall:"bg-wall",
    pillar:"bg-pillar",fence:"bg-fence",signpost:"bg-signpost",portal:"bg-portal",
    lamp:"bg-lamp",lanternpost:"bg-lamp",oak:"bg-oak",willow:"bg-willow",rock:"bg-rock",
    crystal:"bg-crystal",pond:"bg-pond",bamboo:"bg-bamboo",flowerbed:"bg-flowerbed",
    cloudpuff:"bg-cloudpuff",coral:"bg-coral",lava:"bg-lava",banner:"bg-banner",
    chevaux:"bg-chevaux",flag:"bg-flag",windmill:"bg-windmill",
    floatisland:"bg-floatisland",hotspring:"bg-hotspring",
    shop:"bg-shop",smithy:"bg-smithy",guildhall:"bg-guildhall",inn:"bg-inn",
    "city-castle":"city-castle","city-mall":"city-mall","city-trade":"city-trade","city-race":"city-race",
    "city-house":"city-house","city-portal":"city-portal","city-fountain":"city-fountain","city-stable":"city-stable",
    "royal-king":"royal-king","royal-throne":"royal-throne","royal-banner":"royal-banner","royal-guard":"royal-guard",
    "night-food":"night-food","night-lantern":"night-lantern","night-toy":"night-toy","night-fortune":"night-fortune",
    chapel:"bg-chapel",warehouse:"bg-warehouse",alchemy:"bg-alchemy",stable:"bg-stable"}; // v7.2 場景物件包＋v7.9 村莊建築
  const BG_HEIGHT={house:120,tree:112,oak:132,tower:148,gate:124,wall:88,pillar:108,
    fence:76,signpost:78,portal:126,lamp:86,lanternpost:86,willow:126,rock:66,
    crystal:84,pond:62,bamboo:108,flowerbed:62,cloudpuff:74,coral:76,lava:76,
    banner:96,chevaux:74,flag:88,windmill:144,floatisland:112,hotspring:76,
    fountain:104,stall:104,stand:112,shop:138,smithy:138,guildhall:154,inn:142,
    chapel:150,warehouse:128,alchemy:138,stable:126};
  if(BG_SPRITE[kind]&&spriteReady(BG_SPRITE[kind])){
    ctx.save(); ctx.globalAlpha=alpha;
    if(kind==="portal")drawSoftEllipse(ctx,p.x,p.y-58*s,58*s,66*s,
      "rgba(168,85,247,1)",0.16+0.07*Math.sin(t*2.4+seed));
    if(kind==="lamp"||kind==="lanternpost")drawSoftEllipse(ctx,p.x,p.y-72*s,34*s,38*s,
      "rgba(255,196,110,1)",0.15+0.04*Math.sin(t*6+seed));
    drawSprite(ctx,BG_SPRITE[kind],p.x,p.y+4,(BG_HEIGHT[kind]||104)*s,false,{static:true});
    ctx.restore(); return; }
  ctx.save(); ctx.globalAlpha=alpha; ctx.translate(p.x,p.y); ctx.scale(s,s);
  const box=(w,h,top,left,right)=>{ // 等角立方體：頂菱形＋左右面（柔描邊）
    isoPoly(ctx,[{x:0,y:-h-w/2},{x:w,y:-h},{x:0,y:-h+w/2},{x:-w,y:-h}],top,INK);
    isoPoly(ctx,[{x:-w,y:-h},{x:0,y:-h+w/2},{x:0,y:w/2},{x:-w,y:0}],left,INK);
    isoPoly(ctx,[{x:w,y:-h},{x:0,y:-h+w/2},{x:0,y:w/2},{x:w,y:0}],right,INK); };
  const treeTop=(cx,cy,r,cols)=>{ const sway=Math.sin(t*1.1+seed)*2.4;
    [[-0.55,0.18,0.72],[0.55,0.14,0.7],[0,-0.34,0.92],[-0.28,-0.1,0.8],[0.3,-0.12,0.78]]
      .forEach((b,i)=>blob(ctx,cx+b[0]*r+sway,cy+b[1]*r,r*b[2],cols[i%cols.length],0.94,seed+i*3.1));
    blob(ctx,cx-r*0.3+sway,cy-r*0.42,r*0.5,"#cdeea4",0.7,seed+9); // 透光葉
    for(let i=0;i<6;i++)circ(ctx,cx+Math.sin(seed*7+i*2.4)*r*0.8+sway,
      cy+Math.cos(seed*5+i*1.9)*r*0.5,3.2,"#ff9e6e",0.95); };
  if(kind==="house"){ // 紅瓦白牆小屋：亮窗、窗台花、炊煙
    box(30,32,"#f7ecd4","#fdf6e9","#f0e0c2");
    isoPoly(ctx,[{x:-35,y:-56},{x:0,y:-82},{x:35,y:-56},{x:0,y:-40}],"#d96a4e",INK);
    isoPoly(ctx,[{x:-35,y:-56},{x:0,y:-40},{x:0,y:-29},{x:-35,y:-45}],"#c2553c",INK);
    isoPoly(ctx,[{x:35,y:-56},{x:0,y:-40},{x:0,y:-29},{x:35,y:-45}],"#e07a58",INK);
    for(let i=0;i<4;i++){ wline(ctx,-30+i*3,-57+i*4,-2,-44+i*2,"rgba(160,70,45,.55)",1.6);
      wline(ctx,4,-44+i*2,30-i*3,-57+i*4,"rgba(160,70,45,.45)",1.6); }
    ctx.fillStyle="#b08968"; rr(ctx,14,-76,10,20,3); ctx.fill(); softStroke(ctx,1.4);
    for(let i=0;i<4;i++){ const ph=(t*0.22+i/4+seed*0.1)%1;
      blob(ctx,19+Math.sin(t*2+i)*5+ph*20,-82-ph*52,5+ph*13,"#ffffff",0.5*(1-ph),seed+i*4); }
    ctx.fillStyle="#8a5a3b"; rr(ctx,-5,-20,11,24,5); ctx.fill(); softStroke(ctx,1.4);
    circ(ctx,3,-8,1.8,"#f4c95d");
    for(const wx of [-20,12]){ ctx.fillStyle="#ffe9a8"; rr(ctx,wx,-36,11,13,3); ctx.fill();
      softStroke(ctx,1.4); wline(ctx,wx+5.5,-36,wx+5.5,-23,"#8a5a3b",1.8);
      ctx.fillStyle="#c96f4a"; rr(ctx,wx-2,-23,15,5,2); ctx.fill();
      for(let k=0;k<3;k++)circ(ctx,wx+2+k*5,-24,2.8,["#ff9eb5","#ffd166","#ff8fa3"][k]); }
  }else if(kind==="tower"){ // 奶油石塔＋紅瓦尖頂＋飄旗
    box(19,78,"#f3e5c8","#fdf6e9","#ecd9b8");
    isoPoly(ctx,[{x:-25,y:-86},{x:0,y:-112},{x:25,y:-86},{x:0,y:-72}],"#c2553c",INK);
    ctx.fillStyle="#ffe9a8"; rr(ctx,-5,-64,10,13,4); ctx.fill(); softStroke(ctx,1.4);
    ctx.fillStyle="#8a5a3b"; rr(ctx,-5,-20,10,22,5); ctx.fill();
    wline(ctx,0,-104,0,-126,"#8a5a3b",3);
    const wv=Math.sin(t*3+seed)*3;
    ctx.fillStyle="#d94f4f"; ctx.beginPath();
    ctx.moveTo(0,-126); ctx.quadraticCurveTo(14,-124+wv,27,-118+wv);
    ctx.quadraticCurveTo(13,-114,0,-112); ctx.closePath(); ctx.fill(); softStroke(ctx,1.2);
    circ(ctx,9,-119+wv*0.6,2.8,"#fff3c9");
  }else if(kind==="oak"){ // 大橡樹＋鞦韆
    ctx.fillStyle="#8a5a3b"; ctx.beginPath();
    ctx.moveTo(-13,4); ctx.quadraticCurveTo(-9,-52,-18,-82); ctx.lineTo(-3,-76);
    ctx.quadraticCurveTo(0,-102,7,-122); ctx.lineTo(14,-116);
    ctx.quadraticCurveTo(10,-76,16,-42); ctx.quadraticCurveTo(18,-14,14,4);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.6);
    ell(ctx,1,-32,8,11,"#4a3220"); ell(ctx,1,-32,5.4,7.6,"#2e1f13");
    wline(ctx,-8,-78,-46,-104,"#8a5a3b",9); wline(ctx,8,-92,50,-114,"#8a5a3b",8);
    treeTop(0,-128,52,["#5da84e","#74bd5a","#86cc62"]);
    const sa=Math.sin(t*1.5+seed)*0.16;
    const seatX=-46+Math.sin(sa)*52, seatY=-104+Math.cos(sa)*52;
    wline(ctx,-46,-104,seatX,seatY,"#a98a68",2);
    ctx.fillStyle="#b08968"; rr(ctx,seatX-15,seatY,30,6,3); ctx.fill(); softStroke(ctx,1.2);
  }else if(kind==="tree"){
    ctx.fillStyle="#8a5a3b"; ctx.beginPath();
    ctx.moveTo(-7,4); ctx.quadraticCurveTo(-5,-30,-9,-52); ctx.lineTo(0,-48);
    ctx.quadraticCurveTo(2,-66,7,-80); ctx.lineTo(12,-76);
    ctx.quadraticCurveTo(8,-44,10,-18); ctx.quadraticCurveTo(11,-4,8,4);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.5);
    wline(ctx,-3,-46,-26,-64,"#8a5a3b",6); wline(ctx,4,-56,28,-72,"#8a5a3b",5.4);
    treeTop(0,-86,38,["#5da84e","#74bd5a","#86cc62"]);
  }else if(kind==="willow"){ // 晨霧垂柳
    ctx.fillStyle="#7a6248"; ctx.beginPath();
    ctx.moveTo(-8,4); ctx.quadraticCurveTo(-6,-36,-10,-58); ctx.lineTo(8,-58);
    ctx.quadraticCurveTo(9,-28,9,4); ctx.closePath(); ctx.fill(); softStroke(ctx,1.5);
    const sway=Math.sin(t*1.3+seed)*3;
    blob(ctx,sway,-72,34,"#8fc7a8",0.92,seed); blob(ctx,-16+sway,-62,24,"#a8d8b0",0.9,seed+3);
    blob(ctx,16+sway,-62,24,"#7fb98e",0.9,seed+6);
    ctx.lineCap="round";
    for(let i=-4;i<=4;i++){ ctx.strokeStyle=i%2?"rgba(95,156,114,.8)":"rgba(143,199,168,.85)";
      ctx.lineWidth=2.6; ctx.beginPath(); ctx.moveTo(i*8+sway,-66);
      ctx.quadraticCurveTo(i*10+sway*1.6,-38,i*11+sway*2,-14+Math.abs(i)*3); ctx.stroke(); }
  }else if(kind==="deadtree"){ // 相容舊 kind：枯枝改柔和灰棕＋小葉芽
    ctx.strokeStyle="#9a8266"; ctx.lineWidth=5; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(0,4); ctx.quadraticCurveTo(-2,-26,0,-44); ctx.stroke();
    for(const [dx,dy] of [[-24,-62],[20,-68],[2,-80],[-12,-72]]){
      ctx.lineWidth=3.4; ctx.beginPath(); ctx.moveTo(0,-40);
      ctx.quadraticCurveTo(dx*0.5,-54,dx,dy); ctx.stroke();
      blob(ctx,dx,dy,8,"#a8d8b0",0.85,seed+dx); }
  }else if(kind==="pillar"){ // 暖石柱＋藤蔓＋小花
    box(12,58,"#e8dcc0","#f4ecd6","#dcc9a4");
    ctx.fillStyle="#f7efda"; rr(ctx,-16,-76,32,9,4); ctx.fill(); softStroke(ctx,1.4);
    rr(ctx,-16,-9,32,9,4); ctx.fill(); softStroke(ctx,1.4);
    ctx.strokeStyle="rgba(160,130,90,.55)"; ctx.lineWidth=1.4;
    for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(-12,-58+i*15);ctx.lineTo(12,-58+i*15);ctx.stroke();}
    ctx.strokeStyle="#5da84e"; ctx.lineWidth=2.6; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(-10,-66);
    ctx.quadraticCurveTo(12,-48,-8,-30); ctx.quadraticCurveTo(-16,-18,-4,-8); ctx.stroke();
    for(let i=0;i<5;i++)circ(ctx,Math.sin(seed*9+i*2.2)*10,-60+i*13,3,
      i%2?"#ff9eb5":"#a5dd82",0.95);
  }else if(kind==="wall"){ // 暖石牆＋藤蔓
    box(37,28,"#e8dcc0","#f0e2c4","#dcc9a4");
    ctx.fillStyle="#f7efda"; for(let i=-2;i<=2;i++){ rr(ctx,i*15-5,-52,10,11,3); ctx.fill(); }
    ctx.strokeStyle="#5da84e"; ctx.lineWidth=2.6; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(-26,-44); ctx.quadraticCurveTo(-10,-24,-24,-6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(20,-46); ctx.quadraticCurveTo(30,-26,16,-10); ctx.stroke();
    for(let i=0;i<6;i++)blob(ctx,-24+Math.sin(seed*7+i*2.6)*8,-40+i*7,6,"#86cc62",0.9,seed+i);
  }else if(kind==="crystal"){ // 粉彩水晶＋閃光
    for(const [dx,h,col] of [[-13,32,"#b79ce0"],[0,52,"#d9c8ff"],[13,27,"#a8d8f0"]]){
      isoPoly(ctx,[{x:dx-8,y:0},{x:dx,y:-h},{x:dx,y:0}],shade(col,0.88),INK);
      isoPoly(ctx,[{x:dx,y:-h},{x:dx+8,y:0},{x:dx,y:0}],shade(col,1.12),INK); }
    const tw=0.5+0.5*Math.sin(t*2.6+seed*8);
    if(normalizeQuality(opts.quality)!=="off")
      drawSoftEllipse(ctx,0,-40,30,34,"rgba(190,225,255,1)",0.16*tw);
    circ(ctx,0,-54,7,"rgba(255,255,255,.55)",tw*0.7);
    wline(ctx,-6,-54,6,-54,"rgba(255,255,255,.9)",1.6,tw);
    wline(ctx,0,-60,0,-48,"rgba(255,255,255,.9)",1.6,tw);
  }else if(kind==="coral"){ // 海底珊瑚＋泡泡
    ctx.strokeStyle="#f2a0b5"; ctx.lineCap="round";
    for(const [dx,h] of [[-16,26],[-5,38],[7,32],[17,20]]){
      ctx.lineWidth=6; ctx.beginPath(); ctx.moveTo(dx,2);
      ctx.quadraticCurveTo(dx-4,-h*0.6,dx+3,-h); ctx.stroke();
      circ(ctx,dx+3,-h,4.4,"#f7c4d4"); }
    blob(ctx,-2,-6,17,"#f7c4d4",0.85,seed);
    for(let i=0;i<4;i++){ const ph=(t*0.3+i/4+seed*0.1)%1;
      circ(ctx,-14+i*9+Math.sin(t*2+i)*3,-16-ph*44,2.4+ph*2.4,
        "rgba(255,255,255,.75)",0.8*(1-ph)); }
  }else if(kind==="pond"){ // 水窪反光＋蘆葦＋螢火蟲
    ell(ctx,0,0,39,17,"rgba(168,216,224,.75)");
    ell(ctx,-11,-4,18,6.4,"rgba(255,255,255,.55)");
    ell(ctx,14,3,12,4.4,"rgba(255,248,214,.5)");
    ctx.lineCap="round";
    for(let i=-2;i<=2;i++){ ctx.strokeStyle="#5f9c72"; ctx.lineWidth=2.6;
      ctx.beginPath(); ctx.moveTo(i*9,2);
      ctx.quadraticCurveTo(i*11,-18,i*14+Math.sin(t*2+seed+i)*3,-30); ctx.stroke();
      ell(ctx,i*14+Math.sin(t*2+seed+i)*3,-32,3,6,"#b08968"); }
    for(let i=0;i<5;i++){ const fx=Math.sin(t*1.4+seed*9+i*2.4)*30;
      const fy=-24+Math.cos(t*1.1+i*1.7)*13;
      circ(ctx,fx,fy,5,"rgba(255,240,160,.4)");
      circ(ctx,fx,fy,2,"#fff3a6",0.95); }
  }else if(kind==="lava"){ // 熔岩柔光裂縫
    const pulse=0.75+0.25*Math.sin(t*2.2+seed*7);
    ctx.lineCap="round";
    ctx.strokeStyle=`rgba(232,106,78,${0.55*pulse})`; ctx.lineWidth=8;
    ctx.beginPath(); ctx.moveTo(-34,4); ctx.lineTo(-10,-3); ctx.lineTo(8,5); ctx.lineTo(32,-2); ctx.stroke();
    ctx.strokeStyle=`rgba(255,176,102,${0.95*pulse})`; ctx.lineWidth=3.4;
    ctx.beginPath(); ctx.moveTo(-34,4); ctx.lineTo(-10,-3); ctx.lineTo(8,5); ctx.lineTo(32,-2); ctx.stroke();
    ctx.strokeStyle="rgba(255,243,201,.95)"; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(-34,4); ctx.lineTo(-10,-3); ctx.lineTo(8,5); ctx.lineTo(32,-2); ctx.stroke();
    for(let i=0;i<3;i++){ const ph=(t*0.5+i/3+seed*0.1)%1;
      circ(ctx,-18+i*18,-6-ph*26,2+ph*2,"rgba(255,176,102,.8)",0.8*(1-ph)); }
  }else if(kind==="stand"){ // 觀眾席階梯：三層看台＋歡呼小觀眾（跳動）
    for(let row=0;row<3;row++){
      const w=118-row*22, y=-row*21;
      isoPoly(ctx,[{x:-w,y:y},{x:w,y:y},{x:w-14,y:y+20},{x:-w+14,y:y+20}],
        ["#c98a72","#d9a878","#e8c48d"][row],INK);
      const cols=["#f49a9a","#8fd0f0","#f7e38d","#a5dd82","#c4b0e8","#ffb36b"];
      for(let i=0;i<7-row;i++){ const gx=-w+24+i*(w*2-48)/Math.max(1,6-row);
        const bounce=Math.abs(Math.sin(t*3.2+seed*9+i*1.7+row))*4;
        circ(ctx,gx,y+2-bounce,6.4,cols[(i+row*2)%6],0.96);
        circ(ctx,gx,y-5-bounce,4.6,"#ffdcb8",0.98);
        wline(ctx,gx-5,y-bounce,gx-9,y-10-bounce,cols[(i+row)%6],2.6,0.9);
        wline(ctx,gx+5,y-bounce,gx+9,y-10-bounce,cols[(i+row)%6],2.6,0.9); } }
    wline(ctx,-96,-58,-96,-96,"#8a5a3b",3.4); wline(ctx,96,-58,96,-96,"#8a5a3b",3.4);
    const wv=Math.sin(t*3+seed)*3;
    ctx.fillStyle="#d94f4f"; ctx.beginPath();
    ctx.moveTo(-96,-96); ctx.quadraticCurveTo(-78,-94+wv,-64,-88+wv);
    ctx.quadraticCurveTo(-80,-84,-96,-84); ctx.closePath(); ctx.fill(); softStroke(ctx,1.1);
    ctx.fillStyle="#5e9ec4"; ctx.beginPath();
    ctx.moveTo(96,-96); ctx.quadraticCurveTo(78,-94-wv,64,-88-wv);
    ctx.quadraticCurveTo(80,-84,96,-84); ctx.closePath(); ctx.fill(); softStroke(ctx,1.1);
  }else if(kind==="banner"){ // 競技旗幟柱
    wline(ctx,0,2,0,-86,"#8a5a3b",4.6);
    circ(ctx,0,-90,5,"#f4c95d");
    const wv=Math.sin(t*2.6+seed)*4;
    ctx.fillStyle=seed>0.4?"#5e9ec4":"#d94f4f"; ctx.beginPath();
    ctx.moveTo(0,-86); ctx.quadraticCurveTo(20,-84+wv,38,-76+wv);
    ctx.quadraticCurveTo(20,-70,0,-66); ctx.closePath(); ctx.fill(); softStroke(ctx,1.2);
    circ(ctx,13,-76+wv*0.6,4,"#fff3c9",0.95);
    ctx.fillStyle="#b08968"; rr(ctx,-14,-4,28,8,3); ctx.fill(); softStroke(ctx,1.2);
  }else if(kind==="gate"){ // 競技場入口拱門＋燈籠
    for(const gx of [-52,52]){ ctx.fillStyle="#c98a72"; rr(ctx,gx-9,-74,18,76,5);
      ctx.fill(); softStroke(ctx,1.6);
      circ(ctx,gx,-82,11,"rgba(255,217,160,.45)",0.9);
      ctx.fillStyle="#ffe9a8"; rr(ctx,gx-7,-90,14,17,5); ctx.fill(); softStroke(ctx,1.4); }
    ctx.fillStyle="#a9744f"; rr(ctx,-68,-96,136,15,6); ctx.fill(); softStroke(ctx,1.6);
    ctx.fillStyle="#fff6dd"; ctx.font="bold 13px sans-serif"; ctx.textAlign="center";
    ctx.fillText("🏟️ 競技場",0,-85);
  }else if(kind==="lamp"){ // 木燈柱＋暖光暈（黃昏石鎮/晨霧濕地）
    wline(ctx,0,2,0,-52,"#8a5a3b",4.6);
    wline(ctx,0,-52,13,-52,"#8a5a3b",3.6);
    const fl=0.85+0.15*Math.sin(t*7+seed*9);
    circ(ctx,15,-44,17,"rgba(255,217,160,.4)",fl);
    ctx.fillStyle="#ffe9a8"; rr(ctx,8,-54,14,19,5); ctx.fill(); softStroke(ctx,1.6);
    circ(ctx,15,-44,4.6,"#fff3c9",fl);
    isoPoly(ctx,[{x:5,y:-54},{x:15,y:-64},{x:25,y:-54}],"#c96f4a",INK);
  }else if(kind==="chevaux"){ // 木拒馬（柔和版）
    ctx.strokeStyle="#a9744f"; ctx.lineWidth=4.6; ctx.lineCap="round";
    for(const a of [-0.7,0,0.7]){ctx.beginPath();
      ctx.moveTo(-Math.sin(a)*26,2); ctx.lineTo(Math.sin(a)*26,-30); ctx.stroke();}
    wline(ctx,-24,-16,24,-16,"#8a5a3b",3.4);
    blob(ctx,0,-32,9,"#86cc62",0.9,seed);
  }else if(kind==="flag"){ // 夕陽旗幟
    wline(ctx,0,2,0,-62,"#8a5a3b",3.6);
    const wv=Math.sin(t*3.2+seed)*3.4;
    ctx.fillStyle="#e86a5e"; ctx.beginPath();
    ctx.moveTo(0,-62); ctx.quadraticCurveTo(16,-60+wv,31,-53+wv);
    ctx.quadraticCurveTo(15,-48,0,-44); ctx.closePath(); ctx.fill(); softStroke(ctx,1.2);
    circ(ctx,10,-53+wv*0.6,3.4,"#fff3c9");
  }else if(kind==="windmill"){ // 田園風車（葉片緩轉）
    ctx.fillStyle="#fdf6e9"; ctx.beginPath();
    ctx.moveTo(-17,2); ctx.lineTo(-11,-66); ctx.lineTo(11,-66); ctx.lineTo(17,2);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.6);
    isoPoly(ctx,[{x:-16,y:-66},{x:0,y:-84},{x:16,y:-66},{x:0,y:-56}],"#e86a5e",INK);
    ctx.fillStyle="#8a5a3b"; rr(ctx,-7,-26,14,28,7); ctx.fill(); softStroke(ctx,1.4);
    ctx.fillStyle="#ffe9a8"; rr(ctx,-6,-52,12,13,4); ctx.fill(); softStroke(ctx,1.3);
    ctx.save(); ctx.translate(0,-72); ctx.rotate(t*0.55+seed);
    for(let i=0;i<4;i++){ ctx.rotate(Math.PI/2);
      ctx.fillStyle="#fff8ea"; ctx.beginPath();
      ctx.moveTo(0,0); ctx.lineTo(7,-9); ctx.lineTo(7,-38); ctx.lineTo(0,-42);
      ctx.closePath(); ctx.fill(); softStroke(ctx,1.2); }
    ctx.restore(); circ(ctx,0,-72,5,"#f4c95d"); softStroke(ctx,1.3);
    blob(ctx,-20,-2,10,"#ffd9e8",0.95,seed); blob(ctx,21,-2,9,"#fff3a6",0.95,seed+3);
  }else if(kind==="rainbow"){ // 小彩虹＋兩端雲朵
    const rb=["#f49a9a","#f7c48d","#f7e38d","#a5dd82","#8fd0f0"];
    rb.forEach((col,i)=>{ ctx.save(); ctx.globalAlpha=0.75; ctx.strokeStyle=col;
      ctx.lineWidth=7; ctx.beginPath(); ctx.arc(0,4,58-i*7.5,Math.PI,0); ctx.stroke(); ctx.restore(); });
    blob(ctx,-58,0,17,"#ffffff",0.95,seed); blob(ctx,58,0,17,"#ffffff",0.95,seed+4);
    blob(ctx,-44,-6,13,"#fdf6ff",0.9,seed+7); blob(ctx,44,-6,13,"#fdf6ff",0.9,seed+9);
  }else if(kind==="flowerbed"){ // 花田小丘
    ell(ctx,0,0,42,15,"#8fce6e"); ell(ctx,0,-4,36,12,"#a5dd82");
    for(let i=0;i<14;i++){ const fx=Math.sin(seed*9+i*2.3)*32, fy=-3+Math.cos(seed*7+i*1.7)*8;
      for(let k=0;k<5;k++)circ(ctx,fx+Math.cos(k/5*6.28)*3,fy+Math.sin(k/5*6.28)*2,2.3,
        ["#ff9eb5","#ffd166","#c4b0e8","#ffffff"][i%4],0.95);
      circ(ctx,fx,fy,1.7,"#fff3a6"); }
  }else if(kind==="cloudpuff"){ // 雲朵小丘
    blob(ctx,0,-8,26,"#ffffff",0.95,seed); blob(ctx,-20,-2,18,"#fdf6ff",0.92,seed+3);
    blob(ctx,20,-2,19,"#ffffff",0.92,seed+6); blob(ctx,2,-20,17,"#ffffff",0.95,seed+9);
    circ(ctx,-6,-16,2.6,"#ffd9e8"); circ(ctx,10,-10,2.2,"#c4e8ff");
  }else if(kind==="floatisland"){ // 浮島（草皮＋倒錐岩＋小樹）
    const fy2=Math.sin(t*0.9+seed)*4;
    ctx.save(); ctx.translate(0,-34+fy2);
    isoPoly(ctx,[{x:-34,y:0},{x:0,y:15},{x:34,y:0},{x:0,y:-15}],"#a8d98a",INK);
    isoPoly(ctx,[{x:-34,y:0},{x:0,y:15},{x:0,y:44}],"#c9b294",INK);
    isoPoly(ctx,[{x:34,y:0},{x:0,y:15},{x:0,y:44}],"#b09a7a",INK);
    wline(ctx,0,-6,0,-24,"#8a5a3b",5);
    treeTop(0,-36,19,["#86cc62","#a5dd82","#74bd5a"]);
    circ(ctx,-18,-4,2.6,"#ff9eb5"); circ(ctx,16,-6,2.4,"#ffd166");
    ctx.restore();
    ell(ctx,0,10,26,7,"rgba(255,255,255,.55)"); // 島下雲影
  }else if(kind==="hotspring"){ // 溫泉池＋蒸氣＋木桶
    ell(ctx,0,0,44,17,"#8a7a62"); ell(ctx,0,-3,40,15,"#a8d8ea");
    ell(ctx,-8,-5,26,9,"#c4ecf7",0.9);
    ctx.strokeStyle="rgba(255,255,255,.85)"; ctx.lineWidth=2;
    ctx.beginPath(); ctx.ellipse(6,-4,15+3*Math.sin(t*2+seed),6,0,0,7); ctx.stroke();
    for(let i=0;i<4;i++){ const ph=(t*0.35+i/4+seed*0.13)%1;
      blob(ctx,-22+i*15+Math.sin(ph*6+seed)*5,-12-ph*34,7+ph*9,
        "#ffffff",0.5*(1-ph),seed+i); } // 蒸氣上升
    blob(ctx,-42,-6,13,"#9a8a76",1,seed); blob(ctx,43,-5,11,"#8a7a66",1,seed+3);
    ctx.fillStyle="#c98a5e"; rr(ctx,26,-16,15,13,3); ctx.fill(); softStroke(ctx,1.3);
    ell(ctx,33,-16,7.5,3,"#e8c49a");
  }else if(kind==="lanternpost"){ // 石燈籠（暖光）
    const fl=0.85+0.15*Math.sin(t*6+seed*8);
    circ(ctx,0,-40,24,"rgba(255,196,110,.4)",fl);
    ctx.fillStyle="#b8a88e"; rr(ctx,-5,-26,10,28,3); ctx.fill(); softStroke(ctx,1.4);
    ctx.fillStyle="#ffe2a8"; rr(ctx,-11,-50,22,22,5); ctx.fill(); softStroke(ctx,1.5);
    circ(ctx,0,-39,5.4,"#fff3c9",fl);
    isoPoly(ctx,[{x:-17,y:-50},{x:0,y:-64},{x:17,y:-50},{x:0,y:-42}],"#8a7a62",INK);
    circ(ctx,0,-66,3.6,"#b8a88e"); softStroke(ctx,1.2);
    ell(ctx,0,3,15,5,"#9a8a76");
  }else if(kind==="bamboo"){ // 竹叢
    for(let i=-2;i<=2;i++){ const bx=i*9, sway=Math.sin(t*1.2+seed+i)*2;
      wline(ctx,bx,2,bx+sway,-62-Math.abs(i)*-6,"#5e9c62",4.6);
      wline(ctx,bx+sway*0.5,-32,bx+sway*0.5+2,-32,"#4e8a52",4.8);
      blob(ctx,bx+sway,-66+Math.abs(i)*6,11,"#74bd6e",0.92,seed+i*2); }
  }else{ // rock：圓潤暖石＋苔蘚
    blob(ctx,0,-12,24,"#c4b49a",1,seed);
    blob(ctx,-7,-20,15,"#d8c8ac",0.95,seed+3);
    blob(ctx,10,-8,13,"#b09a7a",0.9,seed+6);
    blob(ctx,-4,-28,10,"#86cc62",0.85,seed+9);
    circ(ctx,6,-24,2.8,"#ff9eb5",0.95);
  }
  ctx.restore();
}
const drawMapLayer=drawGround;
/* ===== v2.1 角色：水彩圓潤版（4 職業原創造型）=====
   保留色票換色（opts.color＝主服裝色）、稱號名牌（呼叫端繪製）、
   武器強化光效（柔和光暈分段）、走路/攻擊/受擊動畫、方向翻轉。 */

/* v5.9 美式卡通厚塗新圖：AI 生成 sprite（assets/），載入成功用圖片、失敗退回程式繪製 */
const SPRITES={};
const SPRITE_NAMES=new Set([
"hero-knight","hero-ranger","hero-warlock","hero-monarch",
    "hero-knight-atk","hero-ranger-atk","hero-warlock-atk","hero-monarch-atk",
    "hero-knight-back","hero-ranger-back","hero-warlock-back","hero-monarch-back",
    "hero-knight-side","hero-ranger-side","hero-warlock-side","hero-monarch-side",
    "mon-slime","mon-orc","mon-skeleton","mon-wolf","mon-mushroom","mon-dragon",
    "bg-house","bg-tree","bg-fountain","bg-stall",
    "bg-tower","bg-gate","bg-wall","bg-pillar","bg-fence","bg-signpost","bg-portal","bg-lamp",
    "bg-oak","bg-willow","bg-rock","bg-crystal","bg-pond","bg-bamboo","bg-flowerbed","bg-cloudpuff",
    "bg-coral","bg-lava","bg-banner","bg-chevaux","bg-flag","bg-windmill","bg-floatisland","bg-hotspring",
    "fx-charge","fx-whirl","fx-ironwall","fx-judgment","fx-pierce","fx-arrowrain","fx-windstep","fx-snipe",
    "fx-fireball","fx-meteor","fx-manashield","fx-doomsday","fx-kingsword","fx-blessing","fx-majesty","fx-destiny",
    "boss-warning","boss-shockwave","boss-enrage","boss-crown","boss-claw","boss-portal","boss-pillar","boss-explosion",
    "amb-firefly","amb-bubble","amb-ember","amb-petal","amb-dust","amb-shard","amb-steam","amb-leaf",
    "pet-cat","pet-cat1","pet-cat2","pet-dog","pet-dog1","pet-dog2",
    "pet-bird","pet-bird1","pet-bird2","pet-slime","pet-slime1","pet-slime2",
    "pet-fox","pet-fox1","pet-fox2","pet-cloudsheep","pet-cloudsheep1","pet-cloudsheep2",
    "hit-slash-gold","hit-slash-violet","hit-slash-green","hit-slash-red",
    "hit-impact","hit-crit","hit-soul","hit-ring",
    "sky-cloud1","sky-cloud2","sky-cloud3","sky-cloud4","sky-cloud-storm",
    "sky-cloud-dawn","sky-cloud-night","sky-cloud-dusk",
    "bg-shop","bg-smithy","bg-guildhall","bg-inn","bg-chapel","bg-warehouse",
    "bg-alchemy","bg-stable","npc-merchant","npc-blacksmith","npc-elder","npc-guard",
    "npc-priestess","npc-alchemist","npc-innkeeper","npc-guide",
    "gear-wings-white","gear-wings-gold","gear-wings-dark","gear-cape-red",
    "gear-cape-violet","gear-halo","gear-aura-rune","gear-aura-rainbow",
    "mon-bat","mon-spider","mon-crab","mon-golem","mon-sheep","mon-fairy","mon-boar","mon-octopus",
    ...Array.from({length:56},(_,i)=>"mon-u"+String(i+1).padStart(2,"0")),
    "mon-treasure",...Array.from({length:10},(_,i)=>"mon-t"+String(i+1).padStart(2,"0")),
    "mount-horse","mount-dragon","mount-unicorn","mount-bird","mount-wolf","mount-lion","mount-phoenix","mount-slime",
    "city-castle","city-mall","city-trade","city-race","city-house","city-portal","city-fountain","city-stable",
    "royal-king","royal-throne","royal-banner","royal-guard",
    "night-food","night-lantern","night-toy","night-fortune",
    "hero-assassin","hero-assassin-atk","hero-assassin-back","hero-assassin-side","portrait-assassin",
    ...Array.from({length:10},(_,i)=>"mon-sea"+String(i+1).padStart(2,"0")),
    ...["knight","ranger","warlock","monarch"].flatMap(c=>[1,2,3,4].map(i=>`hero-${c}-walk${i}`))]); // v8.61 走路幀
const GROUND_NAMES=new Set(["ground-grass","ground-stone","ground-swamp","ground-sand"]);
// v8.2 手機效能：sprite 懶載入，第一次用到才下載（原本 216 張全載入約 11MB）
function ensureSprite(n){
  if(SPRITES[n]||typeof Image==="undefined"||typeof location==="undefined")return;
  if(!SPRITE_NAMES.has(n)&&!GROUND_NAMES.has(n))return;
  const img=new Image(); img.decoding="async";
  img.src="assets/"+n+".webp"; SPRITES[n]=img; // v8.5 全圖 WebP
}
// 只預載進場必需：四職業主角＋地面
for(const n of ["hero-knight","hero-ranger","hero-warlock","hero-monarch",
  "ground-grass","ground-stone","ground-swamp","ground-sand"])ensureSprite(n);
// v8.5 閒置預載常用戰鬥圖，避免第一次施放技能/受擊時才下載造成 pop-in
if(typeof setTimeout!=="undefined")setTimeout(()=>{
  for(const n of SPRITE_NAMES)
    if(/^(hero-|fx-|hit-|boss-|amb-|sky-)/.test(n))ensureSprite(n);
},3500);
function spriteReady(n){ ensureSprite(n); const i=SPRITES[n];
  return i&&i.complete&&i.naturalWidth>0; }
function drawSprite(ctx,n,x,y,h,flip,anim={}){
  const img=SPRITES[n], w=h*img.naturalWidth/img.naturalHeight;
  const now=anim.now||Date.now(), ph=anim.phase||0;
  const breathe=anim.static?1:1+Math.sin(now/420+ph)*0.028; // v8.51 呼吸更明顯
  const hurtSq=anim.flash?1-anim.flash*0.12:1; // v8.51 受擊擠壓
  const castLift=anim.casting?Math.sin(Math.min(1,anim.casting)*Math.PI)*-7:0; // 施法上浮
  // v8.31 自然走路：雙峰彈跳、髖部左右擺、身體前傾、落腳壓縮、腳步揚塵
  const wp=now/165+ph;                                   // v8.63 步頻放慢像正常走路
  const step=anim.moving?Math.sin(wp):0;
  const lift=anim.moving?Math.abs(Math.cos(wp)):0;        // 每步兩次騰空
  const land=anim.moving?Math.pow(Math.abs(Math.sin(wp)),6):0; // 落腳瞬間
  const squash=1-land*0.03+lift*0.01, stretch=1+lift*0.015-land*0.012; // v8.63 減少跳動感
  const sway=anim.moving?step*3.2:Math.sin(now/940+ph)*1.1;     // 髖部擺動/站立重心轉移
  const lean=anim.moving?0.05:0;                                // 走路身體微前傾
  const tilt=anim.static?0:step*0.06+(anim.moving?0:Math.sin(now/700+ph)*0.014);
  // v8.37 攻擊三段：蓄力後仰→揮出前衝→收招回彈
  let lunge=0, atkTilt=0, atkSquash=1;
  if(anim.atkAge!=null&&anim.atkAge<380){
    const ap=anim.atkAge/380;
    if(ap<0.25){ lunge=-6*Math.sin(ap/0.25*Math.PI/2); atkTilt=-0.08*(ap/0.25); atkSquash=1-0.05*(ap/0.25); }
    else if(ap<0.55){ const q=(ap-0.25)/0.3; lunge=-6+26*Math.sin(q*Math.PI/2); atkTilt=0.14*q; atkSquash=1+0.04*q; }
    else { const q=(ap-0.55)/0.45; lunge=20*(1-q)*(1-q); atkTilt=0.14*(1-q); }
  }
  const bobY=anim.static?0:anim.moving?-lift*2.2+land*0.6+Math.sin(wp*2)*0.4:Math.sin(now/520+ph)*1.6; // v8.63 平穩走路不跳
  const dirTilt=(anim.dirY||0)*0.14, dirScale=1+(anim.dirY||0)*0.06;
  if(anim.moving&&land>0.82&&anim.quality!=="off"){ // 落腳揚塵
    ctx.save(); ctx.globalAlpha=0.28; ctx.fillStyle="#d8c9a8";
    ctx.beginPath(); ctx.ellipse(x-step*10,y+2,10+land*8,3.5,0,0,7); ctx.fill(); ctx.restore(); }
  ctx.save(); ctx.translate(x+sway+(flip?-lunge:lunge),y+bobY+castLift+(anim.dirY||0)*lunge*0.55);
  ctx.rotate((flip?-tilt-lean-atkTilt:tilt+lean+atkTilt)+dirTilt);
  ctx.transform(1,0,anim.moving?step*0.055:0,1,0,0); // v8.53 手臂擺動扭轉加大
  ctx.scale((flip?-1:1)*stretch*breathe*dirScale/hurtSq,squash*atkSquash*hurtSq/breathe*dirScale);
  if(anim.alpha!=null)ctx.globalAlpha=anim.alpha;
  if(anim.flash)ctx.filter=`brightness(${1+anim.flash*2.2}) saturate(${1-anim.flash*0.7})`;
  ctx.drawImage(img,-w/2,-h,w,h);
  ctx.restore(); return true; } // v6.4 細膩動畫 v6.6 受擊閃白

/* v7.3 技能特效包：16 技能各有專屬圖片與動態（投射/墜落/範圍/光環/命中） */
const SKILL_FX={
  knight:[
    {sprite:"fx-charge",type:"projectile",h:92,dur:360,color:"rgba(250,204,21,1)"},
    {sprite:"fx-whirl",type:"aoe",h:190,dur:720,spin:2.6,color:"rgba(251,146,60,1)"},
    {sprite:"fx-ironwall",type:"aura",h:150,dur:900,color:"rgba(125,211,252,1)"},
    {sprite:"fx-judgment",type:"falling",h:190,dur:620,color:"rgba(253,224,71,1)"}],
  ranger:[
    {sprite:"fx-pierce",type:"projectile",h:76,dur:300,color:"rgba(74,222,128,1)"},
    {sprite:"fx-arrowrain",type:"falling",h:210,dur:760,color:"rgba(74,222,128,1)"},
    {sprite:"fx-windstep",type:"aura",h:150,dur:820,spin:1.8,color:"rgba(45,212,191,1)"},
    {sprite:"fx-snipe",type:"impact",h:190,dur:560,color:"rgba(250,204,21,1)"}],
  warlock:[
    {sprite:"fx-fireball",type:"projectile",h:92,dur:340,color:"rgba(249,115,22,1)"},
    {sprite:"fx-meteor",type:"falling",h:190,dur:680,color:"rgba(249,115,22,1)"},
    {sprite:"fx-manashield",type:"aura",h:156,dur:920,color:"rgba(167,139,250,1)"},
    {sprite:"fx-doomsday",type:"aoe",h:260,dur:900,spin:-1.2,color:"rgba(167,139,250,1)"}],
  monarch:[
    {sprite:"fx-kingsword",type:"projectile",h:112,dur:380,color:"rgba(250,204,21,1)"},
    {sprite:"fx-blessing",type:"aura",h:158,dur:920,color:"rgba(253,224,71,1)"},
    {sprite:"fx-majesty",type:"aoe",h:220,dur:780,color:"rgba(250,204,21,1)"},
    {sprite:"fx-destiny",type:"falling",h:220,dur:820,color:"rgba(253,224,71,1)"}]};
function skillFxDef(cls,idx){ return (SKILL_FX[cls]||SKILL_FX.knight)[idx]||SKILL_FX.knight[0]; }
function skillFxDuration(cls,idx){ return skillFxDef(cls,idx).dur; }
function drawSkillFx(ctx,fx,project,now=Date.now(),quality="high"){
  if(!fx||!project)return false;
  const def=skillFxDef(fx.cls,fx.idx), age=now-(fx.t||now), p=age/def.dur;
  if(p<0||p>=1)return false;
  const from=project(fx.from.x,fx.from.y), to=project(fx.to.x,fx.to.y);
  const ease=1-Math.pow(1-p,3), fade=p<0.72?1:1-(p-0.72)/0.28;
  let x=to.x,y=to.y-54,scale=1,angle=0;
  if(def.type==="projectile"){
    x=from.x+(to.x-from.x)*ease; y=from.y+(to.y-from.y)*ease-54-Math.sin(p*Math.PI)*18;
    angle=Math.atan2(to.y-from.y,to.x-from.x); scale=0.82+0.38*p;
  }else if(def.type==="falling"){
    x=to.x+(1-ease)*86; y=to.y-54-(1-ease)*205; scale=0.72+0.5*ease;
  }else if(def.type==="aoe"){
    y=to.y-42; scale=0.42+1.08*ease; angle=(def.spin||0)*p;
  }else if(def.type==="aura"){
    x=from.x; y=from.y-54-p*16; scale=0.78+0.34*Math.sin(p*Math.PI); angle=(def.spin||0)*p;
  }else{ // impact
    scale=0.55+0.75*Math.sin(Math.min(1,p*1.35)*Math.PI*0.72);
  }
  const h=def.h*scale;
  ctx.save(); ctx.globalAlpha=Math.max(0,Math.min(1,fade))*0.97;
  if(normalizeQuality(quality)!=="off")
    drawSoftEllipse(ctx,x,y,h*0.52,h*0.52,def.color,0.20*fade);
  if(spriteReady(def.sprite)){
    const img=SPRITES[def.sprite], w=h*img.naturalWidth/img.naturalHeight;
    ctx.translate(x,y); ctx.rotate(angle); ctx.drawImage(img,-w/2,-h/2,w,h);
  }else{ // 圖片未載入時的程式特效退路，不會空白
    ctx.strokeStyle=def.color; ctx.lineWidth=5; ctx.lineCap="round";
    ctx.beginPath(); ctx.ellipse(x,y,h*0.42,h*0.24,angle,p*4,p*4+4.6); ctx.stroke();
    ctx.beginPath(); ctx.arc(x,y,h*0.16,0,7); ctx.stroke();
  }
  ctx.restore(); return true;
}

/* v8.1 戰鬥打擊感 2.0：職業斬擊弧光、命中火花、暴擊爆裂、靈魂光點 */
const SLASH_SPRITE={knight:"hit-slash-gold",monarch:"hit-slash-red",
  warlock:"hit-slash-violet",ranger:"hit-slash-green"};
function drawSlashFx(ctx,sl,sp,now=Date.now()){
  const age=Math.min(1,(now-sl.t)/300), dir=sl.dir||1;
  const pop=0.55+0.75*Math.sin(Math.min(1,age*1.6)*Math.PI/2);
  const name=SLASH_SPRITE[sl.cls]||"hit-slash-gold";
  if(spriteReady(name))
    drawFxSprite(ctx,name,sp.x,sp.y-30,(sl.crit?150:112)*pop,(1-age)*0.96,dir*age*0.55);
  else{ ctx.save(); ctx.translate(sp.x,sp.y-26); ctx.scale(dir,1);
    ctx.globalAlpha=(1-age)*0.9; ctx.strokeStyle=sl.color||"#fde68a"; ctx.lineCap="round";
    ctx.lineWidth=7*(1-age)+2; ctx.beginPath();
    ctx.arc(0,0,34,-1.5+age*2.2,-0.4+age*2.2); ctx.stroke(); ctx.restore(); }
  if(spriteReady(sl.crit?"hit-crit":"hit-impact"))
    drawFxSprite(ctx,sl.crit?"hit-crit":"hit-impact",sp.x+dir*16,sp.y-34,
      (sl.crit?128:72)*pop,(1-age)*(sl.crit?0.95:0.8),age*0.8);
  if(sl.crit&&spriteReady("hit-ring"))
    drawFxSprite(ctx,"hit-ring",sp.x,sp.y+2,150*pop,(1-age)*0.75,0);
  // 命中火花
  ctx.save(); ctx.strokeStyle=sl.crit?"#fbbf24":"#fff7d6"; ctx.lineCap="round";
  for(let i=0;i<(sl.crit?10:6);i++){ const a=i*2.4+age*3, r0=14+age*44, r1=r0+9;
    ctx.globalAlpha=(1-age)*0.9; ctx.lineWidth=2.2;
    ctx.beginPath();
    ctx.moveTo(sp.x+Math.cos(a)*r0,sp.y-32+Math.sin(a)*r0*0.8);
    ctx.lineTo(sp.x+Math.cos(a)*r1,sp.y-32+Math.sin(a)*r1*0.8);
    ctx.stroke(); }
  ctx.restore(); ctx.globalAlpha=1;
  return 1;
}
function drawSoulFx(ctx,soul,fromSp,toSp,now=Date.now()){
  const p=Math.min(1,(now-soul.t)/780); if(p>=1)return 0;
  const e=p*p*(3-2*p);
  const x=fromSp.x+(toSp.x-fromSp.x)*e;
  const y=fromSp.y-40+(toSp.y-56-(fromSp.y-40))*e-Math.sin(e*Math.PI)*64;
  if(spriteReady("hit-soul"))
    drawFxSprite(ctx,"hit-soul",x,y,54*(1-p*0.45),0.95,Math.sin(now/160)*0.14);
  else{ ctx.save(); ctx.globalAlpha=0.9; ctx.fillStyle="#67e8f9";
    ctx.beginPath(); ctx.arc(x,y,9,0,7); ctx.fill(); ctx.restore(); }
  return 1;
}
/* v7.9 村莊與 NPC 包：八位村民站在各自建築前，緩慢走動 */
const VILLAGE_NPCS=[
  {kind:"merchant",name:"商人・小梅",icon:"🪙",x:1352,y:1768,range:26,phase:0.3},
  {kind:"blacksmith",name:"鐵匠・阿鐵",icon:"🔨",x:2072,y:1768,range:14,phase:1.7},
  {kind:"elder",name:"村長・蒼嵐",icon:"❗",x:1712,y:1608,range:18,phase:2.9},
  {kind:"guard",name:"守衛・凱恩",icon:"🛡️",x:2056,y:1848,range:34,phase:4.1},
  {kind:"priestess",name:"祭司・莉亞",icon:"✨",x:1320,y:2056,range:16,phase:5.3},
  {kind:"alchemist",name:"鍊金師・紫苑",icon:"🧪",x:2104,y:2056,range:20,phase:0.9},
  {kind:"innkeeper",name:"旅店老闆・阿福",icon:"🍺",x:1432,y:2152,range:22,phase:2.2},
  {kind:"guide",name:"嚮導・小拓",icon:"❓",x:1624,y:1896,range:42,phase:3.6}];
function villageNpcPos(npc,now=Date.now()){
  const t=now/1000;
  return {x:npc.x+Math.sin(t*0.24+npc.phase)*npc.range,
    y:npc.y+Math.cos(t*0.19+npc.phase)*npc.range*0.45,
    moving:Math.cos(t*0.24+npc.phase)>0.25,
    face:Math.cos(t*0.24+npc.phase)>=0?1:-1};
}
function drawVillageNpc(ctx,npc,sp,now=Date.now()){
  const pos=villageNpcPos(npc,now);
  ctx.save(); ctx.translate(sp.x,sp.y); ctx.scale(1.45,1.45); ctx.translate(-sp.x,-sp.y);
  if(!(spriteReady("npc-"+npc.kind)&&drawSprite(ctx,"npc-"+npc.kind,sp.x,sp.y+4,80,pos.face<0,
    {moving:pos.moving,phase:npc.phase,now})))
    { ctx.font="34px serif"; ctx.textAlign="center"; ctx.fillText("🧑",sp.x,sp.y); }
  ctx.restore();
  ctx.font="bold 12px sans-serif"; ctx.textAlign="center";
  ctx.fillStyle="#f4c95d"; ctx.strokeStyle="rgba(10,8,18,.92)"; ctx.lineWidth=3;
  const label=`${npc.icon} ${npc.name}`;
  ctx.strokeText(label,sp.x,sp.y-92); ctx.fillText(label,sp.x,sp.y-92); ctx.lineWidth=1;
  return 1;
}
/* v7.8 裝備外觀包：稀有度光環、套裝披風、強化翅膀、巔峰光圈 */
function drawGearAppearance(ctx,x,y,opts={},now=Date.now(),face=1){
  const q=normalizeQuality(opts.quality); if(q==="off")return 0;
  const rar=opts.weaponRar||"", plus=opts.weaponPlus||0;
  const fx=opts.gearFx||{}, rift=fx.rift||0, paragon=fx.paragon||0;
  const t=now/1000; let ops=0;
  // 地面光環：紅裝彩虹、紫裝/星淵套符文、藍裝柔光
  if(rar==="red"||plus>=11){ drawFxSprite(ctx,"gear-aura-rainbow",x,y+4,64+Math.sin(t*3)*3,0.72,0); ops++; } // v8.14 扁橢圓法陣貼地
  else if(rar==="purple"||rift>=2){ drawFxSprite(ctx,"gear-aura-rune",x,y+4,60+Math.sin(t*2.6)*3,0.62,0); ops++; }
  else if(rar==="blue"){ drawSoftEllipse(ctx,x,y+4,40,19,"rgba(125,211,252,1)",0.30); ops++; }
  // 披風：星淵套/紫裝星空披風、紅裝/同稀有套紅披風
  const cape=rift>=2||rar==="purple"?"gear-cape-violet"
    :rar==="red"||fx.sameRar?"gear-cape-red":null;
  if(cape){ drawFxSprite(ctx,cape,x-(face<0?-9:9),y-40+Math.sin(t*2.2)*1.5,58,0.92,(face<0?-1:1)*0.04+Math.sin(t*1.8)*0.025); ops++; } // v8.52 披風縮小貼肩背
  // 翅膀：+11 金翼、巔峰50 暗翼、+9 白翼（拍動）
  const wings=plus>=11?"gear-wings-gold":paragon>=50?"gear-wings-dark":plus>=9?"gear-wings-white":null;
  if(wings){ const flap=1+Math.sin(t*5.2)*0.045;
    drawFxSprite(ctx,wings,x,y-52,78*flap,0.95,Math.sin(t*5.2)*0.035); ops++; } // v8.52 翅膀縮小貼肩
  // v8.58 時裝光環＋髮型標記
  const costumeCol={santa:"#ef4444",knight:"#facc15",mage:"#a78bfa",royal:"#f59e0b"}[opts.costume];
  if(costumeCol){ ctx.save(); ctx.globalAlpha=0.55+0.25*Math.sin(t*3);
    ctx.strokeStyle=costumeCol; ctx.lineWidth=3;
    ctx.beginPath(); ctx.ellipse(x,y+4,34,13,0,0,7); ctx.stroke(); ctx.restore(); ops++; }
  if(opts.transformed){ ctx.save(); ctx.globalAlpha=0.7+0.3*Math.sin(t*5);
    ctx.strokeStyle="#facc15"; ctx.lineWidth=4;
    ctx.beginPath(); ctx.ellipse(x,y+4,44,17,0,0,7); ctx.stroke();
    ctx.font="20px sans-serif"; ctx.textAlign="center";
    ctx.fillText("✨",x,y-104+Math.sin(t*4)*3); ctx.restore(); ops++; }
  if(opts.hair){ ctx.save(); ctx.font="13px sans-serif"; ctx.textAlign="center";
    ctx.fillText("💇",x+24,y-92+Math.sin(t*2.4)*2); ctx.restore(); ops++; }
  // 武器火花：+7 以上
  if(plus>=7){ ctx.save(); ctx.font="13px sans-serif"; ctx.textAlign="center";
    for(let i=0;i<3;i++){ const ph=(t*0.9+i/3)%1;
      ctx.globalAlpha=(1-ph)*0.9;
      ctx.fillText("✨",x+(face<0?-30:30)+Math.sin(t*4+i*2)*5,y-44-ph*34); }
    ctx.restore(); ops++; }
  return ops;
}
function drawMount(ctx,x,y,kind,face,moving,now,dir="front"){ // v8.53 坐騎方向同步主角
  const n="mount-"+(kind||"horse");
  if(!spriteReady(n))return false;
  shadow(ctx,x,y+6,38,{alpha:0.4});
  const dirY=dir==="back"?-1:dir==="front"?1:0;
  const flip=dir==="side"?(face||1)<0:false; // 前/後向不翻轉，與主角一致
  drawSprite(ctx,n,x,y+10,98,flip,{now,moving,phase:x*0.01,dirY}); // v8.53
  ctx.save(); ctx.globalAlpha=0.85; ctx.fillStyle="#7c4a21"; // 鞍座
  ctx.beginPath(); ctx.ellipse(x,y-34,20,7,0,0,7); ctx.fill();
  ctx.fillStyle="#c9a86a"; ctx.beginPath(); ctx.ellipse(x,y-36,20,4,0,0,7); ctx.fill(); ctx.restore();
  return true; }
function drawHero(ctx,x,y,cls,bob,face=1,opts={}){
  const atkAgeMs=opts.atkAt?(opts.now||Date.now())-opts.atkAt:null;
  const swinging=false; // v8.62 攻擊圖與原圖不一致，停用換圖
  if(spriteReady("hero-"+cls)){ if(!opts.skipShadow)shadow(ctx,x,y+4,22,{quality:opts.quality,alpha:0.36});
    let dirSpr="hero-"+cls; // v8.64 試跑確認：側/背圖也換人，全程只用正面圖
    // v8.62 一致性：走路幀與原圖不一致會換人，停用換圖，改程式步態
    /* v7.6 角色動作包：受擊後仰閃白、升級跳躍光環、死亡倒下、坐下休息、表情泡泡 */
    const nowA=opts.now||Date.now();
    const hurtAgeA=opts.hurtAt?nowA-opts.hurtAt:9999;
    const lvAge=opts.levelUpAt?nowA-opts.levelUpAt:9999;
    const deathAge=opts.deathAt?nowA-opts.deathAt:9999;
    let ox=0, oy=0, hMul=1, alpha=1, rot=0, flash=0;
    if(hurtAgeA<420){ const p=hurtAgeA/420; ox=-(face<0?-1:1)*Math.sin(p*Math.PI)*9;
      flash=0.75*(1-p); rot=-(face<0?-1:1)*0.10*Math.sin(p*Math.PI); }
    if(lvAge<1100){ const p=lvAge/1100; oy=-Math.sin(p*Math.PI)*26; hMul=1+Math.sin(p*Math.PI)*0.08;
      ctx.save(); ctx.globalAlpha=(1-p)*0.85; ctx.strokeStyle="#f4c95d"; ctx.lineWidth=3;
      ctx.beginPath(); ctx.ellipse(x,y+5,20+p*44,10+p*22,0,0,7); ctx.stroke();
      ctx.font="16px sans-serif"; ctx.textAlign="center";
      ctx.fillText("✨",x-30,y-70-p*30); ctx.fillText("✨",x+30,y-84-p*24); ctx.restore(); }
    if(deathAge<1600){ const p=Math.min(1,deathAge/700);
      rot=(face<0?-1:1)*1.25*p; oy=10*p; alpha=1-Math.max(0,(deathAge-900)/700)*0.55; }
    if(opts.sitting&&!opts.moving&&deathAge>=1600){ hMul=0.82; oy=7;
      ctx.save(); ctx.font="15px sans-serif"; ctx.textAlign="center";
      ctx.globalAlpha=0.75+0.25*Math.sin(nowA/600);
      ctx.fillText("💤",x+26,y-72+Math.sin(nowA/700)*3); ctx.restore(); }
    // v8.59 施法蓄力法陣＋攻擊揮砍弧光
    const skillAgeA=opts.skillAt?nowA-opts.skillAt:9999;
    if(skillAgeA<700){ const p=skillAgeA/700;
      ctx.save(); ctx.globalAlpha=0.75*(1-p); ctx.strokeStyle="#a78bfa"; ctx.lineWidth=3;
      ctx.beginPath(); ctx.ellipse(x,y+5,18+p*42,8+p*18,0,0,7); ctx.stroke();
      ctx.strokeStyle="#facc15"; ctx.beginPath();
      ctx.ellipse(x,y+5,12+p*30,5+p*13,0,p*6.28,p*6.28+4); ctx.stroke(); ctx.restore(); }
    if(atkAgeMs!=null&&atkAgeMs<320){ const p=atkAgeMs/320, dir=face<0?-1:1;
      ctx.save(); ctx.globalAlpha=0.85*(1-p); ctx.strokeStyle="#fef08a"; ctx.lineWidth=5; ctx.lineCap="round";
      ctx.beginPath(); ctx.arc(x+dir*18,y-48,42,dir>0?-1.2+p*1.8:Math.PI+1.2-p*1.8,dir>0?-0.2+p*1.8:Math.PI+0.2-p*1.8,dir<0);
      ctx.stroke(); ctx.restore(); }
    // v8.60 攻擊殘影＋施法光球＋衝擊環
    if(atkAgeMs!=null&&atkAgeMs<320&&spriteReady(dirSpr)){
      ctx.save(); ctx.globalAlpha=0.28*(1-atkAgeMs/320);
      drawSprite(ctx,dirSpr,x-(face<0?-16:16),y+6,86,face<0,{now:opts.now,phase:x*0.01});
      ctx.restore(); }
    if(skillAgeA<700){ const p=skillAgeA/700;
      ctx.save(); ctx.globalAlpha=0.9*(1-p*0.4); ctx.fillStyle="#facc15";
      ctx.beginPath(); ctx.arc(x+(face<0?-26:26),y-72,5+p*7,0,7); ctx.fill();
      ctx.strokeStyle="rgba(250,204,21,.8)"; ctx.lineWidth=2.5;
      ctx.beginPath(); ctx.ellipse(x,y+5,10+p*70,4+p*30,0,0,7); ctx.stroke(); ctx.restore(); }
    drawGearAppearance(ctx,x+ox,y+oy,opts,nowA,face);
    ctx.save(); ctx.translate(x+ox,y+oy); ctx.rotate(rot); ctx.translate(-x,-y);
    // v8.80 轉向視覺：側向翻轉、背向壓窄前傾、前向正常
    const dirMul=opts.dir==="back"?0.88:opts.dir==="side"?0.96:1;
    drawSprite(ctx,swinging?"hero-"+cls+"-atk":dirSpr,x,y+6,(swinging?92:86)*hMul*dirMul,face<0,
      {now:opts.now,moving:opts.moving&&!opts.sitting,phase:x*0.01,atkAge:atkAgeMs,
       dirY:opts.dirY||0,flash,alpha});
    ctx.restore();
    if((opts.gearFx&&opts.gearFx.paragon>=1)||(opts.weaponPlus||0)>=11)
      drawFxSprite(ctx,"gear-halo",x+ox,y+oy-94+Math.sin(nowA/480)*3,24,0.95,0);
    if(hurtAgeA<520){ ctx.save(); ctx.font="17px sans-serif"; ctx.textAlign="center";
      ctx.globalAlpha=1-hurtAgeA/520; ctx.fillText("💢",x+24,y-88-hurtAgeA*0.03); ctx.restore(); }
    if(opts.emote&&opts.emoteAt&&nowA-opts.emoteAt<2600){
      const p=(nowA-opts.emoteAt)/2600, pop=Math.min(1,(nowA-opts.emoteAt)/180);
      ctx.save(); ctx.globalAlpha=p>0.82?1-(p-0.82)/0.18:1;
      ctx.fillStyle="rgba(255,250,238,.95)"; rr(ctx,x+14,y-126,42,36,12); ctx.fill();
      ctx.strokeStyle="#d99a2b"; ctx.lineWidth=2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x+22,y-92); ctx.lineTo(x+14,y-80); ctx.lineTo(x+34,y-91);
      ctx.closePath(); ctx.fillStyle="rgba(255,250,238,.95)"; ctx.fill();
      ctx.font=`${Math.round(22*pop)}px sans-serif`; ctx.textAlign="center";
      ctx.fillText(opts.emote,x+35,y-101); ctx.restore(); }
    return; } // v6.5 揮刀動作＋方向
  const col=opts.color||(ART_CLASSES[cls]||ART_CLASSES.knight).color;
  const nowMs=opts.now||Date.now(), t=nowMs/1000;
  const q=normalizeQuality(opts.quality), seed=hashSeed(opts.seed||cls);
  const skin="#ffe0c2";
  const hairCol={knight:"#7a4a2b",ranger:"#5e8a4e",warlock:"#6b5a9e",monarch:"#a9744f"}[cls]||"#7a4a2b";
  const moving=!!opts.moving, speed=Math.max(0,Math.min(1.6,opts.speed==null?(moving?1:0):opts.speed));
  const atkAge=(nowMs-(opts.atkAt||0))/1000;
  const skillAge=(nowMs-(opts.skillAt||0))/1000;
  const skillIdx=skillAge<0.72&&opts.skillIdx!=null?opts.skillIdx:-1;
  const hurtAge=(nowMs-(opts.hurtAt||0))/1000;
  const hurt=hurtAge<0.42, attacking=atkAge<0.30||skillIdx>=0;
  const hpRatio=opts.hpRatio==null?1:clamp01(opts.hpRatio);
  const lowHp=hpRatio<0.3;
  const idle=!moving&&!attacking&&!hurt;
  const stretch=idle?cyclePulse(nowMs,11,8.15,1.25,seed):0;
  const lookAround=idle?Math.sin(t*0.72+seed*9):0;
  const breath=Math.sin(t*2.15+seed*7)*(moving?0.35:1);
  const wind=Math.max(-1,Math.min(1.6,(opts.wind||0)+(moving?speed*0.72:0)+(hurt?0.65:0)));
  const walkPhase=opts.walkPhase==null?t*8.6:opts.walkPhase;
  const walkAmp=moving?0.55+speed*0.5:0;
  const legSwing=Math.sin(walkPhase)*8*walkAmp;
  const armSwing=Math.sin(walkPhase)*5.5*walkAmp;
  const expression=hurt?"hurt":attacking?"attack":lowHp?"tired":stretch>0.25?"stretch":"idle";
  detailStats.heroes++; detailStats.expressions++; if(stretch>0.05)detailStats.idleActions++;
  if(!opts.skipShadow)shadow(ctx,x,y+4,22,
    {lift:Math.max(0,-bob)+(opts.lift||0),quality:opts.quality,alpha:0.36});
  // 技能姿勢：同 idx 不同職業也有不同重心/手臂/武器角度
  let poseLean=moving?0.055*speed:0, poseCrouch=0, poseLift=0;
  let leftHand={x:-20,y:-22+armSwing}, rightHand={x:17,y:-26-armSwing*0.55};
  let weaponRot=0.5+Math.sin(t*2.4)*0.08;
  const swing=atkAge<0.28?Math.sin(atkAge/0.28*Math.PI)*1.9:0;
  weaponRot-=swing;
  if(skillIdx>=0){
    const sp=Math.sin(clamp01(skillAge/0.72)*Math.PI);
    if(cls==="knight"){
      if(skillIdx===0){ poseLean=0.24*sp; rightHand={x:22,y:-31}; weaponRot=1.35-1.5*sp; }
      else if(skillIdx===1){ poseLean=-0.08*sp; rightHand={x:21,y:-35}; weaponRot=-1.7+3.1*sp; }
      else if(skillIdx===2){ poseCrouch=4*sp; leftHand={x:-12,y:-30}; rightHand={x:15,y:-20}; weaponRot=0.95; }
      else { poseLift=-13*sp; poseLean=0.13*sp; rightHand={x:19,y:-48}; weaponRot=-0.25-1.15*sp; }
    }else if(cls==="ranger"){
      if(skillIdx===0){ poseLean=0.08*sp; rightHand={x:18,y:-34}; weaponRot=0.08; }
      else if(skillIdx===1){ poseLean=-0.16*sp; rightHand={x:16,y:-48}; weaponRot=-0.72; }
      else if(skillIdx===2){ poseLean=0.30*sp; rightHand={x:12,y:-22}; weaponRot=1.05; }
      else { poseCrouch=7*sp; poseLean=0.10*sp; rightHand={x:20,y:-35}; weaponRot=0.02; }
    }else if(cls==="warlock"){
      if(skillIdx===0){ rightHand={x:24,y:-38}; weaponRot=0.72-0.5*sp; }
      else if(skillIdx===1){ poseLean=-0.13*sp; leftHand={x:-22,y:-48}; rightHand={x:20,y:-52}; weaponRot=-0.55; }
      else if(skillIdx===2){ poseCrouch=2.5*sp; leftHand={x:-18,y:-34}; rightHand={x:16,y:-42}; weaponRot=0.15; }
      else { poseLift=-6*sp; leftHand={x:-24,y:-52}; rightHand={x:22,y:-56}; weaponRot=-0.35; }
    }else{ // monarch
      if(skillIdx===0){ poseLean=0.17*sp; rightHand={x:21,y:-38}; weaponRot=-1.15+2.15*sp; }
      else if(skillIdx===1){ leftHand={x:-20,y:-48}; rightHand={x:17,y:-34}; weaponRot=0.22; }
      else if(skillIdx===2){ poseLean=0.12*sp; leftHand={x:-16,y:-28}; rightHand={x:25,y:-36}; weaponRot=1.25; }
      else { poseLift=-8*sp; leftHand={x:-21,y:-46}; rightHand={x:19,y:-54}; weaponRot=-0.55; }
    }
  }
  if(stretch>0.05){ leftHand={x:-23,y:-58}; rightHand={x:22,y:-57}; weaponRot=-0.25; }
  if(hurt){ poseLean-=0.16*(1-hurtAge/0.42); leftHand={x:-23,y:-30}; }
  ctx.save(); ctx.translate(x,y+bob+poseLift+breath*0.55+poseCrouch);
  ctx.scale(face,1); ctx.rotate(poseLean);
  ctx.scale(1+(moving?Math.sin(walkPhase*2)*0.012:0),1+breath*0.008+stretch*0.035);
  const clothWave=Math.sin(t*4.2+seed*8)*3.2;
  // 披風/圍巾尾：三層波浪，速度與風越強擺幅越大
  for(let layer=0;layer<3;layer++){
    const sway=clothWave*(0.7+layer*0.28)-wind*(5+layer*4);
    const len=27+layer*5+wind*7, drop=17+layer*4+Math.sin(t*3.1+layer)*2.2;
    ctx.fillStyle=shade(col,layer===1?1.12:0.9-layer*0.05);
    ctx.globalAlpha=layer===2?0.72:0.96;
    ctx.beginPath(); ctx.moveTo(-3-layer,-41+layer*2);
    ctx.quadraticCurveTo(-len*0.72,-38+sway,-len,-41+drop+sway*1.25);
    ctx.quadraticCurveTo(-len*0.55,-25+sway*0.7,-7,-27+layer*2);
    ctx.quadraticCurveTo(-4,-34,-3-layer,-41+layer*2); ctx.closePath(); ctx.fill();
    if(layer<2)softStroke(ctx,1.2);
  }
  ctx.globalAlpha=1;
  // 後側髮束（先畫，營造分束層次）
  const strands=detailCap("hairStrands",q);
  ctx.lineCap="round";
  for(let i=0;i<strands;i++){
    const side=i%2?1:-1, k=Math.floor(i/2);
    const sway=Math.sin(t*3.7+i*1.63+seed*9)*(2.2+wind*2.4)-wind*4;
    ctx.strokeStyle=shade(hairCol,0.9+k*0.08); ctx.lineWidth=3.1-k*0.35;
    ctx.beginPath(); ctx.moveTo(side*(7+k*2),-62+k*2);
    ctx.quadraticCurveTo(side*(15+k*2)+sway,-48+k*3,
      side*(12+k*2)+sway*1.35,-34+k*4+Math.sin(t*4.4+i)*2); ctx.stroke();
    detailStats.drawOps++;
  }
  // 腿＋鞋：移動時大腿/小腿分段擺動，待機只留呼吸微動
  const drawLeg=(hipX,phase,fill)=>{
    const swingLeg=Math.sin(phase)*legSwing;
    const lift=moving?Math.max(0,Math.cos(phase))*4.5*walkAmp:0;
    const kneeX=hipX+swingLeg*0.55, kneeY=-8-lift*0.35;
    const footX=hipX+swingLeg, footY=-2.5-lift;
    wline(ctx,hipX,-15,kneeX,kneeY,fill,8);
    wline(ctx,kneeX,kneeY,footX,footY,shade(fill,0.94),7);
    ell(ctx,footX+1.5,footY+0.8,7,3.8,"#6b4a2f");
  };
  drawLeg(-5,walkPhase,"#8a7a62");
  drawLeg(6,walkPhase+Math.PI,"#97866c");
  // 裙擺/衣襬：四片水彩布片隨步伐與風擺動
  for(let i=0;i<4;i++){
    const px=-13.5+i*9, sway=Math.sin(t*5.2+i*1.35+seed*6)*(1.6+wind*2.2)-wind*2.5;
    ctx.fillStyle=shade(col,i%2?0.88:1.02); ctx.beginPath();
    ctx.moveTo(px,-19); ctx.lineTo(px+8.5,-19);
    ctx.quadraticCurveTo(px+7+sway,-8,px+4+sway,-5.5);
    ctx.quadraticCurveTo(px+1+sway,-9,px,-19); ctx.closePath(); ctx.fill();
    softStroke(ctx,1);
  }
  // 身體：奶油上衣＋色票背心（水彩陰影、呼吸起伏）
  blob(ctx,0,-28,17,"#fdf3dc",1,3);
  ctx.fillStyle=col; ctx.beginPath();
  ctx.moveTo(-14,-42); ctx.quadraticCurveTo(-3,-45,-1,-42);
  ctx.quadraticCurveTo(-2,-24,-4,-15); ctx.lineTo(-13,-15);
  ctx.quadraticCurveTo(-16,-28,-14,-42); ctx.closePath(); ctx.fill(); softStroke(ctx,1.3);
  ctx.fillStyle=shade(col,0.86); ctx.beginPath();
  ctx.moveTo(14,-42); ctx.quadraticCurveTo(3,-45,1,-42);
  ctx.quadraticCurveTo(2,-24,4,-15); ctx.lineTo(13,-15);
  ctx.quadraticCurveTo(16,-28,14,-42); ctx.closePath(); ctx.fill(); softStroke(ctx,1.3);
  blob(ctx,-8,-32,8,shade(col,1.18),0.55,7);
  circ(ctx,0,-35,2.4,"#f4c95d"); circ(ctx,0,-27,2.4,"#f4c95d");
  ctx.fillStyle="#6b4a2f"; rr(ctx,-14,-18,28,6,3); ctx.fill();
  ctx.fillStyle="#f4c95d"; rr(ctx,-3.4,-18,6.8,6,2); ctx.fill();
  if(skillIdx>=0&&q!=="off"){ // 技能姿勢光環（低密度只留一圈）
    ctx.save(); ctx.globalCompositeOperation="lighter";
    const auraCol={knight:"rgba(255,224,160,1)",ranger:"rgba(165,221,130,1)",
      warlock:"rgba(196,176,232,1)",monarch:"rgba(255,209,102,1)"}[cls];
    drawSoftEllipse(ctx,0,-34,skillIdx===3?46:34,skillIdx===3?52:40,auraCol,
      0.20+0.14*Math.sin(skillAge/0.72*Math.PI));
    ctx.restore();
  }
  // 左臂＋職業副手；伸懶腰/技能時手臂位置由 pose 決定
  const lx=leftHand.x, ly=leftHand.y;
  wline(ctx,-13,-38,(lx-13)/2-3,(ly-38)/2+2,"#fdf3dc",8);
  wline(ctx,(lx-13)/2-3,(ly-38)/2+2,lx,ly,"#fdf3dc",7.4);
  circ(ctx,lx,ly,4.6,skin);
  if(cls==="knight"){ const guard=skillIdx===2?7:0;
    ctx.fillStyle="#a8d8f0"; ctx.beginPath();
    ctx.moveTo(-27+guard,-40); ctx.quadraticCurveTo(-15+guard,-44,-14+guard,-38);
    ctx.quadraticCurveTo(-14+guard,-24,-20+guard,-16);
    ctx.quadraticCurveTo(-27+guard,-24,-27+guard,-40);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.6);
    circ(ctx,-20.5+guard,-31,4.4,"#f4c95d");
    wline(ctx,-20.5+guard,-38,-20.5+guard,-24,"#c96f4a",2.2);
    wline(ctx,-26+guard,-31,-15+guard,-31,"#c96f4a",2.2); }
  else if(cls==="ranger"){ ctx.fillStyle="#a9744f"; rr(ctx,-27,-34,10,18,4); ctx.fill();
    softStroke(ctx,1.3);
    for(let i=0;i<3;i++){ wline(ctx,-24+i*3.4,-34,-25+i*3.4,-43,"#c9a86a",1.8);
      circ(ctx,-25+i*3.4,-44,2.2,"#ff9eb5"); } }
  else if(cls==="warlock"){ ctx.fillStyle="#8a6bb8"; rr(ctx,-28,-28,13,12,5); ctx.fill();
    softStroke(ctx,1.3); circ(ctx,-21.5,-22,3,"#ffd9e8");
    if(skillIdx===2&&q!=="off"){ ctx.strokeStyle="rgba(196,176,232,.85)";
      ctx.lineWidth=3; ctx.beginPath(); ctx.ellipse(0,-34,27,36,0,0,7); ctx.stroke(); } }
  // 右臂＋武器（攻擊揮砍/技能姿勢）
  const hx=rightHand.x, hy=rightHand.y;
  wline(ctx,13,-38,(hx+13)/2+3,(hy-38)/2+2,"#fdf3dc",8);
  wline(ctx,(hx+13)/2+3,(hy-38)/2+2,hx,hy,"#fdf3dc",7.4);
  circ(ctx,hx,hy,4.6,skin);
  ctx.save(); ctx.translate(hx,hy); ctx.rotate(weaponRot);
  const rarGlow={green:"rgba(134,204,98,.9)",blue:"rgba(127,200,232,.95)",
    purple:"rgba(183,156,224,.95)",red:"rgba(255,158,181,1)"}[opts.weaponRar];
  const plus=opts.weaponPlus||0;
  const glowCol=rarGlow||"rgba(244,201,93,.95)";
  const trailColor=RARITY_FX[opts.weaponRar]||"#fde68a";
  if(attacking&&cls!=="ranger")
    drawWeaponTrail(ctx,0,cls==="monarch"?34:31,trailColor,
      skillIdx>=0?clamp01(skillAge/0.72):clamp01(atkAge/0.28),q);
  if(rarGlow||plus>=7){
    const tier=plus>=11?3:plus>=9?2:plus>=7?1:0;
    ctx.lineCap="round"; ctx.strokeStyle=glowCol;
    ctx.lineWidth=tier===3?13:tier===2?10:tier===1?8:7;
    ctx.globalAlpha=(tier===3?0.5:tier===2?0.42:tier===1?0.3:0.28)+0.16*Math.sin(nowMs/220);
    ctx.beginPath(); ctx.moveTo(0,2); ctx.lineTo(0,-30); ctx.stroke();
    ctx.lineWidth=3.4; ctx.globalAlpha=0.75;
    ctx.strokeStyle="rgba(255,255,255,.9)";
    ctx.beginPath(); ctx.moveTo(0,2); ctx.lineTo(0,-30); ctx.stroke();
    ctx.globalAlpha=1;
    if(tier===3&&q!=="off"){ ctx.fillStyle=glowCol;
      const dust=q==="low"?3:7;
      for(let i=0;i<dust;i++){ const ph=(nowMs/460+i/dust)%1;
        ctx.globalAlpha=1-ph; ctx.beginPath();
        ctx.arc(Math.sin(i*2.4+nowMs/320)*8,-4-ph*32,1.7+ph*1.7,0,7); ctx.fill(); }
      ctx.globalAlpha=1; } }
  if(cls==="ranger"){ ctx.strokeStyle="#a9744f"; ctx.lineWidth=3.4; ctx.lineCap="round";
    const pull=skillIdx===0||skillIdx===3?7:attacking?4:0;
    ctx.beginPath(); ctx.arc(0,0,16,-1.25,1.25); ctx.stroke();
    ctx.strokeStyle="rgba(255,250,238,.9)"; ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.moveTo(5,-15.2); ctx.lineTo(5-pull,0); ctx.lineTo(5,15.2); ctx.stroke();
    if(pull){ wline(ctx,5-pull,0,24,0,"#c9a86a",2);
      ctx.fillStyle="#e8f2f4"; ctx.beginPath(); ctx.moveTo(24,-3);
      ctx.lineTo(31,0); ctx.lineTo(24,3); ctx.closePath(); ctx.fill(); }
    circ(ctx,12.5,-11,2.6,"#a5dd82"); circ(ctx,12.5,11,2.6,"#a5dd82"); }
  else if(cls==="warlock"){ wline(ctx,0,12,3,-19,"#8a6a4a",3.6);
    const orbPulse=skillIdx>=0?1+Math.sin(skillAge/0.72*Math.PI)*0.45:1;
    blob(ctx,3,-23,7*orbPulse,"#d9c8ff",0.95,5); circ(ctx,3,-23,4.2*orbPulse,"#b79ce0");
    circ(ctx,1.4,-25,1.7,"#ffffff",0.9);
    circ(ctx,10,-30+Math.sin(t*3)*2,2,"#ffd9e8",0.9); }
  else { const L=cls==="monarch"?31:27;
    ctx.fillStyle="#e8f2f4"; ctx.beginPath();
    ctx.moveTo(-2.6,2); ctx.quadraticCurveTo(0,-L*0.6,0,-L);
    ctx.quadraticCurveTo(0,-L*0.6,2.6,2); ctx.closePath(); ctx.fill(); softStroke(ctx,1.1);
    wline(ctx,0,-2,0,-L+5,"rgba(168,200,214,.8)",1.4);
    ctx.fillStyle="#c9a86a"; rr(ctx,-6.4,2,12.8,3.8,2); ctx.fill();
    ctx.fillStyle="#8a5a3b"; rr(ctx,-2,5.6,4,8,2); ctx.fill();
    circ(ctx,0,14.6,2.8,cls==="monarch"?"#f4c95d":"#7fc8e8"); }
  ctx.restore();
  // 頭：圓潤臉龐＋表情（眨眼/攻擊用力/受擊皺眉/低血疲憊/伸懶腰）
  circ(ctx,0,-53,13.5,skin); softStroke(ctx,1.3);
  const blushA=expression==="attack"?0.95:expression==="hurt"?0.55:0.8;
  ell(ctx,-7.6,-48.4,3.8,2.6,"#ffb3a0",blushA);
  ell(ctx,8.6,-48.4,3.8,2.6,"#ffb3a0",blushA);
  const blink=expression==="idle"||expression==="stretch"?blinkAmount(nowMs,seed):0;
  const pupilX=lookAround*1.15+(attacking?1.1:0), pupilY=lowHp?0.8:stretch>0.3?-0.7:0;
  if(expression==="hurt"){
    wline(ctx,1.2,-54.5,5.6,-50.5,"#4a3220",2); wline(ctx,5.6,-54.5,1.2,-50.5,"#4a3220",2);
    wline(ctx,7.2,-54.5,11.6,-50.5,"#4a3220",2); wline(ctx,11.6,-54.5,7.2,-50.5,"#4a3220",2);
  }else if(blink>0.45||stretch>0.72){
    ctx.strokeStyle="#4a3220"; ctx.lineWidth=2; ctx.lineCap="round";
    ctx.beginPath(); ctx.arc(3.4,-52.4,2.5,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(9.4,-52.4,2.5,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
  }else{
    const eyeRy=lowHp?1.25:2.1;
    ell(ctx,3.4,-52.4,2.1,eyeRy,"#4a3220"); ell(ctx,9.4,-52.4,2.1,eyeRy,"#4a3220");
    circ(ctx,4.1+pupilX*0.35,-53.2+pupilY,0.8,"#fff");
    circ(ctx,10.1+pupilX*0.35,-53.2+pupilY,0.8,"#fff");
    if(pupilX) { circ(ctx,3.4+pupilX,-52.4+pupilY,0.75,"#2e1d12");
      circ(ctx,9.4+pupilX,-52.4+pupilY,0.75,"#2e1d12"); }
  }
  ctx.strokeStyle="#7a4a2b"; ctx.lineWidth=1.9; ctx.lineCap="round";
  if(expression==="attack"){
    ctx.beginPath(); ctx.moveTo(0.8,-56.8); ctx.lineTo(5.8,-54.9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12,-56.8); ctx.lineTo(7,-54.9); ctx.stroke();
  }else if(expression==="hurt"||expression==="tired"){
    ctx.beginPath(); ctx.moveTo(0.8,-55.2); ctx.lineTo(5.8,-57); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12,-55.2); ctx.lineTo(7,-57); ctx.stroke();
  }
  ctx.strokeStyle="#b06a4a"; ctx.lineWidth=1.7;
  if(expression==="attack"){ ell(ctx,6.4,-46.8,3.2,2.5,"#8a4638"); }
  else if(expression==="hurt"){ ell(ctx,6.4,-46.4,2.5,3.2,"#8a4638"); }
  else if(expression==="tired"){ ctx.beginPath(); ctx.arc(6.4,-44.8,3.2,1.15*Math.PI,1.85*Math.PI); ctx.stroke(); }
  else if(stretch>0.45){ ell(ctx,6.4,-46.5,2.8,3.6,"#a86a5a"); }
  else { ctx.beginPath(); ctx.arc(6.4,-47.6,3.4,0.3,Math.PI-0.7); ctx.stroke(); }
  if((hurt||lowHp)&&q!=="off"){ // 汗滴（低密度 1 滴、高密度 2 滴）
    const drops=q==="low"?1:2;
    for(let i=0;i<drops;i++){ const ph=(nowMs/620+i*0.45)%1;
      ell(ctx,13.5+i*3,-57+ph*10,1.7,2.7,"rgba(127,200,232,.9)",1-ph); }
  }
  // 頭髮（分束飄動）＋職業頭飾
  const tuft=Math.sin(t*3.6+seed*6)*2.6-wind*2.2;
  blob(ctx,-1,-62,14.5,hairCol,1,7);
  blob(ctx,-11,-55,8.6,shade(hairCol,1.14),1,9);
  blob(ctx,10,-56,8.2,shade(hairCol,1.1),1,11);
  ell(ctx,0,-63,12.4,7,hairCol);
  ctx.lineCap="round";
  for(let i=0;i<strands;i++){ // 瀏海分束
    const fx=-9+i*(18/Math.max(1,strands-1));
    const sway=Math.sin(t*4.1+i*1.7+seed*8)*(1.3+wind*1.8)-wind*2.4;
    ctx.strokeStyle=shade(hairCol,1.02+i*0.025); ctx.lineWidth=2.7;
    ctx.beginPath(); ctx.moveTo(fx,-68+Math.abs(fx)*0.18);
    ctx.quadraticCurveTo(fx+sway,-61,fx+sway*1.35,-56.5+((i*7)%3)); ctx.stroke();
  }
  ctx.fillStyle=hairCol; ctx.beginPath();
  ctx.moveTo(-6,-72); ctx.quadraticCurveTo(tuft,-82+tuft,5,-71);
  ctx.quadraticCurveTo(0,-68,-6,-72); ctx.closePath(); ctx.fill();
  if(cls==="knight"){
    blob(ctx,1,-42,6.4,shade(col,1.05),1,5);
    ctx.fillStyle="#e86a5e"; ctx.beginPath();
    ctx.moveTo(8,-70); ctx.quadraticCurveTo(16,-80+tuft,13,-66);
    ctx.quadraticCurveTo(10,-64,8,-70); ctx.closePath(); ctx.fill(); }
  else if(cls==="ranger"){
    ell(ctx,11,-64,6,3.4,"#74bd5a"); ell(ctx,14,-60,5,3,"#86cc62");
    circ(ctx,9,-62,2.4,"#ff9eb5"); }
  else if(cls==="warlock"){
    ctx.fillStyle="#8a6bb8"; ctx.beginPath();
    ctx.moveTo(-13,-62); ctx.quadraticCurveTo(-4,-88,10,-92+tuft);
    ctx.quadraticCurveTo(6,-76,13,-62); ctx.quadraticCurveTo(0,-56,-13,-62);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.4);
    ell(ctx,0,-61,15,4.6,"#a98ad4");
    circ(ctx,10,-91+tuft,3.2,"#f4c95d"); }
  else if(cls==="monarch"){
    ctx.fillStyle="#f4c95d"; ctx.beginPath();
    ctx.moveTo(-10,-64); ctx.lineTo(-10,-73); ctx.lineTo(-5,-67); ctx.lineTo(0,-75);
    ctx.lineTo(5,-67); ctx.lineTo(10,-73); ctx.lineTo(10,-64);
    ctx.quadraticCurveTo(0,-60,-10,-64); ctx.closePath(); ctx.fill(); softStroke(ctx,1.2);
    circ(ctx,0,-66,2.6,"#e86a5e"); }
  ctx.restore();
}
/* ===== v2.1 怪物：水彩圓潤療癒版（8 種體型）=====
   大眼睛＋腮紅＋柔和色；BOSS 放大＋金冠/光環保持壓迫感；
   受擊擠壓變形＋閃白、眩暈星星。 */
const MON_PALETTE=["#58c93c","#f59e2e","#2ea6e6","#f0568a","#1fc9a8","#8a5cf6"]; // v5.8 鮮豔厚塗
function monKind(m){
  if(m.tower) return "tower";
  if(/蘑菇/.test(m.name)) return "shroom";
  if(/龜/.test(m.name)) return "turtle";
  if(/蝙蝠/.test(m.name)) return "bat";
  if(/蟹|甲蟲/.test(m.name)) return "crab";
  if(/蜘蛛/.test(m.name)) return "spider";
  if(/兔|貓|狐|鹿|熊|牛|蝌蚪|蜻蜓/.test(m.name)) return "beast";
  if(/樹妖|小鬼|火靈|野牛/.test(m.name)) return "brute";
  if(/綿羊|羊/.test(m.name)) return "sheep";
  if(/精靈|女王/.test(m.name)) return "fairy";
  if(/鳥/.test(m.name)) return "bird";
  if(/風車/.test(m.name)) return "windmill";
  if(/燈籠/.test(m.name)) return "lantern";
  if(/星屑/.test(m.name)) return "golem";
  if(m.worldBoss||/龍/.test(m.name)) return "dragon";
  if(/祭司王|章魚|海/.test(m.name)) return "octopus";
  if(/魔像|巨人|石/.test(m.name)) return "golem";
  if(/史萊姆|蛙|沼|泥/.test(m.name)) return "slime";
  if(/骷髏|亡|屍|幽/.test(m.name)) return "undead";
  if(/狼|犬|虎|豹|熊|豬|獸/.test(m.name)) return "beast";
  return "brute";
}
const MON_NAME_SPRITE={"圓耳野兔": "mon-u01", "野狼": "mon-u02", "花斑鹿": "mon-u03", "草原狐": "mon-u04", "苔背熊": "mon-u05", "苔角雄鹿": "mon-u06", "草原野牛": "mon-u07", "泡泡蝌蚪": "mon-u08", "毒蛙": "mon-u09", "蘆葦龜": "mon-u10", "沼澤蜥": "mon-u11", "螢火蜻蜓": "mon-u12", "泥沼蟹": "mon-u13", "水妖": "mon-u14", "毒霧蟾": "mon-u15", "垂柳樹妖": "mon-u16", "骸骨兵": "mon-u17", "廢墟野貓": "mon-u18", "石像鬼": "mon-u19", "燈籠幽魂": "mon-u20", "亡靈法師": "mon-u21", "鎧甲亡將": "mon-u22", "煤渣小鬼": "mon-u23", "熔岩怪": "mon-u24", "雲朵綿羊": "mon-u25", "露珠精靈": "mon-u26", "彩虹鳥": "mon-u27", "花園蜂衛": "mon-u28", "風車守衛": "mon-u29", "虛空獵犬": "mon-u30", "裂隙騎士": "mon-u31", "星核巨像": "mon-u32", "史萊姆": "mon-u33", "蘑菇精": "mon-u34", "野豬": "mon-u35", "夜巡蝙蝠": "mon-u36", "破牆蜘蛛": "mon-u37", "斷柱魔像": "mon-u38", "硫磺蝙蝠": "mon-u39", "熔火蜘蛛": "mon-u40", "火蜥蜴": "mon-u41", "黑曜甲蟲": "mon-u42", "爆裂火靈": "mon-u43", "礦坑魔像": "mon-u44", "熔核巨獸": "mon-u45", "雲絮兔": "mon-u46", "花精靈": "mon-u47", "星砂鳥": "mon-u48", "彩虹狐": "mon-u49", "裂隙浮游體": "mon-u50", "星塵傀儡": "mon-u51", "裂光蝶": "mon-u52", "星淵祭司": "mon-u53", "碎星甲蟲": "mon-u54", "暗物質史萊姆": "mon-u55", "裂隙守望者": "mon-u56", "寶箱怪": "mon-treasure", "神殿守衛":"mon-t01","聖光祭司":"mon-t02","黃金獅鷲":"mon-t03","神殿騎士":"mon-t04","聖焰鳳凰":"mon-t05","石像巨神":"mon-t06","聖杯精靈":"mon-t07","審判天使":"mon-t08","祭壇聖獸":"mon-t09","蒼穹神使":"mon-t10",
"深海水母":"mon-sea01","珊瑚守衛":"mon-sea02","巨鉗蟹將":"mon-sea03","海蛇妖":"mon-sea04",
"沉船幽靈":"mon-sea05","深海巨鯊":"mon-sea06","珍珠蚌精":"mon-sea07","海龍侍衛":"mon-sea08",
"深淵章魚":"mon-sea09","海神化身":"mon-sea10"}; // v8.50 深海怪
function drawMonster(ctx,m,now,playerX=480,at=null,opts={}){
  if(!m.name) m={...m,name:""}; // AOI 遠距圓點無 name，防呆不讓整幀繪製崩掉
  const MON_SPRITE={slime:"mon-slime",brute:"mon-orc",undead:"mon-skeleton",beast:"mon-wolf",shroom:"mon-mushroom",dragon:"mon-dragon",bat:"mon-bat",spider:"mon-spider",crab:"mon-crab",golem:"mon-golem",sheep:"mon-sheep",fairy:"mon-fairy",octopus:"mon-octopus",turtle:"mon-crab",bird:"mon-bat"};
  const spr=MON_NAME_SPRITE[m.name.replace(/[✨🌈★]/g,"").replace(/王$/,"")]||MON_SPRITE[monKind(m)]; // v8.50 菁英稀有圖
  if(spr&&spriteReady(spr)){ const sx0=at?at.x:m.x, sy0=at?at.y:m.y;
    const hpR=m.max?clamp01((m.hp==null?m.max:m.hp)/m.max):1;
    const enraged=!!m.boss&&hpR<=0.3&&hpR>0;
    const entranceAge=opts.entranceAge==null?9999:opts.entranceAge;
    const entrance=m.boss&&entranceAge<1400?smooth01(entranceAge/650):1;
    if(m.boss)drawBossAura(ctx,sx0,sy0,now,{quality:opts.quality,enraged});
    if(m.elite||m.rare){ // v8.51 菁英金環/稀有彩虹環脈動
      ctx.save(); ctx.globalAlpha=0.55+0.3*Math.sin(now/260);
      ctx.strokeStyle=m.rare?"#f472b6":"#facc15"; ctx.lineWidth=3.5;
      ctx.beginPath(); ctx.ellipse(sx0,sy0+4,36+4*Math.sin(now/260),12,0,0,7); ctx.stroke();
      ctx.restore(); }
    if(!opts.skipShadow)shadow(ctx,sx0,sy0+4,m.boss?38:24,{quality:opts.quality,alpha:0.34});
    ctx.save();
    if(enraged)ctx.filter="saturate(1.4) contrast(1.1)"; // 狂暴變色
    const kbAge=opts.monKbAge, kb=kbAge!=null&&kbAge<240&&!m.boss
      ?(opts.monKbDir||1)*13*Math.sin(kbAge/240*Math.PI):0; // v8.1 受擊擊退
    drawSprite(ctx,spr,sx0+kb,sy0+6+(1-entrance)*22,
      (m.boss?118:76)*(0.72+0.28*entrance)*(enraged?1.06:1),playerX<m.x,
      {now,moving:m.moving||m.state==="chase",phase:m.x*0.013,
      atkAge:opts.monAtkAge,flash:opts.monFlash,dirY:opts.monDirY||0});
    ctx.restore();
    if(m.boss){ // 王冠標記＋攻擊爪擊
      drawFxSprite(ctx,"boss-crown",sx0,sy0-126+Math.sin(now/420)*3,42,0.96,0);
      if(opts.monAtkAge!=null&&opts.monAtkAge<340){
        const dir=playerX>=m.x?1:-1, ap=opts.monAtkAge/340;
        drawFxSprite(ctx,"boss-claw",sx0+dir*58,sy0-52,104,0.95*(1-ap),dir*0.18);
      }
    }
    return; }
  const sx=at?at.x:m.x, sy=at?at.y:m.y;
  const kind=monKind(m), q=normalizeQuality(opts.quality), t=now/1000;
  const seed=hashSeed(m.name+"|"+(m.id||"")+"|"+Math.round(m.x||0));
  const state=m.state||"patrol", temper=m.temper||"aggro";
  const hpRatio=m.max?clamp01((m.hp==null?m.max:m.hp)/m.max):1;
  const enraged=!!m.boss&&hpRatio<=0.3&&hpRatio>0;
  const alert=state==="chase"||!!m.alert||(m.alertUntil&&now<m.alertUntil);
  const fleeing=state==="flee";
  const idle=!m.moving&&state==="patrol"&&!alert;
  const idlePulse=cyclePulse(now,6.5,4.7,1.35,seed);
  if(idle&&idlePulse>0.05)detailStats.idleActions++;
  detailStats.monsters++;
  const baseScale=m.boss?1.55:1;
  const entranceAge=opts.entranceAge==null?9999:opts.entranceAge;
  const entrance=m.boss&&entranceAge<1400?smooth01(entranceAge/650):1;
  const sc=baseScale*(0.72+0.28*entrance)*(enraged?1+Math.sin(t*7)*0.018:1);
  let bob=m.moving?Math.abs(Math.sin(now/(fleeing?72:110)+m.x))*(fleeing?5.2:3.4)
    :Math.sin(now/300+m.x)*2;
  if(kind==="slime"&&idle)bob=-Math.abs(Math.sin(t*4.6+seed*8))*6;
  else if((kind==="bat"||kind==="fairy"||kind==="lantern")&&idle)
    bob=Math.sin(t*2.7+seed*9)*4.5;
  else if(kind==="undead"&&idle)bob=Math.sin(t*1.8+seed*7)*1.6;
  let hash=0; for(const ch of m.name) hash=(hash*31+ch.charCodeAt(0))%997;
  const col=MON_PALETTE[hash%MON_PALETTE.length];
  if(!opts.skipShadow)shadow(ctx,sx,sy+4,24*sc,
    {lift:Math.abs(bob)+(now<m.flashUntil?5:0),quality:opts.quality,alpha:m.boss?0.4:0.34});
  if(m.boss&&entranceAge<2400)
    drawBossEntrance(ctx,sx,sy,m.name,entranceAge,{quality:q,banner:false});
  const lunge=m.atkAt&&now-m.atkAt<260?Math.sin((now-m.atkAt)/260*Math.PI)*13:0;
  const ldx=playerX>m.x?lunge:-lunge;
  const hurt=now<m.flashUntil;
  const kb=hurt?7:0;
  ctx.save(); ctx.translate(sx+ldx+(playerX>m.x?-kb:kb),
    sy+bob+(1-entrance)*18+(alert&&temper==="aggro"?3:0));
  // 警戒壓低、逃跑前傾、亡靈搖晃、受擊擠壓；全部時間函數
  const postureRot=(alert&&temper==="aggro"?0.09:0)+(fleeing?0.16:0)
    +(kind==="undead"&&idle?Math.sin(t*1.8+seed*7)*0.045:0)
    +(hurt?-0.08:0);
  ctx.rotate(postureRot*((m.face?m.face<0:playerX<m.x)?-1:1));
  const sq=hurt?0.82:alert&&temper==="aggro"?0.93:
    kind==="slime"?1+Math.sin(t*5.2+seed*8)*(idle?0.10:0.05):
    1+Math.sin(now/260+m.x)*0.03;
  ctx.scale(sc*((m.face?m.face<0:playerX<m.x)?-1:1)*(2-sq),sc*sq); // 依移動方向翻轉
  if(alert&&temper==="aggro"&&q!=="off"){ // 警戒光圈＋豎毛
    ctx.save(); ctx.globalCompositeOperation="lighter";
    drawSoftEllipse(ctx,0,-28,38,34,"rgba(232,106,94,1)",0.16+0.08*Math.sin(t*8));
    ctx.restore();
    ctx.strokeStyle="#d94f4f"; ctx.lineWidth=2.2; ctx.lineCap="round";
    const spikes=q==="low"?5:9;
    for(let i=0;i<spikes;i++){ const a=Math.PI*(0.12+i/(spikes-1)*0.76);
      ctx.beginPath(); ctx.moveTo(Math.cos(a)*24,-34-Math.sin(a)*24);
      ctx.lineTo(Math.cos(a)*31,-34-Math.sin(a)*32); ctx.stroke(); }
    detailStats.drawOps+=spikes+1;
  }
  if(enraged&&q!=="off"){ // BOSS 低血狂暴：紅色氣場先墊底，蒸氣在身體後再畫
    ctx.save(); ctx.globalCompositeOperation="lighter";
    drawSoftEllipse(ctx,0,-34,52,48,"rgba(217,79,79,1)",0.22+0.10*Math.sin(t*9));
    ctx.restore(); detailStats.drawOps++;
  }
  const body=(x,y,rx,ry,fill)=>{ const g=ctx.createLinearGradient(0,y-ry,0,y+ry);
    g.addColorStop(0,shade(fill,1.16)); g.addColorStop(1,shade(fill,0.86));
    ctx.fillStyle=g; ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,7); ctx.fill(); softStroke(ctx,1.6); };
  const eye=(x,y,r=3)=>{ circ(ctx,x,y,r+1.8,"#ffffff");
    circ(ctx,x,y,r,"#4a3220"); circ(ctx,x+r*0.36,y-r*0.4,r*0.38,"#ffffff"); };
  const blush=(x,y)=>ell(ctx,x,y,4.6,3,"#ffb3a0",0.85);
  const brow=(x,y,dir)=>wline(ctx,x-4*dir,y,x+4*dir,y+2.6,"#7a5230",2.2,0.9);
  if(kind==="tower"){ // 夕陽城堡守護塔
    ctx.fillStyle="#fdf6e9"; rr(ctx,-25,-76,50,80,7); ctx.fill(); softStroke(ctx,1.8);
    ctx.fillStyle="#f0e0c2"; rr(ctx,2,-76,23,80,7); ctx.fill();
    ctx.fillStyle="#e8dcc0"; for(let i=-2;i<=2;i++){ rr(ctx,i*11-4,-88,8,14,3); ctx.fill(); }
    isoPoly(ctx,[{x:-31,y:-84},{x:0,y:-110},{x:31,y:-84},{x:0,y:-70}],"#c2553c",INK);
    ctx.fillStyle="#ffe9a8"; rr(ctx,-6,-62,12,15,5); ctx.fill(); softStroke(ctx,1.5);
    ctx.fillStyle="#8a5a3b"; rr(ctx,-9,-32,18,36,9); ctx.fill(); softStroke(ctx,1.5);
    circ(ctx,0,-46,5,"#f4c95d");
    const wv=Math.sin(t*3.2)*3;
    wline(ctx,0,-104,0,-126,"#8a5a3b",3.2);
    ctx.fillStyle="#d94f4f"; ctx.beginPath();
    ctx.moveTo(0,-126); ctx.quadraticCurveTo(14,-124+wv,27,-117+wv);
    ctx.quadraticCurveTo(13,-113,0,-111); ctx.closePath(); ctx.fill(); softStroke(ctx,1.2);
    blob(ctx,-18,-16,10,"#86cc62",0.9,4); blob(ctx,19,-8,8,"#74bd5a",0.9,8);
  } else if(kind==="dragon"){ // 圓潤小龍（BOSS 壓迫感：體型＋金冠＋怒眉）
    const flap=Math.sin(now/210)*8;
    for(const dir of [-1,1]){ ctx.fillStyle=shade(col,0.88); ctx.beginPath();
      ctx.moveTo(dir*8,-32);
      ctx.quadraticCurveTo(dir*44,-56-flap,dir*52,-24-flap);
      ctx.quadraticCurveTo(dir*38,-30,dir*30,-18);
      ctx.quadraticCurveTo(dir*18,-24,dir*12,-13);
      ctx.closePath(); ctx.fill(); softStroke(ctx,1.6);
      blob(ctx,dir*34,-38-flap*0.7,11,shade(col,1.14),0.7,dir*3); }
    wline(ctx,-16,-8,-34,2+Math.sin(t*3)*3,shade(col,0.9),8);
    ell(ctx,-36,3+Math.sin(t*3)*3,7,5,shade(col,0.82));
    body(0,-17,21,25,col);
    ell(ctx,0,-11,12,18,"#fdf3dc",0.95);
    wline(ctx,-8,-20,8,-20,"rgba(201,168,106,.6)",2);
    wline(ctx,-8,-11,8,-11,"rgba(201,168,106,.6)",2);
    body(0,-48,15.5,13.5,col);
    ell(ctx,5,-42,9,6.4,shade(col,1.18));
    circ(ctx,8,-44,1.7,"#7a5230"); circ(ctx,13,-43,1.5,"#7a5230");
    ctx.fillStyle="#fff8ea";
    for(const dir of [-1,1]){ ctx.beginPath(); ctx.moveTo(dir*9,-58);
      ctx.quadraticCurveTo(dir*15,-70,dir*17,-72);
      ctx.quadraticCurveTo(dir*12,-62,dir*4,-59); ctx.closePath(); ctx.fill(); softStroke(ctx,1.1); }
    eye(-5,-50,3.2); eye(6,-50,3.2);
    if(m.boss){ brow(-5,-57,1); brow(6,-57,-1);
      ctx.fillStyle="#f4c95d"; ctx.beginPath();
      ctx.moveTo(-9,-64); ctx.lineTo(-9,-72); ctx.lineTo(-4,-66); ctx.lineTo(0,-74);
      ctx.lineTo(4,-66); ctx.lineTo(9,-72); ctx.lineTo(9,-64);
      ctx.quadraticCurveTo(0,-61,-9,-64); ctx.closePath(); ctx.fill(); softStroke(ctx,1.1); }
    blush(-11,-43); blush(13,-43);
    ctx.fillStyle="#ffffff";
    for(const dx of [-3,3]){ ctx.beginPath();
      ctx.moveTo(dx-2,-38); ctx.lineTo(dx,-32.4); ctx.lineTo(dx+2,-38); ctx.closePath(); ctx.fill(); }
    ell(ctx,-13,-1,8,4.6,shade(col,0.86)); ell(ctx,13,-1,8,4.6,shade(col,0.86));
  } else if(kind==="octopus"){ // 圓滾章魚祭司
    ctx.lineCap="round";
    for(let i=-3;i<=3;i++){ ctx.strokeStyle=shade(col,0.92); ctx.lineWidth=7;
      ctx.beginPath(); ctx.moveTo(i*7,-12);
      ctx.quadraticCurveTo(i*11,1+Math.sin(now/260+i)*4,i*13.4,8); ctx.stroke();
      circ(ctx,i*13.4,8,3.6,shade(col,1.1)); }
    body(0,-31,22,23,col);
    blob(ctx,-8,-44,11,shade(col,1.18),0.7,6);
    eye(-7.4,-35,3.6); eye(7.4,-35,3.6);
    blush(-14,-28); blush(14,-28);
    ctx.strokeStyle="#7a5230"; ctx.lineWidth=2.2;
    ctx.beginPath(); ctx.arc(0,-27,5.4,0.2*Math.PI,0.8*Math.PI); ctx.stroke();
    if(m.boss){ circ(ctx,0,-56,5,"#f4c95d"); circ(ctx,0,-56,2.6,"#7fc8e8");
      for(let i=0;i<5;i++)circ(ctx,Math.sin(t*2.4+i*2.5)*24,-58+Math.cos(t*2+i)*7,2.2,"#dff5ff",0.9); }
    for(let i=0;i<4;i++)circ(ctx,-12+i*8,-50+((i*7)%5),2.4,"rgba(255,255,255,.65)",0.85);
  } else if(kind==="golem"){ // 苔蘚圓石魔像
    ctx.fillStyle=shade(col,0.92); rr(ctx,-26,-42,14,32,7); ctx.fill(); softStroke(ctx,1.6);
    rr(ctx,12,-42,14,32,7); ctx.fill(); softStroke(ctx,1.6);
    circ(ctx,-19,-8,8,shade(col,0.86)); circ(ctx,19,-8,8,shade(col,0.86));
    const g=ctx.createLinearGradient(0,-58,0,2);
    g.addColorStop(0,shade(col,1.14)); g.addColorStop(1,shade(col,0.86));
    ctx.fillStyle=g; rr(ctx,-19,-58,38,56,13); ctx.fill(); softStroke(ctx,1.8);
    blob(ctx,-9,-50,10,"#86cc62",0.9,4); blob(ctx,11,-42,8,"#74bd5a",0.85,8);
    circ(ctx,-13,-54,2.8,"#ff9eb5"); circ(ctx,14,-38,2.6,"#ffd166");
    eye(-6.4,-44,3); eye(6.4,-44,3);
    blush(-12,-37); blush(12,-37);
    circ(ctx,0,-27,5.6,"#ffe9a8"); circ(ctx,0,-27,3,"#f4c95d");
    ctx.strokeStyle="rgba(122,82,48,.5)"; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(-13,-16); ctx.lineTo(-4,-8); ctx.lineTo(-10,-2); ctx.stroke();
    ell(ctx,-11,3,9,4.6,shade(col,0.82)); ell(ctx,11,3,9,4.6,shade(col,0.82));
  } else if(kind==="slime"){ // 果凍史萊姆（王戴金冠）
    body(0,-17,23,19,col);
    blob(ctx,-8,-27,10,shade(col,1.2),0.75,6);
    ell(ctx,-9,-28,7.4,4.2,"rgba(255,255,255,.6)");
    eye(-7.4,-20,3.2); eye(7.4,-20,3.2);
    blush(-14,-14); blush(14,-14);
    ctx.strokeStyle="#7a5230"; ctx.lineWidth=2.2; ctx.lineCap="round";
    ctx.beginPath(); ctx.arc(0,-15,5,0.15*Math.PI,0.85*Math.PI); ctx.stroke();
    const lw=Math.sin(t*3.2+m.x)*0.13;
    ctx.save(); ctx.translate(0,-35); ctx.rotate(lw);
    ctx.fillStyle="#74bd5a"; ctx.beginPath();
    ctx.moveTo(0,0); ctx.quadraticCurveTo(-13,-11,-3,-15);
    ctx.quadraticCurveTo(2,-7,0,0); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#86cc62"; ctx.beginPath();
    ctx.moveTo(0,0); ctx.quadraticCurveTo(13,-12,4,-16);
    ctx.quadraticCurveTo(-1,-7,0,0); ctx.closePath(); ctx.fill();
    ctx.restore();
    if(m.boss){ ctx.fillStyle="#f4c95d"; ctx.beginPath();
      ctx.moveTo(-10,-38); ctx.lineTo(-10,-47); ctx.lineTo(-4,-41); ctx.lineTo(0,-49);
      ctx.lineTo(4,-41); ctx.lineTo(10,-47); ctx.lineTo(10,-38);
      ctx.quadraticCurveTo(0,-35,-10,-38); ctx.closePath(); ctx.fill(); softStroke(ctx,1.1); }
  } else if(kind==="beast"){ // 圓潤野獸（狼/豬/熊）
    const run=Math.sin(now/160+m.x)*4;
    ctx.lineCap="round";
    for(const [lx,ph] of [[-14,0],[-7,1],[10,1],[16,0]])
      wline(ctx,lx,-12,lx+(ph?run:-run),3,shade(col,0.88),6);
    body(0,-23,26,16.5,col);
    blob(ctx,-6,-30,13,shade(col,1.16),0.7,5);
    ell(ctx,2,-16,15,9,"#fdf3dc",0.9);
    ctx.strokeStyle=shade(col,0.9); ctx.lineWidth=5.4;
    ctx.beginPath(); ctx.moveTo(-24,-29);
    ctx.quadraticCurveTo(-37,-38,-35,-20+Math.sin(now/220)*5); ctx.stroke();
    circ(ctx,-35,-19+Math.sin(now/220)*5,5.4,shade(col,1.12));
    body(24,-35,13.4,11.4,col);
    ctx.fillStyle=shade(col,0.92);
    for(const dx of [16,27]){ ctx.beginPath(); ctx.moveTo(dx,-44);
      ctx.quadraticCurveTo(dx+2,-55,dx+5,-55);
      ctx.quadraticCurveTo(dx+7,-48,dx+8,-43); ctx.closePath(); ctx.fill(); softStroke(ctx,1.1);
      ell(ctx,dx+4,-47,2.4,3.6,"#ffb3a0",0.9); }
    ell(ctx,31,-30,7.4,5.6,shade(col,1.18));
    circ(ctx,36,-32,2.6,"#7a5230");
    eye(25,-38,2.9); blush(19,-31);
    ctx.fillStyle="#ffffff"; ctx.beginPath();
    ctx.moveTo(30,-26); ctx.lineTo(32,-20.6); ctx.lineTo(34,-26); ctx.closePath(); ctx.fill();
  } else if(kind==="undead"){ // 圓頭骷髏兵（療癒版）
    ctx.lineCap="round";
    wline(ctx,-9,-30,-18,-15,"#f4ecd6",5.4); wline(ctx,9,-30,18,-17,"#f4ecd6",5.4);
    circ(ctx,-18,-14,4,"#f4ecd6"); circ(ctx,18,-16,4,"#f4ecd6");
    wline(ctx,-4,-9,-6,4,"#f4ecd6",5); wline(ctx,4,-9,7,4,"#f4ecd6",5);
    ell(ctx,-7,5,6,3.4,"#e8dcc0"); ell(ctx,8,5,6,3.4,"#e8dcc0");
    blob(ctx,0,-24,14,"#b79ce0",0.92,6); // 破損紫袍
    ctx.strokeStyle="#fdf6e9"; ctx.lineWidth=3;
    for(let i=0;i<3;i++){ ctx.beginPath();
      ctx.arc(0,-30+i*7,10.4-i,0.15*Math.PI,0.85*Math.PI); ctx.stroke(); }
    circ(ctx,0,-48,13,"#fdf6e9"); softStroke(ctx,1.6);
    circ(ctx,-4.8,-49,4,"#5e4a72"); circ(ctx,4.8,-49,4,"#5e4a72");
    circ(ctx,-4,-50.4,1.7,"#a8e6f0"); circ(ctx,5.6,-50.4,1.7,"#a8e6f0");
    blush(-9,-43); blush(9,-43);
    ctx.fillStyle="#e8dcc0"; rr(ctx,-5,-40,10,4.6,2); ctx.fill();
    wline(ctx,-1.8,-40,-1.8,-35.6,"rgba(122,82,48,.6)",1.3);
    wline(ctx,1.8,-40,1.8,-35.6,"rgba(122,82,48,.6)",1.3);
    blob(ctx,7,-59,6,"#86cc62",0.9,3); circ(ctx,10,-61,2.4,"#ff9eb5");
  } else if(kind==="sheep"){ // 雲朵綿羊：蓬鬆雲朵毛＋小臉
    const fluff=[[-16,-26,15],[16,-26,15],[0,-38,19],[-8,-18,15],[10,-18,15],[0,-26,18]];
    for(const [fx,fy,fr] of fluff)blob(ctx,fx,fy,fr,"#ffffff",0.97,fx+fy);
    blob(ctx,-6,-42,12,"#fdf6ff",0.95,7);
    wline(ctx,-9,-8,-10,3,"#8a7a8e",5); wline(ctx,9,-8,10,3,"#8a7a8e",5);
    ell(ctx,-10,4,5.4,3,"#6b5a72"); ell(ctx,10,4,5.4,3,"#6b5a72");
    body(0,-30,11,10.4,"#f2d8e4");
    ell(ctx,-12,-34,5,3.4,"#f2d8e4"); ell(ctx,12,-34,5,3.4,"#f2d8e4"); // 耳朵
    blob(ctx,0,-41,8,"#ffffff",0.98,4); // 頭頂雲朵
    eye(-4,-31,2.7); eye(4,-31,2.7); blush(-7.6,-26); blush(7.6,-26);
    wline(ctx,-2.4,-24.6,0,-23.4,"#a86a7a",1.6); wline(ctx,0,-23.4,2.4,-24.6,"#a86a7a",1.6);
    circ(ctx,14,-44,3,"#ffd166"); circ(ctx,-17,-36,2.6,"#ff9eb5"); // 花飾
  } else if(kind==="fairy"){ // 花精靈/溫泉小精靈/月見溫泉女王：翅膀＋花瓣裙
    const queen=/女王/.test(m.name);
    const dress=queen?"#8a7ab8":"#f2a0b5", hair=queen?"#4a3a72":"#e86a9e";
    const flap=Math.sin(t*9)*0.35;
    for(const dir of [-1,1]){ ctx.save(); ctx.translate(dir*7,-38); ctx.rotate(dir*(0.5+flap));
      ell(ctx,dir*13,-6,15,7.5,"rgba(196,236,247,.75)"); ell(ctx,dir*11,4,11,5.6,"rgba(255,217,232,.7)");
      ctx.restore(); }
    ctx.fillStyle=dress; ctx.beginPath(); // 花瓣裙
    ctx.moveTo(-6,-34); ctx.quadraticCurveTo(-19,-16,-15,-8);
    ctx.quadraticCurveTo(-8,-13,-4,-7); ctx.quadraticCurveTo(0,-13,4,-7);
    ctx.quadraticCurveTo(8,-13,15,-8); ctx.quadraticCurveTo(19,-16,6,-34);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.4);
    body(0,-38,9.4,10,"#ffe0c2");
    wline(ctx,-8,-40,-16,-30,"#ffe0c2",4.6); wline(ctx,8,-40,16,-32,"#ffe0c2",4.6);
    body(0,-54,11,10.6,"#ffe0c2");
    blob(ctx,0,-62,11.4,hair,0.96,5); blob(ctx,-9,-54,6.4,hair,0.94,8);
    blob(ctx,9,-54,6.4,hair,0.94,11);
    if(queen){ ctx.fillStyle="#f4c95d"; ctx.beginPath(); // 月牙冠
      ctx.moveTo(-9,-66); ctx.lineTo(-6,-76); ctx.lineTo(-2,-68); ctx.lineTo(2,-78);
      ctx.lineTo(6,-68); ctx.lineTo(9,-76); ctx.lineTo(10,-64); ctx.closePath();
      ctx.fill(); softStroke(ctx,1.2); circ(ctx,0,-70,2.8,"#a8d8f0"); }
    else for(let k=0;k<5;k++)circ(ctx,Math.cos(k/5*6.28)*4.4,-66+Math.sin(k/5*6.28)*3,3,"#ffd166",0.95);
    eye(-4.2,-54,2.8); eye(4.2,-54,2.8); blush(-8,-49); blush(8,-49);
    if(m.boss){ brow(-4.2,-60,1); brow(4.2,-60,-1); }
    circ(ctx,0,-48.4,1.9,"#e86a7a");
    for(let i=0;i<3;i++)circ(ctx,-14+i*14,-14+Math.sin(t*3+i*2)*3,2,"#fff3a6",0.9); // 花粉光點
  } else if(kind==="bird"){ // 彩虹鳥：彩虹尾羽＋圓滾身體
    const tail=["#f49a9a","#f7c48d","#f7e38d","#a5dd82","#8fd0f0"];
    tail.forEach((col,i)=>{ ctx.strokeStyle=col; ctx.lineWidth=5.4; ctx.lineCap="round";
      ctx.beginPath(); ctx.moveTo(-13,-18);
      ctx.quadraticCurveTo(-30,-16+i*4,-38,-4+i*6+Math.sin(t*3+i)*3); ctx.stroke(); });
    wline(ctx,-4,-6,-4,4,"#e8a04e",3.6); wline(ctx,6,-6,6,4,"#e8a04e",3.6);
    ell(ctx,-4,5,5,2.6,"#e8a04e"); ell(ctx,6,5,5,2.6,"#e8a04e");
    body(0,-24,17,16,"#8fd0f0");
    ell(ctx,3,-18,10.4,10,"#fdf6e9",0.95);
    const flap=Math.sin(t*7)*7;
    ell(ctx,-6,-27-flap*0.4,13,7,"#6db8e8"); ell(ctx,-9,-25-flap*0.4,9,5,"#f2a0b5",0.9);
    body(11,-42,11.4,10.8,"#a8dcf7");
    blob(ctx,8,-52,7,"#f2a0b5",0.95,6); blob(ctx,15,-50,5.6,"#ffd166",0.95,9); // 羽冠
    eye(14,-43,3); blush(8,-37);
    ctx.fillStyle="#f4a95d"; ctx.beginPath();
    ctx.moveTo(20,-44); ctx.lineTo(31,-40); ctx.lineTo(20,-36); ctx.closePath();
    ctx.fill(); softStroke(ctx,1.2);
  } else if(kind==="windmill"){ // 風車守衛：小風車身體＋轉動葉片（王更大）
    ctx.fillStyle="#fdf6e9"; ctx.beginPath();
    ctx.moveTo(-15,4); ctx.lineTo(-10,-40); ctx.lineTo(10,-40); ctx.lineTo(15,4);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.6);
    isoPoly(ctx,[{x:-15,y:-40},{x:0,y:-54},{x:15,y:-40},{x:0,y:-32}],"#e86a5e",INK);
    ctx.fillStyle="#8a5a3b"; rr(ctx,-6,-16,12,20,6); ctx.fill(); softStroke(ctx,1.3);
    wline(ctx,-13,-30,-21,-18,"#c9b294",6); wline(ctx,13,-30,21,-20,"#c9b294",6);
    circ(ctx,-22,-17,4.6,"#b09a7a"); circ(ctx,22,-19,4.6,"#b09a7a");
    eye(-4.6,-33,2.8); eye(4.6,-33,2.8); blush(-9.4,-28); blush(9.4,-28);
    if(m.boss){ brow(-4.6,-39,1); brow(4.6,-39,-1); }
    ctx.save(); ctx.translate(0,-50); ctx.rotate(t*1.6);
    for(let i=0;i<4;i++){ ctx.rotate(Math.PI/2);
      ctx.fillStyle="#fff8ea"; ctx.beginPath();
      ctx.moveTo(0,0); ctx.lineTo(6,-7); ctx.lineTo(6,-30); ctx.lineTo(0,-34);
      ctx.closePath(); ctx.fill(); softStroke(ctx,1.2); }
    ctx.restore(); circ(ctx,0,-50,4.4,"#f4c95d"); softStroke(ctx,1.2);
    blob(ctx,-17,0,8,"#ffd9e8",0.95,3); blob(ctx,18,0,7,"#fff3a6",0.95,6);
  } else if(kind==="lantern"){ // 燈籠妖：漂浮紙燈籠＋小手小腳
    const fy3=Math.sin(t*2.2+m.x)*3.4;
    circ(ctx,0,-34+fy3,30,"rgba(255,196,110,.38)");
    wline(ctx,-13,-26+fy3,-20,-16+fy3,"#a86a4e",4.6);
    wline(ctx,13,-26+fy3,20,-18+fy3,"#a86a4e",4.6);
    circ(ctx,-21,-15+fy3,4,"#c98a5e"); circ(ctx,21,-17+fy3,4,"#c98a5e");
    body(0,-34+fy3,16,19,"#ffb36b");
    ctx.strokeStyle="rgba(201,111,74,.55)"; ctx.lineWidth=1.6;
    for(const dx of [-10,-5,0,5,10]){ ctx.beginPath();
      ctx.ellipse(dx*0.4,-34+fy3,Math.abs(dx)+2,18.4,0,0,7); ctx.stroke(); }
    ctx.fillStyle="#8a5a3b"; rr(ctx,-8,-56+fy3,16,6,3); ctx.fill();
    rr(ctx,-8,-17+fy3,16,6,3); ctx.fill();
    wline(ctx,0,-56+fy3,0,-64+fy3,"#8a5a3b",2.6); circ(ctx,0,-66+fy3,3,"#e86a5e");
    for(let i=-2;i<=2;i++)wline(ctx,i*3.4,-11+fy3,i*3.4,-3+fy3,"#e86a5e",2); // 流蘇
    eye(-5,-38+fy3,3); eye(5,-38+fy3,3); blush(-10,-32+fy3); blush(10,-32+fy3);
    ell(ctx,0,-29+fy3,3.4,4.2,"#a84e3a");
    circ(ctx,0,-34+fy3,6,"rgba(255,243,201,.75)");
  } else if(kind==="shroom"){ // 蘑菇精：傘蓋＋圓滾身體
    body(0,-16,14,16,"#fdf3dc");
    ell(ctx,0,-10,8,9,"#fff8ea",0.9);
    ctx.fillStyle="#e86a5e"; ctx.beginPath();
    ctx.moveTo(-24,-28); ctx.quadraticCurveTo(0,-56,24,-28);
    ctx.quadraticCurveTo(12,-21,0,-23); ctx.quadraticCurveTo(-12,-21,-24,-28);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.6);
    circ(ctx,-11,-36,4,"#fff8ea",0.9); circ(ctx,7,-42,5,"#fff8ea",0.9);
    circ(ctx,14,-31,3,"#fff8ea",0.9);
    eye(-5,-19,2.8); eye(5,-19,2.8); blush(-10,-14); blush(10,-14);
    ell(ctx,-8,2,6,3.4,"#c9a86a"); ell(ctx,8,2,6,3.4,"#c9a86a");
  } else if(kind==="turtle"){ // 蘆葦龜：苔蘚龜殼＋蘆葦
    ell(ctx,-15,1,7,4.4,shade(col,0.86)); ell(ctx,15,1,7,4.4,shade(col,0.86));
    body(-2,-17,25,16,shade(col,0.94));
    blob(ctx,-8,-27,12,"#86cc62",0.9,4); blob(ctx,8,-24,9,"#74bd5a",0.85,8);
    ctx.strokeStyle="rgba(122,82,48,.45)"; ctx.lineWidth=1.8;
    ctx.beginPath(); ctx.ellipse(-2,-17,16,10,0,0,7); ctx.stroke();
    wline(ctx,-12,-30,-14,-46,"#74bd5a",3); ell(ctx,-14,-49,3.4,7,"#c9a86a");
    body(24,-24,10.4,9.4,shade(col,1.08));
    eye(27,-26,2.7); blush(20,-20);
    circ(ctx,33,-22,1.8,"#7a5230");
  } else if(kind==="bat"){ // 夜巡蝙蝠：拍翅＋大耳朵
    const flap=Math.sin(now/130)*10;
    for(const dir of [-1,1]){ ctx.fillStyle=shade(col,0.85); ctx.beginPath();
      ctx.moveTo(dir*7,-30);
      ctx.quadraticCurveTo(dir*34,-48-flap,dir*42,-26-flap);
      ctx.quadraticCurveTo(dir*30,-30,dir*24,-18);
      ctx.quadraticCurveTo(dir*15,-24,dir*9,-15);
      ctx.closePath(); ctx.fill(); softStroke(ctx,1.5); }
    body(0,-24,14,16,col);
    ell(ctx,0,-18,8,10,"#fdf3dc",0.9);
    for(const dir of [-1,1]){ ctx.fillStyle=shade(col,0.92); ctx.beginPath();
      ctx.moveTo(dir*6,-38); ctx.lineTo(dir*9,-52); ctx.lineTo(dir*13,-39);
      ctx.closePath(); ctx.fill(); softStroke(ctx,1.1);
      ell(ctx,dir*9,-44,2.4,4,"#ffb3a0",0.9); }
    eye(-4.6,-29,3); eye(4.6,-29,3); blush(-9,-23); blush(9,-23);
    ctx.fillStyle="#ffffff";
    for(const dx of [-3,3]){ ctx.beginPath(); ctx.moveTo(dx-1.8,-20);
      ctx.lineTo(dx,-15); ctx.lineTo(dx+1.8,-20); ctx.closePath(); ctx.fill(); }
  } else if(kind==="crab"){ // 泥沼蟹/黑曜甲蟲：圓殼＋大螯
    ctx.lineCap="round";
    for(const dir of [-1,1]) for(let i=0;i<3;i++)
      wline(ctx,dir*14,-10+i*3,dir*(26+i*3),2+i*2,shade(col,0.85),4.6);
    body(0,-20,23,15,col);
    blob(ctx,-7,-28,10,shade(col,1.16),0.75,5);
    for(const dir of [-1,1]){ circ(ctx,dir*25,-30,9,shade(col,1.02));
      ctx.fillStyle="#fdf6e9"; ctx.beginPath();
      ctx.moveTo(dir*25,-38); ctx.lineTo(dir*31,-30); ctx.lineTo(dir*25,-24);
      ctx.closePath(); ctx.fill(); }
    wline(ctx,-6,-33,-7,-42,shade(col,0.8),3); wline(ctx,6,-33,7,-42,shade(col,0.8),3);
    eye(-7,-44,3); eye(7,-44,3); blush(-13,-18); blush(13,-18);
    ctx.strokeStyle="#7a5230"; ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(0,-19,5,0.2*Math.PI,0.8*Math.PI); ctx.stroke();
  } else if(kind==="spider"){ // 破牆蜘蛛：八腳＋圓腹
    ctx.lineCap="round";
    const step=m.moving?Math.sin(now/90)*4:0;
    for(const dir of [-1,1]) for(let i=0;i<4;i++){
      const ly=-26+i*8, lift=(i%2?step:-step);
      ctx.strokeStyle=shade(col,0.78); ctx.lineWidth=4.2;
      ctx.beginPath(); ctx.moveTo(dir*12,ly);
      ctx.quadraticCurveTo(dir*28,ly-10,dir*34,2+lift); ctx.stroke(); }
    body(-4,-22,19,16,col);
    blob(ctx,-10,-30,9,shade(col,1.15),0.7,6);
    circ(ctx,-8,-24,3.4,"#f2a0b5",0.85); circ(ctx,1,-17,2.8,"#ffd166",0.85);
    body(15,-27,11,10,shade(col,1.06));
    eye(13,-29,2.8); eye(20,-29,2.8); blush(10,-23);
    ctx.fillStyle="#ffffff";
    for(const dx of [14,19]){ ctx.beginPath(); ctx.moveTo(dx-1.8,-21);
      ctx.lineTo(dx,-16.4); ctx.lineTo(dx+1.8,-21); ctx.closePath(); ctx.fill(); }
  } else { // brute：圓潤壯碩怪（獸人系，大眼睛腮紅）
    ctx.lineCap="round";
    wline(ctx,-14,-33,-22,-14,shade(col,0.9),8.4);
    wline(ctx,14,-33,22,-16,shade(col,0.9),8.4);
    circ(ctx,-22,-13,5.4,shade(col,0.96)); circ(ctx,22,-15,5.4,shade(col,0.96));
    wline(ctx,-6,-9,-8,4,shade(col,0.88),7); wline(ctx,6,-9,9,4,shade(col,0.88),7);
    ell(ctx,-9,5,7,3.8,"#8a5a3b"); ell(ctx,10,5,7,3.8,"#8a5a3b");
    body(0,-25,18.4,20,col);
    ell(ctx,0,-19,11,13,"#fdf3dc",0.92);
    ctx.fillStyle="#a9744f"; rr(ctx,-13,-15,26,6.4,3); ctx.fill();
    circ(ctx,0,-11.8,3,"#f4c95d");
    body(0,-50,13.4,12.4,col);
    blob(ctx,0,-60,10,shade(col,0.8),0.9,8); // 莫霍克髮束
    ctx.fillStyle="#fff8ea";
    for(const dir of [-1,1]){ ctx.beginPath(); ctx.moveTo(dir*10,-57);
      ctx.quadraticCurveTo(dir*17,-66,dir*19,-67);
      ctx.quadraticCurveTo(dir*14,-58,dir*4,-56); ctx.closePath(); ctx.fill(); softStroke(ctx,1.1); }
    eye(-4.8,-51,3.1); eye(4.8,-51,3.1);
    if(m.boss){ brow(-4.8,-58,1); brow(4.8,-58,-1); }
    blush(-10,-45); blush(10,-45);
    ctx.fillStyle="#ffffff";
    for(const dx of [-5,5]){ ctx.beginPath(); ctx.moveTo(dx-2.2,-41);
      ctx.lineTo(dx,-47); ctx.lineTo(dx+2.2,-41); ctx.closePath(); ctx.fill(); }
    circ(ctx,0,-46,1.8,"#7a5230");
  }
  /* v3.3 物種待機小動作＋狀態表情 overlay（代表性動作，數量依密度封頂） */
  {
    const act=idle?idlePulse:0, nm=m.name||"";
    ctx.lineCap="round";
    if(kind==="beast"){
      if(/兔/.test(nm)){ const tw=act*Math.sin(t*18)*0.16;
        for(const dx of [17,27]){ ctx.save(); ctx.translate(dx,-45); ctx.rotate(tw*(dx<22?-1:1));
          ell(ctx,0,-13,4.6,14,shade(col,1.05)); ell(ctx,0,-13,2.2,9,"#ffb3a0",0.9);
          ctx.restore(); } }
      else if(/鹿/.test(nm)){ ctx.strokeStyle="#a9744f"; ctx.lineWidth=2.6;
        for(const dir of [-1,1]){ ctx.beginPath(); ctx.moveTo(22+dir*4,-45);
          ctx.quadraticCurveTo(22+dir*10,-58,22+dir*15,-60-act*4); ctx.stroke();
          wline(ctx,22+dir*9,-54,22+dir*14,-58,"#a9744f",2); }
        if(act>0.25)circ(ctx,36,-18+act*7,3,"#86cc62",0.9); }
      else if(/狐/.test(nm)){ blob(ctx,-34,-28+Math.sin(t*5)*3,9,shade(col,1.12),0.95,seed*9);
        if(act>0.3){ ell(ctx,18,-43,3,5,shade(col,0.9)); } }
      else if(/熊/.test(nm)&&act>0.2){ circ(ctx,18,-48+Math.sin(t*10)*3,6,shade(col,0.92)); }
      else if(act>0.25){ ell(ctx,17,-46,3.4,5.5,shade(col,0.92));
        ell(ctx,28,-46,3.4,5.5,shade(col,0.92)); }
    }else if(kind==="slime"){
      if(q!=="off")for(let i=0;i<(q==="low"?2:4);i++){
        const ph=(t*0.55+i/4+seed)%1;
        circ(ctx,-14+i*9,-34-ph*18,1.6+ph*2,"rgba(255,255,255,.75)",(1-ph)*0.8); }
    }else if(kind==="bat"){
      if(act>0.25){ ell(ctx,-8,-47,3,6,shade(col,0.9)); ell(ctx,8,-47,3,6,shade(col,0.9)); }
      if(q==="high"&&act>0.55)circ(ctx,18,-52,2,"#fff3a6",0.9);
    }else if(kind==="spider"){
      if(idle&&q!=="off"){ ctx.strokeStyle="rgba(255,250,238,.72)"; ctx.lineWidth=1.3;
        const web=q==="low"?3:5;
        for(let i=0;i<web;i++){ ctx.beginPath(); ctx.moveTo(-28,-48);
          ctx.quadraticCurveTo(-8,-34+i*7,24,-44+i*9); ctx.stroke(); }
        if(act>0.3)circ(ctx,28,-8+Math.sin(t*12)*3,3.4,shade(col,0.9)); }
    }else if(kind==="undead"){
      if(act>0.2){ wline(ctx,-5,-38,-5,-34+act*3,"#e8dcc0",3);
        wline(ctx,5,-38,5,-34+act*3,"#e8dcc0",3); }
      if(q==="high")for(let i=0;i<3;i++)
        circ(ctx,-18+i*18,-18+Math.sin(t*2.4+i*2)*5,2.2,"rgba(168,230,240,.75)",0.8);
    }else if(kind==="shroom"){
      if(q!=="off")for(let i=0;i<(q==="low"?3:6);i++){
        const ph=(t*0.4+i/6+seed)%1;
        circ(ctx,-18+i*7,-42-ph*20,1.5+ph*1.6,"#fff3a6",(1-ph)*0.85); }
    }else if(kind==="turtle"){
      if(act>0.35)ell(ctx,24,-24,8,7,shade(col,0.96)); // 縮頭
      wline(ctx,-14,-46,-14+Math.sin(t*2.6)*3,-58,"#74bd5a",2.6);
    }else if(kind==="crab"){
      const snap=act>0.25?Math.sin(t*14)*3:0;
      wline(ctx,-25,-38,-31,-43+snap,shade(col,0.9),3.4);
      wline(ctx,25,-38,31,-43-snap,shade(col,0.9),3.4);
    }else if(kind==="bird"){
      if(act>0.3){ ctx.strokeStyle="#7a5230"; ctx.lineWidth=2;
        ctx.beginPath(); ctx.arc(18,-34,5,0.2,2.4); ctx.stroke();
        circ(ctx,25,-48,2,"#fff3a6",0.9); } // 理羽＋音符光點
    }else if(kind==="sheep"){
      if(act>0.45){ ell(ctx,0,-24,3.6,4.6,"#a86a7a"); // 打哈欠
        ctx.font="bold 13px sans-serif"; ctx.textAlign="center";
        ctx.fillStyle="rgba(122,92,51,.75)"; ctx.fillText("Z",17,-48-act*6); }
    }else if(kind==="fairy"){
      if(q!=="off")for(let i=0;i<(q==="low"?3:6);i++){
        const a=t*2.8+i*1.047;
        circ(ctx,Math.cos(a)*24,-34+Math.sin(a)*16,1.8,"#fff3a6",0.85); }
    }else if(kind==="lantern"){
      const sway=Math.sin(t*2.8+seed*8)*4;
      wline(ctx,-10,-8,-13+sway,2,"#e86a5e",2); wline(ctx,10,-8,13+sway,2,"#e86a5e",2);
    }else if(kind==="golem"){
      circ(ctx,0,-27,7+Math.sin(t*3.4)*1.4,"rgba(255,233,168,.55)");
      if(act>0.3)circ(ctx,-15,-56,2.6,"#ff9eb5",0.95);
    }else if(kind==="dragon"){
      if(q!=="off"&&act>0.35)for(let i=0;i<(q==="low"?2:4);i++){
        const ph=(t*0.7+i/4)%1;
        circ(ctx,16+ph*18,-43-ph*12,2+ph*4,"rgba(255,240,220,.7)",(1-ph)*0.75); }
    }else if(kind==="octopus"){
      if(q!=="off")for(let i=0;i<(q==="low"?2:5);i++){
        const ph=(t*0.5+i/5+seed)%1;
        circ(ctx,-20+i*10,-52-ph*24,1.8+ph*2.4,"rgba(190,240,255,.8)",(1-ph)*0.85); }
    }else if(kind==="brute"&&act>0.25){
      circ(ctx,-8,-34+Math.sin(t*11)*3,6,shade(col,0.92));
      circ(ctx,8,-34-Math.sin(t*11)*3,6,shade(col,0.92)); // 捶胸
    }
    // 表情：受擊 >< 眼、警戒怒眉、逃跑驚慌、低血疲憊
    const eyeY={beast:-38,turtle:-26,spider:-29,bird:-43,crab:-44,bat:-29,
      sheep:-31,fairy:-54,lantern:-38,windmill:-33,shroom:-19,undead:-49,
      slime:-20,golem:-44,dragon:-50,octopus:-35,brute:-51,tower:-46}[kind]||-36;
    const eyeX=kind==="beast"||kind==="turtle"||kind==="spider"||kind==="bird"?[20,29]:[-6,6];
    if(hurt){
      ctx.strokeStyle="#4a3220"; ctx.lineWidth=2.2;
      for(const ex of eyeX){ wline(ctx,ex-3,eyeY-3,ex+3,eyeY+3,"#4a3220",2.2);
        wline(ctx,ex+3,eyeY-3,ex-3,eyeY+3,"#4a3220",2.2); }
      ell(ctx,eyeX[0]+4.5,eyeY+9,3,4,"#8a4638");
      detailStats.expressions++;
    }else if(fleeing){
      for(const ex of eyeX){ circ(ctx,ex,eyeY,4.6,"#ffffff");
        circ(ctx,ex+1.6,eyeY,1.7,"#4a3220"); }
      ell(ctx,eyeX[0]+4.5,eyeY+10,3.4,4.4,"#8a4638");
      if(q!=="off"){ const drops=detailCap("panic",q);
        for(let i=0;i<drops;i++){ const ph=(t*1.7+i/drops)%1;
          ell(ctx,-22-ph*18,eyeY-8+i*6,1.8,2.8,"rgba(127,200,232,.92)",1-ph); }
        ctx.strokeStyle="rgba(122,92,51,.65)"; ctx.lineWidth=2;
        for(let i=0;i<3;i++){ ctx.beginPath();
          ctx.moveTo(-30,eyeY+8+i*8); ctx.lineTo(-46-Math.sin(t*16+i)*5,eyeY+8+i*8); ctx.stroke(); } }
      detailStats.expressions++;
    }else if(alert&&temper==="aggro"){
      brow(eyeX[0],eyeY-7,1); brow(eyeX[1],eyeY-7,-1);
      ctx.font="bold 18px sans-serif"; ctx.textAlign="center";
      ctx.fillStyle="#d94f4f"; ctx.strokeStyle="rgba(255,250,238,.95)"; ctx.lineWidth=3.4;
      ctx.strokeText("❗",0,eyeY-24+Math.sin(t*10)*2);
      ctx.fillText("❗",0,eyeY-24+Math.sin(t*10)*2); ctx.lineWidth=1;
      detailStats.expressions++;
    }else if(hpRatio<0.3&&kind!=="tower"){
      ctx.strokeStyle="#7a5230"; ctx.lineWidth=2;
      for(const ex of eyeX){ ctx.beginPath();
        ctx.arc(ex,eyeY-1,3.6,0.15*Math.PI,0.85*Math.PI); ctx.stroke(); }
      detailStats.expressions++;
    }
    if(enraged){ // 紅眼＋蒸氣
      ctx.save(); ctx.globalCompositeOperation="lighter";
      for(const ex of eyeX)drawSoftEllipse(ctx,ex,eyeY,9,9,"rgba(255,64,64,1)",0.78);
      ctx.restore();
      for(const ex of eyeX)circ(ctx,ex,eyeY,2.2,"#ff2e2e");
      if(q!=="off"){ const steam=detailCap("steam",q);
        for(let i=0;i<steam;i++){ const ph=(t*0.85+i/steam)%1;
          const sx2=(i%2?18:-18)+Math.sin(t*5+i)*5, sy2=-48-ph*34;
          circ(ctx,sx2,sy2,3+ph*7,"rgba(255,248,238,.78)",(1-ph)*0.72); } }
      detailStats.expressions++;
    }
  }
  if(hurt){ ctx.globalAlpha=0.5; ctx.fillStyle="#ffffff";
    ctx.beginPath(); ctx.ellipse(0,-28,27,31,0,0,7); ctx.fill(); ctx.globalAlpha=1;
    const stars=q==="off"?0:q==="low"?2:4;
    for(let i=0;i<stars;i++){ const a=t*9+i*1.7;
      circ(ctx,Math.cos(a)*24,-44+Math.sin(a)*12,2.4,"#ffd166",0.95); } }
  if(now<m.stunUntil){ ctx.font="17px serif"; ctx.textAlign="center";
    ctx.fillText("💫",0,-70); }
  if(opts.night&&kind!=="tower"){ // v3.2 夜晚怪物眼睛發光
    ctx.save(); ctx.globalCompositeOperation="lighter";
    const ey=kind==="beast"||kind==="turtle"||kind==="spider"||kind==="bird"?-36:-42;
    for(const dx of [-5,5])drawSoftEllipse(ctx,dx,ey,7,7,"rgba(255,230,140,1)",0.55);
    ctx.restore(); }
  ctx.restore();
}
/* ===== v2.5 寵物（原創水彩圓潤造型，6 種）===== */
function drawPet(ctx,x,y,kind,face=1,bob=0,now=Date.now(),opts={}){
  const t=now/1000, q=normalizeQuality(opts.quality);
  const seed=hashSeed(opts.seed||kind);
  const moving=!!opts.moving, speed=Math.max(0,Math.min(1.8,opts.speed==null?(moving?1:0):opts.speed));
  const run=moving&&speed>0.72;
  const idlePulse=!moving?cyclePulse(now,7,5.1,1.45,seed):0;
  if(idlePulse>0.05)detailStats.idleActions++;
  detailStats.pets++;
  const runBob=moving?Math.abs(Math.sin(t*(run?15:10)+seed*8))*(run?4.6:2.6):0;
  if(!opts.skipShadow)shadow(ctx,x,y+3,15,
    {lift:Math.max(0,bob)+runBob,quality:opts.quality,alpha:0.32});
  if(run&&q!=="off"){ // 跟隨加速：速度線＋腳下小塵（封頂）
    ctx.save(); ctx.strokeStyle="rgba(169,140,100,.55)"; ctx.lineWidth=2; ctx.lineCap="round";
    const lines=q==="low"?2:4;
    for(let i=0;i<lines;i++){ const ph=(t*2.4+i/lines)%1;
      ctx.globalAlpha=(1-ph)*0.75; ctx.beginPath();
      ctx.moveTo(x-(face<0?-1:1)*(16+ph*22),y-8-i*6);
      ctx.lineTo(x-(face<0?-1:1)*(30+ph*28),y-8-i*6); ctx.stroke(); }
    for(let i=0;i<(q==="low"?2:4);i++){ const ph=(t*1.9+i/4)%1;
      circ(ctx,x-(face<0?-1:1)*(8+ph*20),y+2-ph*5,2+ph*3,"rgba(232,220,192,.8)",(1-ph)*0.7); }
    ctx.restore(); detailStats.drawOps+=lines+(q==="low"?2:4);
  }
  /* v7.6 寵物動作包：6 物種 x 3 進化階段專屬圖、跟隨彈跳、攻擊前衝、閒置愛心 */
  const stage=Math.max(0,Math.min(2,opts.stage|0));
  const petSpr="pet-"+kind+(stage||"");
  if(spriteReady(petSpr)){
    if(stage===2&&q!=="off"){ ctx.save(); ctx.globalAlpha=0.5+0.2*Math.sin(t*4+seed*9);
      ctx.strokeStyle="#f4c95d"; ctx.lineWidth=2.2;
      ctx.beginPath(); ctx.ellipse(x,y+3,26,12,0,0,7); ctx.stroke(); ctx.restore(); }
    drawSprite(ctx,petSpr,x,y+4-bob-runBob,[68,76,84][stage],face<0, // v8.54 寵物放大
      {now,moving,phase:seed*10,atkAge:opts.atkAge==null?null:opts.atkAge});
    const idleHeart=!moving&&((now/1000+seed*13)%9)<1.6;
    if(idleHeart&&q!=="off"){ ctx.save(); ctx.font="14px sans-serif"; ctx.textAlign="center";
      ctx.globalAlpha=0.85; ctx.fillText(stage===2?"✨":"❤️",x+18,y-58-Math.sin(t*3)*3); ctx.restore(); }
    detailStats.drawOps++; return;
  }
  ctx.save(); ctx.translate(x,y+bob-runBob);
  ctx.scale(face<0?-1:1,1); ctx.rotate(moving?0.06*speed:Math.sin(t*1.7+seed*7)*0.018);
  ctx.scale(1+(run?0.05:0),1-(run?0.025:0));
  const body=(bx,by,rx,ry,fill)=>{ const g=ctx.createLinearGradient(0,by-ry,0,by+ry);
    g.addColorStop(0,shade(fill,1.16)); g.addColorStop(1,shade(fill,0.87));
    ctx.fillStyle=g; ctx.beginPath(); ctx.ellipse(bx,by,rx,ry,0,0,7); ctx.fill(); softStroke(ctx,1.4); };
  const eye=(ex,ey,r=2.4)=>{ circ(ctx,ex,ey,r+1.4,"#ffffff");
    circ(ctx,ex,ey,r,"#4a3220"); circ(ctx,ex+r*0.36,ey-r*0.4,r*0.38,"#ffffff"); };
  const blush=(bx,by)=>ell(ctx,bx,by,3.6,2.4,"#ffb3a0",0.85);
  const wag=Math.sin(t*7)*4;
  if(kind==="cat"){ // 小貓：橘貓、三角耳、翹尾巴
    wline(ctx,-11,-10,-20,-24+wag,"#f0a35e",5);
    circ(ctx,-20,-25+wag,3.4,"#f7c489");
    body(0,-11,13,11,"#f5b26b"); ell(ctx,2,-7,7,6,"#fdf3dc",0.95);
    for(const dx of [-7,7]){ ctx.fillStyle="#f5b26b"; ctx.beginPath();
      ctx.moveTo(dx-5,-27); ctx.lineTo(dx,-38); ctx.lineTo(dx+5,-27);
      ctx.closePath(); ctx.fill(); softStroke(ctx,1.2);
      ctx.fillStyle="#ffb3a0"; ctx.beginPath();
      ctx.moveTo(dx-2.4,-29); ctx.lineTo(dx,-35); ctx.lineTo(dx+2.4,-29);
      ctx.closePath(); ctx.fill(); }
    body(3,-23,11,10,"#f7c489");
    wline(ctx,-2,-31,-2,-27,"#d98a4a",2); wline(ctx,3,-32,3,-28,"#d98a4a",2);
    eye(0,-24); eye(8,-24); blush(-4,-19); blush(11,-19);
    circ(ctx,4,-20.5,1.6,"#e86a5e");
    wline(ctx,4,-19,2,-17.4,"#a86a4e",1.4); wline(ctx,4,-19,6,-17.4,"#a86a4e",1.4);
    ell(ctx,-6,0,5,3,"#f7c489"); ell(ctx,8,0,5,3,"#f7c489");
  } else if(kind==="dog"){ // 小狗：垂耳、搖尾巴、紅項圈
    wline(ctx,-12,-12,-21,-20+wag*1.4,"#c98a5e",5.4);
    body(0,-11,14,11,"#e0aa74"); ell(ctx,2,-7,7.4,6,"#fdf3dc",0.95);
    ell(ctx,-6,-24,5,9,"#a9744f"); ell(ctx,12,-24,5,9,"#a9744f");
    body(3,-23,11,10,"#ecc08c");
    ell(ctx,8,-18,6,4.6,"#fdf3dc");
    eye(0,-25); eye(8,-25); blush(-4,-20);
    ell(ctx,11,-20,2.8,2.2,"#4a3220");
    ell(ctx,9,-15.4,3,2.4,"#ff9eb5"); // 舌頭
    ctx.strokeStyle="#d94f4f"; ctx.lineWidth=3.4; ctx.beginPath();
    ctx.arc(3,-17,9,0.35,2.4); ctx.stroke();
    circ(ctx,7,-9.4,2.6,"#f4c95d");
    ell(ctx,-7,0,5,3,"#ecc08c"); ell(ctx,8,0,5,3,"#ecc08c");
  } else if(kind==="bird"){ // 小鳥：圓身、拍翅、呆毛
    const flap=Math.sin(t*9)*4;
    ell(ctx,-12,-14-flap,8,5,"#7fb8e0");
    body(0,-14,12,11,"#a8d4f0"); ell(ctx,3,-9,7,6.4,"#fdf6e9",0.97);
    ell(ctx,10,-12-flap,8,5,"#8fc6ea");
    body(4,-26,9.4,8.6,"#bfe0f5");
    wline(ctx,3,-34,1,-40,"#7fb8e0",2.6); wline(ctx,6,-34,7,-41,"#7fb8e0",2.6);
    circ(ctx,0,-41,2.2,"#f4c95d"); circ(ctx,8,-42,2.2,"#ff9eb5");
    eye(2,-27); eye(9,-27); blush(-2,-22); blush(12,-22);
    ctx.fillStyle="#f0a35e"; ctx.beginPath();
    ctx.moveTo(11,-24); ctx.lineTo(17,-22); ctx.lineTo(11,-20);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.1);
    wline(ctx,-3,-3,-3,1,"#f0a35e",2.2); wline(ctx,5,-3,5,1,"#f0a35e",2.2);
  } else if(kind==="slime"){ // 史萊姆寶寶：果凍彈跳、葉芽
    const sq=1+Math.sin(t*5)*0.08;
    ctx.scale(2-sq,sq);
    blob(ctx,0,-13,15,"#9fe08a",0.92,3);
    blob(ctx,-4,-20,8,"#c8f2b0",0.8,7);
    ell(ctx,-6,-24,4.4,2.6,"rgba(255,255,255,.75)");
    wline(ctx,0,-27,0,-33,"#5da24e",2.6);
    ell(ctx,-4,-34,5,3,"#86cc62"); ell(ctx,4,-35,5,3,"#74bd5a");
    eye(-4,-15,2.8); eye(5,-15,2.8); blush(-9,-10); blush(10,-10);
    ctx.strokeStyle="#4e7a3e"; ctx.lineWidth=1.8; ctx.beginPath();
    ctx.arc(0.5,-12,3.4,0.3,2.8); ctx.stroke();
  } else if(kind==="fox"){ // 小狐狸：大耳、大尾巴、白頰
    blob(ctx,-16,-12+wag*0.5,11,"#e8845a",0.97,5);
    blob(ctx,-21,-16+wag*0.5,6,"#fdf3dc",0.97,9);
    body(0,-11,13,11,"#f09a5e"); ell(ctx,2,-7,7,6,"#fdf3dc",0.95);
    for(const dx of [-6,8]){ ctx.fillStyle="#e8845a"; ctx.beginPath();
      ctx.moveTo(dx-5.4,-26); ctx.lineTo(dx,-40); ctx.lineTo(dx+5.4,-26);
      ctx.closePath(); ctx.fill(); softStroke(ctx,1.2);
      ctx.fillStyle="#7a4630"; ctx.beginPath();
      ctx.moveTo(dx-2.6,-36); ctx.lineTo(dx,-40); ctx.lineTo(dx+2.6,-36);
      ctx.closePath(); ctx.fill(); }
    body(3,-22,11,10,"#f5ab72");
    ell(ctx,-3,-17,6,5,"#fdf3dc",0.97); ell(ctx,9,-17,6,5,"#fdf3dc",0.97);
    eye(0,-24); eye(8,-24); blush(-5,-20);
    circ(ctx,4,-19,1.9,"#4a3220");
    ell(ctx,-6,0,5,3,"#7a4630"); ell(ctx,8,0,5,3,"#7a4630");
  } else { // cloudsheep 雲朵羊寶寶：雲朵毛、粉臉、小角
    for(const dx of [-7,6]){ ctx.strokeStyle="#c9a86a"; ctx.lineWidth=3.4;
      ctx.beginPath(); ctx.arc(dx,-30,5,3.4,6.4); ctx.stroke(); }
    wline(ctx,-6,-8,-6,1,"#8a6a52",4); wline(ctx,7,-8,7,1,"#8a6a52",4);
    blob(ctx,0,-15,16,"#ffffff",0.98,4);
    blob(ctx,-9,-21,10,"#fdf6ff",0.95,8); blob(ctx,9,-22,10,"#ffffff",0.95,2);
    blob(ctx,0,-27,11,"#ffffff",0.98,6);
    ell(ctx,4,-19,8,7,"#f7c8b8");
    eye(1,-20); eye(8,-20); blush(-2,-15); blush(11,-15);
    wline(ctx,4,-16,2.6,-14.4,"#a86a4e",1.4); wline(ctx,4,-16,5.4,-14.4,"#a86a4e",1.4);
    circ(ctx,-13,-26,3,"#ffd9e8"); circ(ctx,14,-28,2.6,"#fff3a6");
  }
  /* v3.3 寵物待機小動作（週期性，不常駐搶戲） */
  if(idlePulse>0.08){
    const a=idlePulse; ctx.lineCap="round";
    if(kind==="cat"){ // 舔毛：抬前爪到嘴邊＋小舌頭
      circ(ctx,10,-20+a*2,5,"#f7c489"); ell(ctx,7,-20,2.6,3.6,"#ff9eb5",a);
      wline(ctx,3,-17,8,-19,"#d98a4a",2,a);
    }else if(kind==="dog"){ // 搖尾加速＋吐舌喘氣、耳朵彈
      wline(ctx,-12,-12,-23,-23+Math.sin(t*18)*6,"#c98a5e",5.4,a);
      ell(ctx,10,-14.5,3.4,3,"#ff9eb5",a);
      ell(ctx,-6,-25+Math.sin(t*12)*1.6,5,9,"#a9744f",a*0.85);
    }else if(kind==="bird"){ // 啄羽理毛＋小羽毛飄落
      ctx.strokeStyle="#5e9cc9"; ctx.lineWidth=2.4;
      ctx.beginPath(); ctx.arc(8,-22,6,0.4,2.5); ctx.stroke();
      ell(ctx,15,-16+a*7,3.6,1.8,"#bfe0f5",a*0.9);
    }else if(kind==="slime"){ // 額外彈跳壓縮＋泡泡
      ell(ctx,0,-5,15+a*3,4,"rgba(159,224,138,.55)",a);
      if(q!=="off")for(let i=0;i<(q==="low"?2:4);i++)
        circ(ctx,-12+i*8,-30-a*10-i*2,1.7+i*0.4,"rgba(255,255,255,.8)",a*0.85);
    }else if(kind==="fox"){ // 耳朵抖動＋尾巴捲起
      ell(ctx,-6,-34+Math.sin(t*16)*2,3,7,"#e8845a",a);
      ell(ctx,8,-34-Math.sin(t*16)*2,3,7,"#e8845a",a);
      blob(ctx,-18,-18+a*5,8,"#fdf3dc",a*0.9,seed*9);
    }else{ // cloudsheep 打哈欠＋Zzz
      ell(ctx,4,-16,3.6,4.8,"#a86a7a",a);
      ctx.font="bold 12px sans-serif"; ctx.textAlign="center";
      ctx.fillStyle="rgba(122,92,51,.78)"; ctx.globalAlpha=a;
      ctx.fillText("Z",16,-34-a*7); ctx.globalAlpha=1;
    }
    detailStats.drawOps+=3;
  }
  ctx.restore();
}
/* ===== v2.5 家園場景（等角水彩：小屋/庭院/柵欄/大樹鞦韆/花圃/家具格）===== */
const HOME_COLS=8, HOME_ROWS=5;
function homeCellPos(col,row,w,h){
  // 庭院地板菱形區：中心偏下，格子等角排布
  const cx=w*0.52, cy=h*0.40, hw=w*0.052, hh=h*0.052;
  return { x:cx+(col-row)*hw, y:cy+(col+row)*hh, hw, hh };
}
function homeCellAt(px,py,w,h){
  let best=null,bd=1e9;
  for(let r=0;r<HOME_ROWS;r++)for(let c=0;c<HOME_COLS;c++){
    const p=homeCellPos(c,r,w,h);
    const d=Math.hypot(p.x-px,(p.y-py)*1.9);
    if(d<bd){bd=d;best={x:c,y:r};}
  }
  return bd<w*0.085?best:null;
}
function drawFurniture(ctx,fid,x,y,s,now,opts={}){
  const t=now/1000;
  if(!opts.skipShadow)longShadow(ctx,x,y+2,24*s,30*s,{quality:opts.quality,alpha:0.22});
  ctx.save(); ctx.translate(x,y); ctx.scale(s,s);
  const box=(bx,by,bw,bh,col,r=3)=>{ ctx.fillStyle=col; rr(ctx,bx,by,bw,bh,r); ctx.fill(); softStroke(ctx,1.4); };
  if(fid==="chair"){ box(-9,-22,18,16,"#c98a5e",4); box(-11,-8,22,6,"#e0aa74",3);
    wline(ctx,-8,-2,-8,4,"#8a5a3b",3.4); wline(ctx,8,-2,8,4,"#8a5a3b",3.4); }
  else if(fid==="plant"){ ctx.fillStyle="#c2553c"; ctx.beginPath();
    ctx.moveTo(-9,-8); ctx.lineTo(9,-8); ctx.lineTo(6,4); ctx.lineTo(-6,4);
    ctx.closePath(); ctx.fill(); softStroke(ctx,1.3);
    blob(ctx,0,-18,11,"#74bd5a",0.95,3); blob(ctx,-7,-13,7,"#86cc62",0.95,7);
    circ(ctx,3,-21,2.6,"#ff9eb5"); circ(ctx,-5,-16,2.2,"#ffd166"); }
  else if(fid==="rug"){ ctx.fillStyle="#e88ca0"; ctx.beginPath();
    ctx.ellipse(0,-2,26,12,0,0,7); ctx.fill(); softStroke(ctx,1.3);
    ctx.fillStyle="#fdf3dc"; ctx.beginPath(); ctx.ellipse(0,-2,17,7.4,0,0,7); ctx.fill();
    circ(ctx,0,-2,3.4,"#e86a5e"); }
  else if(fid==="table"){ box(-20,-16,40,7,"#a9744f",3);
    wline(ctx,-15,-9,-15,4,"#8a5a3b",4); wline(ctx,15,-9,15,4,"#8a5a3b",4);
    circ(ctx,-7,-19,4.6,"#ffffff"); circ(ctx,7,-19,4.6,"#ffffff");
    circ(ctx,-7,-19,2.2,"#f4c95d"); circ(ctx,7,-19,2.2,"#ff9eb5");
    blob(ctx,0,-24,5,"#86cc62",0.95,4); }
  else if(fid==="lamp"){ wline(ctx,0,-44,0,-34,"#8a5a3b",2.6);
    if(normalizeQuality(opts.quality)!=="off"){
      ctx.save(); ctx.globalCompositeOperation="lighter";
      drawSoftEllipse(ctx,0,-22,34,34,"rgba(255,196,110,1)",0.30); ctx.restore(); }
    circ(ctx,0,-22,17,"rgba(255,196,110,.4)");
    ell(ctx,0,-22,11,13,"#ffb36b");
    ctx.strokeStyle="rgba(201,111,74,.6)"; ctx.lineWidth=1.4;
    for(const dx of [-6,0,6]){ ctx.beginPath(); ctx.ellipse(dx*0.4,-22,Math.abs(dx)+2,12.6,0,0,7); ctx.stroke(); }
    box(-6,-37,12,5,"#8a5a3b",2); box(-6,-11,12,5,"#8a5a3b",2);
    for(let i=-2;i<=2;i++)wline(ctx,i*3,-6,i*3,1,"#e86a5e",2); }
  else if(fid==="painting"){ box(-16,-40,32,26,"#a9744f",2);
    box(-13,-37,26,20,"#bfe6f5",1);
    blob(ctx,-5,-30,7,"#ffffff",0.9,3); blob(ctx,6,-32,6,"#ffffff",0.9,6);
    ctx.fillStyle="#86cc62"; ctx.beginPath();
    ctx.moveTo(-13,-17); ctx.quadraticCurveTo(-4,-26,3,-17);
    ctx.quadraticCurveTo(8,-23,13,-17); ctx.closePath(); ctx.fill();
    circ(ctx,8,-34,3,"#ffd166"); }
  else if(fid==="bookshelf"){ box(-15,-44,30,46,"#8a5a3b",3);
    const cols=["#e86a5e","#7fb8e0","#86cc62","#f4c95d","#b79ce0"];
    for(let sh=0;sh<3;sh++){ box(-12,-40+sh*14,24,3,"#a9744f",1);
      for(let i=0;i<5;i++)box(-11+i*4.8,-40+sh*14-(sh===1?9:10),3.8,sh===1?9:10,cols[(i+sh)%5],1); } }
  else if(fid==="bed"){ box(-24,-12,48,13,"#a9744f",4);
    box(-24,-26,10,26,"#8a5a3b",4);
    box(-14,-17,38,9,"#a8d4f0",4); box(-13,-20,14,7,"#ffffff",3);
    blob(ctx,12,-13,8,"#ffd9e8",0.9,5); }
  else if(fid==="sofa"){ box(-24,-24,48,20,"#e88ca0",8);
    box(-27,-16,12,16,"#dd7d95",6); box(15,-16,12,16,"#dd7d95",6);
    box(-14,-13,13,10,"#fdf3dc",4); box(2,-13,13,10,"#fff3a6",4); }
  else if(fid==="fireplace"){ box(-18,-38,36,40,"#b08968",4);
    ctx.fillStyle="#9c7a5c"; for(let i=0;i<3;i++)box(-18,-38+i*13,36,2.4,"#8a6a52",1);
    ctx.fillStyle="#5b4636"; ctx.beginPath();
    ctx.moveTo(-10,2); ctx.lineTo(-10,-14); ctx.quadraticCurveTo(0,-24,10,-14);
    ctx.lineTo(10,2); ctx.closePath(); ctx.fill();
    const fl=1+Math.sin(t*9)*0.16;
    if(normalizeQuality(opts.quality)!=="off"){
      ctx.save(); ctx.globalCompositeOperation="lighter";
      drawSoftEllipse(ctx,0,-10,42,36,"rgba(255,160,90,1)",0.28*fl); ctx.restore(); }
    blob(ctx,0,-8,8*fl,"#f49a4e",0.95,3); blob(ctx,0,-6,5*fl,"#ffd166",0.95,7);
    box(-21,-42,42,6,"#8a5a3b",3); circ(ctx,0,-46,3.4,"#86cc62"); }
  else if(fid==="piano"){ ctx.fillStyle="#5b4636"; ctx.beginPath();
    ctx.moveTo(-22,-8); ctx.lineTo(22,-8); ctx.quadraticCurveTo(26,-24,8,-27);
    ctx.lineTo(-22,-27); ctx.closePath(); ctx.fill(); softStroke(ctx,1.4);
    box(-22,-14,30,6,"#ffffff",2);
    for(let i=0;i<7;i++)box(-20+i*4.2,-14,2,4,"#4a3220",0.6);
    wline(ctx,-16,-8,-16,4,"#4a3220",4); wline(ctx,16,-8,16,4,"#4a3220",4);
    circ(ctx,10,-32,3,"#ff9eb5"); }
  else if(fid==="fountain"){ ell(ctx,0,-2,24,10,"#a8d4f0");
    ctx.strokeStyle="#8a9bb5"; ctx.lineWidth=4; ctx.beginPath();
    ctx.ellipse(0,-4,24,10,0,0,7); ctx.stroke();
    box(-3,-24,6,20,"#b8c4d4",2); ell(ctx,0,-24,10,4.4,"#a8d4f0");
    for(let i=-2;i<=2;i++){ ctx.strokeStyle="rgba(140,200,240,.85)"; ctx.lineWidth=2;
      ctx.beginPath(); ctx.moveTo(0,-30);
      ctx.quadraticCurveTo(i*7,-40-Math.abs(i)*-2,i*10,-8); ctx.stroke(); }
    circ(ctx,0,-33,3,"#dff3ff"); }
  else if(fid==="hottub"){ ell(ctx,0,-6,25,11,"#a9744f");
    ell(ctx,0,-10,22,9,"#bfe6f5");
    for(let i=0;i<4;i++){ const ph=(t*0.5+i*0.25)%1;
      circ(ctx,-12+i*8,-16-ph*16,3+ph*3,"rgba(255,255,255,.65)"); }
    blob(ctx,-16,-12,6,"#86cc62",0.9,4); circ(ctx,17,-14,3,"#ff9eb5"); }
  else if(fid==="treehouse"){ wline(ctx,0,4,0,-30,"#8a5a3b",9);
    blob(ctx,0,-46,24,"#74bd5a",0.95,3); blob(ctx,-16,-36,15,"#86cc62",0.95,7);
    blob(ctx,16,-38,15,"#68b050",0.95,9);
    box(-13,-34,26,18,"#e0aa74",3);
    isoPoly(ctx,[{x:-17,y:-34},{x:0,y:-46},{x:17,y:-34},{x:0,y:-27}],"#c2553c",INK);
    box(-4,-27,8,11,"#8a5a3b",3); circ(ctx,9,-27,3,"#ffe9a8");
    for(let i=0;i<4;i++)wline(ctx,-8,-14+i*5,8,-14+i*5,"#a9744f",2.4); }

  else if(fid==="newyear-arch"){ // 跨年限定：燈籠拱門
    wline(ctx,-24,2,-24,-46,"#a9744f",6); wline(ctx,24,2,24,-46,"#a9744f",6);
    ctx.strokeStyle="#8a5a3b"; ctx.lineWidth=3; ctx.beginPath();
    ctx.moveTo(-24,-46); ctx.quadraticCurveTo(0,-58,24,-46); ctx.stroke();
    const cols=["#e86a5e","#f4c95d","#ff9eb5","#7fc8e8","#a5dd82"];
    for(let i=0;i<5;i++){ const lx=-18+i*9, ly=-50+Math.sin(t*2.4+i)*2;
      circ(ctx,lx,ly,8,"rgba(255,209,102,.35)");
      ell(ctx,lx,ly,5.4,7,cols[i]); wline(ctx,lx,ly+7,lx,ly+12,"#c96f4a",1.8); }
    ctx.fillStyle="#fff3c9"; ctx.font="bold 11px sans-serif"; ctx.textAlign="center";
    ctx.fillText("跨年",0,-34); }
  else { ctx.font="26px serif"; ctx.textAlign="center"; ctx.fillText("🪑",0,-8); }
  ctx.restore();
}
function drawHome(ctx,w,h,home,now,opts={}){
  const t=now/1000, rnd=seededRand(20251223), fxQ=normalizeQuality(opts.quality);
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,"#bfe6f5"); sky.addColorStop(0.55,"#e8f6e9"); sky.addColorStop(1,"#fdf6e3");
  ctx.fillStyle=sky; ctx.fillRect(0,0,w,h);
  if(fxQ!=="off"){ drawSoftEllipse(ctx,w*0.87,h*0.14,w*0.16,w*0.16,"rgba(255,214,140,1)",0.30);
    ctx.save(); ctx.globalCompositeOperation="lighter";
    for(let i=0;i<(fxQ==="low"?1:3);i++){ const bx=w*(0.62+i*0.13)+Math.sin(t*0.2+i)*8;
      const grad=ctx.createLinearGradient(bx,0,bx-w*0.24,h);
      grad.addColorStop(0,"rgba(255,226,160,.16)"); grad.addColorStop(1,"rgba(255,226,160,0)");
      ctx.fillStyle=grad; ctx.beginPath();
      ctx.moveTo(bx,0); ctx.lineTo(bx+w*0.07,0); ctx.lineTo(bx-w*0.17,h); ctx.lineTo(bx-w*0.24,h);
      ctx.closePath(); ctx.fill(); }
    ctx.restore(); }
  circ(ctx,w*0.87,h*0.14,20,"#ffd166"); circ(ctx,w*0.87,h*0.14,30,"rgba(255,209,102,.35)");
  for(let i=0;i<4;i++){ const cx=((i*0.27+t*0.006)%1.2-0.1)*w, cy=h*(0.08+i*0.05);
    blob(ctx,cx,cy,26,"rgba(255,255,255,.92)",0.95,i*3+1);
    blob(ctx,cx+24,cy+4,18,"rgba(255,255,255,.9)",0.95,i*5+2); }
  // 遠山＋草地
  blob(ctx,w*0.12,h*0.42,w*0.22,"#a8d8a0",0.75,4);
  blob(ctx,w*0.9,h*0.44,w*0.2,"#9fd096",0.75,8);
  ctx.fillStyle="#a5dd82"; ctx.beginPath();
  ctx.moveTo(0,h*0.52); ctx.quadraticCurveTo(w*0.5,h*0.36,w,h*0.52);
  ctx.lineTo(w,h); ctx.lineTo(0,h); ctx.closePath(); ctx.fill();
  for(let i=0;i<70;i++){ const gx=rnd()*w, gy=h*0.55+rnd()*h*0.43;
    blob(ctx,gx,gy,7+rnd()*9,rnd()>0.5?"#96d476":"#b5e695",0.55,i);
    if(i%6===0)circ(ctx,gx,gy-3,2.2,["#ff9eb5","#ffd166","#ffffff"][i%3]); }
  // 小屋（左後）
  const hx=w*0.16, hy=h*0.52, hs=Math.min(w,h)/300;
  if(fxQ!=="off")longShadow(ctx,hx,hy+4,62*hs,86*hs,{quality:fxQ,alpha:0.26});
  ctx.save(); ctx.translate(hx,hy); ctx.scale(hs,hs);
  ctx.fillStyle="#fdf6e9"; rr(ctx,-46,-58,92,60,6); ctx.fill(); softStroke(ctx,2);
  ctx.fillStyle="#f0e0c2"; rr(ctx,8,-58,38,60,6); ctx.fill();
  isoPoly(ctx,[{x:-56,y:-56},{x:0,y:-94},{x:56,y:-56},{x:0,y:-40}],"#c2553c",INK);
  for(let i=-3;i<=3;i++)wline(ctx,i*13,-62-Math.abs(i)*-2,i*13,-50,"rgba(160,70,50,.55)",2.4);
  ctx.fillStyle="#8a5a3b"; rr(ctx,-10,-36,20,38,8); ctx.fill(); softStroke(ctx,1.6);
  circ(ctx,6,-17,2.4,"#f4c95d");
  ctx.fillStyle="#ffe9a8"; rr(ctx,-38,-44,18,18,4); ctx.fill(); softStroke(ctx,1.5);
  rr(ctx,22,-44,18,18,4); ctx.fill(); softStroke(ctx,1.5);
  wline(ctx,-29,-44,-29,-26,"#a9744f",2); wline(ctx,31,-44,31,-26,"#a9744f",2);
  box2(ctx,26,-92,12,24,"#b08968");
  for(let i=0;i<3;i++){ const ph=(t*0.4+i*0.33)%1;
    circ(ctx,32+ph*8,-96-ph*26,4+ph*6,"rgba(255,255,255,.7)"); }
  blob(ctx,-44,-8,12,"#86cc62",0.95,3); blob(ctx,46,-6,10,"#74bd5a",0.95,7);
  circ(ctx,-48,-14,3,"#ff9eb5"); circ(ctx,50,-12,3,"#ffd166");
  ctx.restore();
  function box2(c,bx,by,bw,bh,col){ c.fillStyle=col; rr(c,bx,by,bw,bh,2); c.fill(); softStroke(c,1.3); }
  // 大樹＋鞦韆（右後）
  const tx=w*0.86, ty=h*0.54;
  if(fxQ!=="off")longShadow(ctx,tx,ty+4,48*hs,104*hs,{quality:fxQ,alpha:0.26});
  ctx.save(); ctx.translate(tx,ty); ctx.scale(hs,hs);
  wline(ctx,0,2,-4,-58,"#8a5a3b",13); wline(ctx,-2,-44,-30,-64,"#8a5a3b",7);
  blob(ctx,0,-84,42,"#74bd5a",0.96,3); blob(ctx,-30,-68,26,"#86cc62",0.96,7);
  blob(ctx,30,-70,26,"#68b050",0.96,9); blob(ctx,0,-104,28,"#86cc62",0.96,5);
  for(let i=0;i<7;i++)circ(ctx,-30+i*10,-78+((i*37)%26),3.2,"#e86a5e");
  const sw=Math.sin(t*1.6)*10;
  wline(ctx,-30,-62,-30+sw,-22,"#a9744f",2.4);
  ctx.fillStyle="#c98a5e"; rr(ctx,-42+sw,-22,24,5,2); ctx.fill(); softStroke(ctx,1.2);
  ctx.restore();
  // 柵欄
  ctx.strokeStyle="#c9a86a"; ctx.lineWidth=Math.max(2,h*0.008); ctx.lineCap="round";
  for(let i=0;i<=14;i++){ const fx=w*0.04+i*w*0.066, fy=h*0.60+Math.sin(i/14*Math.PI)*h*0.015;
    if(fx>w*0.36&&fx<w*0.62)continue; // 庭院入口留空
    ctx.beginPath(); ctx.moveTo(fx,fy); ctx.lineTo(fx,fy-h*0.055); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(w*0.03,h*0.575); ctx.lineTo(w*0.36,h*0.565);
  ctx.moveTo(w*0.62,h*0.565); ctx.lineTo(w*0.97,h*0.575); ctx.stroke();
  // 庭院地板格（等角）
  const cells=[];
  for(let r=0;r<HOME_ROWS;r++)for(let c=0;c<HOME_COLS;c++)cells.push({c,r,...homeCellPos(c,r,w,h)});
  cells.sort((a,b)=>(a.c+a.r)-(b.c+b.r));
  for(const cell of cells){
    const {x,y,hw,hh}=cell;
    isoPoly(ctx,[{x:x-hw,y},{x,y:y-hh},{x:x+hw,y},{x,y:y+hh}],
      (cell.c+cell.r)%2?"rgba(253,240,214,.88)":"rgba(245,226,188,.88)","rgba(169,140,100,.45)");
  }
  if(opts.selectedCell){ const p=homeCellPos(opts.selectedCell.x,opts.selectedCell.y,w,h);
    ctx.strokeStyle="#e86a5e"; ctx.lineWidth=2.6; ctx.beginPath();
    ctx.ellipse(p.x,p.y,p.hw,p.hh,0,0,7); ctx.stroke(); }
  // 家具（深度排序）
  const furn=(home?.furniture||[]).filter(f=>f.x!=null)
    .slice().sort((a,b)=>(a.x+a.y)-(b.x+b.y));
  for(const f of furn){ const p=homeCellPos(f.x,f.y,w,h);
    drawFurniture(ctx,f.fid,p.x,p.y,Math.min(w,h)/340,now,{quality:fxQ}); }
  // 花圃（前排 6 格）
  const garden=home?.garden||[];
  for(let i=0;i<6;i++){ const gx=w*0.10+i*w*0.135, gy=h*0.90;
    const gw=w*0.058, gh=h*0.045;
    isoPoly(ctx,[{x:gx-gw,y:gy},{x:gx,y:gy-gh},{x:gx+gw,y:gy},{x:gx,y:gy+gh}],
      "#9c7a5c","rgba(101,72,46,.6)");
    isoPoly(ctx,[{x:gx-gw*0.78,y:gy},{x:gx,y:gy-gh*0.78},{x:gx+gw*0.78,y:gy},{x:gx,y:gy+gh*0.78}],
      "#7a5c42",null);
    const g=garden[i];
    if(g&&g.seedId){
      const prog=g.ready?1:(g.progress??0.4);
      const sproutH=6+prog*h*0.075;
      wline(ctx,gx,gy-2,gx,gy-2-sproutH,"#5da24e",3);
      ell(ctx,gx-6,gy-4-sproutH*0.7,6,3.4,"#86cc62");
      ell(ctx,gx+6,gy-6-sproutH*0.85,6,3.4,"#74bd5a");
      if(g.ready){ ctx.font=`${Math.max(15,h*0.055)}px serif`; ctx.textAlign="center";
        ctx.fillText(g.icon||"🌻",gx,gy-sproutH-2+Math.sin(t*3+i)*1.6); }
      else if(g.watered){ ctx.font=`${Math.max(11,h*0.04)}px serif`;
        ctx.textAlign="center"; ctx.fillText("💧",gx+gw*0.55,gy-gh*0.7); }
    }
  }
  // 寵物在庭院散步
  if(home?.pet){ const px=w*0.52+Math.sin(t*0.45)*w*0.13,
      py=h*0.80+Math.cos(t*0.45)*h*0.025;
    drawPet(ctx,px,py,home.pet.kind,Math.cos(t*0.45)>=0?1:-1,
      Math.abs(Math.sin(t*5))*2.4,now,{quality:fxQ}); }
  if(fxQ!=="off"){ // 窗戶暖光＋邊緣前景草花＋水彩分級
    ctx.save(); ctx.globalCompositeOperation="lighter";
    drawSoftEllipse(ctx,hx,hy-30*hs,74*hs,52*hs,"rgba(255,220,150,1)",0.20);
    ctx.restore();
    ctx.save(); ctx.lineCap="round";
    const n=fxQ==="low"?10:22;
    for(let i=0;i<n;i++){ const side=i%2?1:-1, hh=hash2(i,7,3);
      const ex=side<0?hh*w*0.12:w-hh*w*0.12, sway=Math.sin(t*1.5+i)*3;
      ctx.strokeStyle=i%3?"#5da84e":"#ff9eb5"; ctx.globalAlpha=0.36+hh*0.3;
      ctx.lineWidth=3+hh*3; ctx.beginPath(); ctx.moveTo(ex,h+4);
      ctx.quadraticCurveTo(ex-side*8+sway,h-h*0.08,ex-side*16+sway,h-h*(0.1+hh*0.1));
      ctx.stroke(); }
    ctx.restore(); ctx.globalAlpha=1;
    const grade=ctx.createLinearGradient(0,0,0,h);
    grade.addColorStop(0,"rgba(255,214,140,.09)"); grade.addColorStop(0.5,"rgba(255,250,238,0)");
    grade.addColorStop(1,"rgba(92,110,190,.10)"); ctx.fillStyle=grade; ctx.fillRect(0,0,w,h);
  }
  // 紙紋暖色暗角
  const vg=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*0.42,w/2,h/2,Math.max(w,h)*0.72);
  vg.addColorStop(0,"rgba(255,248,214,0)"); vg.addColorStop(1,"rgba(169,116,79,.20)");
  ctx.fillStyle=vg; ctx.fillRect(0,0,w,h);
}

/* ===== v2.9 節慶佈置：村莊安全區燈籠串＋彩旗（活動期間顯示）===== */
function drawFestival(ctx,cam,now=Date.now(),opts={}){
  const fxQ=normalizeQuality(opts.quality);
  if(cam&&cam.fit)return; // 副本/攻城小場景不佈置
  const t=now/1000, P=(x,y)=>Iso.project(x,y,cam);
  const cols=["#e86a5e","#f4c95d","#ff9eb5","#7fc8e8","#a5dd82","#c4b0e8"];
  // 安全區外圈兩排燈籠柱＋串燈
  const posts=[];
  for(let i=0;i<10;i++){ const a=i/10*Math.PI*2;
    posts.push([Iso.SAFE.x+Math.cos(a)*185,Iso.SAFE.y+Math.sin(a)*150]); }
  for(let i=0;i<posts.length;i++){
    const [x1,y1]=posts[i],[x2,y2]=posts[(i+1)%posts.length];
    const p1=P(x1,y1),p2=P(x2,y2);
    if(!Iso.inView(p1,220)&&!Iso.inView(p2,220))continue;
    wline(ctx,p1.x,p1.y,p1.x,p1.y-54,"#8a5a3b",4);
    ctx.strokeStyle="rgba(122,92,51,.75)"; ctx.lineWidth=1.8; ctx.beginPath();
    ctx.moveTo(p1.x,p1.y-54);
    ctx.quadraticCurveTo((p1.x+p2.x)/2,(p1.y+p2.y)/2-38,p2.x,p2.y-54); ctx.stroke();
    for(let k=1;k<6;k++){ const u=k/6;
      const lx=p1.x+(p2.x-p1.x)*u;
      const ly=p1.y-54+(p2.y-p1.y)*u+Math.sin(u*Math.PI)*16+Math.sin(t*2.6+i+k)*1.6;
      if(fxQ!=="off"&&(fxQ==="high"||k%2===0)){
        ctx.save(); ctx.globalCompositeOperation="lighter";
        drawSoftEllipse(ctx,lx,ly,20,20,"rgba(255,209,102,1)",0.30); ctx.restore(); }
      circ(ctx,lx,ly,10,"rgba(255,209,102,.30)");
      ell(ctx,lx,ly,5.6,7.2,cols[(i+k)%cols.length]);
      wline(ctx,lx,ly+7,lx,ly+12,"#c96f4a",1.6); }
  }
  // 村莊入口彩旗拱門
  const gate=P(Iso.SAFE.x,Iso.SAFE.y-205);
  if(Iso.inView(gate,240)){
    wline(ctx,gate.x-72,gate.y+34,gate.x-72,gate.y-58,"#a9744f",7);
    wline(ctx,gate.x+72,gate.y+34,gate.x+72,gate.y-58,"#a9744f",7);
    ctx.strokeStyle="#8a5a3b"; ctx.lineWidth=3.4; ctx.beginPath();
    ctx.moveTo(gate.x-72,gate.y-58); ctx.quadraticCurveTo(gate.x,gate.y-82,gate.x+72,gate.y-58); ctx.stroke();
    for(let i=0;i<9;i++){ const u=i/8, fx=gate.x-64+u*128;
      const fy=gate.y-60-Math.sin(u*Math.PI)*14+Math.sin(t*3+i)*2;
      ctx.fillStyle=cols[i%cols.length]; ctx.beginPath();
      ctx.moveTo(fx-7,fy); ctx.lineTo(fx+7,fy); ctx.lineTo(fx,fy+14); ctx.closePath(); ctx.fill(); }
    ctx.font="30px serif"; ctx.textAlign="center";
    ctx.fillText("🏮",gate.x-72,gate.y-62+Math.sin(t*2.2)*2);
    ctx.fillText("🏮",gate.x+72,gate.y-62+Math.cos(t*2.2)*2);
    ctx.font="bold 17px sans-serif"; ctx.fillStyle="#a9744f";
    ctx.strokeStyle="rgba(255,250,238,.95)"; ctx.lineWidth=4;
    ctx.strokeText("🎆 蒼穹跨年祭",gate.x,gate.y-88);
    ctx.fillText("🎆 蒼穹跨年祭",gate.x,gate.y-88); ctx.lineWidth=1;
  }
}
return { drawMapLayer, drawIsoGround, drawGround, drawFestival, isoScenery, drawIsoScenery, ISO_GROUND_OFF, Iso,
    drawHero, drawMount, drawMonster, drawPet, drawHome, drawFurniture, homeCellPos, homeCellAt,
    seededRand, shadow, longShadow, shade, rr,
    LIGHT_PROFILES, lightProfile, sceneKey, normalizeQuality, qualityScale,
    setLightingQuality, getLightingQuality, beginLightingFrame, getLightingStats,
    drawSoftEllipse, drawSceneryShadows, drawEnvironmentLight, drawAmbientGlows,
    addLight, clearDynamicLights, drawDynamicLights, MAX_DYNAMIC_LIGHTS,
    drawColorGrade, drawForeground, drawAmbientMotes,
    monKind, hashSeed, blinkAmount, critFloaterScale, drawWeaponTrail,
    drawLootPillar, drawDeathDissolve, drawBossEntrance, drawCombo,
    SKILL_FX, skillFxDef, skillFxDuration, drawSkillFx, drawBossAura, drawFxSprite, drawGearAppearance, VILLAGE_NPCS, villageNpcPos, drawVillageNpc, drawSlashFx, drawSoulFx,
    DETAIL_CAPS, detailCap, getDetailStats };
})();
if (typeof module !== "undefined") module.exports = Art;
