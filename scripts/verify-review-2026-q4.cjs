const path=require('node:path'),fs=require('node:fs'),os=require('node:os'),assert=require('node:assert/strict')
const {pathToFileURL,fileURLToPath}=require('node:url')
const base=path.resolve(__dirname,'../monthly-quarterly-trading-review')
const keys=['10','11','12','q4']
const data=keys.map(k=>JSON.parse(fs.readFileSync(path.join(base,'2026-'+k,'data/summary.json'),'utf8')))
const [oct,nov,dec,q]=data
assert.deepEqual(data.map(p=>p.ts.length),[39,51,49,139])
assert.deepEqual(data.map(p=>p.series.length),[17,21,19,57])
assert.deepEqual(data.map(p=>p.change),[165604,-153527,79399,91476])
assert.deepEqual(q.ts,[...oct.ts,...nov.ts,...dec.ts])
assert.deepEqual(q.trades.filter(r=>r.again).map(r=>r.code),['000678','002578','588170','000158','600376'])
assert.equal(q.trades.filter(r=>r.snapshot).length,0)
assert.deepEqual(oct.ts.filter(t=>t.code==='003029'&&t.buy).map(t=>t.time),['09:55:26','09:57:27'])
assert.deepEqual(q.ts.filter(t=>t.code==='000530'&&t.date==='2026-10-23').map(t=>t.time),['13:52:10'])
assert.deepEqual(q.trades.filter(t=>Math.abs(t.pnl)>=50000).map(t=>t.pnl),[72045,151019,-75863,-66349,-86205,108500,186568,-107506])
assert.equal(q.ts.filter(t=>t.date==='2026-12-18').length,3)
assert.equal(q.ts.filter(t=>t.date==='2026-12-11').length,2)
assert.equal(q.ts.filter(t=>t.net==null).length,13)
for(const p of data){
  assert.deepEqual(p.trades.flatMap(r=>r.rowIds).sort((a,b)=>a-b),p.ts.map((t,i)=>i))
  assert.equal(p.series.reduce((n,d)=>n+d.change,0),p.change)
  assert.equal(p.stocks.reduce((n,s)=>n+s.pnl,p.residual),p.change)
  for(const t of p.ts)assert.equal(Math.round(t.qty*t.price*100),t.amount)
  for(const r of p.trades)assert.equal(r.review.length,6)
}
console.log('Ledger OK',data.map(p=>[p.key,p.knownFees,p.stocks.length,p.trades.length]))
if(process.argv.includes('--browser'))run().catch(e=>{console.error(e);process.exitCode=1})
async function run(){
  const {chromium}=require(require.resolve('playwright',{paths:[__dirname,path.resolve(process.execPath,'../../node_modules')]}))
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('requestfailed',req=>errors.push(req.url()))
    const nav=pathToFileURL(path.join(base,'index.html')).href
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:900})
      await page.goto(nav)
      assert.equal(await page.locator('a[id^="period-"]').count(),4)
      assert.equal(await page.locator('[id="period-10"]').count(),1)
      assert.equal(await page.getByText('周报汇总',{exact:true}).count(),0)
      for(const [i,k] of keys.entries()){
        await page.goto(nav)
        await page.click('#period-'+k)
        await page.waitForSelector('#stocks')
        assert.ok(page.url().includes('2026-'+k+'/index.html'))
        assert.equal(await page.locator('#fills tbody tr').count(),data[i].ts.length)
        assert.equal(await page.locator('#weeks tbody tr').count(),data[i].ts.length)
        assert.equal(await page.locator('#map tbody tr').count(),data[i].ts.length)
        assert.equal(await page.locator('#weeks .week').count(),data[i].weeks.length)
        assert.equal(await page.locator('#stocks>details').count(),data[i].stocks.length)
        assert.equal(await page.locator('.chain li').count(),10)
        if(k==='q4'||(width===390&&k==='12'))await page.screenshot({path:path.join(os.tmpdir(),'q4-check-'+width+'-'+k+'.png')})
        const check=await page.evaluate(()=>{
          const ids=[...document.querySelectorAll('[id]')].map(n=>n.id)
          return {unique:ids.length===new Set(ids).size,missing:[...document.links].filter(a=>a.getAttribute('href').startsWith('#')&&!ids.includes(a.hash.slice(1))).map(a=>a.hash),local:[...new Set([...document.links].map(a=>a.href.split('#')[0]))],overflow:document.documentElement.scrollWidth-innerWidth}
        })
        assert.ok(check.unique)
        assert.deepEqual(check.missing,[])
        for(const u of check.local)assert.ok(fs.existsSync(fileURLToPath(u)),u)
        assert.equal(check.overflow,0)
        if(width===390){await page.click('#menu');await page.click('#nav a[href="#ranking"]')}
        const target=await page.locator('.rank').last().getAttribute('href')
        await page.locator('.rank').last().click()
        await page.waitForSelector(target+'[open]')
        await page.click('#sort')
        await page.click('#toggle')
        assert.equal(await page.locator('#stocks>details[open]').count(),data[i].stocks.length)
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
        if(k==='q4'&&width===1440){
          await page.locator('#stock-000678').evaluate(el=>el.scrollIntoView({block:'start'}))
          await page.screenshot({path:path.join(os.tmpdir(),'q4-check-stock.png')})
        }
        await page.fill('#query',data[i].ts[0].code)
        await page.selectOption('#side','卖')
        assert.equal(await page.locator('#fills tbody tr:visible').count(),data[i].ts.filter(t=>t.code===data[i].ts[0].code&&!t.buy).length)
        console.log(width,k,'OK')
      }
    }
    assert.deepEqual(errors,[])
    console.log('Checks passed',os.tmpdir())
  }finally{await browser.close()}
}
