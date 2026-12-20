// Replay the confirmed Monday-Thursday interval, even when Friday arrives later.
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.resolve(__dirname, '../2026-12-14_2026-12-18/data');
const read = key => require(path.join(root, key + '.json'));
const statement = read('input');
const trades = statement.trades.filter(t => t.date <= '2026-12-17');
const report = read('summary');
const days = (report.partialAccount || report.account).days.slice(0, 4);
const bars = new Map(trades.map(t => [t.code, read(t.code + '-5m').rows]));
const cents = n => Math.round(n * 100);
const sum = (rows, fn) => rows.reduce((n, row) => n + fn(row), 0);
const cash = rows => 1087691 + sum(rows, t => cents(t.net));

assert.equal(trades.length, 11);
assert.equal(bars.size, 4);
assert.equal(cash(trades), 14355);
assert.equal(sum(trades, t => cents(t.amount)), 3166900);
assert.equal(sum(trades, t => cents(t.amount) * (t.side === '买入' ? -1 : 1) - cents(t.net)), 6036);
assert.deepEqual(days.map(d => cents(d.pnl)), [17100, -48584, -9550, 84498]);
for (const [i,t] of trades.entries()) {
  assert.equal(cents(t.price) * t.qty, cents(t.amount));
  const bar = bars.get(t.code).find(r => r.day >= t.date + ' ' + t.time);
  assert(bar.day.startsWith(t.date) && t.price >= +bar.low && t.price <= +bar.high);
  const running = cash(trades.slice(0, i + 1));
  assert.equal(running, cents(report.fills[i].chronologicalCash));
  if (t.date !== '2026-12-16') assert.equal(running, cents(t.statementCash));
}
assert.deepEqual(trades.slice(8, 10).map(t => cents(t.statementCash)), [222457, 140099]);
assert.deepEqual(trades.slice(8, 10).map((_, i) => cash(trades.slice(0, i + 9))), [1047165, 222457]);

