(() => {
  const data=window.reviewData;
  const el=id=>document.getElementById('ui-'+id);
  const graph=el('graph'),field=el('field');
  const short=d=>d.slice(5).replace('-','/');
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const n=(v,sign=false)=>Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:sign?'exceptZero':'auto'}):'待核';
  const signed=(v,pc=false)=>`<b class="${v>0?'gain':v<0?'loss':''}">${n(v,true)}${pc&&Number.isFinite(v)?'%':''}</b>`;
  const table=(headers,rows)=>`<table><thead><tr>${headers.map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const folders=data.weekly;
  const dayMap=new Map(data.days.map(d=>[d.date,d]));
  let scope=1, cursor=null, weeklyPlot=false, weeklyView=false;
  const weekRows=data.weekCalendar, weekStart=weekRows.find(w=>Number.isFinite(w.profit)).date;
  const quarterStart=data.series[0].date;
  const scaled=(value,step)=>Math.ceil(value/step)*step;
  function renderGraph(){
    const weekly=weeklyPlot||scope>=2;
    const metric=weeklyPlot?'rate':field.value;
    const pct=['position','rate','draw'].includes(metric);
    const fmt=v=>n(v,['profit','rate','draw'].includes(metric))+(pct&&Number.isFinite(v)?'%':'');
    const start=[monthBefore(data.latest),quarterStart,data.latest.slice(0,4)+'-01-01',''][scope];
    const points=(weeklyPlot?weekRows:weekly?folders:data.series).filter(x=>x.date>=start&&(!weeklyPlot||x.date>=weekStart));
    const vals=points.map(x=>x[metric]).filter(Number.isFinite);
    const ww=graph.clientWidth, small=ww<600;
    if(!ww)return;
    const left=small?48:68,right=ww-(small?9:18),top=32,base=(small?178:208)+(weeklyPlot?68:0),zero=base+68,H=weeklyPlot?base+35:zero+35;
    const dx=(right-left)/Math.max(1,points.length-1);
    const x=i=>left+i*dx;
    const steps=small?4:5;
    let min=Math.min(...vals),max=Math.max(...vals);
    if(metric==='position'){min=0;max=100;}
    if(metric==='profit'||metric==='rate'){min=Math.min(0,min);max=Math.max(0,max);}
    const target=(max-min||1)/steps;
    const unit=10**Math.floor(Math.log10(target));
    const step=[1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(v=>v*unit>=target)*unit;
    const low=Math.floor(min/step)*step,high=scaled(max,step);
    const y=v=>base-(v-low)/(high-low||1)*(base-top);
    const scaleP=Math.max(1,...points.map(p=>Math.abs(p.profit)));
    const desc=weeklyPlot?'按最后交易日归周':weekly?'周度归档':'逐日收盘';
    const texts={asset:'总资产',rate:weekly?'周收益率':'日收益率',draw:weekly?'周末权益回撤':'季内权益回撤',position:weekly?'平均收盘仓位':'收盘仓位',profit:weekly?'周盈亏':'日盈亏'};
    el('basis').textContent=weeklyPlot?`${points[0].label.slice(0,5)} – ${short(points.at(-1).date)} · ${points.length} 周 · 周收益率（%）${points.some(x=>x.estimated)?'，含估算':''}`:`${short(points[0].date)} – ${short(points.at(-1).date)} · ${desc} · ${texts[metric]}${weekly?'，含历史估算':'，含收盘估值'}　柱形为${weekly?'周':'日'}盈亏（元）`;
    let svg=`<svg width="${ww}" height="${H}" viewBox="0 0 ${ww} ${H}" role="img" aria-label="${el('basis').textContent}"><defs><linearGradient id="area" x2="0" y2="1"><stop stop-color="var(--brand)" stop-opacity=".17"/><stop offset="1" stop-color="var(--brand)" stop-opacity=".015"/></linearGradient></defs>`;
    for(let v=low;v<=high+.0001;v+=step){
      svg+=`<line class="ui-grid" x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/><text x="${left-9}" y="${y(v)+4}" text-anchor="end">${Number(v.toFixed(1)).toLocaleString('en-US')}${pct?'%':''}</text>`;
    }
    const last=points.length-1, stride=Math.ceil(last/(small?4:Math.min(12,Math.floor(ww/90))));
    points.forEach((p,i)=>{
      if((i%stride===0 && (last-i)*dx>61)||i===last) svg+=`<text x="${x(i)}" text-anchor="${i===0?'start':i===last?'end':'middle'}" y="${base+21}">${short(p.date)}</text>`;
    });
    let segment=[];
    function line(){
      if(!segment.length)return;
      const d=segment.map(i=>`${x(i)},${y(points[i][metric])}`).join(' ');
      if(weeklyPlot){
        svg+=`<line x1="${left}" x2="${right}" y1="${y(0)}" y2="${y(0)}" stroke="var(--muted)"/>`;
        for(const i of segment){
          const p=points[i][metric];
          svg+=`<line x1="${x(i)}" x2="${x(i)}" y1="${y(0)}" y2="${y(p)}" stroke="${p>0?'var(--up)':'var(--down)'}" opacity=".19" stroke-width="${Math.min(22,dx*.6)}"/>`;
        }
      }else svg+=`<polygon points="${x(segment[0])},${base} ${d} ${x(segment.at(-1))},${base}" fill="url(#area)"/>`;
      svg+=`<polyline points="${d}" fill="none" stroke="var(--brand)" stroke-width="2.4" stroke-linejoin="round"/>`;
      if(weekly)for(const i of segment){
        const p=points[i],color=!weeklyPlot?'--brand':p[metric]>0?'--up':p[metric]<0?'--down':'--muted';
        svg+=`<circle cx="${x(i)}" cy="${y(p[metric])}" r="${weeklyPlot?4.8:3.1}" fill="var(${color})" stroke="var(--paper)" stroke-width="1.3"/>`;
      }
      segment=[];
    }
    points.forEach((p,i)=>Number.isFinite(p[metric])?segment.push(i):line());line();
    if(!weeklyPlot){
    const barWidth=Math.min(16,dx*.54);
    svg+=`<line x1="${left}" x2="${right}" y1="${zero}" y2="${zero}" stroke="var(--edge)"/>`;
    for(const sign of [1,-1])svg+=`<text x="${left-9}" y="${zero-sign*23+4}" text-anchor="end">${sign>0?'+':'−'}${Math.ceil(scaleP).toLocaleString('en-US')}</text>`;
    points.forEach((p,i)=>{
      const h=Math.abs(p.profit)*29/scaleP;
      svg+=`<rect x="${x(i)-barWidth/2}" width="${barWidth}" y="${p.profit>0?zero-h:zero}" height="${p.profit?Math.max(h,1):0}" fill="${p.profit>0?'var(--up)':'var(--down)'}" opacity=".83"/>`;
    });
    }
    const endValue=points[last][metric], label=fmt(endValue),width=label.length*7.9+18;
    if(Number.isFinite(endValue)){
      const nearby=points.filter((p,i)=>x(i)>=right-width-dx&&Number.isFinite(p[metric]));
      const below=weeklyPlot&&endValue<0&&Math.max(...nearby.map(p=>y(p[metric])))+32<base;
      const labelY=below?Math.max(...nearby.map(p=>y(p[metric])))+9:Math.max(0,Math.min(...nearby.map(p=>y(p[metric])))-31);
      if(weeklyPlot)svg+=`<line x1="${right}" x2="${right}" y1="${y(endValue)+(below?5:-5)}" y2="${labelY+(below?0:22)}" stroke="var(--muted)" stroke-dasharray="2 2"/>`;
      if(!weeklyPlot)svg+=`<circle cx="${right}" cy="${y(endValue)}" r="4.5" fill="var(--brand)"/>`;
      svg+=`<rect rx="4" x="${right-width}" y="${labelY}" width="${width}" height="22" fill="var(${weeklyPlot&&endValue<0?'--down':'--tag'})"/><text x="${right-width/2}" y="${labelY+16}" text-anchor="middle" style="fill:white;font-weight:700">${label}</text>`;
    }
    graph.innerHTML=svg+`<line id="ui-guide" stroke="var(--muted)" stroke-dasharray="3 3" y1="${top}" y2="${weeklyPlot?base:zero+29}" visibility="hidden"/></svg><div class="ui-tooltip" hidden></div>`;
    const tip=graph.querySelector('.ui-tooltip'),guide=el('guide');
    function inspect(i){
      cursor=Math.max(0,Math.min(last,i));
      const p=points[cursor];
      tip.innerHTML=`<strong>${esc(p.label||p.date)}</strong><div>${texts[metric]}　${fmt(p[metric])}</div>${metric==='profit'?'':`<div>${weekly?'周':'日'}盈亏　${signed(p.profit)}</div>`}<small>${esc(p.note)}</small>`;
      tip.hidden=false;
      if(weeklyPlot)tip.innerHTML=`<strong>${esc(p.label)}</strong><div>周收益率　${signed(p.rate,true)}</div><div>周盈亏　${signed(p.profit)} 元</div><small>${esc(p.note)}</small>`;
      tip.style.left=Math.max(0,Math.min(ww-tip.offsetWidth,x(cursor)+(x(cursor)<ww*.56?10:-tip.offsetWidth-10)))+'px';
      guide.setAttribute('x1',x(cursor));guide.setAttribute('x2',x(cursor));guide.setAttribute('visibility','visible');
    }
    const hide=()=>{cursor=null;tip.hidden=true;guide.setAttribute('visibility','hidden');};
    graph.onpointermove=graph.onpointerdown=e=>inspect(Math.round((e.clientX-graph.getBoundingClientRect().left-left)/dx));
    graph.onpointerleave=e=>{if(e.pointerType!=='touch')hide();};
    graph.onblur=hide;
    function jump(){
      const p=points[cursor??last];
      if(p.url)location.assign(p.url);
      else showDay(p.date);
    }
    graph.classList.toggle('ui-jump',weeklyPlot);
    graph.onclick=weeklyPlot?e=>{
      inspect(Math.round((e.clientX-graph.getBoundingClientRect().left-left)/dx));
      jump();
    }:null;
    graph.onkeydown=e=>{
      if(e.key==='Escape')hide();
      if(e.key==='Enter'&&weeklyPlot)jump();
      if(e.key.startsWith('Arrow')){e.preventDefault();inspect((cursor??last)+(e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1));}
    };
    el('numbers').innerHTML=weeklyPlot?table(['交易周','盈亏（元）','收益率','口径'],points.slice().reverse().map(p=>[p.url?`<a href="${p.url}">${esc(p.label)}</a>`:esc(p.label),signed(p.profit),signed(p.rate,true),esc(p.note)])):table([weekly?'周区间':'日期','资产（元）','盈亏（元）','收益率',weekly?'平均仓位':'收盘仓位',weekly?'周末回撤':'季内回撤','口径'],points.slice().reverse().map(p=>[esc(p.label||p.date),n(p.asset),signed(p.profit),signed(p.rate,true),Number.isFinite(p.position)?n(p.position)+'%':'未提供',signed(p.draw,true),esc(p.note)]));
  }
  function monthBefore(date){
    const d=new Date(date+'T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth()-1);
    return d.toISOString().slice(0,10);
  }
  const buttons=(group,key,action)=>el(group).onclick=event=>{
    const t=event.target.closest('button');
    if(!t)return;
    for(const b of el(group).children)b.setAttribute('aria-pressed',b===t);
    action(Number(t.dataset[key]));
  };
  buttons('range','scope',i=>{scope=i;cursor=null;renderGraph();});
  buttons('plot-mode','mode',i=>{weeklyPlot=!!i;field.hidden=weeklyPlot;cursor=null;renderGraph();});
  field.onchange=renderGraph;
  new ResizeObserver(renderGraph).observe(graph);
  el('table-toggle').onclick=()=>{
    el('numbers').hidden=!el('numbers').hidden;
    el('table-toggle').setAttribute('aria-expanded',!el('numbers').hidden);
  };
  const months=[...new Set(data.days.map(d=>d.date.slice(0,7)))].sort();
  const discrepancy=d=>d.amount*d.rate<0?'原周报金额与收益率方向不一致，待核。':'';
  let month=months.length-1;
  function showDay(key){
    const d=dayMap.get(key);
    if(!d)return;
    const items=d.trades.map(t=>`<li><strong class="${t.side==='buy'?'gain':'loss'}">${t.side==='buy'?'买入':'卖出'}</strong> ${esc(t.name)} ${esc(t.code)}　${t.qty.toLocaleString('en-US')} 股 · ${t.count==null?"汇总":t.count+" 笔"}</li>`);
    el('day-title').textContent=d.date+' 交割复盘';
    el('detail').innerHTML=`<div class="ui-day-pnl">${signed(d.amount)} 元　${signed(d.rate,true)}</div>
      <p>${discrepancy(d)}${esc(d.basis)}</p><ul>${items.join('')||`<li>${d.summaryOnly?'收盘已核，逐笔待补':'无成交'}</li>`}</ul>
      <p>${esc(d.summary)}</p>${(d.notes||[]).map(note=>`<p>${esc(note)}</p>`).join('')}
      ${d.source?`<a href="${esc(d.source)}">查看对应复盘</a>`:''}`;
    el('day-detail').showModal();
  }
  function calendar(){
    const [yr,mon]=months[month].split('-').map(Number);
    el('month').textContent=yr+'年'+mon+'月';
    el('prev').disabled=month===0;el('next').disabled=month===months.length-1;
    el('days').hidden=weeklyView;
    el('weeks').hidden=!weeklyView;
    if(weeklyView){
      const rows=weekRows.filter(w=>w.date.startsWith(months[month]));
      el('weeks').innerHTML='<div class="ui-wrow"><span>交易周</span><span>盈亏（元）</span><span>收益率</span></div>'+rows.map(w=>{
        const attr=w.url?`href="${w.url}"`:`href="#${w.date}" data-date="${w.date}"`;
        const note=w.difference?'差':w.estimated?(w.profit===null?'缺':'估'):w.split?'拆':'';
        return `<a ${attr} class="ui-wrow ${w.profit>0?'ui-wup':w.profit<0?'ui-wdown':''}" title="${esc(w.note)}"><span>${w.label}${note?`<small>${note}</small>`:''}</span>${signed(w.profit)}${signed(w.rate,true)}</a>`;
      }).join('')+'<p>跨月按最后交易日归属。'+(rows.some(w=>w.split)?'拆：跨周报告按日拆分。':'')+(rows.some(w=>w.estimated&&w.profit!==null)?'估：按已收录交易日估算。':'')+(rows.some(w=>w.profit===null)?'缺：日收益不完整。':'')+(rows.some(w=>w.difference)?'差：日合计与周报不同，采用周报金额。':'')+'</p>';
      return;
    }
    const first=new Date(yr,mon-1,1),last=new Date(yr,mon,0);
    const dow=(first.getDay()+6)%7;
    let cells=['一','二','三','四','五'].map(day=>`<span>周${day}</span>`).join('');
    if(dow<5)cells+='<div></div>'.repeat(dow);
    for(let day=1;day<=last.getDate();day++){
      if([0,6].includes(new Date(yr,mon-1,day).getDay()))continue;
      const key=months[month]+'-'+String(day).padStart(2,'0'),d=dayMap.get(key);
      if(!d){cells+=`<div class="ui-empty">${day}</div>`;continue;}
      const warning=discrepancy(d);
      const cls=warning?'neutral':d.amount>0?'profit':d.amount<0?'negative':'neutral';
      const amount=n(d.amount,true),hasRate=Number.isFinite(d.rate);
      const label=`${key} 盈亏 ${amount}${Number.isFinite(d.amount)?' 元':''}，收益率 ${hasRate?n(d.rate,true)+'%':'待核'}。${warning}`;
      cells+=`<button class="${cls}" data-day="${key}" aria-label="${label}" title="${warning}${esc(d.basis||'交割明细')}"><span>${day}${warning?' 待核':''}</span><strong class="${d.amount>0?'gain':d.amount<0?'loss':''}">${amount}</strong>${hasRate?signed(d.rate,true):''}</button>`;
    }
    el('days').innerHTML=cells;
  }
  el('prev').onclick=()=>{month--;calendar();};
  el('next').onclick=()=>{month++;calendar();};
  el('days').onclick=e=>showDay(e.target.closest('button')?.dataset.day);
  el('main').addEventListener('review-day',event=>showDay(event.detail));
  el('weeks').onclick=e=>{const a=e.target.closest('[data-date]');if(a){e.preventDefault();showDay(a.dataset.date);}};
  buttons('cal-mode','mode',i=>{weeklyView=!!i;calendar();});
  el('back').onclick=()=>el('day-detail').close();
  function records(i){
    const rows=el('rows'),more=el('all');
    more.href=i===2?'weekly-trading-review/index.html':data.week+'/index.html#'+(i?'daily':'trades');
    more.firstChild.textContent=['本周交割 ','每日复盘 ','所有周报 '][i];
    if(i===0)rows.innerHTML=`<p>交割已核至 ${short(data.verified)}，最近成交 ${short(data.records[0].date)}。</p>`+
      table(['日期','成交时间','股票代码','股票名称','操作','成交价格','成交数量','成交金额（元）'],data.records.slice(0,8).map(r=>[r.date,r.time,r.code,`<a href="${r.url}">${esc(r.name)}</a>`,r.side==='buy'?'<b class="gain">买入</b>':'<b class="loss">卖出</b>',r.price??'待核',r.qty.toLocaleString('en-US'),n(r.gross)]));
    if(i===1)rows.innerHTML=data.days.slice(-5).reverse().map(d=>`<button data-day="${d.date}" class="ui-note"><b>${short(d.date)}</b><span>${esc(d.summary)}</span></button>`).join('');
    if(i===2)rows.innerHTML=table(['周区间','周盈亏','收益率','期末权益','平均仓位'],folders.slice(-8).reverse().map((w,j)=>[`<a href="${w.url}">${esc(w.label)}</a>`,signed(w.profit),signed(w.rate,true),n(w.asset),Number.isFinite(w.position)?n(w.position)+'%':'待核']));
  }
  el('rows').onclick=e=>showDay(e.target.closest('button')?.dataset.day);
  buttons('view','view',records);calendar();records(0);
  function linkedView(){
    if(location.hash==='#weekly-profit'){
      el('plot-mode').querySelector('[data-mode="1"]').click();
      el('range').querySelector('[data-scope="3"]').click();
      el('plot-mode').scrollIntoView({block:'start'});
    }
    if(location.hash==='#weekly-calendar'){
      el('cal-mode').querySelector('[data-mode="1"]').click();
      el('cal-mode').scrollIntoView({block:'start'});
    }
  }
  linkedView();addEventListener('hashchange',linkedView);
})();
