const storage=require('./storage')
async function migrate(){
  if(!storage.enabled()||!process.env.BLOB_READ_WRITE_TOKEN) throw Error('Both providers are required')
  const db=await storage(),blob=await import('@vercel/blob')
  let cursor,count=0,accounts=0
  do{
    const page=await blob.list({cursor,limit:100})
    for(const {pathname:path} of page.blobs){
      if(!/^(accounts-v1\/[^/]+\.json|locations-v1\/owner\.bin|rankings-v1\/players\.bin|practice-v1\/[^/]+\.json)$/.test(path)) continue
      const file=await blob.get(path,{access:'private',useCache:false,headers:{'Accept-Encoding':'identity'}})
      if(!file) throw Error('Source changed during migration')
      const data=Buffer.from(await new Response(file.stream).arrayBuffer())
      if(path.startsWith('accounts-v1/')){
        if(!JSON.parse(data).uid) throw Error('Invalid account')
        accounts++
      }
      const old=await db.get(path)
      if(!old) await db.put(path,data)
      const saved=old||await db.get(path)
      if(!saved?.stream.equals(data)) throw Error('Conflicting data. No overwrite performed.')
      count++
    }
    cursor=page.hasMore?page.cursor:undefined
  }while(cursor)
  if(!accounts) throw Error('No profiles found. Keep registration paused.')
  console.log('Verified',accounts,'profiles in',count,'records')
}
migrate().catch(()=>{console.error('Migration incomplete. Keep registration paused and check source availability and conflicts.');process.exitCode=1})
