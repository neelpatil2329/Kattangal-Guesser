const {randomBytes,createHash,scrypt,timingSafeEqual}=require('node:crypto')
const achievements=require('./achievements')
const rankings=require('./rankings')
const derive=require('node:util').promisify(scrypt)
const hash=value=>createHash('sha256').update(value).digest('hex')
const random=()=>randomBytes(32).toString('hex')
const ttl=7*86400
const cookieName='__Host-kg'
class AccountError extends Error {
  constructor(status,message){super(message);this.status=status}
}
const fail=(status,message)=>{throw new AccountError(status,message)}
const path=id=>'accounts-v1/'+id+'.json'
const storage={
  async read(id){
    const {get}=await require('./storage')()
    // Compressed JSON can carry a weak ETag that Blob rejects for conditional saves.
    const result=await get(path(id),{access:'private',useCache:false,headers:{'Accept-Encoding':'identity'}})
    if(!result) return null
    return {data:await new Response(result.stream).json(),etag:result.blob.etag}
  },
  async remove(id,etag){
    const {del}=await require('./storage')()
    await del(path(id),{ifMatch:etag})
  },
  async save(id,data,etag){
    const {put,BlobPreconditionFailedError}=await require('./storage')()
    try {
      await put(path(id),JSON.stringify(data),{access:'private',contentType:'application/json',
        addRandomSuffix:false,allowOverwrite:!!etag,ifMatch:etag})
      return true
    } catch(e){
      if(e instanceof BlobPreconditionFailedError || (!etag && await this.read(id))) return false
      throw e
    }
  }
}
function publicData(user){
  const {name,avatar,history,stats}=user
  return {name,avatar,history,stats:{...stats,awards:stats.awards?.current===undefined?achievements.snapshot(user):stats.awards}}
}
async function passwordKey(password,salt){
  return derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})
}
function session(cookie=''){
  if(typeof cookie!=='string') return null
  const value=cookie.split(/;\s*/).find(v=>v.startsWith(cookieName+'='))?.split('=')[1]
  if(!/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(value)) return null
  const [id,secret]=value.split('.')
  return {id,digest:hash(secret)}
}
function allowed(data,s){
  return data?.sessions.some(item=>item.key===s.digest && item.until>Date.now())
}
function cookie(value,age=ttl){
  return cookieName+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age
}
function addResult(data,record){
  if(data.history.some(item=>item.id===record.id)) return false
  const stats=data.stats[record.kind]
  stats.games++
  stats.best=Math.max(stats.best,record.score)
  stats.wins+=Number(record.outcome==='Win')
  stats.pins+=record.pins
  stats.metres+=record.metres
  data.history.unshift({...record,date:Date.now()})
  data.history.length=Math.min(data.history.length,30)
  return true
}
function result(kind,id,label,rounds,outcome){
  const hits=rounds.filter(r=>r.distance!==null)
  return {kind,id,label,outcome,pins:hits.length,metres:Math.round(hits.reduce((s,r)=>s+r.distance,0)),
    score:rounds.reduce((s,r)=>s+r.score,0)}
}
function service(store=storage,sync=rankings.sync){
  async function edit(id,fn){
    for(let i=0;i<5;i++){
      const snapshot=await store.read(id)
      const data=snapshot?.data
      const update=await fn(data)
      if(!update) return data
      if(await store.save(id,update,snapshot?.etag)) return update
    }
    fail(409,'Please try again.')
  }
  async function identify(header){
    const s=session(header)
    if(!s) return null
    const data=(await store.read(s.id))?.data
    return allowed(data,s)?{id:s.id,uid:data.uid,...publicData(data)}:null
  }
  async function battle(account,match,players,index,time=Date.now()){
    const player=players[index]
    const best=Math.max(...players.map(p=>p.total))
    const outcome=player.total<best?'Loss':players.filter(p=>p.total===best).length>1?'Tie':'Win'
    const entry=result('battle',match,'Multiplayer',player.rounds,outcome)
    const user=await edit(account.id,data=>{
      if(data?.uid===account.uid && addResult(data,entry)){
        rankings.record(data.stats.battle,entry,time)
        achievements.record(data.stats,player.rounds)
        return data
      }
    })
    if(user?.uid===account.uid && user.stats.battle.listed) await sync(user)
  }
  async function daily(header,date,set,body){
    const s=session(header)
    if(!s && !body) return null
    if(!s) fail(401,'Please sign in.')
    const user=await edit(s.id,data=>{
      if(!allowed(data,s)){
        if(body) fail(401,'Please sign in again.')
        return
      }
      if(!body) return
      if(body.action==='visibility' && typeof body.listed==='boolean'){
        data.dailyListed=body.listed
      }else if(body.action==='guess'){
        if(data.daily && data.daily.date!==date) achievements.record(data.stats,data.daily.rounds,data.daily.date)
        require('./daily').submit(data,date,set,body,fail)
        achievements.record(data.stats,data.daily.rounds,date)
        if(data.daily.rounds.length<5) return data
      }else fail(400,'Invalid action.')
      const stats=data.stats.battle
      stats.everListed=!!(stats.everListed||data.dailyListed)
      stats.revision=(stats.revision||0)+1
      return data
    })
    if(!allowed(user,s)) return null
    const progress=user.daily?.date===date?user.daily:{rounds:[],score:0}
    if(body?.action==='visibility'||(progress.rounds.length===5 && user.dailyListed)) await sync(user)
    return {name:user.name,listed:!!user.dailyListed,rounds:progress.rounds,score:progress.score,
      awards:achievements.snapshot(user,date)}
  }
  async function request(body,header){
    const {action,name,password,avatar}=body
    if(action==='register'||action==='login'){
      if(typeof name!=='string'||!/^[a-zA-Z0-9_]{3,16}$/.test(name))
        fail(400,'Use 3–16 letters, numbers or underscores.')
      if(typeof password!=='string'||password.length<15||password.length>128)
        fail(400,'Use a passphrase of 15–128 characters.')
      if(action==='register' && store===storage && require('./storage').enabled() && process.env.KG_ACCOUNTS_RESTORED!=='yes')
        fail(503,'New profiles are paused while we restore existing accounts.')
      const id=hash(name.toLowerCase())
      const secret=random()
      const data=await edit(id,async old=>{
        const now=Date.now()
        if(action==='register' && (old || name.toLowerCase()===process.env.KG_ADMIN_NAME)) fail(409,'That username is taken.')
        if(old?.blockedUntil>now) fail(429,'Too many attempts. Wait 10 minutes.')
        const salt=old?.salt||random()
        const key=await passwordKey(password,salt)
        if(action==='login' && (!old || !timingSafeEqual(Buffer.from(old.key,'hex'),key))){
          if(!old) fail(401,'Check your username and password.')
          old.failed=(old.failed||0)+1
          if(old.failed>=5){old.blockedUntil=now+600000;old.failed=0}
          return old
        }
        const empty=()=>({games:0,best:0,wins:0,pins:0,metres:0})
        const user=old||{uid:random(),name,salt,key:key.toString('hex'),avatar:0,sessions:[],
          history:[],stats:{solo:empty(),battle:empty()}}
        user.failed=0
        user.sessions=user.sessions.filter(s=>s.until>now).slice(-4)
        user.sessions.push({key:hash(secret),until:now+ttl*1000})
        return user
      })
      if(!allowed(data,{digest:hash(secret)})) fail(401,'Check your username and password.')
      return {user:publicData(data),cookie:cookie(id+'.'+secret)}
    }
    const s=session(header)
    if(!s && action==='logout') return {user:null,cookie:cookie('',0)}
    if(!s) fail(401,'Please sign in again.')
    if(action==='delete'){
      const snapshot=await store.read(s.id)
      if(!allowed(snapshot?.data,s)) fail(401,'Please sign in again.')
      if(body.confirm!==snapshot.data.name) fail(400,'Enter your username exactly to confirm.')
      const stats=snapshot.data.stats.battle
      if(stats.everListed){
        snapshot.data.dailyListed=false
        stats.listed=false
        stats.revision++
        await sync(snapshot.data)
      }
      await store.remove(s.id,snapshot.etag)
      return {user:null,cookie:cookie('',0)}
    }
    const data=await edit(s.id,user=>{
      if(!allowed(user,s)){
        if(action==='logout') return
        fail(401,'Please sign in again.')
      }
      if(action==='logout') user.sessions=user.sessions.filter(v=>v.key!==s.digest)
      else if(action==='ranking' && typeof body.listed==='boolean'){
        const stats=user.stats.battle
        stats.listed=body.listed
        stats.everListed=stats.everListed||body.listed
        stats.revision=(stats.revision||0)+1
      }
      else if(action==='avatar' && Number.isInteger(avatar) && avatar>=0 && avatar<6) user.avatar=avatar
      else if(action==='solo'){
        const {rounds,mode,gameId}=body
        if(typeof gameId!=='string'||!/^[a-f0-9-]{36}$/.test(gameId)||
          typeof mode!=='string'||!/^(Mixed|Campus|Kattangal) · (Sprint|Classic)$/.test(mode)||
          !Array.isArray(rounds)||rounds.length!==5||rounds.some(n=>n!==null&&(!Number.isFinite(n)||n<0||n>21000000)))
          fail(400,'Invalid result.')
        const {points}=require('./game')
        const record=result('solo',gameId,mode,rounds.map(distance=>({distance,score:distance===null?0:points(distance)})),'Practice')
        if(!addResult(user,record)) return
      } else fail(400,'Invalid request.')
      return user
    })
    if(action==='ranking') await sync(data)
    return action==='logout'?{user:null,cookie:cookie('',0)}:{user:publicData(data)}
  }
  return {identify,request,battle,daily}
}
module.exports={...service(),service,AccountError,publicData}
