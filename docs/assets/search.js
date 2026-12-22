'use strict'
function normalize(s) {
  return s.normalize('NFKD').toLowerCase().replace(/[\p{M}\p{P}\s]/gu,'')
}
function search(rows,q) {
  const terms=q.trim().split(/\s+/).map(normalize)
  return rows.filter(r=>{
    const index=['zh','en','author','field','topic','kind','fmt','identifier','id']
      .map(k=>normalize(r[k]||'')).join('|')
    return terms.every(t=>index.includes(t))
  })
}
function download(r){
  return /^b\d{6}$/.test(r.id) && ['PDF','TXT','EPUB'].includes(r.fmt) &&
    /^[a-f0-9]{64}$/.test(r.sha256) && Number.isSafeInteger(r.bytes) && r.bytes>0 &&
    r.downloadUrl==='files/'+r.id+'-'+r.sha256.slice(0,12)+'.'+r.fmt.toLowerCase()
}
if(typeof module!=='undefined') module.exports={search,download}

// Only the reviewed demo versions have an R2 counterpart.
const cloudSamples = new Set(['b000001-f29b7d021f04.pdf','b000002-7b0339227ff7.pdf','b000003-49adb34de84b.txt'])
function bookFile(r,mode){
  if(!download(r)||!['read','download'].includes(mode))throw Error('无效的文件请求')
  if(location.origin==='https://instanton31.github.io' && cloudSamples.has(r.downloadUrl.slice(6)))
    return 'https://cangshushi-api.cangshushi.workers.dev/'+mode+'/'+r.id
  return r.downloadUrl
}
