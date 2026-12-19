// Regenerate the dated entry points from the same rows as the weekly chart.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const {weeks, archiveCount} = JSON.parse(read('weekly-trading-review/overview-data.json'));
const last = weeks.at(-1);
const prev = weeks.at(-2);
const summary = JSON.parse(read('weekly-trading-review/' + last.source));
const label = last.label.replace('-', '–');
const href = last.href.slice(1);
const signed = x => Number.isFinite(x) ? (x > 0 ? '+' : '') + x.toFixed(2) : '待核';
const result = signed(last.pnl) + ' 元（' + signed(last.weekPct) + '%）';
const friday = summary.fridaySnapshot;
const snapshotOnly = Boolean(friday && summary.verifiedFillsThrough && summary.verifiedFillsThrough < friday.date);
const partial = snapshotOnly || friday?.rows?.some(r => r.fillCount == null && r.todaySellQty > 0);
const reflection = summary.reflection?.synopsis;
const status = partial && reflection ? '反思已补 · 周五逐笔待补' : snapshotOnly ? '周五收盘已核 · 逐笔待补' : partial ? '逐笔待补' : '查看周报';
const average = Number.isFinite(last.avgPosition) ? `平均收盘仓位 ${last.avgPosition.toFixed(2)}%。` : '';
const detail = average + (snapshotOnly ? `截至 ${summary.verifiedFillsThrough.slice(5)} 核对 ${summary.count} 笔，周五按收盘截图核算。期末仓位 ${friday.positionPct.toFixed(2)}%。` : partial ? `${summary.count} 笔逐笔交割，另有周五 ${friday.rows.length} 个标的卖出汇总。${friday.rows.map(r=>r.name+' '+r.todaySellQty+' 股').join('、')}，期末仓位 ${friday.positionPct.toFixed(2)}%。` : '') + (reflection ? '本周反思：'+reflection : '成交明细与核算范围见当周复盘。');
const headline = `${label} · 全周账户收益 ${result}，期末总资产 ${last.equityLabel} 元。`;
const audit = JSON.parse(read('mode-audit/data.json'));
const days = JSON.parse(read('large-loss-review/calendar-data.json'));
const totals = ['profit','loss'].map(type=>JSON.parse(read('large-'+type+'-review/data.json')).records.length);
const end = last.href.split('_').at(-1).slice(0,-1);
const stamp = end.slice(5).replace('-', '/');
const check = process.argv.includes('--check');
if (check) {
  assert.equal(days.days.at(-1).date, end);
  assert.equal(audit.snapshotThrough, end);
  for (const type of ['profit', 'loss']) {
    const data = JSON.parse(read('large-' + type + '-review/data.json'));
    assert.equal(data.audit.snapshotThrough, end);
    assert.equal(data.audit.tradesThrough, audit.verifiedFillsThrough);
  }
  assert.equal(days.tradeCount, days.days.reduce((sum,d)=>sum+(d.tradeCount??0),0));
  assert.equal(archiveCount, new Set(weeks.map(w=>w.href)).size);
  assert.equal(summary.endEquity, last.equity);
  assert.equal(summary.accountProfit, last.pnl);
  if (summary.account?.rankDailyExtremes && partial) {
    const week = summary.account.days;
    assert.equal(week.at(-1).date, friday.date);
    assert.equal(week.reduce((sum,d)=>sum+Math.round(d.pnl*100),0), Math.round(last.pnl*100));
    assert.equal(week.reduce((sum,d)=>sum+d.position,0)/week.length, last.avgPosition);
    for (const day of week) {
      const entry = days.days.find(d=>d.date===day.date);
      assert.equal(entry.income.amount, day.pnl);
      assert.equal(entry.closingPositionPct, day.position);
    }
  }
  assert.equal(summary.accountReturn.toFixed(2), last.weekPct.toFixed(2));
  for (const w of weeks) assert.ok(fs.existsSync(path.join(root,'weekly-trading-review',w.href,'index.html')), w.href);
}
for (const file of ['index.html', 'weekly-trading-review/index.html', 'monthly-quarterly-trading-review/index.html', 'yearly-trading-review/index.html', 'success-failure-trade-review/index.html']) {
  const before = read(file);
  const home = file === 'index.html';
  const link = home ? href : last.href;
  let html = before;
  function update(pattern, value) {
    assert.ok(pattern.test(html), file + ': missing ' + pattern);
    html = html.replace(pattern, () => value);
  }
  if (home || file.startsWith('weekly-')) {
    update(/(<span>周度归档|<span>周报数量)<\/span><strong[^>]*>.*?<\/strong>/,`<span>${home?'周度归档':'周报数量'}</span><strong>${archiveCount}</strong>`);
    update(/<span>最新复盘区间<\/span>[\s\S]*?<\/small>/,`<span>最新复盘区间</span><strong>${label}</strong><small>${status}</small>`);
    update(/<span>最新期末总资产<\/span>[\s\S]*?<\/small>/,`<span>最新期末总资产</span><strong>${last.equityLabel}</strong><small>截至 ${stamp} · ${last.equityStatus}</small>`);
    update(/<a class="button" href="[^"]+">最新周复盘<\/a>/,`<a class="button" href="${link}">最新周复盘</a>`);
    const metrics = `<div class="mini-grid"><span>全周账户收益<b>${signed(last.pnl)} 元</b></span><span>全周收益率<b>${signed(last.weekPct)}%</b></span><span>期末总资产<b>${last.equityLabel}</b></span><span>期末仓位<b>${summary.endPositionPct == null ? '待核' : summary.endPositionPct.toFixed(2)+'%'}</b></span></div>`;
    const close = summary.account?.days?.at(-1);
    const day = friday && Number.isFinite(close?.pnl)
      ? `周五权益变动 ${signed(close.pnl)} 元，券商显示 ${signed(friday.displayedDayPnl)} 元，差额待核。` : '';
    const anchor = summary.reflection?.digest?.anchor ?? summary.reflection?.exitReview?.anchor ?? summary.reflection?.anchor;
    const jump = reflection && anchor ? ` <a class="button secondary" href="${link}#${anchor}">本周反思</a>` : '';
    update(/<section class="panel" id="latest-[^"]+">[\s\S]*?<\/section>/,`<section class="panel" id="latest-review"><h2>最新周：${label} · ${status}</h2>${metrics}<p>${day}${detail}</p><a class="button" href="${link}">查看最新交割复盘</a>${jump}</section>`);
    if (home) {
      update(/<a class="week-card" href="\.\/weekly-trading-review\/">[\s\S]*?<\/a>/,`<a class="week-card" href="./weekly-trading-review/"><div class="week-head"><h3>周度交割复盘</h3><span class="chip">时间 1</span></div><p>${headline}${detail}</p><div class="mini-grid"><span>周报 <b>${archiveCount} 篇</b></span><span>最新 <b>${label}</b></span><span>状态 <b>${status}</b></span></div></a>`);
      update(/<p id="(?:dec03-latest|latest-link)">.*?<\/p>/,`<p id="latest-link"><a href="${link}">${headline}查看本周交割明细</a></p>`);
      update(/<p>从4月20日开始[^<]+<\/p>/,`<p>从4月20日开始，截至 ${audit.snapshotThrough.slice(5).replace('-', '/')} 已归档 ${audit.counts.fills} 笔逐笔交割、${audit.counts.rounds} 个交易轮次。逐笔核到 ${audit.verifiedFillsThrough.slice(5).replace('-','/')}，持仓快照与成交分列。</p>`);
      update(/月度承接周度结果[^<]+/,`月度承接周度结果，季度检查模式和仓位。周报已汇总至 ${stamp}，自然月和季度另行结算。`);
      update(/年度层面聚焦[^<]+/,`年度层面聚焦账户变化、交易模式与纪律。已汇总 ${archiveCount} 篇周报，最新期末资产 ${last.equityLabel} 元。`);
      update(/<p>筛出单轮[^<]+/,`<p>筛出单轮收益率超过 +2% 的个股与 ETF，已归档 ${totals[0]} 条。${stamp} 仅见截图的盈亏单列，不计入已核闭环。`);
      update(/<p>个股视角[^<]+/,`<p>个股视角已归档 ${totals[1]} 条亏损记录（含历史浮亏）。盈亏日历已更新至 ${days.end.slice(5).replace('-', '/')}。`);
    } else {
      const percent = value => Number.isFinite(value) ? value.toFixed(2)+'%' : '待核';
      const tone = value => value > 0 ? 'is-profit' : value < 0 ? 'is-loss' : '';
      const count = summary.count ?? summary.tradeCount;
      const fiveDays = summary.account?.days?.length === 5;
      const archiveMetrics = [
        ['全周账户收益', signed(last.pnl), tone(last.pnl)],
        ['全周收益率', Number.isFinite(last.weekPct) ? signed(last.weekPct)+'%' : '待核', tone(last.weekPct)],
        [friday ? '周五总资产' : '期末总资产', last.equityLabel],
        [partial ? '已核逐笔交割' : '交割笔数', Number.isInteger(count) ? count+' 笔' : '待核'],
        [friday ? '周五仓位' : '期末仓位', percent(summary.endPositionPct ?? summary.account?.endingPosition)],
        [fiveDays ? '五日收盘平均仓位' : '收盘平均仓位', percent(last.avgPosition)]
      ];
      const grid = archiveMetrics.map(([title,value,cls]) =>
        `<span>${title}<b${cls ? ' class="'+cls+'"' : ''}>${value}</b></span>`).join('');
      // Only regenerate the latest archive entry. Historical cards retain their original basis.
      const firstCard = /<a class="week-card[^"]*"[^>]*>[\s\S]*?<\/a>/;
      if (snapshotOnly && !html.includes(`data-week="${last.href.split('/')[1]}"`)) {
        const entry = `<a class="week-card latest-link" data-week="${last.href.split('/')[1]}" href="${last.href}"><div class="week-head"><h3>${label}</h3><span class="chip">${status}</span></div><div class="mini-grid"></div><p>${detail}</p></a>`;
        html = html.replace('class="week-card latest-link"', 'class="week-card"').replace('<div class="archive">','<div class="archive">'+entry);
      }
      const card = html.match(firstCard)?.[0];
      assert.ok(card?.includes(`href="${last.href}"`), 'Missing latest weekly archive card');
      assert.ok(card.includes('<div class="mini-grid">'), 'Missing archive metrics');
      let latestCard = card.replace(/<div class="mini-grid">[\s\S]*?<\/div>/, `<div class="mini-grid">${grid}</div>`);
      if (reflection) {
        latestCard = latestCard.replace(/<span class="chip">[^<]*<\/span>/, `<span class="chip">${status}</span>`)
          .replace(/<p>(?:<b>本周反思：<\/b>[^<]*<br>)?/, `<p><b>本周反思：</b>${reflection}<br>`);
      }
      update(firstCard, latestCard);
      update(/<a class="button secondary" href="[^"]+">进入上周交割[^<]*<\/a>/,`<a class="button secondary" href="${prev.href}">进入上周交割复盘</a>`);
      update(/<span>最新资料状态<\/span>[\s\S]*?<\/small>/,`<span>最新资料状态</span><strong>${status}</strong><small>逐笔与汇总分列</small>`);
      update(/<section class="panel"><span class="label">Latest Review<\/span>[\s\S]*?<\/section>/,`<section class="panel"><span class="label">Latest Review</span><h2>${label} · 账户核算</h2><p>${headline}${summary.weeklyReturnBasis || last.equityNote || ''}</p><a class="button" href="${link}">查看本周交割复盘</a></section>`);
      if (check) {
        const cards = Array.from(html.matchAll(/<a class="week-card[^"]*"[^>]*href="([^"]+)"/g), m=>m[1]);
        assert.equal(cards[0], last.href);
        assert.equal(cards.length, archiveCount);
        assert.ok(html.includes(last.equityLabel));
      }
    }
  } else {
    const section = `<section class="panel" id="period-coverage"><h2>截至 ${end} · ${archiveCount} 篇周报</h2><p>${headline}${detail}</p><p><a href="${link}">查看当周交割</a> · <a href="../weekly-trading-review/">周度账户曲线</a> · <a href="../mode-audit/">${audit.counts.rounds} 轮模式审计</a></p></section>`;
    if (html.includes('id="period-coverage"')) update(/<section class="panel" id="period-coverage">[\s\S]*?<\/section>/,section);
    else html = html.replace('</section>', '</section>'+section);
  }
  if (check) assert.equal(html===before,true,'Out of sync: '+file);
  else if (html !== before) fs.writeFileSync(path.join(root,file),html);
}
console.log(check?'Verified':'Synced',archiveCount,label,result);
