const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const file=path.resolve(__dirname,'../2026-11-30_2026-12-04/data/friday-2026-12-04.json');
(async()=>{
 const source='https://money.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?symbol=sz002197&scale=5&ma=no&datalen=100';
 const response=await fetch(source,{signal:AbortSignal.timeout(15000)});assert(response.ok);
 const rows=await response.json();const bars=rows.filter(b=>b.day.startsWith('2026-12-04 ')).map(b=>({day:b.day,open:+b.open,high:+b.high,low:+b.low,close:+b.close,volume:+b.volume}));
 assert.equal(bars.length,48);assert.equal(bars.at(-1).day,'2026-12-04 15:00:00');
 const close=bars.at(-1).close,qty=1000,cash=243.32,marketValue=qty*close,equity=+(marketValue+cash).toFixed(2);
 const dayPnl=+(equity-9973.32).toFixed(2),weekPnl=+(equity-9613.41).toFixed(2);
 const data={date:'2026-12-04',source,retrievedAt:new Date().toISOString(),quoteTime:bars.at(-1).day,code:'002197',name:'证通电子',close,qty,cash,marketValue,equity,dayPnl,dayRate:dayPnl/9973.32*100,weekPnl,weekRate:weekPnl/9613.41*100,position:marketValue/equity*100,holdingPnlEstimate:+((close-9.947)*qty).toFixed(2),holdingCostBasis:9.947,noTradesConfirmed:true,noExternalFlowsConfirmed:true,tradeCount:0,basis:'本人确认周五持股不动、现金243.32元且无额外资金变动；按真实15:00收盘价估值，并非新增券商持仓截图。此前缺失逐笔仍待补。',bars};
 const crossSource='https://qt.gtimg.cn/q=sz002197';
 const crossResponse=await fetch(crossSource,{signal:AbortSignal.timeout(10000)});assert(crossResponse.ok);
 const fields=new TextDecoder('gb18030').decode(await crossResponse.arrayBuffer()).split('~');
 assert.equal(fields[2],'002197');assert(fields[30].startsWith('20261204'));assert.equal(+fields[3],close);assert.equal(+fields[4],9.73);
 data.crossCheck={source:crossSource,quoteTime:fields[30],close:+fields[3],previousClose:+fields[4],matched:true};
 fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n');console.log(JSON.stringify({...data,bars:bars.length}));
})().catch(e=>{console.error(e);process.exitCode=1});
