"use strict";
/* 蒼穹盟約 程序美術共用檔（零外部資源）— 多人版 online.html 與單機版 src/game.js 共用；
   v2.0 等角投影/地面/造景/角色/怪物，原創程序繪製。 */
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
/* ===== v2.0 等角投影（2.5D）=====
   世界座標不變（960x600 平面，伺服器/存檔完全不動），僅渲染時投影：
   u=x/960, v=y/600；sx=480+(u-v)*430，sy=64+(u+v)*218（菱形 860x436，約 2:1）。
   深度 = u+v（等同螢幕 y），越大越靠前。 */
const Iso = (() => {
  const W=960,H=600,CX=480,TOP=64,HW=430,HH=218;
  const project=(x,y,cam)=>{ const u=x/W,v=y/H;
    return {x:CX+(u-v)*HW+(cam?cam.x:0), y:TOP+(u+v)*HH+(cam?cam.y:0)}; };
  const unproject=(sx,sy,cam)=>{ const a=(sx-(cam?cam.x:0)-CX)/HW,
      b=(sy-(cam?cam.y:0)-TOP)/HH, u=(a+b)/2, v=(b-a)/2;
    return {x:u*W, y:v*H}; };
  const depth=(x,y)=>x/W+y/H;
  const sortByDepth=list=>list.slice().sort((p,q)=>depth(p.x,p.y)-depth(q.x,q.y));
  /* 螢幕方向（搖桿/鍵盤）→ 世界方向：搖桿上 = 畫面上方移動 */
  const screenVecToWorld=(dx,dy)=>{ if(!dx&&!dy)return{dx:0,dy:0};
    const mag=Math.min(1,Math.hypot(dx,dy)), a=dx/HW, b=dy/HH;
    let wx=((a+b)/2)*W, wy=((b-a)/2)*H; const n=Math.hypot(wx,wy)||1;
    return {dx:wx/n*mag, dy:wy/n*mag}; };
  /* 鏡頭微平移跟隨玩家（世界一屏完整呈現，偏移夾限避免露邊） */
  const cameraFor=(px,py,prev)=>{ const p=project(px,py);
    const tx=Math.max(-64,Math.min(64,(CX-p.x)*0.32));
    const ty=Math.max(-40,Math.min(40,(282-p.y)*0.32));
    if(!prev)return{x:tx,y:ty};
    return {x:prev.x+(tx-prev.x)*0.07, y:prev.y+(ty-prev.y)*0.07}; };
  return {W,H,CX,TOP,HW,HH,project,unproject,depth,sortByDepth,screenVecToWorld,cameraFor};
})();
const ISO_PALETTES={
  plain:{tile:"#3a4630",tile2:"#313d29",edge:"#232b1e",accent:"#c9a227"},
  swamp:{tile:"#24382f",tile2:"#1d2f28",edge:"#14211b",accent:"#5eead4"},
  ruin:{tile:"#403a2e",tile2:"#373126",edge:"#26221a",accent:"#d6b25e"},
  mine:{tile:"#3a2721",tile2:"#31201b",edge:"#201511",accent:"#fb923c"},
  dungeon:{tile:"#24344a",tile2:"#1e2c40",edge:"#141f2e",accent:"#7dd3fc"},
  siege:{tile:"#3c2b30",tile2:"#332429",edge:"#22181c",accent:"#f87171"}};
function isoPoly(c,pts,fill,stroke){ c.beginPath();
  pts.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y)); c.closePath();
  if(fill){c.fillStyle=fill;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();} }
