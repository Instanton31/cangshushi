const $=id=>document.getElementById(id)
const main=document.querySelector('main'),form=document.querySelector('form'),dialog=document.querySelector('dialog')
const id=location.hash.slice(1)
let row,pdf,txt,current=1,total=1,zoom=1,key,version=0,job,offline=false
const textPages=new Map()
function note(message){
  $('notice').hidden=!message
  $('notice').textContent=message
}
function failure(){
  note('暂时无法打开这本书。')
  const retry=document.createElement('button')
  retry.textContent='重新加载'
  retry.onclick=()=>location.reload()
  $('notice').append(retry)
  if(row && download(row)){
    const open=document.createElement('a')
    open.href=row.downloadUrl
    open.textContent='打开原件'
    $('notice').append(open)
  }
}
function remember(){
  try{localStorage.setItem(key,String(current))}catch{}
}
function restore(){
  try{return Number(localStorage.getItem(key))||1}catch{return 1}
}
function fitWidth(){
  return Math.max(200,Math.min(820,main.clientWidth-parseFloat(getComputedStyle(main).paddingLeft)*2))
}
async function render(n){
  const stamp=++version
  job?.cancel()
  n=Math.min(total,Math.max(1,Math.floor(Number(n)||1)))
  const width=fitWidth()
  let sheet
  if(pdf){
    const page=await pdf.getPage(n)
    if(stamp!==version)return
    const original=page.getViewport({scale:1})
    const scale=width*zoom/original.width
    const density=Math.min(window.devicePixelRatio||1,2,Math.sqrt(12000000/(original.width*original.height))/scale)
    const viewport=page.getViewport({scale:scale*density})
    sheet=document.createElement('canvas')
    sheet.width=Math.ceil(viewport.width)
    sheet.height=Math.ceil(viewport.height)
    sheet.style.width=Math.round(width*zoom)+'px'
    sheet.setAttribute('aria-label','第 '+n+' 页')
    job=page.render({canvasContext:sheet.getContext('2d'),viewport})
    try{await job.promise}catch(e){if(stamp!==version)return;throw e}
    if(stamp!==version)return
    job=null
  }else{
    sheet=document.createElement('article')
    sheet.style.width=width+'px'
    sheet.style.fontSize=18*zoom+'px'
    sheet.textContent=txt
  }
  $('sheet').replaceChildren(sheet)
  note('')
  current=n
  $('num').value=n
  $('prev').disabled=n===1
  $('next').disabled=n===total
  $('fit').textContent=zoom===1?'适宽':Math.round(zoom*100)+'%'
  $('minus').disabled=zoom<=.6
  $('plus').disabled=zoom>=3
  $('progress').textContent=pdf?'第 '+n+' / '+total+' 页 · '+Math.round(n*100/total)+'%':'TXT · 试读'
  main.scrollTo(0,0)
  remember()
}
function go(n){render(n).catch(failure)}
function size(step){
  zoom=step?Math.max(.6,Math.min(3,Math.round((zoom+step)*10)/10)):1
  go(current)
}
async function openFile(url){
  if(row.fmt==='PDF'){
    const lib=await import('./pdfjs/pdf.min.mjs')
    lib.GlobalWorkerOptions.workerSrc=new URL('./pdfjs/pdf.worker.min.mjs',import.meta.url).href
    const task=lib.getDocument({url:new URL(url,location.href).href,disableStream:true,disableAutoFetch:true,isEvalSupported:false,useWasm:false})
    let timer
    try{
      pdf=await Promise.race([task.promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),10000)})])
    }catch(e){task.destroy().catch(()=>{});throw e}
    finally{clearTimeout(timer)}
    total=pdf.numPages
  }else{
    const r=await fetch(url,{signal:AbortSignal.timeout(10000)})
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
  try{await openFile(url)}
  catch(err){
    if(url===row.downloadUrl)throw err
    offline=true
    await openFile(row.downloadUrl)
  }
  $('source').textContent=offline?'云端连接失败 · 备用样本':url===row.downloadUrl?'本站样本':'云端阅读 · R2'
  $('save').hidden=false
  $('save').href=offline?row.downloadUrl:bookFile(row,'download')
  $('save').download=row.downloadName
  $('pages').hidden=!pdf
  $('index').hidden=!pdf
  $('num').max=total
  $('total').textContent=total
  $('full').hidden=!document.fullscreenEnabled
  document.querySelector('nav').hidden=false
  await render(restore())
  let resize
  window.onresize=()=>{clearTimeout(resize);resize=setTimeout(()=>go(current),180)}
  $('prev').onclick=()=>go(current-1)
  $('next').onclick=()=>go(current+1)
  $('num').onchange=()=>go($('num').value)
  $('num').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
  $('fit').onclick=()=>size(0)
  $('minus').onclick=()=>size(-.2)
  $('plus').onclick=()=>size(.2)
  window.addEventListener('keydown',e=>{
    if(dialog.open||e.target.tagName==='INPUT')return
    if(e.key==='ArrowLeft'&&current>1)go(current-1)
    if(e.key==='ArrowRight'&&current<total)go(current+1)
  })
  let start
  main.ontouchstart=e=>{start=e.touches.length===1?e.touches[0]:null}
  main.ontouchend=e=>{
    if(!start||zoom>1||!pdf)return
    const dx=e.changedTouches[0].clientX-start.clientX
    const dy=e.changedTouches[0].clientY-start.clientY
    if(Math.abs(dx)>65&&Math.abs(dx)>2*Math.abs(dy))go(current+(dx<0?1:-1))
  }
}
$('dark').onclick=()=>{
  const night=document.body.classList.toggle('night')
  $('dark').textContent=night?'日间':'夜间'
  $('dark').setAttribute('aria-pressed',night)
}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
document.onfullscreenchange=()=>{$('full').textContent=document.fullscreenElement?'退出全屏':'全屏'}
$('find').onclick=()=>{form.hidden=!form.hidden;if(!form.hidden)$('term').focus()}
$('cancel').onclick=()=>{form.hidden=true}
async function pageText(n){
  if(!pdf)return txt
  if(!textPages.has(n)){
    const content=await (await pdf.getPage(n)).getTextContent()
    textPages.set(n,content.items.map(item=>item.str).join(''))
  }
  return textPages.get(n)
}
let lastTerm='',searchRun=0
form.onsubmit=async e=>{
  e.preventDefault()
  const needle=normalize($('term').value)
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
      if(text.includes(needle)){
        $('matches').textContent='第 '+n+' 页匹配'
        go(n)
        return
      }
    }
    $('matches').textContent='未找到可检索的文字'
  }catch{$('matches').textContent='查找失败，请重试'}
}
$('index').onclick=async()=>{
  const list=dialog.querySelector('section')
  list.replaceChildren()
  dialog.showModal()
  for(let n=1;n<=total;n++){
    const b=document.createElement('button')
    b.textContent='第 '+n+' 页'
    if(total<=20){
      const text=await pageText(n)
      b.textContent+='　'+(text.replace(/\s/g,'').replace(/^藏书室\/.*?0\d/,'').slice(0,18)||(n===1?'封面':'图页'))
    }
    b.onclick=()=>{dialog.close();go(n)}
    list.append(b)
  }
}
$('close').onclick=()=>dialog.close()
init().catch(failure)
window.addEventListener('hashchange',()=>location.reload())
