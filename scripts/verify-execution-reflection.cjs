const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),week='2026-11-30_2026-12-04',read=f=>fs.readFileSync(path.join(root,f),'utf8'),json=f=>JSON.parse(read(week+'/data/'+f));
const baseline=f=>cp.execFileSync('git',['-c','safe.directory='+root.replaceAll('\\','/'),'show','fdd3dde:'+f],{cwd:root,encoding:'utf8',maxBuffer:10000000}).replace(/\r\n/g,'\n');
const nav=json('nav-five-minute-review-2026-12-06.json'),r=json('reflection-execution-2026-12-06.json'),intake=json('reflection-intake-2026-12-03.json'),s=json('summary.json');
assert.equal(nav.sampleCount,240);assert.equal(nav.samples.length,240);
for(const f of nav.sourceFiles)assert.equal(crypto.createHash('sha256').update(JSON.stringify(json(f.file))).digest('hex'),f.sha256);
assert.equal(nav.firstObservedAtOrAbove5.time,'2026-12-03 10:40:00');assert.equal(nav.firstObservedAtOrAbove5.equity,10153.32);
assert.equal(nav.firstObservedAtOrAbove5.sampledPeak,10743.32);assert.equal(nav.firstObservedAtOrAbove5.drawdownPct.toFixed(2),'5.49');
assert.equal(nav.maximumObservedDrawdown.drawdownPct.toFixed(2),'8.47');assert.equal(nav.maximumObservedDrawdown.time,'2026-12-03 14:45:00');
assert(nav.samples.filter(x=>x.time<'2026-12-03 10:40:00').every(x=>x.drawdownPct<5));
const prices=new Map(json('002197-5m.json').bars.map(b=>[b.day,b.close]));
for(const [time,price,equity] of [['09:55:00',10.5,10743.32],['10:40:00',9.91,10153.32],['14:45:00',9.59,9833.32]]){
 assert.equal(prices.get('2026-12-03 '+time),price);assert.equal(Math.round((1000*price+243.32)*100)/100,equity);
}
assert.equal(r.selfAssessment.chasingRecovery.answer,'没有急着回本');assert(r.selfAssessment.size.includes('仓位过重'));
assert.equal(r.screens.minimum,4);assert.equal(r.screens.ideal,6);assert.equal(r.screens.items.filter(x=>x.required).length,4);
assert.equal(intake.executionKey.screens.length,6);assert(intake.coreLessons.length>=11);assert.equal(new Set(intake.coreLessons.map(l=>l.id)).size,intake.coreLessons.length);
assert.equal(s.risk.status,'threshold-observed-five-minute-valuations');assert.equal(s.behaviorReview.chasingRecovery.status,'本人明确自述');
for(const f of ['input.json','friday-2026-12-04.json','603960-5m.json','588170-5m.json','002197-5m.json','000889-5m.json'])assert.equal(read(week+'/data/'+f).replace(/\r\n/g,'\n'),baseline(week+'/data/'+f),f);
const old=JSON.parse(baseline(week+'/data/summary.json'));
for(const key of ['account','partialAccount','thursdayAccount','closed','closedPnl','thisWeekClosedContribution','visibleFees','snapshot','verifiedHolding','charts'])assert.deepEqual(s[key],old[key],key);
assert.equal(read('weekly-trading-review/overview-data.json').replace(/\r\n/g,'\n'),baseline('weekly-trading-review/overview-data.json'));
if(!process.argv.includes('--data-only')){
 const html=read(week+'/index.html'),prev=baseline(week+'/index.html');
 assert.deepEqual(html.match(/<svg\b[\s\S]*?<\/svg>/g),prev.match(/<svg\b[\s\S]*?<\/svg>/g),'All five price charts and sixteen markers unchanged');
 const section=(text,id)=>text.match(new RegExp('<section[^>]*id="'+id+'"[^>]*>[\\s\\S]*?</section>'))?.[0]?.replace(/\r\n/g,'\n');
 for(const id of ['trading-discipline','account-stage','closed-pnl','trades']){assert(section(html,id));assert.equal(section(html,id),section(prev,id),id);}
 for(const id of ['execution-review','screen-setup-review'])assert(section(html,id),id);
 for(const lesson of intake.coreLessons)assert(html.includes(lesson.title),lesson.title);
 for(const token of ['10,743.32','10,153.32','5.49','8.47','没有急着回本','四屏','六屏','reflection-execution-2026-12-06.json','nav-five-minute-review-2026-12-06.json'])assert(html.includes(token),token);
}
console.log('PASS: 240 NAV samples, observed threshold with timing limits, execution lessons, 4+2 screens; all trading and PnL values unchanged.');
