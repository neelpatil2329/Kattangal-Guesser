const {randomInt,createHash} = require('node:crypto')
const {town,campus,chooseFive,distanceMetres,points} = require('./game')
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const names = ['Mango','Peacock','Coconut','Tiger','Monsoon','Lotus']
const code = () => Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
function seat(token) {
  if (typeof token !== 'string' || !/^[a-f0-9-]{36}$/.test(token)) throw Error('Invalid seat')
  return createHash('sha256').update(token).digest('hex')
}
function create(key,now) {
  return {expires:now+1200000,players:[key],start:null,guesses:[],targets:[]}
}
// Each round is 10 seconds of study, up to 30 of guessing and 8 of review.
function stage(room,now) {
  if(now>=room.expires) throw Error('Room expired')
  if(room.start===null) return {phase:'lobby',index:0,end:room.expires}
  let start=room.start
  for(let index=0;index<room.targets.length;index++) {
    const reveal=room.reveals?.[index] ?? start+40000
    if(now<start+10000) return {phase:'study',index,end:start+10000}
    if(now<reveal) return {phase:'guess',index,end:reveal}
    if(now<reveal+8000) return {phase:'review',index,end:reveal+8000}
    start=reveal+8000
  }
  return {phase:'final',index:room.targets.length-1,end:room.expires}
}
function apply(room,key,msg,now) {
  const {phase,index} = stage(room,now)
  const id = room.players.indexOf(key)
  if(msg.type==='join') {
    if(id>=0) return false
    if(phase!=='lobby') throw Error('Game already started')
    if(room.players.length>=names.length) throw Error('Room full')
    room.players.push(key)
    return true
  }
  if(id<0) throw Error('Unknown player')
  if(msg.type==='start') {
    if(id!==0 || phase!=='lobby') throw Error('Only the host can start')
    if(room.players.length<2) throw Error('Waiting for another player')
    room.start=now
    room.expires=now+900000
    room.targets=chooseFive([...town,...campus])
    room.guesses=room.targets.map(()=>({}))
    return true
  }
  if(msg.type!=='guess' || phase!=='guess' || msg.index!==index) throw Error('Round closed')
  if(room.guesses[index][id]) throw Error('Already locked')
  const {lat,lng} = msg
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)
    throw Error('Invalid pin')
  room.guesses[index][id]=[lat,lng]
  if(room.players.every((_,i)=>room.guesses[index][i])) {
    room.reveals ??= {}
    room.reveals[index]=now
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
    return {id,name:names[id],locked,rounds,total:rounds.reduce((n,r)=>n+r.score,0)}
  })
  return {phase,index,end,me,players,now,target:phase==='study'||reveal ? room.targets[index] : undefined,
    targets:phase==='final' ? room.targets : undefined}
}
module.exports={create,code,seat,apply,view}
