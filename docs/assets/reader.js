const $=id=>document.getElementById(id)
const main=document.querySelector('main'),form=document.querySelector('form'),dialog=document.querySelector('dialog')
const id=location.hash.slice(1)
let row,pdf,txt,current=1,total=1,zoom=1,key,version=0
const textPages=new Map()
function note(message){
  $('notice').hidden=!message
  $('notice').textContent=message
}
function failure(error){
  const message=!navigator.onLine?'网络已断开，请检查连接。':
    error?.message==='timeout'?'连接书籍服务超时，请稍后重试。':
    error?.status===404?'书籍文件暂不可用。':
    error?.name==='InvalidPDFException'?'无法解析这份 PDF。':
    pdf&&error instanceof TypeError?'浏览器绘制书页失败，请更新浏览器或打开原件。':
    '暂时无法载入书籍，请检查网络或稍后重试。'
  note(message)
  const retry=document.createElement('button')
  retry.textContent='重新加载'
  retry.onclick=()=>location.reload()
  $('notice').append(retry)
  if(row && download(row)){
    const open=document.createElement('a')
    open.href=bookFile(row,'read')
    open.textContent='打开原件'
    $('notice').append(open)
  }
}
function remember(){
  try{localStorage.setItem(key,String(current))
    if(pdf)localStorage.setItem('library:last',row.id)}catch{}
}
function restore(){
  try{return Number(localStorage.getItem(key))||1}catch{return 1}
}
let lib,observer,mode='scroll',autoCrop=false,needle='',scrollFrame
const sheet=$('sheet')
const pages=new Map()
function setPage(n){
  current=n
  if(document.activeElement!==$('num'))$('num').value=n
  $('prev').disabled=n===1
  $('next').disabled=n===total||(mode==='pair'&&n+1===total)
  $('fit').textContent=zoom===1?'适宽':Math.round(zoom*100)+'%'
  $('minus').disabled=zoom<=.6
  $('plus').disabled=zoom>=3
  $('progress').textContent=pdf?'第 '+n+' / '+total+' 页 · '+Math.round(n*100/total)+'%':'TXT'
  $('track').hidden=!pdf
  $('track').max=total
  $('track').value=n
  if(pdf)remember()
}
function cleanup(box){
  box.job?.cancel()
  box.job=null
  box.active=false
  box.replaceChildren()
}
function highlight(layer){
  const spans=[...layer.querySelectorAll('span[role=presentation]')]
  let text=''
  const ends=spans.map(span=>{
    span.classList.remove('hit')
    text+=normalize(span.textContent)
    return text.length
  })
  if(!needle)return
  let pos=text.indexOf(needle)
  spans.forEach((span,i)=>{
    const start=ends[i-1]||0
    if(pos>=0&&start>=pos+needle.length)pos=text.indexOf(needle,start)
    if(pos>=0&&pos<ends[i])span.classList.add('hit')
  })
}
async function paint(box,refresh=false){
  if(box.active)return
  const token=box.active={refresh}
  const n=+box.dataset.page
  const page=await pdf.getPage(n)
  if(token!==box.active)return
  const margin=autoCrop?(custom[n%2]??await cropMargin(page)):0
  if(token!==box.active)return
  const scale=parseFloat(box.style.width)/(1-2*margin)/page.getViewport({scale:1}).width
  const view=page.getViewport({scale})
  const density=Math.min(devicePixelRatio||1,2,Math.sqrt(9000000/(view.width*view.height)))
  const viewport=page.getViewport({scale:scale*density})
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil(viewport.width)
  canvas.height=Math.ceil(viewport.height)
  const surface=document.createElement('div')
  surface.className='surface'
  surface.style.cssText='width:'+view.width+'px;height:'+view.height+'px;left:'+(-margin*view.width)+'px;top:0'
  box.style.height=view.height+'px'
  if(!refresh)box.append(surface)
  surface.append(canvas)
  box.job=page.render({canvasContext:canvas.getContext('2d'),viewport})
  try{await box.job.promise}catch(e){if(token!==box.active)return;throw e}
  if(token!==box.active)return
  box.job=null
  if(refresh)box.replaceChildren(surface)
  token.refresh=false
  const layer=document.createElement('div')
  layer.className='textLayer'
  layer.style.setProperty('--total-scale-factor',scale+'')
  surface.append(layer)
  try{
    const text=new lib.TextLayer({textContentSource:page.streamTextContent(),container:layer,viewport:view})
    await text.render()
    highlight(layer)
    if(!refresh&&needle&&n===current)layer.querySelector('.hit')?.scrollIntoView({block:'center'})
  }catch{layer.remove()}
}
function visiblePage(){
  if(mode!=='scroll'||!sheet.children.length)return
  const y=main.getBoundingClientRect().top+main.clientHeight*.35
  let lo=0,hi=sheet.children.length-1
  while(lo<hi){
    const mid=(lo+hi)>>1
    if(sheet.children[mid].getBoundingClientRect().bottom<y)lo=mid+1
    else hi=mid
  }
  if(current!==lo+1)setPage(lo+1)
}
main.onscroll=()=>{
  cancelAnimationFrame(scrollFrame)
  scrollFrame=requestAnimationFrame(visiblePage)
}
function pageWidth(){
  const gap=mode==='pair'?12:0
  return Math.floor(Math.min(zoom*(mode==='pair'?640:940),zoom*(main.clientWidth-2*parseFloat(getComputedStyle(main).paddingLeft)-gap)/(mode==='pair'?2:1)))
}
async function render(n){
  const stamp=++version
  observer?.disconnect()
  for(const box of pages.values())if(box.active)cleanup(box)
  pages.clear()
  n=Math.min(total,Math.max(1,Math.floor(Number(n)||1)))
  const width=pageWidth()
  sheet.className=mode
  sheet.replaceChildren()
  if(!pdf){
    const article=document.createElement('article')
    article.style.width=width+'px'
    article.style.fontSize=18*zoom+'px'
    article.textContent=txt
    sheet.append(article)
  }else{
    const sample=(await pdf.getPage(n)).getViewport({scale:1})
    if(stamp!==version)return
    if(mode==='scroll')observer=new IntersectionObserver(entries=>{
      for(const e of entries){
        if(stamp!==version)return
        if(e.isIntersecting)paint(e.target).catch(failure)
        else if(e.target.active)cleanup(e.target)
      }
    },{root:main,rootMargin:'500px 0px'})
    const fragment=document.createDocumentFragment()
    const last=mode==='scroll'?total:Math.min(total,n+(mode==='pair'?1:0))
    for(let i=mode==='scroll'?1:n;i<=last;i++){
      const box=document.createElement('div')
      box.className='leaf'
      box.dataset.page=i
      box.setAttribute('aria-label','第 '+i+' 页')
      box.style.cssText='width:'+width+'px;height:'+width*sample.height/sample.width+'px'
      pages.set(i,box)
      fragment.append(box)
      if(mode==='scroll')observer.observe(box)
    }
    sheet.append(fragment)
    main.scrollTo(0,pages.get(n).offsetTop-sheet.offsetTop)
    await Promise.all([paint(pages.get(n)),mode==='pair'&&n<total&&paint(pages.get(n+1))])
  }
  if(stamp!==version)return
  note('')
  setPage(n)
}
function go(n){
  n=Math.max(1,Math.min(total,Math.floor(+n||1)))
  if(mode==='scroll'&&pages.has(n)){
    const box=pages.get(n)
    main.scrollTo(0,box.offsetTop-sheet.offsetTop)
    setPage(n)
    paint(box).catch(failure)
    if(needle)box.querySelector('.hit')?.scrollIntoView({block:'center'})
  }else render(n).catch(failure)
}
function turn(step){
  if(step>0&&$('next').disabled)return
  go(current+step*(mode==='pair'?2:1))
}
let redrawTimer,hintTimer
function hint(text,delay=750){
  clearTimeout(hintTimer)
  $('hint').textContent=text
  $('hint').hidden=false
  hintTimer=setTimeout(()=>$('hint').hidden=true,delay)
}
// Scale the existing pages immediately, then replace visible canvases at full resolution.
function resizePages(pointer){
  if(!pdf){render(current).catch(failure);return}
  const view=main.getBoundingClientRect()
  const left=pointer?.clientX??view.left+main.clientWidth/2
  const top=pointer?.clientY??view.top+main.clientHeight/2
  const target=document.elementFromPoint(left,top)?.closest('.leaf')||pages.get(current)
  if(!target)return
  const before=target.getBoundingClientRect()
  const width=pageWidth()
  if(width===before.width)return
  for(const box of pages.values()){
    // A pending replacement was painted for the previous zoom level.
    if(box.active?.refresh){
      box.job?.cancel()
      box.job=null
      box.active={}
    }
    const ratio=width/parseFloat(box.style.width)
    box.style.height=parseFloat(box.style.height)*ratio+'px'
    box.style.width=width+'px'
    const surface=box.firstElementChild
    if(surface){
      const original=parseFloat(surface.style.width)+2*parseFloat(surface.style.left)
      surface.style.transformOrigin='50% 0'
      surface.style.transform='translateX('+((width-original)/2)+'px) scale('+(width/original)+')'
    }
  }
  const after=target.getBoundingClientRect()
  main.scrollBy(after.left+(left-before.left)*after.width/before.width-left,
                after.top+(top-before.top)*after.height/before.height-top)
  clearTimeout(redrawTimer)
  redrawTimer=setTimeout(()=>{
    for(const box of pages.values()){
      if(!box.firstElementChild?.style.transform)continue
      box.job?.cancel()
      box.active=false
      paint(box,true).catch(failure)
    }
  },130)
}
function size(step,pointer){
  const next=step?Math.max(.6,Math.min(3,Math.round((zoom+step)*100)/100)):1
  if(next!==zoom){
    zoom=next
    resizePages(pointer)
    setPage(current)
  }
  if(pointer||document.fullscreenElement)hint($('fit').textContent)
}
async function openFile(url){
  if(row.fmt==='PDF'){
    lib=await import('./pdfjs/pdf.min.mjs?v=12')
    lib.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.min.mjs?v=12',import.meta.url).href
    const task=lib.getDocument({cMapUrl:new URL('./pdfjs/cmaps/',import.meta.url).href,cMapPacked:true,
      url:new URL(url,location.href).href,rangeChunkSize:262144,disableStream:true,disableAutoFetch:true,isEvalSupported:false,useWasm:false})
    let timer
    try{
      pdf=await Promise.race([task.promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),60000)})])
    }catch(e){task.destroy().catch(()=>{});throw e}
    finally{clearTimeout(timer)}
    total=pdf.numPages
  }else{
    const r=await fetch(url,{signal:AbortSignal.timeout(60000)})
    if(!r.ok)throw Error('TXT')
    txt=await r.text()
  }
}
async function init(){
  const response=await fetch('./data/catalog.json',{cache:'no-cache'})
  const rows=await response.json()
  row=rows.find(book=>book.id===id)
  if(!row||!download(row)||!['PDF','TXT'].includes(row.fmt)){
    note('这本书暂时没有在线阅读版本。请返回藏书室查看其他书目。')
    return
  }
  key='reading:'+row.sha256
  document.title=row.zh+' · 藏书室'
  $('title').textContent=row.zh
  $('back').href='./#book='+row.id
  if(document.referrer.startsWith(new URL('./',location.href).href)&&history.length>1){
    $('back').onclick=e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();history.back()}}
  }
  const url=bookFile(row,'read')
  const backup=bookFile(row,'read',true)
  let fallback=false
  note('正在连接书籍服务…')
  try{
    await openFile(url)
  }catch(error){
    if(url===backup||!navigator.onLine||error?.status===404||error?.name==='InvalidPDFException')throw error
    fallback=true
    note('主线路暂时不可用，正在连接备用线路…')
    await openFile(backup)
  }
  note('正在排版…')
  $('source').textContent=url.startsWith('https:')?(fallback?'云端阅读 · R2 备用':'云端阅读 · R2'):'本站阅读'
  $('save').hidden=false
  $('save').href=bookFile(row,'download',fallback)
  $('save').download=row.downloadName
  $('pages').hidden=!pdf
  $('index').hidden=!pdf
  $('pdfTools').hidden=!pdf
  $('num').max=total
  $('total').textContent=total
  $('full').hidden=!document.fullscreenEnabled
  document.querySelector('nav').hidden=false
  document.querySelector('nav').inert=true
  if(pdf){
    try{
      const saved=JSON.parse(localStorage.getItem('trim:'+key)||'null')
      if(Array.isArray(saved)&&saved.length===2&&saved.every(v=>v===null||Number.isFinite(v)&&v>=0&&v<=.22))custom=saved
      autoCrop=localStorage.getItem('crop:'+key)==='1'
      const layout=localStorage.getItem('layout:v9:'+key)
      if(['single','scroll','pair'].includes(layout))mode=layout
    }catch{}
    cropLabel()
    $('layout').value=mode
  }
  await render(restore())
  document.querySelector('nav').inert=false
  let resize
  window.onresize=()=>{clearTimeout(resize);resize=setTimeout(()=>resizePages(),180)}
  $('prev').onclick=()=>turn(-1)
  $('next').onclick=()=>turn(1)
  $('num').onchange=()=>go($('num').value)
  $('num').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
  window.addEventListener('wheel',e=>{
    if(!(e.ctrlKey||e.metaKey))return
    e.preventDefault()
    if(!e.deltaY)return
    const delta=e.deltaMode?Math.sign(e.deltaY)*100:e.deltaY
    size(-Math.sign(delta)*Math.min(.2,Math.max(.01,Math.abs(delta)/1000)),
         main.contains(e.target)?e:undefined)
  },{passive:false})
  $('fit').onclick=()=>size(0)
  $('minus').onclick=()=>size(-.2)
  $('plus').onclick=()=>size(.2)
  window.addEventListener('keydown',e=>{
    if(dialog.open||e.target.tagName==='INPUT')return
    if(e.key==='ArrowLeft'&&current>1)turn(-1)
    if(e.key==='ArrowRight'&&current<total)turn(1)
  })
  let start
  main.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null}
  main.ontouchend=e=>{
    if(!start||zoom>1||!pdf)return
    const dx=e.changedTouches[0].clientX-start.clientX
    const dy=e.changedTouches[0].clientY-start.clientY
    if(Math.abs(dx)>65&&Math.abs(dx)>2*Math.abs(dy))turn(dx<0?1:-1)
  }
}
$('dark').onclick=()=>{
  const night=document.body.classList.toggle('night')
  document.body.dataset.tint=''
  try{localStorage.removeItem('library:tint');localStorage.setItem('library:night',night?'1':'0')}catch{}
  $('dark').textContent=night?'日间':'夜间'
  $('dark').setAttribute('aria-pressed',night)
}
try{if((localStorage.getItem('library:night')??(document.documentElement.dataset.theme==='dark'?'1':'0'))==='1')$('dark').click()}catch{}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
const controls=$('controls')
let hideTimer
function showTools(show){
  clearTimeout(hideTimer)
  hideTimer=null
  controls.classList.toggle('shown',show)
}
document.onfullscreenchange=()=>{
  const full=!!document.fullscreenElement
  $('full').textContent=full?'退出全屏':'全屏'
  showTools(false)
  if(full){
    main.focus({preventScroll:true})
    hint('移至顶部或轻触书页显示工具栏 · F 退出',2200)
  }else $('hint').hidden=true
}
document.addEventListener('pointermove',e=>{
  if(!document.fullscreenElement||e.pointerType==='touch')return
  if(e.clientY<=12||controls.contains(e.target))showTools(true)
  else if(controls.classList.contains('shown')&&!hideTimer){
    hideTimer=setTimeout(()=>showTools(false),350)
  }
})
main.addEventListener('click',e=>{
  if(document.fullscreenElement&&e.pointerType==='touch'&&getSelection().isCollapsed)
    showTools(!controls.classList.contains('shown'))
})
$('find').onclick=()=>{if(form.hidden){form.hidden=false;$('term').focus()}else $('cancel').click()}
$('cancel').onclick=()=>{form.hidden=true;needle='';document.querySelectorAll('.textLayer').forEach(highlight);searchRun++;$('matches').textContent=''}
async function pageText(n){
  if(!pdf)return txt
  if(!textPages.has(n)){
    if(textPages.size>=100)textPages.delete(textPages.keys().next().value)
    const content=await (await pdf.getPage(n)).getTextContent()
    textPages.set(n,content.items.map(item=>item.str).join(''))
  }
  return textPages.get(n)
}
let lastTerm='',searchRun=0
form.onsubmit=async e=>{
  e.preventDefault()
  let hasText=false
  needle=normalize($('term').value)
  document.querySelectorAll('.textLayer').forEach(highlight)
  if(!needle)return
  const offset=lastTerm===needle?1:0
  lastTerm=needle
  const run=++searchRun,from=current
  $('matches').textContent='正在查找…'
  try{
    for(let i=0;i<total;i++){
      const n=(from-1+i+offset)%total+1
      const text=normalize(await pageText(n))
      if(run!==searchRun)return
      if(text)hasText=true
      if(i%5===0)$('matches').textContent='已查找 '+(i+1)+' / '+total+' 页'
      if(text.includes(needle)){
        $('matches').textContent='第 '+n+' 页匹配'
        go(n)
        return
      }
    }
    $('matches').textContent=hasText?'没有找到匹配内容':'未检测到文字层，可能是扫描件'
  }catch{if(run===searchRun)$('matches').textContent='查找失败，请重试'}
}
function entry(parent,label,action){
  const b=document.createElement('button')
  b.textContent=label
  b.onclick=action
  parent.append(b)
  return b
}
function pageList(list){
  list.replaceChildren()
  $('indexTitle').textContent='按页浏览'
  for(let start=1;start<=total;start+=40){
    const end=Math.min(total,start+39)
    const group=document.createElement('details')
    const label=document.createElement('summary')
    label.textContent='第 '+start+' – '+end+' 页'
    group.append(label)
    group.ontoggle=()=>{
      if(!group.open||group.childElementCount>1)return
      for(let n=start;n<=end;n++){
        const b=entry(group,'第 '+n+' 页',()=>{dialog.close();go(n)})
        if(total<=20)pageText(n).then(text=>{
          const snippet=text.replace(/\s+/g,' ').trim().slice(0,22)
          if(snippet)b.textContent+='　'+snippet
        }).catch(()=>{})
        if(n===current)b.setAttribute('aria-current','page')
      }
    }
    list.append(group)
    group.open=start<=current&&current<=end
    if(group.open)requestAnimationFrame(()=>label.scrollIntoView({block:'nearest'}))
  }
}
function chapters(parent,items){
  for(const item of items){
    const group=document.createElement('div')
    parent.append(group)
    if(item.dest){
      entry(group,item.title,async()=>{
        try{
          const dest=typeof item.dest==='string'?await pdf.getDestination(item.dest):item.dest
          const page=Number.isInteger(dest[0])?dest[0]:await pdf.getPageIndex(dest[0])
          if(page<0||page>=total)throw Error()
          if(dialog.open){dialog.close();go(page+1)}
        }catch{$('indexTitle').textContent='章节定位失败，请按页浏览'}
      })
    }else{
      const label=document.createElement('strong')
      label.textContent=item.title
      group.append(label)
    }
    if(item.items?.length)chapters(group,item.items)
  }
}
const list=dialog.querySelector('section')
let thumbs,tabRun=0
function panel(title){
  ++tabRun
  thumbs?.disconnect()
  list.replaceChildren()
  $('indexTitle').textContent=title
  if(!dialog.open){
    if(innerWidth<900)dialog.showModal()
    else {dialog.show();sizeLayout()}
  }
  dialog.scrollTop=0
}
$('index').onclick=async()=>{
  panel('章节目录')
  const run=tabRun
  entry(list,'按页浏览 · 共 '+total+' 页',()=>{++tabRun;pageList(list)})
  const outline=await pdf.getOutline().catch(()=>null)
  if(run!==tabRun||!dialog.open)return
  if(outline?.length)chapters(list,outline)
  else pageList(list)
}
$('outline').onclick=()=>$('index').click()
$('thumbs').onclick=()=>{
  panel('页面缩略图')
  const run=tabRun
  thumbs=new IntersectionObserver(async entries=>{
    for(const e of entries){
      const b=e.target
      if(!e.isIntersecting){b.querySelector('canvas')?.remove();continue}
      const page=await pdf.getPage(+b.dataset.n)
      if(tabRun!==run||!dialog.open)return
      const viewport=page.getViewport({scale:160/page.getViewport({scale:1}).width})
      const canvas=document.createElement('canvas')
      canvas.width=viewport.width
      canvas.height=viewport.height
      b.prepend(canvas)
      await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise
    }
  },{root:dialog})
  for(let n=1;n<=total;n++){
    const b=entry(list,'第 '+n+' 页',()=>{dialog.close();go(n)})
    b.className='thumb'
    b.dataset.n=n
    if(n===current)b.setAttribute('aria-current','page')
    thumbs.observe(b)
  }
  list.querySelector('[aria-current]')?.scrollIntoView({block:'center'})
}
function sizeLayout(){
  if(innerWidth>=900&&pdf)render(current).catch(failure)
}
dialog.onclose=()=>{thumbs?.disconnect();++tabRun;sizeLayout()}
function marks(){
  try{return JSON.parse(localStorage.getItem('notes:'+key)||'[]')}catch{return []}
}
function saveMarks(data){
  try{localStorage.setItem('notes:'+key,JSON.stringify(data));return true}
  catch{alert('浏览器无法保存批注，请检查本地存储空间。');return false}
}
function bookmark(){
  const selection=window.getSelection()
  const parent=selection.anchorNode?.parentElement
  const leaf=parent?.closest('.leaf')
  const quote=leaf?selection.toString().slice(0,300):''
  const page=leaf?Number(leaf.dataset.page):current
  const text=prompt('第 '+page+' 页 · 输入批注，留空只加书签',quote)
  if(text===null)return
  if(saveMarks([...marks(),{page,text,quote}]))$('notes').click()
}
$('mark').onmousedown=e=>e.preventDefault()
$('mark').onclick=bookmark
$('notes').onclick=()=>{
  panel('书签与批注')
  const data=marks()
  entry(list,'＋ 添加本页书签',bookmark)
  data.forEach((m,i)=>{
    const line=document.createElement('div')
    line.className='annotation'
    const color=document.createElement('button')
    const colors=['#818285','#cf7c30','#328a72','#536ec6']
    color.title='切换书签颜色'
    color.setAttribute('aria-label',color.title)
    color.style.background=colors[m.color||0]
    color.onclick=()=>{
      m.color=((m.color||0)+1)%colors.length
      if(saveMarks(data))color.style.background=colors[m.color]
    }
    line.append(color)
    list.append(line)
    entry(line,'第 '+m.page+' 页　'+m.text+(m.quote&&m.quote!==m.text?'「'+m.quote+'」':''),()=>{dialog.close();go(m.page)})
    entry(line,'删除',()=>{
      if(confirm('删除这条书签和批注？')&&saveMarks(data.filter((_,j)=>j!==i)))$('notes').click()
    })
  })
  if(data.length)for(const format of ['Markdown','JSON'])entry(list,'导出 '+format,()=>{
    const body=data.map(m=>'## 第 '+m.page+' 页\n\n'+(m.quote&&m.quote!==m.text?'> '+m.quote+'\n\n':'')+m.text).join('\n\n')
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([format==='JSON'?JSON.stringify({book:id,notes:data},null,2):'# '+row.zh+'\n\n'+body],{type:'text/plain'}))
    a.download=id+'-notes.'+(format==='JSON'?'json':'md')
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  })
}
$('layout').onchange=()=>{
  mode=$('layout').value
  try{localStorage.setItem('layout:v9:'+key,mode)}catch{}
  render(current).catch(failure)
}
const margins=new Map()
let custom=[null,null]
async function cropMargin(page){
  const n=page.pageNumber
  if(margins.has(n))return margins.get(n)
  const view=page.getViewport({scale:420/page.getViewport({scale:1}).width})
  const c=document.createElement('canvas')
  c.width=view.width
  c.height=view.height
  const ctx=c.getContext('2d')
  await page.render({canvasContext:ctx,viewport:view}).promise
  const {data}=ctx.getImageData(0,0,c.width,c.height)
  let edge=.18
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
    const k=4*(y*c.width+x)
    if(data[k]+data[k+1]+data[k+2]<670)edge=Math.min(edge,x/c.width,1-x/c.width)
  }
  const margin=Math.max(0,edge-.02)
  margins.set(n,margin)
  return margin
}
function cropLabel(){
  $('crop').textContent=autoCrop?'恢复白边':'裁白边'
  $('crop').setAttribute('aria-pressed',autoCrop)
}
$('crop').onclick=()=>{
  autoCrop=!autoCrop
  cropLabel()
  try{localStorage.setItem('crop:'+key,autoCrop?'1':'0')}catch{}
  render(current).catch(failure)
}
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return
  if(e.key==='Escape'){dialog.close();$('cancel').click();return}
  if(dialog.open||!pdf||document.querySelector('nav').inert)return
  const command={f:'full',d:'dark',b:'mark',t:'index','+':'plus','=':'plus','-':'minus','0':'fit'}[e.key.toLowerCase()]
  if(command){e.preventDefault();$(command).click()}
  if(e.key.toLowerCase()==='g'){$('num').focus();$('num').select()}
  if(e.code==='Space'&&e.target.tagName!=='BUTTON'){
    e.preventDefault()
    main.scrollBy(0,main.clientHeight*(e.shiftKey?-.85:.85))
  }
})
$('close').onclick=()=>dialog.close()
init().catch(failure)
window.addEventListener('hashchange',()=>location.reload())

