const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),folder='2026-11-30_2026-12-04';
const s=JSON.parse(fs.readFileSync(path.join(root,folder,'data/summary.json'),'utf8')),a=s.partialAccount;
if(s.publication.statementComplete){require('./link-week-2026-12-04-complete.cjs');return;}
const money=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const friday=!!s.friday;
const tiles=`<div class="mini-grid"><span>阶段收益（至12/3）<b class="is-profit">+${money(a.pnl)}</b></span><span>阶段收益率<b class="is-profit">+${a.returnPct.toFixed(2)}%</b></span><span>周四总资产<b>${money(a.endingEquity)}</b></span><span>本周已见逐笔<b>${s.tradeCount} 笔</b></span><span>周四仓位<b>${a.endingPosition.toFixed(2)}%</b></span><span>全周平均仓位<b>待周五及缺单</b></span></div>`;
const note='周四收盘资产及无额外资金变动经本人确认；逐笔仅见至12/2，周四增减仓与周五成交待补。克来与原ETF跨周整轮净收益1,133.40元，不等于本周收益。六点反思、主线题材节奏与三屏联动已纳入；日权益差与截图当日盈亏分列。';
const file=path.join(root,'weekly-trading-review/index.html');let hub=fs.readFileSync(file,'utf8');
const card=`<a class="week-card latest-link" data-week="${folder}" href="../${folder}/"><div class="week-head"><h3>11.30–12.04</h3><span class="chip">截至周四 · 阶段初稿</span></div>${tiles}<p>${note}</p></a>`;
hub=hub.replace(new RegExp(`<a class="week-card[^\"]*" data-week="${folder}"[\\s\\S]*?</a>`,'g'),'');
assert(hub.includes('<div class="archive">'));hub=hub.replace('<div class="archive">','<div class="archive">'+card);
const latest=/<section class="panel">\s*<span class="label">Latest Review<\/span>[\s\S]*?<\/section>/;
assert(latest.test(hub));hub=hub.replace(latest,`<section class="panel"><span class="label">Latest Review</span><div class="week-head"><h2>最新周：11.30–12.04</h2><span class="chip">截至12/3 · 周五待补</span></div>${tiles}<p>${note}</p><a href="../${folder}/">查看本周阶段复盘</a></section>`);
hub=hub.replace(/最新一期2026\.[^<]+/,`最新一期2026.11.30–12.04阶段初稿：截至12/3资产9,973.32元，区间收益+359.91元（+3.74%），逐笔已见9笔；周四明细与周五待补。`);
hub=hub.replace(/<a class="button" href="\.\.\/2026-11-23_2026-11-27\/">查看本周交割初稿<\/a>/,`<a class="button" href="../${folder}/">查看本周阶段复盘</a>`);
fs.writeFileSync(file,hub);
const homeFile=path.join(root,'index.html');let home=fs.readFileSync(homeFile,'utf8');
home=home.replace(/<p id="dec03-latest">[\s\S]*?<\/p>/g,'');
home=home.replace(/<p id="nov27-latest">[\s\S]*?<\/p>/g,'');
home=home.replace('</main>',`<p id="dec03-latest"><a href="./${folder}/">11.30–12.04阶段复盘：截至周四+359.91元（+3.74%），资产9,973.32元；周四逐笔与周五待补</a></p></main>`);
fs.writeFileSync(homeFile,home);
if(friday){
  for(const target of [file,homeFile]){
    let h=fs.readFileSync(target,'utf8');
    h=h.replaceAll('阶段收益（至12/3）','全周收益（收盘估值）').replaceAll('阶段收益率','全周收益率').replaceAll('周四总资产','周五总资产').replaceAll('周四仓位','周五仓位').replaceAll('待周五及缺单','待缺失逐笔').replaceAll('截至周四 · 阶段初稿','周五不变仓 · 交割待补').replaceAll('截至12/3 · 周五待补','截至12/4 · 按持仓估值');
    h=h.replaceAll(note,'周五持股不动、现金243.32元且无额外资金变动经本人确认；按证通电子1000股、周五收盘10.12元估值，周五收益+390.00元。本周已见9笔逐笔，12/2 10:42后至12/3仍缺成交，不视为交割完整。跨周整轮收益与本周账户收益分列。');
    h=h.replaceAll('截至12/3资产9,973.32元，区间收益+359.91元（+3.74%），逐笔已见9笔；周四明细与周五待补','截至12/4按持仓估值资产10,363.32元，全周收益+749.91元（+7.80%），周五不变仓已确认；此前缺失逐笔待补');
    h=h.replaceAll('截至周四+359.91元（+3.74%），资产9,973.32元；周四逐笔与周五待补','截至周五+749.91元（+7.80%），估值资产10,363.32元；周五不变仓，此前逐笔待补');
    fs.writeFileSync(target,h);
  }
}
console.log('Linked current partial week without altering prior-week reports.');
