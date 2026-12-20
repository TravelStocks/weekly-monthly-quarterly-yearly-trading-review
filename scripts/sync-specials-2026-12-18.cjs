// Increment the existing curated archives. The historical import ends Nov 4.
// 12/11 sales replace summaries, and 12/18 is a snapshot, never a pair of inferred fills.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const week='2026-12-14_2026-12-18', src=week+'/index.html', input=week+'/data/input.json'
const snapPath=week+'/data/summary.json', qPath='monthly-quarterly-trading-review/2026-q4/data/summary.json'
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8').replace(/^\uFEFF/,''))
const L='large-loss-review/',P='large-profit-review/',M='mode-audit/'
const loss=read(L+'data.json'),gain=read(P+'data.json'),cal=read(L+'calendar-data.json'),audit=read(M+'data.json')
const LA=read(L+'annotations.json'),PA=read(P+'annotations.json'),MA=read(M+'annotations.json'),CA=read(L+'calendar-annotations.json')
const summary=read(snapPath), q=read(qPath), daily=read(week+'/data/daily-review.json'), lessons=read(week+'/data/core-lessons.json')
const lossReview=summary.reflection.lossReview
const exitSignal = {
  '000158': '12/11 拓维跌停已是预警，周一不接回就能保住离场权。',
  '600797': '课件显示三只同伴封单归零；09:35 前网新已开板，常山也在下杀。'
}
const snap=summary.fridaySnapshot,end=snap.date,through=summary.verifiedFillsThrough,cut='2026-12-11'
const link=id=>src+'#'+id, roundKey=t=>t.code+'|'+t.start
const unique=a=>[...new Set(a)]
const pick=(obj,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,obj[k]]))
const sum=(a,fn)=>a.reduce((n,t)=>n+fn(t),0)
const cents=n=>Math.round(n*100)
const weekOf=(range,id)=>range+'/index.html#'+id
const qty=a=>sum(a,t=>t.qty)
const date='2026-12-19'
assert.ok([cut,end].includes(audit.snapshotThrough)&&[cut,end].includes(cal.end),'Use the curated Dec 11 or Dec 18 archives')
assert.equal(q.last.date,end)
assert.equal(q.ts.length,125)
const times=read(input).carryOnly.filter(t=>t.date===cut).concat(read(input).trades)
assert.equal(times.length,13)
const recent=q.ts.filter(t=>t.date>=cut)
assert.deepEqual(times.map(t=>[t.code,t.date,t.time,t.qty,cents(t.net)]),recent.map(t=>[t.code,t.date,t.time,t.qty,t.net]))
const clean=recent.map((t,i)=>({
  date:t.date,time:t.time,code:t.code,name:t.name,side:t.buy?'buy':'sell',qty:t.qty,
  sources:[input],id:'fill-'+String(787+i).padStart(4,'0'),gross:t.amount/100,netAbs:Math.abs(t.net)/100,price:t.price
}))
const sales=clean.filter(t=>t.date===cut)
const round=(code,start)=>audit.rounds.find(r=>r.code===code&&r.start===start)
const byId=(a,id)=>a.records.find(r=>r.id===id)
const quote=(text,id)=>({text,source:link(id)})
const lossCases=[
  {code:'000158',start:'2026-12-14',end:'2026-12-15',anchor:'changshan',category:'exit',
   evidence:'原计划依赖先冲高，开盘直接转弱时没有对应动作。',
   summary:'12/11 卖清后，14 日两笔重买 200 股，含费成本 4,860 元。当天收盘浮盈 176 元，次日平开转弱，09:40:53 在 22.66 元卖清，净亏 335.27 元。前一轮赚 394.11 元，两轮合计只剩 58.84 元。本人二次反思：核心掉队时就该取消尾段做 T 的预案，周一原本可以不接回。'},
  {code:'600797',start:'2026-12-15',end:'2026-12-16',anchor:'zheda',category:'cycle',
   evidence:'入场问题是把退潮关联分支当成独立机会',
   summary:'12/15 09:38:30 以 9.78 元买入 100 股，比常山退出早 2 分 23 秒。次日 09:49:34 在 8.29 元退出，净亏 159.43 元。本人二次反思：DeepSeek 分支仍受华为算力退潮牵连，应剔除这次入场，卖点另核。18 日截图的 200 股另列，不冲抵前一轮。'}
]
for(const c of lossCases){
  const {code,start,end,category,evidence,anchor}=c
  const ts=clean.filter(t=>t.code===code&&t.date>=start&&t.date<=end)
  const cost=sum(ts.filter(t=>t.side==='buy'),t=>cents(t.netAbs)),pnl=sum(ts.filter(t=>t.side==='sell'),t=>cents(t.netAbs))-cost
  assert.ok(pnl*100 < -2*cost)
  const id=code+'-'+end+'-closed'
  LA[id]={assessment:'本人二次反思整理',summary:c.summary,errors:[{category,evidence}],quotes:[quote(evidence,anchor),quote(lessons[code==='000158'?1:2].evidence,'core-lessons'),quote(lossReview[code],summary.reflection.anchor)]}
  LA[id].summary += ' 第二波回看：' + exitSignal[code]
  const r={code,name:ts[0].name,start,end,cost:cost/100,pnl:pnl/100,status:'closed',basis:'逐笔发生金额含费闭环',rate:100*pnl/cost,id,instrument:'stock',
    sources:[link(anchor),link('core-lessons'),link(summary.reflection.anchor),link('exit-clock'),link('auction-replay'),input],...LA[id]}
  if(byId(loss,id))Object.assign(byId(loss,id),r)
  else loss.records.push(r)
}
const priceNote='10/15 两笔买费合计 10 元。按已知费用计亏 135 元，10/19 卖出费用未提供。'
const jy=byId(loss,'002242-2026-10-19-closed')
Object.assign(jy,{cost:3469,pnl:-135,rate:-13500/3469,basis:'含买费，卖费待补',summary:'九阳二波尚未突破前高就抢先买入，10/19 卖出 200 股。价差亏损 125 元。'+priceNote})
LA[jy.id].summary=jy.summary
const cs=byId(gain,'000158-2026-12-11-closed')
cs.basis='次周交割补齐卖出，逐笔含费闭环'
cs.sources=unique([...cs.sources,input,link('changshan')])
cs.summary='12/07 至 10 日累计买入 300 股，含费成本 7,373 元。11 日 09:38:52 在 25.92 元卖清，净收 7,767.11 元，盈利 394.11 元。本人认定是主线龙头，也反思只加不减、冲高卖早。'
cs.caveat='成交时间和净额已补核。14 日重开另算一轮，随后亏 335.27 元。两轮合计 +58.84 元。'
cs.quotes=cs.quotes.map(t=>t.text.includes('只知道当日合计')?{...t,text:'我认定的主线龙头。周四两次各加 100 股，只买没卖，没做成 T。'}:t)
PA[cs.id]=pick(cs,'assessment summary caveat factors quotes')
const sunrise=byId(gain,'603366-2026-11-24-closed')
const caution='11/23 交割为 10:40:46、9.43 元，10:45 五分钟线的区间为 9.74 至 9.89 元。金额沿用交割，时价冲突待核。'
if(!sunrise.caveat?.includes(caution))sunrise.caveat=(sunrise.caveat||'')+caution
PA[sunrise.id]=pick(sunrise,'assessment summary caveat factors quotes')
const marked=snap.rows.map(t=>({code:t.code,name:t.name,qty:t.qty,displayedPnl:t.displayedPnl,close:t.close}))
gain.snapshot={date:end,source:link('friday'),rows:marked,note:'周五仅核到收盘截图。首开余 0 股，缺卖出逐笔。浙大持仓 200 股，缺新一轮买入逐笔。两项单列，不计入已核盈利轮次或有效做法。'}
// Add later, explicitly documented reflections without inferring success from returns.
const chang=byId(loss,'605018-2026-11-27-closed')
const followSource=weekOf('2026-11-23_2026-11-27','core-lessons')
const follow='长华已由本人确认是计划外被动跟风随手单'
if(!chang.quotes.some(x=>x.text===follow))chang.quotes.push({source:followSource,text:follow})
chang.sources=unique([...chang.sources,followSource])
chang.assessment='本人已确认计划外跟风'
chang.errors=[{category:'mode',evidence:follow}]
LA[chang.id]=pick(chang,'assessment summary errors quotes')
const kelai=byId(gain,'603960-2026-11-30-closed')
const xy=byId(gain,'000678-2026-10-29-closed')
for(const [r,source,text,comment,limit] of [
  [xy,weekOf('2026-10-26_2026-10-30','opportunity-xiangyang'),'10/29实际09:50:11卖600股@19.37，等于17.61前收的当日涨停价。','四板首仓 300 股，五板再买 300 股。六板 09:50:11 卖清 600 股，含费赚 1,510.19 元。只认可首轮兑现。','10:03:59 同价买回是新仓，次日亏 86.78 元。两轮合计 +1,423.41 元，不能用首轮利润证明再入合理。'],
  [kelai,weekOf('2026-11-30_2026-12-04','kelai-case-review'),'本人评价本轮克来机电是经典的建仓、加仓、清仓出局案例','11/26 先买 100 股，27 日三次各加 100 股，30 日 11:24、11:29 分两笔兑现。六笔闭环净赚 1,085.00 元。本人认可退出节奏。','回流后的分批兑现有记录，盘口信号是否早于每次加仓仍需核对。12 月老龙反抽另计。']
]){
  Object.assign(r,{summary:comment,assessment:'有据可循',caveat:limit,factors:[{category:'exit',evidence:text}]})
  if(!r.quotes.some(q=>q.text===text))r.quotes.push({source,text})
  r.sources=unique([...r.sources,source])
  PA[r.id]=pick(r,'assessment summary caveat factors quotes')
}
for(const a of [loss,gain]){
  a.updated=date;a.reflectionUpdated=end
  if(!a.audit.scannedPages.some(t=>t.source===src))a.audit.scannedPages.push({source:src,kind:'周报逐笔及前周两笔卖出补核，周五只核收盘快照'})
  Object.assign(a.audit,{uniqueTrades:549+clean.length,tradesThrough:through,snapshotThrough:end})
}
// Preserve the 720 sanitized statement rows. Attach only fields backed by weekly evidence.
audit.rounds=audit.rounds.filter(r=>r.start<'2026-12-14')
const historic=audit.rounds.flatMap(r=>r.fills).filter(t=>t.date>='2026-10-08'&&t.date<cut)
for(const t of q.ts.filter(t=>t.date<cut)){
  const i=historic.findIndex(f=>f.code===t.code&&f.date===t.date&&f.qty===t.qty&&f.side===(t.buy?'buy':'sell')&&
    (f.time===t.time||(t.code==='000530'&&t.date==='2026-10-23'&&f.time==='13:52:01')))
  assert.ok(i>=0,t.code+' '+t.date)
  const f=historic.splice(i,1)[0]
  if(f.time!==t.time){f.originalTime=f.time;f.time=t.time}
  if(f.gross==null||t.net!=null&&f.netAbs==null){
    Object.assign(f,{price:t.price,gross:t.amount/100,netAbs:t.net==null?null:Math.abs(t.net)/100})
    f.sources=unique([...f.sources,qPath])
  }
  assert.equal(cents(f.gross),t.amount)
}
assert.equal(historic.length,0)
function facts(r){
  const buys=r.fills.filter(t=>t.side==='buy'),sells=r.fills.filter(t=>t.side==='sell')
  Object.assign(r,{fillCount:r.fills.length,buyCount:buys.length,sellCount:sells.length,
    tradeFacts:{buyFills:buys.length,sellFills:sells.length,bought:qty(buys),sold:qty(sells),firstBuy:buys[0]||null,lastSell:sells.at(-1)||null}})
}
function annotate(r,changes){
  MA[roundKey(r)]={...MA[roundKey(r)],...changes}
  Object.assign(r,MA[roundKey(r)])
}
for(const r of audit.rounds.filter(r=>r.start>='2026-10-08'&&r.start<='2026-10-23')){
  facts(r)
  if(r.fills.some(f=>f.sources.includes(qPath)))r.sources=unique([...r.sources,qPath])
  if(r.code==='002242'&&r.start==='2026-10-15'){
    Object.assign(r,{cost:jy.cost,pnl:jy.pnl,rate:jy.rate,pnlBasis:jy.basis})
    annotate(r,{analysis:jy.summary})
  }
  if(r.code==='000530')annotate(r,{entry:'10/23 委托记录 13:52:01，后周交割成交时间 13:52:10，按成交时间展示。本人归为模式外。'})
}
const sun=round('603366','2026-11-23')
annotate(sun,{entry:caution})
const old=round('603960','2026-12-08')
annotate(old,{analysis:'原审计按主线仍在时参与老龙反抽，归入模式外。本人补充了机器人新消息和观察老龙企稳的理由。买前要看企稳低点、平台、前高和主动带动性，亏损本身不足以判错。',evidence:[{quote:'新预期出现，先把老龙找出来。',source:'2026-12-07_2026-12-11/index.html#lessons'}]})
for(const t of sales){
  const r=round(t.code,t.code==='000158'?'2026-12-07':'2026-12-08')
  r.fills=r.fills.filter(x=>x.date<cut).concat(t)
  facts(r)
  assert.equal(r.tradeFacts.bought,r.tradeFacts.sold)
  assert.equal(cents(r.pnl),cents(t.netAbs)-cents(r.cost))
  r.status='closed';delete r.saleSummary
  r.sources=unique([...r.sources,input])
  r.pnlBasis=cs.basis
  r.rate=r.pnl/r.cost*100
  const changes={exit:`12/11 ${t.time} 在 ${t.price.toFixed(2)} 元卖清 ${t.qty} 股，净收 ${t.netAbs.toFixed(2)} 元。次周交割已补核。`}
  if(t.code==='000158'){
    changes.analysis=cs.summary
    changes.evidence=[{source:'2026-12-07_2026-12-11/index.html#lessons',quote:'我认定的主线龙头。周四两次各加 100 股，只买没卖，没做成 T。'}]
    r.priorAssessment=[{summary:cs.summary,assessment:cs.assessment,tags:[]}]
  }
  annotate(r,changes)
}
const newCases=[
  ['000158','2026-12-14','changshan','pending','deviation','原计划依赖先冲高，开盘直接转弱时没有对应动作。',lossCases[0].summary,'09:30:02 与 13:15:56 各买 100 股，上一轮已经清仓。','原预案没有覆盖平开后直接转弱。15 日 09:40:53 卖清。','周一常山和西安合计占收盘权益 91.07%。'],
  ['000721','2026-12-14','xian','pending','supported','分歧时买入最高板，隔日按修复方向分批卖出。','西安六板换手后参与。次日按修复预期分批退出，毛差 112 元，扣费税 22.56 元。已见退出计划，缺少买前主升二阶段的完整证据。','14:12:17 买入 500 股，不能只由最高板推定符合主模式。','次日分 200、200、100 股退出，净赚 89.44 元，约 +1.78%，未达到大赚门槛。','周一约占权益 45.5%，单独评价仓位。'],
  ['600797','2026-12-15','zheda','aux-catchup','deviation','入场问题是把退潮关联分支当成独立机会',lossCases[1].summary,'补涨追到四板，09:38:30 买入时常山尚未退出。','16 日 09:49:34 开板后卖清，后续反弹在下单时未知。','15 日收盘仅占 8.65% 左右，关联风险仍然存在。'],
  ['600376','2026-12-16','shoukai','pending','deviation','值得保留的是提前预想二次分歧，没有为做差价贸然动原仓。','周三大盘环境中等，机器人地利强。按周初起算，周三累计亏损 3.77%，不判首开为触线后新增。周四加仓早于最终回封，原仓贡献 832 元，新增仅 12.98 元。','周三 09:50:10 预挂成交 2,600 股。周四 09:30:44 买 600 股，早于 10:26 回封。','18 日截图余 0 股。实际卖价、时间、费用和是否有额外交易待核。','收盘仓位从 78.75% 增至 98.73%。原仓持有和新增风险分开判断。'],
  ['600797',end,'friday','pending','pending',null,'16 日原轮已清。18 日收盘截图显示新的 200 股，单列持仓。没有重建买单，不推断是否按计划换仓。','12/18 仅为首次观察日期，实际入场时点、成交价和费用未知。','期末尚有 200 股，收盘 8.59 元。','市值 1,718 元，占期末权益 13.84%。']
]
for(const [code,start,anchor,mode,verdict,evidence,analysis,entry,exit,size] of newCases){
  const snapOnly=start===end, missing=snapOnly||code==='600376'
  const fills=clean.filter(t=>t.code===code&&t.date>=start&&t.date>cut)
  const ref=marked.find(t=>t.code===code)
  const cost=cents(sum(fills.filter(t=>t.side==='buy'),t=>t.netAbs))
  const pnl=cents(sum(fills.filter(t=>t.side==='sell'),t=>t.netAbs))-cost
  const status=snapOnly?'snapshot-only':missing?'closed-missing-fills':'closed'
  const r={id:code+'-'+start+'-'+(snapOnly?'snapshot':fills[0].time.replaceAll(':','')),code,name:fills[0]?.name||ref.name,start,end:snapOnly?null:missing?end:fills.at(-1).date,
    remaining:snapOnly?ref.qty:0,fills,status,instrument:'stock',carryIn:false,sources:[link(anchor),link('core-lessons'),...(snapOnly?[]:[input]),snapPath],cost:cost?cost/100:null,pnl:missing?null:pnl/100,rate:missing?null:pnl*100/cost,
    pnlBasis:missing?'12/18 截图显示 +'+ref.displayedPnl.toFixed(2)+' 元。只列显示值，未计为含费闭环。':'按逐笔发生金额核对的含费闭环',
    priorAssessment:[],quotes:[]}
  if(missing)r.snapshot={date:end,...ref}
  if(!missing)assert.equal(pnl,q.trades.find(t=>t.code===code&&t.start===start).pnl)
  annotate(r,{mode,verdict,analysis,entry,exit,size,evidenceLevel:snapOnly?'仅期末截图':'当周交割与本人复盘',evidence:evidence?[{source:link(anchor),quote:evidence}]:[]})
  facts(r)
  audit.rounds.push(r)
}
for(const r of [chang,kelai,xy,jy,...loss.records.filter(r=>r.start>='2026-12-14')]){
  const tr=round(r.code,r.start)
  tr.priorAssessment=[{summary:r.summary,assessment:r.assessment,tags:r.factors||r.errors}]
  tr.sources=unique([...tr.sources,...r.sources])
}
const throughRows=audit.rounds.flatMap(r=>r.fills).filter(t=>t.date>=audit.start)
const stocks=audit.rounds.filter(r=>r.instrument==='stock')
const tally=(list,k)=>list.reduce((a,r)=>{a[r[k]]=(a[r[k]]||0)+1;return a},{})
const count=a=>new Set(a).size
const dec=stocks.filter(r=>r.start>='2026-12-01')
const decFills=stocks.flatMap(r=>r.fills).filter(t=>t.date>='2026-12-01')
const buys=decFills.filter(t=>t.side==='buy')
const perDay=unique(buys.map(t=>t.date)).map(d=>count(buys.filter(t=>t.date===d).map(t=>t.code)))
const main=dec.filter(r=>r.mode.startsWith('main-')).length
Object.assign(audit.phases.at(-1),{label:'12月（至12/18）',end,rounds:dec.length,fills:decFills.length,uniqueStocks:count(dec.map(r=>r.code)),buyDays:perDay.length,
  avgBuyStocks:sum(perDay,n=>n)/perDay.length,maxBuyStocks:Math.max(...perDay),modes:tally(dec,'mode'),decisions:tally(dec,'verdict'),documentedMain:main,documentedMainPct:main/dec.length*100,unresolved:dec.filter(r=>r.mode==='pending').length})
