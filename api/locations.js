const {identify}=require('../accounts')
const {randomUUID}=require('node:crypto')
const {gzipSync,gunzipSync}=require('node:zlib')
const root='locations-v1/'
const index=root+'catalog.bin'
const photo=id=>root+id+'.jpg'
const options={access:'private',addRandomSuffix:false,allowOverwrite:false}
function handler(identify,storage){
async function read(key){
  const {get}=await storage()
  const blob=await get(key,{access:'private',useCache:false})
  if(!blob) return null
  return {bytes:Buffer.from(await new Response(blob.stream).arrayBuffer()),etag:blob.blob.etag}
}
async function authorized(user){
  if(!user?.uid || user.name.toLowerCase()!==process.env.KG_ADMIN_NAME) return false
  const key=root+'owner.bin'
  let owner=await read(key)
  if(!owner){
    const {put}=await storage()
    try{await put(key,Buffer.from(user.uid),options)}
    catch(error){if(!await read(key)) throw error}
    owner=await read(key)
  }
  return owner?.bytes.toString()===user.uid
}
return async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  const error=(status,message)=>res.status(status).json({error:message})
  try{
    const post=req.method==='POST'
    if(!post && req.method!=='GET') return error(405,'Unsupported method.')
    if(post && (req.headers.origin!=='https://'+req.headers.host ||
      req.headers['content-type']?.split(';')[0]!=='application/json')) return error(403,'Invalid request.')
    const user=await identify(req.headers.cookie)
    if(!await authorized(user)) return error(user?403:401,'Sign in with the administrator account.')
    if(!post && req.query.status) return res.json({admin:true})
    const snapshot=await read(index)
    const items=snapshot?JSON.parse(gunzipSync(snapshot.bytes)):[]
    const data=req.body||{}
    const id=post?data.id:req.query.photo
    const old=items.find(item=>item.id===id)
    if(!post){
      if(id===undefined) return res.json({items})
      if(!old) return error(404,'Unknown location.')
      const image=await read(photo(old.image))
      if(!image) return error(404,'Missing photo.')
      res.setHeader('Content-Type','image/jpeg')
      res.setHeader('X-Content-Type-Options','nosniff')
      return res.end(image.bytes)
    }
    const {action,title,area,difficulty,lat,lng,jpeg}=data
    if(!['save','delete'].includes(action)) return error(400,'Unknown action.')
    if((id!==undefined || action==='delete') && (!old || old.version!==data.version))
      return error(409,'Location changed. Reload before editing.')
    const {put,del,BlobPreconditionFailedError}=await storage()
    let image=old?.image
    if(action==='delete') items.splice(items.indexOf(old),1)
    else{
      if(typeof title!=='string'||!title.trim()||title.length>80||
        !['Campus','Kattangal'].includes(area)||!['Easy','Medium','Hard'].includes(difficulty)||
        !Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180)
        return error(400,'Check the title, category and map pin.')
      if(jpeg!==undefined){
        if(typeof jpeg!=='string'||jpeg.length>4000000) return error(400,'Invalid photo size.')
        const bytes=Buffer.from(jpeg,'base64')
        if(bytes.length<100||bytes.readUIntBE(0,3)!==0xffd8ff||bytes.readUInt16BE(bytes.length-2)!==0xffd9)
          return error(400,'Expected a JPEG photo.')
        image=randomUUID()
        await put(photo(image),bytes,{...options,contentType:'image/jpeg'})
      }
      if(!image) return error(400,'Choose a photo.')
      const item={published:data.published===true,id:old?.id||randomUUID(),version:randomUUID(),image,title:title.trim(),area,difficulty,lat,lng}
      if(old) items[items.indexOf(old)]=item
      else items.unshift(item)
    }
    try{
      await put(index,gzipSync(JSON.stringify(items)),{...options,contentType:'application/octet-stream',
        allowOverwrite:!!snapshot,ifMatch:snapshot?.etag})
    }catch(e){
      if(e instanceof BlobPreconditionFailedError || (!snapshot && await read(index))){
        if(image && image!==old?.image) await del(photo(image))
        return error(409,'Library changed. Reload before editing.')
      }
      throw e
    }
    const removed=old && (action==='delete'||image!==old.image)
    let warning
    if(removed) try{await del(photo(old.image))}catch{warning='Saved, but the old private file needs cleanup.'}
    return res.json({items,warning})
  }catch{return error(503,'Storage unavailable. Reload to check your changes.')}
}
}
module.exports=handler(identify,()=>import('@vercel/blob'))
module.exports.handler=handler
