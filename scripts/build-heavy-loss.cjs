// Run from the repository root after updating the account and loss archives.
const fs = require('node:fs');
const { records, updated } = require('../large-loss-review/data.json');
const { days } = require('../large-loss-review/calendar-data.json');
const account = JSON.parse(fs.readFileSync(require.resolve('../ui/account.js'),'utf8').trim()
  .replace(/^window\.reviewData\s*=\s*/, '').replace(/;$/, ''));
const output = 'large-loss-review/heavy-data.json';
const lossThreshold = 6.5;
const cents = value => Math.round(value * 100);
const closes = new Map([...account.weekly, ...account.series]
  .filter(item => item.asset > 0).map(item => [item.date, item.asset]));

function opening(date) {
  const index = days.findIndex(day => day.date === date);
  if (index < 1) return null;
  const previous = days[index].income?.calculation?.previousEquity;
  if (previous > 0) return { equity: previous, source: '日历前权益' };
  // Find the nearest known close, preferring earlier observations on ties.
  for (let distance = 0; distance <= 5; distance++) {
    for (const anchor of new Set([index - 1 - distance, index - 1 + distance])) {
      const stamp = days[anchor]?.date;
      if (!closes.has(stamp)) continue;
      const amounts = days.slice(Math.min(index, anchor+1), Math.max(index, anchor+1))
        .map(day => day.income?.amount);
      if (!amounts.every(Number.isFinite)) continue;
      const delta = amounts.reduce((sum, value) => sum + cents(value), 0);
      const equity = (cents(closes.get(stamp)) + (anchor < index ? delta : -delta)) / 100;
      if (equity > 0) return { equity, source: stamp.slice(5) + (distance ? ' 权益推算' : ' 前收权益') };
    }
  }
  return null;
}

function inspect(round) {
  const trades = account.records.filter(t => t.code === round.code && t.date >= round.start && t.date <= round.end)
    .sort((a,b) => (a.date+a.time).localeCompare(b.date+b.time));
  const buys = trades.filter(t => t.side === 'buy');
  // Reject recycled capital: a sale before the first purchase belongs to the prior round.
  const first = trades.indexOf(buys[0]);
  if (!buys.length || buys[0].date !== round.start ||
      trades.slice(first, first+buys.length).some(t => t.side !== 'buy'))
    return { pending: '买卖交错或开仓记录不全' };
  const fees = cents(round.cost) - buys.reduce((sum,t) => sum + cents(t.gross),0);
  if (!Number.isFinite(fees) || fees < 0 || fees > 600 * buys.length)
    return { pending: '成交额与轮次成本待核' };
  const basis = opening(round.start);
  if (!basis) return { pending: '缺开仓前权益' };
  const result = { ...basis, buys: buys.length, cost: round.cost, start: round.start };
  if (round.cost * 2 < basis.equity) return result;
  // Only identify a fill if even assigning all fees to prior fills cannot change it.
  let gross = 0;
  for (const [index, fill] of buys.entries()) {
    const before = gross;
    gross += cents(fill.gross);
    if (gross * 2 < cents(basis.equity)) continue;
    if ((!index || (before+fees)*2 < cents(basis.equity)) && fill.time && buys[0].time) {
      result.crossing = { number:index+1, date:fill.date, time:fill.time, gross:gross/100 };
      if (fill.date === buys[0].date) {
        const seconds = time => time.split(':').reduce((n,part) => n*60+Number(part),0);
        result.crossing.seconds = seconds(fill.time)-seconds(buys[0].time);
      }
    }
    break;
  }
  return result;
}

module.exports = { opening };
if (require.main === module) {
const rounds = {};
for (const r of records.filter(r => r.instrument === 'stock' && r.status === 'closed' && r.rate <= -lossThreshold)) {
  rounds[r.id] = inspect(r);
}
const json = JSON.stringify({updated, lossThreshold, rounds}, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (fs.readFileSync(output,'utf8').replace(/\r\n/g,'\n') !== json) throw Error('请重新生成 '+output);
} else fs.writeFileSync(output, json);
console.log(updated, Object.keys(rounds).length, 'rounds;', Object.values(rounds).filter(v=>v.pending).length,'pending');
}
