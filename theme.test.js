const test=require('node:test')
const assert=require('node:assert/strict')
const phase=require('./theme')
test('automatic scene follows IST across midnight and at each boundary',()=>{
  for(const [time,expected] of [
    ['00:00','night'],['05:59','night'],['06:00','morning'],['09:59','morning'],
    ['10:00','day'],['16:59','day'],['17:00','sunset'],['18:59','sunset'],
    ['19:00','night'],['23:59','night']
  ]) assert.equal(phase(new Date('2027-01-02T'+time+':00+05:30')),expected,time)
  assert.equal(phase(new Date('2027-01-01T13:30:00Z')),'night')
})
