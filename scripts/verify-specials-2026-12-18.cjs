const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,path.resolve(process.execPath,'../../node_modules')]}))
const dirs=['large-loss-review','large-profit-review','mode-audit']
const base='http://localhost/'
const external=process.argv.includes('--live')
const start=external?'https://travelstocks.github.io/weekly-monthly-quarterly-yearly-trading-review/':base
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'))
const data=dirs.map(d=>read(d+'/data.json'))
const [loss,gain,audit]=data
for(const d of [loss,gain]){
  assert.equal(new Set(d.records.map(r=>r.id)).size,d.records.length)
  for(const r of d.records){
    assert.ok(d===loss?r.rate < -2:r.rate > 2,r.id)
    for(const e of r.errors||r.factors)assert.ok(r.quotes.some(q=>q.text.includes(e.evidence)),r.id)
  }
}
assert.equal(audit.rounds.filter(r=>r.status!=='closed').length,2)
assert.deepEqual(audit.rounds.filter(r=>r.end==='2026-12-11').map(r=>r.fills.at(-1).time),['09:38:52','09:34:54'])
assert.equal(audit.phases.reduce((s,d)=>s+d.rounds,0),134)
for(const r of audit.rounds.filter(r=>r.start>='2026-12-14')){
  for(const s of r.sources){
    const [file,id]=s.split('#'),text=fs.readFileSync(path.join(root,file),'utf8')
    if(id)assert.ok(text.includes('id="'+id+'"'),s)
  }
}
async function verify(){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    const page=await browser.newPage({reducedMotion:'reduce'})
    page.setDefaultTimeout(5500)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
    if(!external)await page.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(url.origin!=='http://localhost')return route.abort()
      const name=decodeURIComponent(url.pathname).slice(1)+(url.pathname.endsWith('/')?'index.html':'')
      const file=path.resolve(root,name)
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.fulfill({status:404,body:''})
      return route.fulfill({path:file})
    })
    const snap=async id=>{if(process.env.REVIEW_SHOTS)await page.screenshot({path:path.join(process.env.REVIEW_SHOTS,id+'.png')})}
    for(const width of [1440,390]){
      await page.setViewportSize({width,height:900})
      for(const [i,d] of dirs.entries()){
        await page.goto(start+d+'/')
        if(i<2){
          await page.waitForSelector('#record-list details')
          assert.equal(await page.locator('#record-list details.record').count(),i===0?76:55)
          await snap(d+width)
          await page.selectOption('#month','2026-12')
          assert.equal(await page.locator('#record-list details.record').count(),i===0?3:2)
          await page.locator('.dec-update a[href^="#0"],.dec-update a[href^="#6"]').first().click()
          await page.waitForSelector('#record-list details.record[open]')
          await page.locator('#view-date').click()
          await page.waitForSelector('#calendar-day-detail h2')
          assert.equal(await page.locator('#calendar-day-detail h2').innerText(),i===0?'2026-12-15':'2026-12-18')
          await page.locator('#calendar-grid [data-date="2026-12-18"]').click()
          const detail=await page.locator('#calendar-day-detail').innerText()
          assert.match(detail,/1,865.68/)
          assert.doesNotMatch(detail,/无买卖记录|无成交|卖出汇总|null笔/)
          await page.locator('#calendar-grid [data-date="2026-12-11"]').click()
          assert.match(await page.locator('#calendar-day-detail').innerText(),/2笔/)
          await page.locator('#calendar-estimates').uncheck()
          await page.locator('#calendar-estimates').check()
        }else{
          await page.waitForSelector('#rounds-list details.round-item')
          const items=page.locator('#rounds-list details.round-item')
          assert.equal(await items.count(),160)
          assert.match(await page.locator('#kpi-strip').innerText(),/160 轮 \/ 577 笔/)
          await snap(d+width)
          await page.selectOption('#f-instrument','missingFills')
          assert.equal(await items.count(),2)
          assert.match(await page.locator('#rounds-list').innerText(),/首开股份/)
          await page.locator('#rounds-list details.round-item > summary').first().click()
          await page.selectOption('#f-instrument','stock')
          await page.selectOption('#f-month','2026-12')
          assert.equal(await items.count(),11)
          await page.fill('#f-search','000158')
          await page.waitForFunction(()=>document.querySelectorAll('#rounds-list details.round-item').length===2)
          assert.match(await page.locator('#rounds-list').textContent(),/09:38:52/)
          await snap('audit-detail-'+width)
        }
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,d)
        assert.deepEqual(errors,[])
        console.log(width,d,'OK')
      }
    }
  }finally{await browser.close()}
}
verify().catch(e=>{console.error(e);process.exitCode=1})
