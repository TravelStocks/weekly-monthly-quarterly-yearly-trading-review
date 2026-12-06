const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),folder='2026-11-30_2026-12-04';
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const input=JSON.parse(read(folder+'/data/input.json')),s=JSON.parse(read(folder+'/data/summary.json'));
if(input.coverage.statementComplete){require('./verify-week-2026-12-04-complete.cjs');return;}
const a=s.thursdayAccount||s.partialAccount,cents=n=>Math.round(n*100);
assert.equal(input.trades.length,9);assert.equal(input.priorTrades.length,9);
assert.equal(s.visibleFees.commission,45);assert.equal(s.visibleFees.stampTax,4.83);assert.equal(s.visibleFees.total,49.92);
assert.equal(input.priorTrades.filter(t=>t.date==='2026-11-27').length,6);
assert.equal(new Set([...input.priorTrades,...input.trades].map(t=>`${t.date} ${t.time} ${t.code} ${t.side}`)).size,18);
assert(input.trades.every(t=>t.date>='2026-11-30'&&t.date<='2026-12-02'));
assert.equal(input.snapshot.date,'2026-12-03');assert.equal(input.snapshot.dateConfirmedByUser,true);
assert.equal(input.externalFlows.status,'user-confirmed-none');assert.equal(input.externalFlows.amount,0);
assert.equal(cents(input.snapshot.cash)+cents(input.snapshot.marketValue),cents(input.snapshot.totalAssets));
assert.equal(input.snapshot.holdings[0].qty,1000);assert.equal(input.snapshot.holdings[0].frozenQty,1000);
assert.equal(input.snapshot.holdings[0].todayBuyQty,null);
assert.equal(cents(a.pnl),cents(a.endingEquity)-cents(a.opening.equity));
assert.equal(a.pnl,359.91);assert.equal(a.returnPct.toFixed(2),'3.74');assert.equal(a.endingPosition.toFixed(2),'97.56');
assert.equal(a.averagePosition,null);assert.equal(a.estimatedAveragePosition.toFixed(2),'44.90');
assert.deepEqual(a.days.map(d=>d.pnl),[651.68,-48.3,238.8,-482.27]);
assert.equal(cents(a.days.reduce((n,d)=>n+d.pnl,0)),35991);
assert(a.days.slice(1).every(d=>d.estimate&&!d.finalized));
assert.equal(a.days.at(-1).displayedDayPnl,-600);assert.equal(s.reconciliation.thursdayDisplayGap,117.73);
assert.equal(s.reconciliation.displayArithmetic.markChange,-600);
assert.equal(s.reconciliation.displayArithmetic.impliedHoldingDayRate.toFixed(2),'-5.81');
assert.equal(s.reconciliation.displayArithmetic.impliedAccountDisplayRate.toFixed(2),'-5.67');
assert.equal(s.closed[0].cost,8546.08);assert.equal(s.closed[0].proceeds,9631.08);assert.equal(s.closed[0].netPnl,1085);assert.equal(s.closed[0].thisWeekContribution,627.08);
assert.equal(s.closed[1].netPnl,48.4);assert.equal(s.closedPnl,1133.4);assert.equal(s.thisWeekClosedContribution,663.68);
assert.equal(s.reconciliation.priorAssetGap,12);assert.equal(s.reconciliation.cashGapFromLastVisibleFill,-4098.47);
assert.deepEqual(s.missingMovements.map(m=>m.netQty),[-3800,-200,800]);
assert.equal(s.risk.status,'pending-complete-nav');assert.equal(s.publication.fridayComplete,!!s.friday);
if(s.friday){
 assert.equal(s.friday.close,10.12);assert.equal(s.friday.qty,1000);assert.equal(s.friday.cash,243.32);
 assert.equal(s.friday.equity,10363.32);assert.equal(s.friday.dayPnl,390);assert.equal(s.friday.weekPnl,749.91);
 assert.equal(s.friday.holdingPnlEstimate,173);assert.equal(s.friday.weekRate.toFixed(2),'7.80');
 assert.equal(s.friday.bars.length,48);assert.equal(s.friday.quoteTime,'2026-12-04 15:00:00');
 assert.equal(new Set(s.friday.bars.map(b=>b.day)).size,48);
 assert(s.friday.bars.every(b=>b.day.startsWith('2026-12-04 ')&&[b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)));
 assert(s.friday.noTradesConfirmed&&s.friday.noExternalFlowsConfirmed);
 assert.equal(s.friday.crossCheck.matched,true);assert.equal(s.friday.tradeCount,0);
 assert.equal(s.friday.position.toFixed(2),'97.65');assert.equal(s.friday.dayRate.toFixed(2),'3.91');
 assert.equal(s.partialAccount.days.length,5);assert.equal(s.publication.statementComplete,false);
 assert.equal(s.partialAccount.estimatedAveragePosition.toFixed(2),'55.45');
}
for(const code of s.charts.codes){
  const q=JSON.parse(read(`${folder}/data/${code}-5m.json`));
  assert.equal(q.bars.length,192);assert.equal(new Set(q.bars.map(b=>b.day)).size,192);
  assert(q.bars.every(b=>b.day>='2026-11-30'&&b.day<'2026-12-04'));
  assert.equal(q.adjustment,'none');
  for(const t of input.trades.filter(t=>t.code===code)){
    const b=q.bars.find(b=>b.day.startsWith(t.date)&&b.day>=t.date+' '+t.time);
    assert(b,`Missing candle for ${t.code} ${t.time}`);
    assert(t.price>=b.low-0.001&&t.price<=b.high+0.001,`Fill outside source OHLC: ${t.code} ${t.time} ${t.price} vs ${b.low}-${b.high}`);
  }
}
const lessons=JSON.parse(read(folder+'/data/reflection-intake-2026-12-03.json'));
assert.equal(lessons.coreLessons.length,9);assert.equal(lessons.lessonPolicy.maximum,null);assert.equal(lessons.executionKey.screens.length,3);
const overview=JSON.parse(read('weekly-trading-review/overview-data.json'));
assert.equal(overview.weeks.filter(w=>w.href===`../${folder}/`).length,1);
assert.equal(overview.weeks.at(-1).pnl,s.partialAccount.pnl);assert.equal(overview.weeks.at(-1).provisional,true);
const prior=JSON.parse(read('2026-11-23_2026-11-27/data/summary.json'));
assert.equal(prior.partialAccount.endingEquity,9613.41);assert.equal(prior.partialAccount.pnl,1154.63);
if(!process.argv.includes('--data-only')){
  const html=read(folder+'/index.html');
  for(const token of ['9,973.32','359.91','97.56','1,085.00','48.40','627.08','36.60','117.73','theme-rhythm.html','三屏','周五'])assert(html.includes(token),token);
  assert(!html.includes('NaN'));assert(!html.includes('FZ000'));assert(!html.includes('02310'));
  assert(html.includes('weekly-review-layout.css'));
  assert(html.includes('本周持有/闭环票：赚钱与亏损主因'));
  assert(html.includes('不能证明买点、卖点和仓位全部合格'));
  assert(html.includes('不能断言所有变动都发生在周四，或只有单次买卖'));
  assert((html.match(/<svg\b/g)||[]).length>=4,'Four actual price charts required');
  const charts=html.match(/<svg\b[\s\S]*?<\/svg>/g)||[];
  assert.equal(charts.length,s.friday?5:4);
  for(const chart of charts){
    const count=chart.includes('证通电子12月4日')?48:192;
    assert((chart.match(/<rect\b/g)||[]).length>=count,'Candle bodies required');
    assert((chart.match(/<line\b/g)||[]).length>=count,'OHLC wicks required');
    assert(!chart.includes('<polyline'),'Do not substitute a close-price line for candles');
  }
  assert.equal(charts.reduce((n,c)=>n+(c.match(/<circle\b/g)||[]).length,0),9,'Only nine verified fills may be plotted');
  if(s.friday)for(const token of ['10,363.32','749.91','7.80','97.65','390','10.12'])assert(html.includes(token),token);
  for(const unsupported of ['已核一笔中嘉博创计划外随手单','本人复盘确认属计划外随手单','本人已确认属计划外随手单','口述“低位卖出”','阶段仍浮盈'])assert(!html.includes(unsupported),'Unsupported attribution: '+unsupported);
}
console.log('PASS: 18 source rows / 9 current fills, cross-week costs, partial equity, 4 real charts, privacy and source boundaries.');
