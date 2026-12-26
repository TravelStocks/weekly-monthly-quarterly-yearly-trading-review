(() => {
  const byId=id=>document.getElementById('ui-'+id);
  const root=document.currentScript.dataset.root;
  const html=document.documentElement;
  const theme=byId('theme');
  const setTheme=dark=>{
    html.dataset.skin=dark?'dark':'light';
    theme.title=dark?'切换浅色模式':'切换深色模式';
    theme.ariaLabel=theme.title;
  };
  setTheme(html.dataset.skin==='dark');
  theme.onclick=()=>{
    setTheme(html.dataset.skin!=='dark');
    try { localStorage.setItem('review-skin',html.dataset.skin); }catch{}
  };
  const side=byId('side'), menu=byId('menu'),scrim=byId('scrim');
  const compact=matchMedia('(max-width:960px)');
  function showRail(open) {
    html.classList.toggle('ui-mini',!open&&!compact.matches);
    html.classList.toggle('ui-drawer',open&&compact.matches);
    scrim.hidden=!compact.matches||!open;
    side.inert=compact.matches&&!open;
    byId('main').inert=!scrim.hidden;
    menu.setAttribute('aria-expanded',open);
    if(!scrim.hidden)side.querySelector('a').focus();
  }
  showRail(!compact.matches);
  compact.addEventListener('change',()=>showRail(!compact.matches));
  menu.onclick=()=>showRail(menu.getAttribute('aria-expanded')==='false');
  scrim.onclick=()=>{showRail(false);menu.focus();};
  side.addEventListener('click',event=>{if(compact.matches&&event.target.closest('a'))showRail(false);});
  const dialog=byId('dialog'), box=byId('query'),items=byId('results');
  let index;
  const quick=['首开股份','龙头二波','摊低成本','同身位','退出预案','主升三'];
  function list(){
    const q=box.value.trim().toLowerCase();
    items.replaceChildren();
    if(!q){
      const p=document.createElement('p');p.textContent='常用检索';items.append(p);
      for(const t of quick){
        const b=document.createElement('button');b.textContent=t;b.onclick=()=>{box.value=t;list();box.focus();};items.append(b);
      }
      return;
    }
    if(!index){items.textContent='正在检索…';return;}
    const words=q.split(/\s+/);
    const hit=index.map(row=>{
      const label=row.slice(1,3).join(' ').toLowerCase(),txt=row[3].toLowerCase(),full=label+' '+txt;
      if(!words.every(word=>full.includes(word)))return null;
      return [row,words.filter(word=>label.includes(word)).length,Math.max(0,txt.indexOf(words[0])-24)];
    }).filter(Boolean).sort((a,b)=>b[1]-a[1]||b[0][2].localeCompare(a[0][2],'zh-CN',{numeric:true}));
    const p=document.createElement('p');
    p.textContent=hit.length?`共 ${hit.length} 处匹配`:'未找到匹配的交易或反思';
    items.append(p);
    function append(start){
      for(const [[url,title,label,text],,offset] of hit.slice(start,start+25)){
        const a=document.createElement('a'),t=document.createElement('b'),s=document.createElement('span');
        a.href=root+url;t.textContent=title+(label?' · '+label:'');
        s.textContent=(offset?'…':'')+text.slice(offset,offset+102)+(text.length>offset+102?'…':'');
        a.append(t,s);a.onclick=()=>dialog.close();items.append(a);
      }
      if(hit.length>start+25){
        const more=document.createElement('button');more.textContent='更多结果';more.onclick=()=>{more.remove();append(start+25);};items.append(more);
      }
    }
    append(0);
  }
  async function openSearch(){
    if(!scrim.hidden)showRail(false);
    dialog.showModal();box.focus();box.select();list();
    if(!index)try{
      const res=await fetch(root+'ui/search.json');
      if(!res.ok)throw Error(res.status);
      index=await res.json();list();
    }catch{items.textContent='索引加载失败，请关闭后重试。';}
  }
  byId('search').onclick=openSearch;byId('close').onclick=()=>dialog.close();
  box.oninput=list;
  box.onkeydown=e=>{if(e.key==='Enter')items.querySelector('a')?.click();};
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!scrim.hidden)scrim.click();
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){e.preventDefault();openSearch();}
  });
  document.querySelectorAll('dialog').forEach(el=>el.addEventListener('click',e=>{
    const r=el.getBoundingClientRect();
    if(e.target===el&&(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom))el.close();
  }));
  const tickers=byId('tickers');
  if(tickers&&tickers.hidden){
    const cards=document.querySelectorAll('#stock-grid article,#stock-grid .stock-card,#stocks .stock-card,#side-nav-stocks a,.stock-grid .stock-block');
    const names=new Set();
    for(const node of cards){
      const name=(node.querySelector('h3,h4,.stock-name')||node).textContent.trim().split('\n')[0].trim().slice(0,22);
      if(!name||names.has(name))continue;
      const a=document.createElement('a');
      if(node.tagName==='A')a.href=node.href;
      else{node.id||='ui-stock-'+names.size;a.href='#'+node.id;}
      names.add(name);a.textContent=name;tickers.append(a);tickers.hidden=false;
    }
  }
  const anchors=Array.from(document.querySelectorAll('.ui-local a'));
  function mark(id){
    for(const a of anchors){
      if(a.hash==='#'+id)a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
  }
  function reveal(){
    if(!location.hash||location.hash.startsWith('#day='))return;
    const target=document.getElementById(location.hash.slice(1));
    if(!target)return;
    for(let n=target;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
    for(const a of anchors)if(a.hash===location.hash)for(let n=a.parentElement;n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;
    requestAnimationFrame(()=>target.scrollIntoView({block:'start',behavior:'instant'}));
  }
  if(anchors.length){
    const targets=anchors.map(a=>document.getElementById(a.hash.slice(1))).filter(Boolean);
    let scheduled=false;
    function follow(){
      if(scheduled)return;
      scheduled=true;
      requestAnimationFrame(()=>{
        scheduled=false;
        const active=targets.filter(n=>n.offsetHeight&&n.getBoundingClientRect().top<=135).at(-1);
        mark(active?.id||anchors[0]?.hash.slice(1));
      });
    }
    addEventListener('scroll',follow,{passive:true});follow();
  }
  addEventListener('hashchange',reveal);
  document.addEventListener('click',e=>{if(e.target.closest('a')?.hash===location.hash&&location.hash)setTimeout(reveal,0);});
  reveal();
  function monthlyNav(){
    if(!document.getElementById('months'))return;
    const quarter=location.hash==='#quarters';
    for(const a of side.querySelectorAll('a[href$="#quarters"],a[href$="#months"]')){
      if(quarter===(a.hash==='#quarters'))a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    }
  }
  monthlyNav();addEventListener('hashchange',monthlyNav);
})();
