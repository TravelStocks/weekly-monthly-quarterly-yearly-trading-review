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
  let shown=[],active=0,scale;
  function summary(){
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
  function chart(){
    const width=el('chart').clientWidth;
    if(!width) return;
    const left=width<600?45:64, right=width-10, step=(right-left)/shown.length;
    const prices=shown.flatMap(d=>[d.close,d.today.timing.ma5,d.today.timing.ma10]).filter(Number.isFinite);
    const top=Math.ceil(Math.max(...prices)/10)*10, bottom=Math.floor(Math.min(...prices)/10)*10;
    const x=i=>left+step*(i+.5), y=n=>23+(top-n)*205/Math.max(1,top-bottom);
    const ticks=Math.min(shown.length,Math.max(2,Math.floor(width/94)));
    const text=(x,y,value,anchor='end')=>`<text x="${x}" y="${y}" text-anchor="${anchor}">${value}</text>`;
    const grid=(h,label)=>text(left-7,h+5,label)+`<path d="M${left} ${h} H${right}" stroke="var(--edge)" stroke-dasharray="4 5"/>`;
    const line=(read,color,weight)=>`<polyline fill="none" stroke="${color}" stroke-width="${weight}" stroke-linejoin="round" points="${shown.map((d,i)=>Number.isFinite(read(d))?x(i)+','+y(read(d)):'').join(' ')}"/>`;
    scale={x,step,y,left};
    function stripe(label,offset,read){
      const bands=[];
      shown.forEach((d,i)=>{
        const [name,state]=read(d);
        if(!bands.length||bands.at(-1).name!==name)bands.push({start:i,width:0,name,state});
        bands.at(-1).width+=step;
      });
      return text(left-7,offset+18,label)+bands.map(b=>{
        const start=left+step*b.start;
        const title=b.width>16*b.name.length+4?b.name:b.width>18?({'上升':'升','下降':'降','震荡':'震','待核':'?','亏钱':'亏','回暖':'暖','分化':'分','承压':'压','偏强':'强','偏弱':'弱','中等':'中'})[b.name]:'';
        return `<rect x="${start}" y="${offset}" width="${b.width}" height="25" fill="${colors[b.state]}" opacity="${offset===312?1:.82}"/>
          ${title?text(start+b.width/2,offset+18,title,'middle').replace('<text',b.state==='待核'?'<text class="mm-missing"':'<text class="mm-band"'):''}`;
      }).join('');
    }
    const trendColor={'下降':'偏弱','震荡':'中等','上升':'偏强','待核':'待核'};
    const moodColor={'亏钱明显':'偏弱','承压':'偏弱','分化':'中等','回暖':'偏强','待核':'待核'};
    el('chart').innerHTML=`<svg width="100%" height="525" aria-hidden="true">
      ${shown.map((d,i)=>`<rect x="${left+i*step}" y="8" width="${step+.1}" height="237" fill="${colors[d.stage]}" opacity=".08"/>`).join('')}
      ${stripe('波段',252,d=>[d.timing.trend,trendColor[d.timing.trend]])}
      ${stripe('情绪',282,d=>[d.timing.mood==='亏钱明显'?'亏钱':d.timing.mood,moodColor[d.timing.mood]])}
      ${stripe('天时',312,d=>[d.stage,d.stage])}
      ${[0,.25,.5,.75,1].map(t=>grid(23+t*205,Math.round(top-(top-bottom)*t))).join('')}
      ${line(d=>d.today.timing.ma10,'#9964cf',2)}
      ${line(d=>d.today.timing.ma5,'#cf8613',2)}
      ${line(d=>d.close,'var(--brand)',3)}
      ${[0,50,100].map(t=>grid(487-t*1.14,t+'%')).join('')}
      ${shown.map((d,i)=>{
        const alert=d.stage==='偏弱'&&tests.cross(d);
        const px=x(i), h=d.position*1.14;
        if(!Number.isFinite(d.position))return '';
        return `<rect x="${px-step*.34}" width="${step*.68}" y="${487-h}" height="${h}" fill="${alert?'#d97706':'var(--brand)'}" opacity="${heavy(d)?.88:.32}"/>
          ${alert?`<path d="M${px} ${470-h}l6 6 -6 6 -6 -6Z" fill="#d97706"/>`:''}`;
      }).join('')}
      <path d="M${left} ${487-limit()*1.14} H${right}" stroke="var(--muted)" stroke-dasharray="5 4"/>
      ${Array.from({length:ticks},(_,j)=>{const i=Math.round((shown.length-1)*j/Math.max(1,ticks-1));return text(Math.min(width-28,x(i)),512,short(shown[i].date),'middle')}).join('')}
      <g id="mm-mark"></g></svg>`;
    select(active);
  }
  function select(i){
    active=Math.max(0,Math.min(i,shown.length-1));
    const d=shown[active], x=scale.x(active), y=scale.y(d.close);
    const tag=Math.min(x,el('chart').clientWidth-28);
    el('mark').innerHTML=`<path d="M${x} 4V487" stroke="var(--ink)" stroke-dasharray="4 3"/><circle cx="${x}" cy="${y}" r="5" fill="var(--brand)" stroke="var(--paper)" stroke-width="2"/>
      <rect x="${tag-26}" y="495" width="52" height="26" rx="4" fill="var(--ink)"/>
      <text x="${tag}" y="513" text-anchor="middle">${short(d.date)}</text>`;
    for (const label of el('chart').querySelectorAll('svg > text[y="512"]'))
      label.style.visibility=Math.abs(Number(label.getAttribute('x'))-tag)<49?'hidden':'';
    el('chart').setAttribute('aria-valuenow',active+1);
    el('chart').setAttribute('aria-valuemax',shown.length);
    el('chart').setAttribute('aria-valuetext',d.date+' '+clock()+d.stage+' 沪指 '+d.close+' 仓位 '+pct(d.position));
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
      <span>仓位 <b>${pct(d.position)}</b>${change}</span><button data-date="${d.date}">查看交割 ↗</button></div>
      <div class="mm-both">${snapshot(d.before,'盘前',!after)}${snapshot(d.today,'收盘',after)}</div>
      <p>买入：${d.buys.map(t=>esc(t.name)+'（'+roles[role(t)]+' · 投入 '+pct(t.invested)+(t.possible?' · 共振候选':'')+'）').join('、')||'无'}　卖出：${d.sells.map(t=>esc(t.name)).join('、')||'无'}</p>
      <p>盘后涨停分组：${d.leaders.map(([name,n])=>esc(name)+' '+n+' 家').join(' · ')||'待核'}　${tests.in(d)?'有买入，仓位上升':tests.out(d)?'有卖出，仓位下降':''}${heavy(d)?' · 收盘重仓':''}</p>`;
  }
  el('readout').onchange=e=>{
    const index=shown.findIndex(d=>d.date===e.target.value);
    if(index>=0)select(index);
    else {e.target.setCustomValidity('当前区间无该日记录');e.target.reportValidity();}
  };
  el('readout').oninput=e=>e.target.setCustomValidity('');
  function table(){
    const phase=el('stage').value, fn=tests[el('filter').value];
    const trend=el('trend').value;
    const rows=shown.filter(d=>(!trend||trend===d.timing.trend)&&(!phase||phase===d.stage)&&(!fn||fn(d))).reverse();
    el('count').textContent=rows.length+' 个交易日';
    el('table').innerHTML=rows.length?`<table><thead><tr><th>日期 / ${clock()}天时</th><th>沪指 / 涨跌</th><th>收盘仓位 / 变动</th><th>买入 · 投入占比 / 角色</th><th>卖出</th><th>涨停分组前二</th></tr></thead>
      <tbody>${rows.map(d=>`<tr><td><button data-date="${d.date}">${short(d.date)} ↗</button><br>${d.stage} · ${d.timing.trend} / ${d.timing.mood}</td>
        <td>${d.close.toFixed(2)}<br>${pct(d.change,true)}</td>
        <td>${pct(d.position)}<br>${d.delta==null?'待核':(d.delta>0?'+':'')+d.delta.toFixed(1)+' 个百分点'}</td>
        <td>${d.buys.map(t=>`<div class="mm-fill"><span>${esc(t.name)} ${big(t)?'<b>'+pct(t.invested)+'</b>':pct(t.invested)}${t.theme?'<br>'+esc(t.theme):''}${t.possible?' · 共振候选':''}</span>
          <select data-key="${t.key}" aria-label="${d.date} ${esc(t.name)} 题材角色"><option value="">档案 · ${roles[t.base]}</option>${Object.entries(roles).map(([key,name])=>`<option value="${key}" ${tags[t.key]===key?'selected':''}>${name}</option>`).join('')}</select></div>`).join('')||'无'}</td>
        <td>${d.sells.map(t=>esc(t.name)).join('<br>')||'无'}</td><td>${d.leaders.map(([name,n])=>esc(name)+' '+n+' 家').join('<br>')||'待核'}</td></tr>`).join('')}</tbody></table>`:'<p>当前范围没有符合条件的日期。</p>';
  }
  function refresh(){
    const range=el('range').value;
    shown=Number(range)>0?days.slice(-Number(range)):
      days.filter(d=>range==='all'||(range==='positions'?Number.isFinite(d.position):d.date.startsWith(range)));
    active=shown.length-1;
    summary();chart();table();
  }
  el('range').onchange=refresh;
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
  const pick=e=>{
    const index=Math.floor((e.clientX-el('chart').getBoundingClientRect().left-scale.left)/scale.step);
    if(index!==active)select(index);
  };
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
    if(location.hash==='#market-map') requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById('market-map').scrollIntoView({behavior:'instant'})));
  }
  window.addEventListener('load',linkedMap,{once:true});
})();
