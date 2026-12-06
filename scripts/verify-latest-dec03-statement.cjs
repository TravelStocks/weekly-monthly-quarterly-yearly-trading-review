const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'../2026-11-30_2026-12-04/data');
const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));
const old=read('input.json'),audit=read('statement-reconciliation-2026-12-06.json'),summary=read('summary.json');
const cents=n=>Math.round(n*100),sum=(rows,key)=>rows.reduce((n,r)=>n+cents(r[key]),0)/100;
const trades=old.coverage.statementComplete?old.trades:[...old.trades,...audit.newTrades];
assert.equal(trades.length,16);
assert.equal(new Set(trades.map(t=>[t.date,t.time,t.code,t.side].join('|'))).size,16);
let cash=cents(old.opening.cash),holdings=Object.fromEntries(old.opening.holdings.map(h=>[h.code,h.qty]));
for(const t of trades){
 assert.equal(cents(t.qty*t.price),cents(t.amount));
 cash+=cents(t.net);assert.equal(cash,cents(t.cash??t.cashDerived),t.date+' '+t.time);
 holdings[t.code]=(holdings[t.code]||0)+(t.side==='买入'?t.qty:-t.qty);
 assert(holdings[t.code]>=0);
}
assert.equal(cash,24332);assert.deepEqual(Object.entries(holdings).filter(([,qty])=>qty),[['002197',1000]]);
assert.equal(sum(audit.newTrades,'net'),audit.reconciled.newTradeNetCash);
const z=trades.filter(t=>t.code==='002197');assert.equal(z.length,7);
assert.equal(-sum(z,'net'),9947);assert.equal(sum(z,'amount'),9912);
assert.equal(9730+sum(z,'net'),-217);assert.equal(10120+sum(z,'net'),173);
const etf=trades.filter(t=>t.code==='588170'&&t.date>='2026-12-01');assert.equal(sum(etf,'net'),1.7);
const zj=trades.filter(t=>t.code==='000889');assert.equal(sum(zj,'net'),-76.47);
assert.equal(sum(trades,'commission'),80);assert.equal(sum(trades,'stampTax'),5.3);
const fees=trades.reduce((n,t)=>n+(t.side==='买入'?-cents(t.net)-cents(t.amount):cents(t.amount)-cents(t.net)),0)/100;
assert.equal(fees,85.39);
const wed=summary.partialAccount.days.find(d=>d.date==='2026-12-02');
const close=code=>wed.positions.find(p=>p.code===code).close;
const breakdown={
 zhengtongOvernight200:cents(200*(9.73-close('002197')))/100,
 zhengtongNew800IncludingFees:(cents(800*9.73)+cents(sum(audit.newTrades.filter(t=>t.code==='002197'),'net')))/100,
 etfVsPreviousCloseIncludingFees:(cents(3016)-cents(3800*close('588170')))/100,
 zhongjiaVsPreviousCloseIncludingFees:(cents(942.53)-cents(200*close('000889')))/100
};
assert.deepEqual(breakdown,audit.reconciled.thursdayDayBreakdown);
assert.equal(Object.values(breakdown).reduce((n,v)=>n+cents(v),0)/100,-482.27);
assert.equal(cents(1133.4+1.7-76.47),cents(audit.reconciled.allClosedRoundsPnl));
assert.equal(cents(663.68+1.7-76.47),cents(audit.reconciled.thisWeekClosedContribution));
assert.equal(cents(audit.reconciled.thisWeekClosedContribution+173-12),74991);
assert.equal(summary.friday.equity,audit.reconciled.endingEquity);
assert.equal(summary.friday.weekPnl,audit.reconciled.weeklyPnl);
console.log(JSON.stringify({status:'PASS',weeklyTrades:trades.length,endingCash:cash/100,holdings,fees,breakdown,weeklyPnl:audit.reconciled.weeklyPnl},null,2));
