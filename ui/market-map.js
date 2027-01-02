(() => {
  'use strict';
  const account=window.reviewData, market=window.marketDays;
  const el=id=>document.getElementById('mm-'+id);
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
  const pct=(n,signed=false)=>Number.isFinite(n)?(signed&&n>0?'+':'')+n.toFixed(2)+'%':'待核';
  const short=date=>date.slice(5).replace('-','/');
  const stamp='review.market.roles.v1';
  let tags={};
  try { tags=JSON.parse(localStorage.getItem(stamp))||{}; } catch {}
  const roles={rise:'主升',sync:'共振',defense:'防御',other:'其他',unknown:'待核'};
  const stages=['偏弱','中等','偏强'];
  const colors={'偏弱':'var(--down)','中等':'#7185a2','偏强':'var(--up)','待核':'var(--edge)'};
  let after=false;
  const clock=()=>after?'收盘':'盘前';
  const pending={state:'待核',trend:'待核',reason:'历史不足',mood:'待核',signals:[]};
  const byDate=new Map(account.days.map(d=>[d.date,d]));
  const equity=new Map([...account.weekly,...account.series].map(d=>[d.date,d.asset]));
  const positions=new Map(account.series.map(d=>[d.date,d.position]));
  const dates=Object.keys(market).sort();
  const days=dates.map((date,i)=>{
    const {close,change,leaders,audit}=market[date];
    const d=byDate.get(date), position=positions.get(date), prev=positions.get(dates[i-1]);
    const before=market[dates[i-1]], today=market[date];
    const buys=d.trades.filter(t=>t.side==='buy').map(t=>{
      const fills=account.records.filter(f=>f.date===date&&f.side==='buy'&&f.code===t.code);
      const asset=equity.get(dates[i-1]);
      const invested=asset>0&&fills.reduce((n,f)=>n+f.qty,0)===t.qty&&fills.every(f=>Number.isFinite(f.gross))
        ?fills.reduce((n,f)=>n+f.gross,0)*100/asset:null;
      const info=audit[t.code];
      const possible=change>0&&info?.theme!=='其他概念'&&leaders.some(([name])=>name===info?.theme);
      return {...t,key:date+':'+t.code,invested,possible,theme:info?.theme,base:info?.mode==='main-rise'?'rise':'unknown'};
    });
    const sells=d.trades.filter(t=>t.side==='sell');
    return {date,close,change,leaders,position,prev,buys,sells,before,today,
      amount:d.amount, rate:d.rate,
      get snapshot(){return after?today:before;},
      get timing(){return this.snapshot?.timing||pending;},
      get stage(){return this.timing.state;},
      delta:Number.isFinite(prev)&&Number.isFinite(position)?position-prev:null};
  });
  for(const month of [...new Set(dates.map(d=>d.slice(0,7)))].reverse())
    el('range').add(new Option(month.replace('-',' 年 ')+' 月',month));
  const role=t=>Object.hasOwn(roles,tags[t.key])?tags[t.key]:t.base;
  const limit=()=>Number(el('limit').value);
  const heavy=d=>d.position>=limit();
  const big=t=>t.invested>=limit();
  const attack=t=>['rise','sync'].includes(role(t));
  const tests={
    cross:d=>d.buys.length&&Number.isFinite(d.prev)&&d.prev<limit()&&heavy(d),
    sync:d=>d.buys.some(t=>t.possible),
    heavy, in:d=>d.buys.length&&d.delta>0, out:d=>d.sells.length&&d.delta<0,
    cash:d=>d.position===0, attack:d=>d.buys.some(attack),
    defense:d=>d.buys.some(t=>role(t)==='defense'), review:d=>d.buys.some(t=>role(t)==='unknown')
  };
  let shown=[],active=0,step=0;
  const chartBox=el('chart');
  const cash=n=>Number.isFinite(n)?(n>0?'+':'')+n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'待核';
  const tone=n=>n>0?'gain':n<0?'loss':'';
  const net=rows=>rows.every(d=>Number.isFinite(d.amount))?rows.reduce((n,d)=>n+Math.round(d.amount*100),0)/100:null;
  function summary(){
    const profit=net(shown);
    const held=shown.filter(d=>Number.isFinite(d.position));
    el('total').innerHTML=`账户盈亏 <b class="${tone(profit)}">${cash(profit)} 元</b>　均仓 <b>${held.length?pct(held.reduce((n,d)=>n+d.position,0)/held.length):'待核'}</b>`;
    el('summary').innerHTML=stages.map(stage=>{
      const sample=shown.filter(d=>d.stage===stage), known=sample.filter(d=>Number.isFinite(d.position));
      const count=fn=>sample.filter(fn).length;
      const avg=known.length?pct(known.reduce((n,d)=>n+d.position,0)/known.length):'待核';
      const down=stage==='偏弱';
      const purchases=sample.filter(d=>d.buys.length);
      const special=down?tests.defense:tests.attack;
      const label=down?'防御':'主升或共振';
      const taggedHeavy=count(d=>d.buys.some(t=>big(t)&&(down?role(t)==='defense':attack(t))));
      return `<div style="--stage:${colors[stage]}"><h3>${stage}<small>${sample.length} 天 · 仓位已知 ${known.length} 天</small></h3>
        <p>账户盈亏 <b class="${tone(net(sample))}">${sample.length?cash(net(sample))+' 元':'暂无'}</b></p>
        <p>平均仓位 <b>${avg}</b>　重仓 <b>${known.length?known.filter(heavy).length+' 天 · '+Math.round(100*known.filter(heavy).length/known.length)+'%':'待核'}</b></p>
        <p>${known.length?(down?'降仓 '+count(tests.out)+' 天':'加仓 '+count(tests.in)+' 天')+' · 空仓 '+count(tests.cash)+' 天':'仓位变动与空仓天数待核'}</p>
        <p>${purchases.length} 天有买入 · 已标${label} ${count(special)} 天</p>
        <p>${label}重买 ${purchases.some(d=>d.buys.some(t=>Number.isFinite(t.invested)))?taggedHeavy+' 天':'待核'} · 角色待核 ${count(tests.review)} 天</p></div>`;
    }).join('');
    const weak=shown.filter(d=>d.stage==='偏弱'&&Number.isFinite(d.position));
    const crossings=weak.filter(tests.cross);
    const unverified=shown.filter(d=>d.stage==='待核');
    el('focus').innerHTML=`<b>${clock()}偏弱 · ${weak.length} 天有仓位记录</b>
      <span>收盘重仓 <strong>${weak.length?weak.filter(heavy).length:'待核'}</strong></span>
      <span>转重仓 <strong>${weak.length?crossings.length:'待核'}</strong></span>
      <span>收盘空仓 <strong>${weak.length?weak.filter(tests.cash).length:'待核'}</strong></span>
      <small>${short(shown[0].date)} 至 ${short(shown.at(-1).date)} · 天时待核 ${unverified.length} 天</small>`;
    const opportunities=shown.filter(d=>[stages[1],stages[2]].includes(d.stage)&&tests.sync(d));
    const links=rows=>rows.map(d=>`<button data-jump="${d.date}">${short(d.date)}</button>`).join(' ');
    el('cross').innerHTML=`<div>${clock()}偏弱，买入后转重仓 · ${crossings.length} 天　${links(crossings)}</div>
      <div>${clock()}中等或偏强，买到共振候选 · ${opportunities.length} 天　${links(opportunities)}</div>`;
    if(!shown.some(d=>Number.isFinite(d.position))) el('cross').firstElementChild.textContent='本月仓位待核，无法统计转重仓日期。';
    if(!shown.some(d=>d.leaders.length)) el('cross').lastElementChild.textContent='本期涨停分组缺失，共振候选待核。';
  }
  const band={'下降':'down','上升':'up','偏弱':'down','偏强':'up','亏钱明显':'down','承压':'down','回暖':'up','待核':'unknown'};
  function chart(reset=false){
    const width=chartBox.clientWidth;
    if(!width || !shown.length)return;
    const axis=width<600?62:78;
    const capacity=Math.max(1,Math.floor((width-axis)/(width<600?91:102)));
    step=(width-axis)/Math.min(shown.length,capacity);
    const size=step*shown.length;
    const prices=shown.flatMap(d=>[d.close,d.today.timing.ma5,d.today.timing.ma10]).filter(Number.isFinite);
    const top=Math.ceil(Math.max(...prices)/10)*10, low=Math.floor(Math.min(...prices)/10)*10;
    const bottom=top===low?low-10:low;
    const x=i=>step*(i+.5), y=n=>14+(top-n)*148/(top-bottom);
    const line=(read,color,weight)=>`<polyline fill="none" stroke="${color}" stroke-width="${weight}" stroke-linejoin="round" points="${shown.map((d,i)=>Number.isFinite(read(d))?x(i)+','+y(read(d)):'').join(' ')}"/>`;
    const ticks=[0,.25,.5,.75,1];
    function flags(d,i){
      const py=y(d.close);
      const badge=(label,dx,dy,color)=>`<g class="mm-marker" transform="translate(${x(i)+dx} ${py+dy})">
        <rect x="-13" y="-11" width="26" height="22" rx="4" fill="var(--${color})" stroke="var(--paper)"/>
        <text text-anchor="middle" y="5" fill="var(--paper)">${label}</text></g>`;
      const both=d.buys.length&&d.sells.length;
      const offset=py<42?25:-25;
      return (d.buys.length?badge('买',both?-15:0,offset,'up'):'')+
        (d.sells.length?badge('卖',both?15:0,offset,'down'):'');
    }
    const axisLabels=ticks.map(t=>`<span style="top:${14+t*148}px">${Math.round(top-(top-bottom)*t)}</span>`).join('');
    const plot=`<div class="mm-axis mm-price">${axisLabels}</div>
      <svg width="${size}" height="176" style="grid-column:2/-1" aria-hidden="true">
      ${shown.map((d,i)=>`<rect x="${i*step}" width="${step}" height="176" fill="${colors[d.stage]}" opacity=".07"/>`).join('')}
      ${ticks.map(t=>`<path d="M0 ${14+t*148} H${size}" stroke="var(--edge)" stroke-dasharray="4 5"/>`).join('')}
      ${line(d=>d.today.timing.ma10,'#9964cf',2)}
      ${line(d=>d.today.timing.ma5,'#cf8613',2)}
      ${line(d=>d.close,'var(--brand)',3)}
      ${shown.map((d,i)=>`<circle cx="${x(i)}" cy="${y(d.close)}" r="4" stroke="var(--paper)" stroke-width="1.5" fill="var(--brand)"/>`).join('')}
      ${shown.map(flags).join('')}</svg>`;
    const row=(label,cls,render)=>`<div class="mm-axis ${cls}">${label}</div>`+
      shown.map((d,i)=>`<div class="mm-cell ${cls}" data-col="${i}">${render(d)}</div>`).join('');
    const signal=value=>`<span class="mm-${band[value]||'neutral'}">${value}</span>`;
    const trades=items=>items.map(t=>`<span title="${esc(t.code)} · ${t.qty} 股">${esc(t.name)}</span>`).join('')||'<small>—</small>';
    const table=`<div class="mm-matrix" style="grid-template-columns:${axis}px repeat(${shown.length},${step}px)">
      ${row('交易日','mm-day',d=>`<b>${short(d.date)}</b>`)}
      ${plot}
      ${row('沪指','mm-index',d=>`${d.close.toFixed(2)} <b class="${tone(d.change)}">${pct(d.change,true)}</b>`)}
      ${row('波段','mm-state',d=>signal(d.timing.trend))}
      ${row('情绪','mm-state',d=>signal(d.timing.mood))}
      ${row(clock()+'天时','mm-overall',d=>signal(d.stage))}
      ${row('▲ 买入','mm-buy',d=>trades(d.buys))}
      ${row('▼ 卖出','mm-sell',d=>trades(d.sells))}
      ${row('收盘仓位','mm-pos',d=>{
        const alert=d.stage==='偏弱' && tests.cross(d);
        return `<b class="${alert?'mm-alert':''}">${alert?'◆ ':''}${pct(d.position)}</b>
          ${Number.isFinite(d.position)?`<i><i style="width:${Math.min(100,d.position)}%;background:${alert?'#d97706':'var(--brand)'}"></i></i>`:''}`;
      })}
      ${row('盈亏 (元)','mm-profit',d=>`<b class="${tone(d.amount)}">${cash(d.amount)}</b>`)}
      ${row('收益率','mm-rate',d=>`<b class="${tone(d.rate)}">${pct(d.rate,true)}</b>`)}
    </div>`;
    chartBox.innerHTML=table;
    if(reset)chartBox.scrollLeft=chartBox.scrollWidth;
    updateWindow();
    select(active);
  }
  function updateWindow(){
    if(!step||!chartBox.clientWidth)return;
    const begin=Math.round(chartBox.scrollLeft/step);
    const end=Math.min(shown.length-1,begin+Math.round((chartBox.clientWidth-chartBox.querySelector('.mm-axis').offsetWidth)/step)-1);
    el('window').textContent=short(shown[begin].date)+' 至 '+short(shown[end].date);
    el('prev').disabled=chartBox.scrollLeft<1;
    el('next').disabled=chartBox.scrollWidth-chartBox.scrollLeft-chartBox.clientWidth<2;
  }
  chartBox.onscroll=updateWindow;
  function page(direction){
    const delta=chartBox.clientWidth-chartBox.querySelector('.mm-axis').offsetWidth;
    chartBox.scrollLeft+=direction*delta;
    select(direction<0?Math.round(chartBox.scrollLeft/step):Math.round((chartBox.scrollLeft+delta)/step)-1);
  }
  el('prev').onclick=()=>page(-1);
  el('next').onclick=()=>page(1);
  function select(i,reveal=false){
    active=Math.max(0,Math.min(i,shown.length-1));
    const d=shown[active];
    for(const node of chartBox.querySelectorAll('.mm-selected'))node.classList.remove('mm-selected');
    for(const node of chartBox.querySelectorAll('[data-col="'+active+'"]'))node.classList.add('mm-selected');
    if(reveal)chartBox.scrollLeft=step*(active+.5)-(chartBox.clientWidth-chartBox.querySelector('.mm-axis').offsetWidth)/2;
    const change=d.delta==null?'':`（${d.delta>0?'+':''}${d.delta.toFixed(1)} 个百分点）`;
    const snapshot=(r,label,selected)=>{
      const t=r?.timing||pending;
      return `<div class="mm-snapshot ${selected?'chosen':''}" style="--signal:${colors[t.state]}">
        <b>${label} · ${t.state}</b>　沪指${t.trend} · ${t.rebound?'强修复':t.reason}
        <p>情绪${t.mood}　${t.signals.join(' / ')}</p>
        <small>涨 / 跌 ${r?.rising??'缺'} / ${r?.falling??'缺'}　跌停 ${r?.limitDown??'缺'}　连板表现 ${pct(r?.premium,true)}</small>
      </div>`;
    };
    el('readout').innerHTML=`<div class="ui-row">
      <input type="date" aria-label="查看交易日期" id="mm-date" min="${shown[0].date}" max="${shown.at(-1).date}" value="${d.date}">
      <span>沪指 ${d.close.toFixed(2)} <b class="${d.change>0?'gain':d.change<0?'loss':''}">${pct(d.change,true)}</b></span>
      <span>账户日盈亏 <b class="${tone(d.amount)}">${cash(d.amount)} 元</b></span><span>仓位 <b>${pct(d.position)}</b>${change}</span><button data-date="${d.date}">查看交割 ↗</button></div>
      <div class="mm-both">${snapshot(d.before,'盘前',!after)}${snapshot(d.today,'收盘',after)}</div>
      <p>买入：${d.buys.map(t=>esc(t.name)+'（'+roles[role(t)]+' · 投入 '+pct(t.invested)+(t.possible?' · 共振候选':'')+'）').join('、')||'无'}　卖出：${d.sells.map(t=>esc(t.name)).join('、')||'无'}</p>
      <p>盘后涨停分组：${d.leaders.map(([name,n])=>esc(name)+' '+n+' 家').join(' · ')||'待核'}　${tests.in(d)?'有买入，仓位上升':tests.out(d)?'有卖出，仓位下降':''}${heavy(d)?' · 收盘重仓':''}</p>`;
  }
  el('readout').onchange=e=>{
    const index=shown.findIndex(d=>d.date===e.target.value);
    if(index>=0)select(index,true);
    else {e.target.setCustomValidity('当前区间无该日记录');e.target.reportValidity();}
  };
  el('readout').oninput=e=>e.target.setCustomValidity('');
  function table(){
    const phase=el('stage').value, fn=tests[el('filter').value];
    const trend=el('trend').value;
    const rows=shown.filter(d=>(!trend||trend===d.timing.trend)&&(!phase||phase===d.stage)&&(!fn||fn(d))).reverse();
    el('count').textContent=rows.length+' 个交易日';
    el('table').innerHTML=rows.length?`<table><thead><tr><th>日期 / ${clock()}天时</th><th>沪指 / 涨跌</th><th>账户日盈亏 / 收益率</th><th>收盘仓位 / 变动</th><th>买入 · 投入占比 / 角色</th><th>卖出</th><th>涨停分组前二</th></tr></thead>
      <tbody>${rows.map(d=>`<tr><td><button data-date="${d.date}">${short(d.date)} ↗</button><br>${d.stage} · ${d.timing.trend} / ${d.timing.mood}</td>
        <td>${d.close.toFixed(2)}<br>${pct(d.change,true)}</td>
        <td class="${tone(d.amount)}">${cash(d.amount)} 元<br>${pct(d.rate,true)}</td><td>${pct(d.position)}<br>${d.delta==null?'待核':(d.delta>0?'+':'')+d.delta.toFixed(1)+' 个百分点'}</td>
        <td>${d.buys.map(t=>`<div class="mm-fill"><span>${esc(t.name)} ${big(t)?'<b>'+pct(t.invested)+'</b>':pct(t.invested)}${t.theme?'<br>'+esc(t.theme):''}${t.possible?' · 共振候选':''}</span>
          <select data-key="${t.key}" aria-label="${d.date} ${esc(t.name)} 题材角色"><option value="">档案 · ${roles[t.base]}</option>${Object.entries(roles).map(([key,name])=>`<option value="${key}" ${tags[t.key]===key?'selected':''}>${name}</option>`).join('')}</select></div>`).join('')||'无'}</td>
        <td>${d.sells.map(t=>esc(t.name)).join('<br>')||'无'}</td><td>${d.leaders.map(([name,n])=>esc(name)+' '+n+' 家').join('<br>')||'待核'}</td></tr>`).join('')}</tbody></table>`:'<p>当前范围没有符合条件的日期。</p>';
  }
  const from=el('from'),to=el('to'),range=el('range');
  for (const input of [from,to]){
    input.min=dates[0];input.max=dates.at(-1);
    input.onchange=()=>{range.value='custom';refresh();};
  }
  function refresh(){
    const key=range.value;
    const custom=key==='custom';
    const list=custom?days.filter(d=>d.date>=from.value&&d.date<=to.value):
      Number(key)>0?days.slice(-Number(key)):
      days.filter(d=>key==='all'||(key==='positions'?Number.isFinite(d.position):d.date.startsWith(key)));
    const error=custom&&(!from.value||!to.value)?'请填写起止日期':
      custom&&from.value>to.value?'起始日期不能晚于结束日期':
      custom&&(!from.validity.valid||!to.validity.valid)?'日期超出档案范围':
      !list.length?'区间内无交易日':'';
    el('error').textContent=error;
    for(const id of ['total','focus','board','readout','cross','summary','daily'])el(id).hidden=!!error;
    document.querySelector('#market-map .mm-key').hidden=!!error;
    if(error)return;
    shown=list;
    if(!custom){from.value=shown[0].date;to.value=shown.at(-1).date;}
    active=shown.length-1;
    summary();chart(true);table();
  }
  range.onchange=refresh;
  el('limit').onchange=()=>{summary();chart();table();};
  el('stage').onchange=el('trend').onchange=el('filter').onchange=table;
  el('clock').onclick=e=>{
    if(!e.target.dataset.clock)return;
    after=e.target.dataset.clock==='after';
    for(const b of el('clock').children)b.setAttribute('aria-pressed',String(b===e.target));
    summary();chart();table();
  };
  el('table').onchange=e=>{
    const {key}=e.target.dataset;
    if(!key) return;
    if(e.target.value) tags[key]=e.target.value; else delete tags[key];
    try { localStorage.setItem(stamp,JSON.stringify(tags)); }
    catch { el('note').textContent='无法写入浏览器，标注仅在本次打开期间有效。'; }
    summary();table();select(active);
  };
  chartBox.onclick=e=>{
    const cell=e.target.closest('[data-col]');
    if(cell)select(Number(cell.dataset.col));
    else if(e.target.closest('svg'))select(Math.floor((e.clientX-e.target.closest('svg').getBoundingClientRect().left)/step));
  };
  chartBox.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    select(e.key==='Home'?0:e.key==='End'?shown.length-1:active+(e.key==='ArrowLeft'?-1:1),true);
  };
  document.getElementById('market-map').onclick=e=>{
    if(e.target.dataset.jump){
      select(shown.findIndex(d=>d.date===e.target.dataset.jump),true);
      el('readout').scrollIntoView({block:'nearest'});
    }
    const date=e.target.dataset.date;
    if(date) document.getElementById('ui-main').dispatchEvent(new CustomEvent('review-day',{detail:date}));
  };
  refresh();
  new ResizeObserver(()=>{chart();if(chartBox.clientWidth&&shown.length)select(active,true);}).observe(el('chart'));
  function linkedMap(){
    if(location.hash==='#market-map') requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById('market-map').scrollIntoView({behavior:'instant'})));
  }
  window.addEventListener('load',linkedMap,{once:true});
})();
