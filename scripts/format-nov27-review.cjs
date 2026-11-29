const fs = require('fs');
const path = require('path');

module.exports = function formatReview(root, summary) {
  const folder = '2026-11-23_2026-11-27';
  const account = summary.partialAccount;
  const money = n => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const metrics = [
    ['全周收益（持仓核算）', '+' + money(account.pnl), 'is-profit'],
    ['全周收益率', '+' + account.returnPct.toFixed(2) + '%', 'is-profit'],
    ['期末总资产', money(account.endingEquity), ''],
    ['已核逐笔成交', summary.tradeCount + ' 笔', ''],
    ['周五状态', '持仓未清', ''],
    ['五日日末平均仓位', account.averagePosition.toFixed(2) + '%', '']
  ];
  const cells = metrics.map(([label, value, cls]) => `<span>${label}<b class="${cls}">${value}</b></span>`).join('');
  const description = '周一买日出东方、中京电子；周二转入华东重机，周三卖清；周四买真视通、克来机电、长华集团，周五持有克来400股与ETF800份。周五按持仓核算+389.16元（+4.22%），期末总仓位99.94%。买卖点及仓位已列，部分执行字段待核、二次反思待补；收益以无额外出入金为前提。';
  const weekFile = path.join(root, folder, 'index.html');
  let html = fs.readFileSync(weekFile, 'utf8');
  const sections = [
    ['preflight', '风控提醒与盘前三问'],
    ['second-review', '二次复盘：买卖点与仓位'],
    ['scope', '核算口径'],
    ['ticket-pnl', '本周持有/闭环票：赚钱与亏损主因'],
    ['daily-account', '每日账户与操作'],
    ['trades', '已核逐笔交割'],
    ['charts', '五分钟K线与买卖点'],
    ['kiss', '每日KISS与周内笔记'],
    ['pending', '待补资料']
  ];
  for (const [id, title] of sections) {
    html = html.replace(`<section class="panel"><h2>${title}</h2>`, `<section class="panel" id="${id}"><h2>${title}</h2>`);
  }
  const nav = `<aside class="side"><h2>周度交割复盘</h2><a href="../weekly-trading-review/">返回周度归档</a><nav>${sections.map(([id, title]) => `<a href="#${id}">${title}</a>`).join('')}</nav></aside>`;
  html = html.replace('<main class="shell">', `<div class="review-shell">${nav}<main class="review-page">`)
    .replace('</main></body>', '</main></div></body>')
    .replace('</head>', '<link rel="stylesheet" href="../assets/weekly-review-layout.css"></head>')
    .replace(/<header class="top">[\s\S]*?<\/header>/, `<header class="review-hero"><div><span class="eyebrow">2026 · 交割复盘</span><h1>11.23–11.27 交割复盘</h1><p>${description}</p><span class="status">持仓核算 · 二次反思待补</span></div><div class="numbers">${cells}</div></header>`);
  fs.writeFileSync(weekFile, html);
  const hubFile = path.join(root, 'weekly-trading-review/index.html');
  let hub = fs.readFileSync(hubFile, 'utf8');
  hub = hub.replace(new RegExp(`<a class="week-card latest-link" data-week="${folder}"[\\s\\S]*?</a>`, 'g'), '');
  const card = `<a class="week-card latest-link" data-week="${folder}" href="../${folder}/"><div class="week-head"><h3>11.23–11.27</h3><span class="chip">持仓核算 · 反思待补</span></div><div class="mini-grid">${cells}</div><p>${description}</p></a>`;
  hub = hub.replace(new RegExp(`<a class="week-card" data-week="${folder}"[\\s\\S]*?</a>`), card)
    .replace(/<section class="panel">\s*<span class="label">Latest Review<\/span>[\s\S]*?<\/section>/, `<section class="panel"><span class="label">Latest Review</span><div class="week-head"><h2>最新周：11.23–11.27</h2><span class="chip">持仓核算 · 反思待补</span></div><div class="mini-grid">${cells}</div><p>${description}</p><a href="../${folder}/">查看本周交割复盘</a></section>`);
  fs.writeFileSync(hubFile, hub);
};
