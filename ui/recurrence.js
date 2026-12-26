// The existing archive controls the sample universe, filters and selected error.
(() => {
  const list=document.getElementById('error-ranks');
  function dates(){
    if(!DATA)return;
    const records=scopedRecords();
    for(const row of list.querySelectorAll('button[data-category]')){
      const group=records.filter(r=>r.errors.some(t=>t.category===row.dataset.category));
      const ends=group.map(r=>r.end).sort();
      if(!ends.length)continue;
      const amount=group.reduce((sum,r)=>sum+Math.round(r.pnl*100),0)/100;
      const text=document.createElement('small');text.className='ui-recurrence';
      for(const value of [`首次 ${ends[0]}`,`最近 ${ends.at(-1)}`,`关联 ${money(amount)} 元`]){
        const part=document.createElement('span');
        part.textContent=value;
        text.append(part);
      }
      row.querySelector('.rank-title').append(text);
    }
  }
  new MutationObserver(dates).observe(list,{childList:true});
  dates();
})();
