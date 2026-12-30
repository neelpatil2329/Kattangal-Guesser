const rankings=require('../rankings')
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  if(req.method!=='GET') return res.status(405).end()
  try{
    const {rows}=await rankings.read()
    const start=rankings.week(Date.now())
    return res.json({start,weekly:rankings.rank(rows,start),all:rankings.rank(rows)})
  }catch{return res.status(503).json({error:'Rankings unavailable'})}
}
