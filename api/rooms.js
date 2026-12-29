const accounts=require('../accounts')
const http = require('node:http')
const {WebSocketServer} = require('ws')
const game = require('../rooms')
const server = http.createServer((req,res)=>{res.writeHead(426);res.end('WebSocket required')})
const sockets = new WebSocketServer({server,maxPayload:1024})
const rooms = new Map()
const local = !process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN
const path = code=>'rooms-v1/'+code+'.json'
async function read(code) {
  if(local) return structuredClone(rooms.get(code))
  const {get} = await import('@vercel/blob')
  const file=await get(path(code),{access:'private',useCache:false})
  if(!file) return null
  const room=await new Response(file.stream).json()
  game.upgrade(room)
  return {room,etag:file.blob.etag}
}
async function write(code,room,etag) {
  if(local) {
    if(rooms.get(code)?.etag!==etag) return false
    rooms.set(code,{room:structuredClone(room),etag:(etag||0)+1})
    return true
  }
  const {put,BlobPreconditionFailedError}=await import('@vercel/blob')
  try {
    await put(path(code),JSON.stringify(room),{access:'private',addRandomSuffix:false,
      allowOverwrite:!!etag,ifMatch:etag,contentType:'application/json'})
    return true
  } catch(e) {
    if(e instanceof BlobPreconditionFailedError) return false
    throw e
  }
}
// Disconnected rooms have no running timer. Sweep only old multiplayer files.
let cursor
async function sweep() {
  if(local) {
    for(const [id,saved] of rooms) if(saved.room.expires<Date.now()) rooms.delete(id)
    return
  }
  const {list,del}=await import('@vercel/blob')
  const page=await list({prefix:'rooms-v1/',limit:100,cursor})
  cursor=page.hasMore?page.cursor:undefined
  const stale=page.blobs.filter(b=>Date.now()-new Date(b.uploadedAt).getTime()>3600000)
  if(stale.length) await del(stale.map(b=>b.url))
}
function send(ws,data) {
  if(ws.readyState===1) ws.send(JSON.stringify(data))
}
async function publish(code,room) {
  let saving
  for(const ws of sockets.clients) {
    if(ws.code!==code) continue
    const state=game.view(room,ws.key,Date.now())
    if(state.phase==='final' && ws.saved!==room.start && room.accounts && !saving) {
      const match=code+'-'+room.start
      const jobs=Object.entries(room.accounts).map(([i,account])=>
        accounts.battle(account,match,state.players,Number(i)))
      saving=Promise.all(jobs).then(()=>{
        for(const peer of sockets.clients) if(peer.code===code) peer.saved=room.start
      }).catch(()=>console.warn('Retrying profile update'))
    }
    const signature=JSON.stringify({...state,now:0})
    if(ws.last!==signature) {
      ws.last=signature
      send(ws,{code,...state})
    }
    // Never let a reaction refresh the map, clock or pending guess.
    if(!ws.supportsReactions) continue
    ws.seen ??= {}
    for(const [id,event] of Object.entries(room.reactions||{})) {
      if(event.index!==state.index || state.now-event.at>=4000 || ws.seen[id]>=event.at) continue
      ws.seen[id]=event.at
      send(ws,{type:'reaction',id:Number(id),emoji:event.emoji,remaining:event.at+4000-state.now})

    }
  }
  await saving
}
const queues=new Map()
function serial(code,fn) {
  const task=(queues.get(code)||Promise.resolve()).then(fn)
  const tail=task.catch(()=>{}).finally(()=>{if(queues.get(code)===tail) queues.delete(code)})
  queues.set(code,tail)
  return task
}
async function handle(ws,msg) {
  const creating=msg.type==='create'
  const joining=creating||msg.type==='join'
  if(joining && ws.code) throw Error('Already in room')
  const code=creating ? game.code() : joining ? msg.code : ws.code
  if(typeof code!=='string'||!(/^[A-Z2-9]{6}$/).test(code)) throw Error('Enter a six-character code')
  const key=joining ? game.seat(msg.token) : ws.key
  if(joining && ws.authCookie){
    ws.account=await accounts.identify(ws.authCookie)
    ws.authCookie=null
  }
  await serial(code,async()=>{
    for(let attempt=0;attempt<5;attempt++) {
      const saved=await read(code)
      if(creating && saved) throw Error('Try creating again')
      if(!creating && !saved) throw Error('Room not found')
      const room=creating ? game.create(key,Date.now(),msg.profile) : saved.room
      const changed=creating || game.apply(room,key,msg,Date.now())
      if(changed && joining && ws.account){
        room.accounts ??= {}
        const {id,uid}=ws.account
        if(Object.values(room.accounts).some(a=>a.uid===uid)) throw Error('Already in this room on another seat')
        room.accounts[room.players.indexOf(key)]={id,uid}
      }
      if(changed && !await write(code,room,saved?.etag)) continue
      if(creating) sweep().catch(()=>console.warn('Room cleanup deferred'))
      if(joining) ws.supportsReactions=msg.reactions===true
      ws.key=key
      ws.code=code
      await publish(code,room)
      return
    }
    throw Error('Room busy. Try again')
  })
}
sockets.on('connection',(ws,req)=>{
  if(req.headers.origin==='https://'+req.headers.host) ws.authCookie=req.headers.cookie
  const idle=setTimeout(()=>{if(!ws.code) ws.close()},15000)
  ws.on('error',()=>ws.terminate())
  ws.on('close',()=>clearTimeout(idle))
  ws.on('message',async data=>{
    let msg
    try { msg=JSON.parse(data) } catch { return send(ws,{error:'Invalid message'}) }
    if(msg?.type==='react') {
      if(!ws.code || Date.now()<(ws.nextReaction||0)) return
      ws.nextReaction=Date.now()+2000
      try { await handle(ws,msg) } catch { send(ws,{type:'reactionFailed'}) }
      return
    }
    if(ws.busy || Date.now()<(ws.next||0)) return send(ws,{error:'Wait a moment'})
    ws.busy=true
    ws.next=Date.now()+150
    try {await handle(ws,msg)}
    catch(e) {
      const safe=/^(Room |Nickname taken|Invalid |Round closed|Game already|Only the host|Already |Waiting for|Unknown player|Try creating|Enter a six)/
      send(ws,{error:safe.test(e.message)?e.message:'Request failed. Try again.'})
    } finally {ws.busy=false}
  })
})
// Share one read per active room per instance, even when several players connect.
setInterval(()=>{
  const codes=new Set([...sockets.clients].map(ws=>ws.code).filter(Boolean))
  for(const code of codes) {
    if(queues.has(code)) continue
    serial(code,async()=>{
      const saved=await read(code)
      if(!saved || saved.room.expires<=Date.now()) {
        for(const ws of sockets.clients) if(ws.code===code) ws.close(4001,'Room expired')
        if(local) rooms.delete(code)
        else if(saved) await (await import('@vercel/blob')).del(path(code),{ifMatch:saved.etag})
      } else await publish(code,saved.room)
    }).catch(()=>{})
  }
},1000).unref()
module.exports=server
if(require.main===module) server.listen(8192,'127.0.0.1')