audit.counts={fills:throughRows.length,rounds:audit.rounds.length,stockRounds:stocks.length,carryIn:stocks.filter(r=>r.carryIn).length,etfRounds:audit.rounds.length-stocks.length,fillStocks:count(throughRows.map(t=>t.code))}
Object.assign(audit,{updated:date,verifiedFillsThrough:through,snapshotThrough:end,scope:'4/20 起核对逐笔至 12/17，账户快照至 12/18。12/11 两笔卖出已补核。首开缺退出逐笔，浙大新增持仓只按快照列示。'})
audit.audit.supplementalFillCount=throughRows.filter(t=>t.date>'2026-11-04').length
audit.audit.missing=['12/18 首开由 3,200 股至零，浙大期末 200 股。两轮缺周五逐笔，不推算成交。','12/18 券商当日盈亏高于权益变化 15.49 元。周权益变化与个股分项相差 0.73 元。','12/11 卖单已核实，券商日盈亏与权益变动仍差 15.43 元。','11/27 市值差 12 元，11/30 空仓衔接。10/19 至 23 日余差 53.62 元不分摊。',caution,'早期部分盘前计划和盘口不全，无法完整核验。']
const c=audit.conclusions,v=tally(stocks,'verdict')
c.headline='先核账户风险，再把选股、持有和加仓分开评价'
c.summary='12 月截至 18 日共 '+dec.length+' 轮个股，含 1 轮仅见持仓快照。常山卖清再入回吐 335.27 元。浙大与常山同时承担关联风险。首开原仓持有有依据，未见触及周亏 5% 线。预挂与回封前的加仓仍需分开核对。'
c.methodology[0]=audit.scope
c.methodology[1]='同票清仓重开另计。'+stocks.length+' 轮股票含 2 轮跨入，阶段分母 '+(stocks.length-2)+' 轮，含仅见持仓的浙大，按首次观察月份归档。ETF 另列 24 轮。'
c.items[0].detail=c.items[0].detail.split(' 12月新增')[0]+' 12月新增 '+dec.length+' 轮，'+audit.phases.at(-1).unresolved+' 轮意图待核。题材角色不能单独证明主模式成立。'
c.items[4].detail=c.items[4].detail.split('131轮股票中')[0].split('本期个股共')[0]+'本期个股共 '+stocks.length+' 轮，'+v.deviation+' 轮有明确执行偏离，'+v.supported+' 轮有局部过程依据，'+v.pending+' 轮待补证。西安分批退出有依据，首开盈利也要核查新增风险。'
c.items[4].roundKeys=unique([...c.items[4].roundKeys,'000721|2026-12-14','600376|2026-12-16'])
c.items[2].roundKeys=unique([...c.items[2].roundKeys,'000158|2026-12-14','600797|2026-12-15'])

