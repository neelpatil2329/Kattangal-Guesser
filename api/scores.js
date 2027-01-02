const valid = /^(Kattangal|Campus|Mixed)-(free|30)$/

module.exports = async function scores(req,res) {
  res.setHeader('Cache-Control','no-store')
  const mode = req.query.mode
  if (typeof mode !== 'string' || !valid.test(mode)) return res.status(400).end()
  const submit = req.method === 'POST'
  if (!submit && req.method !== 'GET') return res.status(405).end()
  const rounds = req.body?.rounds
  if (submit && (!Array.isArray(rounds) || rounds.length !== 5 ||
    rounds.some(n=>!Number.isInteger(n) || n<0 || n>5000))) return res.status(400).end()
  if (!process.env.BLOB_READ_WRITE_TOKEN && !require('../storage').enabled()) return res.status(503).json({error:'Storage unavailable'})
  const path = 'practice-v1/'+mode+'.json'
  try {
    const {get,put,BlobPreconditionFailedError} = await require('../storage')()
    for(let attempt=0;attempt<3;attempt++) {
      const current = await get(path,{access:'private',useCache:false})
      const scores = current ? await new Response(current.stream).json() : []
      if (!submit) return res.json(scores)
      const total = rounds.reduce((a,b)=>a+b,0)
      if(scores.length===5 && scores[4]>=total) return res.json(scores)
      scores.push(total)
      scores.sort((a,b)=>b-a)
      const top = scores.slice(0,5)
      try {
        await put(path,JSON.stringify(top),{access:'private',contentType:'application/json',
          addRandomSuffix:false,allowOverwrite:!!current,ifMatch:current?.blob.etag})
        return res.json(top)
      } catch(error) {
        if (current && !(error instanceof BlobPreconditionFailedError)) throw error
      }
    }
    return res.status(409).end()
  } catch {
    return res.status(503).json({error:'Leaderboard unavailable'})
  }
}
