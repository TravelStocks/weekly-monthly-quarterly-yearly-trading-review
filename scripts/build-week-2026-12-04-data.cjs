const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const dir = path.join(root, '2026-11-30_2026-12-04/data');
const input = JSON.parse(fs.readFileSync(path.join(dir, 'input.json'), 'utf8'));
if (input.coverage.statementComplete) {
  require('./build-week-2026-12-04-complete.cjs');
  return;
}
const cents = n => Math.round(n * 100);
const sum = (rows, key) => rows.reduce((n, t) => n + cents(t[key]), 0) / 100;
const cashCheck = (rows, opening) => {
  let running = cents(opening);
  for (const t of rows) {
    assert.equal(cents(t.qty * t.price), cents(t.amount));
    running += cents(t.net);
    assert.equal(running, cents(t.cash ?? t.cashDerived), `Cash mismatch ${t.date} ${t.time}`);
    const fee=t.side==='买入'?-cents(t.net)-cents(t.amount):cents(t.amount)-cents(t.net);
    assert.ok(fee>=cents(t.commission)+cents(t.stampTax), `Fee mismatch ${t.code} ${t.time}`);
  }
  return running / 100;
};
cashCheck(input.priorTrades, 9050.28);
assert.equal(cashCheck(input.trades, input.opening.cash), 4341.79);
const rounds = ['603960', '588170'].map(code => {
  const buys = input.priorTrades.filter(t => t.code === code && t.side === '买入');
  const sells = input.trades.filter(t => t.code === code && t.side === '卖出');
  assert.equal(buys.reduce((s,t)=>s+t.qty,0), sells.reduce((s,t)=>s+t.qty,0));
  const cost = -sum(buys, 'net'), proceeds = sum(sells, 'net');
  const openingMark = input.opening.holdings.find(h=>h.code===code).marketValue;
  return {code, name:buys[0].name, start:buys[0].date, end:sells.at(-1).date, qty:buys.reduce((s,t)=>s+t.qty,0), buyCount:buys.length, sellCount:sells.length,
    cost, proceeds, netPnl:(cents(proceeds)-cents(cost))/100, returnPct:(proceeds/cost-1)*100,
    openingMark, priorFloatingPnl:(cents(openingMark)-cents(cost))/100, thisWeekContribution:(cents(proceeds)-cents(openingMark))/100,
    basis:'整轮含费收益跨周；本周贡献只取净回款减11/27已列持仓市值，不重复计上周浮盈'};
});
const snapshot = input.snapshot, opening = input.opening.equity;
assert.equal(cents(snapshot.cash)+cents(snapshot.marketValue), cents(snapshot.totalAssets));
const totalPnl = (cents(snapshot.totalAssets)-cents(opening))/100;
const mondayEquity = input.trades.find(t=>t.cashDerived).cashDerived;
const holdings = {};
for (const t of input.trades.filter(t=>t.side==='买入')) {
  const h = holdings[t.code] ??= {code:t.code,name:t.name,qty:0,cost:0,buyCount:0};
  h.qty += t.qty; h.cost = (cents(h.cost)-cents(t.net))/100; h.buyCount++;
}
const summary = {
  date:'2026-12-03', status:'partial-trades', reason:'周四收盘资产与无额外资金变动经本人确认；已见逐笔截至12/2 10:42:20，周四增减仓明细及周五待补。',
  tradeCount:input.trades.length, priorTradeCount:input.priorTrades.length, additionalPriorFridayCount:6,
  visibleFees:{commission:sum(input.trades,'commission'),stampTax:sum(input.trades,'stampTax'),
    total:input.trades.reduce((n,t)=>n+(t.side==='买入'?-cents(t.net)-cents(t.amount):cents(t.amount)-cents(t.net)),0)/100,
    note:'仅9笔可见本周成交的费用；发生额与成交额之差为准，与所列佣金和印花税合计的0.09元差额不擅自命名为具体费种，不含缺失成交费用'},
  closed:rounds, closedPnl:sum(rounds,'netPnl'), thisWeekClosedContribution:sum(rounds,'thisWeekContribution'),
  snapshot, visibleHoldingsAfterLastFill:Object.values(holdings),
  missingMovements:[
    {code:'588170',name:'科创半导ETF',fromQty:3800,toQty:0,netQty:-3800,status:'截至周四持仓不再显示；卖出次数、时点、价格、费用待补'},
    {code:'000889',name:'中嘉博创',fromQty:200,toQty:0,netQty:-200,status:'截至周四持仓不再显示；卖出次数、时点、价格、费用待补'},
    {code:'002197',name:'证通电子',fromQty:200,toQty:1000,netQty:800,status:'净增加800股，不等同仅有一笔800股买入；完整增减仓路径待补'}
  ],
  partialAccount:{opening:{date:'2026-11-27',equity:opening},pnl:totalPnl,returnPct:totalPnl/opening*100,
    endingEquity:snapshot.totalAssets,endingPosition:snapshot.marketValue/snapshot.totalAssets*100,averagePosition:null,coveredThrough:'2026-12-03',equityStatus:'周四收盘截图（本人确认）',
    basis:'11/27账户总资产9613.41元至12/3收盘9973.32元，无额外资金变动经本人确认；阶段收益不是完整周收益。11/27持仓逐项市值与账户市值仍差12元，原总资产不擅改；周二、周三收盘估值和周四逐笔待补。',
    days:[
      {date:'2026-11-30',cash:mondayEquity,marketValue:0,equity:mondayEquity,pnl:(cents(mondayEquity)-cents(opening))/100,returnPct:(mondayEquity/opening-1)*100,position:0,finalized:true,basis:'按可见全部卖清及后续现金链衔接，无漏单前提；余额末位由净发生额算出并由12/1余额核对'},
      {date:'2026-12-01',cash:7808.09,marketValue:null,equity:null,pnl:null,position:null,finalized:false,basis:'可见最后成交后的现金与ETF3100份，不将其冒充已核收盘权益'},
      {date:'2026-12-02',cash:4341.79,marketValue:null,equity:null,pnl:null,position:null,finalized:false,basis:'截至10:42:20可见ETF3800份、证通200股、中嘉200股；收盘报价与完整性待核'},
      {date:'2026-12-03',cash:snapshot.cash,marketValue:snapshot.marketValue,equity:snapshot.totalAssets,pnl:null,position:snapshot.marketValue/snapshot.totalAssets*100,displayedDayPnl:-600,displayedDayRate:-5.67,finalized:false,basis:'收盘资产与持仓已确认；日盈亏-600与-5.67%仅为截图显示，未完成相邻收盘权益及逐笔核算'}
    ]},
  reconciliation:{priorAssetGap:12,mondayClosedContribution:sum(rounds,'thisWeekContribution'),mondayAccountChange:(cents(mondayEquity)-cents(opening))/100,
    gapExplanation:'两只跨周标的本周贡献663.68元，账户周一增值651.68元，相差12元沿用上周截图市值差异，不虚构费用或出入金。',
    cashGapFromLastVisibleFill:(cents(snapshot.cash)-434179)/100,
    cashGapExplanation:'4341.79元至243.32元净减少4098.47元，只有汇总差额；不能分摊为缺失逐笔价格或费用。'},
  risk:{status:'pending-complete-nav',displayedDayLossPct:5.67,
    note:'截图单日显示亏5.67%需重点核查，但与当周单位净值高点回撤不是同一口径。缺周二/三收盘及盘中NAV，不能捏造首次触线时点，也不能用本周仍盈利证明未触线。',
    concentration:'周四证通电子占总资产97.56%，属于高度集中；是否符合当时模式、天时及预设预算待本人逐笔理由核验，不能因阶段盈利宣布合规。'},
  priorFridaySupplement:{scope:'仅用于当前周成本衔接；尚未重建旧周、历史模式审计及盈亏专题',trueViewPnl:144.04,changhuaPnl:-62.63,oldEquityGapResolved:false},
  charts:{status:'pending',codes:['603960','588170','002197','000889'],note:'缺真实五分钟数据时保留待补，不使用学习示意图替代行情，不补造周四成交标记'},
  lessonsSource:'reflection-intake-2026-12-03.json',themeRhythmPage:'../theme-rhythm.html',
  publication:{status:'web-review',fridayComplete:false}
};
assert.equal(summary.closedPnl, 1133.4);
assert.equal(summary.thisWeekClosedContribution, 663.68);
assert.equal(totalPnl, 359.91);
assert.equal(mondayEquity, 10265.09);
const coverageFile=path.join(dir,'chart-coverage.json');
if(fs.existsSync(coverageFile)){
  const coverage=JSON.parse(fs.readFileSync(coverageFile,'utf8'));
  summary.charts={...summary.charts,coverage:'chart-coverage.json',status:coverage.results.every(r=>r.status==='available')?'available':'partial',results:coverage.results};
  const closeAt=(code,date)=>{
    const f=path.join(dir,`${code}-5m.json`);if(!fs.existsSync(f))return null;
    return JSON.parse(fs.readFileSync(f,'utf8')).bars.find(b=>b.day===date+' 15:00:00')?.close??null;
  };
  let previous=mondayEquity;
  for(const day of summary.partialAccount.days.slice(1,3)){
    const held={};
    for(const t of input.trades.filter(t=>t.side==='买入'&&t.date<=day.date))held[t.code]=(held[t.code]||0)+t.qty;
    const positions=Object.entries(held).map(([code,qty])=>({code,qty,close:closeAt(code,day.date)}));
    if(positions.some(p=>p.close===null))break;
    const marketValue=positions.reduce((s,p)=>s+cents(p.qty*p.close),0)/100;
    const equity=(cents(day.cash)+cents(marketValue))/100;
    Object.assign(day,{positions,marketValue,equity,pnl:(cents(equity)-cents(previous))/100,returnPct:(equity/previous-1)*100,position:marketValue/equity*100,
      estimate:true,basis:'按可见成交后持仓与真实15:00五分钟收盘价估值，前提为当日没有未展示成交；非券商已核日收益，需补完整交割核对'});
    previous=equity;
  }
  const wed=summary.partialAccount.days[2],thu=summary.partialAccount.days[3];
  if(wed.equity!==null){
    Object.assign(thu,{pnl:(cents(thu.equity)-cents(wed.equity))/100,returnPct:(thu.equity/wed.equity-1)*100,estimate:true,
      basis:'收盘资产已确认；日收益按周三条件估值至周四截图权益差计算，仍依赖周三持仓无漏单。截图显示-600/-5.67%单列，不能与权益差混同'});
    summary.reconciliation.thursdayEstimatedPnl=thu.pnl;
    summary.reconciliation.thursdayDisplayGap=(cents(thu.pnl)-cents(thu.displayedDayPnl))/100;
    summary.reconciliation.thursdayGapExplanation='周四条件权益变化与截图日盈亏差117.73元；未补逐笔与券商算法前，不将差额归因于费用、现金流或漏单中的任一项。';
    const previousClose=closeAt('002197','2026-12-02');
    const markChange=(cents(snapshot.holdings[0].price)-cents(previousClose))*snapshot.holdings[0].qty/100;
    summary.reconciliation.displayArithmetic={previousClose,currentClose:snapshot.holdings[0].price,currentQty:snapshot.holdings[0].qty,
      markChange,impliedHoldingDayRate:(snapshot.holdings[0].price/previousClose-1)*100,
      impliedAccountDisplayRate:markChange/(snapshot.totalAssets-markChange)*100,
      note:'1000股×(9.73−10.33)=−600元，数值上与截图日盈亏一致；仅为显示字段算术核对，不证明券商实际算法，不证明这1000股全是隔夜持仓，更不替代含日内买卖的账户收益。'};
    assert.equal(markChange,-600);
    summary.partialAccount.estimatedAveragePosition=summary.partialAccount.days.reduce((s,d)=>s+d.position,0)/4;
    summary.partialAccount.rankDailyExtremes=false;
    summary.partialAccount.basis='11/27账户总资产9613.41元至12/3收盘9973.32元，无额外资金变动经本人确认；阶段收益非完整周收益。周二三按可见成交与真实收盘估值，完整性待核；周四权益差为条件估算。平均仓位仅有四日条件估算，不作已核全周均值。上周12元资产衔接差异原样保留。';
    assert.equal(cents(summary.partialAccount.days.reduce((s,d)=>s+d.pnl,0)), cents(totalPnl));
  }
}
const fridayFile=path.join(dir,'friday-2026-12-04.json');
if(fs.existsSync(fridayFile)){
  const f=JSON.parse(fs.readFileSync(fridayFile,'utf8'));
  assert(f.noTradesConfirmed&&f.noExternalFlowsConfirmed);
  assert.equal(f.cash,snapshot.cash);assert.equal(f.qty,snapshot.holdings[0].qty);
  assert.equal(cents(f.equity),cents(f.cash)+cents(f.close*f.qty));
  summary.friday=f;summary.date=f.date;
  summary.reason='周五持股不动、现金及无额外资金变动经本人确认；按周五真实收盘价完成全周账户估值，12/2 10:42后至12/3逐笔仍缺。';
  summary.thursdayAccount=JSON.parse(JSON.stringify(summary.partialAccount));
  const a=summary.partialAccount;
  a.days.push({date:f.date,cash:f.cash,marketValue:f.marketValue,equity:f.equity,pnl:f.dayPnl,returnPct:f.dayRate,position:f.position,finalized:true,estimate:false,basis:f.basis});
  Object.assign(a,{pnl:f.weekPnl,returnPct:f.weekRate,endingEquity:f.equity,endingPosition:f.position,coveredThrough:f.date,equityStatus:'周五确认不变仓，按收盘价估值',basis:summary.reason,estimatedAveragePosition:a.days.reduce((n,d)=>n+d.position,0)/5});
  summary.publication.fridayComplete=true;
  summary.publication.accountValuationComplete=true;
  summary.publication.statementComplete=false;
  assert.equal(cents(a.days.reduce((n,d)=>n+d.pnl,0)),cents(a.pnl));
}
fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({tradeCount:summary.tradeCount,rounds,account:summary.partialAccount,reconciliation:summary.reconciliation},null,2));
