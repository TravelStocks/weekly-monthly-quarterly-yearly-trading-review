const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'../2026-11-30_2026-12-04/data');
const read=f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
const input=read('input.json'),audit=read('statement-reconciliation-2026-12-06.json'),friday=read('friday-2026-12-04.json');
require('./build-week-dec04-nav-samples.cjs');
const navReview=read('nav-five-minute-review-2026-12-06.json'),executionReview=read('reflection-execution-2026-12-06.json');
const cents=n=>Math.round(n*100),sum=(rows,key)=>rows.reduce((n,t)=>n+cents(t[key]),0)/100;
assert(input.coverage.statementComplete&&friday.noTradesConfirmed&&friday.noExternalFlowsConfirmed);
const trades=input.trades,closed=[],active={};
let cash=cents(input.opening.cash);
for(const h of input.opening.holdings){
 const buys=input.priorTrades.filter(t=>t.code===h.code&&t.side==='买入');
 assert.equal(buys.reduce((n,t)=>n+t.qty,0),h.qty);
 active[h.code]={code:h.code,name:h.name,qty:h.qty,boughtQty:h.qty,cost:-sum(buys,'net'),proceeds:0,buyCount:buys.length,sellCount:0,start:buys[0].date,openingMark:h.marketValue,crossWeek:true};
}
for(const t of trades){
 assert.equal(cents(t.qty*t.price),cents(t.amount));cash+=cents(t.net);assert.equal(cash,cents(t.cash));
 if(t.side==='买入'){
  const r=active[t.code]??={code:t.code,name:t.name,qty:0,boughtQty:0,cost:0,proceeds:0,buyCount:0,sellCount:0,start:t.date,openingMark:0,crossWeek:false};
  r.qty+=t.qty;r.boughtQty+=t.qty;r.cost=(cents(r.cost)-cents(t.net))/100;r.buyCount++;
 }else{
  const r=active[t.code];assert(r&&r.qty>=t.qty);r.qty-=t.qty;r.proceeds=(cents(r.proceeds)+cents(t.net))/100;r.sellCount++;
  if(!r.qty){
   const cost=r.cost,proceeds=r.proceeds,mark=r.crossWeek?r.openingMark:cost;
   closed.push({...r,roundId:`${r.code}-${r.start}-${t.date}`,qty:r.boughtQty,end:t.date,netPnl:(cents(proceeds)-cents(cost))/100,returnPct:(proceeds/cost-1)*100,
    priorFloatingPnl:r.crossWeek?(cents(mark)-cents(cost))/100:0,thisWeekContribution:(cents(proceeds)-cents(mark))/100,
    basis:r.crossWeek?'跨周整轮含费收益与本周贡献分列；本周贡献为净回款减11/27列示市值':'本周内完整闭环，含费净回款减含费买入成本'});
   delete active[t.code];
  }
 }
}
assert.equal(cash,24332);assert.equal(active['002197'].qty,1000);assert.equal(active['002197'].cost,9947);
const codes=['603960','588170','002197','000889'];
const quotes=Object.fromEntries(codes.map(code=>[code,read(`${code}-5m.json`)]));
const closeAt=(code,date)=>date==='2026-12-04'&&code==='002197'?friday.close:quotes[code].bars.find(b=>b.day===date+' 15:00:00')?.close;
const dates=['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04'];
const positions=Object.fromEntries(input.opening.holdings.map(h=>[h.code,h.qty]));
let runningCash=cents(input.opening.cash),previous=input.opening.equity;
const days=dates.map(date=>{
 for(const t of trades.filter(t=>t.date===date)){runningCash+=cents(t.net);positions[t.code]=(positions[t.code]||0)+(t.side==='买入'?t.qty:-t.qty);assert(positions[t.code]>=0);}
 const held=Object.entries(positions).filter(([,qty])=>qty).map(([code,qty])=>({code,qty,close:closeAt(code,date)}));assert(held.every(h=>Number.isFinite(h.close)));
 const mv=held.reduce((n,h)=>n+cents(h.qty*h.close),0),equity=(runningCash+mv)/100,pnl=(cents(equity)-cents(previous))/100;
 const day={date,cash:runningCash/100,marketValue:mv/100,equity,pnl,returnPct:(equity/previous-1)*100,position:mv/cents(equity)*100,positions:held,finalized:true,estimate:held.length>0,
  basis:'按完整逐笔重建收盘数量与现金，持仓按真实15:00收盘价估值；属于账户权益核算，非券商日盈亏字段'};
 if(date==='2026-12-03'){assert.equal(equity,input.snapshot.totalAssets);Object.assign(day,{displayedDayPnl:-600,displayedDayRate:-5.67,basis:'完整逐笔与周三真实收盘估值衔接至周四本人确认资产；账户日收益-482.27，与截图显示-600分列'});}
 if(date==='2026-12-04'){assert.equal(equity,friday.equity);day.basis='本人确认周五不变仓、现金不变且无资金流；按真实收盘价估值';}
 previous=equity;return day;
});
const accountFor=ds=>{
 const last=ds.at(-1),pnl=(cents(last.equity)-cents(input.opening.equity))/100;
 return {opening:{date:input.opening.date,equity:input.opening.equity},pnl,returnPct:pnl/input.opening.equity*100,weeklyReturnPct:pnl/input.opening.equity*100,
  endingEquity:last.equity,endingPosition:last.position,averagePosition:ds.reduce((n,d)=>n+d.position,0)/ds.length,estimatedAveragePosition:ds.reduce((n,d)=>n+d.position,0)/ds.length,
  averagePositionBasis:`${ds.length}个交易日收盘仓位的算术平均，不是盘中时间加权仓位`,coveredThrough:last.date,equityStatus:'完整交割重建，期末按确认持仓收盘估值',rankDailyExtremes:true,days:ds,
  basis:'完整交割及本人确认无额外资金变动；现金逐笔衔接，持仓按真实收盘估值。11/27未解12元市值差保留，周内盘中单位净值高点仍待核。'};
};
const account=accountFor(days),thu=accountFor(days.slice(0,4));
const commission=sum(trades,'commission'),stampTax=sum(trades,'stampTax');
const fees=trades.reduce((n,t)=>n+(t.side==='买入'?-cents(t.net)-cents(t.amount):cents(t.amount)-cents(t.net)),0)/100;
const coverage=read('chart-coverage.json');
const summary={date:'2026-12-04',status:'complete-trades-account-valued',reason:'本周16笔交割已齐，周五零成交及无资金变动经本人确认；账户收盘估值完整，独立口径疑点继续保留。',
 tradeCount:trades.length,priorTradeCount:input.priorTrades.length,additionalPriorFridayCount:6,
 visibleFees:{commission,stampTax,total:fees,unclassifiedDifference:(cents(fees)-cents(commission)-cents(stampTax))/100,note:'本周16笔费用按发生额核算85.39元；佣金80、印花税5.30，其余0.09未单列名称，不猜费种'},
 closed,closedPnl:sum(closed,'netPnl'),thisWeekClosedContribution:sum(closed,'thisWeekContribution'),
 snapshot:input.snapshot,verifiedHolding:{code:'002197',qty:1000,buyCount:7,netCost:9947,costPrice:9.947,thursdayBuyCount:5,thursdayBuyQty:800,thursdayHoldingPnl:-217,fridayHoldingPnl:173},
 visibleHoldingsAfterLastFill:Object.values(active),missingMovements:[],resolvedMovements:audit.newTrades,
 account,partialAccount:account,thursdayAccount:thu,friday:{...friday,basis:'本人确认周五不变仓、现金243.32元且无额外资金变动；以真实收盘价估值，本周此前缺失7笔现已补齐。'},
 reconciliation:{priorAssetGap:12,mondayClosedContribution:663.68,mondayAccountChange:651.68,gapExplanation:'两只跨周标的周一贡献663.68元与账户增值651.68元相差12元，保留上周市值差异，不虚构费用或资金流。',
  cashGapFromLastVisibleFill:0,historicalCashMovement:-4098.47,cashGapExplanation:'原4341.79至243.32的-4098.47元已由12/3七笔发生额逐笔解释，未解释现金差额为0。',
  thursdayEstimatedPnl:days[3].pnl,thursdayAccountPnl:days[3].pnl,thursdayDisplayGap:117.73,thursdayDayBreakdown:audit.reconciled.thursdayDayBreakdown,
  thursdayGapExplanation:'完整逐笔重构账户日收益-482.27元；与截图-600相差117.73元，显示算法尚未核定，不将1000股全部当隔夜仓。',
  displayArithmetic:{previousClose:10.33,currentClose:9.73,currentQty:1000,markChange:-600,impliedHoldingDayRate:(9.73/10.33-1)*100,impliedAccountDisplayRate:-600/(9973.32+600)*100,note:'1000×(9.73−10.33)=−600仅为显示算术吻合；已核200股隔夜、800股当日新买，不代表券商实际算法。'},
  weeklyBridge:{closedContribution:588.91,holdingPnl:173,priorAssetGap:12,accountPnl:749.91},resolved:audit.resolved,pending:audit.stillPending},
 risk:{status:'pending-complete-nav',displayedDayLossPct:5.67,note:'已核收盘权益变化，仍缺完整盘中单位净值高点；单日截图-5.67%不等于周内高点回撤，不能伪造首次触线时点或用全周盈利证明未触线。',concentration:'证通周四仓位97.56%、周五97.65%；已核逐笔路径不等于仓位合规，事前预算与买入依据仍需复核。'},
 priorFridaySupplement:{scope:'仅用于当前周成本衔接，不重建旧周和历史模式审计',trueViewPnl:144.04,changhuaPnl:-62.63,oldEquityGapResolved:false},
 charts:{status:'available',codes,coverage:'chart-coverage.json',results:coverage.results,verifiedTradeMarkers:16,note:'11/30至12/3四票真实5分钟OHLC标16笔已核成交；周五证通另列48根OHLC，零成交不标买卖。'},
 lessonsSource:'reflection-intake-2026-12-03.json',themeRhythmPage:'../theme-rhythm.html',
 publication:{status:'web-review',fridayComplete:true,accountValuationComplete:true,statementComplete:true,allIssuesResolved:false}
};
assert.equal(closed.length,4);assert.equal(summary.closedPnl,1058.63);assert.equal(summary.thisWeekClosedContribution,588.91);
assert.equal(account.pnl,749.91);assert.equal(account.endingEquity,10363.32);assert.equal(fees,85.39);
assert.equal(days.reduce((n,d)=>n+cents(d.pnl),0),74991);
summary.risk={...summary.risk,status:'threshold-observed-five-minute-valuations',valuationSource:'nav-five-minute-review-2026-12-06.json',
 firstObservedAtOrAbove5:navReview.firstObservedAtOrAbove5.time,firstObservedDrawdownPct:navReview.firstObservedAtOrAbove5.drawdownPct,
 maximumObservedDrawdownPct:navReview.maximumObservedDrawdown.drawdownPct,
 userClaim:executionReview.riskReview.userClaim,note:executionReview.riskReview.finding+' '+navReview.boundary,
 timingBoundary:navReview.tradeTiming,
 concentration:'本人已明确非龙头核心早盘分歧买点不好、仓位过重；无急于回本为本人明确自述，不等于每笔预算或风控均合格。'};
summary.behaviorReview={source:'reflection-execution-2026-12-06.json',chasingRecovery:executionReview.selfAssessment.chasingRecovery,
 timing:executionReview.selfAssessment.timing,size:executionReview.selfAssessment.size};
summary.reconciliation.pending=summary.reconciliation.pending.map(x=>x.includes('当周完整盘中单位净值')?'五分钟估值采样已观察到至少5%回撤；真实峰值、最大回撤与实际首次触线时刻仍待核':x);
fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({trades:trades.length,closedPnl:summary.closedPnl,contribution:summary.thisWeekClosedContribution,account,fees},null,2));
