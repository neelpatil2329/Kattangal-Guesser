const accounts=require('../accounts')
const {randomUUID}=require('node:crypto')
const delay=require('node:timers/promises').setTimeout
const http = require('node:http')
const {WebSocketServer} = require('ws')
const game = require('../rooms')
const server = http.createServer((req,res)=>{res.writeHead(426);res.end('WebSocket required')})
const sockets = new WebSocketServer({server,maxPayload:1024})
const rooms = new Map()
const local = !process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN && !require('../storage').enabled()
const {gzipSync,gunzipSync}=require('node:zlib')
// Binary storage keeps large room snapshots independent of HTTP text compression.
const path = code=>'rooms-v2/'+code+'.bin'
async function read(code,verifyVersion=false) {
  if(local) return structuredClone(rooms.get(code))
  const {get,head} = await require('../storage')()
  // Read the canonical version BEFORE the body on retries. Any intervening
  // write then invalidates ifMatch instead of letting a stale snapshot win.
  const version=verifyVersion ? (await head(path(code))).etag : null
  const file=await get(path(code),{access:'private',useCache:false})
  if(!file) return null
  const bytes=Buffer.from(await new Response(file.stream).arrayBuffer())
  const room=JSON.parse(gunzipSync(bytes).toString('utf8'))
  game.upgrade(room)
  return {room,etag:version||file.blob.etag}
}
async function write(code,room,etag) {
  if(local) {
    if(rooms.get(code)?.etag!==etag) return false
    rooms.set(code,{room:structuredClone(room),etag:(etag||0)+1})
    return true
  }
  const {put,BlobPreconditionFailedError}=await require('../storage')()
  try {
    await put(path(code),gzipSync(JSON.stringify(room)),{access:'private',addRandomSuffix:false,
      allowOverwrite:!!etag,ifMatch:etag,contentType:'application/octet-stream'})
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
  const {list,del}=await require('../storage')()
  const page=await list({prefix:'rooms-v',limit:100,cursor})
  cursor=page.hasMore?page.cursor:undefined
  const stale=page.blobs.filter(b=>/^rooms-v[12]\//.test(b.pathname) && Date.now()-new Date(b.uploadedAt).getTime()>3600000)
  if(stale.length) await del(stale.map(b=>b.url))
}
function send(ws,data) {
  if(ws.readyState===1) ws.send(JSON.stringify(data))
}
async function publish(code,room) {
  // Scores, visible guesses and the clock are identical for every seat.
  // Build the public snapshot once, then attach only each recipient's seat.
  let saving,state,signature
  for(const ws of sockets.clients) {
    if(ws.code!==code || ws.readyState!==1) continue
    const me=room.players.indexOf(ws.key)
    if(me<0) continue
    if(!state){
      state=game.view(room,ws.key,Date.now())
      signature=JSON.stringify({...state,now:0,me:0})
    }
    if(state.phase==='final' && ws.saved!==room.start && room.accounts && !saving) {
      const match=code+'-'+room.start
      const jobs=Object.entries(room.accounts).map(([i,account])=>
        accounts.battle(account,match,state.players,Number(i),room.start))
      saving=Promise.all(jobs).then(()=>{
        for(const peer of sockets.clients) if(peer.code===code) peer.saved=room.start
      }).catch(()=>console.warn('Retrying profile update'))
    }
    if(ws.last!==signature || ws.lastSeat!==me) {
      ws.last=signature
      ws.lastSeat=me
      send(ws,{code,...state,me})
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
// Combine simultaneous locks or votes into one versioned write per instance.
const batches=new Map()
function batchAction(ws,msg,received){
  const code=ws.code
  return new Promise((resolve,reject)=>{
    if(!batches.has(code)){
      const items=[]
      batches.set(code,items)
      setTimeout(()=>{
        batches.delete(code)
        serial(code,async()=>{
          for(let attempt=0;attempt<8;attempt++){
            if(attempt) await delay(50*attempt+Math.random()*100)
            const saved=await read(code,attempt>=3)
            if(!saved) throw Error('Room not found')
            const {room}=saved
            let changed=false
            const errors=new Map()
            for(const item of items){
              const {ws,msg,received}=item
              try{
                const id=room.players.indexOf(ws.key)
                if(room.connections?.[id]?.connection!==ws.connection) throw Error('Room opened in another tab')
                if(game.apply(room,ws.key,msg,received,Date.now())) changed=true
              }catch(e){errors.set(item,e)}
            }
            if(changed && !await write(code,room,saved.etag)) continue
            for(const item of items) if(!errors.has(item)) item.ws.last=null
            await publish(code,room)
            for(const item of items){
              if(errors.has(item)) item.reject(errors.get(item))
              else item.resolve()
            }
            return
          }
          throw Error('Room busy. Try again')
        }).catch(e=>items.forEach(item=>item.reject(e)))
      },100)
    }
    batches.get(code).push({ws,msg,received,resolve,reject})
  })
}
async function handle(ws,msg) {
  const received=Date.now()
  if(ws.code && (msg.type==='guess'||msg.type==='rematch')) return batchAction(ws,msg,received)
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
  const library=require('../library')
  const catalogue=msg.type==='start'&&!local?await library.published():[]
  await serial(code,async()=>{
    for(let attempt=0;attempt<8;attempt++) {
      if(attempt) await delay(Math.min(800,50*2**attempt)+Math.random()*100)
      const saved=await read(code,attempt>0 && !creating)
      if(creating && saved) throw Error('Try creating again')
      if(!creating && !saved) throw Error('Room not found')
      const room=creating ? game.create(key,Date.now(),msg.profile) : saved.room
      const seat=room.connections?.[room.players.indexOf(key)]
      if(!joining && seat && seat.connection!==ws.connection) throw Error('Room opened in another tab')
      const leaving=msg.type==='leave'
      const photos=msg.type==='start'?library.select(catalogue,room.difficulty):[]
      const changed=leaving ? game.disconnect(room,key,ws.connection,Date.now(),msg.explicit)
        : creating || game.apply(room,key,msg,Date.now(),Date.now(),photos)
      if(leaving && !changed) return
      if(joining) game.connect(room,key,ws.connection)
      if(changed && joining && ws.account){
        room.accounts ??= {}
        const {id,uid}=ws.account
        if(Object.values(room.accounts).some(a=>a.uid===uid)) throw Error('Already in this room on another seat')
        room.accounts[room.players.indexOf(key)]={id,uid}
      }
      if((changed||joining) && !await write(code,room,saved?.etag)) continue
      if(joining){
        for(const peer of sockets.clients){
          if(peer!==ws && peer.code===code && peer.key===key) peer.close(4002,'Session moved')
        }
      }
      if(creating) sweep().catch(()=>console.warn('Room cleanup deferred'))
      if(joining) ws.supportsReactions=msg.reactions===true
      ws.key=key
      ws.code=code
      await publish(code,room)
      if(joining && ws.readyState!==1) void handle(ws,{type:'leave'}).catch(()=>{})
      return
    }
    throw Error('Room busy. Try again')
  })
}
sockets.on('connection',(ws,req)=>{
  ws.connection=randomUUID()
  if(req.headers.origin==='https://'+req.headers.host) ws.authCookie=req.headers.cookie
  const idle=setTimeout(()=>{if(!ws.code) ws.close()},15000)
  ws.on('error',()=>ws.terminate())
  let alive=true
  ws.on('pong',()=>{alive=true})
  const ping=setInterval(()=>{
    if(!alive) return ws.terminate()
    alive=false
    if(ws.readyState===1) ws.ping()
  },8000)
  ws.on('close',code=>{
    clearInterval(ping)
    clearTimeout(idle)
    if(ws.code && code!==4001 && code!==4002)
      handle(ws,{type:'leave',explicit:code===4003}).catch(()=>console.warn('Disconnect update failed'))
  })
  ws.on('message',async data=>{
    let msg
    try { msg=JSON.parse(data) } catch { return send(ws,{error:'Invalid message'}) }
    if(msg?.type==='leave') {
      if(!ws.code) return
      try {
        await handle(ws,{type:'leave',explicit:true})
        ws.close(4003,'Left room')
      } catch { ws.close(4003,'Left room') }
      return
    }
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
      send(ws,{error:safe.test(e.message)?e.message:'Could not update the room. Try again later or play map practice.'})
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
        else if(saved) await (await require('../storage')()).del(path(code),{ifMatch:saved.etag})
      } else await publish(code,saved.room)
    }).catch(()=>{})
  }
},1000).unref()
module.exports=server
if(require.main===module) server.listen(8192,'127.0.0.1')
