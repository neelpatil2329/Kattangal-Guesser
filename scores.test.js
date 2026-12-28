const test = require('node:test')
const assert = require('node:assert/strict')
const scores = require('./api/scores')
test('invalid submissions never reach storage',async()=>{
  const res={setHeader(){},status(n){this.code=n;return this},end(){}}
  for(const rounds of [null,[],[0,0,0,0,5001],[1,1,1,1,-1],[0,0,0,0,1.1]]){
    await scores({method:'POST',query:{mode:'Campus-30'},body:{rounds}},res)
    assert.equal(res.code,400)
  }
  await scores({method:'GET',query:{mode:'unknown'}},res)
  assert.equal(res.code,400)
  await scores({method:'DELETE',query:{mode:'Mixed-free'}},res)
  assert.equal(res.code,405)
})
