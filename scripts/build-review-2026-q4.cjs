const f=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {period,root,getW,sum,bars,aggregateFee}=require('./q4-2026/ledger.cjs')
const {notes,week}=require('./q4-2026/notes.cjs')
const reviews=require('./q4-2026/review.cjs')
const weeklyRisk=require('./weekly-risk-rule.cjs')
const base=path.join(root,'monthly-quarterly-trading-review')
const keys=['10','11','12','q4'],ps=keys.map(period)
const md=s=>s.slice(5).replace('-','/'),money=n=>(n/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
const pct=n=>n.toFixed(2)+'%',signed=n=>(n>0?'+':'')+money(n),sign=n=>(n>0?'+':'')+pct(n)
const cls=n=>n>0?'up':n<0?'down':'',amt=n=>`<b class="num ${cls(n)}">${signed(n)}</b>`
const arr=(a,fn)=>a.map(fn).join(''),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const dateRange=(a,b)=>md(a)+(b===a?'':' – '+md(b)),name=k=>k==='q4'?'Q4':k+' 月'
const link=(href,s,c='')=>`<a class="${c}" href="${href}">${s}</a>`
const tbl=(headers,rows,attr='')=>`<div class="scroller" tabindex="0"><table ${attr}><thead><tr>${arr(headers.split('|'),h=>'<th>'+h+'</th>')}</tr></thead><tbody>${arr(rows,row=>`<tr>${arr(row,v=>'<td>'+v+'</td>')}</tr>`)}</tbody></table></div>`
const fold=(title,html,open=false,id='')=>`<details ${id?'id="'+id+'"':''} ${open?'open':''}><summary>${title}</summary><div class="inner">${html}</div></details>`
const entry=r=>{
  const key=r.code+r.start.slice(5).replace('-','')
  assert.ok(notes[key],key)
  return notes[key]
}
const lookup=r=>'#stock-'+r.code
const desc=(p,s)=>dateRange(s.start,s.end)
const tagsFor=s=>{
  const mode=group(s),ok=s.rs.some(r=>entry(r)[2]==='值得复制')
  let a=[]
  if(s.rs.some(r=>r.again))a.push('止损后回补')
  if(s.rs.some(r=>r.snapshot||r.note.includes('缺失')))a.push('待核算')
  if(s.rs.some(r=>entry(r)[2]==='赚钱但不可复制'))a.push('赚钱但不可复制')
  if(ok)a.push('值得复制')
  if(['603131','600797'].includes(s.code))a.push('补涨乱做')
  if(['002685','603131'].includes(s.code))a.push('亏损后加单')
  if(['605018','000889'].includes(s.code))a.push('跟风票')
  if(['002242','600839','002197','600715'].includes(s.code))a.push('买点过急')
  if(mode==='非模式')a.push('非模式')
  if(mode==='需复核')a.push('买点复盘')
  a.push(s.pnl>0?'正贡献':'负贡献')
  return a.slice(0,4)
}
function group(s){
  const m=[...new Set(s.rs.map(r=>entry(r)[1]))]
  return m.length===1?({'内':'模式内','外':'非模式','核':'需复核','ETF':'ETF'})[m[0]]:'需复核'
}
function curve(p){
  const a=[p.first,...p.series],lo=Math.min(...a.map(t=>t.equity)),hi=Math.max(...a.map(t=>t.equity))
  const min=Math.floor((lo-9000)/25000)*25000,max=Math.ceil((hi+9000)/25000)*25000
  const x=i=>76+752*i/(a.length-1),y=n=>18+(max-n)/(max-min)*167
  const pts=a.map((t,i)=>x(i)+','+y(t.equity)).join(' ')
  const at=d=>x(a.findIndex(t=>t.date===d.date))
  return `<div class="chart"><svg role="img" aria-label="每日收盘权益与收盘仓位，浅红区间为最大回撤" viewBox="0 0 860 275">
  <defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="#d6e7fb"/><stop offset="1" stop-color="#f7fbff"/></linearGradient></defs>
  <polygon points="76,185 ${pts} 828,185" fill="url(#area)"/>
  <rect x="${at(p.peak)}" y="12" width="${at(p.low)-at(p.peak)}" height="173" fill="#e965511a"/>
  ${arr([0,1,2,3,4],i=>{const n=min+(max-min)*i/4;return `<path d="M76 ${y(n)}H828" stroke="#cfd9e4" stroke-dasharray="3 4"/><text x="64" y="${y(n)+5}" text-anchor="end">${Math.round(n/100).toLocaleString('en-US')}</text>`})}
  <polyline fill="none" stroke="#1c5299" stroke-width="3" points="${pts}"/>
  <text x="64" y="225" text-anchor="end">仓位</text>
  ${arr(a,(t,i)=>`<g><title>${md(t.date)}　${money(t.equity)} 元${i?'　仓位 '+pct(t.pos):'　期初'}</title><circle cx="${x(i)}" cy="${y(t.equity)}" r="${[p.low.date,p.peak.date,p.last.date].includes(t.date)?5:2.7}" fill="${p.low.date===t.date?'#ba3425':'#1c5299'}"/>
  ${i?`<rect x="${x(i)-Math.min(10,280/a.length)}" width="${Math.min(20,560/a.length)}" y="${241-t.pos*.43}" height="${t.pos*.43}" rx="2" fill="${t.pos>=90?'#c2412d':'#96b2cf'}"/>`:''}</g>`)}
  ${arr([0,1,2,3,4,5,6],k=>{let i=Math.round((a.length-1)*k/6);return `<text x="${x(i)}" y="263" text-anchor="middle">${md(a[i].date)}</text>`})}</svg></div>`
}
function five(code,d,rows){
  const a=bars(code,d)
  const daye=code==='603278'&&d==='2026-11-02'
  const line=daye?getW(8,'daye-cycle').bars['大业股份'].intraday[d].map(b=>[b.time,null,b.high,b.low,b.close,b.volume]):a
  const tx=rows.filter(t=>t.date===d)
  const label=(tx.some(t=>t.note.includes('区间不符'))?'<p class="down">交割价与对应五分钟区间不符，暂不标点。</p>':'')+arr(tx,t=>`<span class="deal ${t.buy?'buy':'sell'}">${t.time} ${t.side} ${t.qty} × ${t.price.toFixed(3)}</span>`)
  if(!line.length)return `<div class="plot"><b>${md(d)}</b> · 无五分钟行情，保留真实成交<div>${label}</div></div>`
  const high=Math.max(...line.map(b=>b[2]),...tx.map(t=>t.price)),low=Math.min(...line.map(b=>b[3]),...tx.map(t=>t.price))
  const vol=Math.max(1,...line.map(b=>b[5])),x=i=>62+i*9.24,y=v=>38+(high-v)/Math.max(.001,high-low)*102
  const count={},markers=arr(tx,t=>{
    let i=line.findIndex(b=>b[0]+':00'>=t.time)
    if(i===-1||t.note.includes('区间不符'))return ''
    const j=count[i]||0;count[i]=j+1
    const cx=x(i)+j*4,cy=y(t.price),color=t.buy?'#b4232f':'#097356',dir=t.buy?1:-1
    return `<g fill="${color}"><title>${t.time} ${t.side} ${t.qty} × ${t.price}</title><circle cx="${cx}" cy="${cy}" r="3.5" stroke="white"/><path d="M${cx} ${cy+dir*3}v${dir*10}" stroke="${color}"/><text x="${cx}" y="${cy+dir*20+4}" text-anchor="middle" style="fill:${color};font-weight:bold">${j?'':t.buy?'B':'S'}</text></g>`
  })
  return `<div class="plot"><b>${md(d)}</b> · ${daye?'五分钟收盘线，缺开盘字段':line.length===48?'五分钟 K 线':'仅 '+line.length+' 根，至 '+line.at(-1)[0]}
  <svg viewBox="0 0 520 235" role="img" aria-label="${md(d)} 价格、成交量与买卖点">
  ${arr([high,(high+low)/2,low],v=>`<text x="50" y="${y(v)+4}" text-anchor="end">${v.toFixed(3)}</text><path d="M55 ${y(v)}H505" stroke="#e1e7ee"/>`)}
  <path d="M279 25V210" stroke="#d3dce7" stroke-dasharray="3 4"/>
  ${arr(line,([tm,o,h,l,c,v],i)=>{const col=daye?'#7d99bd':c>=o?'#c33a39':'#0c8861';return `<g fill="${col}" stroke="${col}"><title>${tm}　高 ${h}　低 ${l}　收 ${c}　量 ${v}</title>${daye?'':`<path d="M${x(i)} ${y(h)}V${y(l)}"/><rect x="${x(i)-2.7}" y="${y(Math.max(o,c))}" width="5.4" height="${Math.max(.7,Math.abs(y(o)-y(c)))}"/>`}<rect x="${x(i)-2.6}" width="5.2" y="${209-v/vol*35}" height="${v/vol*35}" opacity=".65"/></g>`})}
  ${daye?`<polyline stroke="#17519d" fill="none" points="${line.map((b,i)=>x(i)+','+y(b[4])).join(' ')}"/>`:''}${markers}
  <text x="24" y="199">量</text><text x="54" y="227">09:30</text><text x="279" y="227" text-anchor="middle">午间</text><text x="505" y="227" text-anchor="end">15:00</text></svg><div>${label}</div></div>`
}
const fillTable=(rows,p)=>tbl('日期|成交时间|证券|方向|股数 / 份|成交价|成交额|费用合计|资金净额|来源与差异',rows.map(t=>[md(t.date),t.time,link(lookup(t),t.name+' '+t.code),`<b class="${t.buy?'down':'up'}">${t.side}</b>`,t.qty,t.price.toFixed(3),money(t.amount),t.fee==null?'待核':money(t.fee),t.net==null?'—':signed(t.net),t.note||link('../../'+p.weeks.find(v=>v.w===t.w).dir+'/index.html','原周报')]),'class="fills"')
function account(p){
  const {series:a,first,last}=p,sort=[...a].sort((x,y)=>x.change-y.change),best=sort.at(-1),worst=sort[0]
  return `<div class="row"><h2>账户权益与仓位</h2><span class="muted">人民币元 · 收盘口径</span></div>
  ${curve(p)}<p class="help">蓝线为收盘权益，浅红底标出最大回撤区间。下方红柱代表收盘仓位达到 90%。</p>
  <div class="trio">${arr([['最大收盘回撤',pct(p.dd),dateRange(p.peak.date,p.low.date)+'　'+signed(p.low.equity-p.peak.equity)+' 元'],['平均收盘仓位',pct(p.avg),p.heavy+' 天达到九成，'+a.filter(t=>!t.pos).length+' 天空仓收盘'],['最大单日增减',amt(best.change)+' / '+amt(worst.change),md(best.date)+' 增幅最大，'+md(worst.date)+' 降幅最大']],([a,b,c])=>`<div><small>${a}</small><strong>${b}</strong><span>${c}</span></div>`)}</div>
  ${fold('逐日核账 · '+a.length+' 个交易日，含无成交日',tbl('日期|成交笔数|现金|持仓市值|收盘权益|权益变化|仓位|距收盘高点|备注',a.map(d=>[md(d.date),d.n,money(d.cash),money(d.mv),money(d.equity),amt(d.change),pct(d.pos),pct(d.draw),d.note||'—'])))}
  <p class="help">以 ${md(first.date)} 权益 ${money(first.equity)} 元为起点。收盘值取自周报截图或现金加持仓估值，含浮动盈亏。区间变动率按无额外出入金计算，不代表券商核定的净收益率。</p>`
}
// Keep the archived first-person lessons behind a disclosure, distinct from the monthly assessment.
function archive(w,id){
  const tidy=s=>esc(s.replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim())
  const src=f.readFileSync(path.join(root,w.dir,'index.html'),'utf8').split('id="'+id+'"')[1].split('</section>')[0]
  const blocks=src.split(/<h3[^>]*>/).slice(1).map(x=>x.split('</h3>'))
  let items=blocks.map(([head,html])=>{
    const t=html.match(w.w===7?/<p><b>下次动作：<\/b>([\s\S]*?)<\/p>/:/<p[^>]*>([\s\S]*?)<\/p>/)
    return t?[tidy(head),tidy(t[1])]:null
  }).filter(Boolean)
  if(w.w===7)assert.equal(items.length,17)
  if(w.w===2)items=[['模式边界','弱题材切换只练习，抱团先看启动或修复，真正的题材龙确认后再谈追加。'],['题材支撑','连续两天的板块强度是观察线索，分歧后要看核心能否带动回流。若后排与容量持续掉队，撤销原假设。'],['复盘范围','本人提到的 2% 和 1% 未明确是单笔还是账户贡献，保留为观察，不当作统计规律。']]
  if(w.w===4)items=[['回撤口径','这周按期初亏 3.25%，从周三收盘高点到周五已跌 5.78%。当时的周亏口径与后来修订的净值回撤口径要分开。'],['本人事后设想','周三观察襄阳轴承二波，周四兑现，周五空仓。只作理想节奏对照，不是实际成交。'],['预案三种分支','主升二阶段分歧回流、龙头二波首次突破分别写超预期、符合预期与不及预期。']]
  if([6,9,10].includes(w.w))items=getW(w.w,'core-lessons').map(t=>[esc(t.title),esc(t.action??t.next)])
  if(w.w===8)items=items.slice(0,3)
  return fold((w.w===7?'跨月周的 17 条心得与下次动作':'回看周报心得 · '+items.length+' 项'),arr(items,([h,t])=>`<p><b>${h.replaceAll('：',' · ')}</b><br>${t.replaceAll('；','。')}</p>`)+link('../../'+w.dir+'/index.html#'+id,'阅读当周完整反思 ↗'))
}
function sources(p){
  return `<h2>周度来源与心得</h2><p class="muted">周报按交易日归属。金额为本期覆盖日期内的权益变化，点日期查看原周报，展开可核对当周成交。</p>
  ${arr(p.weeks,w=>{
    const [title,what,action,id]=week[w.w],href='../../'+w.dir+'/index.html'
    const part=w.w===7&&p.key==='11'?'11 月只计 30 日。克来机电 400 股分两次兑现，科创半导 ETF 同日清仓。当天权益增加 651.68 元，12 月交易另计。':what
    const arc=archive(w,id)
    return `<article class="week"><div class="row"><span>${link(href,dateRange(w.from,w.to))} · ${w.n} 笔</span>${amt(w.pnl)}</div>
    <h3>${title}</h3><p>${part}</p><p class="hint">${action}</p>
    ${arc}${fold('核对周内交割 · 收盘 '+money(w.equity)+' 元',fillTable(p.ts.filter(t=>t.w===w.w),p))}</article>`
  })}`
}
function ranking(p){
  const full=p.trades.filter(r=>['已平仓','按四卖合计净额'].includes(r.note)),wins=full.filter(r=>r.pnl>0)
  const top=Math.max(...p.stocks.map(s=>Math.abs(s.pnl)))
  const hot=p.trades.filter(r=>Math.abs(r.pnl)>=50000).sort((a,b)=>Math.abs(b.pnl)-Math.abs(a.pnl))
  const list=plus=>`<h3 class="subhead">${plus?'正贡献':'负贡献'} · ${p.stocks.filter(s=>(s.pnl>0)===plus).length} 只</h3>${arr(p.stocks.filter(s=>(s.pnl>0)===plus),s=>`<a class="rank" href="#stock-${s.code}"><div><strong>${s.name}</strong> <small>${s.code}</small><span class="tags">${arr(tagsFor(s),v=>'<i>'+v+'</i>')}</span></div><div class="bar"><span style="width:${100*Math.abs(s.pnl)/top}%"></span></div><div>${amt(s.pnl)}<small>${s.rs.some(r=>r.snapshot)?'含截图显示':s.rs.some(r=>r.note.includes('缺失'))?'费用未齐':s.rs.length+' 轮'}</small></div></a>`)}`
  const other=p.stocks.filter(s=>group(s)!=='ETF')
  return `<h2>大额盈亏与逐股排行</h2><p>单轮绝对金额达到 500 元就单列。同一只票清仓后重开，分两轮衡量。</p>
  <div class="highlights">${arr(hot,r=>`<a href="${lookup(r)}" class="event ${cls(r.pnl)}"><small>${desc(p,r)} · ${r.note}</small><b>${r.name} ${amt(r.pnl)}</b><span>${entry(r)[0]} · ${entry(r)[2]}</span></a>`)}</div>
  <h3>买卖和费用均能核对的完整轮次</h3><p>本期 ${full.length} 轮，盈利 ${wins.length} 轮，亏损 ${full.length-wins.length} 轮。盈利合计 ${amt(sum(wins,r=>r.pnl))} 元，亏损合计 ${amt(sum(full,r=>Math.min(r.pnl,0)))} 元，合计 ${amt(sum(full,r=>r.pnl))} 元。</p>
  <p class="help">只计本期内开仓并平仓、能够核对整轮净额的交易，含 ETF 与合并扣费。跨期按市值结转、费用缺失和截图项目只进下方贡献排行。季度重新合并跨月轮次。</p>
  ${list(true)}${list(false)}
  <p class="help">排行按本期同一代码合计。标签“止损后回补”仅作筛查，表示卖清后同日或下一交易日重开，首轮可能盈利。截图持仓无法确定买入时间，不作回补判断。</p>
  <h3>按个股去重看模式</h3><div class="trio">${arr(['模式内','非模式','需复核'],k=>{const n=other.filter(s=>group(s)===k).length;return `<div><small>${k}</small><strong>${n} / ${other.length}</strong>${pct(n/other.length*100)}</div>`})}</div>
  <p class="help">按本人复盘与实际动作保守归类。模式内表示主升、二波或抱团的核心节点有记录，仓位和执行另评。明确偏离归非模式，多轮结论不同或证据不足归需复核。ETF 单列。</p>`
}
function breakdown(p,s){
  const d=[...new Set(s.rows.map(t=>t.date))]
  const content=arr(s.rs,(r,i)=>{
    const [kind,m,result,plan,actual,next]=entry(r)
    return `<div class="round"><div class="row"><b>${desc(p,r)}　${kind}</b>${amt(r.pnl)}</div><div class="help">${r.note} · ${result}${r.again?' · 清仓后快速再入':''}</div>
    <dl><dt>交易前预案</dt><dd>${plan==='—'?'暂无完整预案记录':plan}</dd><dt>实际执行</dt><dd>${actual}</dd><dt>${result==='值得复制'?'关键复制点':'应对与失效'}</dt><dd>${next}</dd></dl></div>`
  })
  return fold(`<span>${s.name} <small>${s.code} · ${group(s)} · ${s.rows.length} 笔</small></span>${amt(s.pnl)}`,content+
    `<div class="plots">${arr(d,k=>five(s.code,k,s.rows))}</div>`+fillTable(s.rows,p),Math.abs(s.pnl)>=50000,'stock-'+s.code)
}
const stepNames=['天时','地利','题材','阶段','个股','地位','模式','仓位（强天时还是弱天时）','买点（择日和分时）','卖点（择日和分时）']
const lessons={
  '10':['红线再犯 · 突破前抢买','9 月已要求确认，10 月九阳仍提前。万丰和星光有两次不熟悉的切换。','襄阳同价再买容易让人联想到怕错过。记录只证明重买，未证实动机。下一次先记录新增信号。'],
  '11':['红线再犯 · 连续两个月切换','10 月万丰、星光之后，11 月日海再次发生。补涨四板与抢未决竞争各出现一次。','本人确认沪工与华东两次想扳回损失。先遮住账户盈亏，再写这笔在独立条件下是否仍值得开。'],
  '12':['重复问题 · 补涨追到四板','11 月沪工、12 月浙大各一次。对首开另看确认和加仓时点，不记为重复违反周亏限制。','本人承认三次冲高时急着兑现，拓维却把一次修复拿了多天。区分持仓任务，预先写好卖点，不能给证通补上本人否认的回本动机。'],
  q4:['红线再犯 · 三个月都出现确认不足','从九阳抢突破、文投抢胜出，到首开抢回封，问题集中在订单早于证据。','11 月有本人确认的扳回动机。12 月更突出的是卖出节奏，三次冲高卖早与拓维过度等待同时出现。按不同原因分别纠正。']
}
function analysis(p,v){
  return `<h2>共性问题与执行评分</h2><div class="issues">${arr([0,2,4],i=>`<article><h3>${v.faults[i]}</h3><p>${v.faults[i+1]}</p></article>`)}</div>
  <h3>${lessons[p.key][0]}</h3><p>${lessons[p.key][1]}</p><h3>心理偏差与证据</h3><p>${lessons[p.key][2]}</p>
  <h3>${p.key==='q4'?'三个月的重复问题':'上期清单执行情况'}</h3>
  ${arr(v.audit,([item,status,why])=>`<div class="audit"><b>${item}</b><span>${status}</span><p>${why}</p></div>`)}
  ${['12','q4'].includes(p.key)?`<aside class="warn"><h3>盘中风控要按时间顺序核对</h3><p>12/03 证通最后一买在 09:54:09。旧报告的 5.49% 和 8.47% 衡量从盘中高点的跌幅，不用于判断周初以来的累计亏损。</p><p>周初 10,876.91 元。12/15 09:45 累计亏损 1.41%，12/16 09:55 最大采样亏损 3.77%。周一至周四的 196 个估值点未达到 5% 线。周三按大盘环境评为中等天时。周五三笔成交已补。下周 12/22 海能达成交在 09:36:29，首个触线采样在 09:40，之后未见新增。</p></aside>`:''}
  <h3>执行评分　${(v.scores.reduce((s,x,i)=>s+x*[30,25,20,15,10][i],0)/5).toFixed(0)} / 100</h3>
  <p class="help">以下为复盘判断。每项 1 至 5 分，按权重折算，2 分和 4 分表示介于相邻标准之间。</p>
  ${arr(['风控质量','定龙质量','执行纪律','买卖点质量','仓位集中度'],(s,i)=>`<div class="score"><b>${s} · ${[30,25,20,15,10][i]}%</b><span>${v.scores[i]} / 5</span><p>${v.reasons[i]}</p></div>`)}
  ${fold('查看 1 / 3 / 5 分标准',tbl('维度|1 分|3 分|5 分',[['风控','触线后仍新增','有限额但执行不稳','触线即停且可追溯'],['定龙','反复做后排','有核心也有偏离','买前地位有证据'],['纪律','多次偏离预案','部分执行','逐笔可核'],['买卖点','抢跑且无退出','有一端清晰','进退都有触发'],['仓位','无上限押方向','有分步但时有过重','强弱与风险匹配']]))}`
}
function rules(p,v){
  const archived = ['10','11'].includes(p.key)
  const risk = archived ? weeklyRisk.historical.summary : weeklyRisk.summary
  const checks=[archived ? '周初与周内高点已更新，净值已剔除出入金影响。' : '按周初固定净值核对累计亏损，计费并剔除出入金。','核完账户限额、可卖量和未成交挂单。','写明强弱天时、当前阶段与题材持续性。','同身位已分胜负，个股主动性有买前证据。','首笔、加仓和再入分别设上限，关联合并核算。','择日有依据，分时信号出现在下单前。','写明冲高、平开转弱和弱开不修复时如何退出。','当日成交、费用和收盘权益已对齐，缺项单列。']
  return `<h2>落地铁律与下期检查</h2><p class="muted">${!archived?'周亏从周一开始累计，盈利先抵亏损。早期交易保留当时记录。':p.key==='10'?'以下为后续统一的核查口径，10 月按当时记录复盘。':'11 月 29 日统一周度口径，早期交易按当时纪律评价。'}</p><div class="hint">${risk.replaceAll('；','。')} ${archived?'周初单位净值计入高点，计入费用并剔除出入金。':''}回升不恢复本周额度。月亏 15% 只提高警戒等级。</div>
  <h3>${p.key==='q4'?'下一阶段三个目标':'下月三个目标'}</h3><ol>${arr(v.goals,t=>'<li>'+t+'</li>')}</ol><h3>下次下单前后逐项核对</h3>
  <div class="checks">${arr(checks,t=>`<label><input type="checkbox"><span>${t}</span></label>`)}</div><h3>${p.key==='q4'?'交易誓约':'下月交易誓约'}</h3><blockquote>${v.pledge}</blockquote>`
}
function reconciliation(p){
  const show=k=>p.key===k||p.key==='q4'
  const a=p.trades.filter(r=>!r.snapshot),s=sum(p.trades.filter(r=>r.snapshot),r=>r.pnl)
  return `<h2>交割核算与未结项</h2><div class="recon">
  ${arr([['成交与跨期持仓',sum(a,r=>r.pnl)],...(show('12')?[['截图显示合计',s]]:[]),['未分配差额',p.residual],['权益变化',p.change]],([s,n])=>`<div>${s} ${amt(n)}</div>`)}</div>
  ${show('10')?`<p><b>10 月 · 费用缺口 −53.62 元</b>　9/30 闽东按市值 1,709 元转入。10/23 原周报按费用前估算 10,487.86 元，下周期初核为 10,413.75 元。全周变化由 −636.00 调至 −710.11 元，差额 −74.11 元在 23 日衔接，不能全归当日。后周交割补齐四笔费用 20.49 元，另外九笔未补净额，余差不摊给个股。</p>
  <p><b>成交时间</b>　10/19 至 23 日优先取后周交割，其次取成交日历。委托与成交不同的，逐笔并列。大业 10/30 的 200 股以 3,904 元市值转入 11 月。</p>`:''}
  ${show('11')?`<p><b>11 月 · 月度差额 0.00 元</b>　大业 11/2 净收 3,502.21 元，本月贡献 −401.79 元。华东 11/20 四笔卖出合计费用 24.05 元按资产衔接，只扣一次。11/23 日出东方成交价与五分钟行情不符，金额按交割，买点待核。11/27 截图市值比持仓推算多 12 元，30 日空仓抵销，保留两天账户原值。</p>`:''}
  ${show('11')||show('12')?`<p><b>跨月周</b>　11/30 至 12/04 全周 +749.91 元，其中 11/30 空仓收盘，贡献 +651.68 元。12/01 至 04 日贡献 +98.23 元。季度只算一篇。</p>`:''}
  ${show('12')?`<p><b>12 月 · 截图差额 +0.73 元</b>　12/11 两笔卖出已由次周补核。18 日现金 10,697.04 元、浙大网新 200 股市值 1,718 元。首开余 0 股，显示 +1,865.68 元，浙大显示 +76.98 元。加上当周前三轮 −405.26 元，合计 +1,537.40 元，与周权益变化 +1,538.13 元差 0.73 元。两项显示值不再加持仓市值，不计作已核实平仓收益。</p>
  <p>12/03、11、18 日按相邻收盘权益分别变动 −482.27、+23.57、+1,103.49 元。券商界面分别为 −600.00、+39.00、+1,118.98 元。差异保留，未推定为费用。12/18 三笔成交已补，12/25 空仓。</p>`:''}`
}
function build(p){
  const {key:k,ts,series,last,first}=p,v=reviews[k],q=k==='q4',stage=q||k==='12'
  const label='2026 年 '+name(k)+(stage?' 阶段复盘':' 交易复盘')
  const nav=[['overview',q?'季度概览':'本月概览'],['balance','权益与仓位'],['weeks','周度来源'],['ranking','盈亏排行'],['core','核心与阶段'],['wrong','共性问题'],['rules','落地铁律'],['map','买卖点地图'],['fills','成交明细'],['basis','核算口径']]
  const quick=arr(keys,k2=>link('../2026-'+k2+'/index.html',name(k2),k===k2?'sel':''))
  const sorted=p.stocks.toSorted((a,b)=>a.rows[0].date.localeCompare(b.rows[0].date))
  const knownFees=sum(ts,t=>t.fee||0)+(p.weeks.some(w=>w.w===5)?aggregateFee:0)
  const monthly=q?`<section><h2>三个月的盈亏从哪里来</h2><div class="compare">${arr(ps.slice(0,3),m=>`<a href="../2026-${m.key}/index.html"><b>${name(m.key)}${m.key==='12'?'至 25 日':''} ↗</b>${amt(m.change)}<span>${sign(m.rate)} · ${m.ts.length} 笔<br>最大回撤 ${pct(m.dd)}</span><p>${reviews[m.key].title}</p></a>`)}</div>
  <h3>同一只票，下一轮条件变了吗？</h3>${tbl('个股|首轮|后轮|两轮合计|关键变化',['000678','002578','002685','603960','000158','600376'].map((c,i)=>{const s=p.stocks.find(t=>t.code===c);return [link(lookup(s),s.name),...s.rs.map(r=>amt(r.pnl)),amt(s.pnl),['六板兑现后同价追回','主升切换为抱团','弱市抢先转为反包后参与','主升转为老龙反抽','做 T 预案缺平开转弱分支','前轮清仓后隔日买回，重新判断题材'][i]]}))}</section>`:''
  const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${label} · 交易复盘</title><link rel="stylesheet" href="../q4-2026.css"><script src="../q4-2026.js" defer></script></head><body>
  <header><div>${link('../index.html','← 月度 / 季度复盘')}<nav>${quick}</nav></div></header>
  <div class="shell"><aside class="rail"><button aria-expanded="false" id="menu">本页目录　☰</button><nav id="nav"><strong>2026 / ${name(k)}</strong>${arr(nav,([id,s],i)=>link('#'+id,'<small>'+String(i+1).padStart(2,'0')+'</small>'+s))}
  <hr>${link('../index.html','月/季导航')}${link('../../weekly-trading-review/index.html','周度主页')}${link('../../index.html','总首页')}</nav></aside>
  <main><section class="hero" id="overview"><div class="row"><h1>${label}</h1><small>${dateRange(series[0].date,last.date)} · ${p.weeks.length} 篇周报</small></div>
  <h2>${v.title}</h2><p>${v.lead}</p>
  <div class="metrics">${arr([['期末权益',money(last.equity),'期初 '+money(first.equity)],['权益变化',amt(p.change),sign(p.rate)],['最大收盘回撤',pct(p.dd),dateRange(p.peak.date,p.low.date)],['已核成交明细',ts.length+' 笔',p.stocks.length+' 只 · '+series.length+' 个交易日']],([s,n,t])=>`<div><small>${s}</small><strong>${n}</strong><span>${t}</span></div>`)}</div>
  ${stage?'<p class="cut">截至 2026/12/25，周五空仓。12/18 三笔已补，现金差额 0.73 元单列。</p>':''}
  <div class="actions">${link('#ranking','查看大额盈亏 ↓')+link('#fills','逐笔交割 ↓')+link('#basis','核账差异 ↓')}</div></section>
  ${monthly}<section id="balance">${account(p)}</section><section id="weeks">${sources(p)}</section><section id="ranking">${ranking(p)}</section>
  <section id="core"><h2>${q?'各阶段':'本月'}真正应该做的核心票</h2><p class="help">按周报当时信息与事后反思区分。未成交候选只用于检查选股，不计模拟收益。</p>
  ${arr(v.stages,([time,n,a,b])=>`<div class="stage"><small>${time}</small><div><h3>${n}</h3><p>${a}</p><p class="muted">${b}</p></div></div>`)}
  <h3>按十个步骤复查交易</h3><ol class="chain">${arr(stepNames,(s,i)=>`<li><b>${s}</b><span>${v.steps[i]}</span></li>`)}</ol></section>
  <section id="wrong">${analysis(p,v)}</section><section id="rules">${rules(p,v)}</section>
  <section id="map"><h2>买卖点地图</h2><p class="help">按成交时点落在对应五分钟区间内，竞价并入首根。同一根内多笔按下方时间逐笔列出。B 为买，S 为卖，量柱按当日同比例缩放。缺行情只列成交，缺逐笔不绘制买卖点。</p>
  <div class="actions"><button id="sort">按首次成交排序</button><button id="toggle">展开全部个股</button></div><div id="stocks" data-order="${sorted.map(s=>'stock-'+s.code).join(',')}">${arr(p.stocks,s=>breakdown(p,s))}</div></section>
  <section id="fills"><h2>全部成交明细 · ${ts.length} 笔</h2><p>买入 ${ts.filter(t=>t.buy).length} 笔，共 ${money(sum(ts,t=>t.buy?t.amount:0))} 元。卖出 ${ts.filter(t=>!t.buy).length} 笔，共 ${money(sum(ts,t=>t.buy?0:t.amount))} 元。已核费用合计 ${money(knownFees)} 元${p.weeks.some(w=>w.w===5)?'，含四笔合并核算':''}。</p>
  <p class="help">成交额与净额之差为已知总费用。缺少净额保留空位，同时间同价格的分笔不合并。表格可横向滚动。</p>
  <div class="filters"><input id="query" type="search" placeholder="搜索代码、股票或 11/20" aria-label="筛选成交"><select id="side" aria-label="买入或卖出"><option value="">全部方向</option><option value="买">买入</option><option value="卖">卖出</option></select><output id="count" aria-live="polite">${ts.length} 笔</output></div>${fillTable(ts,p)}</section>
  <section id="basis">${reconciliation(p)}<div class="actions">${link('data/summary.json','核算数据 JSON')+link('#overview','回到顶部 ↑')+link('../index.html','月/季导航')}</div></section></main></div></body></html>`
  const target=path.join(base,'2026-'+k)
  assert.equal(sum(p.weeks,w=>w.pnl),p.change)
  assert.equal(p.residual,{'10':-5362,'11':0,'12':73,'q4':-5289}[k])
  assert.ok(!/undefined|NaN/.test(html))
  f.mkdirSync(path.join(target,'data'),{recursive:true})
  f.writeFileSync(path.join(target,'index.html'),html.replace(/[ \t]+$/gm,'').trimEnd()+'\n')
  const {stocks,trades,...summary}=p
  f.writeFileSync(path.join(target,'data/summary.json'),JSON.stringify({units:'金额为分，price 为元，仓位和变动率为百分数。ts 按时间排序，rowIds 是 ts 的零基索引。',...summary,
    knownFees,stocks:stocks.map(s=>({code:s.code,name:s.name,pnl:s.pnl,mode:group(s)})),
    trades:trades.map(({rows,...r})=>({...r,rowIds:rows.map(t=>ts.indexOf(t)),review:entry(r)}))},null,2)+'\n')
  console.log(k,ts.length,last.equity,p.change,p.residual,html.length)
}
ps.forEach(build)
const index=path.join(base,'index.html')
let page=f.readFileSync(index,'utf8')
page=page.replace('第四季度逐笔核到 12 月 17 日，12 月 18 日按收盘截图核账。','第四季度已核到 12 月 25 日，含 12 月 18 日补单。')
for(const [i,p] of ps.entries()){
  const k=p.key,q=k==='q4',type=q?'quarter':'month',id='period-'+k
  const re=new RegExp('<a class="'+type+'-card active" (?:id="'+id+'" )?href="(?:#'+id+'|\\./2026-'+k+'/index\\.html)">[\\s\\S]*?</a>')
  const card=`<a class="${type}-card active" id="${id}" href="./2026-${k}/index.html"><div class="card-head"><h3>${q?'2026 Q4':'2026年'+k+'月'}</h3><span class="chip${i>=2?' warn':''}">${i>=2?'阶段复盘':'月度复盘'}</span></div><p>${i>=2?'截至 12/25 ':'月末'}资产 ${money(p.last.equity)} 元<br>权益 ${signed(p.change)} 元（${sign(p.rate)}）<br>${p.ts.length} 笔成交 · ${q?p.weeks.length+' 篇周报':p.stocks.length+' 只证券'}</p></a>`
  assert.ok(re.test(page),id)
  page=page.replace(re,card)
}
page=page.replace(/<section class="panel" id="period-10">[\s\S]*?<\/section>(?=<\/main>)/,'')
f.writeFileSync(index,page)
