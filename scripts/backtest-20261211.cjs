// Rebuild the theoretical trading appendix using the week's archived five-minute bars.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const dir = path.resolve(__dirname, '../2026-12-07_2026-12-11');
const initial = 1036332; // cash and prices are in fen
const cents = n => Math.round(n * 100);
const stocks = [
  {code:'000158', name:'常山北明', base:200, lot:100},
  {code:'002197', name:'证通电子', base:500, lot:200},
];
function simulate(stock, {band=2, slip=0, stopFriday=false, halt=true, immediate=false}={}) {
  const {base, lot, code} = stock;
  const {bars, priorClose} = require(path.join(dir, 'data', code+'-5m.json'));
  assert.equal(bars.length, 240);
  let ref = cents(priorClose), shares = base, cash = initial - base*ref;
  let peak = initial, drawdown = 0, stopped = null, fees = 0, equity = initial;
  const days = [];
  for (let d=0; d<5; d++) {
    const rows = bars.slice(48*d,48*(d+1));
    const date = '2026-12-'+String(7+d).padStart(2,'0');
    const trades = [], before = equity;
    let free = shares, bought = false, sold = false;
    const blocked = new Set();
    for (let i=0; i<rows.length; i++) {
      const b = rows[i], price = cents(b.close);
      assert.equal(b.day.slice(0,10),date);
      assert(b.volume>0 && (!i || b.day>rows[i-1].day));
      equity = cash + shares*price;
      peak = Math.max(peak,equity);
      drawdown = Math.max(drawdown, 1-equity/peak);
      if (!stopped && equity*100<=peak*95) stopped = b.day.slice(5,16);
      if ((!i && !immediate) || i===47) continue;
      const prev = immediate ? price : cents(rows[i-1].close);
      const buy = prev*100<=ref*(100-band) && (immediate || price>prev);
      const sell = prev*100>=ref*(100+band) && (immediate || price<prev);
      if (!(buy || sell) || (buy ? bought : sold)) continue;
      if (buy && ((halt && stopped) || (stopFriday && d===4))) {blocked.add('禁买');continue;}
      if (buy ? shares>=base+lot : shares<=base-lot || free<lot) {blocked.add('仓限');continue;}
      // Only use the next bar's opening print. A lunch-break signal fills at 13:00.
      const next = rows[i+1], open = cents(next.open);
      if ((buy ? open>ref : open<ref)) {blocked.add('越过零轴');continue;}
      const gross = open*lot;
      const fee = 500 + (buy ? 0 : Math.round(gross/2000)) + slip*lot;
      if (buy && cash<gross+fee) {blocked.add('现金不足');continue;}
      if (buy) {bought=true;shares+=lot;cash-=gross+fee;}
      else {sold=true;free-=lot;shares-=lot;cash+=gross-fee;}
      fees+=fee;
      trades.push({side:buy?'买':'卖',signal:b.day.slice(11,16),barEnd:next.day.slice(11,16),
        trigger:prev,confirm:price,open,qty:lot,fee,cash,shares});
      assert(cash>=0 && free>=0 && shares>=0);
    }
    const close = cents(rows.at(-1).close);
    const hold = base*(close-cents(priorClose));
    const pair = trades.length===2 ? trades.reduce((sum,t)=>sum+(t.side==='卖'?1:-1)*t.open*lot-t.fee,0) : null;
    days.push({date,ref,close,trades,blocked:[...blocked],pair,cash,shares,equity,
      dayPnl:equity-before,pnl:equity-initial,hold,extra:equity-initial-hold});
    ref = close;
  }
  const {pnl,hold,extra} = days.at(-1);
  const pairs = days.filter(d=>d.pair!==null);
  return {band,slip,stopFriday,halt,immediate,days,fees,shares,pnl,hold,extra,drawdown,
    stopped,count:pairs.length,spread:pairs.reduce((s,d)=>s+d.pair,0)};
}
const scenarios = {
  '转折 ±2%':{}, '转折 ±2.5%':{band:2.5}, '转折 ±3%':{band:3},
  '触线 ±2% 不等转折':{immediate:true},'双边各滑 0.01 元':{slip:1},
  '周五只卖不买':{stopFriday:true},'±3% 周五只卖不买':{band:3,stopFriday:true},
  '不设 5% 禁买':{halt:false}
};
const results = stocks.map(stock=>({...stock, runs:Object.fromEntries(
  Object.entries(scenarios).map(([key,opts])=>[key,simulate(stock,opts)]))}));