let isoGroundCache={key:"",cv:null};
const ISO_GROUND_OFF={x:90,y:70};
function drawIsoGround(z,mode){
  const key=mode==="siege"?"siege":mode==="dungeon"?"dungeon":z.id;
  if(isoGroundCache.key===key)return isoGroundCache.cv;
  const pal=ISO_PALETTES[key]||ISO_PALETTES.plain;
  const cv=document.createElement("canvas"); cv.width=1140; cv.height=740;
  const c=cv.getContext("2d"); c.translate(ISO_GROUND_OFF.x,ISO_GROUND_OFF.y);
  const rnd=seededRand(key.length*997+(z.rec||7)*131+7);
  // 暗黑底幕＋遠景剪影
  const bg=c.createLinearGradient(0,-70,0,670);
  bg.addColorStop(0,"#0d0f16"); bg.addColorStop(0.55,"#161a26"); bg.addColorStop(1,"#0a0c12");
  c.fillStyle=bg; c.fillRect(-90,-70,1140,740);
  c.fillStyle="rgba(20,24,38,.9)";
  for(let i=0;i<9;i++){ const bx=-60+i*125+rnd()*40,bh=60+rnd()*90;
    c.beginPath(); c.moveTo(bx,120); c.lineTo(bx+34,120-bh); c.lineTo(bx+52,120-bh+22);
    c.lineTo(bx+86,120); c.closePath(); c.fill(); }
  c.fillStyle="rgba(255,217,112,.10)";
  c.beginPath(); c.arc(790,28,34,0,7); c.fill();
  c.fillStyle="rgba(255,236,180,.75)";
  c.beginPath(); c.arc(790,28,22,0,7); c.fill();
  // 菱形地磚（20x12）
  const COLS=20,ROWS=12;
  for(let j=0;j<ROWS;j++)for(let i=0;i<COLS;i++){
    const x0=i*960/COLS,y0=j*600/ROWS,x1=(i+1)*960/COLS,y1=(j+1)*600/ROWS;
    const pts=[Iso.project(x0,y0),Iso.project(x1,y0),Iso.project(x1,y1),Iso.project(x0,y1)];
    const f=0.9+rnd()*0.22;
    isoPoly(c,pts,shade((i+j)%2?pal.tile:pal.tile2,f),"rgba(0,0,0,.28)");
    if(rnd()<0.16){ const p=Iso.project(x0+rnd()*48,y0+rnd()*50);
      c.globalAlpha=0.10+rnd()*0.12; c.fillStyle=rnd()<0.5?"#fff":"#000";
      c.beginPath(); c.ellipse(p.x,p.y,10+rnd()*16,5+rnd()*7,0,0,7); c.fill(); c.globalAlpha=1; }
  }
  // 道路（世界 x=480 兩側帶狀投影）
  isoPoly(c,[Iso.project(438,600),Iso.project(522,600),Iso.project(505,90),Iso.project(455,90)],
    "rgba(190,155,95,.20)");
  isoPoly(c,[Iso.project(462,600),Iso.project(498,600),Iso.project(492,90),Iso.project(468,90)],
    "rgba(214,178,116,.16)");
  // 村莊安全區（等角橢圓）
  const sv=Iso.project(480,520);
  const vg=c.createRadialGradient(sv.x,sv.y,6,sv.x,sv.y,92);
  vg.addColorStop(0,"rgba(255,217,112,.34)"); vg.addColorStop(1,"rgba(255,217,112,0)");
  c.save(); c.translate(sv.x,sv.y); c.scale(1,0.5); c.translate(-sv.x,-sv.y);
  c.fillStyle=vg; c.beginPath(); c.arc(sv.x,sv.y,92,0,7); c.fill(); c.restore();
  c.strokeStyle="rgba(255,217,112,.55)"; c.lineWidth=2; c.setLineDash([7,6]);
  c.beginPath(); c.ellipse(sv.x,sv.y,84,42,0,0,7); c.stroke(); c.setLineDash([]);
  // 邊界崖壁（菱形下兩邊立體擠出）
  const L=Iso.project(0,600),B=Iso.project(960,600),R=Iso.project(960,0),D=34;
  isoPoly(c,[L,B,{x:B.x,y:B.y+D},{x:L.x,y:L.y+D}],shade(pal.edge,0.75));
  isoPoly(c,[B,R,{x:R.x,y:R.y+D},{x:B.x,y:B.y+D}],shade(pal.edge,0.55));
  c.strokeStyle=pal.accent; c.globalAlpha=0.5; c.lineWidth=2;
  c.beginPath(); const T=Iso.project(0,0);
  c.moveTo(T.x,T.y); c.lineTo(R.x,R.y); c.lineTo(B.x,B.y); c.lineTo(L.x,L.y); c.closePath(); c.stroke();
  c.globalAlpha=1;
  // 暗角
  const vn=c.createRadialGradient(480,282,230,480,300,640);
  vn.addColorStop(0,"rgba(0,0,0,0)"); vn.addColorStop(1,"rgba(0,0,0,.45)");
  c.fillStyle=vn; c.fillRect(-90,-70,1140,740);
  isoGroundCache={key,cv}; return cv;
}
let isoSceneryCache={key:"",list:[]};
function isoScenery(z,mode){
  const key=mode==="siege"?"siege":mode==="dungeon"?"dungeon":z.id;
  if(isoSceneryCache.key===key)return isoSceneryCache.list;
  const rnd=seededRand(key.length*613+(z.rec||7)*197+31);
  const kinds={plain:["tree","tree","tree","house","tower","rock"],
    swamp:["deadtree","pond","pond","rock","deadtree"],
    ruin:["pillar","wall","house","pillar","rock"],
    mine:["crystal","rock","crystal","lava","rock"],
    dungeon:["pillar","crystal","pillar","wall"],
    siege:["chevaux","flag","chevaux","wall","flag"]}[key]||["tree"];
  const list=[];
  // 村莊建築（安全區附近固定，營造立體村落）
  if(key==="plain"){ list.push({x:330,y:500,kind:"house",s:1.15});
    list.push({x:640,y:505,kind:"house",s:1});
    list.push({x:610,y:430,kind:"tower",s:1}); }
  let guard=0;
  while(list.length<30&&guard++<300){
    const x=40+rnd()*880,y=40+rnd()*520;
    if(Math.abs(x-480)<78)continue;                    // 避開道路
    if(y>430&&Math.abs(x-480)<170)continue;            // 避開安全區
    if(list.some(o=>Math.hypot(o.x-x,o.y-y)<74))continue;
    list.push({x,y,kind:kinds[(rnd()*kinds.length)|0],s:0.75+rnd()*0.65,seed:rnd()});
  }
  isoSceneryCache={key,list}; return list;
}
function drawIsoScenery(ctx,item,cam,alpha=1){
  const p=Iso.project(item.x,item.y,cam),s=item.s||1,kind=item.kind;
  ctx.save(); ctx.globalAlpha=alpha; ctx.translate(p.x,p.y); ctx.scale(s,s);
  ctx.fillStyle="rgba(0,0,0,.34)";
  ctx.beginPath(); ctx.ellipse(0,3,26,10,0,0,7); ctx.fill();
  const box=(w,h,top,left,right)=>{ // 等角立方體：頂菱形＋左右面
    isoPoly(ctx,[{x:0,y:-h-w/2},{x:w,y:-h},{x:0,y:-h+w/2},{x:-w,y:-h}],top);
    isoPoly(ctx,[{x:-w,y:-h},{x:0,y:-h+w/2},{x:0,y:w/2},{x:-w,y:0}],left);
    isoPoly(ctx,[{x:w,y:-h},{x:0,y:-h+w/2},{x:0,y:w/2},{x:w,y:0}],right); };
  if(kind==="house"){
    box(30,34,"#55463a","#3a2f28","#2e251f");
    // 屋頂稜柱
    isoPoly(ctx,[{x:-34,y:-58},{x:0,y:-82},{x:34,y:-58},{x:0,y:-42}],"#6e2f2a");
    isoPoly(ctx,[{x:-34,y:-58},{x:0,y:-42},{x:0,y:-30},{x:-34,y:-46}],"#57241f");
    isoPoly(ctx,[{x:34,y:-58},{x:0,y:-42},{x:0,y:-30},{x:34,y:-46}],"#7d3830");
    ctx.fillStyle="#ffd970"; ctx.fillRect(-16,-34,9,11); ctx.fillRect(8,-30,9,11);
    ctx.fillStyle="#1c1410"; ctx.fillRect(-4,-22,10,24);
  }else if(kind==="tower"){
    box(20,86,"#5a6076","#454b60","#363c4e");
    ctx.fillStyle="#6b728c";
    for(let i=-1;i<=1;i++)ctx.fillRect(i*15-5,-104,10,14);
    ctx.fillStyle="#b91c1c"; ctx.beginPath();
    ctx.moveTo(0,-122); ctx.lineTo(26,-114); ctx.lineTo(0,-106); ctx.closePath(); ctx.fill();
    ctx.strokeStyle="#2a2118"; ctx.lineWidth=3;
    ctx.beginPath(); ctx.moveTo(0,-90); ctx.lineTo(0,-124); ctx.stroke();
    ctx.fillStyle="#ffd970"; ctx.fillRect(-5,-72,10,13);
  }else if(kind==="tree"||kind==="deadtree"){
    ctx.fillStyle="#4a3421"; ctx.fillRect(-4,-34,8,36);
    if(kind==="deadtree"){ ctx.strokeStyle="#3a3f4a"; ctx.lineWidth=4; ctx.lineCap="round";
      for(const [dx,dy] of [[-24,-58],[20,-64],[2,-76],[-12,-70]]){
        ctx.beginPath(); ctx.moveTo(0,-32);
        ctx.quadraticCurveTo(dx*0.5,-48,dx,dy); ctx.stroke(); }
    }else{ const cols=["#24452a","#2f5a33","#3a6e3c"];
      [[0,-78,21],[-17,-58,16],[17,-58,16],[0,-52,19]].forEach(([dx,dy,r],i)=>{
        ctx.fillStyle=cols[i%3]; ctx.beginPath(); ctx.arc(dx,dy,r,0,7); ctx.fill(); });
      ctx.fillStyle="rgba(255,220,150,.20)";
      ctx.beginPath(); ctx.arc(-8,-82,9,0,7); ctx.fill(); }
  }else if(kind==="pillar"){
    box(13,64,"#8b8fa3","#6e7285","#585c6e");
    ctx.fillStyle="#a7abc0"; ctx.fillRect(-17,-82,34,8); ctx.fillRect(-17,-8,34,8);
    ctx.strokeStyle="rgba(30,34,48,.6)"; ctx.lineWidth=1.4;
    for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(-13,-64+i*16);ctx.lineTo(13,-64+i*16);ctx.stroke();}
  }else if(kind==="wall"){
    box(38,30,"#6e7285","#54586a","#434756");
    ctx.fillStyle="#7d8299"; for(let i=-2;i<=2;i++)ctx.fillRect(i*16-5,-58,10,11);
  }else if(kind==="crystal"){
    for(const [dx,h,col] of [[-13,34,"#6d28d9"],[0,54,"#a855f7"],[13,28,"#7c3aed"]]){
      isoPoly(ctx,[{x:dx-8,y:0},{x:dx,y:-h},{x:dx,y:0}],shade(col,0.75));
      isoPoly(ctx,[{x:dx,y:-h},{x:dx+8,y:0},{x:dx,y:0}],shade(col,1.2)); }
  }else if(kind==="pond"){
    ctx.fillStyle="rgba(45,110,120,.62)";
    ctx.beginPath(); ctx.ellipse(0,0,38,17,0,0,7); ctx.fill();
    ctx.fillStyle="rgba(190,240,255,.32)";
    ctx.beginPath(); ctx.ellipse(-11,-4,17,6,0,0,7); ctx.fill();
    ctx.strokeStyle="#4d7c4f"; ctx.lineWidth=2.4; ctx.lineCap="round";
    for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*8,2);
      ctx.quadraticCurveTo(i*10,-18,i*13,-28);ctx.stroke();}
  }else if(kind==="lava"){
    ctx.strokeStyle="rgba(249,115,22,.9)"; ctx.lineWidth=3.4; ctx.lineCap="round";
    ctx.beginPath(); ctx.moveTo(-34,4); ctx.lineTo(-10,-3); ctx.lineTo(8,5); ctx.lineTo(32,-2); ctx.stroke();
    ctx.strokeStyle="rgba(250,204,21,.85)"; ctx.lineWidth=1.6;
    ctx.beginPath(); ctx.moveTo(-34,4); ctx.lineTo(-10,-3); ctx.lineTo(8,5); ctx.lineTo(32,-2); ctx.stroke();
  }else if(kind==="chevaux"){
    ctx.strokeStyle="#5a4028"; ctx.lineWidth=4.4; ctx.lineCap="round";
    for(const a of [-0.7,0,0.7]){ctx.beginPath();
      ctx.moveTo(-Math.sin(a)*26,2); ctx.lineTo(Math.sin(a)*26,-30); ctx.stroke();}
  }else if(kind==="flag"){
    ctx.strokeStyle="#3a2c1c"; ctx.lineWidth=3.4;
    ctx.beginPath(); ctx.moveTo(0,2); ctx.lineTo(0,-62); ctx.stroke();
    ctx.fillStyle="#8c1f28"; ctx.beginPath();
    ctx.moveTo(0,-62); ctx.lineTo(30,-53); ctx.lineTo(0,-44); ctx.closePath(); ctx.fill();
    ctx.fillStyle="#ffd970"; ctx.beginPath(); ctx.arc(10,-53,3.4,0,7); ctx.fill();
  }else{ // rock
    isoPoly(ctx,[{x:-24,y:2},{x:-10,y:-24},{x:8,y:-30},{x:24,y:2}],"#5c6070");
    isoPoly(ctx,[{x:-10,y:-24},{x:8,y:-30},{x:4,y:2},{x:-8,y:2}],"#767c8f");
    isoPoly(ctx,[{x:8,y:-30},{x:24,y:2},{x:4,y:2}],"#4a4e5e");
  }
  ctx.restore();
}
const drawMapLayer=drawIsoGround; // 相容舊呼叫（回傳等角地面快取，繪製時需扣 ISO_GROUND_OFF）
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
function drawMonster(ctx,m,now,playerX=480,at=null){
  const sx=at?at.x:m.x, sy=at?at.y:m.y;
  const kind=monKind(m), sc=m.boss?1.55:1;
  const bob=Math.sin(now/280+m.x)*2.2;
  let hash=0; for(const ch of m.name) hash=(hash*31+ch.charCodeAt(0))%997;
  const col=MON_PALETTE[hash%MON_PALETTE.length];
  shadow(ctx,sx,sy+4,24*sc);
  const lunge=m.atkAt&&now-m.atkAt<260?Math.sin((now-m.atkAt)/260*Math.PI)*14:0;
  const ldx=playerX>m.x?lunge:-lunge;
  const kb=now<m.flashUntil?6:0;
  ctx.save(); ctx.translate(sx+ldx+(playerX>m.x?-kb:kb),sy+bob); ctx.scale(sc*(playerX<m.x?-1:1),sc);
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
return { drawMapLayer, drawIsoGround, isoScenery, drawIsoScenery, ISO_GROUND_OFF, Iso,
    drawHero, drawMonster, seededRand, shadow, shade, rr };
})();
if (typeof module !== "undefined") module.exports = Art;
