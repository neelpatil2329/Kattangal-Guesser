const test=require('node:test')
const assert=require('node:assert/strict')
const {service,publicData}=require('./accounts')
const db=new Map()
const auth=service({
  async read(id){return structuredClone(db.get(id))},
  async save(id,data,etag){
    if(db.get(id)?.etag!==etag) return false
    db.set(id,{data:structuredClone(data),etag:(etag||0)+1})
    return true
  },
  async remove(id,etag){assert.equal(db.get(id).etag,etag);db.delete(id)}
})
test('private accounts, cross-device sign-in, statistics, logout and deletion',async()=>{
  const credentials={name:'TestUser',password:crypto.randomUUID()}
  const signup={...credentials,action:'register'}
  const first=await auth.request(signup)
  assert.match(first.cookie,/HttpOnly; Secure; SameSite=Lax/)
  const cookie=first.cookie.split(';')[0]
  const player=await auth.identify(cookie)
  assert.deepEqual(Object.keys(publicData(player)),['name','avatar','history','stats'])
  assert.equal(await auth.identify(),null)
  await assert.rejects(auth.request({...signup,name:'testuser'}),{status:409})
  await assert.rejects(auth.request({...credentials,action:'login',password:crypto.randomUUID()}),{status:401})
  await auth.request({action:'avatar',avatar:3},cookie)
  const second=await auth.request({...credentials,action:'login'})
  assert.equal(second.user.avatar,3)
  const solo={action:'solo',mode:'Kattangal · Classic',rounds:[0,250,null,null,null],gameId:crypto.randomUUID()}
  await Promise.all([auth.request(solo,cookie),auth.request(solo,cookie)])
  const players=[{total:5000,rounds:[{distance:0,score:5000}]},{total:0,rounds:[]}]
  await Promise.all([auth.battle(player,'one',players,0),auth.battle(player,'one',players,0)])
  await auth.battle(player,'two',[players[0],players[0]],0)
  const user=await auth.identify(cookie)
  assert.equal(user.stats.solo.best,7500)
  assert.equal(user.stats.solo.games,1)
  assert.equal(user.stats.awards.perfect,true)
  assert.equal(user.stats.awards.close,1)
  assert.equal(user.stats.battle.wins,1)
  assert.equal(user.stats.battle.games,2)
  assert.equal(user.history.length,3)
  await auth.request({action:'logout'},cookie)
  assert.equal(await auth.identify(cookie),null)
  await assert.rejects(auth.request(solo,cookie),{status:401})
  await assert.rejects(auth.request({action:'delete',confirm:'wrong'},second.cookie),{status:400})
  await auth.request({action:'delete',confirm:credentials.name},second.cookie)
  assert.equal(await auth.identify(second.cookie),null)
})

test('profile reads request the original representation for conditional writes',async t=>{
  const previous=process.env.BLOB_READ_WRITE_TOKEN
  process.env.BLOB_READ_WRITE_TOKEN='vercel_blob_rw_teststore_test'
  t.after(()=>{
    if(previous===undefined) delete process.env.BLOB_READ_WRITE_TOKEN
    else process.env.BLOB_READ_WRITE_TOKEN=previous
  })
  let encoding
  t.mock.method(globalThis,'fetch',async (_,options)=>{
    encoding=new Headers(options.headers).get('accept-encoding')
    return new Response(null,{status:404})
  })
  const part='a'.repeat(64)
  await require('./accounts').identify('__Host-kg='+part+'.'+part)
  assert.equal(encoding,'identity')
})
