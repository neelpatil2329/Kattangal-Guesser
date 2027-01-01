const {test}=require('node:test')
const assert=require('node:assert/strict')
const library=require('./library')
const rooms=require('./rooms')
const api=require('./api/photos')
const items=Array.from({length:5},(_,i)=>({version:'v'+i,image:'i'+i,title:'Gate '+i,lat:11.32+i*.001,lng:75.93,published:true}))
test('five distinct public spots required',()=>{
  assert.deepEqual(library.select([...items.slice(0,4),items[0]]),[])
  assert.equal(library.select(items).length,5)
})
test('public API keeps drafts private and battle identifiers cannot request answers',async()=>{
  const {gzipSync}=require('node:zlib')
  const draft={...items[0],published:false,image:'private',version:'secret'}
  const catalog=gzipSync(JSON.stringify([...items,draft]))
  library.published=()=>library.decode(catalog)
  library.read=async path=>path
  async function call(query={},body,status=200){
    const res={code:200,status(code){this.code=code;return this},setHeader(){},json:x=>x,end:x=>x}
    const result=await api({method:body?'POST':'GET',query,body},res)
    assert.equal(res.code,status)
    return result
  }
  const {rounds}=await call()
  assert.deepEqual(rounds.sort(),items.map(i=>i.version))
  await call({photo:'private'},null,404)
  await call({photo:'secret'},null,404)
  assert.equal(await call({photo:'i0'}),'i0.jpg')
  assert.equal(await call({photo:'v0'}),'i0.jpg')
  await call({},{version:'i0',lat:11,lng:75},404)
  await call({},{version:'v0'},400)
  assert.deepEqual((await call({},{version:'v0',lat:11,lng:75})).target,[11.32,75.93])
})
test('both players share five clues, answers only on review, early finish and rematch',()=>{
  const room=rooms.create('a',0)
  rooms.apply(room,'b',{type:'join'},1)
  rooms.apply(room,'b',{type:'ready'},2)
  const photos=library.select(items)
  let t=10
  rooms.apply(room,'a',{type:'start'},t,t,photos)
  for(const [index,photo] of photos.entries()){
    for(const key of room.players){
      const study=rooms.view(room,key,t)
      assert.equal(study.end,t+15000)
      assert.equal(rooms.view(room,key,t+14999).phase,'study')
      assert.equal(rooms.view(room,key,t+15000).phase,'guess')
      assert.equal(study.photo,photo.image)
      assert.equal(study.target,undefined)
      const guess=rooms.view(room,key,t+15001)
      assert.equal(guess.photo,photo.image)
      assert.equal(guess.target,undefined)
      rooms.apply(room,key,{type:'guess',index,lat:photo.target[0],lng:photo.target[1]},t+15001)
    }
    assert.deepEqual(rooms.view(room,'a',t+15002).target,photo.target)
    assert.equal(rooms.view(room,'a',t+15002).nextPhoto,photos[index+1]?.image)
    t+=23001
  }
  assert.equal(rooms.view(room,'a',t).phase,'final')
  assert.equal(rooms.view(room,'a',t).players[0].total,25000)
  for(const key of room.players) rooms.apply(room,key,{type:'rematch'},t+1)
  assert.deepEqual(room.photos,[])
})

test('each level requires five distinct matching photos, while Mixed includes every level',()=>{
  const pool=items.map(p=>({...p,difficulty:'Easy'}))
  const hard=items.map(p=>({...p,difficulty:'Hard',version:'hard-'+p.version,lat:p.lat+1}))
  pool.push(...hard,hard[0],{...items[0],difficulty:'Medium'})
  assert.deepEqual(library.counts(pool),{Mixed:10,Easy:5,Medium:1,Hard:5})
  assert.deepEqual(library.select(pool,'Medium'),[])
  assert.deepEqual(library.select(pool,'Hard').map(p=>p.version).sort(),hard.map(p=>p.version))
  assert.throws(()=>library.select(pool,'Other'),/Invalid difficulty/)
})
test('only the host can select difficulty and a filtered match cannot fall back silently',()=>{
  const room=rooms.create('a',0)
  rooms.apply(room,'b',{type:'join'},1)
  rooms.apply(room,'b',{type:'ready'},2)
  const change={type:'difficulty',level:'Hard'}
  assert.throws(()=>rooms.apply(room,'b',change,3),/Invalid difficulty/)
  assert.throws(()=>rooms.apply(room,'a',{...change,level:'Other'},3),/Invalid difficulty/)
  rooms.apply(room,'a',change,4)
  assert.equal(rooms.view(room,'b',5).difficulty,'Hard')
  assert.throws(()=>rooms.apply(room,'a',{type:'start'},6),/five distinct/)
  assert.equal(room.start,null)
  rooms.apply(room,'a',{type:'start'},7,7,library.select(items.map(p=>({...p,difficulty:'Hard'})),room.difficulty))
  assert.equal(room.photos.length,5)
  assert.throws(()=>rooms.apply(room,'a',change,8))
})
