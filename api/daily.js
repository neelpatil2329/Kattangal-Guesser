const accounts=require('../accounts')
const daily=require('../daily')
const rankings=require('../rankings')
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  const date=daily.day(Date.now())
  try{
    const post=req.method==='POST'
    if(!post && req.method!=='GET') return res.status(405).end()
    if(post && (req.headers.origin!=='https://'+req.headers.host ||
      req.headers['content-type']?.split(';')[0]!=='application/json')) return res.status(403).end()
    if(!post && req.query.board){
      const {rows}=await rankings.read()
      return res.json({date,players:daily.board(rows,date)})
    }
    const body=post?req.body||{}:undefined
    const set=await daily.load(date)
    const player=await accounts.daily(req.headers.cookie,date,set,body)
    const index=player?.rounds.length
    const target=body?.action==='guess'?set[index-1].target:undefined
    return res.json({date,available:set.length===5,player,image:set[index]?.image,target})
  }catch(e){
    if(e instanceof accounts.AccountError) return res.status(e.status).json({error:e.message})
    return res.status(503).json({error:'Daily challenge unavailable. Reload to check saved progress.'})
  }
}
