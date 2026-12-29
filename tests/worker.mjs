import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import rows from '../docs/data/catalog.json' with {type:'json'}
import service from '../worker/index.mjs'
import helpers from '../docs/assets/search.js'
const live=process.argv.includes('--live')
const origin='https://books.instanton31.online'
const keys=new Map(rows.map(r=>['private/science-v1/'+r.sha256+'.'+r.fmt.toLowerCase(),r.bytes]))
const BOOKS={
 async head(k){return {size:keys.get(k),httpEtag:'"mock"'}},
 async get(k,{range}){return {...await this.head(k),body:new Uint8Array(range?.length||0)}}
}
async function check(path,status,method='GET',range){
 const headers={'Accept-Encoding':'identity',Origin:'https://instanton31.github.io'}
 if(range)headers.Range=range
 const req=new Request(origin+path,{method,headers})
 const res=live?await fetch(req):await service.fetch(req,{BOOKS})
 assert.equal(res.status,status,path+' '+res.status)
 assert.equal(res.headers.get('Access-Control-Allow-Origin'),headers.Origin)
 return res
}
assert.equal(rows.length,532)
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
assert.equal(keys.size,493)
for(const r of rows){
 assert(helpers.download(r))
 assert.equal(helpers.bookFile(r,'download'),origin+'/download/'+r.id)
 assert.equal(helpers.bookFile(r,'read'),origin+'/read/'+r.id)
 assert.equal(helpers.bookFile(r,'download',true),'https://cangshushi-api.cangshushi.workers.dev/download/'+r.id)
 if(!live){
  const res=await check('/download/'+r.id,200,'HEAD')
  assert.equal(Number(res.headers.get('Content-Length')),r.bytes)
  assert(res.headers.get('Content-Disposition').startsWith('attachment'))
  await check('/read/'+r.id,['PDF','TXT'].includes(r.fmt)?200:404,'HEAD')
 }
}
for(const id of ['b000001','b000002','b000003','b100008','b100010','b100012','b100117','b100591','b100269','b100134','b999999']){
 for(const mode of ['read','download'])await check('/'+mode+'/'+id,404)
}
const path='/read/b100541'
const size=rows.find(r=>r.id==='b100541').bytes
await check(path,204,'OPTIONS')
await check(path,416,'GET','bytes=99999999-')
await check(path+'?key=other',404)
await check(path,405,'POST')
for(const [range,start,end] of [['bytes=0-15',0,15],['bytes=-10',size-10,size-1],['bytes=100-',100,size-1]]){
 const res=await check(path,206,'GET',range)
 assert.equal(res.headers.get('content-range'),'bytes '+start+'-'+end+'/'+size)
 assert.equal((await res.arrayBuffer()).byteLength,end-start+1)
}
if(live){
 for(const id of ['b100541','b100522']){
  const r=rows.find(book=>book.id===id)
  for(const mode of ['read','download']){
   const res=await check('/'+mode+'/'+id,200)
   assert.equal(createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex'),r.sha256)
  }
 }
 for(const fmt of new Set(rows.map(x=>x.fmt))){
  const r=rows.find(x=>x.fmt===fmt)
  const res=await check('/download/'+r.id,200,'HEAD')
  assert.equal(+res.headers.get('content-length'),r.bytes)
 }
}
console.log(live?'Live checks OK':'All catalog routes OK')
