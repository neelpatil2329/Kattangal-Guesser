const assert=require('node:assert/strict')
const {handler}=require('./api/locations')
process.env.KG_ADMIN_NAME='testowner'
const files=new Map()
let user
const api=handler(async()=>user,()=>({
  get:key=>files.has(key)?{stream:files.get(key),blob:{etag:'test'}}:null,
  put(key,value,opts){
    assert.equal(opts.access,'private')
    assert.ok(!files.has(key)||opts.ifMatch==='test')
    files.set(key,value)
  },
  del:key=>files.delete(key),
  BlobPreconditionFailedError:class extends Error{}
}))
async function call(body,query={},status=200,origin='https://test'){
  const res={code:200,setHeader(){},status(n){this.code=n;return this},json:x=>x,end:x=>x}
  const result=await api({headers:{origin,host:'test','content-type':'application/json'},query,method:body?'POST':'GET',body},res)
  assert.equal(res.code,status,JSON.stringify(result))
  return result
}
async function test(){
  await call(null,{},401)
  user={uid:'1',name:'guest'}
  await call({}, {},403)
  user={uid:'2',name:'TestOwner'}
  await call({}, {},403,'https://elsewhere')
  assert.deepEqual((await call()).items,[])
  const bytes=Buffer.concat([Buffer.from([255,216,255]),Buffer.alloc(120),Buffer.from([255,217])])
  const data={action:'save',title:'Gate',area:'Campus',difficulty:'Easy',lat:11,lng:75,jpeg:bytes.toString('base64')}
  await call({...data,lat:100},{},400)
  await call({...data,jpeg:'bad'},{},400)
  const [item]=(await call(data)).items
  assert.deepEqual(await call(null,{photo:item.id}),bytes)
  user.uid='3'
  await call(null,{photo:item.id},403)
  user.uid='2'
  const [edited]=(await call({...item,action:'save',title:'New'})).items
  assert.equal(edited.title,'New')
  await call({...item,action:'delete'},{},409)
  const [replaced]=(await call({...edited,...data})).items
  assert.notEqual(replaced.image,edited.image)
  assert.equal(files.size,3)
  assert.deepEqual((await call({...replaced,action:'delete'})).items,[])
  assert.equal(files.size,2)
  console.log('Admin location tests passed')
}
test().catch(e=>{console.error(e);process.exitCode=1})
