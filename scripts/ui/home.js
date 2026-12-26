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
  let scope=1, cursor=null;
  const scaled=(value,step)=>Math.ceil(value/step)*step;
  function renderGraph(){
    const weekly=scope>=2;
    const metric=field.value;
    const pct=['position','rate','draw'].includes(metric);
    const fmt=v=>n(v,['profit','rate','draw'].includes(metric))+(pct&&Number.isFinite(v)?'%':'');
    const points=weekly?folders.filter(x=>scope===3||x.date.slice(0,4)===data.latest.slice(0,4)):data.series.filter(x=>scope===1||x.date>=monthBefore(data.latest));
    const vals=points.map(x=>x[metric]).filter(Number.isFinite);
    const ww=graph.clientWidth, small=ww<600;
    if(!ww)return;
    const left=small?48:68,right=ww-(small?9:18),top=32,base=small?178:208,zero=base+68,H=zero+35;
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
    const desc=weekly?'周度归档':'逐日收盘';
    const texts={asset:'总资产',rate:weekly?'周收益率':'日收益率',draw:weekly?'周末权益回撤':'季内权益回撤',position:weekly?'平均收盘仓位':'收盘仓位',profit:weekly?'周盈亏':'日盈亏'};
    el('basis').textContent=`${short(points[0].date)} – ${short(points.at(-1).date)} · ${desc} · ${texts[metric]}${weekly?'，含历史估算':'，含收盘估值'}　柱形为${weekly?'周':'日'}盈亏（元）`;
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
      svg+=`<polygon points="${x(segment[0])},${base} ${d} ${x(segment.at(-1))},${base}" fill="url(#area)"/><polyline points="${d}" fill="none" stroke="var(--brand)" stroke-width="2.4" stroke-linejoin="round"/>`;
      if(weekly)for(const i of segment)svg+=`<circle cx="${x(i)}" cy="${y(points[i][metric])}" r="3.1" fill="var(--brand)"/>`;
      segment=[];
    }
    points.forEach((p,i)=>Number.isFinite(p[metric])?segment.push(i):line());line();
    const barWidth=Math.min(16,dx*.54);
    svg+=`<line x1="${left}" x2="${right}" y1="${zero}" y2="${zero}" stroke="var(--edge)"/>`;
    for(const sign of [1,-1])svg+=`<text x="${left-9}" y="${zero-sign*23+4}" text-anchor="end">${sign>0?'+':'−'}${Math.ceil(scaleP).toLocaleString('en-US')}</text>`;
    points.forEach((p,i)=>{
      const h=Math.abs(p.profit)*29/scaleP;
      svg+=`<rect x="${x(i)-barWidth/2}" width="${barWidth}" y="${p.profit>0?zero-h:zero}" height="${p.profit?Math.max(h,1):0}" fill="${p.profit>0?'var(--up)':'var(--down)'}" opacity=".83"/>`;
    });
    const endValue=points[last][metric], label=fmt(endValue),width=label.length*7.9+18;
    if(Number.isFinite(endValue)){
      const nearby=points.filter((p,i)=>x(i)>=right-width-dx&&Number.isFinite(p[metric]));
      const labelY=Math.max(0,Math.min(...nearby.map(p=>y(p[metric])))-31);
      svg+=`<circle cx="${right}" cy="${y(endValue)}" r="4.5" fill="var(--brand)"/><rect rx="4" x="${right-width}" y="${labelY}" width="${width}" height="22" fill="var(--tag)"/><text x="${right-width/2}" y="${labelY+16}" text-anchor="middle" style="fill:white;font-weight:700">${label}</text>`;
    }
    graph.innerHTML=svg+`<line id="ui-guide" stroke="var(--muted)" stroke-dasharray="3 3" y1="${top}" y2="${zero+29}" visibility="hidden"/></svg><div class="ui-tooltip" hidden></div>`;
    const tip=graph.querySelector('.ui-tooltip'),guide=el('guide');
    function inspect(i){
      cursor=Math.max(0,Math.min(last,i));
      const p=points[cursor];
      tip.innerHTML=`<strong>${esc(p.label||p.date)}</strong><div>${texts[metric]}　${fmt(p[metric])}</div>${metric==='profit'?'':`<div>${weekly?'周':'日'}盈亏　${signed(p.profit)}</div>`}<small>${esc(p.note)}</small>`;
      tip.hidden=false;
      tip.style.left=Math.max(0,Math.min(ww-tip.offsetWidth,x(cursor)+(x(cursor)<ww*.56?10:-tip.offsetWidth-10)))+'px';
      guide.setAttribute('x1',x(cursor));guide.setAttribute('x2',x(cursor));guide.setAttribute('visibility','visible');
    }
    const hide=()=>{cursor=null;tip.hidden=true;guide.setAttribute('visibility','hidden');};
    graph.onpointermove=graph.onpointerdown=e=>inspect(Math.round((e.clientX-graph.getBoundingClientRect().left-left)/dx));
    graph.onpointerleave=graph.onblur=hide;
    graph.onkeydown=e=>{
      if(e.key==='Escape')hide();
      if(e.key.startsWith('Arrow')){e.preventDefault();inspect((cursor??last)+(e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1));}
    };
    el('numbers').innerHTML=table([weekly?'周区间':'日期','资产（元）','盈亏（元）','收益率',weekly?'平均仓位':'收盘仓位',weekly?'周末回撤':'季内回撤','口径'],points.slice().reverse().map(p=>[esc(p.label||p.date),n(p.asset),signed(p.profit),signed(p.rate,true),Number.isFinite(p.position)?n(p.position)+'%':'未提供',signed(p.draw,true),esc(p.note)]));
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
  field.onchange=renderGraph;
  new ResizeObserver(renderGraph).observe(graph);
  el('table-toggle').onclick=()=>{
    el('numbers').hidden=!el('numbers').hidden;
    el('table-toggle').setAttribute('aria-expanded',!el('numbers').hidden);
  };
  const months=[...new Set(data.days.map(d=>d.date.slice(0,7)))].sort();
  let month=months.length-1;
  function showDay(key){
    const d=dayMap.get(key);
    if(!d)return;
    const items=d.trades.map(t=>`<li><strong class="${t.side==='buy'?'gain':'loss'}">${t.side==='buy'?'买入':'卖出'}</strong> ${esc(t.name)} ${esc(t.code)}　${t.qty.toLocaleString('en-US')} 股 · ${t.count} 笔</li>`);
    el('day-title').textContent=d.date+' 交割复盘';
    el('detail').innerHTML=`<div class="ui-day-pnl">${signed(d.amount)} 元　${signed(d.rate,true)}</div>
      <p>${esc(d.basis)}</p><ul>${items.join('')||`<li>${d.summaryOnly?'收盘已核，逐笔待补':'无成交'}</li>`}</ul>
      <p>${esc(d.summary)}</p>${(d.notes||[]).map(note=>`<p>${esc(note)}</p>`).join('')}
      ${d.source?`<a href="${esc(d.source)}">查看对应复盘</a>`:''}`;
    el('day-detail').showModal();
  }
  function calendar(){
    const [yr,mon]=months[month].split('-').map(Number);
    el('month').textContent=yr+'年'+mon+'月';
    el('prev').disabled=month===0;el('next').disabled=month===months.length-1;
    const first=new Date(yr,mon-1,1),last=new Date(yr,mon,0);
    const dow=(first.getDay()+6)%7;
    let cells=['一','二','三','四','五'].map(day=>`<span>周${day}</span>`).join('');
    if(dow<5)cells+='<div></div>'.repeat(dow);
    for(let day=1;day<=last.getDate();day++){
      if([0,6].includes(new Date(yr,mon-1,day).getDay()))continue;
      const key=months[month]+'-'+String(day).padStart(2,'0'),d=dayMap.get(key);
      if(!d){cells+=`<div class="ui-empty">${day}</div>`;continue;}
      const cls=d.amount>0?'profit':d.amount<0?'negative':'neutral';
      cells+=`<button class="${cls}" data-day="${key}" aria-label="${key} ${n(d.amount,true)}" title="${esc(d.basis||'交割明细')}"><span>${day}</span><strong>${Number.isFinite(d.amount)?n(d.amount,true):'待核'}</strong></button>`;
    }
    el('days').innerHTML=cells;
  }
  el('prev').onclick=()=>{month--;calendar();};
  el('next').onclick=()=>{month++;calendar();};
  el('days').onclick=e=>showDay(e.target.closest('button')?.dataset.day);
  el('back').onclick=()=>el('day-detail').close();
  function records(i){
    const rows=el('rows'),more=el('all');
    more.href=i===2?'weekly-trading-review/index.html':data.week+'/index.html#'+(i?'daily':'trades');
    more.firstChild.textContent=['本周交割 ','每日复盘 ','所有周报 '][i];
    if(i===0)rows.innerHTML=`<p>交割已核至 ${short(data.verified)}，最近成交 ${short(data.records[0].date)}。</p>`+
      table(['日期','成交时间','股票代码','股票名称','操作','成交价格','成交数量','成交金额（元）'],data.records.slice(0,8).map(r=>[r.date,r.time,r.code,`<a href="${data.week}/index.html#quote-${r.code}">${esc(r.name)}</a>`,r.side==='buy'?'<b class="gain">买入</b>':'<b class="loss">卖出</b>',r.price??'待核',r.qty.toLocaleString('en-US'),n(r.gross)]));
    if(i===1)rows.innerHTML=data.days.slice(-5).reverse().map(d=>`<button data-day="${d.date}" class="ui-note"><b>${short(d.date)}</b><span>${esc(d.summary)}</span></button>`).join('');
    if(i===2)rows.innerHTML=table(['周区间','周盈亏','收益率','期末权益','平均仓位'],folders.slice(-8).reverse().map((w,j)=>[`<a href="${w.url}">${esc(w.label)}</a>`,signed(w.profit),signed(w.rate,true),n(w.asset),Number.isFinite(w.position)?n(w.position)+'%':'待核']));
  }
  el('rows').onclick=e=>showDay(e.target.closest('button')?.dataset.day);
  buttons('view','view',records);calendar();records(0);
})();
