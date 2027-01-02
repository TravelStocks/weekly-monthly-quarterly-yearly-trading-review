const fs = require('node:fs');
const path = require('node:path');
const {opening} = require('../build-heavy-loss.cjs');
const {rounds} = require('../../mode-audit/data.json');
const {days} = require('../../large-loss-review/calendar-data.json');
const root = path.resolve(__dirname,'../..');
const market = JSON.parse(fs.readFileSync(path.join(root,'ui/market-data.js'),'utf8')
  .trim().replace(/^window\.marketDays=/,'').replace(/;$/,''));
const dates = Object.keys(market).sort();
const esc = s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const pct = n=>n.toFixed(2)+'%';
const sum = (rows,key)=>rows.reduce((v,r)=>v+Math.round(r[key]*100),0)/100;
const md = date=>date.slice(5).replace('-','/');
const dayLink = date=>`<a href="../large-loss-review/index.html#day=${date}">${md(date)}</a>`;

function attack(start,end){
  const valid=[], excluded=[];
  for(const r of rounds.filter(r=>r.status==='closed' && r.end>=start && r.end<=end)){
    const base=opening(r.start);
    const sides=r.fills.map(f=>f.side==='buy'?'b':'s').join('');
    const reason=!base||!r.cost?'权益或成本缺失':!/^(b+)(s+)$/.test(sides)?'买卖交错':
      !Number.isFinite(r.pnl)||!/含费|逐笔发生金额/.test(r.pnlBasis)?'费用不全':'';
    if(reason){excluded.push(esc(r.name)+' '+md(r.end)+'：'+reason);continue;}
    if(r.cost*2>=base.equity)valid.push({...r,base});
  }
  const net=sum(valid,'pnl'), cost=sum(valid,'cost'), rate=100*net/cost;
  const value=valid.length<3?null:rate<=-5?1:rate< -1?2:rate<1?3:rate<5?4:5;
  const summary=valid.length?`${valid.length} 轮，盈利 ${valid.filter(r=>r.pnl>0).length} 轮。净盈亏 ${net.toFixed(2)} 元 ÷ 成本 ${cost.toFixed(2)} 元 = ${pct(rate)}`:'未识别到完整重仓轮次';
  const list=valid.map(r=>`<li>${dayLink(r.start)} 至 ${md(r.end)} · ${esc(r.name)} · 投入约 ${pct(100*r.cost/r.base.equity)}（${r.base.source}） · ${r.pnl.toFixed(2)} 元</li>`);
  return {value,summary,list,note:excluded.length?'未参与重仓判定：'+excluded.join('；'):' '};
}

function defense(start,end){
  const sample=[], period=days.filter(d=>d.date>=start&&d.date<=end);
  let covered=0, breadth=0;
  for(const d of period){
    const i=dates.indexOf(d.date);
    if(i<6)continue;
    const prev=market[dates[i-1]], delta=100*(prev.close/market[dates[i-6]].close-1);
    covered++;
    if(Number.isFinite(prev.declines))breadth++;
    if(delta> -1 && !(prev.declines>=30))continue;
    const buys=d.trades.filter(t=>t.side==='buy');
    const rate=d.income?.rate;
    if(!Number.isFinite(rate))continue;
    sample.push({date:d.date,rate,buys,delta,declines:prev.declines});
  }
  const n=sample.length, quiet=sample.filter(d=>!d.buys.length).length;
  const protection=sample.reduce((s,d)=>s+Math.max(0,Math.min(1,1+d.rate/2)),0);
  const value=n<3?null:Math.round(10*(1+2*(quiet+protection)/n))/10;
  const summary=n?`风险 ${n} 天，未买入 ${quiet} 天，账户跌幅 ≥ 2% 有 ${sample.filter(d=>d.rate<=-2).length} 天。少操作 ${pct(100*quiet/n)}，保全 ${pct(100*protection/n)}`:'风险日样本不足';
  const list=sample.map(d=>`<li>${dayLink(d.date)} · 前五日 ${pct(d.delta)} · 昨跌停 ${d.declines??'待核'} · ${d.buys.length?'买入 '+d.buys.map(t=>esc(t.name)).join('、'):'未买入'} · 账户 ${pct(d.rate)}</li>`);
  return {value,summary,list,note:`共 ${period.length} 个交易日，盘前指数覆盖 ${covered} 天，前日跌停家数覆盖 ${breadth} 天。缺跌停数据时只看沪指，缺指数时不计。不同阶段覆盖有差异。`};
}

