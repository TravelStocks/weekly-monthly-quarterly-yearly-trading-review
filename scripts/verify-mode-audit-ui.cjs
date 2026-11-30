const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert/strict');
const { chromium } = require(process.env.PW || 'playwright');
const root = path.resolve(__dirname, '..');
const output = process.env.AUDIT_SHOTS;

(async () => {
  const server = http.createServer((req, res) => {
    const target = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
    if (target !== root && !target.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const file = fs.existsSync(target) && fs.statSync(target).isDirectory() ? path.join(target, 'index.html') : target;
    if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
    res.setHeader('Content-Type', ({'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'})[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({headless:true, executablePath:process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
    const base = process.env.AUDIT_URL || `http://127.0.0.1:${server.address().port}/mode-audit/`;
    for (const width of [1440,390]) {
      const page = await browser.newPage({viewport:{width,height:1000}});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      await page.goto(base);
      await page.locator('#app').waitFor({state:'visible'});
      assert.equal(await page.locator('.round-item').count(),148);
      assert.equal(await page.locator('#conclusions-section').isVisible(),true,'six conclusions visible');
      assert.equal(await page.locator('#conclusions-list .conclusion-card h3').count(),6,'six core findings');
      assert(await page.locator('#conclusions-section').innerText().then(t=>t.includes('低吸')&&t.includes('承接')));
      assert(await page.locator('body').innerText().then(t=>t.includes('月亏15%')&&t.includes('单位净值高点')));
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'no body overflow');
      if(output) await page.screenshot({path:path.join(output,`mode-audit-${width}.png`),fullPage:false});
      await page.selectOption('#f-instrument','stock');
      assert.equal(await page.locator('.round-item').count(),125);
      await page.selectOption('#f-mode','main-all');
      assert.equal(await page.locator('.round-item').count(),48);
      await page.selectOption('#f-month','2026-11');
      assert.equal(await page.locator('.round-item').count(),12);
      await page.click('#btn-reset');
      await page.fill('#f-search','002685');
      await page.waitForFunction(()=>document.querySelectorAll('.round-item').length===2);
      assert.equal(await page.locator('.round-item').count(),2);
      await page.click('#btn-toggle-all');
      assert.equal(await page.locator('.round-item[open]').count(),2);
      assert.equal(await page.locator('.fills-table tbody tr').count(),9);
      const pos=page.locator('.round-item').filter({hasText:'2026-11-24 →'});
      const neg=page.locator('.round-item').filter({hasText:'2026-11-19 →'});
      const positiveColor=await pos.locator('.r-rate').evaluate(e=>getComputedStyle(e).color);
      const negativeColor=await neg.locator('.r-rate').evaluate(e=>getComputedStyle(e).color);
      const rgb=s=>s.match(/\d+/g).map(Number);
      assert(rgb(positiveColor)[0]>rgb(positiveColor)[1],'positive red');
      assert(rgb(negativeColor)[1]>rgb(negativeColor)[0],'negative green');
      await page.locator('#rounds-section').scrollIntoViewIfNeeded();
      if(output) await page.screenshot({path:path.join(output,`mode-audit-rounds-${width}.png`),fullPage:false});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),'expanded no body overflow');
      await page.fill('#f-search','no-such-stock-999999');
      await page.waitForFunction(()=>document.querySelectorAll('.round-item').length===0);
      assert.equal(await page.locator('.round-item').count(),0);
      assert(await page.locator('#rounds-list').innerText().then(t=>t.includes('没有')||t.includes('无')));
      await page.click('#btn-reset');
      await page.selectOption('#f-instrument','missingFills');
      assert.equal(await page.locator('.round-item').count(),4);
      assert.equal(errors.length,0,errors.join(';'));
      await page.close();
    }
    const broken=await browser.newPage();
    await broken.route('**/data.json',r=>r.fulfill({status:503,body:'unavailable'}));
    await broken.goto(base);
    await broken.getByRole('button',{name:/重试|重新/}).waitFor();
    assert.equal(await broken.locator('#app').isVisible(),false);
    await broken.unroute('**/data.json');
    await broken.getByRole('button',{name:/重试|重新/}).click();
    await broken.locator('#app').waitFor({state:'visible'});
    await broken.close();
    console.log('PASS: desktop/mobile, complete ledger, filters, details, colors, empty state, fail/retry, no JS error or body overflow');
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