$('help').onclick=()=>{
  panel('阅读快捷键')
  for(const line of ['← / →　上一页、下一页','空格 / Shift + 空格　上下滚动','+ / −　放大、缩小','Ctrl / ⌘ + 滚轮　缩放文档','0　恢复适宽','G　跳转页码','B　加书签或为选中文字批注','T　章节目录','D　切换夜间模式','F　切换全屏，移至顶部或轻触书页显示工具栏','Esc　退出工具面板']){
    const p=document.createElement('p')
    p.textContent=line
    list.append(p)
  }
}

try{document.body.dataset.tint=localStorage.getItem('library:tint')||''}catch{}
$('options').onclick=()=>{
  panel('阅读设置')
  for(const [label,value] of [['原色',''],['纸张','paper'],['护眼','sage'],['夜间','night']]){
    const button=entry(list,label,()=>{
      if(document.body.classList.contains('night')!==(value==='night'))$('dark').click()
      document.body.dataset.tint=value
      try{localStorage.setItem('library:tint',value)}catch{}
      dialog.close()
    })
    if((document.body.classList.contains('night')?'night':document.body.dataset.tint)===value)
      button.setAttribute('aria-current','true')
  }
  if(!pdf)return
  const hint=document.createElement('p')
  hint.textContent='左右等宽裁边 · 空白时自动检测。仅改变显示，随本书保存。'
  list.append(hint)
  const inputs=['偶数页','奇数页'].map((name,i)=>{
    const label=document.createElement('label')
    label.textContent=name
    const input=document.createElement('input')
    Object.assign(input,{type:'number',min:'0',max:'22',placeholder:'自动',value:custom[i]==null?'':Math.round(custom[i]*100)})
    label.append(input,' %')
    list.append(label)
    return input
  })
  entry(list,'应用裁边',()=>{
    if(!inputs.every(input=>input.reportValidity()))return
    custom=inputs.map(input=>input.value===''?null:input.valueAsNumber/100)
    try{localStorage.setItem('trim:'+key,JSON.stringify(custom))}catch{}
    dialog.close()
    autoCrop=false
    $('crop').click()
  })
  entry(list,'快捷键说明',()=>$('help').click())
}
