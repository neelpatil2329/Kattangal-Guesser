const assert = require('node:assert/strict')
const elements = {}
global.document = {getElementById:id => elements[id] ??= {}}
let click
const layer = {addTo(){return this},clearLayers(){},getBounds(){}}
global.L = {
  map:()=>({on:(_,fn)=>click=fn,setView(){},panInside(){},fitBounds(){}}),
  tileLayer:()=>layer,layerGroup:()=>layer,polyline:()=>layer,
  circleMarker:position=>({...layer,setLatLng(p){position=p},getLatLng:()=>position})
}
global.window = {L}
Object.assign(global,require('./game'))
require('./app')
const button = elements.action
for(let i=1;i<=5;i++){
  button.onclick()
  assert.equal(button.disabled,true)
  click({latlng:{lat:0,lng:0}})
  click({latlng:{lat:11.319,lng:75.934}})
  button.onclick()
  assert.ok(parseInt(elements.details.textContent)<600)
  click({latlng:{lat:0,lng:0}})
  button.onclick()
  assert.equal(elements.progress.innerHTML.split('active').length-1,i)
}
assert.equal(button.textContent,'Play again')
button.onclick()
assert.equal(elements.total.textContent,'0 PTS')
console.log('Five rounds and replay passed with mocked map')
