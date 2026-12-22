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
  box.style.background=['#e6ebe4','#f1e8dd','#e3e9ec','#ece6dd','#e5ebe7'][Number(r.id.slice(1))%5]
  const fallback=()=>box.replaceChildren(el('span',r.zh,'synthetic'))
  if(!cover(r)) fallback()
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
    $('detailEn').textContent=r.en
    $('detailKind').textContent=r.kind+' / '+r.field
    for(const [key,v] of [['作者',r.author],['子分类',r.topic],['编号',r.identifier||r.id],['格式',r.fmt]])
      if(v)$('facts').append(el('dt',key),el('dd',v))
    if(/^https:\/\/arxiv\.org\/abs\/\d{4}\.\d{4,5}(v\d+)?$/.test(r.sourceUrl)){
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
        const read=el('a','在线阅读','read')
        read.href='./reader.html#'+r.id
        actions.append(read)
      }
      actions.append(a)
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
  const {q='',kind='',list,available,sort}=state
  if($('query').value!==q)$('query').value=q
  $('available').checked=!!available
  $('sort').value=['title','author'].includes(sort)?sort:'shelf'
  const matches=search(rows,q).filter(r=>!available||download(r))
  $('kinds').replaceChildren()
  for(const k of ['',...unique(rows,'kind')]){
    const b=button(k||'全部馆藏',()=>change({kind:k,field:'',topic:'',fmt:''}))
    b.append(el('span',matches.filter(r=>!k||r.kind===k).length))
    b.setAttribute('aria-pressed',k===kind)
    $('kinds').append(b)
  }
  let pool=rows.filter(r=>!kind||r.kind===kind)
  for(const [id,label] of [['field','分类'],['topic','子分类'],['fmt','格式']]){
    const values=unique(pool,id).sort((a,b)=>a.localeCompare(b,'zh'))
    if(id==='topic'){
      const prefixes=values.flatMap(t=>t.split(' / ').map((_,i,a)=>a.slice(0,i+1).join(' / ')))
      values.splice(0,values.length,...new Set(prefixes))
    }
    $(id).replaceChildren(new Option('全部'+label,''),...values.map(x=>new Option(x,x)))
    $(id).disabled=!values.length
    if(state[id]){
      $(id).value=state[id]
      pool=pool.filter(r=>r[id]===state[id]||(id==='topic'&&r.topic.startsWith(state[id]+' / ')))
    }
  }
  const allowed=new Set(pool)
  const result=matches.filter(r=>allowed.has(r))
  const by=sort==='title'?'zh':sort==='author'?'author':null
  if(by)result.sort((a,b)=>a[by].localeCompare(b[by],'zh')||a.id.localeCompare(b.id))
  const total=Math.ceil(result.length/24)
  const page=Math.max(1,Math.min(total,parseInt(state.page)||1))
  $('heading').textContent=state.topic?.split(' / ').at(-1)||state.field||kind||'全部馆藏'
  $('count').textContent='共 '+result.length+' 条'
  $('cards').classList.toggle('rows',!!list)
  $('grid').setAttribute('aria-pressed',!list)
  $('list').setAttribute('aria-pressed',!!list)
  $('cards').replaceChildren()
  for(const r of result.slice(24*(page-1),24*page)){
    const b=button('',()=>openBook(r))
    b.className='item'
    b.append(art(r,'tray'),el('span',r.zh,'name'),el('span',r.author||r.en,'by'),
      el('span',r.field+' · '+r.fmt+' · '+(download(r)?(['PDF','TXT'].includes(r.fmt)?'阅读 / 下载':'可下载'):'仅书目'),download(r)?'minor yes':'minor'))
    $('cards').append(b)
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
function filters(show){
  $('filters').classList.toggle('show',show)
  $('mobile').setAttribute('aria-expanded',show)
  $('mobile').textContent=show?'收起':'筛选'
}
$('mobile').onclick=()=>filters(!$('filters').classList.contains('show'))
$('toggle').onclick=directory
$('close').onclick=dismiss
dialog.oncancel=e=>{e.preventDefault();dismiss()}
dialog.onclick=e=>{if(e.target===dialog)dismiss()}
$('clear').onclick=$('reset').onclick=reset
$('query').oninput=e=>change({q:e.target.value},true)
$('field').onchange=e=>change({field:e.target.value,topic:'',fmt:''})
$('topic').onchange=e=>change({topic:e.target.value,fmt:''})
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
async function load(){
  try{
    const response=await fetch('./data/catalog.json',{cache:'no-cache'})
    if(!response.ok)throw Error()
    const data=await response.json()
    if(!Array.isArray(data)||!data.every(r=>/^b\d{6}$/.test(r.id)&&['zh','author','field','kind','fmt'].every(k=>typeof r[k]==='string')))throw Error()
    rows=data
    $('summary').textContent=rows.length+' 条馆藏　·　'+unique(rows,'kind').length+' 类资料　·　'+unique(rows,'field').length+' 个主分类'
    const featured=['b100185','b100336','b100281'].map(id=>rows.find(r=>r.id===id))
    for(const r of [...new Set([...featured,...rows])].filter(r=>r&&cover(r)).slice(0,3)){
      const img=el('img')
      img.alt=''
      img.onerror=()=>img.remove()
      img.src=r.cover
      $('fan').append(img)
    }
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
      $('heading').scrollIntoView()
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
  for(const field of unique(rows,'field'))branch(tree,rows.filter(r=>r.field===field),field)
  $('directory').showModal()
}
