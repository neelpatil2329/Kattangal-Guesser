const test=require('node:test')
const assert=require('node:assert/strict')
const {record,snapshot}=require('./achievements')
const rounds=Array.from({length:5},()=>({distance:50,score:4353}))
function profile(){return {stats:{battle:{best:0,wins:0}}}}
test('misses and solo scores cannot earn accuracy or perfect pin badges',()=>{
  const user=profile()
  user.stats.solo={best:25000}
  record(user.stats,[...rounds.slice(1),{distance:null,score:0}])
  assert.deepEqual(snapshot(user),{close:4,perfect:false,current:0,best:0})
  record(user.stats,[...rounds.slice(1),{distance:0,score:4999}])
  assert.equal(snapshot(user).perfect,false)
  assert.equal(snapshot(user).close,5)
  record(user.stats,[{distance:0,score:5000}])
  assert.equal(snapshot(user).perfect,true)
  assert.equal(snapshot(user).close,5)
  assert.equal(snapshot(user).current,0)
})
test('consecutive finishes cross years and ignore duplicates, partial days and old dates',()=>{
  const user=profile()
  for(const date of ['2026-12-31','2027-01-01','2027-01-01','2027-01-02','2027-01-01']){
    record(user.stats,rounds,date)
  }
  record(user.stats,rounds.slice(1),'2027-01-03')
  assert.equal(snapshot(user,'2027-01-03').current,3)
  assert.equal(snapshot(user,'2027-01-04').current,0)
  record(user.stats,rounds,'2027-01-04')
  assert.deepEqual(snapshot(user,'2027-01-04'),{close:5,perfect:false,current:1,best:3})
  for(let d=5;d<=10;d++) record(user.stats,rounds,'2027-01-'+String(d).padStart(2,'0'))
  assert.equal(snapshot(user,'2027-01-11').best,7)
  assert.equal(snapshot(user,'2027-01-12').current,0)
})
test('legacy accounts recover their latest daily completion and proven perfect games',()=>{
  const user=profile()
  user.daily={date:'2027-01-02',rounds}
  user.stats.battle.best=25000
  assert.deepEqual(snapshot(user,'2027-01-02'),{close:5,perfect:true,current:1,best:1})
  assert.equal(user.stats.awards,undefined)
})
