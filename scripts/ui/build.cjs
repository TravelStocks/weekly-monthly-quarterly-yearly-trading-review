const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {icons}=require('lucide');
const {root,files,html,read,json,doc,flat,week,weeks,latest,stats,data,scores,audit,dayByDate}=require('./data.cjs');
const out=path.join(__dirname,'preview');
const {analysisData,calendar,rounds}=require('./data.cjs');
const {createHash}=require('node:crypto');
const version=source=>createHash('sha256').update(source.replaceAll('\r\n','\n')).digest('hex').slice(0,12);
const accountScript='window.reviewData='+JSON.stringify(data).replaceAll('<','\\u003c')+';';
const outputs=new Set();
const write=(name,body)=>{
  outputs.add(name);
  const target=path.join(out,name);
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.writeFileSync(target,body);
};
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const money=(v,sign=false)=>v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:sign?'exceptZero':'auto'});
const tone=v=>v>0?'gain':v<0?'loss':'';
const icon=name=>`<svg class="ui-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name].map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([key,v])=>`${key}="${esc(v)}"`).join(' ')}/>`).join('')}</svg>`;
const button=(id,name,label)=>`<button type="button" class="ui-btn" id="${id}" aria-label="${label}" title="${label}">${icon(name)}</button>`;
const md=d=>d.slice(5).replace('-','/');
const folder=week.dir;
const period=md(folder.slice(0,10))+' – '+md(data.latest);
const monthRoot='monthly-quarterly-trading-review/';
const eventLinks=['replay','core-lessons','resonance'];
const navGroups=[
  ['复盘周期', ['House','账户总览','index.html'],['CalendarDays','周度复盘','weekly-trading-review/index.html'],['CalendarRange','月度复盘',monthRoot+'index.html#months'],['ChartNoAxesColumn','季度复盘',monthRoot+'index.html#quarters'],['Layers','年度复盘','yearly-trading-review/index.html']],
  ['交易分析',['ChartPie','盈亏分析','large-loss-review/index.html'],['BookOpen','案例库','success-failure-trade-review/index.html'],['ShieldCheck','模式审计','mode-audit/index.html']],
  ['体系建设',['Network','我的交易体系','system/index.html']]
];
const headings=['账户总览','周度复盘','盈亏分析','我的交易体系'];
function chrome(prefix,active,title,local=''){
  const links=navGroups.map(([label,...items])=>`<div class="ui-navgroup"><span>${label}</span>${items.map(([ic,name,url])=>`<a href="${prefix+url}"${active===name?' aria-current="page"':''} title="${name}" aria-label="${name}">${icon(ic)}<span>${name}</span></a>`).join('')}</div>`).join('');
  return `<a class="ui-skip" href="#ui-main">跳到主要内容</a>
  <div id="ui-scrim" hidden></div><aside id="ui-side" aria-label="站点目录">
  <a class="ui-logo" href="${prefix}index.html">${icon('TrendingUp')}<span>交易复盘</span></a>
  <nav aria-label="主导航">${links}</nav>${local}</aside>
  <header id="ui-bar">${button('ui-menu','PanelLeft','切换导航')}<h1>${title}</h1><div class="ui-spacer"></div>
  <button id="ui-search" aria-label="全站搜索" title="全站搜索">${icon('Search')}<span>搜索股票、模式、反思</span></button>
  <span class="ui-date" title="账户收盘 ${data.latest}，逐笔已核至 ${data.verified}">${icon('CalendarDays')}数据至 ${Number(data.latest.slice(5,7))}月${data.latest.slice(-2)}日</span>
  <button id="ui-theme" class="ui-btn" aria-label="切换深色模式" title="切换深色模式">${icon('Moon')}${icon('Sun')}</button></header>
  <dialog id="ui-dialog" aria-label="全站搜索"><div class="ui-row">${icon('Search')}<input type="search" id="ui-query" aria-label="搜索股票、模式、反思" placeholder="搜索股票、代码、模式、反思" autofocus>${button('ui-close','X','关闭搜索')}</div>
  <div id="ui-results" aria-live="polite"></div></dialog>`;
}
function head(prefix){
  return `<script>try{if(localStorage.getItem('review-skin')==='dark')document.documentElement.dataset.skin='dark'}catch{}</script>
  <link rel="stylesheet" href="${prefix}ui/workbench.css">
  <script src="${prefix}ui/common.js" defer data-root="${prefix}"></script>`;
}
function page(active,body,prefix='',local='',title=active){
  return `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · 交易复盘</title>${head(prefix)}</head>
  <body class="ui-root">${chrome(prefix,active,title,local)}<main id="ui-main" tabindex="-1">${body}</main></body></html>`;
}
function kpis(rows) {
  return `<dl class="ui-kpis">${rows.map(([k,v,t])=>`<div><dt>${k}</dt><dd class="${tone(t)}">${v}</dd></div>`).join('')}</dl>`;
}
function home(){
  const change=stats.changes.map(c=>`${md(c.date)} 原周报费用前估算 ${money(c.old)} 元，按次周期初校正为 ${money(c.equity)} 元。差额 ${money(c.equity-c.old,true)} 元计入周度衔接。`).join(' ');
  const metrics=kpis([['总资产（元）',money(week.equity)],['本周盈亏',money(week.pnl,true),week.pnl],['本周收益率',money(week.weekPct,true)+'%',week.weekPct],['周末权益最大回撤',money(stats.draw)+'%',stats.draw],['期末仓位',money(latest.endPositionPct)+'%']]);
  const $=doc(folder+'/index.html');
  const lessons=$('#core-lessons li').slice(0,3).map((i,n)=>`<li><a href="${folder}/index.html#${$('#'+eventLinks[i]).length?eventLinks[i]:'core-lessons'}"><b>${esc($(n).find('h3').text())}</b><p>${esc(flat($(n).find('.lesson-focus').text()))}</p></a></li>`).get().join('');
  const delta=week.equity-stats.opening;
  return page(headings[0],`${metrics}
    <section class="ui-plot" id="weekly-profit">
      <div class="ui-row ui-controls"><div class="ui-tabs ui-periods" id="ui-plot-mode" role="group" aria-label="走势"><button aria-pressed="true" data-mode="0">资金曲线</button><button aria-pressed="false" data-mode="1">周盈亏曲线</button></div>
        <select id="ui-field" aria-label="曲线指标"><option value="asset">总资产</option><option value="rate">收益率</option><option value="draw">回撤</option><option value="position">仓位</option><option value="profit">盈亏金额</option></select>
        <div id="ui-range" role="group" aria-label="时间范围">${['近一月','本季度','今年','全部'].map((label,i)=>`<button aria-pressed="${i===1}" data-scope="${i}">${label}</button>`).join('')}</div>
      </div>
      <div id="ui-graph" tabindex="0" role="group" aria-label="资金与盈亏走势" aria-describedby="ui-basis"></div>
      <div class="ui-chart-foot"><span id="ui-basis"></span><button id="ui-table-toggle" aria-expanded="false" aria-controls="ui-numbers">曲线明细 ${icon('ChevronDown')}</button></div>
      <div class="ui-scroll" id="ui-numbers" hidden></div>
    </section>
    <div class="ui-pair"><section id="weekly-calendar"><div class="ui-row ui-cal-head"><div class="ui-tabs ui-periods" id="ui-cal-mode" role="group" aria-label="盈亏日历视图"><button data-mode="0" aria-pressed="true">盈亏日历</button><button data-mode="1" aria-pressed="false">盈亏周历</button></div>
      <div class="ui-row ui-month">${button('ui-prev','ChevronLeft','上一月')}<strong id="ui-month"></strong>${button('ui-next','ChevronRight','下一月')}</div></div>
      <div id="ui-days"></div><div id="ui-weeks" hidden></div></section>
      <section><div class="ui-row"><h2>本周复盘</h2><small>${period}</small><a class="ui-more" href="${folder}/index.html">查看周报 ${icon('ArrowRight')}</a></div>
      <ol class="ui-points">${lessons}</ol></section></div>
    <section class="ui-records"><div class="ui-row"><h2>原始记录</h2><div id="ui-view" class="ui-tabs">${['交易记录','操作反思','周报归档'].map((t,i)=>`<button aria-pressed="${i===0}" data-view="${i}">${t}</button>`).join('')}</div>
    <a href="${folder}/index.html#trades" class="ui-more" id="ui-all">查看本周交割 ${icon('ArrowRight')}</a></div>
    <div id="ui-rows" class="ui-scroll"></div></section>
    <section id="ui-summary"><h2>账户核对</h2><div class="ui-stats"><div><b>成交胜率 ${money(stats.wins/stats.known*100)}%</b><p>${md(stats.start)} 起 ${stats.known} 轮含费闭环，${stats.wins} 轮盈利。排除缺金额、费用不全和未闭环记录。</p></div>
    <div><b>归档周盈亏合计 ${money(stats.total,true)} 元</b><p>计 ${weeks.length} 期，包含历史估值。${change}</p></div>
    <div><b>累计收益率待核</b><p>从 ${money(stats.opening)} 元至 ${money(week.equity)} 元，权益变化 ${money(delta,true)} 元，与周盈亏合计差 ${money(delta-stats.total,true)} 元。出入金和缺周待核。</p></div></div>
    <p>周末权益回撤以归档周末权益相对历史周末峰值计算。12/18 三笔成交已补，推算现金比确认余额少 0.73 元，未调入本周。<a href="${folder}/index.html#trade-carry">查看核对记录</a></p></section>
    <dialog id="ui-day-detail" aria-label="当日交割与反思"><div class="ui-row"><h2 id="ui-day-title"></h2>${button('ui-back','X','关闭日历详情')}</div><div id="ui-detail"></div></dialog>
    <script src="ui/account.js?v=${version(accountScript)}"></script><script src="ui/home.js?v=${version(read('scripts/ui/home.js'))}" defer></script>`);
}
function system(){
  const risk=require('../weekly-risk-rule.cjs');
  const discipline=doc('assets/trading-discipline.html');
  if(flat(discipline('.discipline-stop').text())===flat(risk.summary))discipline('.discipline-stop').remove();
  const names=scores[0].values.map(x=>x.name);
  const abilities=require('./growth.cjs')(scores.map(s=>s.month));
  assert(scores.every(s=>s.values.map(x=>x.name).join()===names.join()));
  const growth=names.map((name,i)=>{
    const dots=scores.map((s,k)=>[20+90*k,96-(s.values[i].value-1)*19]);
    const chart=`<svg viewBox="0 0 ${dots.at(-1)[0]+20} 115" class="ui-spark" aria-label="${name}评分变化" role="img"><path d="M${dots.map(p=>p.join(',')).join(' L')}" stroke="currentColor" fill="none" stroke-width="3"/>${dots.map(([x,y],k)=>`<circle cx="${x}" cy="${y}" r="5" fill="currentColor"><title>${scores[k].month} ${scores[k].values[i].value} 分</title></circle>`).join('')}</svg>`;
    return `<tr><th>${name}</th><td>${chart}</td>${scores.map(s=>`<td><a href="../${s.link}" title="${esc(s.values[i].reason)}">${s.values[i].value} 分</a></td>`).join('')}</tr>`;
  }).join('');
  return page(headings[3],`<section><h2>每周风险预算</h2><p>${esc(risk.summary)}</p><p>${esc(risk.basis)}</p><a href="../${folder}/index.html#preflight">最近一次盘前核对</a></section>
  ${discipline('body').html()}
  <section id="growth"><h2>交易能力成长曲线</h2><p>满分 5 分。前五项沿用原评分，攻击力和防守力按交割记录估分。9 月含 8 月 15 日至 9 月底，12 月评分截至 12/18，账表已核至 12/25。</p><div class="ui-scroll">
  <table><thead><tr><th>能力</th><th>阶段走势</th>${scores.map(s=>`<th>${Number(s.month.slice(-2))} 月<small>${s.stage}</small></th>`).join('')}</tr></thead><tbody>${growth}${abilities.rows}</tbody></table></div>${abilities.details}
  <p><a href="../2026-12-14_2026-12-18/index.html#learning-progress">交易成长记录</a> · <a href="../mode-audit/index.html">全交割模式审计</a></p></section>`,'../');
}
function removeFrame($){
  $('#ui-scrim,#ui-side,#ui-bar,#ui-dialog').each((_,n)=>{
    const gap=n.prev;
    if(gap?.type==='text'&&!gap.data.trim())$(gap).remove();
  });
  $('.ui-skip,#ui-scrim,#ui-side,#ui-bar,#ui-dialog').remove();
}
function refreshFrame($,file,active){
  if(!$('#ui-side').length)return false;
  const nav=$('#ui-side .ui-local').toString();
  removeFrame($);
  $('body').prepend(chrome('../',active,active,nav));
  write(file,$.html());
  return true;
}
function previousWeek(){
  const week=weeks.at(-2),folder=week.dir;
  assert.equal(folder,'2026-12-14_2026-12-18');
  const latest=json(folder+'/data/summary.json'),period='12/14 – 12/18';
  const file=folder+'/index.html';
  const $=doc(file);
  if(refreshFrame($,file,headings[1]))return;
  const originalIds=$('[id]').map((_,n)=>n.attribs.id).get();
  const labels=new Map($('.side nav a').toArray().map(n=>[$(n).attr('href').slice(1),$(n).text()]));
  const groups=[
    ['账户与风险',['top','preflight','week-essence','learning-progress','daily-account','friday','per-stock']],
    ['买卖点与成交',['charts','trades','daily']],
    ['深度反思',['week-notes','mainline-exit-review','auction-replay','exit-clock','second-review','shoukai-replay','leader-comparison','peer-pk','theme-grade','mainline-continuation','repair-context','first-ma10','core-lessons','theme-notes']],
    ['下周执行',['next-week','trading-discipline','pending']]
  ];
  labels.set('next-week','下周训练');
  const stocks=$('#charts .figure').toArray().map(n=>`<a href="#${n.attribs.id}">${$(n).find('h3').text().trim().split(' ')[0]} ${n.attribs.id.slice(-6)}</a>`).join('');
  const local=`<nav class="ui-local" aria-label="本周目录">${groups.map(([label,keys],i)=>`<details ${i<2?'open':''}><summary>${label}</summary>${keys.map(k=>`<a href="#${k}">${labels.get(k)}</a>${k==='charts'?`<details><summary>按股票查看</summary>${stocks}</details>`:''}`).join('')}</details>`).join('')}</nav>`;
  const main=$('main');
  $('head').append(head('../'));
  $('body').addClass('ui-root ui-week').prepend(chrome('../',headings[1],headings[1],local));
  $('.side').remove();
  $('.review-shell').attr('id','ui-main').attr('tabindex','-1');
  const previous=weeks.at(-3);
  $('#top').append('<p class="note">12/18 补单已核：首开股份两笔卖清，整轮 +1,865.68 元。浙大网新新买 200 股，次周卖清。以下保留当时复盘，周五缺单说明以<a href="../2026-12-21_2026-12-25/index.html#trade-carry">补单记录</a>为准。</p>');
  $('#top h1').replaceWith(`<h2>${esc($('#top h1 span').text())}</h2>`);
  $('#top .eyebrow').html(`<span>2026 年 ${period}</span><a href="../${previous.dir}/index.html">${icon('ChevronLeft')} 上一期</a><a href="../weekly-trading-review/index.html">全部周报 ${icon('ArrowRight')}</a>`);
  $('#top .numbers').replaceWith(kpis([['收盘总资产',money(week.equity)],['本周盈亏',money(week.pnl,true),week.pnl],['本周收益率',money(week.weekPct,true)+'%',week.weekPct],['平均收盘仓位',money(week.avgPosition)+'%'],['期末仓位',money(latest.endPositionPct)+'%']]));
  const practice=$('#learning-progress .practice').remove();
  const next=$('<section class="panel" id="next-week"><h2>下周训练</h2></section>').append(practice);
  main.append(next);
  $('#daily-account table thead tr').append('<th scope="col">当日操作标的</th>');
  $('#daily-account tbody tr').each((i,el)=>{
    const d=latest.account.days[i-1];
    const trades=d?dayByDate.get(d.date):null;
    const items=!d?'期初':trades.summaryOnly?'<a href="#friday">买入浙大网新，首开清仓 · 逐笔待核</a>':trades.trades.map(t=>`<span class="${t.side==='buy'?'gain':'loss'}">${t.side==='buy'?'买入':'卖出'}</span> ${esc(t.name)} ${t.code} × ${t.qty}`).join('<br>')||'无成交';
    $(el).append(`<td class="ui-trade-cell">${items}</td>`);
  });
  const fold=(node,label,open=false)=>{
    const wrap=$(`<details class="ui-fold"${open?' open':''}><summary>${esc(label)}</summary></details>`);
    node.before(wrap);
    wrap.append(node);
  };
  for(const id of groups.flatMap(g=>g[1])){
    const n=main.children('#'+id);
    assert.equal(n.length,1,id);
    main.append(n);
    if(!['top','week-essence','daily-account','per-stock','charts','next-week'].includes(id)) {
      const t=flat(n.children('h2').first().text());
      fold(n,t && t!==labels.get(id)?t:labels.get(id));
    }
  }
  $('#charts .figure').each((_,el)=>{
    const n=$(el);
    fold(n,n.find('h3').first().text(),['quote-600376','quote-000158'].includes(el.attribs.id));
  });
  $('#preflight').parent().children('summary').text('风控与盘前三问 · 周三较周初 −3.77%，未触线');
  $('#learning-progress').parent().children('summary').text('交易成长 · '+flat($('#growth-title').text()));
  const rows=$('#per-stock tbody tr').toArray();
  const table=$('#per-stock table').first();
  const tablebox=table.parent();
  const groupsByResult=new Map(['盈利闭环','亏损闭环','持平闭环','周四未平仓'].map(title=>[title,[]]));
  for(const row of rows){
    const cells=$(row).find('td');
    const pnl=Number(cells.eq(-2).text().replaceAll(',',''));
    assert(Number.isFinite(pnl));
    const key=cells.last().text().trim()!=='已实现'?'周四未平仓':pnl>0?'盈利闭环':pnl<0?'亏损闭环':'持平闭环';
    groupsByResult.get(key).push({pnl,row});
  }
  for(const [title,group] of groupsByResult){
    if(!group.length)continue;
    group.sort((a,b)=>Math.abs(b.pnl)-Math.abs(a.pnl));
    const copy=table.clone();
    copy.find('caption').text(title);
    copy.find('tbody').empty().append(group.map(item=>$(item.row).clone().get(0)));
    tablebox.before($('<div class="table-wrap" tabindex="0"></div>').append(copy));
  }
  tablebox.remove();
  const ids=new Set($('[id]').map((_,n)=>n.attribs.id).get());
  for(const key of originalIds)assert(ids.has(key),'Lost #'+key);
  write(file,$.html());
}
function weekly(){
  const file=folder+'/index.html',$=doc(file);
  if(refreshFrame($,file,headings[1]))return;
  const labels=new Map($('.side nav a').toArray().map(n=>[$(n).attr('href').slice(1),$(n).text()]));
  const groups=[['本周重点',['overview','preflight','core-lessons','account']],['买卖点与成交',['charts','trades','daily']],['反思与执行',['replay','resonance','trading-discipline','kiss']]];
  const fold=(node,label,open=false)=>{
    const wrap=$(`<details class="ui-fold"${open?' open':''}><summary>${esc(label)}</summary></details>`);
    node.before(wrap);wrap.append(node);
  };
  const stocks=$('#charts article').map((i,el)=>{
    const n=$(el),code=n.find('small').first().text().trim(),r=latest.rounds.find(x=>x.code===code);
    assert(r,code);
    n.attr('id','quote-'+code).addClass('figure');
    const pic=n.find('img');
    assert.equal(pic.attr('src'),`data/${code}.svg`);
    pic.replaceWith(read(folder+'/data/'+code+'.svg'));
    fold(n,`${r.name} ${code} · 本周 ${money(r.weekPnl,true)} 元`,i<2);
    return `<a href="#quote-${code}">${r.name} ${code}</a>`;
  }).get().join('');
  const local=`<nav class="ui-local" aria-label="本周目录">${groups.map(([label,keys])=>`<details open><summary>${label}</summary>${keys.map(k=>`<a href="#${k}">${labels.get(k)}</a>${k==='charts'?`<details><summary>按股票查看</summary>${stocks}</details>`:''}`).join('')}</details>`).join('')}</nav>`;
  $('head').append(head('../'));
  $('.side').remove();
  $('body').addClass('ui-root ui-week ui-current').prepend(chrome('../',headings[1],headings[1],local));
  $('.review-shell').attr('id','ui-main').attr('tabindex','-1');
  $('#overview h1').replaceWith('<h2>海能达回封前，题材已发出退潮信号</h2>');
  $('#overview .mast').html(`<span>2026 年 ${period} · 周五空仓</span><a href="../${weeks.at(-2).dir}/index.html">上一期</a><a href="../weekly-trading-review/index.html">全部周报</a>`);
  $('#overview .metrics').replaceWith(kpis([['收盘总资产',money(week.equity)],['本周盈亏',money(week.pnl,true),week.pnl],['本周收益率',money(week.weekPct,true)+'%',week.weekPct],['平均收盘仓位',money(week.avgPosition)+'%'],['期末仓位',money(latest.endPositionPct)+'%']]));
  const daily=$('#account table').first();
  daily.find('thead tr').append('<th scope="col">当日操作标的</th>');
  daily.find('tbody tr').each((i,tr)=>{
    const day=latest.account.days[i],items=dayByDate.get(day.date).trades.map(t=>`<span class="${t.side==='buy'?'gain':'loss'}">${t.side==='buy'?'买入':'卖出'}</span> <a href="#quote-${t.code}">${esc(t.name)}</a> × ${t.qty}`).join('<br>');
    $(tr).append(`<td class="ui-trade-cell">${items||'无成交'}</td>`);
    $('#daily .journal article').eq(i).attr('id','day-'+day.date.slice(-2));
  });
  const ranking=$('#account table').eq(1),box=ranking.parent();
  for(const direction of [1,-1]){
    const copy=ranking.clone();
    copy.find('tbody').empty();
    copy.find('caption').remove();
    copy.prepend(`<caption>${direction===1?'盈利':'亏损'}闭环</caption>`);
    for(const r of latest.rounds.filter(r=>direction*r.roundPnl>0).sort((a,b)=>Math.abs(b.roundPnl)-Math.abs(a.roundPnl))){
      const tr=ranking.find('tbody tr').filter((i,n)=>$(n).text().includes(r.name));
      assert.equal(tr.length,1);
      copy.find('tbody').append(tr.clone());
    }
    box.before($('<div class="table-wrap" tabindex="0"></div>').append(copy));
  }
  box.remove();
  const main=$('main'),footer=main.children('footer').remove();
  $('.lists').attr('id','ui-lists');
  for(const id of ['overview','preflight','core-lessons','account','charts','trades','daily','replay','resonance','ui-lists','kiss']){
    const n=main.children('#'+id);
    assert.equal(n.length,1,id);main.append(n);
    if(['trades','daily','resonance','ui-lists'].includes(id))fold(n,labels.get(id)||'三份交易清单');
  }
  fold($('#overview .overview-body'),'五分钟权益与个股贡献');
  fold($('#preflight'),'周亏风控 · 周二 09:40 首次采样触线，较周初 −5.28%');
  main.append(footer);
  write(file,$.html());
}
function analysis(isLoss){
  const dir=isLoss?'large-loss-review':'large-profit-review';
  const $=doc(dir+'/index.html');
  write(dir+'/data.json',JSON.stringify(analysisData[dir],null,2)+'\n');
  if(refreshFrame($,dir+'/index.html',headings[2]))return;
  $('head').append(head('../'));
  $('body').addClass('ui-root ui-analysis').prepend(chrome('../',headings[2],headings[2]));
  $('.shell').attr('id','ui-main').attr('tabindex','-1');
  $('.shell>nav').remove();
  $('main').prepend(`<nav class="ui-tabs ui-analysis-tabs" aria-label="盈亏方向"><a href="../large-profit-review/index.html" ${!isLoss?'aria-current="page"':''}>大利润</a><a href="../large-loss-review/index.html" ${isLoss?'aria-current="page"':''}>大亏损</a><a href="#ranking">${isLoss?'错误追踪':'有效做法'}</a><a href="#records">个股反思</a></nav>`);
  $('.hero .eyebrow,.hero .intro,.hero h1').remove();
  $('.hero-note p').text('交割已核至 12/25。个股按整轮含费盈亏统计，跨周只算一次。');
  const records=analysisData[dir].records;
  const entries=rounds.filter(r=>isLoss?r.roundPnl<0:r.roundPnl>0).map(r=>records.find(x=>x.code===r.code&&x.end===r.end)).sort((a,b)=>Math.abs(b.pnl)-Math.abs(a.pnl));
  const recent=entries.map(r=>`<article><small>${r.name} · ${md(r.start)} 至 ${md(r.end)}</small><strong><a href="#${r.id}">${money(r.pnl,true)} 元　${money(r.rate,true)}%</a></strong><p>${esc(r.summary)}</p></article>`).join('');
  $('.dec-update').attr('aria-label','最新闭环');
  $('.dec-title').html(`<b>${isLoss?'本周两轮亏损':'本次补齐的盈利闭环'}</b><a href="../${folder}/index.html#account">查看周报</a>`);
  $('.dec-update article').first().parent().html(recent);
  $('.dec-update>p').remove();
  const app=read(dir+'/app.js').replace(/\$\('coverage'\)\.textContent=.+?;\r?\n/,()=>"$('coverage').textContent='交割核对至 12/25，12/18 三笔已补。当前已平仓样本 '+closed.length+' 轮，历史浮动样本 '+floating.length+' 轮。';\n");
  write(dir+'/app.js',app);
  if(isLoss){
    $('#ranking h2').text('错误频次与复发记录');
    $('#ranking .subtle').text('按结束日或浮亏快照日统计。同一轮每类计一次，占比以筛选后的亏损轮次为准。多类金额有重叠，不可相加。');
    $('head').append('<script src="../ui/recurrence.js" defer></script>');
  }
  write(dir+'/index.html',$.html());
}
function search(){
  const index=[];
  const aliases=new Set(['2026-08-31_2026-09-04','2026-09-07_2026-09-11']);
  const seen=new Set();
  const append=(url,title,label,text)=>{
    const k=url+'|'+text;
    if(!seen.has(k)){seen.add(k);index.push([url,title,label,text]);}
  };
  const anchors=new Map();
  for(const file of html.slice().sort().reverse()){
    if(file==='index.html'||file==='system/index.html'||aliases.has(file.split('/')[0])||file.includes('/data/'))continue;
    const $=doc('scripts/ui/preview/'+file);
    const dir=file.split('/')[0];
    const w=weeks.find(item=>dir===item.dir);
    const title=w?w.label+' 周报':flat($('title').text()).split('|')[0].slice(0,48);
    anchors.set(file,new Set($('[id]').map((_,n)=>n.attribs.id).get()));
    $('script,style,svg,nav,aside,footer,#latest-review,#period-coverage,.trading-discipline').remove();
    append(file,title,'',flat($('h1').first().text()));
    for(const section of $('section,article,details[id],main>header')){
      const n=$(section),id=n.closest('[id]').attr('id');
      const label=flat(n.find('h2,h3,summary').first().text()).slice(0,60);
      const copy=n.clone();
      copy.find('section,article,details[id],table').remove();
      const text=flat(copy.text());
      if(text.length>5)append(file+(id?'#'+id:''),title,label,text);
    }
  }
  for(const d of data.days) {
    const [file,id]=d.source.split('#');
    if(id&&!anchors.get(file)?.has(id))d.source=file;
    if(d.source&&d.trades.length)append(d.source,d.date+' 交割','当日买卖',d.trades.map(t=>`${t.side==='buy'?'买入':'卖出'} ${t.name} ${t.code} ${t.qty} 股`).join('；'));
  }
  for(const r of audit.rounds){
    const url=r.sources.find(s=>s.includes('.html')&&anchors.has(s.split('#')[0]));
    if(!url)continue;
    const [file,id]=url.split('#');
    append(id&&anchors.get(file).has(id)?url:file,`${r.name} ${r.code}`,r.start+' 交易轮次',[r.analysis,r.entry,r.exit].join(' '));
  }
  for(const dir of ['large-profit-review','large-loss-review'])for(const r of analysisData[dir].records){
    append(dir+'/index.html#'+r.id,`${r.name} ${r.code}`,r.end+' '+(dir.includes('loss')?'亏损':'盈利'),r.summary);
  }
  append('system/index.html','我的交易体系','三份交易清单',flat(doc('assets/trading-discipline.html').text()));
  for(const [url] of index){
    const [file,id]=url.split('#');
    assert(file==='system/index.html'||anchors.has(file),file);
    if(id)assert(anchors.get(file).has(id)||analysisData[file.split('/')[0]]?.records.some(r=>r.id===id),url);
  }
  write('ui/search.json',JSON.stringify(index));
  return index.length;
}
for(const file of files){
  if(file.startsWith('scripts/')&&file!=='scripts/backtest-20261211.cjs')continue;
  fs.mkdirSync(path.dirname(path.join(out,file)),{recursive:true});
  fs.copyFileSync(path.join(root,file),path.join(out,file));
}
for(const file of ['common.js','home.js','recurrence.js']) write('ui/'+file,read('scripts/ui/'+file));
write('ui/workbench.css',read('scripts/ui/workbench.css')+'\n'+read('scripts/ui/archive.css'));
write('ui/lucide-license.txt',read('scripts/ui/node_modules/lucide/LICENSE'));
const hub=doc(monthRoot+'index.html');
hub('h2').each((_,n)=>{
  const t=flat(hub(n).text());
  if(t==='月份'||t==='季度')hub(n).attr('id',t==='月份'?'months':'quarters');
});
write(monthRoot+'index.html',hub.html());
const decUpdate=folder==='2026-12-21_2026-12-25';
if(decUpdate)previousWeek();
if(decUpdate)weekly();
write('index.html',home());
write('system/index.html',system());
analysis(true);
analysis(false);
write('large-loss-review/calendar-data.json',JSON.stringify(calendar,null,2)+'\n');
write('mode-audit/data.json',JSON.stringify(audit,null,2)+'\n');
write('mode-audit/conclusions.json',JSON.stringify(audit.conclusions,null,2)+'\n');
const archive=require('./archive.cjs');
const custom=new Set(['index.html',...(decUpdate?[week.dir+'/index.html',weeks.at(-2).dir+'/index.html']:[]),'large-profit-review/index.html','large-loss-review/index.html','system/index.html']);
for(const file of html)if(!custom.has(file))archive(file,{write,head,chrome,esc,kpis,money,icon,removeFrame});
const count=search();
write('ui/account.js',accountScript);
if(process.argv.includes('--publish')){
  for(const name of outputs){
    const target=path.resolve(root,name);
    assert(target.startsWith(root+path.sep)&&!name.startsWith('scripts/'),name);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    if(!fs.existsSync(target)||read(name)!==read('scripts/ui/preview/'+name))fs.copyFileSync(path.join(out,name),target);
  }
}
console.log({out,pages:new Set([...html,'system/index.html']).size,searchEntries:count,days:data.days.length,weekly:data.weekly.length,scores:scores.length});
