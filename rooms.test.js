const assert=require('node:assert/strict')
const {test}=require('node:test')
const game=require('./rooms')
test('five shared rounds, server clock, hidden pins, locked guesses, winner and expiry',()=>{
  const room=game.create('a',0)
  assert.throws(()=>game.apply(room,'a',{type:'start'},1))
  game.apply(room,'b',{type:'join'},1)
  assert.throws(()=>game.apply(room,'b',{type:'start'},1))
  game.apply(room,'a',{type:'start'},10)
  assert.equal(new Set(room.targets.map(String)).size,5)
  assert.throws(()=>game.apply(room,'c',{type:'join'},12))
  assert.equal(game.apply(room,'b',{type:'join'},12),false)
  room.targets.forEach(([lat,lng],index)=>{
    const t=10+index*48000
    const msg={type:'guess',index,lat,lng,score:99999}
    assert.deepEqual(game.view(room,'b',t).target,[lat,lng])
    assert.throws(()=>game.apply(room,'a',msg,t+9999))
    assert.throws(()=>game.apply(room,'a',{...msg,lat:91},t+10000))
    game.apply(room,'a',msg,t+10001)
    assert.throws(()=>game.apply(room,'a',msg,t+10002))
    const hidden=game.view(room,'b',t+15000)
    assert.equal(hidden.target,undefined)
    assert.equal(hidden.players[0].rounds.length,index)
    assert.throws(()=>game.apply(room,'b',msg,t+40000))
    const scores=game.view(room,'a',t+40001)
    assert.equal(scores.players[0].total,(index+1)*5000)
    assert.equal(scores.players[1].total,0)
  })
  assert.equal(game.view(room,'a',240010).phase,'final')
  assert.throws(()=>game.view(room,'a',901000))
})
test('real sockets share a lobby and reconnect to the correct seat',async t=>{
  const server=require('./api/rooms')
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const url='ws://127.0.0.1:'+server.address().port
  const make=async()=>{
    const ws=new WebSocket(url)
    t.after(()=>ws.close())
    await new Promise(resolve=>ws.onopen=resolve)
    return ws
  }
  const next=ws=>new Promise(resolve=>ws.onmessage=e=>resolve(JSON.parse(e.data)))
  const a=await make(), b=await make()
  const token=crypto.randomUUID()
  a.send(JSON.stringify({type:'create',token:crypto.randomUUID()}))
  const {code}=await next(a)
  const join=JSON.stringify({type:'join',token,code})
  b.send(join)
  const [x,y]=await Promise.all([next(a),next(b)])
  assert.equal(x.players.length,2)
  assert.equal(y.me,1)
  b.close()
  const c=await make()
  c.send(join)
  assert.equal((await next(c)).me,1)
})

test('last of three locks advances every round and preserves the full review',()=>{
  const room=game.create('a',0)
  for(const key of ['b','c']) game.apply(room,key,{type:'join'},0)
  game.apply(room,'a',{type:'start'},0)
  let start=0
  for(let index=0;index<5;index++){
    const msg={type:'guess',index,lat:11.32,lng:75.935}
    const last=start+12500
    game.apply(room,'b',msg,start+10000)
    game.apply(room,'a',msg,start+11000)
    assert.equal(game.view(room,'a',last-1).phase,'guess')
    game.apply(room,'c',msg,last)
    for(const key of room.players){
      const v=game.view(room,key,last)
      assert.equal(v.phase,'review')
      assert.equal(v.end,last+8000)
      assert.equal(v.players[0].rounds.length,index+1)
    }
    assert.throws(()=>game.apply(room,'a',msg,last+1))
    start=last+8000
    assert.equal(game.view(room,'a',start-1).phase,'review')
    assert.equal(game.view(room,'a',start).phase,index===4?'final':'study')
  }
})
