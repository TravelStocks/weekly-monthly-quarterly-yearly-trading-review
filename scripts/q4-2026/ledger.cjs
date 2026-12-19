// Rebuild each natural month from the ten archived reports. Monetary arithmetic uses cents.
const f=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const root=path.resolve(__dirname,'../..')
const D=f.readdirSync(root).filter(d=>/^2026-1\d-\d\d_2026-1\d-\d\d$/.test(d)&&d<='2026-12-14_2026-12-18').sort()
assert.equal(D.length,10)
const get=p=>JSON.parse(f.readFileSync(path.join(root,p),'utf8').replace(/^\uFEFF/,''))
const getW=(i,s='summary')=>get(D[i]+'/data/'+s+'.json')
const S=D.map((_,i)=>getW(i))
const A=[S[0].transactions,getW(1,'statement').trades,S[2].trades,getW(3,'trades-partial').trades,
  [...getW(4,'trades-partial').trades,...getW(4,'friday-trades').trades],getW(5,'input').trades,
  getW(6,'input').trades,getW(7,'input').trades,[...getW(8,'trades').trades,...getW(9,'input').carryOnly.filter(t=>t.date==='2026-12-11')],getW(9,'input').trades]
const calendar=get('large-loss-review/calendar-trades.json').rows
const cents=v=>Math.round(Number(v)*100),sum=(a,fn)=>a.reduce((n,r)=>n+fn(r),0)
const days=S.flatMap((s,w)=>(s.account||s.partialAccount||s).days.map(d=>{
  const fix=d.date==='2026-10-23',x=fix?S[2].account.opening:d
  return {w,date:d.date,equity:cents(x.equity),cash:cents(x.cash),mv:cents(x.marketValue??x.market),pos:x.position,
    note:fix?'以次周期初校正全周':w===1?'费用前估算':({'2026-11-27':'截图市值差 12 元','2026-11-30':'空仓，跨月周拆分','2026-12-03':'界面显示 −600 元','2026-12-11':'界面 +39 元，后补两笔','2026-12-18':'仅截图，界面 +1,118.98 元'})[d.date]||''}
}))
const index=d=>days.findIndex(x=>x.date===d)
const prev=d=>index(d)>0?days[index(d)-1]:{date:'2026-09-30',equity:1014432,mv:170900}
const fills=A.flatMap((rows,w)=>rows.map(t=>{
  const {date,code,name,side,qty,price}=t,buy=side.includes('买')
  const match=x=>x.date===date&&x.code===code&&x.qty===qty
  const ref=w===1?S[2].reference.find(x=>match(x)&&x.side===side):null
  const options=w===1?calendar.filter(x=>match(x)&&x.side===(buy?'buy':'sell')):[]
  const cal=options.find(x=>x.time===t.time)||(options.length===1?options[0]:null)
  if(w===1)assert.ok(ref||cal,'Ambiguous execution time '+name+' '+date)
  const time=ref?.time||cal?.time||t.time
  const amount=cents(t.amount),flow=ref?.net??t.net??t.cashFlow,net=flow==null?null:cents(flow)
  const fee=net==null?null:(buy?-amount:amount)-net
  assert.ok(fee===null||fee>=0)
  const note=[ref?'后周交割补核':cal?'成交日历':'',time!==t.time?'委托 '+t.time:'',date==='2026-12-11'?'次周交割补录':'',net==null?(w===5?'四笔合扣 24.05':'费用缺失'):''].filter(Boolean).join(' · ')
  return {w,date,time,code,name,side,buy,qty,price,amount,net,fee,note}
})).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time))
assert.equal(fills.length,125)
const b5={}
function collect(code,bars,date){
  for(const t of bars){
    const stamp=t.dt||t.day||'',d=date||t.date||stamp.slice(0,10),time=(t.time||stamp.slice(11)).slice(0,5)
    const v=[time,...[t.open,t.high,t.low,t.close,t.volume].map(Number)]
    if(!time||!v.slice(1).every(Number.isFinite))continue
    ;(b5[code+d]??={})[time]=v
  }
}
D.forEach((d,i)=>{
  for(const file of f.readdirSync(path.join(root,d,'data')).filter(x=>/^\d{6}-5m\.json$/.test(x))){
    const b=getW(i,file.slice(0,-5))
    collect(file.slice(0,6),b.bars||b.rows||b)
  }
})
for(const code of ['000678','603278'])collect(code,getW(2,'opportunities/'+code).bars)
collect('603278',getW(8,'daye-cycle').bars['大业股份'].intraday['2026-11-02'],'2026-11-02')
const bars=(code,d)=>Object.values(b5[code+d]||{}).sort((a,b)=>a[0].localeCompare(b[0]))
for(const t of fills){
  const b=bars(t.code,t.date).find(v=>v[0]+':00'>=t.time)
  if(b&&(t.price>b[2]||t.price<b[3]))t.note=[t.note,'成交价与五分钟区间不符，待核'].filter(Boolean).join(' · ')
}
for(const d of days){
  d.change=d.equity-prev(d.date).equity
  d.n=fills.filter(t=>t.date===d.date).length
  assert.equal(d.cash+d.mv,d.equity,d.date)
}
const friday=S[5].closed.find(t=>t.code==='002685')
const aggregateFee=sum(fills.filter(t=>t.date==='2026-11-20'),t=>t.amount)-cents(friday.net)
assert.equal(aggregateFee,2405)
const snap=S[9].fridaySnapshot.rows,carry=getW(0,'review').opening.positions[0]
const rounds=[],open={},sold={}
function start(code,name,date){
  const r={code,name,start:date,end:date,qty:0,flow:0,rows:[],missing:false,again:sold[code]!=null&&index(date)-index(sold[code])<=1}
  rounds.push(r)
  return open[code]=r
}
Object.assign(start(carry.code,carry.name,carry.date),{qty:carry.qty,flow:-cents(carry.cost)})
for(const t of fills){
  const r=open[t.code]||start(t.code,t.name,t.date)
  r.rows.push(t)
  r.qty+=t.qty*(t.buy?1:-1)
  r.flow+=t.net??t.amount*(t.buy?-1:1)
  if(t.net==null&&t.w!==5)r.missing=true
  assert.ok(r.qty>=0,t.name)
  r.end=t.date
  if(!r.qty){
    if(t.date==='2026-11-20')r.flow-=aggregateFee
    sold[t.code]=t.date
    delete open[t.code]
  }
}
assert.deepEqual(Object.keys(open),['600376'])
for(const item of snap){
  const r=open[item.code]||start(item.code,item.name,'2026-12-18')
  Object.assign(r,{end:'2026-12-18',qty:item.qty,snapshot:true,display:cents(item.displayedPnl),again:false})
}
function period(key){
  const inPeriod=d=>key==='q4'||d.slice(5,7)===key
  const daily=days.filter(d=>inPeriod(d.date)),ts=fills.filter(t=>inPeriod(t.date)),first=prev(daily[0].date),last=daily.at(-1)
  const trades=rounds.filter(r=>r.end>=daily[0].date&&r.start<=last.date).map(r=>{
    const rows=r.rows.filter(t=>inPeriod(t.date))
    const incoming=r.start<daily[0].date,outgoing=r.end>last.date
    const start=incoming?first.date:r.start,end=outgoing?last.date:r.end
    let pnl=sum(rows,t=>t.net??(t.buy?-1:1)*t.amount)
    if(r.end==='2026-11-20')pnl-=aggregateFee
    if(incoming)pnl-=first.mv
    if(outgoing)pnl+=last.mv
    if(r.snapshot)pnl=r.display
    const note=r.snapshot?'截图显示，未核成交':r.missing?'部分费用缺失':outgoing?'含期末持仓市值':incoming?'按期初市值起算':end==='2026-11-20'?'按四卖合计净额':'已平仓'
    return {code:r.code,name:r.name,start,end,pnl,note,snapshot:!!r.snapshot,again:r.again&&!incoming,rows}
  })
  const change=last.equity-first.equity,residual=change-sum(trades,r=>r.pnl)
  const stocks=[...new Set(trades.map(r=>r.code))].map(code=>{
    const rs=trades.filter(r=>r.code===code)
    return {code,name:rs[0].name,pnl:sum(rs,r=>r.pnl),rs,rows:rs.flatMap(r=>r.rows)}
  }).sort((a,b)=>Math.abs(b.pnl)-Math.abs(a.pnl))
  let high=first,peak=first,low=first,dd=0
  const series=daily.map(d=>{
    if(d.equity>high.equity)high=d
    const draw=(1-d.equity/high.equity)*100
    if(draw>dd){dd=draw;peak=high;low=d}
    return {...d,draw}
  })
  const weeks=[...new Set(daily.map(d=>d.w))].map(w=>{
    const a=daily.filter(d=>d.w===w)
    return {w,dir:D[w],from:a[0].date,to:a.at(-1).date,pnl:sum(a,d=>d.change),equity:a.at(-1).equity,n:sum(a,d=>d.n)}
  })
  return {key,first,last,change,residual,rate:100*change/first.equity,dd,peak,low,avg:sum(daily,d=>d.pos)/daily.length,heavy:daily.filter(d=>d.pos>=90).length,series,weeks,stocks,trades,ts}
}
module.exports={period,root,getW,sum,bars,aggregateFee}
