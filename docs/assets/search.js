'use strict'
function normalize(s) {
  return s.normalize('NFKD').toLowerCase().replace(/[\p{M}\p{P}\s]/gu,'')
}
function search(rows,q) {
  const terms=q.trim().split(/\s+/).map(normalize)
  return rows.filter(r=>{
    const index=['zh','en','parallel','author','translator','credit','field','topic','fmt','identifier','id']
      .map(k=>normalize(r[k]||'')).join('|')
    return terms.every(t=>index.includes(t))
  })
}
const cloudOrigin='https://books.instanton31.online'
const backupOrigin='https://cangshushi-api.cangshushi.workers.dev'
function download(r){
  const valid=/^b\d{6}$/.test(r.id)&&/^(PDF|TXT|MD|TEX|HTML|ZIP|DOCX|EPUB|DJVU)$/.test(r.fmt)&&
    /^[a-f0-9]{64}$/.test(r.sha256)&&Number.isSafeInteger(r.bytes)&&r.bytes>0
  if(!valid)return false
  if([cloudOrigin,backupOrigin].some(origin=>r.downloadUrl===origin+'/download/'+r.id))return /^b1\d{5}$/.test(r.id)
  return ['PDF','TXT','EPUB'].includes(r.fmt)&&r.downloadUrl==='files/'+r.id+'-'+r.sha256.slice(0,12)+'.'+r.fmt.toLowerCase()
}
function bookFile(r,mode,backup=false){
  if(!download(r)||!['read','download'].includes(mode))throw Error('无效的文件请求')
  return r.downloadUrl.startsWith('files/')?r.downloadUrl:(backup?backupOrigin:cloudOrigin)+'/'+mode+'/'+r.id
}
if(typeof module!=='undefined')module.exports={search,download,bookFile}

if(typeof document!=='undefined'){
  const appearance=document.getElementById('appearance')
  const system=matchMedia('(prefers-color-scheme: dark)')
  function theme(){
    let mode='auto'
    try{mode=localStorage.getItem('library:theme')||mode}catch{}
    if(appearance)appearance.value=mode
    document.documentElement.dataset.theme=(mode==='dark'||(mode==='auto'&&system.matches))?'dark':'light'
  }
  if(appearance)appearance.onchange=()=>{
    try{localStorage.setItem('library:theme',appearance.value)}catch{}
    theme()
  }
  system.addEventListener('change',theme)
  window.addEventListener('pageshow',theme)
  theme()
}
