const {gunzipSync}=require('node:zlib')
const {chooseFive,distanceMetres}=require('./game')
async function read(path){
  const {get}=await import('@vercel/blob')
  const file=await get('locations-v1/'+path,{access:'private',useCache:path.endsWith('.jpg')})
  return file && Buffer.from(await new Response(file.stream).arrayBuffer())
}
async function published(){
  const bytes=await read('catalog.bin')
  return decode(bytes)
}
function decode(bytes){
  return bytes?JSON.parse(gunzipSync(bytes)).filter(item=>item.published===true):[]
}
const levels=['Mixed','Easy','Medium','Hard']
function poolFor(items,level='Mixed'){
  if(!levels.includes(level)) throw Error('Invalid difficulty')
  const pool=[]
  for(const item of items){
    if(level!=='Mixed' && item.difficulty!==level) continue
    const target=[item.lat,item.lng]
    if(!pool.some(p=>distanceMetres(p.target,target)<1))
      pool.push({target,image:item.image,version:item.version})
  }
  return pool
}
function counts(items){
  return Object.fromEntries(levels.map(level=>[level,poolFor(items,level).length]))
}
function select(items,level){
  const pool=poolFor(items,level)
  return pool.length>=5?chooseFive(pool):[]
}
module.exports={published,select,read,decode,levels,counts}
