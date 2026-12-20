// Frozen wording for reproducing historical reports written under the 11/29 rule.
const summary = '当周单位净值高点回撤达到5%，暂停本周常规试错与计划外新开仓；唯一例外是盘前明确定义的冰点转暖强信号，可用1–2成极小仓验证；其他更严风控优先。';
const basis = '单位净值扣除费用、剔除出入金影响，周初单位净值计入当周高点；回撤率＝（1−当前单位净值÷当周单位净值高点）×100%。恰好5%即触线，不用周初权益收益率代替。';
const limits = '触线后换票、空仓、净值回升不自动恢复常规开仓。例外须有盘前定义、当日信号和失效条件，试仓合计不超过两成，不是每只票各两成；遇其他更严停开仓或限仓规则，仍按更严者执行。缺证据标待核，已有持仓按退出预案处理。';
const rule = Object.freeze({
  version: '2026-11-29', basis: 'weekly-unit-nav-high', thresholdPct: 5,
  includeOpeningNav: true, netOfFees: true, excludeExternalFlows: true,
  blocks: ['routine-new-entry', 'unplanned-new-entry'],
  exception: {type: 'predefined-premarket-ice-point-thaw', maxAggregatePositionPct: 20, requiresEvidence: true},
  stricterRiskFirst: true
});
const historical = Object.freeze({summary, basis, limits, rule});
const current = Object.freeze({
  ...rule, version: '2026-12-14', basis: 'weekly-opening-unit-nav',
  includeOpeningNav: true
});

// Inputs are net-of-fees, flow-neutral NAVs in the same units. For a week
// without cash flows the two account balances in cents are equivalent.
function weeklyLoss(opening, value) {
  if (!Number.isFinite(opening) || opening <= 0 || !Number.isFinite(value)) {
    throw new RangeError('Invalid weekly NAV');
  }
  const returnPct = (value - opening) * 100 / opening;
  return {returnPct, lossPct: Math.max(0, -returnPct),
    reached: value * 100 <= opening * (100 - current.thresholdPct)};
}

module.exports = {
  summary: '从周一开盘前的单位净值起算，扣费并剔除出入金影响。当周累计亏损达到5%，暂停本周常规试错与计划外新开仓；唯一例外是盘前明确定义的冰点转暖强信号，可用1–2成极小仓验证；其他更严风控优先。',
  basis: '以本周首个交易日前的单位净值为固定基准。周亏损率＝max(0, 1−当前单位净值÷周初单位净值)×100%。利润先抵亏损，恰好5%即触线。',
  limits, rule: current, historical, weeklyLoss
};
