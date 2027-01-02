const test=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const recover=require('./recover-admin.cjs')
const accounts=require('../accounts')
const owner='locations-v1/owner.bin'

function fixture(){
  const files=new Map()
  return {
    files,
    get:async path=>files.get(path),
    async put(path,data,{ifMatch}={}){
      assert.equal(files.get(path)?.etag,ifMatch)
      const file={stream:Buffer.from(data),etag:randomUUID()}
      files.set(path,file)
      return file
    },
    async del(path,{ifMatch}){
      assert.equal(files.get(path).etag,ifMatch)
      files.delete(path)
    }
  }
}
test('verified admin session is revoked and ownership cannot be replaced',async()=>{
  const db=fixture()
  const auth=accounts.service({read:async id=>({data:JSON.parse((await db.get('accounts-v1/'+id+'.json')).stream)})})
  let session
  await recover('example',randomUUID(),db,async cookie=>{
    session=cookie
    const user=await auth.identify(cookie)
    assert.equal(user.name,'example')
    await db.put(owner,user.uid)
    return Response.json({admin:true})
  })
  assert.equal(await auth.identify(session),null)
  await assert.rejects(recover('other',randomUUID(),db),/owner already exists/)
})
test('wrong name rolls back only the newly created profile',async()=>{
  const db=fixture()
  await assert.rejects(recover('example',randomUUID(),db,async()=>({status:403})),/does not match/)
  assert.equal(db.files.size,0)
})
test('interrupted verification never overwrites a saved profile',async()=>{
  const db=fixture()
  await assert.rejects(recover('example',randomUUID(),db,async()=>({status:503})),/verification failed/)
  await assert.rejects(recover('example',randomUUID(),db),/already exists/)
})
