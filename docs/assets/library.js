'use strict'
const $=id=>document.getElementById(id)
const el=(tag,text='',cls='')=>{
  const n=document.createElement(tag)
  n.className=cls
  n.textContent=text
  return n
}
function button(label,action){
  const b=el('button',label)
  b.onclick=action
  return b
}
const unique=(a,key)=>[...new Set(a.map(r=>r[key]).filter(Boolean))]
const dialog=$('details')
let rows=[], state, lastFocus, previous
function change(values,replace=false){
  const params=new URLSearchParams({...state,page:'',...values})
  params.delete("kind")
  for(const [k,v] of [...params]) if(!v)params.delete(k)
  history[replace?'replaceState':'pushState']({},'',location.pathname+(params.size?'#'+params:''))
  render()
}
function reset(){
  state={}
  change({})
}
function cover(r){
  return r.cover==='assets/covers/'+r.id+'.webp'
}
function art(r,cls){
  const box=el('div','',cls)
  const fallback=()=>{
    const title=el('span',r.zh,'synthetic')
    title.prepend(el('small',r.field+' / '+r.fmt))
    title.append(el('small',r.author))
    box.replaceChildren(title)
  }
  if(!cover(r)||r.field==='群友的笔记'||r.field==='arXiv'||r.topic==='物理学经典文献翻译') fallback()
  else {
    const img=el('img')
    img.alt=''
    img.loading='lazy'
    img.onerror=fallback
    img.src=r.cover
    box.append(img)
  }
  return box
}
function openBook(r){
  lastFocus=document.activeElement
  const p=new URLSearchParams(location.hash.slice(1))
  p.set('book',r.id)
  history.pushState({modal:true},'','#'+p)
  render()
}
function dismiss(){
  if(history.state?.modal)history.back()
  else change({book:'',page:state.page||''},true)
}
function detail(r){
  const actions=$('actions')
  for(const id of ['detailCover','facts','actions','detailKind','detailEn'])$(id).replaceChildren()
  $('detailTitle').textContent=r?r.zh:'这条书目不存在或已撤下'
  if(r){
    $('detailCover').append(art(r,'detailArt'))
    $('detailEn').textContent=r.en?'原文题名　'+r.en:''
    $('detailKind').textContent=[r.field,r.titleType].filter(Boolean).join(' · ')
    for(const [key,v] of [[r.role||'作者',r.author||'待核实'],['译者',r.translator],['其他语种题名',r.parallel],['说明',r.credit],['子分类',r.topic],['编号',r.identifier||r.id],['格式',r.fmt]])
      if(v)$('facts').append(el('dt',key),el('dd',v))
    if(/^https:\/\/arxiv\.org\/abs\/(?:\d{4}\.\d{4,5}|(?:hep-th|math|alg-geom)\/\d{7})(v\d+)?$/.test(r.sourceUrl)){
      const a=el('a','查看来源 ↗')
      a.href=r.sourceUrl
      a.target='_blank'
      a.rel='noopener noreferrer'
      actions.append(a)
    }
    if(download(r)){
      const size=r.bytes<1024?r.bytes+' B':r.bytes<1048576?(r.bytes/1024).toFixed(1)+' KB':(r.bytes/1048576).toFixed(1)+' MB'
      const a=el('a','下载 '+r.fmt+' · '+size)
      a.id='openFile'
      a.href=bookFile(r,'download')
      a.download=r.downloadName
      if(['PDF','TXT'].includes(r.fmt)){
        const page=r.fmt==='PDF'&&readingPage(r)
        const read=el('a',page>1?'继续阅读 · 第 '+page+' 页':'在线阅读','read')
        read.href='./reader.html?v=10#'+r.id
        actions.append(read)
      }
      actions.append(a)
      if(a.href.startsWith('https:')&&bookFile(r,'download',true)!==bookFile(r,'download')){
        const backup=el('a','备用下载')
        backup.href=bookFile(r,'download',true)
        backup.download=r.downloadName
        actions.append(backup)
      }
      actions.append(el('small','若手机进入预览，可从浏览器菜单保存文件。'))
    }else actions.append(el('span','仅书目'))
    actions.append(button('复制详情链接',async e=>{
      const b=e.currentTarget,url=new URL('./#book='+r.id,location.href).href
      try{await navigator.clipboard.writeText(url);b.textContent='链接已复制'}
      catch{prompt('请复制详情链接',url)}
    }))
  }
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function readingPage(r){
  try{
    const page=Number(localStorage.getItem('reading:'+r.sha256))
    return Number.isSafeInteger(page)&&page>0?page:0
  }catch{return 0}
}
function resume(){
  const strip=$('resume')
  strip.hidden=true
  try{
    const id=localStorage.getItem('library:last')
    const book=rows.find(r=>r.id===id&&r.fmt==='PDF'&&download(r))
    if(!book)return
    const page=readingPage(book)
    if(!page)return
    const link=el('a')
    link.href='./reader.html?v=10#'+book.id
    link.append(el('strong','继续阅读'),el('span',book.zh),el('small','第 '+page+' 页 ›'))
    const hide=button('×',()=>{
      strip.hidden=true
      try{localStorage.removeItem('library:last')}catch{}
    })
    hide.setAttribute('aria-label','隐藏继续阅读，保留页码')
    strip.replaceChildren(link,hide)
    strip.hidden=false
  }catch{}
}
window.addEventListener('pageshow',resume)
window.addEventListener('storage',resume)
function render(){
  state=Object.fromEntries(new URLSearchParams(location.hash.slice(1)))
  if('book' in state){
    detail(rows.find(r=>r.id===state.book))
    if(previous!==undefined)return
  }else if(dialog.open){
    dialog.close()
    lastFocus?.focus({preventScroll:true})
  }
  const key=JSON.stringify({...state,book:null})
  if(previous===key)return
  previous=key
  const {q='',field='',topic='',fmt='',list,available,sort}=state
  if($('query').value!==q)$('query').value=q
  $('available').checked=!!available
  $('sort').value=['title','author','shelf'].includes(sort)?sort:'random'
  const matches=search(rows,q).filter(r=>!available||download(r))
  const formats=unique(rows,'fmt').sort()
  $('fmt').replaceChildren(new Option('全部格式',''),...formats.map(x=>new Option(x,x)))
  $('fmt').value=fmt
  const filtered=matches.filter(r=>!fmt||r.fmt===fmt)
  categories(filtered,field,topic)
  const result=filtered.filter(r=>(!field||r.field===field)&&within(r,topic))
  $('clear').hidden=!(q||field||topic||fmt||available)
  const by=sort==='title'?'zh':sort==='author'?'author':null
  if($('sort').value==='random')result.sort((a,b)=>rank.get(a)-rank.get(b))
  if(by)result.sort((a,b)=>a[by].localeCompare(b[by],'zh')||a.id.localeCompare(b.id))
  const total=Math.ceil(result.length/24)
  const page=Math.max(1,Math.min(total,parseInt(state.page)||1))
  $('heading').textContent=topic.split(' / ').at(-1)||field||'全部馆藏'
  $('count').textContent='共 '+result.length+' 条'
  $('cards').classList.toggle('rows',!!list)
  $('grid').setAttribute('aria-pressed',!list)
  $('list').setAttribute('aria-pressed',!!list)
  $('cards').replaceChildren()
  for(const r of result.slice(24*(page-1),24*page)){
    const b=button('',()=>openBook(r))
    b.className='item'
    b.dataset.id=r.id
    const by=(r.role?r.role+' · ':'')+(r.author||'署名待核实')
    const title=r.en||r.parallel||''
    b.title=[r.zh,title,by].filter(Boolean).join('\n')
    b.append(art(r,'tray'),el('span',r.zh,'name'),el('span',title,'by original'),el('span',by,'by'),
      el('span',r.field+' · '+r.fmt+' · '+(download(r)?(['PDF','TXT'].includes(r.fmt)?'阅读 / 下载':'可下载'):'仅书目'),download(r)?'minor yes':'minor'))
    const card=el('div','','volume')
    card.append(b)
    if(download(r)){
      const quick=el('div','','quick')
      if(['PDF','TXT'].includes(r.fmt)){
        const read=el('a','阅读')
        read.href='./reader.html?v=10#'+r.id
        quick.append(read)
      }
      const save=el('a','下载')
      save.href=bookFile(r,'download')
      save.download=r.downloadName
      quick.append(button('详情',()=>openBook(r)),save)
      card.append(quick)
    }
    $('cards').append(card)
  }
  $('empty').hidden=!!result.length
  $('pages').replaceChildren()
  if(total>1){
    function step(label,n){
      const b=button(label,()=>{change({page:n});$('heading').scrollIntoView()})
      b.disabled=n<1||n>total
      return b
    }
    $('pages').append(step('上一页',page-1),el('span',page+' / '+total),step('下一页',page+1))
  }
}
$('allFields').onclick=()=>change({field:'',topic:''})
$('toggle').onclick=directory
$('close').onclick=dismiss
dialog.oncancel=e=>{e.preventDefault();dismiss()}
dialog.onclick=e=>{if(e.target===dialog)dismiss()}
$('clear').onclick=$('reset').onclick=reset
$('query').oninput=e=>change({q:e.target.value},true)
$('fmt').onchange=e=>change({fmt:e.target.value})
$('sort').onchange=e=>change({sort:e.target.value})
$('available').onchange=e=>change({available:e.target.checked?'1':''})
for(const id of ['grid','list'])$(id).onclick=()=>change({list:id==='list'?'1':'',page:state.page||''})
window.onhashchange=render
window.onkeydown=e=>{
  if(e.key==='/'&&!dialog.open&&document.activeElement!==$('query')){
    e.preventDefault()
    $('query').focus()
  }
}
// One permutation per load keeps pagination stable without reordering the category tree.
const rank=new Map()
function randomize(){
  const shuffled=rows.slice()
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    const tmp=shuffled[i]
    shuffled[i]=shuffled[j]
    shuffled[j]=tmp
  }
  rank.clear()
  shuffled.forEach((r,i)=>rank.set(r,i))

  // Prefer book covers over scanned notes, with distinct titles and files.
  const pool=shuffled.filter(cover)
  const candidates=pool.filter(r=>r.kind==='书籍与教材')
  const files=new Set(),titles=new Set()
  const fan=$('fan')
  fan.replaceChildren()
  for(const r of [...candidates,...pool]){
    if(files.has(r.sha256||r.id)||titles.has(r.zh))continue
    files.add(r.sha256||r.id)
    titles.add(r.zh)
    const img=el('img')
    img.alt=''
    img.onerror=()=>img.remove()
    img.src=r.cover
    fan.append(img)
    if(fan.childElementCount===3)break
  }
}
async function load(){
  try{
    const response=await fetch('./data/catalog.json',{cache:'no-cache'})
    if(!response.ok)throw Error()
    const data=await response.json()
    if(!Array.isArray(data)||!data.every(r=>/^b\d{6}$/.test(r.id)&&['zh','author','field','fmt'].every(k=>typeof r[k]==='string')))throw Error()
    rows=data
    $('summary').textContent=rows.length+' 条馆藏　·　'+unique(rows,'field').length+' 个主分类'
    randomize()
    resume()
    previous=undefined
    render()
  }catch{
    $('summary').replaceChildren('馆藏加载失败，请检查网络。',button('重试',load))
  }
}
load()
function directory(){
  const tree=$('tree')
  tree.replaceChildren()
  function entry(label,params){
    return button(label,()=>{
      $('directory').close()
      state={}
      change(params)
      $('browse').scrollIntoView()
    })
  }
  tree.append(entry('全部馆藏 ('+rows.length+')',{}))
  function branch(parent,items,field,topic=''){
    const group=el('details')
    const label=topic?topic.split(' / ').at(-1):field
    const prefix=topic?topic+' / ':''
    const names=unique(items,'topic').filter(t=>t.startsWith(prefix))
    const children=[...new Set(names.map(t=>t.slice(prefix.length).split(' / ')[0]))]
    const params={field,topic}
    if(!children.length){
      const leaf=el('p')
      leaf.append(entry(label+' · '+items.length,params))
      parent.append(leaf)
      return
    }
    group.append(el('summary',label+' · '+items.length),entry('浏览全部',params))
    for(const name of children.sort((a,b)=>a.localeCompare(b,'zh'))){
      const next=prefix+name
      branch(group,items.filter(r=>r.topic===next||r.topic.startsWith(next+' / ')),field,next)
    }
    parent.append(group)
  }
  for(const field of fields())branch(tree,rows.filter(r=>r.field===field),field)
  $('directory').showModal()
}

