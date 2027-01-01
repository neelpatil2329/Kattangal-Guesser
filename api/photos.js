const library=require('../library')
// Share simultaneous room downloads. Check publication before every cache lookup.
const images=new Map()
async function getPhoto(id){
  if(images.has(id)) return images.get(id)
  const pending=library.read(id+'.jpg')
  if(images.size>=8) images.delete(images.keys().next().value)
  images.set(id,pending)
  let bytes
  try{
    bytes=await pending
    return bytes
  }finally{
    if(!bytes && images.get(id)===pending) images.delete(id)
  }
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  try{
    const items=await library.published()
    if(req.method==='GET'){
      const {photo}=req.query
      if(photo===undefined){
        const level=req.query.difficulty??'Mixed'
        if(!library.levels.includes(level)) return res.status(400).end()
        const counts=library.counts(items)
        if(req.query.levels) return res.json({counts})
        const rounds=library.select(items,level).map(p=>p.version)
        return res.json({rounds,counts})
      }
      const item=items.find(p=>p.image===photo||p.version===photo)
      if(!item) return res.status(404).end()
      const bytes=await getPhoto(item.image)
      if(!bytes) return res.status(404).end()
      // Both image and version identifiers change on replacement.
      res.setHeader('Cache-Control','private, max-age=300')
      res.setHeader('Content-Type','image/jpeg')
      return res.end(bytes)
    }
    if(req.method!=='POST') return res.status(405).end()
    const {version,lat,lng}=req.body||{}
    const item=items.find(p=>p.version===version)
    if(!item) return res.status(404).end()
    if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180)
      return res.status(400).end()
    return res.json({target:[item.lat,item.lng],title:item.title})
  }catch{return res.status(503).end()}
}
