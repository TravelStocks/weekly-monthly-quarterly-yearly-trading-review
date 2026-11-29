const fs = require('fs');
const path = require('path');

module.exports = function finalize(root, summary, helpers) {
  const folder = '2026-11-23_2026-11-27';
  const file = path.join(root, folder, 'index.html');
  let html = fs.readFileSync(file, 'utf8');
  const lessons = JSON.parse(fs.readFileSync(path.join(root, folder, 'data/core-lessons.json'), 'utf8'));
  if (lessons.length < 3 || lessons.length > 6) throw Error('Weekly core lessons must contain 3 to 6 points');
  const esc = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const core = `<section class="panel" id="core-lessons"><h2>本周六点核心心得</h2><p>先看执行质量，再看盈亏结果。以下将核心要领、本周依据与下一次动作分开；待核事项不当成已证实规律。</p><ol class="weekly-core-lessons">${lessons.map(item => `<li><h3>${esc(item.title)}</h3><p class="lesson-focus"><strong>核心要领：${esc(item.focus)}</strong></p><p><b>本周依据：</b>${esc(item.evidence)}</p><p><b>下次动作：</b>${esc(item.action)}</p></li>`).join('')}</ol></section>`;
  const reflection = require('./nov27-reflection.cjs')(helpers);
  const split = reflection.indexOf('<section class="panel" id="weekly-reflection">');
  html = html.replace('<section class="panel" id="second-review">', core + reflection.slice(0, split) + '<section class="panel" id="second-review">')
    .replace('<section class="panel" id="scope">', reflection.slice(split) + '<section class="panel" id="scope">')
    .replace('<a href="#second-review">二次复盘：买卖点与仓位</a>', '<a href="#core-lessons">本周六点核心心得</a><a href="#huadong-comparison">华东两轮：五维对比</a><a href="#second-review">逐笔买卖与仓位</a><a href="#weekly-reflection">二次反思与行动待办</a><a href="#style-plan">主导风格与极简预案</a>');
  // Update only this week's current checklist; historical weeks and other sites stay intact.
  const disciplineStart = html.indexOf('<section class="trading-discipline"');
  const disciplineEnd = html.indexOf('</section>\n</section>', disciplineStart) + '</section>'.length;
  let discipline = html.slice(disciplineStart, disciplineEnd);
  if (!discipline.includes('80%') || disciplineEnd < disciplineStart) throw Error('Expected dated checklist');
  discipline = discipline.replace('2026-11-22更新','2026-11-28本周更新')
    .replace('<b>80%</b>', '<b>50%</b>').replace('<b>12%</b>', '<b>30%</b>')
    .replace('<b>6%</b>', '<b>15%</b>').replace('<b>2%</b>', '<b>5%</b>')
    .replace('主模式与次模式为8:2；次模式内部二波、抱团、补涨为6:3:1。80%、12%、6%、2%是模式侧重与重要程度', '本人本周调整为50%、30%、15%、5%，按上述顺序选择。比例是模式侧重与重要程度')
    .replace('仅确认地位的“补涨三板龙”列入主做，其余仍少做。', '仅确认地位的“补涨三板龙”列入主做；普通补涨本周收紧为暂不参与。')
    .replace('若做，仅限首日，最多两成仓；更严限仓和周风控优先。', '本周收紧为暂不参与；旧版首日两成例外不作为本周许可。')
    .replace('<li><strong>绕异动</strong></li>', '<li><strong>纯绕异动博弈</strong><span>本周暂不参与；持仓退出时核验异动风险不等于开仓做绕异动。</span></li>')
    .replace('周亏按周初权益计算，达到5%，本周全部新增开仓预算为0。三份清单均不能豁免。', '周亏按周初权益达到5%，本周新增预算0；月亏按月初权益达到15%为谨慎警戒，不自动停止开仓，也不单凭月亏归零新增预算。周线触线回升不解禁，三份清单均不能豁免。');
  html = html.slice(0, disciplineStart) + discipline + html.slice(disciplineEnd);
  html = html.replace('先问风控，再问心态，最后问买点与仓位。第一问触线，后两问不能推翻停止开仓。</p>', '先问风控，再问心态，最后问买点与仓位。第一问触线，后两问不能推翻停止开仓。</p><p data-monthly-risk-rule><b>11/29更正：月亏按月初权益达到15%为谨慎警戒，不自动停止当月开仓，也不单凭月亏把新增预算归零；是否开仓仍按天时、模式买点、仓位预算与其他独立风控执行。出入金另核，月内触线记录待核。本次仅更新周复盘，不宣称已同步总手册。</b></p>')
    .replace('本周买卖动机待本人补充，不根据上周亏损推断本周动机。', '操作理由已补：华东承接加仓、克来判断天时题材增强后加仓、长华计划外随手单；是否急于回本仍须本人直接回答，不根据上周亏损推断。')
    .replace('三轮收益来自已核买卖价差扣费；模式、题材与卖出动机待本人补充。', '三轮收益来自已核买卖价差扣费；本人模式与操作理由已补，买前证据和部分卖出触发仍待核。')
    .replace('亏损原因待补，不推测切换或跟风', '本人确认：计划外被动跟风随手单；退出触发待核')
    .replace('是否符合当时天时、买点与预设预算尚待核，不先判定违规，也不能以本周盈利自动确认做法正确。', '本人已解释为周五天时与机器人题材增强后加仓；信号先后及预设预算仍待核，不能以本周盈利自动确认做法正确。')
    .replace('七只标的的买卖理由、克来加仓依据及失败退出预案；全周二次反思。', '二次反思及七只标的主要买入理由已补；继续核对盘口时点、部分卖出触发、克来失败退出预案、华东五六成例外条件和“圣剑”标的名称。')
    .replace('总手册纪律不因本次初稿而更改。', '本次按本人确认只更新本周复盘；总手册及每日页面不改。新旧风控口径差异已在规则更新中注明。')
    .replace('Improve：用真实成交补齐环境、买点、仓位、卖点链条。Start：核对克来集中仓位形成过程及周五12元差异。', 'Improve：核对买前承接证据与仓位预算。Start：落实二次反思中的盘口、筹码、两至三日情景推演和未成交核验待办。');
  html = html.replaceAll('二次反思待补', '二次反思已补');
  html = html.replace('月内触线记录待核。本次仅更新周复盘，不宣称已同步总手册。', '本人已确认11月无额外资金变动。按归档月初权益11,800.36元、11/27权益9,613.41元核算，月损益−2,186.95元、月收益率−18.53%，已进入15%月亏谨慎警戒区。不能仅凭月亏把11/30新增开仓预算判为0，也不能据此判定可以开仓，仍须核对其他独立风控；已有持仓按退出预案处理。月初权益沿用归档收盘估值；月规则11/28确认、11/29更正，不倒扣历史违规。本次月度规则更正同步周复盘、交易手册与资料站。');
  html = html.replace('本周是否存在出入金、红利或其他现金变动；解释12元核算差异。', '本人已确认11月无额外资金变动；仍须核对证券分项盈亏与账户权益之间12元差异，不能强行归入现金流。')
    .replaceAll('收益以无额外出入金为前提', '本人已确认11月无额外资金变动')
    .replace('无额外出入金为核算前提。', '本人已确认11月无额外资金变动。');
  html = html.replaceAll('−18.53%', '<span class="is-loss">−18.53%</span>').replaceAll('−2,186.95元', '<span class="is-loss">−2,186.95元</span>');
  fs.writeFileSync(file, html);
  for (const relative of ['weekly-trading-review/index.html', 'index.html']) {
    const target = path.join(root, relative);
    let content = fs.readFileSync(target, 'utf8');
    // Only the newest week's text contains these phrases.
    content = content.replaceAll('二次反思待补', '二次反思已补').replaceAll('持仓核算 · 反思待补', '持仓核算 · 反思已补');
    content = content.replaceAll('买卖点及仓位已列，部分执行字段待核、二次反思已补；收益以无额外出入金为前提。', '华东两轮对比、克来增仓理由与长华跟风错误已补。本人确认无额外资金变动；月累计−18.53%进入15%谨慎警戒区，不自动停开仓；是否参与仍须核对其他独立风控。部分执行字段待核。');
    content = content.replaceAll('月累计−18.53%', '月累计<span class="is-loss">−18.53%</span>');
    fs.writeFileSync(target, content);
  }
  summary.reason = '账户结果按周五持仓核算；本人二次反思已补，华东两轮对比已建立；部分逐笔执行字段及12元核算差异待核。';
  summary.reflection = {updated:'2026-11-28',status:'user-reflection-added-evidence-pending',scope:'weekly-only',modeWeights:[50,30,15,5],monthlyStop:{basis:'month-opening-equity',thresholdPct:-15,latch:'none-alert-only',autoStopOpening:false,autoZeroBudget:false,revisedOn:'2026-11-29',scope:'global-monthly-rule-only'},secondaryPosition:{normalPct:[10,30],exceptionPct:[50,60],exceptionStatus:'user-confirmed-conditions-pending'}};
  summary.reflection.monthlyAudit = {openingEquity:11800.36,endingEquity:9613.41,pnl:-2186.95,returnPct:(9613.41/11800.36-1)*100,externalFlows:0,flowStatus:'user-confirmed-none',openingBasis:'archived-close-estimate',ruleConfirmedOn:'2026-11-28',ruleRevisedOn:'2026-11-29',status:'caution-alert',nextPlanDate:'2026-11-30',newEntryBudget:null};
  fs.writeFileSync(path.join(root, folder, 'data/summary.json'), JSON.stringify(summary, null, 2));
};
