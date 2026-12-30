const {gunzipSync}=require('node:zlib')
const {chooseFive,distanceMetres}=require('./game')
async function read(path){
  const {get}=await import('@vercel/blob')
  const file=await get('locations-v1/'+path,{access:'private',useCache:false})
  return file && Buffer.from(await new Response(file.stream).arrayBuffer())
}
async function published(){
  const bytes=await read('catalog.bin')
  return decode(bytes)
}
function decode(bytes){
  return bytes?JSON.parse(gunzipSync(bytes)).filter(item=>item.published===true):[]
}
function select(items){
  const pool=[]
  for(const item of items){
    const target=[item.lat,item.lng]
    if(!pool.some(p=>distanceMetres(p.target,target)<1))
      pool.push({target,image:item.image,version:item.version})
  }
  return pool.length>=5?chooseFive(pool):[]
}
module.exports={published,select,read,decode}
