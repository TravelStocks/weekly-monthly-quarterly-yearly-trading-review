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
  const stages=['下降','横盘观察','上升'];
  const colors={'下降':'var(--down)','横盘观察':'#8796ae','上升':'var(--up)','待核':'var(--edge)'};
  const byDate=new Map(account.days.map(d=>[d.date,d]));
  const equity=new Map([...account.weekly,...account.series].map(d=>[d.date,d.asset]));
  const positions=new Map(account.series.map(d=>[d.date,d.position]));
  const dates=Object.keys(market).sort();
  const days=dates.map((date,i)=>{
    const {close,change,leaders,audit}=market[date];
    const d=byDate.get(date), position=positions.get(date), prev=positions.get(dates[i-1]);
    const move=i>=6?(market[dates[i-1]].close/market[dates[i-6]].close-1)*100:null;
    const stage=move===null?'待核':move<=-1?stages[0]:move>=1?stages[2]:stages[1];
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
    return {date,close,change,leaders,position,prev,move,stage,buys,sells,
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
  let shown=[],active=0,scale;
  function summary(){
    el('summary').innerHTML=stages.map(stage=>{
      const sample=shown.filter(d=>d.stage===stage), known=sample.filter(d=>Number.isFinite(d.position));
      const count=fn=>sample.filter(fn).length;
      const avg=known.length?pct(known.reduce((n,d)=>n+d.position,0)/known.length):'待核';
      const down=stage==='下降';
      const purchases=sample.filter(d=>d.buys.length);
      const special=down?tests.defense:tests.attack;
      const label=down?'防御':'主升或共振';
      const taggedHeavy=count(d=>d.buys.some(t=>big(t)&&(down?role(t)==='defense':attack(t))));
      return `<div style="--stage:${colors[stage]}"><h3>${stage}<small>${sample.length} 天 · 仓位已知 ${known.length} 天</small></h3>
        <p>平均仓位 <b>${avg}</b>　重仓 <b>${known.length?known.filter(heavy).length+' 天 · '+Math.round(100*known.filter(heavy).length/known.length)+'%':'待核'}</b></p>
        <p>${known.length?(down?'降仓 '+count(tests.out)+' 天':'加仓 '+count(tests.in)+' 天')+' · 空仓 '+count(tests.cash)+' 天':'仓位变动与空仓天数待核'}</p>
        <p>${purchases.length} 天有买入 · 已标${label} ${count(special)} 天</p>
        <p>${label}重买 ${purchases.some(d=>d.buys.some(t=>Number.isFinite(t.invested)))?taggedHeavy+' 天':'待核'} · 角色待核 ${count(tests.review)} 天</p></div>`;
    }).join('');
    const crossings=shown.filter(d=>d.stage==='下降'&&tests.cross(d));
    const opportunities=shown.filter(d=>[stages[1],stages[2]].includes(d.stage)&&tests.sync(d));
    const links=rows=>rows.map(d=>`<button data-jump="${d.date}">${short(d.date)}</button>`).join(' ');
    el('cross').innerHTML=`<div>下降日买入后转重仓 · ${crossings.length} 天　${links(crossings)}</div>
      <div>横盘或上升日买到共振候选 · ${opportunities.length} 天　${links(opportunities)}</div>`;
    if(!shown.some(d=>Number.isFinite(d.position))) el('cross').firstElementChild.textContent='本月仓位待核，无法统计转重仓日期。';
    if(!shown.some(d=>d.leaders.length)) el('cross').lastElementChild.textContent='本期涨停分组缺失，共振候选待核。';
  }
  function chart(){
    const width=el('chart').clientWidth;
    if(!width) return;
    const step=(width-56)/shown.length;
    const prices=shown.map(d=>d.close);
    const top=Math.ceil(Math.max(...prices)/10)*10, bottom=Math.floor(Math.min(...prices)/10)*10;
    const x=i=>48+step*(i+.5), y=n=>14+(top-n)*112/Math.max(1,top-bottom);
    const ticks=Math.min(shown.length,Math.max(2,Math.floor(width/92)));
    const text=(x,y,value,anchor='end')=>`<text x="${x}" y="${y}" text-anchor="${anchor}">${value}</text>`;
    const grid=(h,label)=>text(42,h+4,label)+`<path d="M48 ${h} H${width-8}" stroke="var(--edge)" stroke-dasharray="3 4"/>`;
    scale={x,step,y};
    el('chart').innerHTML=`<svg width="100%" height="252" aria-hidden="true">
      ${grid(14,top)}${grid(70,(top+bottom)/2)}${grid(126,bottom)}
      ${grid(164,'100%')}${grid(191,'50%')}${grid(218,'0%')}
      ${shown.map((d,i)=>`<rect x="${x(i)-step/2}" y="139" width="${step+.15}" height="9" fill="${colors[d.stage]}"/>
      ${Number.isFinite(d.position)?`<rect x="${x(i)-step*.34}" width="${step*.68}" y="${218-d.position*.54}" height="${d.position*.54}" fill="var(--brand)" opacity="${heavy(d)?.84:.32}"/>`:''}`).join('')}
      <polyline fill="none" stroke="var(--brand)" stroke-width="2" points="${shown.map((d,i)=>x(i)+','+y(d.close)).join(' ')}"/>
      ${Array.from({length:ticks},(_,j)=>{const i=Math.round((shown.length-1)*j/(ticks-1));return text(Math.min(width-20,x(i)),240,short(shown[i].date),'middle')}).join('')}
      <g id="mm-mark"></g></svg>`;
    select(active);
  }
  function select(i){
    active=Math.max(0,Math.min(i,shown.length-1));
    const d=shown[active], x=scale.x(active), y=scale.y(d.close);
    el('mark').innerHTML=`<path d="M${x} 4V220" stroke="var(--muted)" stroke-dasharray="4 3"/><circle cx="${x}" cy="${y}" r="4.5" fill="var(--brand)" stroke="var(--paper)" stroke-width="2"/>`;
    el('chart').setAttribute('aria-valuenow',active+1);
    el('chart').setAttribute('aria-valuemax',shown.length);
    el('chart').setAttribute('aria-valuetext',d.date+' '+d.stage+' 沪指 '+d.close+' 仓位 '+pct(d.position));
    const change=d.delta==null?'':`（${d.delta>0?'+':''}${d.delta.toFixed(1)} 个百分点）`;
    el('readout').innerHTML=`<div class="ui-row"><b>${d.date} · ${d.stage}</b><span>盘前五日 ${pct(d.move,true)}</span>
      <span>沪指 ${d.close.toFixed(2)} <b class="${d.change>0?'gain':d.change<0?'loss':''}">${pct(d.change,true)}</b></span>
      <span>仓位 ${pct(d.position)}${change}</span><button data-date="${d.date}">查看交割 ↗</button></div>
      <p>买入：${d.buys.map(t=>esc(t.name)+'（'+roles[role(t)]+' · 投入 '+pct(t.invested)+(t.possible?' · 共振候选':'')+'）').join('、')||'无'}　卖出：${d.sells.map(t=>esc(t.name)).join('、')||'无'}</p>
      <p>盘后涨停分组：${d.leaders.map(([name,n])=>esc(name)+' '+n+' 家').join(' · ')||'待核'}　${tests.in(d)?'有买入，仓位上升':tests.out(d)?'有卖出，仓位下降':''}${heavy(d)?' · 收盘重仓':''}</p>`;
  }
  function table(){
    const phase=el('stage').value, fn=tests[el('filter').value];
    const rows=shown.filter(d=>(!phase||phase===d.stage)&&(!fn||fn(d))).reverse();
    el('count').textContent=rows.length+' 个交易日';
    el('table').innerHTML=rows.length?`<table><thead><tr><th>日期 / 盘前波段</th><th>沪指 / 涨跌</th><th>收盘仓位 / 变动</th><th>买入 · 投入占比 / 角色</th><th>卖出</th><th>涨停分组前二</th></tr></thead>
      <tbody>${rows.map(d=>`<tr><td><button data-date="${d.date}">${short(d.date)} ↗</button><br>${d.stage} ${pct(d.move,true)}</td>
        <td>${d.close.toFixed(2)}<br>${pct(d.change,true)}</td>
        <td>${pct(d.position)}<br>${d.delta==null?'待核':(d.delta>0?'+':'')+d.delta.toFixed(1)+' 个百分点'}</td>
        <td>${d.buys.map(t=>`<div class="mm-fill"><span>${esc(t.name)} ${big(t)?'<b>'+pct(t.invested)+'</b>':pct(t.invested)}${t.theme?'<br>'+esc(t.theme):''}${t.possible?' · 共振候选':''}</span>
          <select data-key="${t.key}" aria-label="${d.date} ${esc(t.name)} 题材角色"><option value="">档案 · ${roles[t.base]}</option>${Object.entries(roles).map(([key,name])=>`<option value="${key}" ${tags[t.key]===key?'selected':''}>${name}</option>`).join('')}</select></div>`).join('')||'无'}</td>
        <td>${d.sells.map(t=>esc(t.name)).join('<br>')||'无'}</td><td>${d.leaders.map(([name,n])=>esc(name)+' '+n+' 家').join('<br>')||'待核'}</td></tr>`).join('')}</tbody></table>`:'<p>当前范围没有符合条件的日期。</p>';
  }
  function refresh(){
    const range=el('range').value;
    shown=days.filter(d=>range==='all'||(range==='positions'?Number.isFinite(d.position):d.date.startsWith(range)));
    active=shown.length-1;
    summary();chart();table();
  }
  el('range').onchange=refresh;
  el('limit').onchange=()=>{summary();chart();table();};
  el('stage').onchange=el('filter').onchange=table;
  el('table').onchange=e=>{
    const {key}=e.target.dataset;
    if(!key) return;
    if(e.target.value) tags[key]=e.target.value; else delete tags[key];
    try { localStorage.setItem(stamp,JSON.stringify(tags)); }
    catch { el('note').textContent='无法写入浏览器，标注仅在本次打开期间有效。'; }
    summary();table();select(active);
  };
  const pick=e=>select(Math.floor((e.clientX-el('chart').getBoundingClientRect().left-48)/scale.step));
  el('chart').onclick=pick;
  el('chart').onpointermove=e=>{if(e.pointerType==='mouse')pick(e);};
  el('chart').onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();
    select(e.key==='Home'?0:e.key==='End'?shown.length-1:active+(e.key==='ArrowLeft'?-1:1));
  };
  document.getElementById('market-map').onclick=e=>{
    if(e.target.dataset.jump){
      select(shown.findIndex(d=>d.date===e.target.dataset.jump));
      el('readout').scrollIntoView({block:'nearest'});
    }
    const date=e.target.dataset.date;
    if(date) document.getElementById('ui-main').dispatchEvent(new CustomEvent('review-day',{detail:date}));
  };
  refresh();
  new ResizeObserver(chart).observe(el('chart'));
  function linkedMap(){
    if(location.hash==='#market-map') document.getElementById('market-map').scrollIntoView({behavior:'instant'});
  }
  window.addEventListener('load',linkedMap,{once:true});
})();
