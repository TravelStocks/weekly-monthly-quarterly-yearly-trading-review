const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../2026-11-30_2026-12-04/data');
(async()=>{
  const results=[];
  for(const code of ['603960','588170','002197','000889']){
    const symbol=(/^[56]/.test(code)?'sh':'sz')+code;
    const source=`https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?symbol=${symbol}&scale=5&ma=no&datalen=1023`;
    try{
      const r=await fetch(source,{signal:AbortSignal.timeout(12000)});
      if(!r.ok)throw Error(`HTTP ${r.status}`);
      const rows=await r.json();if(!Array.isArray(rows))throw Error('No bar array');
      const bars=rows.filter(b=>b.day>='2026-11-30'&&b.day<'2026-12-04').map(b=>({day:b.day,open:+b.open,high:+b.high,low:+b.low,close:+b.close,volume:+b.volume}));
      if(!bars.length)throw Error('No bars in requested week; returned dates '+rows[0]?.day+' to '+rows.at(-1)?.day);
      if(!bars.every(b=>[b.open,b.high,b.low,b.close,b.volume].every(Number.isFinite)&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close)))throw Error('Invalid OHLC');
      const result={code,source,retrievedAt:new Date().toISOString(),adjustment:'none',bars};
      fs.writeFileSync(path.join(dir,`${code}-5m.json`),JSON.stringify(result,null,2)+'\n');
      results.push({code,status:'available',count:bars.length,first:bars[0].day,last:bars.at(-1).day,source});
    }catch(e){results.push({code,status:'unavailable',reason:e.message,source});}
  }
  fs.writeFileSync(path.join(dir,'chart-coverage.json'),JSON.stringify({requestedFrom:'2026-11-30',requestedThrough:'2026-12-03',results},null,2)+'\n');
  console.log(JSON.stringify(results,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
