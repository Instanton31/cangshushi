// Only these reviewed demo objects may be fetched. Never map request paths to R2 keys.
export const samples = new Map([
  ['b000001', ['b000001-f29b7d021f04.pdf',92015]],
  ['b000002', ['b000002-7b0339227ff7.pdf',85093]],
  ['b000003', ['b000003-49adb34de84b.txt',123]]
])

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
    if(!route||!samples.has(route[2])||url.search)return empty(404)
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
    const [name,size]=samples.get(route[2])
    const key='demo/v1/'+name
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
    headers.set('Content-Type',name.endsWith('.pdf')?'application/pdf':'text/plain; charset=utf-8')
    headers.set('Content-Disposition',(route[1]==='read'?'inline':'attachment')+'; filename="'+name+'"')
    headers.set('ETag',obj.httpEtag)
    headers.set('Content-Length',String(range?.length??size))
    if(range)headers.set('Content-Range','bytes '+range.offset+'-'+(range.offset+range.length-1)+'/'+size)
    return new Response(obj.body??null,{status:range?206:200,headers})
  }
}