// The calendar is shared by both sites. Daily return is independent of round-trip return.
const byDay=d=>cal.days.find(t=>t.date===d)
const groups=a=>{
  const grouped=new Map()
  for(const t of a){
    const k=t.code+t.side
    if(!grouped.has(k))grouped.set(k,{...pick(t,'code name side'),qty:0,count:0,sourceRows:[]})
    const g=grouped.get(k)
    g.qty+=t.qty;g.count++
  }
  return [...grouped.values()]
}
const fix=byDay('2026-10-23')
Object.assign(fix.income,{rate:-87.11/10500.86*100,amount:-87.11,source:'monthly-quarterly-trading-review/2026-10/index.html#basis',kind:'estimated',
  basis:'费用前 −13 元，按次周期初权益衔接全周差额 −74.11 元。不能全部归为当天交易亏损'})
Object.assign(fix,{closingEquity:10413.75,closingPositionPct:q.series.find(t=>t.date===fix.date).pos})
const friday=byDay(cut)
Object.assign(friday,{trades:groups(sales),tradeCount:2,summaryOnly:false,summary:'次周交割已补核。拓维信息 09:34:54 卖 100 股，常山北明 09:38:52 卖 300 股，收盘空仓。'})
const dayNotes=[
  '常山卖清后再入，西安六板换手参与。两只收盘总仓位超过九成。常山尚有浮盈，不计入已实现盈利。',
  '常山直落时缺退出方案，浙大买入又早于常山退出。西安三笔兑现。二次反思：核心掉队就撤掉做 T 的预案，关联支线仍有同一风险。两轮完整亏损不能相加当作当日损失。',
  '浙大 09:49:34 卖清，36 秒后首开预挂成交。周三按大盘环境评为中等天时。周一利润抵亏后累计亏损 3.77%，未达 5%，预挂仍须对照原计划。',
  '首开原仓 2,600 股贡献 832.00 元，新增 600 股贡献 12.98 元。保留原仓和回封前加仓是两个决定。',
  '收盘截图显示首开股份余 0 股、盈亏 +1,865.68 元，浙大网新持仓 200 股、盈亏 +76.98 元。截图盈亏跨持有期，不能相加作为当日收益。'
]
for(const [d,code,name,source,note,items] of [
  ['2026-12-03','002197','证通电子',weekOf('2026-11-30_2026-12-04','execution-review'),'证通早盘从 200 股加到 1,000 股。09:54 已完成最后一次买入，10:40 才观察到周回撤超过 5%。只记买点与仓位问题，不追判触线后继续加仓。',[['entry','核心早盘分歧买点不好'],['size','非龙头核心仓位过重']]],
  ['2026-12-09','600839','四川长虹',weekOf('2026-12-07_2026-12-11','day-9'),'本人反思长虹只有低位横盘，尚未形成回拉。拓维冲高时却继续等，原有浮盈逐步回吐。',[['entry','我又把长虹低位横盘当成承接，没等回拉确认就买。']]]
]){
  const errors=items.map(([category,evidence])=>({category,evidence,source,scope:'当日操作',stocks:[{name,code}]}))
  if(d==='2026-12-09')errors.push({category:'exit',scope:'持仓延续',stocks:[{name:'拓维信息',code:'002261'}],evidence:'拓维早盘冲高，我没高抛',source})
  CA[d]={summary:note,assessment:'本人周报反思',errors}
  Object.assign(byDay(d),CA[d])
}
cal.days=cal.days.filter(d=>d.date<=cut)
for(const [i,x] of summary.account.days.entries()){
  const ts=clean.filter(t=>t.date===x.date),last=x.date===end
  const source=link(last?'friday':'day-'+x.date.slice(-2))
  const day={date:x.date,income:{rate:x.returnPct,amount:x.pnl,source:snapPath,kind:'estimated',
    basis:last?'收盘截图减上日收盘估值。券商当日显示 +1,118.98 元，与权益变化相差 15.49 元，未作费用推断':'按逐笔与收盘持仓重建相邻交易日权益变化'},
    trades:groups(ts),tradeCount:last?null:ts.length,summaryOnly:last,source,
    notes:last?[{text:snap.source,source}]:[{text:daily[i].voice,source},{text:daily[i].execution,source}],
    relatedEpisodes:[],summary:dayNotes[i],assessment:last?'收盘截图，逐笔待补':'本人当周反思',errors:[],closingEquity:x.equity,closingPositionPct:x.position}
  if(last)Object.assign(day,{snapshotOnly:true,snapshotRows:marked,displayedIncome:{amount:snap.displayedDayPnl,rate:snap.displayedDayPct}})
  if(x.date==='2026-12-15'){
    day.summary += ' 第二波回看：' + exitSignal['600797']
    day.notes.push(...lossCases.map(t=>quote(lossReview[t.code],summary.reflection.anchor)))
    day.errors=lossCases.map(t=>({category:t.category,scope:'当日操作',stocks:[{code:t.code,name:round(t.code,t.start).name}],evidence:t.evidence,source:link(t.anchor)}))
    day.errors.push({category:'catch_up_height',scope:'当日操作',stocks:[{code:'600797',name:'浙大网新'}],source:link('core-lessons'),evidence:'补涨三板的资格不能顺延为追四板'})
    CA[x.date]=pick(day,'summary assessment errors')
  }
  cal.days.push(day)
}
for(const d of cal.days.filter(d=>d.date>='2026-10-15')){
  d.relatedEpisodes=loss.records.filter(r=>r.start<=d.date&&r.end>=d.date).map(r=>pick(r,'id name code start end summary errors assessment'))
}
Object.assign(cal,{updated:date,reflectionUpdated:end,end,tradeCount:sum(cal.days,t=>t.tradeCount||0),
  tradeSource:'3/11 至 12/17 的脱敏交割，12/11 两笔卖出已补。12/18 仅有收盘快照，未计入成交笔数'})
