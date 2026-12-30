const assert = require('node:assert/strict')
const elements = {}
global.matchMedia=()=>({matches:true})
const element = () => ({
  classList:{toggle(){},remove(){}},
  setAttribute(k,v){this[k]=v}, replaceChildren(...items){this.items=items},
  scrollIntoView(){}, close(){}, showModal(){}
})
global.document = {
  getElementById:id => elements[id] ??= element(),
  createElement:element, addEventListener(){},
  body:{classList:{toggle(){},contains(){return false}}}
}
const saved = new Map()
global.localStorage = {getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)}
document.getElementById('area').value='Kattangal'
document.getElementById('timed').checked=false
let click,tick,time=0
Date.now=()=>time
global.setInterval=fn=>{tick=fn}
global.clearInterval=()=>{tick=null}
const layer = {addTo(){return this},clearLayers(){},getBounds(){}}
global.L = {
  map:()=>({on:(_,fn)=>click=fn,setView(){},invalidateSize(){},fitBounds(){}}),
  tileLayer:()=>layer,layerGroup:()=>layer,polyline:()=>layer,
  circleMarker:position=>({...layer,setLatLng(p){position=p},getLatLng:()=>position})
}
global.window = {L}
Object.assign(global,require('./game'))
require('./app')
const button = elements.action
elements.expand.onclick()
assert.equal(elements.expand['aria-expanded'],'true')
for(let i=1;i<=5;i++){
  button.onclick()
  assert.equal(button.disabled,true)
  click({latlng:{lat:0,lng:0}})
  click({latlng:{lat:11.319,lng:75.939}})
  button.onclick()
  assert.ok(parseInt(elements.details.textContent)<600)
  click({latlng:{lat:0,lng:0}})
  button.onclick()
  assert.equal(elements.progress.innerHTML.split('active').length-1,i)
}
assert.equal(button.textContent,'Play again')
assert.equal(elements.rows.items.length,5)
elements.rows.items[0].onclick()
assert.equal(elements.rows.items[0]['aria-pressed'],'true')
assert.ok(saved.has('kg-v1-Kattangal-free'))
button.onclick()
assert.equal(elements.total.textContent,'0 PTS')
for(const area of ['Campus','Mixed']){
  elements.area.value=area
  elements.timed.checked=true
  elements.start.onclick()
  for(let i=0;i<5;i++){
    button.onclick()
    if(i) click({latlng:{lat:11.32,lng:75.936}})
    time+=30001
    tick()
    assert.equal(tick,null)
    if(!i) assert.equal(elements.details.textContent,'No guess')
    button.onclick()
  }
  assert.equal(elements.rows.items.length,5)
  assert.ok(saved.has('kg-v1-'+area+'-30'))
}
console.log('Classic, replay, review, expand, timer, timeout, modes and personal bests passed')
