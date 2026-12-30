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
      assert.equal(study.photo,photo.image)
      assert.equal(study.target,undefined)
      const guess=rooms.view(room,key,t+10001)
      assert.equal(guess.photo,photo.image)
      assert.equal(guess.target,undefined)
      rooms.apply(room,key,{type:'guess',index,lat:photo.target[0],lng:photo.target[1]},t+10001)
    }
    assert.deepEqual(rooms.view(room,'a',t+10002).target,photo.target)
    t+=18001
  }
  assert.equal(rooms.view(room,'a',t).phase,'final')
  assert.equal(rooms.view(room,'a',t).players[0].total,25000)
  for(const key of room.players) rooms.apply(room,key,{type:'rematch'},t+1)
  assert.deepEqual(room.photos,[])
})
