const assert=require('node:assert/strict')
const url=process.argv[2]||'ws://127.0.0.1:8192'
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const clients=[]
function connect(type,code){
  const ws=new WebSocket(url)
  clients.push(ws)
  ws.onopen=()=>ws.send(JSON.stringify({type,code,token:crypto.randomUUID()}))
  ws.onmessage=e=>{
    const data=JSON.parse(e.data)
    if(data.error) throw Error(data.error)
    ws.data=data
  }
  return ws
}
async function wait(predicate){
  for(let i=0;i<400;i++){
    if(predicate()) return
    await sleep(100)
  }
  throw Error('timeout '+clients.map(c=>c.data?.phase))
}
async function run(){
  const a=connect('create')
  await wait(()=>a.data)
  const b=connect('join',a.data.code)
  const both=predicate=>wait(()=>clients.every(c=>c.data&&predicate(c.data)))
  await both(d=>d.players.length===2)
  await sleep(400)
  b.send('{"type":"ready"}')
  await both(d=>d.players[1].ready)
  a.send('{"type":"start"}')
  for(let i=0;i<5;i++){
    await both(d=>d.index===i&&d.phase==='guess')
    for(const ws of clients) ws.send(JSON.stringify({type:'guess',index:i,lat:11.32,lng:75.935}))
    await both(d=>d.phase==='review')
    console.log('review',i+1)
  }
  await both(d=>d.phase==='final')
  console.log('final')
  a.send(JSON.stringify({type:'rematch',vote:true,match:a.data.match}))
  await both(d=>d.players[0].vote)
  console.log('both received invitation')
  b.send(JSON.stringify({type:'rematch',vote:true,match:b.data.match}))
  await both(d=>d.phase==='lobby')
  await sleep(350)
  a.send('{"type":"start"}')
  await both(d=>d.phase==='study'&&d.index===0)
  assert.ok(clients.every(c=>c.data.players.every(p=>p.total===0&&!p.vote)))
  console.log('second game started in same room with reset scores')
  b.send(JSON.stringify({type:'leave'}))
  await wait(()=>a.data.players[1].presence==='left')
  console.log('host received player departure')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>clients.forEach(c=>c.close()))
