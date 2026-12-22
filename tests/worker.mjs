import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import service,{samples} from '../worker/index.mjs'
const rows=JSON.parse(readFileSync(new URL('../docs/data/catalog.json',import.meta.url)))
const origin=process.argv[2]||'https://example.invalid'
const files=new Map()
const BOOKS={
  async head(key){
    const data=files.get(key)
    return data?{size:data.length,httpEtag:'"example"'}:null
  },
  async get(key,{range}){
    const data=files.get(key)
    if(!data)return null
    return {...await this.head(key),body:range?data.subarray(range.offset,range.offset+range.length):data}
  }
}
async function call(path,status=200,method='GET',range){
  const headers={Origin:'https://instanton31.github.io'}
  if(range)headers.Range=range
  const req=new Request(origin+path,{method,headers})
  const res=process.argv[2]?await fetch(req):await service.fetch(req,{BOOKS})
  assert.equal(res.status,status,path+' '+method+' '+range+' got '+res.status)
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),headers.Origin)
  return res
}
for(const [id,[name,size]] of samples){
  const r=rows.find(row=>row.id===id)
  assert.equal(name,r.downloadName)
  assert.equal(size,r.bytes)
  const data=readFileSync(new URL('../docs/'+r.downloadUrl,import.meta.url))
  files.set('demo/v1/'+name,data)
  for(const mode of ['read','download']){
    const res=await call('/'+mode+'/'+id)
    assert.ok(res.headers.get('content-disposition').startsWith(mode==='read'?'inline':'attachment'))
    assert.equal(createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex'),r.sha256)
  }
  console.log(id,'read and download OK')
}
const path='/read/b000001'
const size=samples.get('b000001')[1]
const data=files.values().next().value
assert.equal((await call(path,200,'HEAD')).headers.get('content-length'),String(size))
for(const [range,start,end] of [['bytes=0-15',0,15],['bytes=-10',size-10,size-1],['bytes=100-',100,size-1]]){
  const res=await call(path,206,'GET',range)
  assert.equal(res.headers.get('content-range'),'bytes '+start+'-'+end+'/'+size)
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),data.subarray(start,end+1))
}
await call(path,204,'OPTIONS')
await call(path,416,'GET','bytes=99999999-')
await call('/read/b000004',404)
await call('/download/b000001?key=other',404)
await call(path,405,'POST')
console.log('Range, CORS, allowlist and HTTP methods OK')
