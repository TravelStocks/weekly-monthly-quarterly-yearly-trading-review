// Build the Q4 case pages from the archived statement and the reviewed case notes.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const notes = require('./q4-2026/case-notes.cjs')
const root = path.resolve(__dirname, '..')
const dest = 'success-failure-trade-review'
const qr = 'monthly-quarterly-trading-review/2026-q4'
const read = p => fs.readFileSync(path.join(root,p),'utf8').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n')
const data = p => JSON.parse(read(p))
const write = (p,s) => {
  const file = path.join(root,p)
  fs.mkdirSync(path.dirname(file),{recursive:true})
  if (!fs.existsSync(file) || read(p)!==s) fs.writeFileSync(file,s)
}
const q = data(qr+'/data/summary.json')
const audit = data('mode-audit/data.json').rounds
const charts = read(qr+'/index.html')
const week = w => data(q.weeks[w].dir+'/data/summary.json')
const fri = week(9).fridaySnapshot.rows
const hd = week(5).closed.find(x=>x.code==='002685')
const sum = (a,fn) => a.reduce((n,t)=>n+fn(t),0)
const cents = v => Math.round(v*100)
const money = v => (v/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const signed = v => (v>0?'+':'')+money(v)
const tint = v => v>0?'is-profit':'is-loss'
const md = d => d.slice(5).replace('-','/')
const span = r => md(r.start)+(r.start===r.end?'':'–'+md(r.end))
const range = w => md(w.from)+'–'+md(w.to)
const labels = {success:'成功动作',failure:'失败案例',review:'盈利也要复查',missed:'关键错过'}
const groups = {
  success:'保留做对的那一步。试仓、追加和卖出分别看，尤其留意卖清后又买回的第二轮。',
  failure:'从第一处可避免的错误往后看，区分买点失配、仓位过重、退出迟疑和卖清后再入。',
  review:'把盈利来源拆到原仓和新增仓位，再看当时的预案是否允许下单。',
  missed:'排单未成交只记录决策。后续真正成交的两轮单独算账。'
}
const ids = new Set()
function reconcile(r) {
  const a = audit.find(x=>x.code===r.code && x.start===r.start)
  assert(a,r.code)
  const rows = r.rowIds.map(i=>{
    const t=q.ts[i]
    assert(!ids.has(i) && t.code===r.code && t.date>=r.start && t.date<=r.end)
    ids.add(i)
    assert.equal(cents(t.price*t.qty),t.amount)
    if(t.net!=null) assert.equal((t.buy?-t.amount:t.amount)-t.fee,t.net)
    return t
  })
  const buys = rows.filter(t=>t.buy), sales = rows.filter(t=>!t.buy)
  const cost = -sum(buys,t=>t.net)
  if (buys.length) assert.equal(cost,cents(a.cost))
  if (r.snapshot) {
    const shot=fri.find(x=>x.code===r.code)
    assert.equal(cents(shot.displayedPnl),r.pnl)
    assert.equal(a.pnl,null)
    return {...r,rows,cost,shot}
  }
  assert.equal(sum(buys,t=>t.qty),sum(sales,t=>t.qty))
  const combined=sales.some(t=>t.net===null)
  if (combined) {
    assert(r.code===hd.code && sales.length===4 && sales.every(t=>t.date==='2026-11-20' && t.net===null))
    assert.equal(sum(sales,t=>t.amount)-cents(hd.net),2405)
  }
  const net=combined?cents(hd.net):sum(sales,t=>t.net)
  assert.equal(net-cost,r.pnl)
  assert.equal(cents(a.pnl),r.pnl)
  return {...r,rows,cost,net,combined,rate:(r.pnl>0?'+':'')+(100*r.pnl/cost).toFixed(2)+'%'}
}
// Reuse the same intraday charts and fallback labels as the quarterly ledger.
function plots(code,count) {
  const start=charts.indexOf('id="stock-'+code+'"')
  const from=charts.indexOf('<div class="plots">',start)
  const end=charts.indexOf('<div class="scroller"',from)
  assert(start>0 && from>start && end>from && end<charts.indexOf('</details>',start),code)
  const html=charts.slice(from,end)
  assert.equal((html.match(/class="deal /g)||[]).length,count)
  return html
}
const cases = notes.map(([code,kind,focus,headline,lesson,steps,check,sources,pair])=>{
  const rounds=q.trades.filter(r=>r.code===code).map(reconcile)
  const r=rounds[focus], [name,title]=headline.split('｜')
  assert.equal(name,r.name)
  const count=sum(rounds,t=>t.rows.length)
  const closed=rounds.filter(t=>!t.snapshot)
  const pathName=`stock-${code}-${kind}`
  const date=kind==='missed'?'11/06':span(r)
  const result=kind==='missed'?'未成交':signed(r.pnl)+' 元'
  const context=kind==='missed'?'不计盈亏':r.snapshot?'12/18 截图 · 待补卖单':`第 ${focus+1} 轮净收益 · ${r.rate}`
  return {code,kind,focus,name,title,lesson,steps,check,sources,pair,rounds,r,count,closed,pathName,date,result,context,
    color:kind==='missed'?'warn':tint(r.pnl),chart:plots(code,count)}
})
const find = code=>cases.find(c=>c.code===code)
const link = (code,txt)=>`<a href="./${find(code).pathName}/">${txt||find(code).name}</a>`
function table(rows) {
  if(!rows.length) return ''
  return `<div class="cf-scroll" tabindex="0" role="region" aria-label="逐笔交割，可左右滚动"><table>
<thead><tr>${['成交日期','时间','操作','数量（股）','成交价','成交额','税费','发生金额'].map(h=>`<th scope="col">${h}</th>`).join('')}</tr></thead>
<tbody>${rows.map(t=>`<tr><td>${md(t.date)}</td><td>${t.time}</td><td><span class="deal ${t.buy?'buy':'sell'}">${t.side}</span></td><td>${t.qty}</td><td>${t.price.toFixed(3)}</td><td>${money(t.amount)}</td><td>${t.fee==null?'合并核算':money(t.fee)}</td><td>${t.net==null?'合并核算':signed(t.net)}</td></tr>`).join('\n')}</tbody></table></div>`
}
function round(r,i) {
  const amt=`<b class="${tint(r.pnl)}">${signed(r.pnl)} 元</b>`
  return `<article class="cf-round">
<div class="cf-line"><h3>第 ${i+1} 轮 · ${span(r)} · ${r.review[0]}</h3><span>${r.shot?'截图显示':'含费净盈亏'} ${amt}</span></div>
<p>${r.shot?`12/18 收盘持仓 ${r.shot.qty} 股。${r.cost?'已核买入支出 '+money(r.cost)+' 元，缺卖出交割。':'缺本轮买入交割。'}截图金额单列，未计入已核平仓收益。`:`买入支出 ${money(r.cost)} 元，卖出净收 ${money(r.net)} 元，净收益率 ${r.rate}。`}</p>
${r.rows.length?`<p class="cf-exposure">买入日账户收盘仓位（含其他持仓）　${[...new Set(r.rows.filter(t=>t.buy).map(t=>t.date))].map(d=>md(d)+' '+q.series.find(t=>t.date===d).pos.toFixed(2)+'%').join('　')}</p>`:''}
${r.review[3]!=='—'?`<p><strong>当时的预案</strong>　${r.review[3]}</p>`:''}
${table(r.rows)}
${r.combined?'<p>11/20 四次卖出共扣 24.05 元，按周报资产衔接核算，逐笔税费未分摊。</p>':''}
</article>`
}
function detail(c) {
  const pair=find(c.pair)
  const total=sum(c.closed,t=>t.pnl)
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${c.name}｜${c.title} · 成功与失败交割复盘</title>
<link rel="stylesheet" href="../cases-q4.css"></head>
<body class="casefile"><main class="cf-wrap">
<nav class="cf-nav" aria-label="案例导航"><a href="../index.html#case-${c.code}">← 成功与失败交割复盘</a><a href="#ledger">逐笔交割</a><a href="#chart">买卖点图</a><a href="#sources">原始周报</a></nav>
<header class="cf-box">
<div class="cf-line"><span class="cf-label ${c.kind}">${labels[c.kind]}</span><span>2026 · ${c.date}　${c.code}</span></div>
<h1>${c.name}<span>${c.title}</span></h1>
<div class="cf-pnl"><strong class="${c.color}">${c.result}</strong><span>${c.context}</span></div>
<p class="cf-intro">${c.lesson}</p>
${c.closed.length>1?`<div class="cf-total">首轮 ${signed(c.closed[0].pnl)} 元　第二轮 ${signed(c.closed[1].pnl)} 元　<b class="${tint(total)}">合计 ${signed(total)} 元</b></div>`:''}
</header>
<section class="cf-box"><h2>关键决定与当时的依据</h2>
<ol class="cf-steps">${c.steps.map(([date,title,note])=>`<li><b>${date}</b><div><h3>${title}</h3><p>${note}</p></div></li>`).join('\n')}</ol>
<div class="cf-check"><h3>下次再遇到时</h3><p>${c.check}</p></div></section>
<section class="cf-box" id="ledger"><h2>逐笔交割 · ${c.count} 笔</h2><p>金额单位为元，收益率按本轮净盈亏除以含费买入支出计算。卖清后再买另起一轮。${c.kind==='missed'?'11/06 未成交，下表从 11/09 的买单开始。':''}</p>
${c.rounds.map(round).join('\n')}</section>
<section class="cf-box" id="chart"><h2>按成交日核对买卖点</h2><p>${c.code==='603131'?'这两天缺少五分钟行情，只列实际成交时点。':'图中 B 为买入，S 为卖出，时间以交割为准。'+(c.code==='002685'?'11/20 仅有部分行情，未补画缺失区间。':'')}</p>
${c.chart}</section>
<section class="cf-box" id="sources"><h2>回到原始记录</h2>
<div class="cf-links">${c.sources.map(([w,hash,label])=>`<a href="../../${q.weeks[w].dir}/index.html#${hash}">${range(q.weeks[w])} · ${label}</a>`).join('')}
<a href="../../${qr}/index.html#stock-${c.code}">Q4 全部轮次</a><a href="../../mode-audit/">全交割模式审计</a></div>
<p>周报中的本人判断与成交记录分列。复盘建议基于事后核对，未记录的盘中动机保留待核。</p>
</section><nav class="cf-nav" aria-label="继续阅读"><a href="../index.html#recent">全部近期案例</a><a href="../${pair.pathName}/index.html">对照阅读 · ${pair.name}｜${pair.title} →</a></nav>
</main></body></html>
`
}

function card(c) {
  return `<a class="cf-card" id="case-${c.code}" href="./${c.pathName}/index.html">
<div class="cf-line"><h4>${c.name} <small>${c.code}</small></h4><strong class="${c.color}">${c.result}</strong></div>
<div class="cf-line cf-caption"><span>${c.date}</span><span>${c.context}</span></div>
<h5>${c.title}</h5><p>${c.lesson}</p>
<span class="cf-read">查看 ${c.count} 笔交割与买卖点 →</span></a>`
}
const latest=q.weeks[9]
const recentRounds=cases.flatMap(c=>c.rounds).filter(r=>r.start>=latest.from)
const booked=sum(recentRounds.filter(t=>!t.snapshot),t=>t.pnl)
const shown=sum(fri,t=>cents(t.displayedPnl))
const closedCount=sum(cases,c=>c.closed.length)
assert.equal(sum(recentRounds,r=>r.rows.length),latest.n)
assert.equal(booked,-40526)
assert.equal(latest.pnl-booked-shown,73)
const recent=`<section class="panel" id="recent">
<div class="dimension-head"><div><span class="dimension-mark">2026 Q4 · 截至 12/18</span><h2>近期典型交割</h2></div>
<p>${cases.length} 只个股 · ${ids.size} 笔成交 · ${closedCount} 轮已核平仓。点开卡片，对照同一只股票的不同轮次。</p></div>
<nav class="cf-links" aria-label="近期案例分类">${Object.keys(labels).map(k=>`<a href="#q4-${k}">${labels[k]} · ${cases.filter(c=>c.kind===k).length}</a>`).join('')}<a href="#q4-weeks">季度账户变化</a></nav>
<article class="cf-brief">
<h3>12/14–18　账户上涨，三轮平仓合计亏损</h3>
<div class="mini-grid"><span>本周账户变化<b class="is-profit">${signed(latest.pnl)} 元</b></span><span>三轮已核平仓<b class="is-loss">${signed(booked)} 元</b></span><span>两项截图盈亏合计<b>${signed(shown)} 元</b></span></div>
<p>${link('000721')}按预案分批卖出，赚 89.44 元。${link('000158')}再入亏 335.27 元，${link('600797')}第一轮亏 159.43 元。浙大买入时常山尚未卖清，两笔风险重叠了 2 分 23 秒。</p>
<p>12/18 仅有收盘截图。${link('600376')}余 0 股，显示 +1,865.68 元。浙大新仓 200 股，显示 +76.98 元。两项与已核三轮相加后，距账户变化仍差 0.73 元，暂不分摊。<a href="../${latest.dir}/index.html#friday">核对周五记录 →</a></p></article>
${Object.entries(labels).map(([k,label])=>`<section class="cf-group" id="q4-${k}"><h3>${label}</h3><p>${groups[k]}</p><div class="cf-grid">${cases.filter(c=>c.kind===k).map(card).join('\n')}</div></section>`).join('\n')}
</section>`
function weekCard(i,k,title,desc,name,action) {
  const w=q.weeks[i]
  return `<a class="case-card ${k}" href="../${w.dir}/">
<div class="case-head"><div><h3>${range(w)} · ${title}</h3><p>${desc}</p></div><span class="case-type ${k}">${k==='success'?'成功周':'失败周'}</span></div>
<div class="mini-grid"><span>账户变化<b class="${tint(w.pnl)}">${signed(w.pnl)}</b></span><span>关键标的<b>${name}</b></span><span>复盘重点<b>${action}</b></span></div></a>`
}
const positive=[
  weekCard(6,'success','华东等反包，克来分步买入','华东重机第二轮赚 323.86 元。克来机电从 100 股加到 400 股，周五仍持有，11/30 才卖清，跨周利润只算一次。','华东、克来','确认后追加'),
  weekCard(2,'success','襄阳六板兑现后又买回','襄阳轴承首轮赚 1,510.19 元。卖清后不到 14 分钟同价重买，第二轮亏 86.78 元。分别检查两次入场理由。','襄阳轴承','兑现与再入')
]
const negative=[
  weekCard(5,'failure','两次近满仓试错','北纬科技亏 663.49 元后，华东重机又亏 862.05 元。两次买入日的收盘仓位都超过 95%，第一笔亏损后没有缩小风险。','北纬、华东','周亏后再开仓'),
  weekCard(3,'failure','补涨追高，竞争未决先出手','上海沪工在四板相隔 65 秒连续买入两笔，次日亏 758.63 元。文投控股另亏 319.97 元。周五闽发排单未成，未计盈亏。','沪工、文投','阶段与确认')
]
const qChange=sum(q.weeks,w=>w.pnl)
const records=`<section class="panel" id="q4-weeks"><h2>第四季度 · 账户变化记录</h2>
<p>10/08 至 12/18 共 ${q.weeks.length} 篇周报，${q.ts.length} 笔成交核对至 12/17。账户从 ${money(latest.equity-qChange)} 元到 ${money(latest.equity)} 元，变化 <b class="${tint(qChange)}">${signed(qChange)} 元</b>。<a href="../${qr}/">查看季度复盘 →</a></p>
<div class="cf-ledger">${q.weeks.slice().reverse().map(w=>`<a href="../${w.dir}/"><span>${range(w)}${w.w===0?'（合并）':''}</span><strong class="${tint(w.pnl)}">${signed(w.pnl)} 元</strong><small>期末 ${money(w.equity)} 元 · ${w.n} 笔</small></a>`).join('\n')}</div>
<p>10/23 期末按后续交割衔接至 10,413.75 元，周变化修正为 −710.11 元。差额 −74.11 元未归给单日或个股。12/18 按账户截图衔接，未补造买卖单。</p></section>`
let hub=read(dest+'/index.html')
for(const [key,body] of Object.entries({recent,positive:positive.join('\n'),negative:negative.join('\n'),records})){
  const opening='<!-- q4-'+key+' -->', ending='<!-- /q4-'+key+' -->'
  const start=hub.indexOf(opening), end=hub.indexOf(ending)
  assert(start>=0 && end>start,key)
  hub=hub.slice(0,start)+opening+'\n'+body+'\n'+hub.slice(end)
}
for (const c of cases) write(dest+'/'+c.pathName+'/index.html',detail(c))
write(dest+'/index.html',hub)
console.log({cases:cases.length,fills:ids.size,closed:closedCount,booked,shown})
