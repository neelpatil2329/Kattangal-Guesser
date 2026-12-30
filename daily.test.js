const {test}=require('node:test')
const assert=require('node:assert/strict')
const {service}=require('./accounts')
const {project,rank}=require('./rankings')
const {day,board}=require('./daily')
const set=Array.from({length:5},(_,i)=>({target:[11+i/100,75],image:'clue'+i}))
test('IST day and ties',()=>{
  assert.equal(day(Date.parse('2027-01-02T18:29:59Z')),'2027-01-02')
  assert.equal(day(Date.parse('2027-01-02T18:30:00Z')),'2027-01-03')
  const rows=[9,10,10].map((score,i)=>({daily:{name:String(i),date:'today',score}}))
  assert.deepEqual(board(rows,'today').map(p=>p.rank),[1,1,3])
  assert.deepEqual(board(rows,'tomorrow'),[])
})
test('one saved attempt across tabs and devices, server scores, visibility, reset and deletion',async()=>{
  let snapshot
  const rows={}
  const auth=service({
    async read(){return structuredClone(snapshot)},
    async save(id,data,etag){
      if(etag!==snapshot?.etag) return false
      snapshot={data:structuredClone(data),etag:(etag||0)+1}
      return true
    },
    async remove(){snapshot=null}
  },async user=>project(rows,user))
  const credentials={name:'Tester',password:crypto.randomUUID()}
  const {cookie}=await auth.request({...credentials,action:'register'})
  const second=(await auth.request({...credentials,action:'login'})).cookie
  const date='2027-01-01'
  const play=(index,other={})=>auth.daily(cookie,date,set,{date,action:'guess',index,lat:11+index/100,lng:75,score:999999,...other})
  const show=listed=>auth.daily(cookie,date,set,{action:'visibility',listed})
  await assert.rejects(auth.daily(null,date,set,{action:'guess'}),{status:401})
  await assert.rejects(play(1),{status:409})
  await assert.rejects(play(0,{lat:99}),{status:400})
  const race=await Promise.allSettled([play(0),play(0)])
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1)
  assert.equal((await auth.daily(second,date,set)).score,5000)
  for(let i=1;i<5;i++) await play(i)
  assert.deepEqual((await auth.daily(second,date,set)).awards,{perfect:true,close:5,current:1,best:1})
  await assert.rejects(play(4),{status:409})
  await assert.rejects(play(5),{status:409})
  assert.deepEqual(board(rows,date),[])
  await show(true)
  assert.deepEqual(board(rows,date),[{rank:1,name:'Tester',score:25000}])
  assert.deepEqual(rank(rows),[])
  await show(false)
  assert.deepEqual(board(rows,date),[])
  await show(true)
  assert.equal((await auth.daily(second,'2027-01-02',set)).rounds.length,0)
  const tomorrow='2027-01-02'
  for(let index=0;index<5;index++){
    const p=await auth.daily(second,tomorrow,set,{action:'guess',index,lat:11,lng:75,date:tomorrow})
    assert.equal(p.awards.current,index===4?2:1)
  }
  assert.equal((await auth.identify(cookie)).stats.awards.best,2)
  await auth.request({action:'delete',confirm:credentials.name},cookie)
  assert.deepEqual(board(rows,date),[])
})
test('concurrent starts share one ordered set and withdrawn photos stay private',async()=>{
  const {load}=require('./daily')
  let file
  const store={
    get:()=>file,
    put(path,stream,options){
      assert.equal(options.allowOverwrite,false)
      if(file) throw Error('already created')
      file={stream}
    }
  }
  const items=set.map((p,i)=>({image:p.image,version:String(i),lat:p.target[0],lng:p.target[1]}))
  const today=()=>load('2027-01-01',store,async()=>items)
  const [a,b]=await Promise.all([today(),today()])
  assert.equal(a.length,5)
  assert.deepEqual(a,b)
  items.reverse()
  assert.deepEqual(a,await today())
  items.pop()
  assert.deepEqual(await today(),[])
})
