"use strict";
/* 蒼穹盟約 — 共用音訊與打擊感（v4.5 BGM 升級：32 步雙小節旋律、和弦三音墊底、
   豎琴琶音層、生成式殘響+回聲、星淵裂隙專屬曲目；v2.2 雲端花園/星空溫泉鄉曲目）
   WebAudio 程序合成，零外部檔案。BGM：4 地圖 + 戰鬥曲，淡入淡出切換。
   音效：分職業普攻/技能、事件音，限流防疊音。Feel：頓幀/慢動作/預警圈/受擊方向。 */
(function(){
const LS="aetheria-audio";
let settings={bgm:true,sfx:true,bgmVol:0.5,sfxVol:0.9};
try{ Object.assign(settings,JSON.parse(localStorage.getItem(LS)||"{}")); }catch(e){}
// 沿用舊版總開關設定
try{
  if(localStorage.getItem("aetheria-sound")==="0"){settings.bgm=false;settings.sfx=false;}
  const old=JSON.parse(localStorage.getItem("aetheria-settings")||"{}");
  if(old.sound===false){settings.bgm=false;settings.sfx=false;}
}catch(e){}
const saveSettings=()=>{ try{localStorage.setItem(LS,JSON.stringify(settings));}catch(e){} };

let AC=null, master=null, bgmGain=null, sfxGain=null, noiseBuf=null;
let weatherGain=null, weatherSrc=null, weatherKind="", lastThunderId=null;
let currentTrack=null, desiredTrack="plain", schedTimer=null, nextNoteTime=0, step=0;
const lastPlayed={}, voiceEnds=[];
function ensureCtx(){
  if(AC){ if(AC.state==="suspended"&&!document.hidden)AC.resume().catch(()=>{}); return true; }
  try{
    AC=new (window.AudioContext||window.webkitAudioContext)();
    const comp=AC.createDynamicsCompressor();
    comp.threshold.value=-18; comp.ratio.value=8; comp.attack.value=0.003; comp.release.value=0.18;
    master=AC.createGain(); master.gain.value=0.9;
    master.connect(comp); comp.connect(AC.destination);
    bgmGain=AC.createGain(); bgmGain.gain.value=0; bgmGain.connect(master);
    // v4.5 生成式殘響（指數衰減噪聲脈衝）＋回聲，讓合成音色有空間感
    try{
      const irLen=Math.floor(AC.sampleRate*1.8), ir=AC.createBuffer(2,irLen,AC.sampleRate);
      for(let ch=0;ch<2;ch++){ const d=ir.getChannelData(ch);
        for(let i=0;i<irLen;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/irLen,2.6); }
      const verb=AC.createConvolver(); verb.buffer=ir;
      const verbGain=AC.createGain(); verbGain.gain.value=0.35;
      bgmGain.connect(verb); verb.connect(verbGain); verbGain.connect(master);
      const delay=AC.createDelay(1); delay.delayTime.value=0.28;
      const fb=AC.createGain(); fb.gain.value=0.32;
      const delayGain=AC.createGain(); delayGain.gain.value=0.16;
      bgmGain.connect(delay); delay.connect(fb); fb.connect(delay);
      delay.connect(delayGain); delayGain.connect(master);
    }catch(e){}
    sfxGain=AC.createGain(); sfxGain.gain.value=settings.sfx?settings.sfxVol:0; sfxGain.connect(master);
    weatherGain=AC.createGain(); weatherGain.gain.value=0; weatherGain.connect(master);
    noiseBuf=AC.createBuffer(1,AC.sampleRate*0.5,AC.sampleRate);
    const d=noiseBuf.getChannelData(0);
    for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    startScheduler(); applyBgmGain(1.2);
    return true;
  }catch(e){ return false; }
}
// 第一次使用者互動才初始化（自動播放政策）
["pointerdown","keydown","touchstart"].forEach(ev=>
  addEventListener(ev,()=>ensureCtx(),{passive:true}));
document.addEventListener("visibilitychange",()=>{
  if(!AC)return;
  if(document.hidden){ bgmGain.gain.cancelScheduledValues(AC.currentTime);
    bgmGain.gain.setTargetAtTime(0,AC.currentTime,0.15); }
  else applyBgmGain(0.8);
});
function applyBgmGain(fade=1){
  if(!AC)return;
  const target=settings.bgm&&!document.hidden?settings.bgmVol*0.32:0;
  bgmGain.gain.cancelScheduledValues(AC.currentTime);
  bgmGain.gain.setTargetAtTime(target,AC.currentTime,Math.max(0.05,fade/3));
}
// ---------- BGM：音階進行 + 低音 + 節奏層，16 步循環 ----------
// 每首：bpm、根音(midi)、和弦進行(半音偏移,每4步一和弦)、旋律(相對半音,null=休止)、波形、節奏密度
const TRACKS={
  plain:{bpm:96, root:60, wave:"triangle", chords:[0,9,5,7], bass:[0,7],
    mel:[12,null,16,null,19,null,16,null, 14,null,12,null,9,null,12,null],
    mel2:[16,null,19,null,24,null,19,null, 21,null,19,null,16,null,14,null], perc:0.25},   // C大調明亮
  swamp:{bpm:72, root:57, wave:"sine", chords:[0,3,10,5], bass:[0,3],
    mel:[12,null,null,15,null,null,12,null, 10,null,null,12,null,null,null,null], perc:0.12}, // A小調陰鬱
  ruin: {bpm:80, root:62, wave:"triangle", chords:[0,10,3,8], bass:[0,10],
    mel:[12,null,10,null,7,null,null,null, 8,null,10,null,12,null,null,null], perc:0.15},   // D多利安蒼涼
  mine: {bpm:112,root:52, wave:"sawtooth", chords:[0,1,0,6], bass:[0,0,1,6],
    mel:[12,null,13,null,12,null,18,null, 12,null,13,null,6,null,12,null], perc:0.4},      // E小調+半音緊張
  battle:{bpm:132,root:55, wave:"sawtooth", chords:[0,0,8,10], bass:[0,0,8,10],
    mel:[12,12,null,15,12,null,19,null, 17,15,null,12,14,null,15,null],
    mel2:[19,19,null,22,19,null,24,null, 22,19,null,17,15,null,12,null], perc:0.6},        // G小調激烈
  cloud: {bpm:84, root:65, wave:"sine", chords:[0,9,5,7], bass:[0,7],
    mel:[12,null,16,19,null,16,null,14, 12,null,16,null,21,null,19,null],
    mel2:[19,null,21,24,null,21,null,19, 16,null,14,null,12,null,null,null], perc:0.08},      // F大調輕盈夢幻（雲端花園）
  onsen: {bpm:66, root:60, wave:"sine", chords:[0,5,9,7], bass:[0,7],
    mel:[12,null,null,9,null,null,7,null, 9,null,null,12,null,null,null,null], perc:0.04},  // C大調五聲慢板（星空溫泉鄉）
  boss: {bpm:144,root:50, wave:"sawtooth", chords:[0,0,6,5], bass:[0,0,6,6],
    mel:[12,null,12,18,null,12,17,null, 12,null,12,18,24,null,18,17],
    mel2:[24,null,23,18,null,17,18,null, 12,12,null,18,17,null,12,null], perc:0.8}, // v8.9 世界BOSS專屬曲 D小調壓迫感
  dungeon:{bpm:88,root:53, wave:"triangle", chords:[0,5,3,10], bass:[0,5],
    mel:[12,null,null,15,null,12,null,null, 10,null,null,12,null,null,8,null],
    mel2:[15,null,null,19,null,15,null,12, 10,null,12,null,null,null,null,null], perc:0.3}, // v8.9 副本專屬曲
  skytemple:{bpm:72,root:60,wave:"triangle",chords:[0,7,9,5],bass:[0,7],
    mel:[12,null,16,null,19,null,16,null, 21,null,19,null,16,null,12,null],
    mel2:[24,null,null,21,null,19,null,16, 19,null,null,16,null,14,null,null],perc:0.12}, // v8.16 蒼穹神殿聖歌
  rift: {bpm:76, root:56, wave:"sine", chords:[0,8,3,10], bass:[0,8],
    mel:[12,null,null,19,null,null,15,null, 17,null,null,12,null,null,null,null],
    mel2:[20,null,null,19,null,15,null,null, 12,null,null,10,null,null,12,null], perc:0.06}, // G#小調空靈（星淵裂隙）
};
const mf=m=>440*Math.pow(2,(m-69)/12);
function tone(dest,freq,t,dur,type,vol,slideTo){
  const o=AC.createOscillator(),g=AC.createGain();
  o.type=type; o.frequency.setValueAtTime(freq,t);
  if(slideTo)o.frequency.exponentialRampToValueAtTime(Math.max(25,slideTo),t+dur);
  g.gain.setValueAtTime(0,t);
  g.gain.linearRampToValueAtTime(vol,t+0.012);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g); g.connect(dest); o.start(t); o.stop(t+dur+0.05);
}
function noise(dest,t,dur,vol,freq,type="bandpass"){
  const s=AC.createBufferSource(); s.buffer=noiseBuf; s.loop=true;
  const f=AC.createBiquadFilter(); f.type=type; f.frequency.value=freq; f.Q.value=0.9;
  const g=AC.createGain();
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  s.connect(f); f.connect(g); g.connect(dest); s.start(t); s.stop(t+dur+0.05);
}
let intensity=0; // v8.9 戰鬥強度層：附近怪越多，鼓點與低音越密
function scheduleStep(tr,s,t){
  const stepDur=60/tr.bpm/2; // 八分音符
  const chord=tr.chords[Math.floor(s/4)%4];
  if(s%4===0){ // 和弦墊音（根音+三音+五度，弦樂感）
    tone(bgmGain,mf(tr.root-12+chord),t,stepDur*4.4,"sine",0.15);
    tone(bgmGain,mf(tr.root-8+chord),t,stepDur*4.4,"sine",0.06);
    tone(bgmGain,mf(tr.root-5+chord),t,stepDur*4.4,"sine",0.07);
  }
  if(tr.perc<0.3&&s%2===1){ // 豎琴琶音層（平靜地圖）：和弦音輪替撥弦
    const arp=[0,4,7,12][Math.floor(s/2)%4];
    tone(bgmGain,mf(tr.root+chord+arp),t,stepDur*1.6,"triangle",0.028);
  }
  if(s%2===0) tone(bgmGain,mf(tr.root-24+tr.bass[Math.floor(s/2)%tr.bass.length]+chord),
    t,stepDur*1.8,"triangle",0.20); // 低音
  const m=(s>=16&&tr.mel2)?tr.mel2[s%16]:tr.mel[s%16]; // v4.5 第二小節旋律變化
  if(m!=null) tone(bgmGain,mf(tr.root+chord+m-12),t,stepDur*1.9,tr.wave,tr.wave==="sawtooth"?0.045:0.09);
  if(tr.perc&&s%2===0) noise(bgmGain,t,0.05,tr.perc*0.05,s%4===0?180:6000,s%4===0?"lowpass":"highpass");
  if(tr.perc>0.4&&s%4===2) noise(bgmGain,t,0.09,0.05,1800); // 戰鬥曲軍鼓感
  if(intensity>0.35&&s%2===1) noise(bgmGain,t,0.04,0.03+intensity*0.04,7000,"highpass"); // v8.9 戰鬥踩鑔
  if(intensity>0.7&&s%4===2){ noise(bgmGain,t,0.1,0.07,1500); // v8.9 激戰軍鼓
    tone(bgmGain,mf(tr.root-24+chord),t,stepDur*1.2,"triangle",0.16); }
}
function startScheduler(){
  if(schedTimer)return;
  nextNoteTime=AC.currentTime+0.1; step=0;
  schedTimer=setInterval(()=>{
    if(!AC||document.hidden)return;
    const tr=TRACKS[currentTrack||desiredTrack]||TRACKS.plain;
    const stepDur=60/tr.bpm/2;
    while(nextNoteTime<AC.currentTime+0.25){
      if(settings.bgm)scheduleStep(tr,step,nextNoteTime);
      nextNoteTime+=stepDur; step=(step+1)%32;
    }
  },90);
}
function setTrack(name){
  if(!TRACKS[name])name="plain";
  desiredTrack=name;
  if(name===currentTrack)return;
  currentTrack=name; step=0;
  if(AC){ // 淡出再淡入的聽感：短暫壓低音量
    const now=AC.currentTime, target=settings.bgm?settings.bgmVol*0.32:0;
    bgmGain.gain.cancelScheduledValues(now);
    bgmGain.gain.setTargetAtTime(target*0.25,now,0.12);
    bgmGain.gain.setTargetAtTime(target,now+0.45,0.35);
    nextNoteTime=Math.max(nextNoteTime,now+0.05);
  }
}
// ---------- 天氣環境音（v3.2）：雨聲循環噪聲＋雷聲，音效開關/音量控制 ----------
function setWeather(kind,intensity=0,thunderId=null){
  if(thunderId&&thunderId!==lastThunderId){ lastThunderId=thunderId; SFX.thunder(); }
  const audible=(kind==="rain"||kind==="storm")&&settings.sfx;
  if(!audible){ if(weatherGain&&AC)weatherGain.gain.setTargetAtTime(0,AC.currentTime,0.4);
    weatherKind=""; return; }
  if(!ensureCtx())return;
  if(!weatherSrc){ // 循環白噪聲經低通＝雨聲底噪，只建一次
    weatherSrc=AC.createBufferSource(); weatherSrc.buffer=noiseBuf; weatherSrc.loop=true;
    const f=AC.createBiquadFilter(); f.type="lowpass"; f.frequency.value=1400;
    const f2=AC.createBiquadFilter(); f2.type="highpass"; f2.frequency.value=320;
    weatherSrc.connect(f); f.connect(f2); f2.connect(weatherGain); weatherSrc.start();
  }
  weatherKind=kind;
  const target=settings.sfxVol*(kind==="storm"?0.16:0.11)*Math.max(0.15,Math.min(1,intensity));
  weatherGain.gain.setTargetAtTime(document.hidden?0:target,AC.currentTime,0.6);
}
// ---------- 音效 ----------
function gate(key,minGap=45){
  if(!settings.sfx||!ensureCtx())return false;
  const now=performance.now();
  if(lastPlayed[key]&&now-lastPlayed[key]<minGap)return false;
  while(voiceEnds.length&&voiceEnds[0]<now)voiceEnds.shift();
  if(voiceEnds.length>14)return false; // 同時發聲上限防爆音
  lastPlayed[key]=now; voiceEnds.push(now+350);
  if(AC.state==="suspended")AC.resume().catch(()=>{});
  return true;
}
const T=()=>AC.currentTime;
const SFX={
  click(){ if(!gate("click",60))return; tone(sfxGain,880,T(),0.06,"sine",0.10,660); },
  attack(cls){
    if(!gate("atk-"+cls,70))return; const t=T();
    if(cls==="ranger"){ noise(sfxGain,t,0.12,0.12,3200); tone(sfxGain,1400,t,0.1,"sine",0.05,700); }
    else if(cls==="warlock"){ tone(sfxGain,520,t,0.16,"sawtooth",0.05,180);
      noise(sfxGain,t,0.14,0.05,900,"lowpass"); }
    else if(cls==="monarch"){ tone(sfxGain,784,t,0.14,"triangle",0.10,523);
      noise(sfxGain,t,0.08,0.08,4500); }
    else { noise(sfxGain,t,0.09,0.14,5200); tone(sfxGain,300,t,0.08,"square",0.04,140); } // 騎士劍擊
  },
  skill(cls,idx){
    if(!gate("skill",90))return; const t=T();
    const base={knight:392,ranger:659,warlock:440,monarch:523}[cls]||440;
    // v8.9 每招專屬音色
    if(cls==="warlock"&&idx===0){ noise(sfxGain,t,0.28,0.12,700,"lowpass"); // 火球呼嘯
      tone(sfxGain,220,t,0.28,"sawtooth",0.06,90); return; }
    if(cls==="ranger"&&idx===1){ for(let i=0;i<5;i++) // 箭雨多重破空
      noise(sfxGain,t+i*0.05,0.1,0.07,4200); return; }
    if(cls==="knight"&&idx===1){ noise(sfxGain,t,0.4,0.13,2600); // 旋風斬迴旋
      tone(sfxGain,523,t,0.4,"triangle",0.06,784); return; }
    if(cls==="monarch"&&idx===3){ [392,523,659,784,1046].forEach((f,i)=> // 天命降臨聖歌
      tone(sfxGain,f,t+i*0.09,0.7,"triangle",0.11));
      tone(sfxGain,65,t,0.8,"sine",0.26,38); return; }
    if(idx===2&&cls==="knight"){ tone(sfxGain,196,t,0.35,"square",0.07,196); // 鐵壁金屬
      noise(sfxGain,t,0.12,0.08,5200); return; }
    if(idx===3){ // 大招：低頻衝擊 + 上揚
      tone(sfxGain,70,t,0.5,"sine",0.30,38); noise(sfxGain,t,0.4,0.16,500,"lowpass");
      [0,7,12].forEach((n,i)=>tone(sfxGain,mf(69+n),t+i*0.07,0.35,"triangle",0.10));
    }else if(idx===1){ // AoE：呼嘯落下
      noise(sfxGain,t,0.32,0.14,2400); tone(sfxGain,base*2,t,0.3,"sawtooth",0.04,base/2);
      tone(sfxGain,90,t+0.24,0.3,"sine",0.22,45);
    }else if(idx===2){ // buff/heal：柔和琶音
      [0,4,7,12].forEach((n,i)=>tone(sfxGain,mf(72+n),t+i*0.06,0.3,"sine",0.08));
    }else{ // 單體技能
      tone(sfxGain,base,t,0.18,"square",0.06,base*2.2); noise(sfxGain,t,0.1,0.08,3800);
    }
  },
  hit(){ if(!gate("hit",60))return; noise(sfxGain,T(),0.07,0.10,1600); },
  crit(){ if(!gate("crit",90))return; const t=T();
    tone(sfxGain,1200,t,0.2,"square",0.10,300); noise(sfxGain,t,0.16,0.16,2600);
    tone(sfxGain,80,t,0.25,"sine",0.24,40); },
  monsterDeath(){ if(!gate("mdeath",80))return; const t=T();
    tone(sfxGain,320,t,0.3,"sawtooth",0.07,60); noise(sfxGain,t,0.22,0.08,700,"lowpass"); },
  loot(rar){
    if(!gate("loot",120))return; const t=T();
    const notes={white:[880],green:[880,1174],blue:[880,1174,1568],
      purple:[784,1046,1318,1568],red:[659,880,1108,1318,1760]}[rar]||[880,1174];
    const vol=rar==="red"?0.16:rar==="purple"?0.13:0.10;
    notes.forEach((f,i)=>tone(sfxGain,f,t+i*0.085,0.28,"sine",vol));
    if(rar==="red")tone(sfxGain,55,t,0.6,"sine",0.22,36);
  },
  levelup(){ if(!gate("lv",300))return; const t=T();
    [523,659,784,1046,1318].forEach((f,i)=>tone(sfxGain,f,t+i*0.1,0.4,"triangle",0.12)); },
  potion(){ if(!gate("potion",150))return; const t=T();
    tone(sfxGain,440,t,0.22,"sine",0.10,880); noise(sfxGain,t,0.15,0.03,1200,"lowpass"); },
  teleport(){ if(!gate("tp",200))return; const t=T();
    tone(sfxGain,300,t,0.4,"sine",0.12,1600); tone(sfxGain,1600,t+0.3,0.3,"sine",0.08,500); },
  quest(){ if(!gate("quest",250))return; const t=T();
    [659,880,1046].forEach((f,i)=>tone(sfxGain,f,t+i*0.09,0.35,"triangle",0.11)); },
  horn(){ if(!gate("horn",600))return; const t=T();
    [196,262,392].forEach((f,i)=>tone(sfxGain,f,t+i*0.16,0.55,"sawtooth",0.09)); },
  victory(){ if(!gate("victory",600))return; const t=T();
    [523,659,784,1046,784,1046,1318].forEach((f,i)=>tone(sfxGain,f,t+i*0.13,0.5,"triangle",0.13));
    tone(sfxGain,65,t,0.9,"sine",0.20,40); },
  coin(){ if(!gate("coin",80))return; tone(sfxGain,1560,T(),0.1,"sine",0.09,2093); },
  equip(){ if(!gate("equip",100))return; const t=T();
    noise(sfxGain,t,0.08,0.10,4200); tone(sfxGain,740,t,0.14,"triangle",0.09); },
  hurt(){ if(!gate("hurt",120))return; tone(sfxGain,200,T(),0.14,"square",0.08,110); },
  death(){ if(!gate("death",500))return; const t=T();
    tone(sfxGain,392,t,0.9,"sawtooth",0.09,98); },
  boss(){ if(!gate("boss",600))return; const t=T();
    tone(sfxGain,98,t,0.8,"sawtooth",0.14,147); tone(sfxGain,104,t+0.1,0.8,"sawtooth",0.10,156); },
  thunder(){ if(!gate("thunder",2500))return; const t=T();
    noise(sfxGain,t,1.4,0.20,160,"lowpass"); noise(sfxGain,t+0.12,0.9,0.12,420,"lowpass");
    tone(sfxGain,52,t,1.1,"sine",0.16,34); },
};
// ---------- 打擊感 ----------
const Feel={
  freezeUntil:0, slowUntil:0, telegraphs:[], hurtAt:0, hurtAngle:0,
  hitStop(ms=60){ this.freezeUntil=Math.max(this.freezeUntil,Date.now()+ms); },
  slowMo(ms=260){ this.slowUntil=Math.max(this.slowUntil,Date.now()+ms); },
  timeScale(){ const now=Date.now();
    if(now<this.freezeUntil)return 0;
    if(now<this.slowUntil)return 0.25;
    return 1; },
  telegraph(x,y,r=130,ms=420,color="#f87171"){
    this.telegraphs.push({x,y,r,t:Date.now(),ms,color}); },
  hurtFrom(angle){ this.hurtAt=Date.now(); this.hurtAngle=angle; },
  drawTelegraphs(ctx,now,proj){ // proj: 世界座標→螢幕（等角投影），預警圈畫成等角橢圓
    this.telegraphs=this.telegraphs.filter(g=>now-g.t<g.ms+160);
    for(const g of this.telegraphs){
      const p=Math.min(1,(now-g.t)/g.ms);
      const c=proj?proj(g.x,g.y):{x:g.x,y:g.y};
      const rx=g.r*0.72, ry=g.r*0.36;
      ctx.save();
      ctx.globalAlpha=0.16+0.2*p; ctx.fillStyle=g.color;
      ctx.beginPath(); ctx.ellipse(c.x,c.y,rx*p,ry*p,0,0,7); ctx.fill();
      ctx.globalAlpha=0.85; ctx.strokeStyle=g.color; ctx.lineWidth=2.5;
      ctx.setLineDash([8,6]); ctx.beginPath(); ctx.ellipse(c.x,c.y,rx,ry,0,0,7); ctx.stroke();
      ctx.setLineDash([]);
      if(p>=1){ ctx.globalAlpha=Math.max(0,0.5-(now-g.t-g.ms)/320);
        ctx.fillStyle="#fff"; ctx.beginPath(); ctx.ellipse(c.x,c.y,rx*0.7,ry*0.7,0,0,7); ctx.fill(); }
      ctx.restore();
    }
  },
  drawHurt(ctx,now,W=960,H=600){
    const age=now-this.hurtAt; if(age>650)return;
    const a=(1-age/650)*0.55, cx=W/2, cy=H/2;
    const ex=cx+Math.cos(this.hurtAngle)*W*0.52, ey=cy+Math.sin(this.hurtAngle)*H*0.52;
    const grad=ctx.createRadialGradient(ex,ey,40,ex,ey,420);
    grad.addColorStop(0,`rgba(220,38,38,${a})`); grad.addColorStop(1,"rgba(220,38,38,0)");
    ctx.fillStyle=grad; ctx.fillRect(0,0,W,H);
  },
};
window.AetheriaAudio={
  settings, SFX, Feel,
  unlock:ensureCtx,
  setWeather,
  setTrack,
  setIntensity(v){ intensity=Math.max(0,Math.min(1,v||0)); }, // v8.9
  trackFor(zoneIdx,scope,worldBossActive,dungeonKind){
    if(scope==="dungeon"&&dungeonKind==="onsen")return "onsen";
    if(worldBossActive)return "boss"; // v8.9 世界BOSS專屬曲
    if(scope==="dungeon")return "dungeon"; // v8.9 副本專屬曲
    if(scope==="siege")return "battle";
    return ["plain","swamp","ruin","mine","cloud","rift","skytemple"][zoneIdx]||"plain";
  },
  setBgm(on){ settings.bgm=!!on; saveSettings(); if(on)ensureCtx(); applyBgmGain(0.6); },
  setSfx(on){ settings.sfx=!!on; saveSettings();
    if(AC)sfxGain.gain.setTargetAtTime(on?settings.sfxVol:0,AC.currentTime,0.03);
    if(!on&&weatherGain&&AC)weatherGain.gain.setTargetAtTime(0,AC.currentTime,0.1);
    if(on)SFX.click(); },
  setVolumes(bgmVol,sfxVol){
    if(bgmVol!=null)settings.bgmVol=Math.max(0,Math.min(1,bgmVol));
    if(sfxVol!=null)settings.sfxVol=Math.max(0,Math.min(1,sfxVol));
    saveSettings(); applyBgmGain(0.3);
    if(AC&&settings.sfx)sfxGain.gain.setTargetAtTime(settings.sfxVol,AC.currentTime,0.03);
  },
};
})();
