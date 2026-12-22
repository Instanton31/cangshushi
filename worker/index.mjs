import catalog from '../docs/data/catalog.json' with {type:'json'}
const books=new Map(catalog.filter(r=>/^b1\d{5}$/.test(r.id)&&/^[a-f0-9]{64}$/.test(r.sha256)
  && /^(PDF|TXT|MD|TEX|HTML|ZIP|DOCX|EPUB|DJVU)$/.test(r.fmt)).map(r=>[r.id,r]))

function segment(value,size) {
  const m=/^bytes=(\d*)-(\d*)$/.exec(value.trim())
  if(!m||(!m[1]&&!m[2]))return null
  const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]))
  const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1
  if(start>end||start>=size)return null
  return {offset:start,length:end-start+1}
}

export default {
  async fetch(req,env){
    const url=new URL(req.url)
    const route=/^\/(read|download)\/(b\d{6})$/.exec(url.pathname)
    const headers=new Headers({
      'Access-Control-Allow-Origin':'https://instanton31.github.io',
      'Access-Control-Expose-Headers':'Accept-Ranges, Content-Length, Content-Range, ETag, Content-Disposition',
      'X-Content-Type-Options':'nosniff',
      'Cache-Control':'no-store'
    })
    const empty=status=>new Response(null,{status,headers})
    if(!route||!books.has(route[2])||url.search)return empty(404)
    if(req.method==='OPTIONS'){
      headers.set('Access-Control-Allow-Methods','GET, HEAD, OPTIONS')
      headers.set('Access-Control-Allow-Headers','Range, If-Range')
      headers.set('Access-Control-Max-Age','86400')
      return empty(204)
    }
    if(!['GET','HEAD'].includes(req.method)){
      headers.set('Allow','GET, HEAD, OPTIONS')
      return empty(405)
    }
    const {fmt,bytes:size,sha256,zh}=books.get(route[2])
    const name=route[2]+'.'+fmt.toLowerCase()
    const key='private/science-v1/'+sha256+'.'+fmt.toLowerCase()
    const inline=route[1]==='read'
    if(inline&&!['PDF','TXT'].includes(fmt))return empty(404)
    const partial=req.method==='GET'&&req.headers.has('Range')&&!req.headers.has('If-Range')
    const range=partial?segment(req.headers.get('Range'),size):null
    headers.set('Accept-Ranges','bytes')
    if(partial&&!range){
      headers.set('Content-Range','bytes */'+size)
      return empty(416)
    }
    const obj=req.method==='HEAD'?await env.BOOKS.head(key):
      await env.BOOKS.get(key,range?{range}:{})
    if(!obj||obj.size!==size)return empty(404)
    const title=zh.replace(/[\\\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,60)
    const encoded=encodeURIComponent(title+'-'+name).replace(/'/g,'%27')
    headers.set('Content-Type',fmt==='PDF'?'application/pdf':fmt==='TXT'?'text/plain; charset=utf-8':'application/octet-stream')
    headers.set('Content-Disposition',(inline?'inline':'attachment')+'; filename="'+name+'"; filename*=UTF-8\'\''+encoded)
    headers.set('ETag',obj.httpEtag)
    headers.set('Content-Length',String(range?.length??size))
    if(range)headers.set('Content-Range','bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+size)
    return new Response(obj.body??null,{status:range?206:200,headers})
  }
}
