// Reprice only the risk overlay. The statement and the 196 archived equity
// samples are the source of truth; Friday has a closing snapshot, not fills.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {weeklyLoss, rule} = require('./weekly-risk-rule.cjs');
const dir = path.resolve(__dirname, '../2026-12-14_2026-12-18');
const file = name => path.join(dir, name);
const json = name => JSON.parse(fs.readFileSync(file('data/' + name + '.json'), 'utf8'));
const summary = json('summary');
const nav = json('nav-5m');
const {confirmed} = json('input');
assert.equal(confirmed.externalFlows, 0);
assert.equal(summary.fridaySnapshot.externalFlows, 0);
assert.deepEqual(confirmed.openingPositions, {});
const opening = summary.account.openingEquity;
assert.equal(opening, confirmed.openingCash);
const cents = n => Math.round(n * 100);
const threshold = opening * (100 - rule.thresholdPct) / 100;
function sample({day, cash, equity}) {
  const {returnPct, lossPct} = weeklyLoss(cents(opening), cents(equity));
  return {day, cash, equity, returnPct, dd: lossPct};
}
nav.method = '周初空仓、无出入金，含费估值。returnPct 是相对周一开盘前权益的累计收益率（%），dd 是其亏损幅度（盈利时为 0），不以盘中高点为分母。withOpen 含四个开盘，samples 仅含五分钟末价。非券商逐笔净值。';
nav.openingEquity = opening;
nav.basis = rule.basis;
nav.withOpen = nav.withOpen.map(sample);
nav.samples = nav.samples.map(sample);
const points = nav.withOpen;
assert.equal(points.length, 196);
const low = points.reduce((a, b) => a.dd >= b.dd ? a : b);
summary.throughThursday.first = points.find(p => weeklyLoss(cents(opening), cents(p.equity)).reached) ?? null;
summary.throughThursday.max = low;
summary.reflection.weeklyRisk = {
  ...rule, openingEquity: opening, thresholdEquity: +threshold.toFixed(2),
  scope: '12/14 至 12/17 共 196 个估值点；12/18 仅有收盘，采样间及周五盘中路径待核。',
  weather: {date: '2026-12-16', level: '中等', basis: '以大盘环境为主，情绪与题材强度另评'},
  closes: summary.account.days.map(d => sample({day:d.date + ' 15:00:00', cash:d.cash, equity:d.equity}))
};

const x = i => +(60 + 240 * i / 49).toFixed(1);
const y = v => +(204 - (v - 10200) * 196 / 1400).toFixed(1);
const title = '周一至周四账户估值与固定周亏 5% 线';
const parts = [`<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${title}" viewBox="0 0 1030 235" font-size="14"><title>${title}</title>`];
for (let i=0; i<4; i++) {
  const left = 57.5 + 240*i;
  if (i%2) parts.push(`<rect x="${left}" y="8" width="240" height="196" fill="#f6f9fb"/>`);
  parts.push(`<line x1="${left}" y1="8" x2="${left}" y2="204" stroke="#dbe4ec"/><text x="${left+120}" y="226" fill="#52677c" text-anchor="middle">12/${14+i} 周${'一二三四'[i]}</text>`);
}
parts.push('<g class="nav-detail">');
for (const tick of [10200,10500,10800,11100,11400]) {
  parts.push(`<line x1="57.5" y1="${y(tick)}" x2="1018" y2="${y(tick)}" stroke="#dce4ea"/><text x="49" y="${y(tick)+5}" fill="#52677c" text-anchor="end">${tick}</text>`);
}
parts.push(`<text x="65" y="${y(threshold)-8}" fill="#874309">周亏 5% 线 · ${threshold.toFixed(2)} 元</text></g>`);
parts.push(`<line class="weekly-loss-line" x1="57.5" y1="${y(threshold)}" x2="1018" y2="${y(threshold)}" stroke="#a04f0e" stroke-width="2" stroke-dasharray="5 4"/>`);
parts.push(`<polyline points="${points.map((p,i)=>x(i)+','+y(p.equity)).join(' ')}" fill="none" stroke="#2456a6" stroke-width="2.4"/>`);
parts.push(`<g class="nav-small"><text class="nav-close" text-anchor="middle" x="650" y="115">低点 ${low.equity.toFixed(2)}</text><line x1="650" x2="650" y1="120" y2="${y(low.equity)}" stroke="#2456a6" stroke-width="3"/></g><g class="nav-detail">`);
for (const [i, tx, ty, label] of [[48,223,43,'周一收盘'],[97,458,103,'周二收盘'],[points.indexOf(low),663,112,'周三 09:55 低点'],[195,932,30,'周四收盘']]) {
  const cy = y(points[i].equity);
  parts.push(`<line x1="${x(i)}" y1="${cy}" x2="${tx}" y2="${ty+6}" stroke="#52677c"/><rect x="${x(i)-3.5}" y="${cy-3.5}" width="7" height="7" fill="#2456a6"/><text x="${tx}" y="${ty}" fill="#304869" text-anchor="middle">${label}</text>`);
}
parts.push('</g>');
const html = fs.readFileSync(file('index.html'), 'utf8');
const start = html.indexOf('<svg ', html.indexOf('id="preflight"'));
const end = html.indexOf('</svg>', start);
assert(start > 0 && end > start && end < html.indexOf('id="learning-progress"'));
const updates = {
  'data/nav-5m.json': JSON.stringify(nav, null, 2)+'\n',
  'data/summary.json': JSON.stringify(summary, null, 2)+'\n',
  'index.html': html.slice(0,start)+parts.join('')+'</svg>'+html.slice(end+6)
};
for (const [name, value] of Object.entries(updates)) {
  if (process.argv.includes('--check')) assert(fs.readFileSync(file(name),'utf8').replaceAll('\r','') === value.replaceAll('\r',''), name);
  else fs.writeFileSync(file(name), value);
}
console.log('Fixed weekly opening NAV:', opening, 'worst sample:', low.day, low.dd.toFixed(2)+'%');
