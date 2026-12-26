const {doc,flat,week,weeks,data,latest,stats,audit,read}=require('./data.cjs');
const assert=require('node:assert/strict');
const activeFor=file=>file.startsWith('monthly-')?(file.includes('-q')&&/\/\d{4}-q\d\//.test(file)?'季度复盘':'月度复盘'):
  /^(yearly|quarter)/.test(file)?'年度复盘':file.startsWith('mode-')?'模式审计':/^(research|success)/.test(file)?'案例库':'周度复盘';
const directory='monthly-quarterly-trading-review/index.html';

module.exports=function archive(file,{write,head,chrome,esc,kpis,money,icon}){
  const $=doc('scripts/ui/preview/'+file),prefix='../'.repeat(file.split('/').length-1),active=activeFor(file);
  const body=$('body');
  const hub=file===directory;
  if(file.endsWith('/data/midweek.html')){
    for(const attr of ['src','href'])$('['+attr+'^="assets/"]').each((i,n)=>$(n).attr(attr,'../'+n.attribs[attr]));
  }
  const isWeek=/^2026-\d\d-\d\d_.*\/index.html$/.test(file);
  const sourceIds=new Set($('[id]').toArray().map(n=>n.attribs.id));
  const existing=$('#ui-side').length;
  if(existing){
    if(!body.hasClass('ui-archive'))return;
    const nav=$('#ui-side .ui-local').toString();
    $('.ui-skip,#ui-scrim,#ui-side,#ui-bar,#ui-dialog').remove();
    body.prepend(chrome(prefix,active,hub?'月度 / 季度复盘':active,nav));
    write(file,$.html());return;
  }
  if(file.includes('/data/'))$('a[href^="../"]').each((i,n)=>$(n).attr('href','../'+n.attribs.href));
  const report=weeks.find(w=>file===w.dir+'/index.html');
  const label=report?.label||week.label;
  const prev=report?weeks[weeks.indexOf(report)-1]:null;
  const next=report?weeks[weeks.indexOf(report)+1]:null;
  const shell=$('<div id="ui-main" tabindex="-1"></div>');
  const archivedSide='nav.side,nav.rail,aside.side,aside.sidebar,aside.rail,aside.side-nav,.layout>aside';
  const local=new Map(),stocks=new Map();
  function addLink(key,title){
    if(!key||!title||key==='ui-main'||!sourceIds.has(key))return;
    const stock=/^(stock-|quote-|symbol-|map-)\d{6}$/.test(key);
    const collection=stock?stocks:local;
    if(!collection.has(key))collection.set(key,flat(title).slice(0,40));
  }
  $(archivedSide).find('a[href^="#"]').each((i,n)=>addLink(n.attribs.href.slice(1),$(n).text().replace(/^\s*\d{2}\s*(?=[\u4e00-\u9fa5])/,'').trim()));
  $(archivedSide).addClass('ui-old-nav');
  $('body>.skip,body>.skip-link,.shell>.top-nav').addClass('ui-old-nav');
  if(hub){
    $('h2').each((i,n)=>{
      const label=flat($(n).text());
      if(['月份','季度'].includes(label))$(n).attr('id',label==='月份'?'months':'quarters');
    });
    local.set('months','月份');
    local.set('quarters','季度');
    $('.hero').addClass('ui-index-header');
    $('.hero h1').text('2026 年复盘');
    $('.hero .button-row').addClass('ui-old-nav');
    $('.month-card,.quarter-card').not('.active').each((i,n)=>{
      if(!$(n).attr('href')||$(n).attr('href').startsWith('#'))$(n).addClass('ui-unavailable');
    });
  }
  function fold(n,title,open=false){
    if(!n.length||n.parent().is('details')||n.hasClass('ui-old-nav'))return;
    const wrap=$(`<details class="ui-archive-fold"${open?' open':''}><summary>${esc(title)}</summary></details>`);
    n.before(wrap);wrap.append(n);
  }
  if(file==='weekly-trading-review/index.html'){
    const main=$('main'),panel=$('.overview-panel');
    $('#latest-review').html(`<div class="ui-section-title"><h2>最新周报 · ${label}</h2><a href="../${week.dir}/">${latest.count} 笔交割 ${icon('ArrowRight')}</a></div><p>${esc(latest.reflection.synopsis)}</p>`);
    main.children('.hero').remove();
    main.children('section').filter((i,n)=>$(n).find('h2').first().text().includes('账户核算')).remove();
    addLink('latest-review','最新周报');
    panel.attr('id',panel.attr('id')||'weekly-ledger');
    local.set(panel.attr('id'),'资金曲线与周明细');
    addLink('archive','周报归档');
    const chartTitle=panel.find('.chart-head h2');
    chartTitle.text('归档周资金曲线');
    chartTitle.after('<a class="ui-more" href="../index.html#weekly-profit">自然周盈亏曲线</a>');
    const note=panel.find('.chart-head p');
    const basis=$('<details class="ui-archive-fold"><summary>数据来源与核算差异</summary></details>');
    basis.append(note);panel.append(basis);
    const body=panel.find('tbody');
    body.append(body.children('tr').toArray().reverse());
    main.append($('.cycle-motto'));
    fold($('.cycle-motto'),'周期格言');
    const rows=main.find('.archive>a');
    for(const el of rows){
      const code=el.attribs.href.split('/')[1],w=weeks.find(w=>w.dir===code);
      if(!w)continue;
      const original=$(el).clone();
      const label=original.find('h3').first().text()||w.label;
      const facts=original.find('p').map((i,n)=>flat($(n).text())).get().join(' ');
      $(el).html(`<b>${esc(label)}</b><span class="${w.pnl>0?'gain':'loss'}">${money(w.pnl,true)} 元　${money(w.weekPct,true)}%</span><span>${esc(facts.split('。')[0]||w.equityStatus)}</span>${icon('ArrowRight')}`).addClass('ui-archive-line');
      if(facts)$(el).attr('title',facts);
    }
    main.addClass('ui-week-hub');
  }
  if(file==='mode-audit/index.html'){
    $('meta[name=description]').attr('content','2026-04-20 至 2026-12-25 交易模式与执行审计');
    $('.masthead .lead strong').first().text('2026-04-20 至 2026-12-25');
    $('#hdr-fills-through,#hdr-snapshot-through').text(data.latest);
    $('.boundary-alert').text('12/18 三笔成交已补核，现金差 0.73 元单列。');
    $('.top-nav a[href^="#"]').each((i,n)=>addLink(n.attribs.href.slice(1),$(n).text()));
    body.addClass('ui-audit');
  }
  $('#period-coverage').html(`<div class="ui-section-title"><h2>截至 ${data.latest} · ${weeks.length} 期周报</h2><a href="${prefix}${week.dir}/index.html">最新周报 ${icon('ArrowRight')}</a></div><p>期末权益 ${money(week.equity)} 元，周盈亏 <b class="${week.pnl>0?'gain':'loss'}">${money(week.pnl,true)} 元（${money(week.weekPct,true)}%）</b>。${esc(latest.reflection.synopsis)}</p>`);
  if(file==='yearly-trading-review/index.html'){
    const cover=$('#period-coverage');
    cover.append(kpis([['收盘权益',money(week.equity)],['归档周合计',money(stats.total,true),stats.total],['周末最大回撤',money(stats.draw)+'%',stats.draw],['核实交割',audit.counts.fills+' 笔'],['含费闭环',stats.known+' 轮']]));
    cover.append('<p>归档统计从 4 月 20 日起。全年收益率缺完整期初权益和出入金记录，暂不折算。</p><a href="../index.html#weekly-profit">查看周盈亏曲线</a>');
    $('main>section').slice(2).each((i,n)=>fold($(n),$(n).find('h2').first().text()||'年度材料'));
  }
  if(file==='success-failure-trade-review/index.html'){
    $('#recent').prepend(`<div class="ui-section-title"><h2>12/21 – 12/25 · 海能达、首开股份、浙大网新</h2><a href="../${week.dir}/index.html#charts">逐股买卖点</a></div><p>${esc(latest.reflection.synopsis)}</p>`);
  }
  if(report){
    const m=$('main>.page,main.review-page,main.page,main.page-shell,.app-shell>.page').first();
    const links=[[prev,'前一周'],[next,'后一周']].filter(([w])=>w).map(([w,s])=>`<a href="../${w.dir}/index.html">${s}</a>`).join('');
    m.prepend(`<div class="ui-section-title ui-dated"><b>2026 · ${label}</b>${links}<a href="../weekly-trading-review/#archive">全部周报</a></div>`);
    if(report.dir.startsWith('2026-10-19'))m.find('.ui-dated').after('<p class="ui-revised">次周期初核实权益 10,413.75 元，周盈亏 −710.11 元。下方原报告保留费用前估算。</p>');
    if(report.dir.startsWith('2026-12-07'))m.find('.ui-dated').after('<p class="ui-revised">12/11 两笔卖出已在次周交割核实，详情见<a href="../2026-12-14_2026-12-18/#trades">后续周报</a>。</p>');
    if(!m.find('.ui-kpis').length)m.find('.ui-dated').after(kpis([['收盘总资产',money(report.equity)],['本周盈亏',money(report.pnl,true),report.pnl],['本周收益率',money(report.weekPct,true)+'%',report.weekPct],['平均收盘仓位',Number.isFinite(report.avgPosition)?money(report.avgPosition)+'%':'待核'],['周末权益回撤',money(data.weekly[weeks.indexOf(report)].draw)+'%',-1]]));
    m.find(':scope > .hero .metrics,:scope > .hero .stats,:scope > .review-hero .numbers').each((i,n)=>fold($(n),'原周报统计'));
    m.find('section[id]').each((i,n)=>{
      const name=$(n).find('h2').first().text();
      if(/^(trades|trade-records|missing|pending|raw-notes|reference|source|methods|basis|record-detail)$/.test(n.attribs.id)&&name)fold($(n),name);
    });
  }
  if(file.startsWith('monthly-')&&!hub)body.addClass('ui-period-page');
  if(file.startsWith('success-'))body.addClass('ui-cases');
  if(isWeek)body.addClass('ui-history-week');
  const existingLinks=local.size;
  if(existingLinks===0){
    $('main section[id],main>header[id],.page>section[id],.page>header[id]').each((i,n)=>{
      const label=$(n).find('h2,h1').first().text();
      if(label)addLink(n.attribs.id,label);
    });
  }
  $('[id^="stock-"],[id^="quote-"]').each((i,n)=>{
    const code=n.attribs.id.match(/(\d{6})$/)?.[1];
    if(!code)return;
    const name=flat($(n).find('h3,h2,summary span').first().text()).split(/[ ·]/)[0].replace(code,'');
    if(name)stocks.set(n.attribs.id,name+' '+code);
  });
  if(isWeek){
    $('#charts h3,#stocks .stock-card h3,#stocks .stock-panel h3,#charts h4').each((i,n)=>{
      const t=flat($(n).text());
      if(!t||/走势|分钟|买卖点|口径|盈亏核对/.test(t))return;
      const code=t.match(/\d{6}/)?.[0]||$(n).closest('.stock-card').find('.code').first().text();
      if(code&&[...stocks.values()].some(s=>s.includes(code)))return;
      const key=n.attribs.id||'map-archived-'+i;
      $(n).attr('id',key);stocks.set(key,t.slice(0,23));
    });
  }
  const links=map=>[...map].map(([id,title])=>`<a href="#${esc(id)}">${esc(title)}</a>`).join('');
  const nav=`<nav class="ui-local" aria-label="本页目录">${local.size?`<details open><summary>本页目录</summary>${links(local)}</details>`:''}<details id="ui-tickers" ${stocks.size?'':'hidden'}><summary>按股票查看</summary>${links(stocks)}</details></nav>`;
  $('head').append(head(prefix));
  body.addClass('ui-root ui-archive');
  const children=body.children().not('script,style,link,.lightbox,dialog');
  shell.append(children);
  body.prepend(shell).prepend(chrome(prefix,active,hub?'月度 / 季度复盘':active,nav));
  const kept=new Set($('[id]').toArray().map(n=>n.attribs.id));
  for(const id of sourceIds)assert(kept.has(id),file+' lost '+id);
  write(file,$.html());
};
