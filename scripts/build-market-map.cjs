// node scripts/build-market-map.cjs path/to/daily-baseline.json [--check]
const fs = require('node:fs');
const timing = require('./market-timing.cjs');
const assert = require('node:assert/strict');
const account = JSON.parse(fs.readFileSync('ui/account.js','utf8').trim()
  .replace(/^window\.reviewData\s*=\s*/, '').replace(/;$/, ''));
const {rounds} = require('../mode-audit/data.json');
const raw = require('../research/market-theme-leader-2026/data/raw/000001-daily.json').payload.data;
assert.equal(raw.name,'上证指数');
const base = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const prices = new Map(raw.klines.map(line=>{
  const [date,,close,,,,,,change] = line.split(',');
  return [date,[Number(close),Number(change)]];
}));
const modes = new Map();
for (const r of rounds) for (const f of r.fills) {
  if (f.side!=='buy') continue;
  const key = f.date+f.code;
  if (!modes.has(key)) modes.set(key,new Set());
  modes.get(key).add(r.mode);
}
const series = {};
for (const day of account.days.filter(d=>d.date>=raw.klines[0].slice(0,10))) {
  const sections = base.days[day.date]?.sections || [];
  const rows = id => sections.find(s=>s.id===id)?.rows || [];
  const index = rows('indices').find(row=>row[0]==='沪指');
  const [close,change] = prices.get(day.date) || [index?.[1],index?.[2]];
  assert(close>0 && Number.isFinite(change),'缺沪指 '+day.date);
  if (index?.[1]) assert(Math.abs(close-index[1])<0.02,'沪指来源不一致 '+day.date);
  const themes = rows('themes').filter(t=>Number(t[1])>0).sort((a,b)=>b[1]-a[1]);
  const audit = {};
  for (const t of day.trades.filter(t=>t.side==='buy')) {
    const labels = [...(modes.get(day.date+t.code)||[])];
    const match = themes.find(row=>String(row[2]).split('/').some(part=>part.trim().split(/\s/)[0]===t.name));
    audit[t.code] = { mode:labels.length===1?labels[0]:'pending',theme:match?.[0] };
  }
  const declines = rows('market').find(row=>row[0]==='跌停家数')?.[1];
  const metric = pattern=>rows('market').find(([key,value])=>pattern.test(key)&&Number.isFinite(value))?.[1]??null;
  const rising=metric(/^(沪深A股)?上涨家数$/),falling=metric(/^(沪深A股)?下跌家数$/);
  const limitDown=metric(/^(跌停家数|东方财富跌停池)$/);
  const premium=metric(/^昨日连板(表现|等权收盘涨幅)/);
  // Keep the original growth score's narrower declines field for historical comparability.
  series[day.date] = {close,change:+change.toFixed(2),declines:Number.isFinite(declines)?declines:null,
    rising,falling,limitDown,premium,leaders:themes.slice(0,2).map(row=>row.slice(0,2)),audit};
}
const dates = Object.keys(series);
const history=Object.values(series);
history.forEach((row,i)=>{row.timing=timing(history,i);});
assert.deepEqual(dates,[...new Set([...prices.keys(),...base.sessions])].filter(d=>d>=dates[0]&&d<=dates.at(-1)).sort());
for (let i=1;i<dates.length;i++) {
  const current = series[dates[i]];
  assert(Math.abs((current.close/series[dates[i-1]].close-1)*100-current.change)<0.015,dates[i]);
}
const output = 'ui/market-data.js';
const js = 'window.marketDays='+JSON.stringify(series,null,1)+';\n';
if(process.argv.includes('--check')) assert.equal(fs.readFileSync(output,'utf8').replace(/\r\n/g,'\n'),js);
else fs.writeFileSync(output,js);
console.log(dates[0],dates.at(-1),dates.length,'sessions');
