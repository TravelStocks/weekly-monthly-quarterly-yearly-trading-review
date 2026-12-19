const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const rail=$('.rail'),menu=$('#menu')
function show(on){rail.classList.toggle('shown',on);menu.setAttribute('aria-expanded',String(on))}
menu.onclick=()=>show(!rail.classList.contains('shown'))
rail.querySelector('nav').onclick=()=>show(false)
function reveal(){
  const el=document.getElementById(location.hash.slice(1))
  if(!el)return
  if(el.tagName==='DETAILS')el.open=true
  requestAnimationFrame(()=>el.scrollIntoView({block:'start'}))
}
window.addEventListener('hashchange',reveal)
document.addEventListener('click',e=>{
  const link=e.target.closest('a')
  if(link&&link.hash&&link.hash===location.hash)reveal()
})
window.addEventListener('load',reveal)
const sections=all('main>section[id]'),anchors=all('#nav a[href^="#"]')
function highlight(){
  const section=sections.filter(el=>el.getBoundingClientRect().top<120).at(-1)||sections[0]
  anchors.forEach(a=>a.classList.toggle('current',a.hash==='#'+section.id))
}
window.addEventListener('scroll',highlight,{passive:true})
highlight()
const block=$('#stocks'),cards=all('#stocks>details'),order=block.dataset.order.split(','),toggle=$('#toggle'),sort=$('#sort')
let chronological=false
sort.onclick=()=>{
  chronological=!chronological
  for(const el of chronological?order.map(id=>document.getElementById(id)):cards)block.append(el)
  sort.textContent=chronological?'按盈亏绝对值排序':'按首次成交排序'
}
function update(){toggle.textContent=cards.every(el=>el.open)?'收起全部个股':'展开全部个股'}
cards.forEach(el=>el.addEventListener('toggle',update))
toggle.onclick=()=>{
  const expand=cards.some(el=>!el.open)
  cards.forEach(el=>el.open=expand)
  update()
}
const rows=all('#fills tbody tr'),input=$('#query'),side=$('#side')
function search(){
  const term=input.value.trim().replace('-','/')
  let n=0
  for(const r of rows){
    r.hidden=!r.textContent.includes(term)||!r.cells[3].textContent.includes(side.value)
    if(!r.hidden)n++
  }
  $('#count').textContent=n+' 笔'
}
input.oninput=side.onchange=search
let closed=[]
window.addEventListener('beforeprint',()=>{closed=all('details:not([open])');closed.forEach(d=>d.open=true)})
window.addEventListener('afterprint',()=>closed.forEach(d=>d.open=false))