// Reconstruct each point from the original fills, not the running ledger.
const opening = cents(report.account.openingEquity);
assert.equal(opening, 1087691);
const nav = read('nav-5m').withOpen.filter(p => p.day < '2026-12-18');
assert.equal(nav.length, 196);
for (const point of nav) {
  const executed = trades.filter(t => t.date + ' ' + t.time <= point.day);
  let equity = cash(executed);
  for (const [code, quotes] of bars) {
    const held = sum(executed.filter(t => t.code === code), t => t.side === '买入' ? t.qty : -t.qty);
    assert(held >= 0);
    const bar = quotes.find(r => r.day === point.day.replace('09:30:00','09:35:00'));
    equity += held * cents(point.day.endsWith('09:30:00') ? bar.open : bar.close);
  }
  assert.equal(equity, cents(point.equity));
  assert(Math.abs(point.returnPct - (equity / opening - 1) * 100) < 1e-8);
  assert.equal(point.dd, Math.max(0, -point.returnPct));
}
assert.equal(nav.at(-1).equity, 11311.55);
assert.deepEqual(read('nav-5m').samples, nav.filter(p => !p.day.endsWith('09:30:00')));
assert.equal(nav.find(p => p.day === '2026-12-15 09:45:00').dd.toFixed(2), '1.41');
assert(nav.every(p => p.dd < 5));
assert.equal(report.throughThursday.first, null);
assert.equal(report.throughThursday.max.day, '2026-12-16 09:55:00');
assert.equal(Math.max(...nav.map(p => p.dd)).toFixed(2), '3.77');
assert.equal(report.throughThursday.max.dd.toFixed(2), '3.77');
const {account, fridaySnapshot: fri, differences} = report;
assert.equal(cents(fri.cash) + cents(fri.marketValue), cents(fri.equity));
assert.deepEqual(fri.rows.map(r => r.qty), [0, 200]);
for (const r of fri.rows) {
  assert.equal(+bars.get(r.code).at(-1).close, r.close);
  assert.equal(r.fillCount, null);
}
assert.equal(fri.externalFlows,0);
assert.equal(cents(fri.equity)-cents(days.at(-1).equity),110349);
assert.equal(cents(differences.displayMinusEquity),1549);
assert.equal(cents(differences.equityMinusTicketSum),73);
assert.equal(sum(account.days, d => cents(d.pnl)),153813);
assert.equal(cents(account.endingEquity) - cents(account.openingEquity),153813);
assert.equal(account.weeklyReturnPct.toFixed(2),'14.14');
assert.equal(account.averagePosition.toFixed(2),'58.21');
const html = require('node:fs').readFileSync(path.join(root, '../index.html'), 'utf8');
const reflection = report.reflection;
const risk = reflection.weeklyRisk;
assert.equal(risk.basis, 'weekly-opening-unit-nav');
assert.equal(risk.thresholdEquity, 10333.06);
assert.equal(risk.weather.level, '中等');
assert.equal(risk.weather.date, '2026-12-16');
assert.deepEqual(risk.closes.map(r => r.returnPct.toFixed(2)), ['1.57','-2.89','-3.77','4.00','14.14']);
assert.match(html, /class="weekly-loss-line" x1="[^"]+" y1="([\d.]+)" x2="[^"]+" y2="\1"/);
assert.match(html, /周三是<strong>中等天时/);
assert.doesNotMatch(html, /首见超线|当周单位净值高点回撤|周三自评弱天时|弱市预挂|周二已采样到周内高点|未见盘前例外/);
const digest = reflection.digest;
const overview = html.split('id="' + digest.anchor + '"')[1].split('</section>')[0];
assert.equal(digest.highlights.length, 3);
assert.deepEqual([...overview.matchAll(/<li><div><h3>([^<]+)<\/h3>/g)].map(m => m[1]), digest.highlights);
const notes = html.split('id="' + digest.otherAnchor + '"')[1].split('</section>')[0];
assert(html.includes('href="#' + digest.otherAnchor + '"'));
assert(notes.includes('<ol class="takeaways other-notes" start="' + (digest.highlights.length + 1) + '">'));
assert.doesNotMatch(notes, /<details\b|\shidden\b/);
const noteRows = [...notes.matchAll(/<li><div><h3>([^：]+)：[^<]+<\/h3><p>[^<]+<\/p><\/div><a href="#[^"]+">[^<]+<\/a><\/li>/g)];
assert.deepEqual(noteRows.map(m => m[1]), digest.otherTopics);
const comparison = require(path.join(root, reflection.leaderComparison.evidence));
const study = html.split('id="' + reflection.leaderComparison.anchor + '"')[1].split('</section>')[0];
for (const url of comparison.sources.daily) assert(study.includes('href="' + url + '"'));
for (const example of comparison.comparisons) {
  const quotes = comparison.quotes.filter(q => q.code === example.code);
  const i = quotes.findIndex(q => q.date === example.date);
  assert(i > 0);
  assert.equal(Number(((quotes[i].open / quotes[i - 1].close - 1) * 100).toFixed(2)), example.openChange);
  if (example.date === '2026-11-13') assert(study.includes(Math.abs(example.openChange) + '%'));
}
const leaders = date => comparison.market.find(row => row.day === date).highest;
assert.deepEqual(leaders('2026-11-13'), {count: 4, names: ['天普股份']});
assert.deepEqual(leaders('2026-11-16'), {count: 4, names: ['北纬科技']});
assert.deepEqual(leaders('2026-12-16'), {count: 3, names: ['首开股份']});
const promoted = date => comparison.promotions.find(day => day.day === date).rows.find(row => row[0] === '2进3');
assert.deepEqual(promoted('2026-11-13').slice(1, 3), [2, 5]);
assert.deepEqual(promoted('2026-12-16').slice(1, 3), [1, 5]);
const oldTrades = file => require(path.resolve(root, file)).trades.filter(t => t.code === '002148');
assert.equal(oldTrades(comparison.sources.novemberFriday).length, 0);
const north = oldTrades(comparison.sources.novemberTrades);
assert.deepEqual(north.map(t => [t.date, t.side, t.qty]), [['2026-11-16', '买入', 1100], ['2026-11-17', '卖出', 1100]]);
assert.equal(sum(north, t => cents(t.net)), -66349);
for (const t of north) assert(study.includes(t.time) && study.includes(t.price.toFixed(2)));
assert(study.includes('663.49 元') && study.includes('当天没有可卖旧仓'));
assert(!trades.some(t => t.code === '002148'));
const pk = reflection.peerPk;
const groups = require(path.join(root, pk.evidence));
const pkHtml = html.split('id="' + pk.anchor + '"')[1].split('</section>')[0];
assert(notes.includes('href="#' + pk.anchor + '"'));
assert(pkHtml.includes('大晟文化') && pkHtml.includes('先后顺序仍按回忆'));
for (const [key, group] of [['media', groups.september], ['robot', groups.october]]) {
  const markup = pkHtml.split('id="pk-' + key + '"')[1].split('</table>')[0];
  const cells = [...markup.matchAll(/<tr>(.*?)<\/tr>/g)].map(row =>
    [...row[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/g)].map(cell => cell[1].replace(/<[^>]+>/g, '')));
  assert.deepEqual(cells.shift().slice(1), group.stocks.map(s => s.name));
  const winners = [];
  assert.equal(cells.length, 3);
  for (const [i, date] of pk.dates[key].entries()) {
    const results = [];
    const openMoves = group.stocks.map(({bars: series, code}) => {
      const j = series.findIndex(row => row[0] === date);
      assert(j > 0);
      const previous = cents(series[j - 1][4]);
      const change = (cents(series[j][1]) - previous) * 100 / previous;
      if (cents(series[j][4]) === Math.floor((previous * 11 + 5) / 10)) results.push(code);
      return change === 0 ? '平开' : (change > 0 ? '+' : '−') + Math.abs(change).toFixed(2) + '%';
    });
    assert.deepEqual(cells[i], [date.slice(5).replace('-', '/') + ' ' + ['二进三','三进四','四进五'][i], ...openMoves]);
    winners.push(results);
  }
  const all = group.stocks.map(s => s.code);
  assert.deepEqual(winners, key === 'media' ? [all, ['605577'], ['605577', '000892']] : [all, all, ['000678']]);
}
const xiangyang = require(path.join(root, groups.october.minutes)).bars;
assert.deepEqual(xiangyang.filter(b => ['2026-10-27 09:35:00','2026-10-27 09:40:00','2026-10-28 09:35:00'].includes(b.dt)).map(b => b.close), [15.86,16.01,17.61]);
const oldBuys = require(path.join(root, groups.october.archive)).rows.filter(t => t.code === '000678' && t.side === '买入');
assert.deepEqual(oldBuys.slice(0, 3).map(t => [t.date,t.qty,t.price]), [['2026-10-27',100,16.01],['2026-10-27',200,16.01],['2026-10-28',300,17.61]]);
assert(pkHtml.includes(oldBuys[2].time));
const septemberReport = require('node:fs').readFileSync(path.join(root, groups.september.archive), 'utf8');
for (const value of ['11:20:37','11:21:56','09:38:56','476.34']) assert(septemberReport.includes(value) && pkHtml.includes(value));
const { anchor: gradeAnchor, grades, exit: wx } = reflection.themeAndExit;
const gradeSection = html.split('id="' + gradeAnchor + '"')[1].split('</section>')[0];
const levels = reflection.themeAndExit.levelTable;
const levelTable = gradeSection.split('id="theme-levels"')[1].split('</table>')[0];
assert(notes.includes('href="#' + levels.anchor + '"') && gradeSection.includes(levels.note));
assert.deepEqual([...levelTable.matchAll(/<tr>(.*?)<\/tr>/g)].map(row =>
  [...row[1].matchAll(/<t[hd][^>]*>([^<]+)</g)].map(cell => cell[1])
), [levels.columns, ...levels.rows]);
assert.equal(levels.rows.length, 6);
assert.deepEqual(levels.rows.at(-1), ['弱', '任意', '无主线，空仓等待']);
assert.deepEqual(grades.map(g => g.level), ['大主线', '中主线', '小主线']);
for (const grade of grades) assert(gradeSection.includes('<dt>' + grade.level + '</dt>'));
const exitSection = gradeSection.split('id="' + wx.anchor + '"')[1];
const [wxBuy, wxSell] = trades.filter(t => t.code === '600797');
const wxPrev = days.find(d => d.date === wxBuy.date);
const wxBars = bars.get(wxSell.code).filter(row => row.day.startsWith(wxSell.date));
assert.equal(wxBars.length, 48);
assert.equal(wxSell.qty, wxBuy.qty);
assert.equal(wx.previousEquity, wxPrev.equity);
assert.equal(wx.previousClose, wxPrev.holdings.find(h => h.code === wxBuy.code).close);
// Daily contribution starts at Tuesday's mark; the closed trade starts at the actual purchase cost.
assert.equal(cents(wx.dayContribution), cents(wxSell.net) - wxSell.qty * cents(wx.previousClose));
assert.equal(wx.dayContributionPct, Number((100 * wx.dayContribution / wx.previousEquity).toFixed(2)));
assert.equal(cents(wx.roundNet), cents(wxBuy.net) + cents(wxSell.net));
assert.equal(wx.roundPct, Number((100 * wx.roundNet / -wxBuy.net).toFixed(2)));
assert.equal(wx.sessionHigh, Math.max(...wxBars.map(row => Number(row.high))));
assert.equal(cents(wx.shortfallBeforeSaleFeesAtHigh), -cents(wxBuy.net) - wxBuy.qty * cents(wx.sessionHigh));
const openBar = wxBars.find(row => row.day.endsWith('09:50:00'));
assert(exitSection.includes(((openBar.high - openBar.low) * 100 / wx.previousClose).toFixed(2) + ' 个百分点'));
for (const key of ['previousClose', 'dayContribution', 'dayContributionPct', 'roundNet', 'roundPct', 'sessionHigh', 'shortfallBeforeSaleFeesAtHigh']) {
  assert(exitSection.includes(Math.abs(wx[key]).toFixed(2)), key);
}
assert(exitSection.includes(wxSell.time) && exitSection.includes('回到昨收不等于回到买入成本'));
const cycle = reflection.continuation;
const cycleHtml = html.split('id="' + cycle.anchor + '"')[1].split('</section>')[0];
const radarHtml = cycleHtml.split('class="radar-sequence"')[1].split('</ol>')[0];
assert.deepEqual(cycle.radar.recalledApproxPct, [2, 4, 3, 2]);
assert.deepEqual([...radarHtml.matchAll(/>\+(\d+)%<\/b>/g)].map(m => Number(m[1])), cycle.radar.recalledApproxPct);
assert(cycleHtml.includes('本人读盘回忆') && cycleHtml.includes('不能与下面的五分钟行情逐点对时'));
const {leader, peer, date: replayDate} = cycle.evidence;
const shFriday = bars.get(leader.code).filter(row => row.day.startsWith(replayDate));
assert.equal(shFriday.length, 48);
assert.equal(Number(shFriday[0].high), leader.limitPrice);
assert.equal(Number(shFriday.at(-1).close), leader.close);
const testTimes = ['10:00', '10:05', '10:10'];
const replayCloses = testTimes.map(t => Number(shFriday.find(row => row.day.endsWith(t + ':00')).close));
assert.deepEqual(replayCloses, [3.83, 3.84, 3.78]);
assert(cycleHtml.includes(testTimes.join('、')) && cycleHtml.includes(replayCloses.join('、')));
assert.equal(peer.touchedUpperLimit, false);
assert.equal(peer.open, peer.previousClose);
assert.equal(peer.close, peer.low);
assert(cycleHtml.includes('今天未触涨停') && cycleHtml.includes('不能认定是雷达触发了成交'));
for (const price of [peer.previousClose, peer.high, peer.close]) assert(cycleHtml.includes(price.toFixed(2)));
assert(cycleHtml.includes(((peer.close / peer.previousClose - 1) * 100).toFixed(2).replace('-', '−') + '%'));
const repair = reflection.repairContext;
const repairHtml = html.split('id="' + repair.anchor + '"')[1].split('</section>')[0];
assert(notes.includes('href="#' + repair.anchor + '"'));
assert(repairHtml.includes('低位支线转段失败') && repairHtml.includes('高位主线退潮'));
assert(repairHtml.includes('两三天是观察窗口，不是买点'));
assert.deepEqual(repair.codes, ['600797', '000158']);
const dailyCloses = repair.codes.map(code => bars.get(code).filter(q => q.day.endsWith('15:00:00')));
const repairRows = repairHtml.match(/<tr><th scope="row">.*?<\/tr>/g);
assert.equal(repairRows.length, 4);
for (const [i, row] of repairRows.entries()) {
  const changes = dailyCloses.map(series => {
    assert.equal(series[i + 1].day.slice(0, 10), account.days[i + 1].date);
    const pct = 100 * (series[i + 1].close / series[i].close - 1);
    return [pct < 0 ? 'loss' : 'profit', (pct < 0 ? '−' : '+') + Math.abs(pct).toFixed(2)];
  });
  assert(row.includes(account.days[i + 1].date.slice(5).replace('-', '/')));
  assert.deepEqual([...row.matchAll(/<td class="is-(profit|loss)">([^<]+)%<\/td>/g)].map(m => m.slice(1)), changes);
}
const wxFriday = fri.rows.find(r => r.code === wxBuy.code);
assert(repairHtml.includes('−' + Math.abs(wx.roundNet).toFixed(2)) && repairHtml.includes('+' + wxFriday.displayedPnl.toFixed(2)));
assert(repairHtml.includes('周五收盘另持 ' + wxFriday.qty + ' 股') && repairHtml.includes('成交时点和买前信号仍待核'));
const pullback = reflection.firstPullback;
const maHtml = html.split('id="' + pullback.anchor + '"')[1].split('</section>')[0];
assert(notes.includes('href="#' + pullback.anchor + '"'));
assert.deepEqual(pullback.confirmation, { date: fri.date, boughtOnly: wxFriday.code, notFilled: '000721', fillsVerified: false });
assert(maHtml.includes('竞价想买，没有成交') && maHtml.includes('周五唯一新买入的标的'));
assert(maHtml.includes('不改总手册') && maHtml.includes('周五原定只退出') && maHtml.includes('未触及周亏 5% 线'));
const replay = require(path.join(root, pullback.evidence));
const maRows = [];
for (const stock of replay.series) {
  const {code, rows} = stock;
  assert.equal(rows[9][0], stock.scanFrom);
  let first;
  for (let i = 9; i < rows.length; i++) {
    const [day, low, finish] = rows[i];
    assert(day > rows[i-1][0]);
    // At the session low the tenth quote is that low, not the later closing price.
    const maAtLow = (sum(rows.slice(i - 9, i), r => cents(r[2])) + cents(low)) / 1000;
    if (!first && low <= maAtLow) first = day;
    if (day < account.days[0].date) continue;
    const session = bars.get(code).filter(r => r.day.startsWith(day));
    assert.equal(session.length, 48);
    assert.equal(Math.min(...session.map(r => Number(r.low))), low);
    assert.equal(Number(session.at(-1).close), finish);
    if (day === first || (code === '000721' && day === fri.date)) {
      maRows.push([stock.name, day.slice(5).replace('-', '/'), low.toFixed(2), maAtLow.toFixed(3)]);
    }
  }
  assert.equal(first, stock.firstTouch);
}
assert.deepEqual(replay.series.map(s => s.firstTouch), ['2026-12-14', '2026-12-17', '2026-12-18']);
assert.deepEqual([...maHtml.matchAll(/<tr><th scope="row">([^<]+)<\/th><td>([^<]+)<\/td><td>([^<]+)<\/td><td>([^<]+)<\/td><\/tr>/g)].map(m => m.slice(1)), maRows);
const fridayBars = bars.get(wxFriday.code).filter(r => r.day.startsWith(fri.date));
assert.deepEqual([+fridayBars[0].open, +fridayBars[0].close], [7.89, 8.09]);
assert.deepEqual(fridayBars.filter(r => +r.low === 7.56).map(r => r.day.slice(11, 16)), ['10:20', '10:25']);
for (const [, target] of (overview + notes + repairHtml + maHtml).matchAll(/href="#([^"]+)"/g)) {
  assert.equal(html.split('id="' + target + '"').length, 2, target);
}
const [entry, add] = trades.filter(t => t.code === '600376');
const close = day => cents(bars.get('600376').find(row => row.day === day + ' 15:00:00').close);
const heldPnl = entry.qty * (close(add.date) - close(entry.date));
const addedPnl = add.qty * close(add.date) + cents(add.net);
assert.equal(heldPnl + addedPnl, cents(days[3].pnl));
assert(notes.includes('原仓贡献 ' + heldPnl/100 + ' 元，加仓贡献 ' + addedPnl/100 + ' 元'));
for (const id of [reflection.anchor, reflection.leaderReplay.anchor]) {
  assert.equal(html.split('id="' + id + '"').length, 2);
  assert(html.includes('href="#' + id + '"'));
}
for (const text of [...reflection.topics, ...Object.values(reflection.lossReview)]) assert(html.includes(text), text);
const exitReview = reflection.exitReview;
assert(html.includes('id="' + exitReview.anchor + '"'));
assert.equal(new Set(exitReview.images).size, 7);
for (const image of exitReview.images) {
  assert(require('node:fs').statSync(path.join(root, '..', image)).size > 0);
  assert(html.includes('src="' + image + '"') && html.includes('href="' + image + '"'));
}
const table = html.split('class="auction-table"')[1].split('</table>')[0];
const auctionRows = table.split('<tbody>')[1].match(/<tr>.*?<\/tr>/g);
assert.deepEqual(auctionRows.map(row => {
  const cells = [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map(m => m[1].replace(/<[^>]+>|%/g, '').replace('−', '-'));
  return [cells[0], ...cells.slice(1).map(Number)];
}), exitReview.auction);
const [, previous, early, final] = exitReview.auction[0];
for (const n of [previous,early]) assert(html.includes(((1 - final/n)*100).toFixed(2) + '%'));
const plan = exitReview.expectationPlan;
assert(html.includes('href="#' + plan.anchor + '"'));
const block = html.split('id="' + plan.anchor + '"')[1].split('</article>')[0];
assert.deepEqual(plan.levels.map(([name]) => name), ['超预期','符合预期','不及预期','严重不及预期']);
assert.deepEqual([...block.matchAll(/<dt>([^<]+)<\/dt>/g)].map(m => m[1]),
  plan.levels.map(([name, signal]) => name + ' · ' + signal));
for (const [, , action] of plan.levels) assert(block.includes(action), action);
for (const i of [4, 5]) assert(block.includes('href="#fill-' + (i + 1) + '">' + trades[i].time));
const prior = require('../2026-12-07_2026-12-11/data/002261-5m.json').bars;
assert.deepEqual(prior.filter(b=>b.day.endsWith('15:00:00')).slice(-2).map(b=>cents(b.close)),[3201,2881]);
const dec15 = code => bars.get(code).filter(b=>b.day.startsWith('2026-12-15'));
assert.deepEqual(['600797','000158'].map(code=>cents(dec15(code)[0].low)),[950,2405]);
assert.deepEqual(bars.get('000158').filter(b=>b.day.endsWith('15:00:00')).map(b=>cents(b.close)),[2518,2266,2039,1840,1860]);

// All prints in the 12/16 archive are at 3.17. Only executed volume, not queued orders, enters turnover.
const shoukai = date => bars.get('600376').filter(row => row.day.startsWith(date));
const third = shoukai('2026-12-16');
assert.equal(third.length, 48);
assert(third.every(row => cents(row.low) === 317 && cents(row.high) === 317));
const wan = rows => sum(rows, row => row.volume * cents(row.close)) / 1e6;
const morning = third.filter(row => row.day.slice(11) <= '10:00:00');
const queue = html.split('id="queue-review"')[1].split('</article>')[0];
assert.match(digest.highlights[2], /竞价排队.*一进二.*二进三.*提前定龙/);
assert(overview.split('</ol>')[0].includes('href="#queue-review"'));
assert(queue.replace(/<[^>]+>/g, '').includes(reflection.leaderReplay.queue));
const keep = reflection.leaderReplay.keep;
assert.equal(keep.date, entry.date);
assert.equal(keep.code, entry.code);
assert(html.includes('href="#' + keep.anchor + '"') && queue.includes('id="' + keep.anchor + '"'));
assert(overview.includes('继续保持') && queue.includes(keep.focus));
assert.equal(keep.auctionNote, '竞价加单，提前排队');
for (const text of [reflection.synopsis, overview.split('</ol>')[0], queue]) {
  assert(text.includes(keep.auctionNote));
}
assert.deepEqual(comparison.promotions.find(d => d.day === keep.date).rows
  .filter(row => ['2进3','3进4'].includes(row[0])).map(row => row.slice(0, 3)),
  [['2进3', 1, 5], ['3进4', 0, 1]]);
assert(queue.includes(entry.time) && queue.includes('成交时间，不是委托时间'));
for (const rows of [third.slice(0, 1), morning, third]) {
  assert(queue.includes((wan(rows) / 10000).toFixed(2) + ' 亿元'));
}
assert(queue.includes(Math.round(wan(third) - wan(morning)).toLocaleString('en-US') + ' 万元'));
const fridayOpen = shoukai('2026-12-18')[0];
const gap = (+fridayOpen.open / +shoukai('2026-12-17').at(-1).close - 1) * 100;
assert(html.includes('+' + gap.toFixed(2) + '%'));
console.log('Verified 11 executions, 196 valuations and Friday closing snapshot.');
