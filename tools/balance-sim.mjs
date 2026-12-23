// 平衡模擬：估算各等級「擊殺數/級、約分鐘/級、擊殺時間」
// 假設：自動狩獵含移動找怪每隻約 6 秒（高階圖擊殺較慢另以 TTK 估）；攻擊間隔 0.85s；組隊+30% 經驗另列
const ZONES=[
 {name:"試煉平原",lv:4,hp:87,exp:25,atk:8},
 {name:"蛙沼澤",lv:13,hp:427,exp:117,atk:22},
 {name:"古鎮廢墟",lv:26,hp:1307,exp:393,atk:44},
 {name:"熔火礦坑",lv:38,hp:2600,exp:1383,atk:65},          // 3 怪平均
 {name:"雲端花園",lv:52,hp:3475,exp:3025,atk:112}];          // v2.2：4 怪平均（2200/2900/3900/4900）
const expNeedOld=lv=>Math.floor(100*Math.pow(lv,2.35));
const expNeedNew=lv=>Math.floor(60*Math.pow(lv,1.9));
// 玩家攻擊估算：前期騎士+綠武；Lv45+ 終局裝（紫武+9、紫飾、公會/收藏/套裝約 x1.15）
const playerAtk=lv=>lv>=45?Math.floor((16+lv*2.6+22+36+11)*1.15):16+lv*2+10;
const playerDef=lv=>12+Math.floor(lv*0.8)+(lv>=45?22:11);   // 騎士+紫甲/藍甲
for(const lv of [1,4,8,13,18,26,30,38,44,45,50,55,60]){
  const z=[...ZONES].reverse().find(z=>lv>=z.lv-7)||ZONES[0];
  const dps=playerAtk(lv)/0.85*1.07; // 含暴擊期望（未含技能，實戰更快）
  const ttk=z.hp/dps;
  const hurt=Math.max(1,Math.round(z.atk-playerDef(lv)*0.55));
  console.log(`Lv${lv} ${z.name} 攻${playerAtk(lv)} 擊殺約${ttk.toFixed(1)}s 受傷約${hurt}/下 | 舊曲線 ${Math.ceil(expNeedOld(lv)/z.exp)}隻/級 | 新曲線 ${Math.ceil(expNeedNew(lv)/z.exp)}隻/級 | 新+組隊 ${Math.ceil(expNeedNew(lv)/(z.exp*1.3))}隻/級 | 約${(Math.ceil(expNeedNew(lv)/(z.exp*1.3))*Math.max(6,ttk+3)/60).toFixed(0)}分鐘/級(組隊自動)`);
}
// v2.2 星空溫泉鄉 BOSS：Lv50 隊伍估算（hpMul 1.9、組隊血量 x(1+0.6*(人數-1))）
for(const members of [1,2,3]){
  const lv=50, scale=1+0.6*(members-1);
  const bossHp=Math.floor((2200+lv*260)*scale*1.9);
  const dps=playerAtk(lv)/0.85*1.07*members;
  console.log(`星空溫泉鄉 月見溫泉女王 Lv${lv} ${members}人 HP${bossHp} 擊殺約${(bossHp/dps).toFixed(0)}s（未含技能）`);
}
