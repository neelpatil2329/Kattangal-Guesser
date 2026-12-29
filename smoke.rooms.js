const assert=require('node:assert/strict')
const url=process.argv[2] || 'ws://127.0.0.1:8192'
const connections=[]
function connect(msg) {
  const ws=new WebSocket(url)
  connections.push(ws)
  ws.onopen=()=>ws.send(JSON.stringify({...msg,reactions:true}))
  ws.onerror=e=>{console.error(e.message);process.exit(1)}
  ws.onmessage=e=>{
    const data=JSON.parse(e.data)
    if(data.type==='reaction') { ws.reaction=data; return }
    if(data.error) throw Error(data.error)
    ws.data=data
  }
  return ws
}
const wait=async test=>{
  for(let i=0;i<700;i++){
    if(test()) return
    await new Promise(resolve=>setTimeout(resolve,100))
  }
  throw Error('Timeout '+connections.map(ws=>ws.data?.phase))
}
async function main(){
  const a=connect({type:'create',profile:{name:'Pine',color:3},token:crypto.randomUUID()})
  await wait(()=>a.data)
  console.log('Created room')
  const join={type:'join',profile:{name:'River',color:3},token:crypto.randomUUID(),code:a.data.code}
  const b=connect(join)
  await wait(()=>a.data.players.length===2 && b.data)
  assert.equal(a.data.players[1].name,'River')
  assert.notEqual(a.data.players[0].color,b.data.players[1].color)
  await new Promise(resolve=>setTimeout(resolve,300))
  a.send(JSON.stringify({type:'duration',seconds:15}))
  b.send(JSON.stringify({type:'ready'}))
  await wait(()=>[a,b].every(ws=>ws.data.seconds===15 && ws.data.players[1].ready))
  console.log('Profiles, host timer and guest readiness verified')
  await new Promise(resolve=>setTimeout(resolve,250))
  a.send(JSON.stringify({type:'start'}))
  await wait(()=>a.data.phase==='study' && b.data.phase==='study')
  assert.deepEqual(a.data.target,b.data.target)
  const [lat,lng]=a.data.target
  console.log('Same study target')
  await wait(()=>a.data.phase==='guess' && b.data.phase==='guess')
  const timeout=a.data.end
  a.send(JSON.stringify({type:'react',index:0,emoji:'🔥'}))
  await wait(()=>b.reaction?.emoji==='🔥')
  assert.equal(b.reaction.id,0)
  assert.equal(b.data.end,timeout)
  console.log('Reaction received during guessing')
  for(const [id,ws] of [a,b].entries()) ws.send(JSON.stringify({type:'guess',index:0,lat:lat+id*.001,lng}))
  await wait(()=>[a,b].every(ws=>ws.data.players.every(p=>p.locked)))
  assert.ok([a,b].every(ws=>ws.data.phase==='review' && ws.data.now<timeout))
  console.log('Both guesses locked, early review verified')
  b.close()
  const c=connect(join)
  await wait(()=>c.data?.players[1].locked)
  console.log('Seat restored')
  await wait(()=>a.data.phase==='review' && c.data.phase==='review')
  c.send(JSON.stringify({type:'react',index:0,emoji:'👏'}))
  await wait(()=>a.reaction?.emoji==='👏')
  assert.equal(a.reaction.id,1)
  console.log('Reaction received during review')
  assert.deepEqual(a.data.players,c.data.players)
  assert.equal(a.data.players[0].total,5000)
  assert.ok(a.data.players[1].total<5000)
  console.log('Scores verified',a.data.players.map(p=>p.total))
}
main().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)})
