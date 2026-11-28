const fs=require('fs'),assert=require('assert/strict'),path=require('path');
const root=path.resolve(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
const h=read('2026-11-23_2026-11-27/index.html'),s=JSON.parse(read('2026-11-23_2026-11-27/data/summary.json'));
assert.equal((h.match(/id="second-review"/g)||[]).length,1);
for(const t of ['日出东方 603366','中京电子 002579','华东重机 002685','真视通 002771','克来机电 603960','长华集团 605018','科创半导ETF 588170','8.4643','325.00','323.86','1.14','22.66%','93.66%','新增300股实际买入成本','不列为本周实际成交'])assert(h.includes(t),t);
assert.equal(s.partialAccount.pnl,1154.63);assert.equal(s.partialAccount.endingEquity,9613.41);assert.equal(s.partialAccount.days.at(-1).pnl,389.16);
console.log('PASS: seven tickets, position definitions, Huadong profit bridge, Kelai unknown fields, unchanged account');
