const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const current = require('./weekly-risk-rule.cjs');
const {summary, rule} = current.historical;
for (const file of ['assets/trading-discipline.html', '2026-12-14_2026-12-18/index.html', 'large-loss-review/index.html', 'large-loss-review/app.js']) {
  const content = read(file);
  assert(content.includes(current.summary) && !content.includes(summary));
}
assert.equal(current.rule.basis, 'weekly-opening-unit-nav');
assert.deepEqual([100, 108, 102, 96, 95.01, 95, 94, 101].map(x => current.weeklyLoss(100, x).reached),
  [false, false, false, false, false, true, true, false]);
assert.equal(current.weeklyLoss(100, 96).lossPct, 4);
assert.equal(current.weeklyLoss(100, 108).lossPct, 0);
assert.equal(current.weeklyLoss(100, 95).reached, true);
assert.equal(current.weeklyLoss(95, 95).reached, false);
assert.throws(() => current.weeklyLoss(0, 1));
const archived = [
  '2026-11-23_2026-11-27/index.html',
  '2026-11-16_2026-11-20/index.html',
  'research/market-theme-leader-2026/index.html', 'research/market-theme-leader-2026/study.js',
  'research/market-theme-leader-2026/counterexamples.html',
  'scripts/build-week-2026-11-23.cjs', 'scripts/nov27-reflection.cjs',
  'scripts/nov20-trade-analysis.cjs', 'scripts/nov20-second-review.cjs',
  'scripts/build-week-2026-11-16.cjs', 'scripts/build-leader-counterexamples.cjs'
];
for (const file of archived) {
  const content = read(file);
  assert(content.includes(summary), `${file}: archived wording changed`);
  for (const stale of ['不按周内高点回撤', '不是周内高点回撤', '不是从周内高点算',
    '周亏按周初权益', '周亏触线后全部候选作废', '周亏触线后的新增预算仍为0',
    '本周全部新增开仓预算为0', '周收益率 ≤ -5%', '所有新增开仓预算为0']) {
    assert(!content.includes(stale), `${file}: stale rule ${stale}`);
  }
}
const data = JSON.parse(read('2026-11-23_2026-11-27/data/summary.json'));
for (const [key, value] of Object.entries(rule)) assert.deepEqual(data.reflection.weeklyRisk[key], value, key);
assert.equal(data.reflection.weeklyRisk.status, 'pending-intraday-nav-evidence');
assert.equal(data.reflection.weeklyRisk.newEntryBudget, null);
assert.equal(data.reflection.monthlyStop.autoStopOpening, false);
assert.equal(data.reflection.monthlyStop.autoZeroBudget, false);
assert.equal(data.partialAccount.pnl, 1154.63);
assert.equal(data.partialAccount.endingEquity, 9613.41);
assert.deepEqual(data.partialAccount.days.map(d => d.pnl), [67.99, 470.49, 53.02, 173.97, 389.16]);
const lessons = JSON.parse(read('2026-11-23_2026-11-27/data/core-lessons.json'));
assert(lessons[0].action.includes(summary));
assert(lessons[0].action.includes('月亏按月初权益达到15%只提高谨慎等级'));
for (const file of ['2026-11-09_2026-11-13/index.html', 'scripts/build-week-2026-11-09.cjs']) {
  const content = read(file);
  assert(content.includes('【11/13历史原话，非现行规则】'));
  assert(content.includes('【11/29更正】' + summary));
}
assert(read('2026-11-23_2026-11-27/index.html').includes('完整单位净值高点与盘中是否曾触线仍待核'));
assert(!read('2026-11-23_2026-11-27/index.html').includes('已核日末均未触线'));
console.log('PASS: fixed weekly opening NAV, threshold boundary and archived risk versions');
