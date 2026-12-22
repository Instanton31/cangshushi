const {search,download}=require('../docs/assets/search')
const rows=[
  {zh:'潮汐',en:'Orbits',topic:'时间',identifier:'DEMO-001'},
  {zh:'曲面',author:'Émile',topic:'潮汐'}
]
const sample={id:'b000001',fmt:'PDF',bytes:123,sha256:'a'.repeat(64),downloadUrl:'files/b000001-aaaaaaaaaaaa.pdf'}
const assert=require('node:assert/strict')
for(const [q,n] of [['潮汐',2],['EMILE 曲面',1],['ＤＥＭＯ－００１',1],['demo001',1],['orBITS 时间',1],['unmatched',0]]) assert.equal(search(rows,q).length,n)
assert(download(sample))
assert(!download({...sample,downloadUrl:'https://example.com/'}))
assert.equal(search([{path:'HIDDEN'}],'hidden').length,0)
