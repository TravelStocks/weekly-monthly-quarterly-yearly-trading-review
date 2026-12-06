const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const week = '2026-11-30_2026-12-04';
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const source = JSON.parse(read(`${week}/data/reflection-supplement-2026-12-06.json`));
const intake = JSON.parse(read(`${week}/data/reflection-intake-2026-12-03.json`));
const theme = JSON.parse(read(`${week}/data/reflection-theme-priority-2026-12-06.json`));
assert.equal(theme.assessmentDimensions.length, 6);
assert.equal(theme.roleConfirmation.find(item => item.code === '000889').role, '跟风股');
assert.equal(theme.roleConfirmation.find(item => item.code === '002197').role, '非龙头核心');
assert(theme.userExamples.find(item => item.theme === '量子科技').role.startsWith('轮动题材'));
assert(theme.holdBoundary.includes('龙头未跌停不能证明主线未结束'));
assert.equal(intake.coreLessons.filter(item => item.themePriority20261206).length, 0);
const strength = JSON.parse(read(`${week}/data/reflection-two-day-strength-2026-12-06.json`));
assert.equal(strength.examples[0].name, '大业股份');
assert.equal(strength.examples.length, 8);
assert.equal(intake.lessonPolicy.maximum, null);
assert.deepEqual(intake.coreLessons.slice(6).map(item => item.id), ['leader-initiative', 'theme-priority', 'two-day-high-strength']);
assert.equal(source.mistakes.length, 2);
assert.equal(source.case.comparison.status, '待核');
assert.equal(source.financialValuesChanged, false);
assert.equal(source.tradeRowsCreated, false);
assert.equal(source.handbookChanged, false);
assert.equal(intake.coreLessons.length, 9);
assert.equal(intake.coreLessons.filter(item => item.supplement20261206).length, 0);
assert(fs.existsSync(path.join(root, week, 'data', source.source)));
assert(source.case.holdings.find(item => item.code === '002197').role.includes('不能写成跟风股'));
const baseline = file => execFileSync('git', ['-c', `safe.directory=${root.replaceAll('\\', '/')}`, 'show', `HEAD:${file}`], {cwd: root});
const normalized = value => value.toString('utf8').replace(/\r\n/g, '\n');
const proseOnly = process.argv.includes('--prose-only');
// A prose-only supplement must not alter account evidence, trade records or charts.
if(proseOnly){
for (const file of ['input.json', 'summary.json', 'friday-2026-12-04.json', '603960-5m.json', '588170-5m.json', '002197-5m.json', '000889-5m.json']) {
  const relative = `${week}/data/${file}`;
  assert(fs.readFileSync(path.join(root, relative)).equals(baseline(relative)), `Financial source changed: ${file}`);
}
for (const relative of ['index.html', 'weekly-trading-review/index.html', 'weekly-trading-review/overview-data.json', 'assets/trading-discipline.html']) {
  assert.equal(normalized(fs.readFileSync(path.join(root, relative))), normalized(baseline(relative)), `Unrelated surface changed: ${relative}`);
}
}
if (!process.argv.includes('--data-only')) {
  const html = read(`${week}/index.html`);
  const charts = text => text.match(/<svg\b[\s\S]*?<\/svg>/g) || [];
  if(proseOnly)assert.deepEqual(charts(html), charts(baseline(`${week}/index.html`).toString('utf8')), 'Price charts or trade markers changed');
  assert(html.includes('id="initiative-review"'));
  assert(html.includes('href="#initiative-review"'));
  assert(html.includes('reflection-supplement-2026-12-06.json'));
  assert(html.includes('reflection-source-2026-12-06.txt'));
  const section = html.match(/<section\b[^>]*id="initiative-review"[^>]*>[\s\S]*?<\/section>/);
  assert(section, 'Dedicated source-labelled reflection section required');
  for (const text of ['弃子争先', '待核', '事后', '跟风', '全仓', '反弹', '学得多', '用得少']) assert(section[0].includes(text), `Missing boundary: ${text}`);
  assert(html.includes('href="#theme-priority-review"'));
  const themeSection = html.match(/<section\b[^>]*id="theme-priority-review"[^>]*>[\s\S]*?<\/section>/);
  assert(themeSection, 'Theme-priority reflection section required');
  for (const text of ['舍小就大', '轮动', '次主流', '时代万恒', '容量', '风控', '未跌停']) assert(themeSection[0].includes(text), `Missing theme boundary: ${text}`);
  assert(html.includes('reflection-theme-priority-2026-12-06.json'));
  assert(html.includes('href="#two-day-strength-review"'));
  assert(html.includes('id="two-day-strength-review"'));
  assert(html.includes('reflection-two-day-strength-2026-12-06.json'));
  assert(html.includes('大业股份'));
  for (const lesson of intake.coreLessons) assert(html.includes(lesson.title), `Missing standalone lesson: ${lesson.title}`);
}
console.log('PASS: nine independent lessons, corrected Daye name and explicit evidence boundaries'+(proseOnly?'; prose-only financial invariance verified.':'.'));
