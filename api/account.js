const accounts=require('../accounts')
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store')
  const header=req.headers.cookie
  try{
    if(req.method==='GET'){
      const user=await accounts.identify(header)
      return res.json({user:user?accounts.publicData(user):null})
    }
    if(req.method!=='POST') return res.status(405).end()
    if(req.headers.origin!=='https://'+req.headers.host ||
       req.headers['content-type']?.split(';')[0]!=='application/json')
      return res.status(403).json({error:'Open your profile on the game website.'})
    const result=await accounts.request(req.body||{},header)
    if(result.cookie) res.setHeader('Set-Cookie',result.cookie)
    return res.json({user:result.user})
  }catch(e){
    if(e instanceof accounts.AccountError) return res.status(e.status).json({error:e.message})
    return res.status(503).json({error:'Profiles temporarily unavailable. Please retry.'})
  }
}
