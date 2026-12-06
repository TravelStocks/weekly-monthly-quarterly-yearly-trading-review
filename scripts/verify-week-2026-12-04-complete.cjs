const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),week='2026-11-30_2026-12-04',read=f=>fs.readFileSync(path.join(root,f),'utf8');
const input=JSON.parse(read(`${week}/data/input.json`)),s=JSON.parse(read(`${week}/data/summary.json`));
const c=n=>Math.round(n*100),a=s.account;
assert.equal(input.trades.length,16);assert.equal(input.priorTrades.length,9);
assert.equal(new Set([...input.priorTrades,...input.trades].map(t=>`${t.date} ${t.time} ${t.code} ${t.side}`)).size,25);
assert.equal(input.coverage.statementComplete,true);assert.equal(s.publication.statementComplete,true);assert.equal(s.publication.allIssuesResolved,false);
assert.equal(s.missingMovements.length,0);assert.equal(s.resolvedMovements.length,7);
let cash=c(input.opening.cash);for(const t of input.trades){cash+=c(t.net);assert.equal(cash,c(t.cash));assert.equal(c(t.qty*t.price),c(t.amount));}
assert.equal(cash,24332);assert.equal(s.visibleFees.commission,80);assert.equal(s.visibleFees.stampTax,5.3);assert.equal(s.visibleFees.total,85.39);assert.equal(s.visibleFees.unclassifiedDifference,0.09);
assert.deepEqual(s.closed.map(r=>r.netPnl),[1085,48.4,1.7,-76.47]);assert.equal(s.closedPnl,1058.63);assert.equal(s.thisWeekClosedContribution,588.91);
assert.equal(new Set(s.closed.map(r=>r.roundId)).size,4);
assert.equal(s.verifiedHolding.netCost,9947);assert.equal(s.verifiedHolding.thursdayBuyQty,800);assert.equal(s.verifiedHolding.thursdayBuyCount,5);
assert.equal(s.verifiedHolding.fridayHoldingPnl,173);assert.equal(input.snapshot.holdings[0].frozenQty,1000);assert.equal(input.snapshot.holdings[0].availableQty,0);
assert.deepEqual(a.days.map(d=>d.pnl),[651.68,-48.3,238.8,-482.27,390]);assert.equal(a.days.reduce((n,d)=>n+c(d.pnl),0),74991);
assert.equal(a.pnl,749.91);assert.equal(a.endingEquity,10363.32);assert.equal(a.averagePosition.toFixed(2),'55.45');assert.equal(a.returnPct.toFixed(2),'7.80');
assert.equal(s.risk.status,'threshold-observed-five-minute-valuations');assert.equal(s.reconciliation.priorAssetGap,12);assert.equal(s.reconciliation.cashGapFromLastVisibleFill,0);
assert.equal(s.reconciliation.thursdayDisplayGap,117.73);assert.equal(s.reconciliation.displayArithmetic.markChange,-600);
assert.equal(c(s.thisWeekClosedContribution+173-12),c(a.pnl));
for(const code of s.charts.codes){
 const q=JSON.parse(read(`${week}/data/${code}-5m.json`));assert.equal(q.bars.length,192);
 for(const t of input.trades.filter(t=>t.code===code)){
  const bar=q.bars.find(b=>b.day.startsWith(t.date)&&b.day>=`${t.date} ${t.time}`);
  assert(bar);assert(t.price>=bar.low-0.001&&t.price<=bar.high+0.001,`Fill outside OHLC ${code} ${t.time}: ${t.price} vs ${bar.low}-${bar.high}`);
 }
}
assert.equal(s.friday.bars.length,48);assert.equal(s.friday.tradeCount,0);assert.equal(s.friday.close,10.12);
assert(JSON.parse(read(`${week}/data/reflection-intake-2026-12-03.json`)).coreLessons.length>=9);
if(!process.argv.includes('--data-only')){
 const html=read(`${week}/index.html`),charts=html.match(/<svg\b[\s\S]*?<\/svg>/g)||[];
 assert.equal(charts.length,5);assert.equal(charts.reduce((n,svg)=>n+(svg.match(/<circle\b/g)||[]).length,0),16);
 for(const svg of charts){const count=svg.includes('证通电子12月4日')?48:192;assert((svg.match(/ohlc-candle/g)||[]).length>=count);}
 for(const text of ['1,058.63','588.91','76.47','1.70','85.39','9.947','749.91','10,363.32','55.45','09:54:09','09:51:01','117.73'])assert(html.includes(text),text);
 assert(html.includes('statement-reconciliation-2026-12-06.json'));assert(!html.includes('FZ000'));assert(!html.includes('02310'));
 assert(!html.includes('逐笔待补，不补造标记'));
}
console.log('PASS: 25 source rows / 16 current trades, 4 closed rounds, complete cash chain, 16 real markers and current reflection/risk boundaries.');
