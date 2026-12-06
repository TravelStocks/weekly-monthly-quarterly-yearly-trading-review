const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=path.resolve(__dirname,'../2026-11-30_2026-12-04/data'),read=f=>JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
const input=read('input.json'),friday=read('friday-2026-12-04.json'),codes=['603960','588170','002197','000889'];
assert(input.coverage.statementComplete&&input.externalFlows.amount===0&&friday.noTradesConfirmed&&friday.noExternalFlowsConfirmed);
const sources=codes.map(c=>`${c}-5m.json`),quotes=Object.fromEntries(codes.map((c,n)=>[c,read(sources[n])]));
const quoteCheck=read('nav-quote-check-2026-12-06.json');
for(const p of quoteCheck.points)assert.equal(quotes['002197'].bars.find(b=>b.day===p.day)?.close,p.close);
const times=quotes['002197'].bars.map(b=>b.day).concat(friday.bars.map(b=>b.day));
assert.equal(times.length,240);assert.deepEqual(times,[...times].sort());
const byCode=Object.fromEntries(codes.map(c=>[c,new Map(quotes[c].bars.map(b=>[b.day,b.close]))]));
for(const b of friday.bars)byCode['002197'].set(b.day,b.close);
const cents=n=>Math.round(n*100),trades=input.trades;
assert.deepEqual(trades.map(t=>t.date+' '+t.time),trades.map(t=>t.date+' '+t.time).sort());
let cash=cents(input.opening.cash),index=0,peak=cents(input.opening.equity),peakTime=input.opening.date+' close';
const holdings=Object.fromEntries(input.opening.holdings.map(h=>[h.code,h.qty])),samples=[];
for(const time of times){
 while(index<trades.length&&trades[index].date+' '+trades[index].time<=time){const t=trades[index++];cash+=cents(t.net);holdings[t.code]=(holdings[t.code]||0)+(t.side==='买入'?t.qty:-t.qty);assert(holdings[t.code]>=0);}
 const positions=Object.entries(holdings).filter(([,qty])=>qty).map(([code,qty])=>{const price=byCode[code].get(time);assert(Number.isFinite(price),`${code} ${time}`);return {code,qty,price,marketValue:cents(qty*price)/100};});
 const equity=cash+positions.reduce((n,h)=>n+cents(h.marketValue),0);if(equity>peak){peak=equity;peakTime=time;}
 samples.push({time,cash:cash/100,positions,equity:equity/100,unitNav:equity/cents(input.opening.equity),sampledPeak:peak/100,sampledPeakTime:peakTime,drawdownPct:(1-equity/peak)*100});
}
assert.equal(index,16);assert.equal(samples.at(-1).equity,10363.32);
const first=samples.find(s=>s.drawdownPct>=5),max=samples.reduce((a,b)=>a.drawdownPct>b.drawdownPct?a:b);
assert.equal(first.time,'2026-12-03 10:40:00');assert.equal(first.equity,10153.32);assert.equal(first.sampledPeak,10743.32);
const out={status:'threshold-observed-in-five-minute-valuations',sourceType:'完整交割与已归档真实五分钟收盘价重建，不是券商净值截图',
 methodology:'周初权益为单位净值1，按发生额逐笔扣费并更新现金与数量；本人确认全周无额外资金流。各五分钟时点用各持仓同一时点收盘价估值，不拼接不同股票各自高低价、不插值。周初权益计入高点。',
 sourceFiles:['input.json',...sources,'friday-2026-12-04.json','nav-quote-check-2026-12-06.json'].map(file=>({file,sha256:crypto.createHash('sha256').update(JSON.stringify(read(file))).digest('hex')})),
 quoteRecheck:quoteCheck,
 marketSources:codes.map(c=>({code:c,url:quotes[c].source,retrievedAt:quotes[c].retrievedAt})),
 sampleCount:samples.length,firstObservedAtOrAbove5:first,maximumObservedDrawdown:max,
 boundary:'已知采样点已足以证明按本次估值口径存在至少5%的高点回撤；五分钟非逐笔净值，实际首次触线可能更早，真实最高净值与最大回撤仍不能据此精确确定。不能把10:40写成实际首次触线时刻。',
 tradeTiming:'本周最后一笔为12/03 09:54:09，早于首个观察到触线的五分钟采样点；不据此认定触线后加仓，也不能证明此前盘中从未触线。持有存量不自动等同新开仓。',
 closeOnly:{from:'2026-12-02 close',fromEquity:10455.59,to:'2026-12-03 close',toEquity:9973.32,drawdownPct:(1-9973.32/10455.59)*100,note:'仅相邻收盘变化，不是盘中高点回撤'},samples};
fs.writeFileSync(path.join(dir,'nav-five-minute-review-2026-12-06.json'),JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify({sampleCount:out.sampleCount,first,max},null,2));
