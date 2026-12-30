const assert=require('node:assert/strict')
const url=process.argv[2]||'ws://127.0.0.1:8192'
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const clients=[]
const count=Number(process.argv[3]||2)
function connect(type,code){
  const ws=new WebSocket(url)
  clients.push(ws)
  ws.onopen=()=>ws.send(JSON.stringify({type,code,token:crypto.randomUUID(),profile:{name:'TestPlayer'+clients.length}}))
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
  const both=predicate=>wait(()=>clients.every(c=>c.data&&predicate(c.data)))
  for(let i=1;i<count;i++){
    const guest=connect('join',a.data.code)
    await wait(()=>guest.data)
    await sleep(400)
    guest.send('{"type":"ready"}')
    await wait(()=>guest.data.players[i].ready)
  }
  const b=clients[1]
  await both(d=>d.players.length===count && d.players.every(p=>p.ready))
  a.send('{"type":"start"}')
  for(let i=0;i<5;i++){
    await both(d=>d.index===i&&d.phase==='guess')
    for(const [j,ws] of clients.entries()) ws.send(JSON.stringify({type:'guess',match:ws.data.match,index:i,lat:11.321234567891234+i*.00001+j*.000321321,lng:75.93567890123456+i*.00001-j*.000413243}))
    await both(d=>d.phase==='review')
    assert.ok(clients.every(c=>c.data.players.every(p=>p.rounds[i].pin)),'Missing pin in round '+(i+1))
    console.log('review',i+1)
  }
  await both(d=>d.phase==='final')
  console.log('final')
  a.send(JSON.stringify({type:'rematch',vote:true,match:a.data.match}))
  await both(d=>d.players[0].vote)
  console.log('both received invitation')
  for(const guest of clients.slice(1)) guest.send(JSON.stringify({type:'rematch',vote:true,match:guest.data.match}))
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
