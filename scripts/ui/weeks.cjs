const assert=require('node:assert/strict');
const cents=v=>Math.round(v*100);
const stamp=d=>d.toISOString().slice(0,10);
function monday(date){
  const d=new Date(date+'T00:00:00Z');
  d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);
  return stamp(d);
}
// Report folders can start on the previous Friday. Use the labelled dates for ownership.
module.exports=function weeklyCalendar(days,archives,calendarDays=[]){
  const openingByDate=new Map(calendarDays.map(d=>[d.date,d.income?.calculation?.previousEquity]));
  const calendar=new Map();
  for(const d of days){
    const key=monday(d.date);
    if(!calendar.has(key))calendar.set(key,[]);
    calendar.get(key).push(d);
  }
  const bounds=archives.map(w=>({...w,from:w.date.slice(0,4)+'-'+w.label.slice(0,5).replace('.','-')}));
  const result=[];
  for(const [key,group] of calendar){
    const date=group.at(-1).date,from=group[0].date;
    const report=bounds.find(w=>w.from<=date&&w.date>=from);
    const whole=report&&report.from===from&&report.date===date;
    const known=group.every(d=>Number.isFinite(d.amount));
    const daily=known?group.reduce((s,d)=>s+cents(d.amount),0)/100:null;
    const profit=whole?report.profit:daily;
    let rate=whole?report.rate:null;
    const note=whole?[report.note]:[];
    if(whole&&known&&cents(profit)!==cents(daily))note.push(`日历合计 ${daily.toFixed(2)} 元，按归档周报列示`);
    if(!whole&&report&&report.from<=from){
      if(report.label.includes('合并')&&date<'2026-10-01'){
        rate=group.reduce((s,d)=>s+cents(d.rate),0)/100;
        note.push('合并周报按日拆分，收益率按原日收益率相加');
      }else{
        const before=days.filter(d=>d.date>=report.from&&d.date<from).reduce((s,d)=>s+cents(d.amount),0);
        const start=cents(report.asset)-cents(report.profit)+before;
        if(start>0&&known)rate=cents(profit)/start*100;
        note.push('跨周报告按日拆分，收益率按周初权益计算');
      }
    }else if(!whole){
      // Use the first session's previous close, even when a report starts midweek.
      const opening=openingByDate.get(from);
      if(known&&Number.isFinite(opening)&&cents(opening)>0){
        rate=cents(profit)/cents(opening)*100;
        note.push('按日盈亏合计 ÷ 周初估算权益 '+opening.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2})+' 元');
        if(report)note.push('自 '+report.from.slice(5).replace('-','/')+' 起采用原站日盈亏');
      }else{
        note.push(known?'含估算，按已收录交易日合计，缺周初权益':'未提供完整日收益，不计作零');
      }
    }
    const label=[from,date].map(x=>x.slice(5).replace('-','/')).join(' – ');
    result.push({key,date,from,label,profit,rate,note:note.filter(Boolean).join('；'),
      url:report?.url||'',difference:!!whole&&known&&cents(profit)!==cents(daily),estimated:!whole&&(!report||report.from>from),split:!!report&&!whole});
  }
  for(const report of bounds.filter(w=>w.label.includes('合并'))){
    const rows=result.filter(w=>w.url===report.url);
    assert.equal(rows.reduce((s,w)=>s+cents(w.profit),0),cents(report.profit),report.label);
  }
  assert.equal(new Set(result.map(w=>w.key)).size,result.length);
  return result;
};
