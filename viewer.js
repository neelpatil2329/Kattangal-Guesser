const byId=id=>document.getElementById(id)
const view=byId('view'), image=byId('scene')
const touches=new Map()
let scale=1, base=1, x=0, y=0, currentURL
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))

// Keep the image covering the viewport, including at the ends of a partial panorama.
function draw(){
  if(!image.naturalWidth) return
  const factor=base*scale
  x=clamp(x,view.clientWidth-image.naturalWidth*factor,0)
  y=clamp(y,view.clientHeight-image.naturalHeight*factor,0)
  image.style.transform='translate('+x+'px,'+y+'px) scale('+factor+')'
  byId('zoom').value=Number(scale.toFixed(1))+'×'
}
function reset(){
  if(!image.naturalWidth) return
  base=Math.max(view.clientWidth/image.naturalWidth,view.clientHeight/image.naturalHeight)
  scale=1
  x=(view.clientWidth-image.naturalWidth*base)/2
  y=(view.clientHeight-image.naturalHeight*base)/2
  zoom(1.35)
}
function zoom(factor,cx=view.clientWidth/2,cy=view.clientHeight/2){
  const next=clamp(scale*factor,1,5)
  x=cx+(x-cx)*next/scale
  y=cy+(y-cy)*next/scale
  scale=next
  draw()
}
function gesture(){
  const [a,b]=touches.values()
  if(!b) return {...a,d:0}
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
}
view.onpointerdown=e=>{
  if(e.button!==0 || touches.size>=2) return
  view.setPointerCapture(e.pointerId)
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
}
view.onpointermove=e=>{
  if(!touches.has(e.pointerId)) return
  const before=gesture()
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  const after=gesture()
  x+=after.x-before.x
  y+=after.y-before.y
  if(before.d && after.d) zoom(after.d/before.d,after.x,after.y)
  else draw()
}
view.onlostpointercapture=view.onpointercancel=view.onpointerup=e=>touches.delete(e.pointerId)
view.addEventListener('wheel',e=>{
  e.preventDefault()
  zoom(Math.exp(-e.deltaY*0.0015),e.clientX,e.clientY)
},{passive:false})
view.onkeydown=e=>{
  switch(e.key){
    case 'ArrowLeft': x+=65;break
    case 'ArrowRight': x-=65;break
    case 'ArrowUp': y+=65;break
    case 'ArrowDown': y-=65;break
    case '+': case '=': return zoom(1.25)
    case '-': return zoom(.8)
    case '0': return reset()
    default:return
  }
  e.preventDefault()
  draw()
}
byId('plus').onclick=()=>zoom(1.25)
byId('minus').onclick=()=>zoom(.8)
byId('reset').onclick=reset
window.addEventListener('resize',reset)
image.onload=()=>{
  reset()
  byId('status').textContent=currentURL?'Local photo · Only visible on this device.':'Sample illustration · Drag to explore. Pinch or scroll to zoom.'
}
image.onerror=()=>{
  if(currentURL) {
    URL.revokeObjectURL(currentURL)
    currentURL=null
    image.src='hills.png'
    image.alt='Illustrated hillside town at dusk'
    alert('Could not open that photo. Try a JPEG, PNG or WebP.')
  } else byId('status').textContent='Illustration unavailable. Open a photo to try the viewer.'
}
image.src='hills.png'
byId('choose').onclick=()=>byId('file').click()
byId('file').onchange=e=>{
  const file=e.target.files[0]
  if(!file) return
  if(currentURL) URL.revokeObjectURL(currentURL)
  currentURL=URL.createObjectURL(file)
  image.alt='Local photo preview'
  image.src=currentURL
  e.target.value=''
}
let map, pin
const toggle=byId('toggle')
toggle.onclick=()=>{
  const box=byId('mapBox')
  box.hidden=!box.hidden
  toggle.setAttribute('aria-expanded',String(!box.hidden))
  toggle.textContent=box.hidden?'Place a pin ↗':'Close map ×'
  if(box.hidden) return
  if(!window.L){
    byId('position').textContent='Map unavailable. Check your connection and reopen the map.'
    return
  }
  if(map) return map.invalidateSize()
  map=L.map('map').setView([11.32,75.937],15)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19
  }).addTo(map)
  map.on('click',e=>{
    if(pin) pin.setLatLng(e.latlng)
    else pin=L.circleMarker(e.latlng,{color:'#fff',fillColor:'#215ff6',fillOpacity:1}).addTo(map)
    byId('position').textContent=e.latlng.lat.toFixed(6)+', '+e.latlng.lng.toFixed(6)+' · Unscored'
  })
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && !byId('mapBox').hidden) toggle.click()
})
