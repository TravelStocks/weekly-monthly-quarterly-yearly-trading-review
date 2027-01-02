(() => {
  'use strict';
  const main = document.querySelector('main.review-page, main#evidence');
  if (!main || main.dataset.weekly) return;
  const q = (s,r=main) => r.querySelector(s);
  const all = (s,r=main) => Array.from(r.querySelectorAll(s));
  const create = (tag,cls='',text='') => {
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    return el;
  };
  const link = (id,label,cls='') => {
    const el=create('a',cls,label); el.href='#'+id;return el;
  };
  const overview=q('#overview');
  if(!overview)return;
  const snapshot=main.id==='evidence';
  main.dataset.weekly=snapshot?'snapshot':'review';
  const scope=create('div','wr-scope');
  scope.append(create('b','',snapshot?'盘中资料':main.dataset.label||'周交割复盘'));
  const mast=q('.mast span',overview);
  if(mast)scope.append(mast);
  if(snapshot)scope.append(create('span','','个股行情 · 不计入账户统计'));
  overview.prepend(scope);
  const expand=node=>{for(let el=node;el&&el!==main;el=el.parentElement)if(el.tagName==='DETAILS')el.open=true;};
  const rows=t=>Array.from(t?.tBodies[0]?.rows||[]);
  const field=(t,n)=>Array.from(t?.tHead?.rows[0]?.cells||[]).findIndex(c=>c.textContent.trim()===n);
  const cell=(r,i)=>r.cells[i]?.textContent.trim()||'';

  const nav=create('nav','wr-nav');
  nav.setAttribute('aria-label','本期速查');
  const keys=[['overview','概览'],['leader-ten','十五条经验'],['preflight','风控'],['trading-discipline','清单'],['core-lessons','心得'],['learning-progress','成长'],['quantum-rotation','量子轮动'],['theme-beat','题材节奏'],['overnight-risk','隔夜风险'],['plan-checks','预案'],['account','账户'],['charts','买卖点'],['trades','交割'],['daily','逐日'],['pending','待核']];
  if(snapshot)for(const item of all('section[id^="quote-"]'))keys.push([item.id,q('h2',item)?.textContent||'原图']);
  const pairs=[];
  for(const [id,label] of keys){
    const section=q('#'+id);
    if(!section)continue;
    const a=link(id,label);nav.append(a);pairs.push([section,a]);
  }
  if(pairs.length>1){main.prepend(nav);nav.classList.toggle('wr-long',pairs.length>5);}
  let scheduled=false;
  const follow=()=>{
    scheduled=false;
    let pick=pairs[0],y=-Infinity;
    for(const pair of pairs){
      const rect=pair[0].getBoundingClientRect();
      if(!rect.height || rect.top>nav.getBoundingClientRect().bottom+68)continue;
      if(rect.top>y){pick=pair;y=rect.top;}
    }
    if(pick[1].hasAttribute('aria-current'))return;
    for(const [,a] of pairs)a.removeAttribute('aria-current');
    pick[1].setAttribute('aria-current','location');
    const a=pick[1];
    if(a.offsetLeft<nav.scrollLeft||a.offsetLeft+a.offsetWidth>nav.scrollLeft+nav.clientWidth)
      nav.scrollLeft=Math.max(0,a.offsetLeft-24);
  };
  const sync=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(follow);}};
  addEventListener('scroll',sync,{passive:true});
  addEventListener('resize',sync);
  main.addEventListener('toggle',sync,true);sync();

  const metrics=q('.ui-kpis',overview);
  if(metrics){
    const panel=q('.equity',overview);
    if(panel)expand(panel);
    for(const card of metrics.children){
      if(/^本周(盈亏|收益率)$/.test(q('dt',card)?.textContent.trim()))card.classList.add('wr-key');
    }
  }

  const risk=q('#preflight'),rules=q('#trading-discipline');
  if(risk)expand(risk);
  if(risk&&rules){
    const topBlock=el=>{while(el.parentElement!==main)el=el.parentElement;return el;};
    if(topBlock(rules)!==topBlock(risk) && (rules.parentElement===main||rules.parentElement.matches('details.ui-fold'))){
      const block=topBlock(rules);
      if(block===rules||block.children.length===2)topBlock(risk).after(block);
    }
    expand(rules);
  }

  for(const el of all('#core-lessons,#learning-progress,.weekly-core-lessons li,.panel:not(#charts,#trades,#daily)'))expand(el);
  all('#core-lessons .weekly-core-lessons > li').forEach((el,i)=>{
    el.style.setProperty('--wr-number','"'+String(i+1).padStart(2,'0')+'"');
  });

  const table=q('#trades .ledger table');
  const trades=rows(table);
  const cols=Object.fromEntries(['标的','日期','方向','成交时间','均价','股数'].map(k=>[k,field(table,k)]));
  const days=all('#daily .journal > article');
  if(days.length)expand(days[0]);
  const dayLabel=d=>d.firstElementChild?.textContent.match(/\d{2}\/\d{2}/)?.[0];
  function fillLink(row,full=false){
    const e=link(row.id,'','wr-fill');
    const side=cell(row,cols.方向),time=cell(row,cols.成交时间);
    const summary=full?[cell(row,cols.日期),time,side,cell(row,cols.股数)+' 股','@ '+cell(row,cols.均价)]:[time,cell(row,cols.标的),side];
    e.append(create('b','', '#' + cell(row,0)),document.createTextNode(summary.join(' ')));
    return e;
  }
  if(trades.length && Object.values(cols).every(c=>c>=0)){
    for(const d of days){
      const date=dayLabel(d);
      if(!date)continue;
      const items=trades.filter(r=>r.id&&cell(r,cols.日期)===date);
      const line=create('div','wr-moves');
      if(!items.length)line.textContent='本表未列当日成交';
      for(const item of items)line.append(fillLink(item));
      d.children[1]?.append(line);
    }
  }

  let resetFilter=()=>{};
  if(trades.length&&cols.标的>=0&&cols.方向>=0){
    expand(table);
    const bar=create('div','wr-tools'),stock=create('select'),side=create('select'),count=create('output');
    const options=(el,col,title)=>{
      el.setAttribute('aria-label',title);
      el.add(new Option('全部'+title,''));
      for(const s of new Set(trades.map(r=>cell(r,col)).filter(Boolean)))el.add(new Option(s,s));
    };
    options(stock,cols.标的,'标的');options(side,cols.方向,'方向');
    const filter=()=>{
      let n=0;
      for(const r of trades){
        r.hidden=!!((stock.value&&cell(r,cols.标的)!==stock.value)||(side.value&&cell(r,cols.方向)!==side.value));
        if(!r.hidden)n++;
      }
      count.textContent=n+' / '+trades.length+' 笔';
      bar.dataset.empty=n?'no':'yes';
    };
    stock.onchange=side.onchange=filter;
    bar.append(stock,side,count);
    table.closest('.ledger').before(bar);
    resetFilter=()=>{stock.value=side.value='';filter();};
    const showHash=()=>{if(trades.some(r=>r.hidden&&'#'+r.id===location.hash))resetFilter();};
    addEventListener('hashchange',showHash);
    document.addEventListener('click',ev=>{
      const a=ev.target.closest('a');
      if(a&&trades.some(r=>r.hidden&&'#'+r.id===a.hash))resetFilter();
    },true);
    filter();
  }

  if(trades.length&&Object.values(cols).every(c=>c>=0)){
    const charts=all('#charts article[id^="quote-"]');
    const matches=chart=>q('h3',chart)?.firstChild?.textContent.trim();
    for(const item of charts){
      const stock=matches(item), code=item.id.slice(6);
      if(!stock||!/^\d{6}$/.test(code)||charts.filter(c=>matches(c)===stock).length!==1)continue;
      const linked=trades.filter(r=>r.id&&[stock,code,stock+' '+code].includes(cell(r,cols.标的)));
      if(!linked.length)continue;
      const strip=q('.markers',item)||create('div');
      strip.classList.add('wr-map');
      strip.prepend(create('strong','','对应交割'));
      for(const row of linked){
        if(!all('a',strip).some(a=>a.hash==='#'+row.id))strip.append(fillLink(row,true));
        const td=row.cells[cols.标的];
        if(!q('a',td))td.replaceChildren(link(item.id,td.textContent.trim()));
      }
      const chart=q('.chart',item);
      if(chart)chart.before(strip);else item.append(strip);
    }
  }

  const questions=all('#plan-checks ol.questions > li');
  if(questions.length){
    const controls=create('div','wr-tools wr-practice'),status=create('output'),clear=create('button','','清空本次标记');
    clear.type='button';controls.append(status,clear);
    const fields=questions.map((li,i)=>{
      const box=create('input','wr-check');
      box.type='checkbox';
      box.setAttribute('aria-label','复核第'+(i+1)+'项：'+li.textContent.trim());
      li.prepend(box);return box;
    });
    function tally(){
      const n=fields.filter(f=>f.checked).length;
      status.textContent='本次复核 '+n+' / '+fields.length;
      clear.disabled=!n;
    }
    fields.forEach(f=>f.onchange=tally);
    clear.onclick=()=>{fields.forEach(f=>f.checked=false);tally();};
    const group=q('#plan-checks .twins')||questions[0].parentElement;
    group.before(controls);tally();
  }

  const daily=q('#account table'),dateCol=field(daily,'日期');
  const rateCol=Math.max(field(daily,'日收益率'),field(daily,'收益率'));
  if(rateCol>=0&&dateCol>=0&&rows(daily).length){
    const values=rows(daily).map(row=>{
      const date=cell(row,dateCol),raw=cell(row,rateCol).replace('−','-').replace(/\s/g,'');
      const value=/^[+-]?\d+(\.\d+)?%$/.test(raw)?Number(raw.slice(0,-1)):null;
      return {date,value,day:days.find(d=>dayLabel(d)===date)};
    });
    const chart=create('div','wr-week'),plot=create('div','wr-plot');
    chart.setAttribute('role','group');
    chart.setAttribute('aria-label','账户日收益率');
    const rates=values.map(d=>d.value).filter(Number.isFinite);
    const high=Math.max(0,...rates),low=Math.min(0,...rates);
    const step=[.25,.5,1,2,2.5,5,10,20,50,100].find(n=>n*4>=high-low)||100;
    const above=Math.max(1,Math.ceil(high/step)),below=Math.max(1,Math.ceil(-low/step));
    const zero=above/(above+below)*100;
    plot.style.setProperty('--wr-days',values.length);
    plot.style.setProperty('--wr-zero',zero+'%');
    for(let tick=above;tick>=-below;tick--){
      const grid=create('div','wr-tick'+(tick===0?' wr-zero':''));
      grid.style.top=(above-tick)/(above+below)*100+'%';
      grid.setAttribute('aria-hidden','true');
      grid.append(create('span','',tick*step+'%'));
      plot.append(grid);
    }
    for(const {date,value,day} of values){
      const item=day?.id?link(day.id,'','wr-column'):create('div','wr-column');
      const label=value===null?'待核':(value>0?'+':'')+value.toFixed(2)+'%';
      item.dataset.sign=value>0?'up':value<0?'down':'flat';
      item.setAttribute('aria-label',date+' 日收益率 '+label);
      item.style.setProperty('--wr-height',Math.abs(value??0)/step/(above+below)*100+'%');
      if(value!==null)item.append(create('i'));
      item.append(create('b','',label),create('span','',date));
      plot.append(item);
    }
    chart.append(create('h3','','每日收益率'),plot);
    if(metrics)metrics.after(chart);else overview.append(chart);
  }
  if(snapshot){
    const source=q('p.source');
    if(source)overview.append(source);
  }
  let printState;
  addEventListener('beforeprint',()=>{
    if(printState)return;
    const folds=all('details:not([open])'),hidden=trades.filter(t=>t.hidden);
    printState={folds,hidden};folds.forEach(d=>d.open=true);hidden.forEach(t=>t.hidden=false);
  });
  addEventListener('afterprint',()=>{
    if(!printState)return;
    printState.folds.forEach(d=>d.open=false);printState.hidden.forEach(t=>t.hidden=true);
    printState=null;
  });
})();
