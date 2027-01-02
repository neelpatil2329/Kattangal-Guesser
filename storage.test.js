const test=require('node:test'),assert=require('node:assert/strict')
const storage=require('./storage')
test('private storage preserves binary data and rejects stale writes',async t=>{
  const db=storage.postgres('https://test.supabase.co','sb_secret_test')
  let row
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(options.headers.apikey,'sb_secret_test')
    const q=url.searchParams
    const matches=row && q.get('path')==='eq.'+row.path && q.get('version')==='eq.'+row.version
    if(options.method==='GET')return Response.json(row?[row]:[])
    if(options.method==='POST'&&row)return new Response(null,{status:409})
    if(options.method!=='POST'&&!matches)return Response.json([])
    if(options.method==='DELETE'){const old=row;row=null;return Response.json([old])}
    row=JSON.parse(options.body)
    return Response.json([row])
  })
  const path='rooms-v2/abc.bin',data=Buffer.from([255,0,123])
  assert.equal(await db.get(path),null)
  const {etag}=await db.put(path,data)
  assert.deepEqual((await db.get(path)).stream,data)
  await assert.rejects(db.put(path,data),db.BlobPreconditionFailedError)
  const page=await db.list({prefix:'rooms-v',limit:100})
  const updated=await db.put(path,'text',{ifMatch:etag})
  await assert.rejects(db.put(path,data,{ifMatch:etag}),db.BlobPreconditionFailedError)
  await db.del([page.blobs[0].url])
  assert.equal((await db.get(path)).stream.toString(),'text')
  await db.del(path,{ifMatch:updated.etag})
  assert.equal(await db.get(path),null)
})
test('partial configuration never falls back to Blob',async()=>{
  process.env.KG_SUPABASE_URL='https://test.supabase.co'
  delete process.env.KG_SUPABASE_SECRET_KEY
  await assert.rejects(storage(),/configuration/)
})