function ratings(months){
  let rows='', notes='';
  for(const [name,id,calculate] of [['攻击力','attack',attack],['防守力','defense',defense]]){
    let curve='', dots='', cells='', connected=false;
    months.forEach((month,i)=>{
      const start=month==='2026-09'?'2026-08-15':month+'-01';
      const end=month==='2026-12'?'2026-12-18':month+'-31';
      const {value,summary,list,note}=calculate(start,end);
      const label=value===null?'待核':value+' 分', target=id+'-'+month;
      const title=Number(month.slice(-2))+' 月 · '+name+' · '+label;
      if(value!==null){
        const x=20+90*i, y=96-(value-1)*19;
        curve+=(connected?' L':'M')+x+','+y;
        dots+=`<circle cx="${x}" cy="${y}" r="5" fill="currentColor"><title>${title}</title></circle>`;
      }
      connected=value!==null;
      cells+=`<td><a href="#${target}" title="${esc(summary)}" aria-label="${title}">${label}</a></td>`;
      notes+=`<details id="${target}" style="scroll-margin-top:80px"><summary>${title}</summary><p>${summary}。</p><ul>${list.join('')}</ul><p>${note}</p></details>`;
    });
    rows+=`<tr data-growth="${id}"><th>${name}<small>估分</small></th><td><svg viewBox="0 0 ${40+90*(months.length-1)} 115" class="ui-spark" aria-label="${name}评分变化" role="img"><path d="${curve}" stroke="currentColor" fill="none" stroke-width="3"/>${dots}</svg></td>${cells}</tr>`;
  }
  const details=`<details id="ability-basis"><summary>攻击力与防守力 · 估分依据及逐期明细</summary>
  <p>两项单独估分，不参与原五项加权。少于 3 轮或 3 个风险日标待核，不作零分。9 月含 8/15 至 9/30，12 月截至 12/18。</p>
  <p>投入占比不是盘中仓位。分批买入或当日卖出后再开仓，累计成本可能高于开仓前一日的收盘权益。未平仓、费用未核清或轮内交错买卖的交易不计攻击力。</p>
  <p><b>攻击力：</b>单标的首次卖出前累计成本达到开仓前权益的 50%，按平仓月统计含费闭环。权益缺失时由邻近收盘权益按日盈亏推算，假设无额外出入金。整组净盈亏除以总成本，不是账户收益率。≤ −5% 为 1 分，至 −1% 以下为 2 分，−1% 至不足 1% 为 3 分，1% 至不足 5% 为 4 分，≥ 5% 为 5 分。</p>
  <p><b>防守力：</b>盘前沪指近五日跌幅 ≥ 1%，或上一交易日跌停 ≥ 30 家，满足任一即计作风险日，同日只算一次。少操作看未买入天数占比，卖出不扣分。保全按日计：账户不亏计 100%，亏 1% 计 50%，亏 2% 及以上计 0%，中间线性折算再取平均。分数 = 1 + 2 × 未买入比例 + 2 × 保全比例，盈利不抵消其他日亏损。</p>
  ${notes}</details>`;
  return {rows,details};
}
module.exports=ratings;

if(require.main===module){
  const file=path.join(root,'system/index.html');
  const html=fs.readFileSync(file,'utf8');
  const {rows,details}=ratings(['2026-05','2026-09','2026-10','2026-11','2026-12']);
  const changed=html.replace(/(<section id="growth">[\s\S]*?<tbody>[\s\S]*?)(?:<tr data-growth=[\s\S]*?)?(<\/tbody><\/table><\/div>)(?:<details id="ability-basis">[\s\S]*?<\/details><\/details>)?/,(_,head,tail)=>head+rows+tail+details);
  if(!changed.includes(details))throw Error('未找到成长曲线');
  if(process.argv.includes('--check'))require('node:assert/strict').equal(changed,html);
  else fs.writeFileSync(file,changed);
  console.log([...details.matchAll(/<summary>([^<]+ 月 · [^<]+)<\/summary><p>([^<]+)/g)].map(m=>m[1]+' '+m[2]).join('\n'));
}