module.exports = {results,initial,simulate};

function render() {
  const money = n => (n/100).toFixed(2);
  const signed = n => (n>0?'+':'')+money(n);
  const pct = n => (n*100).toFixed(2)+'%';
  const main = s => s.runs['转折 ±2%'];
  const actual = simulate({...stocks[1],base:1000});
  const table = (header,rows)=>`<div class="table-wrap"><table><thead><tr>${header.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const daily = (s,r)=>table(['日期','前收','确认时刻 → 下根开价','日内 T 净额','当日盈亏','收盘股数','收盘权益'],r.days.map(d=>[
    d.date.slice(5),money(d.ref),d.trades.map(t=>`${t.signal} → ${t.side} ${money(t.open)} × ${s.lot}`).join('<br>')||'无成交',
    d.pair===null?'未配对':signed(d.pair),signed(d.dayPnl),d.shares,money(d.equity)]));
  const curve = r=>{
    const series = ['pnl','hold'].map(key=>[0,...r.days.map(d=>d[key])]);
    const hi=Math.ceil(Math.max(...series.flat())/10000)*10000,lo=Math.floor(Math.min(...series.flat())/10000)*10000;
    const y=n=>32+134*(hi-n)/(hi-lo);
    return `<svg viewBox="0 0 500 202" role="img" aria-label="累计盈亏，深蓝为模拟，灰色虚线为持有不动">
    ${[...new Set([hi,0,lo])].map(v=>`<path d="M56 ${y(v)}H488" stroke="#d4dee8"/><text x="50" y="${y(v)+4}" text-anchor="end">${v/100}</text>`).join('')}
    ${series.map((p,i)=>`<polyline fill="none" stroke="${i?'#76889e':'#10578e'}" stroke-width="3" stroke-dasharray="${i?'6 4':'none'}" points="${p.map((n,j)=>`${65+80*j},${y(n)}`).join(' ')}"/>`).join('')}
    ${series[0].map((v,i)=>`<circle cx="${65+80*i}" cy="${y(v)}" r="4" fill="#10578e"/><text x="${65+80*i}" y="191" text-anchor="middle">${i?'12/'+(6+i):'起点'}</text>`).join('')}</svg>`;
  };
  const section = `<section class="panel" id="backtest"><span class="eyebrow">12.07–12.11 · 独立模拟，不计入实盘</span>
<h2>常山北明和证通电子，等转折再做 T 会怎样？</h2>
<p><b>常山赚在跨日，证通前三天才真正做成了日内 T。</b> 两个账户各从 10,363.32 元起算，分别预留约一半现金。下面用 ±2% 观察、五分钟收盘转向作为主方案。模拟与持有基准都以周五收盘估值，未强制清仓，两个账户不能相加。</p>
${table(['独立账户','底仓 / 每次','模拟周盈亏','周收益率','持有不动','比持有多赚','日内 T','最大回撤'],results.map(s=>{
  const r=main(s);return [s.name,s.base+' / '+s.lot+' 股',signed(r.pnl),pct(r.pnl/initial),signed(r.hold),signed(r.extra),r.count+' 次',pct(r.drawdown)];
}))}
<p class="notice"><b>回到实际起点，证通的结果反过来了。</b> 周初实际有证通 1,000 股、现金 243.32 元，没有常山底仓。只模拟证通、每次仍做 200 股，周一早盘现金不够，09:45 已触及模拟禁买线。全周只有一次卖出，余 800 股。模拟盈利 ${money(actual.pnl)} 元，持有不动盈利 ${money(actual.hold)} 元，反而少赚 ${money(-actual.extra)} 元。预留现金的版本不能算作实盘错失利润。</p>
<p><b>读表：</b>时刻是信号确认时间，价格取下一根五分钟线开盘。深蓝实线为模拟累计盈亏，灰虚线为持有不动，单位为元。日内 T 净额只计同一天等量买卖，已包含在当日盈亏中。</p>
${results.map((s,i)=>{
  const r=main(s);
  return `<h3>${s.name} · ${s.code}</h3>
<p>${i?'周一、周二、周三都先买后卖，按每次 200 股，三次合计净赚 560.64 元。周三 14:45 触及禁买线，周四卖掉 200 股后没再接回。剩下的 205.83 元相对收益来自减仓后避开的下跌，已扣卖出费用。':'周一低吸、周二高抛，周三低吸、周四高抛，两次跨日差价扣费后合计 185.49 元。周四 10:45 采样回撤达到 5.01%，之后停止买入。周五再卖 100 股，相比持有多保留 223.69 元。这五天没有一次日内配平。'}</p>
<div class="bt-curve">${curve(r)}</div>${daily(s,r)}
<p>全周费用 ${money(r.fees)} 元，周末余 ${r.shares} 股。<a href="data/${s.code}-5m.json">五分钟行情快照</a> · <a href="#replay-${s.code}">对照实盘成交</a></p>`;
}).join('')}
<h3>同一周，换个条件会怎样？</h3>
<p>下表都是全周账户盈亏，括号里是日内配对次数。除标明的条件外，均沿用主方案。±3% 时常山做成了两次日内 T，周收益反而少了 32.02 元。多做成几次，不代表一周赚得更多。</p>
${table(['条件','常山北明','证通电子'],Object.keys(scenarios).map(k=>[k,...results.map(s=>signed(s.runs[k].pnl)+'（'+s.runs[k].count+' 次）')]))}
<p>两个主方案周五前都已触发禁买，所以另设“周五只卖不买”没有改变结果。±3% 的常山没有触线，若周五不接回，周收益会增加 64 元。这只是按事后退潮判断做的对照，不代表盘前就能识别退潮。</p>
<details><summary>回测细则、模拟成交与可复算数据</summary>
<ol><li>底仓按 12/04 收盘价计入，不收初始建仓费。常山 200 股 × 24.19 元，允许持有 100 至 300 股；证通 500 股 × 10.12 元，允许持有 300 至 700 股。各自每天最多一买一卖，只卖隔夜可卖股数，不借钱，不为配对强行成交。未配对仓位跨日保留。实际起点对照只改变证通底仓为 1,000 股，现金不足不能买。</li>
<li>每日重新观察，连续两根五分钟线的第一根收盘相对昨收跌幅达到阈值、第二根收盘抬高，下一根开盘不高于昨收才低吸；涨幅达到阈值后收盘转低，下一根开盘不低于昨收才高抛。上午最后一个信号接下午开盘，收盘信号不顺延。触线版本不等第二根确认。用下一根开盘价是理论假设，不保证能在该价成交。</li>
<li>按本周深市交割估算每笔佣金 5 元，卖出另计成交额的 0.05%，逐笔四舍五入到分。默认不计滑点，滑点对照按每股每边多付 0.01 元。按五分钟收盘权益和周初账户值计算周内高点回撤；达到 5% 后保守地禁买至周末，仍可减仓。未模拟例外放行，也不把它当成真实账户触线时间。</li>
<li>只有两只事后选定的股票、五个交易日，没有量化大盘、海外链对流、板块梯队、五日线筛选或盘口承接，不能验证完整交易体系。最后一根收盘按市值计价，不扣假设清仓成本。</li></ol>
<h3>证通电子 · 按实际周初底仓单独模拟</h3>${daily(stocks[1],actual)}
<p><a href="data/t-backtest.json">全部情景与逐笔明细（金额单位：分）</a> · <a href="../scripts/backtest-20261211.cjs">复算脚本</a> · <a href="https://www.szse.cn/lawrules/rule/trade/current/t20260424_620190.html">深交所交易规则</a></p></details></section>`;
  const filename = path.join(dir,'index.html');
  let html = fs.readFileSync(filename,'utf8').replace(/\r\n/g,'\n');
  if (!html.includes('id="backtest"')) {
    html = html.replace('<a href="#account">','<a href="#backtest">高抛低吸回测</a><a href="#account">')
      .replace('</head>','<style>#backtest table{min-width:max-content}#backtest .bt-curve{max-width:680px;margin:0 auto}#backtest svg{width:100%;font:15px system-ui;fill:#51637a}#backtest summary{color:#10578e;font-weight:700}#backtest h3{margin-top:28px}</style></head>');
  }
  html = html.replace(/(?:<section class="panel" id="backtest">[\s\S]*?<\/section>\s*)?(?=<section class="panel" id="account">)/,section+'\n');
  assert.equal(html.split('id="backtest"').length,2);
  assert.equal(html.split('href="#backtest"').length,2);
  fs.writeFileSync(filename,html);
  fs.writeFileSync(path.join(dir,'data/t-backtest.json'),JSON.stringify({unit:'fen',initial,results,actualStart:actual},null,2)+'\n');
}
if (require.main===module) render();
