const {randomUUID}=require('node:crypto')
class BlobPreconditionFailedError extends Error {}
function postgres(url,key){
  if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)||!key?.startsWith('sb_secret_'))
    throw Error('Invalid game database configuration')
  async function request(method,query,body){
    const response=await fetch(new URL('/rest/v1/kg_objects?'+new URLSearchParams(query),url),{
      method,redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{apikey:key,'Content-Type':'application/json',Prefer:'return=representation'},
      body:body && JSON.stringify(body)
    })
    if(response.status===409) throw new BlobPreconditionFailedError()
    if(!response.ok) throw Error('Game database HTTP '+response.status)
    const rows=await response.json()
    if(!Array.isArray(rows)) throw Error('Invalid database response')
    return rows
  }
  async function remove(path,version){
    const rows=await request('DELETE',{path:'eq.'+path,version:'eq.'+version,select:'version'})
    if(!rows.length) throw new BlobPreconditionFailedError()
  }
  return {
    BlobPreconditionFailedError,
    async get(path){
      const [row]=await request('GET',{path:'eq.'+path,select:'version,payload'})
      return row?{blob:{etag:row.version},stream:Buffer.from(row.payload,'base64')}:null
    },
    async head(path){
      const [row]=await request('GET',{path:'eq.'+path,select:'version'})
      return {etag:row?.version}
    },
    async put(path,data,{ifMatch}={}){
      const version=randomUUID()
      const query={select:'version'}
      if(ifMatch) Object.assign(query,{path:'eq.'+path,version:'eq.'+ifMatch})
      const rows=await request(ifMatch?'PATCH':'POST',query,{
        path,version,payload:Buffer.from(data).toString('base64'),updated_at:new Date().toISOString()
      })
      if(rows[0]?.version!==version) throw new BlobPreconditionFailedError()
      return {etag:version}
    },
    async list({prefix,limit,cursor}){
      const query={path:'like.'+prefix+'*',order:'path.asc',select:'path,version,updated_at',limit:limit+1}
      if(cursor) query.and='(path.gt.'+cursor+')'
      const rows=await request('GET',query)
      const blobs=rows.slice(0,limit).map(({path,version,updated_at})=>({
        pathname:path,url:{path,version},uploadedAt:updated_at
      }))
      return {blobs,hasMore:rows.length>limit,cursor:blobs.at(-1)?.pathname}
    },
    async del(path,{ifMatch}={}){
      if(Array.isArray(path)){
        for(const item of path){
          try{await remove(item.path,item.version)}
          catch(e){if(!(e instanceof BlobPreconditionFailedError)) throw e}
        }
      }else if(ifMatch) await remove(path,ifMatch)
      else if(/^locations-v1\/[a-f0-9-]+\.jpg$/.test(path))
        await request('DELETE',{path:'eq.'+path,select:'version'})
      else throw Error('Version required for deletion')
    }
  }
}
function enabled(){return !!(process.env.KG_SUPABASE_URL||process.env.KG_SUPABASE_SECRET_KEY)}
module.exports=async function storage(){
  if(enabled()) return postgres(process.env.KG_SUPABASE_URL,process.env.KG_SUPABASE_SECRET_KEY)
  return import('@vercel/blob')
}
module.exports.enabled=enabled
module.exports.postgres=postgres
