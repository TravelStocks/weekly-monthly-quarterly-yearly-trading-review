'use strict';

async function initHeavy(archive) {
  const output = $('heavy-result'), limit = $('heavy-limit'), kind = $('heavy-kind');
  const groups = [
    { keys: ['regulatory_timing','catch_up_height','second_wave_entry'], title: '入场时点与高度错位',
      action: '我把监管窗口、补涨高度和二波突破分别写进预案。错过窗口或突破未确认，就不拿仓位赌下一步。' },
    { keys: ['trend_nonleader','trend_mode'], title: '趋势行情与交易模式错配',
      action: '我先区分非龙头接力和趋势低吸。前者核对唯一性，后者按原复盘的两成总预算核对累计投入。' },
    { keys: ['weak_left_heavy','theme_support'], title: '忽略环境和题材的否决信号',
      action: '我先核周亏限制和核心梯队的负反馈。环境已否决时，不用个股回封或龙头身份推翻结论。' }
  ];
  const total = rows => rows.reduce((sum,r) => sum + Math.round(r.pnl*100),0) / 100;
  const pct = n => n.toFixed(2)+'%';
  const name = r => escape(r.name);
  const original = r => '<a href="#'+escape(r.id)+'">'+name(r)+'</a>';
  const period = r => r.start.slice(5).replace('-','/')+' 至 '+r.end.slice(5).replace('-','/');
  const questions = {
    regulatory_timing:'我是在预案允许的监管首日确认，还是错过窗口后次日才新开仓？',
    catch_up_height:'买之前，补涨龙的板数是否已经超出三板预案？',
    second_wave_entry:'买入之前，前高是否已被有效突破？没有新确认，为什么继续买？',
    trend_mode:'这笔成交后，所有趋势仓合计是否超过原定两成预算？',
    trend_nonleader:'我有什么当时可见的证据，证明它是唯一龙头，而非跟随加速？',
    weak_left_heavy:'当周停开仓条件是否已触发？弱环境下，买之前有右侧确认吗？',
    theme_support:'回封之前，题材内已有几只不同核心触及跌停？个股信号能否推翻题材否决？'
  };
  function crossing(r) {
    const c = r.crossing;
    if (!c) return '首次达到五成的笔次待核';
    const elapsed = c.number===1 ? '首笔即重仓' : c.seconds==null ? '跨日累计' :
      '距首笔 '+(c.seconds>=60 ? Math.floor(c.seconds/60)+' 分 ' : '')+c.seconds%60+' 秒';
    return c.date.slice(5)+' '+c.time+' · 第 '+c.number+' 笔 · '+elapsed+' · 累计成交占比 '+pct(c.gross*100/r.equity);
  }
  function renderAudit(candidates) {
    const hits = candidates.filter(r=>r.share>=50);
    const months = new Map();
    for (const r of hits) {
      const month = r.end.slice(0,7);
      if (!months.has(month)) months.set(month,[]);
      months.get(month).push(r);
    }
    const single = hits.filter(r=>r.crossing?.number===1);
    const staged = hits.filter(r=>r.crossing?.number>1);
    const fast = staged.filter(r=>r.crossing.seconds!=null && r.crossing.seconds<=60);
    const pending = candidates.filter(r=>r.pending).length;
    const unknown = hits.length-single.length-staged.length;
    const monthsHtml = [...months.keys()].sort().reverse().map(month=>{
      const items = months.get(month);
      return `<div><b>${month.replace('-',' 年 ')} 月 · ${items.length} 轮</b>
        <span>${items.map(original).join('、')}</span><strong>${money(total(items))} 元</strong></div>`;
    }).join('');
    $('heavy-audit').innerHTML = `
      <h3>${months.size} 个月未过关 · ${hits.length} 轮 <small>档案截至 ${escape(archive.updated)}，仅列已触发月份。${pending?'另有 '+pending+' 轮仓位待核。':''}</small></h3>
      <div class="hv-months">${monthsHtml}</div>
      <h3>哪一步可以拦住重仓？</h3>
      <div class="hv-checks">
        <div><b>首笔已达五成 · ${single.length} 轮 · ${money(total(single))} 元</b>
          <p>${single.length?single.map(name).join('、')+'。':''}等到第二笔再检查已经晚了。我在首单前先核环境、题材和模式是否允许参与，再算这笔全部成交后的投入占比。</p></div>
        <div><b>分笔累计达五成 · ${staged.length} 轮 · ${money(total(staged))} 元</b>
          <p>${fast.length?'从首笔到五成不超过一分钟：'+fast.map(r=>name(r)+' '+r.crossing.seconds+' 秒').join('、')+'。':''}我在第一笔前写下整轮投入上限。再下单时，把已成交、未撤买单和本次拟买金额一起算。</p></div>
      </div>
      ${unknown?'<small>另有 '+unknown+' 轮首次达到五成的笔次待核。</small>':''}
      <p><b>下月怎么验证：</b>我把同类信号再次出现的日期、下单前的证据和实际处理记在一起。该放弃时是否放弃、该限制投入时有没有超额，都要有记录。没遇到同类机会，记作未验证。</p>`;
  }
  const metric = (label,value,note) => `<div><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
  function analysis(rows) {
    const byReason = new Map();
    for(const r of rows) {
      const key = r.errors[0]?.category;
      const group = groups.find(g=>g.keys.includes(key));
      const title = group?.title || CATEGORIES[key]?.name || '未确认归因';
      if(!byReason.has(title)) byReason.set(title,{title,action:group?.action || CATEGORIES[key]?.rule || '补核原始记录，不按结果倒推原因。',items:[]});
      byReason.get(title).items.push(r);
    }
    const ranked = [...byReason.values()].sort((a,b)=>total(a.items)-total(b.items));
    return ranked.map(({title,items,action})=>`<div class="hv-cause">
      <div><b>${escape(title)}</b><span>${items.length} 轮 · ${money(total(items))} 元</span></div>
      <div class="hv-track"><i style="width:${pct(total(items)/total(rows)*100)}"></i></div>
      <p>${items.map(name).join('、')}。${escape(action)}</p></div>`).join('');
  }
  function item(r) {
    return `<article class="hv-trade">
      <div><b>${original(r)}</b><small>${period(r)} · ${r.buys} 笔买入</small></div>
      <div><b>${pct(r.share)}</b><small>${money(r.cost)} / ${money(r.equity)} 元</small><small>${escape(r.source)}</small></div>
      <div class="hv-pnl"><b>${money(r.pnl)} 元</b><small>${pct(r.rate)}</small></div>
      <div><b>${escape(CATEGORIES[r.errors[0]?.category]?.name || '未确认归因')}</b>
        <p>${escape(r.summary || '原复盘未记录具体原因。')}</p>
        <div class="hv-stop"><b>五成节点</b> ${escape(crossing(r))}<br>
          <b>事前核对</b> ${escape(questions[r.errors[0]?.category] || '我当时有哪些证据支持这笔投入？')}</div>
        <a href="#day=${r.start}">开仓日</a> · <a href="#${escape(r.id)}">整轮复盘</a></div>
    </article>`;
  }
  try {
    const response = await fetch('./heavy-data.json',{cache:'no-cache'});
    if(!response.ok) throw Error('HTTP '+response.status);
    const {rounds} = await response.json();
    const candidates = archive.records.filter(r=>r.status==='closed' && r.rate<=-8).map(r=>{
      const basis = rounds[r.id];
      if(!basis || basis.start!==r.start || basis.cost!==r.cost || !(basis.equity>0))
        return {...r,pending:basis?.pending || '投入数据待更新'};
      return {...r,...basis,share:r.cost*100/basis.equity};
    }).sort((a,b)=>a.pnl-b.pnl);
    renderAudit(candidates);
    function refresh() {
      const pool = candidates.filter(r=>kind.value==='all'||r.instrument===kind.value);
      const rows = pool.filter(r=>r.share>=Number(limit.value));
      const excluded = pool.filter(r=>r.pending || r.share<Number(limit.value));
      const loss = total(rows);
      const top = rows.slice(0,3);
      const many = rows.filter(r=>r.buys>=3);
      output.innerHTML = `<div class="hv-stats" aria-live="polite">
        ${metric('入选轮次',rows.length+' / '+pool.length,'亏损 ≥ 8% 的已平仓轮次')}
        ${metric('合计净亏损（元）',money(loss),'含交易费用')}
        ${metric('亏损金额占比',pool.length?pct(loss/total(pool)*100):'暂无','对比全部亏损 ≥ 8% 的轮次')}
        ${metric('最大单轮亏损',rows.length?money(rows[0].pnl):'暂无',rows.length?name(rows[0])+' · '+pct(rows[0].rate):'无入选记录')}
      </div>
      ${rows.length?`<h3>原因复盘</h3>
        <p>${top.map(name).join('、')}${top.length>1?'合计':''}占入选亏损的 <b>${pct(total(top)/loss*100)}</b>。${many.length?many.length+' 轮有至少 3 笔买入，合计 '+money(total(many))+' 元。我需要在每次下单前看累计投入，不能只看这一笔的金额。':'本组均少于 3 笔买入，首笔投入同样需要核对。'}</p>
        <div class="hv-causes">${analysis(rows)}</div>
        <h3>逐轮操作 <small>按净亏损金额从大到小</small></h3>
        <div class="hv-trade hv-head"><span>标的 / 操作区间</span><span>投入占比（估） / 成本与权益</span><span>净亏损 / 收益率</span><span>主因与原复盘</span></div>
        ${rows.map(item).join('')}`:'<p>当前条件下没有符合的已平仓交易。</p>'}
      <details class="hv-other"><summary>未入选 ${excluded.length} 轮 · 其中待核 ${excluded.filter(r=>r.pending).length} 轮</summary>
        ${excluded.map(r=>`<div>${original(r)} · ${period(r)} · 收益率 ${pct(r.rate)} · ${r.pending?escape(r.pending):'投入占比约 '+pct(r.share)}</div>`).join('')}
      </details>
      <small>交割档案截至 ${escape(archive.updated)} · 仅统计本档案内已核算的完整轮次。</small>`;
    }
    limit.addEventListener('change',refresh);
    kind.addEventListener('change',refresh);
    refresh();
    if(location.hash==='#heavy-method') $('heavy-method').scrollIntoView();
  } catch(error) {
    output.textContent='重仓数据加载失败，请刷新重试。';
    console.error(error);
  }
}
