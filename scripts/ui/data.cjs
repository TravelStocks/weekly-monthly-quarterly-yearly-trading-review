const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const cheerio = require('cheerio');
const root = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(root,file),'utf8').replace(/^\uFEFF/,'');
const json = file => JSON.parse(read(file));
const doc = file => cheerio.load(read(file));
const flat = text => text.replace(/\s+/g,' ').trim();
const files = fs.readdirSync(root,{recursive:true,withFileTypes:true})
  .filter(e=>e.isFile()).map(e=>path.relative(root,path.join(e.parentPath,e.name)).replaceAll('\\','/'))
  .filter(f=>!/^(\.|scripts\/ui\/|output\/|node_modules\/)/.test(f));
const html = files.filter(f=>f.endsWith('.html') && !f.startsWith('assets/'));
const overview = json('weekly-trading-review/overview-data.json');
const audit = json('mode-audit/data.json');
const calendar = json('large-loss-review/calendar-data.json');
const periods = files.filter(f=>/^monthly-quarterly-trading-review\/\d{4}-q\d\/data\/summary\.json$/.test(f))
  .sort().map(json).filter(p=>p.series?.length && p.weeks && p.first);
const weeks = overview.weeks.map(w=>({...w,dir:w.href.split('/')[1],date:w.href.split('/')[1].split('_')[1]}));
const week = weeks.at(-1);
const latest = json(week.dir+'/data/summary.json');
const ledger = periods.at(-1);
const {analysis:analysisData,rounds}=require('./reconcile.cjs')({audit,calendar,week,ledger,latest,json,doc});
const dayByDate = new Map(calendar.days.map(d=>[d.date,d]));
const cents = v=>Math.round(v*100);
const changes = [];
for(const quarter of periods) {
  let prev=quarter.first.equity;
  for(const d of quarter.series) {
    assert.equal(d.equity-prev,d.change,d.date+' daily change');
    assert.equal(cents(dayByDate.get(d.date)?.income?.amount),d.change,d.date+' calendar');
    prev=d.equity;
  }
  for(const w of quarter.weeks) {
    const row = weeks.find(x=>x.dir===w.dir);
    assert(row,w.dir);
    if (cents(row.equity)!==w.equity || cents(row.pnl)!==w.pnl) {
      const source=quarter.series.find(d=>d.date===w.to);
      assert(source?.note?.includes('校正'),w.dir+' inconsistent weekly data');
      changes.push({date:w.to,old:row.equity,equity:w.equity/100,note:source.note});
      Object.assign(row,{pnl:w.pnl/100,equity:w.equity/100,weekPct:w.pnl/(w.equity-w.pnl)*100,
        avgPosition:quarter.series.filter(d=>d.w===w.w).reduce((s,d)=>s+d.pos,0)/quarter.series.filter(d=>d.w===w.w).length,correction:source.note});
    }
    row.date=w.to;
  }
}
assert.equal(ledger.last.date,calendar.end);
assert.equal(audit.snapshotThrough,calendar.end);
assert.equal(week.date,calendar.end);
assert.equal(latest.account.coveredThrough??latest.account.days.at(-1).date,calendar.end);
assert.equal(cents(latest.account.endingEquity),ledger.last.equity);
assert.equal(cents(latest.account.pnl),cents(week.pnl));
assert.equal(latest.verifiedFillsThrough,audit.verifiedFillsThrough);
const fills=audit.rounds.flatMap(r=>r.fills).filter(f=>f.date>=audit.start).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
assert.equal(fills.length,audit.counts.fills);
assert.equal(new Set(fills.map(t=>t.id)).size,fills.length);
assert(fills[0].date<=audit.verifiedFillsThrough);
const net=audit.rounds.filter(r=>r.status==='closed' && Number.isFinite(r.pnl) && r.pnlBasis.includes('含费'));
const opening=json('weekly-trading-review/equity-inputs.json').openingCents/100;
const total=weeks.reduce((s,w)=>s+cents(w.pnl),0)/100;
const stats={opening,total,changes,wins:net.filter(r=>r.pnl>0).length,known:net.length,start:audit.start};
let peak=opening;
const weekly=weeks.map(w=>{
  peak=Math.max(peak,w.equity);
  // Some report directories end on Saturday or Sunday. Plot the actual trading close.
  const lastDay=calendar.days.findLast(d=>d.date<=w.date&&d.date>=w.dir.slice(0,10));
  assert(lastDay,w.dir);
  return {date:lastDay.date,label:w.label,url:w.dir+'/index.html',asset:w.equity,profit:w.pnl,rate:w.weekPct,position:w.avgPosition??null,
    draw:(w.equity/peak-1)*100,note:w.correction||w.equityStatus};
});
stats.draw=Math.min(...weekly.map(w=>w.draw));
const series=ledger.series.map(d=>{
  const record=dayByDate.get(d.date);
  return {date:d.date,asset:d.equity/100,position:d.pos,rate:record.income.rate,profit:d.change/100,
    draw:-d.draw,note:d.note||record.income.basis};
});
const months=files.filter(f=>/^monthly-quarterly-trading-review\/\d{4}-\d{2}\/index\.html$/.test(f)).sort();
const scores=months.map(file=>{
  const $=doc(file),month=file.split('/')[1], values=[];
  for(const el of $('div.score,table.score tbody tr,.score-grid .score-card')) {
    const cells=$(el).find('td'), name=flat(cells.length?cells.eq(0).text():$(el).find('b,h3').first().text()).split(' ·')[0];
    const raw=cells.length?cells.eq(1).text():$(el).find('span,strong').first().text();
    const match=raw.match(/(\d(?:\.\d)?)\s*\/\s*5/);
    if(match) values.push({name,value:+match[1],reason:flat(cells.length?cells.eq(2).text():$(el).find('p').first().text())});
  }
  const anchor=$('#scores').length?'scores':'wrong';
  return {month,values,link:file+'#'+anchor,stage:month==='2026-09'?'8/15 至 9/30':month==='2026-12'?'截至 12/18':''};
}).filter(s=>s.values.length===5);
const getWeek = date => weeks.find(w=>date>=w.dir.split('_')[0] && date<=w.date);
const days=calendar.days.map(d=>({date:d.date,amount:d.income?.amount??null,rate:d.income?.rate??null,
  basis:d.income?.basis,summary:d.summary,notes:d.notes?.map(x=>x.text),trades:d.trades,
  summaryOnly:d.summaryOnly || d.snapshotOnly,source:[d.source,d.income?.source].find(s=>s?.includes('.html'))||getWeek(d.date)?.dir+'/index.html'}));
for(const d of days)if(!files.includes(d.source.split('#')[0]))d.source='';
const data={stats,weekly,series,days,weekCalendar:require('./weeks.cjs')(days,weekly,calendar.days),verified:audit.verifiedFillsThrough,
  records:fills.map(({date,time,code,name,side,price,qty,gross})=>{
    const report=weekly.find(w=>w.date>=date&&w.date.slice(0,4)+'-'+w.label.slice(0,5).replace('.','-')<=date);
    return {date,time,code,name,side,price,qty,gross,url:report?.url===week.dir+'/index.html'?report.url+'#quote-'+code:report?.url||'weekly-trading-review/index.html'};
  }),
  week:week.dir,latest:calendar.end};
module.exports={files,html,read,json,doc,flat,root,week,weeks,latest,stats,calendar,ledger,audit,dayByDate,data,scores,getWeek,analysisData,rounds};
