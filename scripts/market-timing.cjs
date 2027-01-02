// A snapshot uses only information available at this close. The next open reuses it.
function timing(history, i) {
  const row = history[i];
  const mean = (last, n) => last+1<n ? null :
    history.slice(last+1-n,last+1).reduce((sum,x)=>sum+x.close,0)/n;
  const ma5=mean(i,5), ma10=mean(i,10), old5=mean(i-1,5);
  const {close,change,rising,falling,limitDown,premium}=row;
  const breadth=Number.isFinite(rising)&&Number.isFinite(falling)&&rising+falling>0
    ? rising/(rising+falling) : null;
  const weak=[],strong=[];
  if(breadth!==null && breadth<=.3) weak.push('普跌');
  if(limitDown>=30) weak.push('跌停集中');
  if(premium!==null && premium<=-1) weak.push('连板负溢价');
  if(breadth>=.6) strong.push('普涨');
  if(Number.isFinite(limitDown)&&limitDown<=10) strong.push('跌停少');
  if(premium>=1) strong.push('连板正溢价');
  const hasData=[breadth,limitDown,premium].filter(Number.isFinite).length;
  const stress=limitDown>=30||weak.length>=2;
  const mood=stress?'亏钱明显':weak.length?'承压':strong.length>=2?'回暖':hasData>=2?'分化':'待核';
  let trend='待核', reason='不足十个收盘日';
  if(ma10!==null){
    const prior=history.slice(i-5,i).map(d=>d.close);
    const range=[...prior.slice(1),close];
    if(Math.max(...range)/Math.min(...range)<=1.01 && Math.abs(close/ma10-1)<=.005){
      trend='震荡';reason='窄幅整理';
    }else if(close<Math.min(...prior) || (close<ma5 && close<ma10 && ma5<old5)){
      trend='下降';
      reason=close<Math.min(...prior)?'跌破前五日收盘低点':'收在双线下，五日线下行';
    }else if(close>ma5 && close>ma10 && ma5>old5 && ma5>ma10){
      trend='上升';reason='收在双线上，五日线上行且高于十日线';
    }else{
      trend='震荡';
      reason=close>=ma5 && ma5>=old5?'重心企稳':close>ma5?'反弹待确认':close<ma10?'弱势震荡':'回踩观察';
    }
  }
  let state='中等';
  const rebound=change>=1 && breadth>=.6 && mood==='回暖' && ma5!==null && close>ma5;
  if(stress || trend==='下降' || (trend==='震荡' && close<ma5 && weak.length)) state='偏弱';
  else if(trend==='待核'||mood==='待核') state='待核';
  else if(mood==='回暖' && (trend==='上升'||rebound)) state='偏强';
  return {ma5:ma5===null?null:+ma5.toFixed(2),ma10:ma10===null?null:+ma10.toFixed(2),
    trend,reason,mood,state,signals:[...weak,...strong],rebound:rebound&&state==='偏强'&&trend!=='上升'};
}
module.exports=timing;