const subjects=new Map([
  ['数学','<circle cx="23" cy="23" r="17"/><path d="M6 23 33 9v28ZM6 23h34M29 11l4 7 6-3"/>'],
  ['物理学',[0,60,120].map(a=>'<ellipse cx="23" cy="23" rx="21" ry="8" transform="rotate('+a+' 23 23)"/>').join('')+'<circle cx="23" cy="23" r="2"/>'],
  ['哲学','<path d="M5 11 23 4l18 7v4H5ZM9 19h28M12 19v17m5-17v17m12-17v17m5-17v17M9 36h28M5 41h36"/>'],
  ['历史','<path d="M9 5h28M9 41h28M12 5q0 13 11 18Q12 28 12 41M34 5q0 13-11 18 11 5 11 18M14 14h18M14 40l9-7 9 7"/>'],
  ['arXiv','<path d="M9 4h19l9 9v29H9ZM27 4v10h10M15 21h16m-16 7h16m-16 7h9"/>'],
  ['群友的笔记','<path d="m6 35 2-9L30 4l7 7-22 22ZM8 26l7 7m10-24 7 7M6 41h34"/>']
])
function fields(){
  const names=unique(rows,'field')
  return [...new Set([...subjects.keys()].filter(f=>names.includes(f)).concat(names))]
}
function within(r,topic){
  return !topic||r.topic===topic||r.topic?.startsWith(topic+' / ')
}
function categories(filtered,field,topic){
  const focus=document.activeElement
  const main=$('subjects'),levels=$('levels')
  const restore=main.contains(focus)||levels.contains(focus)
  $('allFields').setAttribute('aria-pressed',!field)
  main.replaceChildren()
  levels.replaceChildren()
  for(const f of fields()){
    const b=button('',()=>change({field:f,topic:''}))
    b.dataset.field=f
    b.setAttribute('aria-pressed',field===f)
    const icon=el('span')
    icon.setAttribute('aria-hidden','true')
    icon.innerHTML='<svg viewBox="0 0 46 46">'+(subjects.get(f)||'<path d="M4 10h14l5 5h19v23H4Z"/>')+'</svg>'
    b.append(el('strong',f),el('small',filtered.filter(r=>r.field===f).length+' 条'),icon)
    main.append(b)
  }
  const trail=$('crumb')
  trail.replaceChildren()
  if(field){
    const labels=['全部馆藏',field,...(topic?topic.split(' / '):[])]
    labels.forEach((label,i)=>{
      if(i)trail.append(el('span','/'))
      trail.append(i===labels.length-1?el('strong',label):button(label,()=>change({
        field:i?field:'',topic:labels.slice(2,i+1).join(' / ')
      })))
    })
  }
  const paths=unique(rows.filter(r=>r.field===field),'topic')
  const items=filtered.filter(r=>r.field===field)
  const parts=topic?topic.split(' / '):[]
  for(let i=0;field&&i<=parts.length;i++){
    const parent=parts.slice(0,i).join(' / ')
    const prefix=parent?parent+' / ':''
    const names=new Set(paths.filter(t=>t.startsWith(prefix)).map(t=>t.slice(prefix.length).split(' / ')[0]))
    if(!names.size)break
    const nav=el('nav'),label=parts[i-1]||field
    nav.setAttribute('aria-label',label+'子分类')
    for(const name of ['',...names]){
      const path=name?prefix+name:parent
      const b=button(name||'全部'+label,()=>change({topic:path}))
      b.dataset.topic=path
      b.setAttribute('aria-pressed',name===(parts[i]||''))
      b.append(el('small',items.filter(r=>within(r,path)).length))
      nav.append(b)
    }
    levels.append(nav)
  }
  if(restore){
    const next=[...$('browse').querySelectorAll('nav button')].find(b=>
      b.dataset.field===focus.dataset.field&&b.dataset.topic===focus.dataset.topic)
    next?.focus({preventScroll:true})
  }
}
