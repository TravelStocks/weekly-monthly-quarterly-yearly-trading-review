const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),week='2026-11-30_2026-12-04',base='760a0e3';
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n'),json=f=>JSON.parse(read(f));
const before=f=>cp.execFileSync('git',['-c','safe.directory='+root.replaceAll('\\','/'),'show',base+':'+f],{cwd:root,encoding:'utf8',maxBuffer:10000000}).replace(/\r\n/g,'\n');
const intake=json(week+'/data/reflection-intake-2026-12-03.json');
assert.equal(intake.coreLessons.length,17);assert.deepEqual(intake.coreLessons.slice(0,14),JSON.parse(before(week+'/data/reflection-intake-2026-12-03.json')).coreLessons);
const r=json(week+'/data/reflection-kelai-2026-12-06.json'),c=json(week+'/data/kelai-case-2026-12-06.json'),research=json(week+'/data/reversal-cases-2026-12-06.json');
assert.equal(r.dateConfirmation.status,'本人明确确认');assert(!r.kelaiReview.dateScope.includes('未确认'));
assert.equal(c.barCount,336);assert.equal(c.fills.length,6);assert.equal(c.buyCost,8546.08);assert.equal(c.sellProceeds,9631.08);assert.equal(c.pnl,1085);
assert(c.nextDayReturnPct < -9.98);assert(c.highAfterSale.barEndTime.endsWith('14:45:00'));assert.equal(c.fills.at(-1).sharesAfter,0);
assert.equal(c.fills.filter(t=>t.side==='买入').length,4);assert.equal(research.cases.length,2);assert(research.cases[1].status.includes('不能唯一'));
for(const item of research.cases){assert(item.sources.every(s=>s.url.startsWith('https://')));assert(item.quotes.every(q=>q[2]>=q[1]&&q[2]>=q[4]&&q[3]<=q[1]&&q[3]<=q[4]));}
for(const f of ['input.json','summary.json','friday-2026-12-04.json','603960-5m.json','588170-5m.json','002197-5m.json','000889-5m.json','nav-five-minute-review-2026-12-06.json'])assert.equal(read(week+'/data/'+f),before(week+'/data/'+f),f);
assert.equal(read('weekly-trading-review/overview-data.json'),before('weekly-trading-review/overview-data.json'));
const svg=read(week+'/data/kelai-case-2026-12-06.svg');assert.equal((svg.match(/class="case-candle"/g)||[]).length,336);assert.equal((svg.match(/class="case-trade"/g)||[]).length,6);
const html=read(week+'/index.html'),prev=before(week+'/index.html'),section=(text,id)=>text.match(new RegExp('<section[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</section>'))?.[0];
assert.deepEqual(html.match(/<svg\b[\s\S]*?<\/svg>/g),prev.match(/<svg\b[\s\S]*?<\/svg>/g));
for(const id of ['preflight','trading-discipline','friday-valuation','account-stage','closed-pnl','per-stock','trades','charts','execution-review','screen-setup-review','mainline-return-review','divergence-exit-review','cycle-turnover-review']){assert(section(html,id));assert.equal(section(html,id),section(prev,id),id);}
for(const item of intake.coreLessons)assert(html.includes(item.title),item.title);
for(const id of ['reversal-boundary-review','kelai-case-review','next-day-linkage-review'])assert(section(html,id),id);
for(const token of ['data/kelai-case-2026-12-06.svg','data/reversal-cases-2026-12-06.json','14:45','13:02:48','1,085.00','9.99'])assert(html.includes(token),token);
assert.equal((html.match(/<circle\b/g)||[]).length,16);
for(const f of ['index.html','weekly-trading-review/index.html'])assert(read(f).includes('十七点心得'));
console.log('PASS: 17 lessons, 336 real case candles / 6 fills; dates confirmed; original financial evidence, 14 lessons, 5 charts and 16 markers unchanged.');
