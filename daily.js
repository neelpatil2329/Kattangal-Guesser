const {points,distanceMetres}=require('./game')
const library=require('./library')
const {gzipSync,gunzipSync}=require('node:zlib')
const day=time=>new Date(time+330*60000).toISOString().slice(0,10)
async function load(date,store,catalog=library.published){
  const {get,put}=store||await require('./storage')()
  const path='daily-v1/'+date+'.bin'
  async function read(){
    const file=await get(path,{access:'private',useCache:false})
    return file && JSON.parse(gunzipSync(Buffer.from(await new Response(file.stream).arrayBuffer())))
  }
  let set=await read()
  const published=await catalog()
  if(!set){
    set=library.select(published)
    if(!set.length) return []
    try{
      await put(path,gzipSync(JSON.stringify(set)),{access:'private',contentType:'application/octet-stream',
        allowOverwrite:false,addRandomSuffix:false})
    }catch(error){
      set=await read()
      if(!set) throw error
    }
  }
  // Never substitute a different target mid-day or expose withdrawn images.
  return set.every(p=>published.some(i=>i.image===p.image && i.lat===p.target[0] && i.lng===p.target[1]))?set:[]
}
function submit(user,date,set,body,fail){
  const {index,lat,lng}=body
  if(body.date!==date || set.length!==5 || user.daily?.date>date)
    fail(409,'The challenge has changed. Reload the page.')
  if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lng)||Math.abs(lng)>180)
    fail(400,'Place a valid pin.')
  if(user.daily?.date!==date) user.daily={date,rounds:[],score:0}
  const progress=user.daily
  if(index!==progress.rounds.length||index>=5) fail(409,'Round already locked or out of order. Reload to resume.')
  const distance=distanceMetres([lat,lng],set[index].target)
  const score=points(distance)
  progress.rounds.push({distance:Math.round(distance),score})
  progress.score+=score
}
function board(rows,date){
  const list=Object.values(rows).filter(r=>r.daily?.date===date)
    .map(r=>({name:r.daily.name,score:r.daily.score}))
    .sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name))
  list.forEach((row,i)=>{row.rank=i && list[i-1].score===row.score?list[i-1].rank:i+1})
  return list
}
module.exports={day,load,submit,board}