cal.audit.supplementalTradeSources=unique([...cal.audit.supplementalTradeSources,input])
cal.audit.calculatedIncomeSources=unique([...cal.audit.calculatedIncomeSources,snapPath,'monthly-quarterly-trading-review/2026-10/index.html#basis'])
assert.equal(cal.tradeCount,799)
assert.equal(audit.counts.fills,577)
assert.equal(audit.counts.rounds,160)
assert.equal(audit.audit.supplementalFillCount,79)
assert.equal(loss.records.length,78)
assert.equal(gain.records.length,55)
assert.equal(count(throughRows.map(t=>t.id)),577)
const identity=t=>[t.date,t.time,t.code,t.side,t.qty,cents(t.gross),t.netAbs==null?null:cents(t.netAbs)].join('|')
assert.deepEqual(throughRows.filter(t=>t.date>='2026-10-08').map(identity).sort(),
  q.ts.map(t=>identity({...t,side:t.buy?'buy':'sell',gross:t.amount/100,netAbs:t.net===null?null:Math.abs(t.net)/100})).sort())
for(const d of q.series){
  const b=byDay(d.date)
  assert.equal(cents(b.income.amount),d.change,d.date)
  assert.equal(b.tradeCount??0,d.n,d.date)
}
for(const r of audit.rounds.filter(r=>r.start>='2026-12-01'&&r.status==='closed')){
  const rows=[...loss.records,...gain.records].filter(x=>x.code===r.code&&x.start===r.start&&x.end===r.end)
  assert.equal(rows.length,Number(Math.abs(r.rate)>2))
  if(rows.length)assert.equal(rows[0].pnl,r.pnl)
  assert.equal(qty(r.fills.filter(f=>f.side==='buy')),qty(r.fills.filter(f=>f.side==='sell')))
}
const archiveText=fs.readFileSync(path.join(root,src),'utf8').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
for(const t of lossCases)assert.ok(archiveText.includes(t.evidence),t.evidence)
for(const t of newCases)if(t[5])assert.ok(archiveText.includes(t[5]),t[5])
for(const t of [chang,kelai,xy]){
  const e=(t.errors||t.factors)[0]
  const ref=t.quotes.find(a=>a.text===e.evidence)
  assert.ok(fs.readFileSync(path.join(root,ref.source.split('#')[0]),'utf8').includes(e.evidence),t.name)
}
for(const d of cal.days.filter(d=>d.date>='2026-12-01'))for(const e of d.errors){
  const html=fs.readFileSync(path.join(root,e.source.split('#')[0]),'utf8')
  assert.ok(html.includes(e.evidence),e.evidence)
}
const outputs={
  [L+'data.json']:loss,[P+'data.json']:gain,[M+'data.json']:audit,[L+'calendar-data.json']:cal,
  [L+'annotations.json']:LA,[P+'annotations.json']:PA,[M+'annotations.json']:MA,[L+'calendar-annotations.json']:CA,
  [M+'conclusions.json']:c
}
for(const [file,obj] of Object.entries(outputs)){
  const s=JSON.stringify(obj,null,2)+'\n'
  if(process.argv.includes('--check'))assert.ok(fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n')===s,'Out of sync: '+file)
  else fs.writeFileSync(path.join(root,file),s)
}
console.log(audit.counts,audit.phases.at(-1),v)
console.log('Loss',loss.records.length,'profit',gain.records.length,'calendar',cal.tradeCount)
