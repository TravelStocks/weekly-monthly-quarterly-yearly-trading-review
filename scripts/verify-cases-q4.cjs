const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const {chromium}=require(require.resolve('playwright',{paths:[__dirname,path.resolve(process.execPath,'../../node_modules')]}))
const notes=require('./q4-2026/case-notes.cjs')
const root=path.resolve(__dirname,'..'), base=path.join(root,'success-failure-trade-review')
const cache=new Map()
function read(p){
  if(!cache.has(p)) cache.set(p,fs.readFileSync(p,'utf8'))
  return cache.get(p)
}
const files=['index.html',...notes.map(([code,kind])=>'stock-'+code+'-'+kind+'/index.html')]
let links=0
for(const file of files){
  const p=path.join(base,file),s=read(p)
  assert(!/\b(?:undefined|NaN)\b/.test(s),file)
  for (const [,href] of s.matchAll(/href="([^"]+)"/g)){
    if (/^https?:/.test(href)) continue
    const [part,hash]=href.split('#')
    const dest=part?path.resolve(path.dirname(p),part,part.endsWith('/')?'index.html':''):p
    assert(fs.existsSync(dest),file+' '+href)
    if(hash) assert(read(dest).includes('id="'+hash+'"'),file+' '+href)
    links++
  }
}
console.log('Links and anchors:',links)
const q=JSON.parse(read(path.join(root,'monthly-quarterly-trading-review/2026-q4/data/summary.json')))
async function main(){
  const browser=await chromium.launch({channel:'chrome',headless:true})
  try{
    for (const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:width===390?844:900},reducedMotion:'reduce'})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('requestfailed',r=>errors.push(r.url()))
      let count=0
      for(const [i,file] of files.entries()){
        await page.goto(pathToFileURL(path.join(base,file)).href+(i?'':'#recent'))
        const overflow=await page.evaluate(()=>Array.from(document.querySelectorAll('main,section,header,.cf-card,.cf-box,.cf-brief,.cf-grid,.plot')).filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>[x.className,x.scrollWidth,x.clientWidth]))
        assert.deepEqual(overflow,[],file+' '+width+' '+JSON.stringify(overflow))
        if(!i){
          assert.equal(await page.locator('.cf-card').count(),13)
          assert.equal(await page.locator('.case-card').count(),8)
          assert.equal(await page.locator('.cf-ledger a').count(),10)
          assert.equal(await page.locator('#period-coverage').count(),1)
        }else{
          const code=notes[i-1][0]
          const rows=q.ts.filter(x=>x.code===code)
          const tbl=await page.locator('tbody tr').allTextContents()
          assert.equal(tbl.length,rows.length)
          assert.equal(await page.locator('.plot .deal').count(),rows.length)
          for(const t of rows) assert(tbl.some(row=>row.includes(t.time)&&row.includes(t.price.toFixed(3))),code+' '+t.time)
          count+=rows.length
        }
        if(process.env.REVIEW_SHOTS && [0,5].includes(i)) await page.screenshot({path:path.join(process.env.REVIEW_SHOTS,'cases'+width+'-'+i+'.png')})
      }
      assert.equal(count,66)
      assert.deepEqual(errors,[])
      console.log({width,count,pages:files.length})
      await page.close()
    }
  } finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
