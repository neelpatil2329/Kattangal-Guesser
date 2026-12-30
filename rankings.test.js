const {test}=require('node:test')
const assert=require('node:assert/strict')
const {service}=require('./accounts')
const {week,rank,project,record}=require('./rankings')
const monday=Date.parse('2027-01-04T00:00:00+05:30')
test('Monday IST boundary, ties and late results',()=>{
  const stats={}
  record(stats,{score:5000,outcome:'Win'},monday-1)
  assert.equal(stats.weekly.start,monday-7*86400000)
  record(stats,{score:3500,outcome:'Tie'},monday)
  record(stats,{score:6000,outcome:'Win'},monday-1)
  assert.deepEqual(stats.weekly,{start:monday,games:1,wins:0,best:3500})
  const rows=['C','B','A','D'].map((name,i)=>({name,games:3,best:i===3?15000:14000,wins:i===0?0:1,weekly:stats.weekly}))
  assert.deepEqual(rank(rows).map(p=>[p.name,p.rank,p.rate]),[['D',1,33],['A',2,33],['B',2,33],['C',4,0]])
  assert.deepEqual(rank(rows,week(monday-1)),[])
  assert.equal(rank(rows,monday).length,4)
})
test('private by default, verified matches only, retries, removal and deletion',async()=>{
  const rows={}
  let snapshot
  const auth=service({
    async read(){return structuredClone(snapshot)},
    async save(id,data,etag){
      if(etag!==snapshot?.etag) return false
      snapshot={data:structuredClone(data),etag:(etag||0)+1}
      return true
    },
    async remove(){snapshot=null}
  },async user=>project(rows,user))
  const {cookie}=await auth.request({action:'register',name:'Tester',password:crypto.randomUUID()})
  const user=await auth.identify(cookie)
  const players=[{total:5000,rounds:[{distance:0,score:5000}]},{total:0,rounds:[]}]
  await auth.battle(user,'first',players,0,monday-1)
  assert.deepEqual(rows,{})
  await auth.request({action:'solo',mode:'Mixed · Classic',gameId:crypto.randomUUID(),rounds:[0,0,0,0,0]},cookie)
  await auth.request({action:'ranking',listed:true,best:25000},cookie)
  assert.equal(rank(rows)[0].best,5000)
  for(let i=0;i<2;i++) await auth.battle(user,'second',players,1,monday)
  assert.deepEqual(rank(rows),[{rank:1,name:'Tester',best:5000,games:2,wins:1,rate:50}])
  assert.equal(rank(rows,monday)[0].games,1)
  const stale=structuredClone(snapshot.data)
  await auth.request({action:'ranking',listed:false},cookie)
  assert.equal(project(rows,stale),false)
  assert.deepEqual(rank(rows),[])
  await auth.request({action:'ranking',listed:true},cookie)
  assert.equal(rank(rows).length,1)
  await auth.request({action:'delete',confirm:'Tester'},cookie)
  assert.deepEqual(rank(rows),[])
})
