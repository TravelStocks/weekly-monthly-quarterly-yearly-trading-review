const fs = require('fs');
const assert = require('assert/strict');
const path = require('path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const folder = '2026-11-23_2026-11-27';
const hub = read('weekly-trading-review/index.html');
const page = read(folder + '/index.html');
const cards = [...hub.matchAll(/<a class="week-card[^\"]*" data-week="2026-11-23_2026-11-27"[\s\S]*?<\/a>/g)];
assert.equal(cards.length, 1, 'one archive card after repeated builds');
assert(cards[0][0].includes('class="week-head"'));
assert(cards[0][0].includes('class="chip"'));
assert(cards[0][0].includes('class="mini-grid"'));
assert.equal((cards[0][0].match(/<span>[^<]+<b /g) || []).length, 6);
assert(!cards[0][0].includes('class="metrics"'));
assert(page.includes('<aside class="side">'));
assert(page.includes('assets/weekly-review-layout.css'));
for (const anchor of ['preflight','second-review','scope','ticket-pnl','daily-account','trades','charts','kiss','pending']) {
  assert(page.includes(`href="#${anchor}"`), anchor);
  assert.equal((page.match(new RegExp(`id="${anchor}"`, 'g')) || []).length, 1, anchor);
}
assert.equal((page.match(/真实五分钟K线/g) || []).length, 7);
assert(cards[0][0].includes('+1,154.63'));
assert(cards[0][0].includes('54.75%'));
console.log('PASS: common archive format, six metrics, sidebar, seven charts, unique anchors and preserved financial values');
