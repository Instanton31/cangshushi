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
