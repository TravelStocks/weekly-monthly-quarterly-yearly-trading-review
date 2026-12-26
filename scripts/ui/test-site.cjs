const {chromium}=require('playwright');
const path=require('node:path');
const {html}=require('./data.cjs');
const base=process.env.UI_PREVIEW_URL||'http://127.0.0.1:4386/';
const issues=new Set();
const pages=[...new Set([...html,'system/index.html'])];
const tasks=[390,1440].flatMap(w=>pages.map(f=>[w,f]));
const examples={'weekly-trading-review/index.html':'archive','monthly-quarterly-trading-review/index.html':'periods','monthly-quarterly-trading-review/2026-12/index.html':'month','monthly-quarterly-trading-review/2026-q4/index.html':'q4','2026-04-20_2026-04-24/index.html':'apr','mode-audit/index.html':'audit','monthly-quarterly-trading-review/2026-09/index.html':'sept','2026-08-31_2026-09-04/index.html':'aug'};
async function run(browser){
  const p=await browser.newPage();
  let file;
  const issue=msg=>issues.add(file+' '+msg);
  p.on('pageerror',e=>issue(e.message));
  p.on('response',r=>{if(r.status()>=400)issue(r.status()+' '+r.url())});
  while(tasks.length){
    const [width,f]=tasks.shift();
    file=f;
    await p.setViewportSize({width,height:width===390?844:950});
    try{
      await p.goto(base+f,{waitUntil:'load',timeout:15000});
      const result=await p.evaluate(()=>{
        const a=document.querySelector('#ui-main'),w=document.documentElement;
        const r=a?.getBoundingClientRect(),err=[];
        if(!r||!document.querySelector('#ui-bar')||!document.querySelector('#ui-side')||r.height<120)err.push('shell');
        if(w.scrollWidth>innerWidth+1||r?.right>innerWidth+1||innerWidth>960&&r?.left<110)err.push([innerWidth,w.scrollWidth,r?.left,r?.right]);
        if(document.querySelector('#ui-side nav svg')?.getBoundingClientRect().width>24)err.push('icon size');
        if(document.querySelector('#ui-side')?.scrollWidth>document.querySelector('#ui-side')?.clientWidth+2)err.push('sidebar overflow');
        for(const a of document.querySelectorAll('#ui-side a[href^="#"]'))if(!document.getElementById(a.hash.slice(1)))err.push(a.hash);
        return err;
      });
      if(result.length)issue(JSON.stringify(result));
      if(examples[f]){
        if(width===390)await p.click('#ui-theme');
        await p.screenshot({animations:'disabled',path:path.join(__dirname,'checks',examples[f]+'-'+width+'.png')});
        if(width===390)await p.click('#ui-theme');
      }
    }catch(e){issue(e.message.slice(0,150));}
  }
  await p.close();
}
(async()=>{
  const b=await chromium.launch({channel:'chrome'});
  try{await Promise.all(Array.from({length:4},()=>run(b)));}finally{await b.close();}
  console.log(pages.length*2,'renders',issues.size,'issues',[...issues].slice(0,30));
  if(issues.size)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;});
