const {randomInt,createHash} = require('node:crypto')
const {town,campus,chooseFive,distanceMetres,points} = require('./game')
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const names = ['Mango','Peacock','Coconut','Tiger','Monsoon','Lotus']
const code = () => Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
function seat(token) {
  if (typeof token !== 'string' || !/^[a-f0-9-]{36}$/.test(token)) throw Error('Invalid seat')
  return createHash('sha256').update(token).digest('hex')
}
function profile(input={},others=[]) {
  const raw=input.name ?? ''
  if(typeof raw!=='string'||!/^[\p{L}\p{M}\p{N} _-]{0,16}$/u.test(raw)) throw Error('Invalid nickname. Use up to 16 letters, digits, spaces or dashes.')
  const used=name=>others.some(p=>p.name.toLowerCase()===name.toLowerCase())
  const name=raw.trim()||names.find(n=>!used(n))
  if(used(name)) throw Error('Nickname taken. Try another.')
  const ids=names.map((_,i)=>i)
  const free=ids.filter(i=>!others.some(p=>p.color===i))
  const color=free.includes(input.color)?input.color:free[0]
  return {name,color,avatar:ids.includes(input.avatar)?input.avatar:color,ready:!others.length,vote:false}
}
function create(key,now,input) {
  return {expires:now+1200000,players:[key],profiles:[profile(input)],seconds:30,start:null,guesses:[],targets:[]}
}
// Each round is 15 seconds of photo study (10 for maps), a configurable guess window and 8 of review.
function stage(room,now) {
  if(now>=room.expires) throw Error('Room expired')
  if(room.start===null) return {phase:'lobby',index:0,end:room.expires}
  const studyMs=room.photos?.length?15000:10000
  let start=room.start
  for(let index=0;index<room.targets.length;index++) {
    const reveal=room.reveals?.[index] ?? start+studyMs+(room.seconds??30)*1000
    if(now<start+studyMs) return {phase:'study',index,end:start+studyMs}
    if(now<reveal) return {phase:'guess',index,end:reveal}
    if(now<reveal+8000) return {phase:'review',index,end:reveal+8000}
    start=reveal+8000
  }
  return {phase:'final',index:room.targets.length-1,end:room.expires}
}
function presence(room,id,now) {
  const seat=room.connections?.[id]
  if(!seat) return 'online'
  if(seat.left) return 'left'
  if(seat.lost!=null) return now-seat.lost>=10000?'left':'reconnecting'
  return 'online'
}
function connect(room,key,connection) {
  const id=room.players.indexOf(key)
  if(id<0) throw Error('Unknown player')
  room.connections ??= {}
  room.connections[id]={connection}
}
function disconnect(room,key,connection,now,left=false) {
  const id=room.players.indexOf(key)
  const seat=room.connections?.[id]
  if(!seat || seat.connection!==connection || seat.left || seat.lost!=null) return false
  seat.lost=now
  seat.left=left
  room.profiles[id].vote=false
  return true
}
function apply(room,key,msg,now,processed=now,photos=[]) {
  const {phase,index} = stage(room,now)
  const id = room.players.indexOf(key)
  if(msg.type==='join') {
    if(id>=0) return false
    if(phase!=='lobby') throw Error('Game already started')
    if(room.players.length>=names.length) throw Error('Room full')
    room.profiles.push(profile(msg.profile,room.profiles))
    room.players.push(key)
    return true
  }
  if(id<0) throw Error('Unknown player')
  if(msg.type==='react') {
    if(!['study','guess','review'].includes(phase) || msg.index!==index) throw Error('Round closed')
    if(!['👏','😂','🔥','😮','😭','🎯'].includes(msg.emoji)) throw Error('Invalid reaction')
    room.reactions ??= {}
    if(now-room.reactions[id]?.at<2000) throw Error('Reaction cooldown')
    room.reactions[id]={emoji:msg.emoji,at:now,index}
    return true
  }
  if(phase==='lobby' && msg.type==='ready' && id>0) {
    room.profiles[id].ready=!room.profiles[id].ready
    return true
  }
  if(phase==='lobby' && msg.type==='difficulty'){
    if(id!==0 || !require('./library').levels.includes(msg.level)) throw Error('Invalid difficulty')
    room.difficulty=msg.level
    return true
  }
  if(phase==='lobby' && msg.type==='duration') {
    if(id!==0 || ![15,30,45,60].includes(msg.seconds)) throw Error('Invalid duration')
    room.seconds=msg.seconds
    return true
  }
  if(phase==='final' && msg.type==='rematch') {
    if(msg.match!==undefined && msg.match!==room.start) throw Error('Round closed')
    if(room.players.some((_,i)=>presence(room,i,now)!=='online')) throw Error('Waiting for all players to return')
    const vote=typeof msg.vote==='boolean'?msg.vote:!room.profiles[id].vote
    if(room.profiles[id].vote===vote) return false
    room.profiles[id].vote=vote
    if(room.profiles.every(p=>p.vote)) {
      Object.assign(room,{start:null,photos:[],guesses:[],targets:[],reveals:{},reactions:{},expires:now+1200000})
      room.profiles.forEach(p=>{p.vote=false;p.ready=true})
    }
    return true
  }
  if(msg.type==='start') {
    if(id!==0 || phase!=='lobby') throw Error('Only the host can start')
    if(room.players.length<2) throw Error('Waiting for another player')
    if(room.players.some((_,i)=>presence(room,i,now)!=='online')) throw Error('Waiting for all players to return')
    if(!room.profiles.every(p=>p.ready)) throw Error('Waiting for ready players')
    if((room.difficulty||'Mixed')!=='Mixed' && photos.length!==5)
      throw Error('Waiting for five distinct '+room.difficulty+' photos. Choose Mixed or another level.')
    room.start=now
    room.expires=now+900000
    room.photos=photos.map(p=>p.image)
    room.targets=photos.length===5?photos.map(p=>p.target):chooseFive([...town,...campus])
    room.guesses=room.targets.map(()=>({}))
    return true
  }
  if(msg.type!=='guess' || phase!=='guess' || msg.index!==index) throw Error('Round closed')
  if(msg.match!==undefined && msg.match!==room.start) throw Error('Round closed')
  if(room.guesses[index][id]) throw Error('Already locked')
  const {lat,lng} = msg
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)
    throw Error('Invalid pin')
  room.guesses[index][id]=[lat,lng]
  if(room.players.every((_,i)=>room.guesses[index][i])) {
    room.reveals ??= {}
    // Eligibility uses server receipt time. Review starts when the batch is processed.
    room.reveals[index]=processed
  }
  return true
}
function view(room,key,now) {
  const {phase,index,end}=stage(room,now)
  const me=room.players.indexOf(key)
  if(me<0) throw Error('Unknown player')
  const reveal = phase==='review'||phase==='final'
  const players=room.players.map((_,id)=>{
    const rounds = room.targets.slice(0,index+Number(reveal)).map((target,i)=>{
      const pin=room.guesses[i][id]
      const distance=pin ? distanceMetres(pin,target) : null
      return {pin,distance:pin ? Math.round(distance) : null,score:pin ? points(distance) : 0}
    })
    const locked = !!room.guesses[index]?.[id]
    return {id,...room.profiles[id],presence:presence(room,id,now),locked,rounds,total:rounds.reduce((n,r)=>n+r.score,0)}
  })
  return {phase,index,end,me,players,match:room.start,seconds:room.seconds,difficulty:room.difficulty||'Mixed',now,photo:phase==='study'||phase==='guess'?room.photos?.[index]:undefined,
    nextPhoto:phase==='review'?room.photos?.[index+1]:undefined,
    target:(phase==='study'&&!room.photos?.length)||reveal ? room.targets[index] : undefined,
    targets:phase==='final' ? room.targets : undefined}
}
// Old rooms used fixed labels and allowed the host to start immediately.
function upgrade(room) {
  room.seconds ??= 30
  room.profiles ??= room.players.map((_,i)=>({name:names[i],avatar:i,color:i,ready:true,vote:false}))
}
module.exports={connect,disconnect,create,code,seat,apply,view,upgrade}
