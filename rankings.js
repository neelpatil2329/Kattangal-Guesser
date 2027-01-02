const {gzipSync,gunzipSync}=require('node:zlib')
const {createHash}=require('node:crypto')
const path='rankings-v1/players.bin'
const day=86400000
function week(time){
  const offset=330*60000
  const local=new Date(time+offset)
  return Math.floor((time+offset)/day)*day-((local.getUTCDay()+6)%7)*day-offset
}
function record(stats,entry,time){
  const start=week(time)
  if(!stats.weekly||stats.weekly.start<start) stats.weekly={start,games:0,wins:0,best:0}
  if(stats.weekly.start===start){
    stats.weekly.games++
    stats.weekly.wins+=Number(entry.outcome==='Win')
    stats.weekly.best=Math.max(stats.weekly.best,entry.score)
  }
  stats.revision=(stats.revision||0)+1
}
async function read(){
  const {get}=await require('./storage')()
  const file=await get(path,{access:'private',useCache:false})
  if(!file) return {rows:{}}
  const bytes=Buffer.from(await new Response(file.stream).arrayBuffer())
  return {rows:JSON.parse(gunzipSync(bytes)),etag:file.blob.etag}
}
function project(rows,user){
  const key=createHash('sha256').update(user.uid).digest('hex')
  const {revision,listed,games,best,wins,weekly}=user.stats.battle
  if(!revision || rows[key]?.revision>=revision) return false
  rows[key]=listed?{revision,name:user.name,games,best,wins,weekly}:{revision}
  if(user.dailyListed && user.daily?.rounds.length===5){
    rows[key].daily={date:user.daily.date,name:user.name,score:user.daily.score}
  }
  return true
}
async function sync(user){
  if(!user?.stats.battle.everListed) return
  const {put,BlobPreconditionFailedError}=await require('./storage')()
  for(let i=0;i<8;i++){
    const {rows,etag}=await read()
    if(!project(rows,user)) return
    try{
      await put(path,gzipSync(JSON.stringify(rows)),{access:'private',addRandomSuffix:false,
        contentType:'application/octet-stream',allowOverwrite:!!etag,ifMatch:etag})
      return
    }catch(e){
      if(etag && !(e instanceof BlobPreconditionFailedError)) throw e
      await new Promise(resolve=>setTimeout(resolve,40*(i+1)))
    }
  }
  throw Error('Rankings busy')
}
function rank(rows,start){
  const players=[]
  for(const row of Object.values(rows)){
    const stats=start===undefined?row:row.weekly
    if(!row.name||!stats?.games||(start!==undefined&&stats.start!==start)) continue
    const {best,games,wins}=stats
    players.push({name:row.name,best,games,wins,rate:Math.round(100*wins/games)})
  }
  players.sort((a,b)=>b.best-a.best||b.wins-a.wins||a.name.localeCompare(b.name))
  players.forEach((p,i)=>{
    const prev=players[i-1]
    p.rank=prev && prev.best===p.best && prev.wins===p.wins?prev.rank:i+1
  })
  return players
}
module.exports={read,rank,week,record,sync,project}
