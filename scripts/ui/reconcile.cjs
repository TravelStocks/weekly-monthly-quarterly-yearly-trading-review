const assert=require('node:assert/strict');
const cents=x=>Math.round(x*100);
const amount=x=>cents(x)/100;
const side=t=>t.side==='买'?'buy':'sell';

// Dec 21-25 also supplies the three missing Dec 18 executions and a repeated Dec 17 buy.
module.exports=function reconcile({audit,calendar,week,ledger,latest,json,doc}){
  const dir='2026-12-21_2026-12-25',file=dir+'/index.html';
  if(week.dir>dir){
    const sections=['large-loss-review','large-profit-review'];
    const analysis=Object.fromEntries(sections.map(s=>[s,json(s+'/data.json')]));
    for(const s of sections)assert.equal(analysis[s].audit.snapshotThrough,week.date,s+' needs reconciliation');
    return {analysis,rounds:[]};
  }
  const input=json(dir+'/data/input.json'),w=json(dir+'/data/summary.json');
  const $=doc(file);
  const cutoff='2026-12-18',end=w.week[1];
  const rows=input.rows.map(row=>Object.fromEntries(row.map((v,i)=>[input.fields[i],v])));
  assert.equal(week.dir,dir);
  assert.equal(input.opening.equity,w.startEquity);
  assert.equal(w.externalFlows,0);
  assert.equal(w.rounds.reduce((v,r)=>v+cents(r.weekPnl),0),cents(w.accountProfit));
  const previous=json('2026-12-14_2026-12-18/data/summary.json');
  const initial=previous.account.days.find(d=>d.date===cutoff);
  const closing=rows.filter(t=>t.date===cutoff);
  assert.equal(closing.length,3);
  assert.equal(cents(initial.cash),cents(input.opening.cash));
  const expectedCash=cents(previous.account.days.at(-2).cash)+closing.reduce((v,t)=>v+cents(t.net),0);
  assert.equal(cents(input.opening.cash)-expectedCash,73,'Unreconciled previous-week cash, excluded from P&L');
  const cost=10328.10;
  const first={name:'首开股份',code:'600376',start:'2026-12-16',end:cutoff,cost,
    roundPnl:amount(closing.filter(t=>t.code==='600376').reduce((v,t)=>v+t.net,0)-cost)};
  assert.equal(first.roundPnl,1865.68);
  const rounds=[first,...w.rounds.map(r=>{
    const trades=rows.filter(t=>t.code===r.code&&t.date>=(r.code==='600797'?cutoff:w.week[0]));
    assert.equal(trades.reduce((v,t)=>v+cents(t.net),0),cents(r.roundPnl));
    assert.equal(cents(r.roundPnl)-cents(r.carriedPnl),cents(r.weekPnl));
    return {...r,start:trades[0].date,end:trades.at(-1).date};
  })];
  const verified=rows.filter(t=>t.date>=cutoff);
  if(audit.snapshotThrough===cutoff){
    const original=audit.rounds.flatMap(r=>r.fills);
    const existing=original.filter(t=>t.code===first.code&&t.date>=first.start);
    assert.equal(existing.reduce((v,t)=>v+cents(t.netAbs),0),cents(first.cost));
    assert(existing.some(t=>t.date===rows[0].date&&t.time===rows[0].time&&t.qty===rows[0].qty));
    const prior=audit.rounds.filter(r=>r.code===first.code&&r.start===first.start||r.code==='600797'&&r.start===cutoff);
    audit.rounds=audit.rounds.filter(r=>!prior.includes(r));
    for(const r of rounds){
      const fills=verified.filter(t=>t.code===r.code&&t.date>=r.start&&t.date<=r.end).map(t=>({
        date:t.date,code:t.code,name:t.name,time:t.time,price:t.price,qty:t.qty,netAbs:Math.abs(t.net),
        id:`${t.date}-${t.code}-${t.time}`,gross:t.amount,side:side(t),sources:[dir+'/data/input.json']
      }));
      if(r===first)fills.unshift(...existing);
      const old=prior.find(x=>x.code===r.code&&x.start===r.start);
      const buys=fills.filter(t=>t.side==='buy'),sells=fills.filter(t=>t.side==='sell');
      const isHnd=r.code==='002583';
      const analysis=isHnd?w.reflection.synopsis:r===first?old.analysis:r.code==='600797'?'12/18 另买 200 股，12/21 两次卖清，跨周盈利 78.10 元。':'前轮已清仓，隔周重新买入首开 600 股，独立计算。';
      const id=old?.id||r.code+'-'+r.start+'-'+buys[0].time.replaceAll(':','');
      audit.rounds.push({...r,id,instrument:'stock',carryIn:false,remaining:0,mode:'pending',verdict:isHnd?'deviation':old?.verdict||'pending',evidenceLevel:isHnd?'本人二次反思':'逐笔已核',
        fills,pnl:r.roundPnl,rate:r.roundPnl/r.cost*100,pnlBasis:'含费闭环',status:'closed',sources:[file+'#trades',file+'#core-lessons',...(old?.sources||[])],
        quotes:old?.quotes||[],priorAssessment:old?.priorAssessment||[],analysis,entry:r===first?old.entry:`${r.start} ${buys[0].time} 起，${buys.length} 笔买入。`,
        exit:`${r.end} ${sells.at(-1).time} 卖清，净回款 ${amount(sells.reduce((v,t)=>v+t.netAbs,0))} 元。`,size:r===first?old.size:`买入 ${r.qty} 股。`,
        fillCount:fills.length,buyCount:buys.length,sellCount:sells.length,tradeFacts:{buyFills:buys.length,sellFills:sells.length,bought:buys.reduce((v,t)=>v+t.qty,0),sold:sells.reduce((v,t)=>v+t.qty,0),firstBuy:buys[0].date+' '+buys[0].time,lastSell:sells.at(-1).date+' '+sells.at(-1).time}});
    }
    audit.counts.fills+=verified.length;
    audit.snapshotThrough=audit.verifiedFillsThrough=end;
    const stocks=audit.rounds.filter(r=>r.instrument==='stock'),dec=stocks.filter(r=>r.start>='2026-12-01');
    const fy=stocks.flatMap(r=>r.fills).filter(t=>t.date>='2026-12-01'),buys=fy.filter(t=>t.side==='buy');
    const count=a=>new Set(a.map(t=>t.code)).size;
    const tally=(a,k)=>a.reduce((o,x)=>{o[x[k]]=(o[x[k]]||0)+1;return o;},{});
    const buying=Array.from(new Set(buys.map(t=>t.date)),date=>count(buys.filter(t=>t.date===date)));
    const modes=tally(dec,'mode'),v=tally(stocks,'verdict');
    Object.assign(audit.phases.at(-1),{label:'12月（至12/25）',end,rounds:dec.length,fills:fy.length,uniqueStocks:count(dec),buyDays:buying.length,
      avgBuyStocks:buying.reduce((s,x)=>s+x,0)/buying.length,maxBuyStocks:Math.max(...buying),modes,decisions:tally(dec,'verdict'),unresolved:modes.pending});
    Object.assign(audit.counts,{rounds:audit.rounds.length,stockRounds:stocks.length,fillStocks:count(audit.rounds.flatMap(x=>x.fills).filter(t=>t.date>=audit.start))});
    audit.updated=end;
    audit.scope='逐笔和收盘核至 12/25，12/18 首开两笔卖出和浙大一笔买入均已补。';
    audit.audit.supplementalFillCount+=verified.length;
    audit.audit.missing=audit.audit.missing.filter(x=>!x.includes('两轮缺周五逐笔'));
    const c=audit.conclusions;
    c.summary=`12 月至 25 日共 ${dec.length} 轮个股。首开首次交易与重开分列。海能达买入前题材已走弱，账户首次采样触线在成交之后。`;
    c.methodology[0]=audit.scope;
    c.methodology[1]=`清仓重开另计。${stocks.length} 轮股票含 2 轮跨入，按首次入场月份归档，ETF 另列。`;
    for(const x of c.items)x.detail=x.detail.replace('12月新增 11 轮，9 轮意图待核',`12月新增 ${dec.length} 轮，${modes.pending} 轮意图待核`).replace('136 轮，67 轮有明确执行偏离，18 轮有局部过程依据，51 轮待补证',`${stocks.length} 轮，${v.deviation} 轮有明确执行偏离，${v.supported} 轮有局部过程依据，${v.pending} 轮待补证`);
  }
  const evidence=$('#core-lessons li').has('h3:contains("海能达")').find('p:has(b:contains("本周依据"))').first().clone().children('b').remove().end().text();
  assert(evidence.includes('海能达'));
  const issue={category:'theme_support',evidence,source:file+'#core-lessons',stocks:[{name:'海能达',code:'002583'}],scope:'当日操作'};
  const days=[{date:cutoff},...w.account.days];
  const journals=$('#daily .journal article').toArray();
  const extra=[];
  let last=cents(w.startEquity),peak=Math.max(ledger.first.equity,...ledger.series.map(x=>x.equity));
  for(const [i,d] of days.entries()){
    const records=rows.filter(t=>t.date===d.date), grouped=new Map();
    for(const t of records){
      const key=t.code+side(t);
      const item=grouped.get(key)||{code:t.code,name:t.name,qty:0,count:0,side:side(t),sourceRows:[]};
      item.qty+=t.qty;item.count++;grouped.set(key,item);
    }
    const source=file+(i?'#day-'+d.date.slice(-2):'#trade-carry');
    const entry={date:d.date,trades:Array.from(grouped.values()),tradeCount:records.length,source,
      notes:[],relatedEpisodes:[],summaryOnly:false,snapshotOnly:false,errors:[],assessment:'周报核对'};
    if(i===0){
      const day=calendar.days.find(x=>x.date===cutoff);
      const point=ledger.series.find(x=>x.date===cutoff);
      entry.summary='首开股份两笔卖清，含费闭环 +1,865.68 元。浙大网新新买 200 股，收盘浮盈 +76.98 元。';
      Object.assign(day,entry);
      day.income.basis=point.note='按相邻收盘权益计算，券商当日显示多 15.49 元。三笔成交推算现金较实收少 0.73 元，未调入盈亏。';
      point.n=records.length;
      continue;
    }
    assert.equal(d.tradeCount,records.length);
    assert.equal(cents(d.equity)-last,cents(d.pnl));
    last=cents(d.equity);peak=Math.max(peak,last);
    const basis='周报逐笔现金与收盘持仓估值，按相邻交易日权益计算。';
    const note=$(journals[i-1]).find('p').first().text();
    entry.income={rate:d.dayPct,amount:d.pnl,source:dir+'/data/summary.json',basis,kind:'recorded'};
    entry.summary=note||d.holdings;
    entry.closingEquity=d.equity;entry.closingPositionPct=d.position;
    if(d.date==='2026-12-22')entry.errors=[issue];
    if(calendar.end<end)calendar.days.push(entry);
    if(ledger.last.date<d.date)extra.push({date:d.date,equity:last,change:cents(d.pnl),pos:d.position,draw:100*(1-last/peak),note:basis});
  }
  if(calendar.end<end){
    calendar.tradeCount+=verified.length;calendar.end=end;
    calendar.tradeSource='3/11 起的脱敏交割及 12/18 补单，已剔除 12/17 重复记录';
  }
  if(calendar.updated<end)calendar.updated=end;
  ledger.series.push(...extra);
  ledger.last=ledger.series.at(-1);
  latest.account.coveredThrough=w.week[1];
  const analysis={};
  for(const section of ['large-profit-review','large-loss-review']){
    const loss=section.includes('loss');
    const meta=json(section+'/data.json');
    for(const r of rounds){
      const rate=r.roundPnl/r.cost*100;
      if(loss?rate>=-2:rate<=2)continue;
      const id=`${r.code}-${r.end}-closed`;
      if(meta.records.some(row=>row.id===id))continue;
      const reason=r.code==='002583';
      const summary=reason?w.reflection.synopsis:r===first?'12/18 09:30:00、09:30:11 分两笔清仓。原仓贡献与周四加仓分开复盘。':r.code==='600797'?'上周末已计浮盈 76.98 元，周一卖清，本周新增 1.12 元。':'周一四笔买回 600 股，周二卖清。与前周盈利分属两轮。';
      const source=r===first?'2026-12-14_2026-12-18/index.html#shoukai-replay':file+'#quote-'+r.code;
      const quotes=reason?[{text:evidence,source:issue.source}]:[];
      meta.records.push({...r,id,rate,pnl:r.roundPnl,status:'closed',basis:'含费闭环',instrument:'stock',sources:[source,dir+'/data/input.json'],
        assessment:reason?'本人二次反思整理':'已核交割',summary,quotes,errors:reason?[{category:issue.category,evidence}]:[],factors:[],caveat:''});
    }
    if(meta.audit.tradesThrough<end){
      meta.audit.scannedPages.push({source:file,kind:'周报'});
      meta.audit.tradesThrough=meta.audit.snapshotThrough=end;
      meta.audit.uniqueTrades+=verified.length;
      meta.updated=end;
    }
    analysis[section]=meta;
  }
  return {analysis,rounds};
};
