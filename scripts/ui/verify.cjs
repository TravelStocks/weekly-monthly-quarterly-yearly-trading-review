const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const base=process.env.UI_PREVIEW_URL||'http://127.0.0.1:4386/';
const out=path.join(__dirname,'checks');
const week='2026-12-21_2026-12-25/';
fs.mkdirSync(out,{recursive:true});

async function test(browser,width){
  const page=await browser.newPage({viewport:{width,height:width<700?844:1000}});
  page.setDefaultTimeout(4800);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  const loc=s=>page.locator(s);
  const shot=async name=>{
    await page.screenshot({animations:'disabled',path:path.join(out,`${name}-${width}.png`)});
    const extra=await page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
    if(extra>1)errors.push(name+' overflow '+extra);
  };
  const go=async route=>{assert.equal((await page.goto(base+route)).status(),200);};
  try{
    await go('');
    await loc('#ui-graph polyline').waitFor();
    await shot('home');
    const day=key=>loc('#ui-days button[data-day="'+key+'"]');
    assert.equal(await day('2026-12-22').locator('strong').innerText(),'-1,616.00');
    assert.equal(await day('2026-12-22').locator('b').innerText(),'-13.08%');
    assert.equal(await day('2026-12-23').locator('b').innerText(),'+3.03%');
    assert.equal(await day('2026-12-25').locator('b').innerText(),'0.00%');
    for(let i=0;i<5;i++)await loc('#ui-prev').click();
    assert.match(await day('2026-07-06').getAttribute('aria-label'),/待核/);
    assert.equal(await day('2026-07-06').locator('b.loss').innerText(),'-2.02%');
    for(let i=0;i<5;i++)await loc('#ui-next').click();
    for(const i of [0,2,3,1]){
      await loc(`#ui-range [data-scope="${i}"]`).click();
      for(const field of ['rate','position','draw','profit','asset']){
        await loc('#ui-field').selectOption(field);
        assert.equal(await loc('#ui-graph svg').count(),1);
        assert(!/NaN|Infinity/.test(await loc('#ui-graph').innerHTML()));
      }
    }
    await loc('#ui-table-toggle').click();
    assert.equal(await loc('#ui-numbers tbody tr').count(),57);
    await loc('#ui-table-toggle').click();
    await loc('#ui-plot-mode [data-mode="1"]').click();
    await loc('#ui-range [data-scope="3"]').click();
    const n=await loc('#ui-graph circle').count();
    assert(n>=32);
    assert(!/NaN|Infinity/.test(await loc('#ui-graph').innerHTML()));
    await loc('#ui-cal-mode [data-mode="1"]').click();
    assert.equal(await loc('#ui-weeks a').count(),4);
    assert.match(await loc('#ui-weeks a').last().innerText(),/-1,355.96/);
    await shot('weeks');
    await loc('#ui-table-toggle').click();
    assert.equal(await loc('#ui-numbers tbody tr').count(),n);
    assert.match(await loc('#ui-numbers tbody tr').first().innerText(),/-1,355.96/);
    await loc('#ui-table-toggle').click();
    for(let i=0;i<3;i++)await loc('#ui-prev').click();
    const sep=await loc('#ui-weeks').innerText();
    assert.match(sep,/505.00/);assert.match(sep,/383.00/);
    await loc('#ui-weeks a').last().click();
    assert.match(page.url(),/2026-09-21_2026-09-30/);
    await go('index.html#weekly-profit');
    await loc('#ui-graph circle').last().click({force:true});
    await page.waitForURL('**/'+week+'index.html*');
    await go('index.html#weekly-calendar');
    await loc('#ui-weeks a').last().click();
    await page.waitForURL('**/'+week+'index.html*');
    await go('');
    await loc('#ui-search').click();
    for(const word of ['首开股份','主升三','摊低成本','000158']){
      await loc('#ui-query').fill(word);
      await loc('#ui-results a').first().waitFor();
    }
    await loc('#ui-close').click();
    await loc('#ui-theme').click();
    await shot('night');
    await loc('button[data-day="2026-12-22"]').click();
    assert.match(await loc('#ui-detail').innerText(),/首开股份/);
    assert.match(await loc('#ui-detail').innerText(),/海能达/);
    await loc('#ui-detail a').click();
    await loc('#day-22').waitFor();
    assert.equal(await loc('html').getAttribute('data-skin'),'dark');
    assert.equal(await loc('#charts .figure svg').count(),3);
    assert.equal(await loc('#account table').count(),3);
    assert.equal(await loc('#account .ui-trade-cell').count(),5);
    assert.match(await loc('#account tbody').first().innerText(),/买入[\s\S]+卖出/);
    await loc('#ui-menu').click();
    if(width>960)await loc('#ui-menu').click();
    await loc('.ui-local details details summary').click();
    await loc('.ui-local a[href="#quote-002583"]').click();
    await loc('#quote-002583 svg').waitFor();
    if(width<=960)assert.equal(await loc('#ui-menu').getAttribute('aria-expanded'),'false');
    await shot('chart');
    await loc('#ui-theme').click();
    await go(week);
    await shot('week');
    await go('2026-12-14_2026-12-18/');
    assert.equal(await loc('#charts .figure svg').count(),4);
    assert.equal(await loc('#per-stock tbody tr').count(),4);
    await go('large-loss-review/#ranking');
    await loc('#ranking .ui-recurrence').first().waitFor();
    await loc('#ranking').evaluate(node=>node.scrollIntoView({behavior:'instant'}));
    await shot('loss');
    assert.equal(await loc('[id="600376-2026-12-22-closed"]').count(),1);
    await loc('#ranking button[data-category]').filter({hasText:'切换模式错误'}).first().click();
    assert.equal(await loc('#record-list .record').count(),9);
    await loc('#record-list .stock-name').filter({hasText:'日海智能'}).first().waitFor();
    await go('large-profit-review/');
    await loc('[id="600376-2026-12-18-closed"]').waitFor();
    await shot('profit');
    await loc('#view-date').click();
    await loc('#calendar-grid [data-date="2026-12-22"]').first().waitFor();
    await go('system/#growth');
    assert.equal(await loc('#growth .ui-spark').count(),7);
    for(const name of ['攻击力','防守力']){
      const row=loc('#growth tbody tr').filter({hasText:name});
      assert.equal(await row.count(),1);
      await row.locator('a').last().click();
      await loc('#growth details[open]').first().waitFor();
    }
    await go('system/#growth');
    await shot('system');
    assert.deepEqual(errors,[]);
    console.log('OK',width);
  }finally{await page.close();}
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const width of [390,1492,320,768,1024])await test(browser,width);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
