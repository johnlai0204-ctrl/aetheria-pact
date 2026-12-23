// 平衡模擬：估算各等級「擊殺數/級、約分鐘/級、受傷壓力」
// 假設：自動狩獵含移動找怪每隻約 6 秒；攻擊間隔 0.85s；含組隊+30% 經驗情境另列
const ZONES=[
 {name:"試煉平原",lv:4,hp:87,exp:25,atk:8},
 {name:"蛙沼澤",lv:13,hp:427,exp:117,atk:22},
 {name:"古鎮廢墟",lv:26,hp:1307,exp:393,atk:44},
 {name:"熔火礦坑",lv:38,hp:3200,exp:1150,atk:74}];
const expNeedOld=lv=>Math.floor(100*Math.pow(lv,2.35));
const expNeedNew=lv=>Math.floor(60*Math.pow(lv,1.9));
const playerAtk=lv=>16+lv*2+10; // 騎士+綠武估算
for(const lv of [1,4,8,13,18,26,30,38,44]){
  const z=[...ZONES].reverse().find(z=>lv>=z.lv-4)||ZONES[0];
  const dps=playerAtk(lv)/0.85*1.07; // 含暴擊期望
  const ttk=z.hp/dps;
  console.log(`Lv${lv} ${z.name} 擊殺約${ttk.toFixed(1)}s | 舊曲線 ${Math.ceil(expNeedOld(lv)/z.exp)}隻/級 | 新曲線 ${Math.ceil(expNeedNew(lv)/z.exp)}隻/級 | 新+組隊 ${Math.ceil(expNeedNew(lv)/(z.exp*1.3))}隻/級 | 約${(Math.ceil(expNeedNew(lv)/(z.exp*1.3))*6/60).toFixed(0)}分鐘/級(組隊自動)`);
}
