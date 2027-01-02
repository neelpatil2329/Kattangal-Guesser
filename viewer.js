const byId=id=>document.getElementById(id)
const view=byId('view'), image=byId('scene')
const touches=new Map()
let scale=1, base=1, x=0, y=0, currentURL
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n))

// Keep the image covering the viewport, including at the ends of a partial panorama.
let drawFrame=0
function draw(){
  if(drawFrame) return
  drawFrame=requestAnimationFrame(()=>{
    drawFrame=0
    paint()
  })
}
function paint(){
  if(!image.naturalWidth) return
  const factor=base*scale
  x=clamp(x,view.clientWidth-image.naturalWidth*factor,0)
  y=clamp(y,view.clientHeight-image.naturalHeight*factor,0)
  image.style.transform='translate('+x+'px,'+y+'px) scale('+factor+')'
  const caption=Number(scale.toFixed(1))+'×'
  if(byId('zoom').value!==caption) byId('zoom').value=caption
}
function reset(){
  if(!image.naturalWidth) return
  base=Math.max(view.clientWidth/image.naturalWidth,view.clientHeight/image.naturalHeight)
  scale=1
  x=(view.clientWidth-image.naturalWidth*base)/2
  y=(view.clientHeight-image.naturalHeight*base)/2
  draw()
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
  view.classList.remove('kg-loading')
  if(mode!=='preview') window.gameMotion?.photo(image)
  reset()
  if(mode!=='preview'){
    loaded=true
    image.style.visibility='visible'
    byId('confirm').disabled=!pin
    byId('status').textContent=mode==='setup'?'Mark the camera position on the map.':'Explore the photo, then place your pin.'
    return
  }
  byId('status').textContent=currentURL?'Local photo · Only visible on this device.':'Sample illustration · Drag to explore. Pinch or scroll to zoom.'
}
image.onerror=()=>{
  view.classList.remove('kg-loading')
  if(mode!=='preview'){
    if(location.search==='?daily') return location.replace('daily.html')
    if(chosen[rounds.length]?.version){
      alert('This photo is unavailable. Please start a new game.')
      return location.replace('viewer.html')
    }
    alert('One of these photos could not be opened. Choose a set of JPEG, PNG or WebP files.')
    location.replace('viewer.html')
    return
  }
  if(currentURL) {
    URL.revokeObjectURL(currentURL)
    currentURL=null
    image.src='hills.webp'
    image.alt='Illustrated hillside town at dusk'
    alert('Could not open that photo. Try a JPEG, PNG or WebP.')
  } else byId('status').textContent='Illustration unavailable. Open a photo to try the viewer.'
}
if(location.search!=='?daily') image.src='hills.webp'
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
let map, pin, overlays, mode='preview', loaded=false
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
  overlays=L.layerGroup().addTo(map)
  map.on('click',e=>{
    if(mode==='review'||mode==='ready'||(!loaded && mode!=='preview')) return
    if(pin) pin.setLatLng(e.latlng)
    else pin=L.circleMarker(e.latlng,{color:'#fff',fillColor:'#215ff6',fillOpacity:1}).addTo(overlays)
    window.gameMotion?.pin(pin)
    byId('position').textContent=e.latlng.lat.toFixed(6)+', '+e.latlng.lng.toFixed(6)+ (mode==='preview'?' · Unscored':'')
    byId('confirm').disabled=false
  })
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && !byId('mapBox').hidden) toggle.click()
})

const isDaily=location.search==='?daily'
let dailyDate
const confirmPin=byId('confirm')
const heading=byId('heading')
const positionText=byId('position')
let photos=[], chosen=[], rounds=[], cursor=0
const level=byId('level')
level.onchange=()=>libraryGame()
let libraryRequest=0
async function libraryGame(play=false){
  const request=++libraryRequest
  const status=byId('availability')
  const button=byId('online')
  button.hidden=true
  if(!byId('setup').open) byId('setup').showModal()
  try{
    const response=await fetch('/api/photos?difficulty='+level.value)
    if(!response.ok) throw Error()
    const {rounds:ids,counts}=await response.json()
    if(request!==libraryRequest) return
    for(const option of level.options){
      const key=option.value
      option.value=key
      option.textContent=key+' · '+counts[key]+' spots'
    }
    if(ids.length<5){
      status.textContent=level.value+' has '+counts[level.value]+' of 5 required locations. Choose another level or build a local game.'
      return
    }
    if(!window.L) throw Error()
    status.textContent='Five different locations · '+level.value+' difficulty'
    const first=new Image()
    first.src="/api/photos?photo="+ids[0]
    button.hidden=false
    button.onclick=()=>{
      photos=ids.map(version=>({version}))
      byId('setup').close()
      byId('choose').hidden=byId('pack').hidden=true
      confirmPin.hidden=false
      startGame()
    }
    if(play && byId('setup').open) button.click()
  }catch{if(request===libraryRequest) status.textContent='Online photos are unavailable. Choose your own photos below to play on this device.'}
}
byId('pack').onclick=()=>libraryGame()
if(location.search==='?play') libraryGame()
if(isDaily){
  byId('choose').hidden=byId('pack').hidden=true
  document.querySelector('header a').href='daily.html'
  document.querySelector('#results a').href='daily.html'
  byId('again').hidden=true
  byId('resultTitle').textContent='Daily challenge complete'
  document.querySelector('#results a').textContent='Daily leaderboard →'
  heading.textContent='Daily challenge'
  document.title='Daily challenge · KattangalGuessr'
  window.addEventListener('load',async()=>{
    try{
      const response=await fetch('/api/daily')
      const state=await response.json()
      if(!response.ok || !state.image || !state.player || !window.L) throw Error()
      dailyDate=state.date
      rounds=state.player.rounds
      chosen[rounds.length]={version:state.image}
      confirmPin.hidden=false
      mode='guess'
      loadPhoto(chosen[rounds.length])
    }catch{location.replace('daily.html')}
  })
}
byId('select').onclick=()=>byId('set').click()
byId('set').onchange=e=>{
  const files=[...e.target.files]
  e.target.value=''
  if(files.length<5 || new Set(files.map(f=>f.name+'-'+f.size)).size!==files.length){
    alert('Select at least five different photos.')
    return
  }
  if(!window.L) return alert('The map is unavailable. Reconnect and reload.')
  photos=files.map(file=>({file}))
  byId('setup').close()
  byId('choose').hidden=true
  byId('pack').hidden=true
  confirmPin.hidden=false
  mode='setup'
  loadPhoto(photos[0])
}
const nextScene=new Image()
nextScene.fetchPriority='low'
function preloadNext(index){
  const version=chosen[index]?.version
  if(version) nextScene.src='/api/photos?photo='+version
}
function loadPhoto(photo){
  heading.classList.remove('earned','roundPanel')
  loaded=false
  if(currentURL) URL.revokeObjectURL(currentURL)
  currentURL=photo.version?null:URL.createObjectURL(photo.file)
  image.fetchPriority='high'
  image.style.visibility='hidden'
  view.classList.add('kg-loading')
  image.alt='Location photograph'
  image.src=photo.version?'/api/photos?photo='+photo.version:currentURL
  if(photo.version && !isDaily) preloadNext(rounds.length+1)
  byId('status').textContent='Loading photo…'
  if(byId('mapBox').hidden) toggle.click()
  overlays.clearLayers()
  pin=null
  confirmPin.disabled=true
  if(mode==='setup'){
    heading.textContent='Set location '+(cursor+1)+' / '+photos.length
    positionText.textContent=photo.file.name+' · Tap the camera position.'
    confirmPin.textContent='Save location'
  } else {
    heading.classList.add('roundPanel')
    heading.style.setProperty('--progress', (rounds.length+1)*20+'%')
    heading.innerHTML='<span><small>'+(isDaily?'Daily round':'Round')+'</small>'+(rounds.length+1)+' / 5</span>'+
      '<span><small>Total points</small>'+total().toLocaleString()+'</span>'
    positionText.textContent='Tap the map to place or move your pin.'
    confirmPin.textContent='Confirm guess'
    if(photo.version) map.setView([11.32,75.937],15,{animate:false})
    else map.fitBounds(photos.map(p=>p.target),{padding:[30,30],maxZoom:15,animate:false})
  }
  if(innerWidth<=760 || mode==='guess') toggle.click()
}
function total(){return rounds.reduce((sum,r)=>sum+r.score,0)}
function startGame(){
  chosen=photos[0]?.version?photos.slice():chooseFive(photos)
  rounds=[]
  mode='guess'
  loadPhoto(chosen[0])
}
function summarize(){
  byId('score').textContent=total().toLocaleString()
  byId('scoreBar').value=total()
  const best=Math.max(...rounds.map(r=>r.score))
  byId('breakdown').replaceChildren(...rounds.map((r,i)=>{
    const row=document.createElement('tr')
    row.insertCell().textContent='0'+(i+1)
    row.insertCell().textContent=Math.round(r.distance).toLocaleString()+' m'
    row.insertCell().textContent='+'+r.score.toLocaleString()
    if(best>0 && r.score===best){
      row.className='best'
      row.cells[0].textContent+=' ★'
      row.cells[0].setAttribute('aria-label','Round '+(i+1)+', best score')
    }
    return row
  }))
  byId('results').showModal()
  window.gameMotion?.count(byId('score'),total())
}
byId('again').onclick=()=>{byId('results').close();if(photos[0].version) libraryGame(true);else startGame()}
confirmPin.onclick=async()=>{
  if(mode==='ready') return startGame()
  if(mode==='review'){
    if(rounds.length===5) return summarize()
    mode='guess'
    return loadPhoto(chosen[rounds.length])
  }
  if(!pin||!loaded) return
  const {lat,lng}=pin.getLatLng()
  const guess=[lat,lng]
  if(mode==='setup'){
    if(photos.slice(0,cursor).some(p=>distanceMetres(p.target,guess)<1)){
      positionText.textContent='That spot is already used. Move the pin.'
      return
    }
    photos[cursor++].target=guess
    if(cursor<photos.length) return loadPhoto(photos[cursor])
    mode='ready'
    overlays.clearLayers()
    map.fitBounds(photos.map(p=>p.target),{animate:false})
    image.style.visibility='hidden'
    heading.textContent='Pass the device'
    byId('status').textContent='Five random photos. No repeated locations.'
    positionText.textContent='Ready for the next player.'
    confirmPin.textContent='Start game'
    return
  }
  if(mode!=='guess') return
  mode='review'
  const photo=chosen[rounds.length]
  let target=photo.target,verified
  if(photo.version){
    confirmPin.disabled=true
    try{
      const body=isDaily?{action:'guess',date:dailyDate,index:rounds.length,lat,lng}:{version:photo.version,lat,lng}
      const response=await fetch(isDaily?'/api/daily':'/api/photos',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(body)})
      if(!response.ok){
        const detail=await response.json().catch(()=>null)
        const reason=detail?.error || (response.status===403?'Open the game directly in your browser and sign in again.':'Server returned '+response.status+'.')
        throw Object.assign(new Error(reason),{status:response.status})
      }
      const answer=await response.json()
      if(isDaily){
        verified=answer.player.rounds[rounds.length]
        if(rounds.length===4){
          const streak=answer.player.awards.current
          byId('streak').textContent=streak+'-day streak'
          byId('streak').hidden=false
        }
        if(answer.image) chosen[rounds.length+1]={version:answer.image}
      }
      target=answer.target
      photo.title=answer.title
    }catch(error){
      if(isDaily){
        const reason=error.status?error.message:'The response was interrupted.'
        positionText.textContent='Checking saved progress…'
        // A lost response can happen after the server commits the round.
        try{
          const check=await fetch('/api/daily',{cache:'no-store'})
          if(check.ok){
            const saved=await check.json()
            if(!saved.player || saved.date!==dailyDate || !saved.available){
              alert(!saved.player?'Sign in again to resume your daily challenge.':'The daily challenge changed. Open today’s challenge again.')
              return location.replace('daily.html')
            }
            if(saved.player.rounds.length!==rounds.length || saved.image!==photo.version){
              if(saved.player.rounds.length===5) return location.replace('daily.html')
              return location.reload()
            }
          }
        }catch{ /* Keep the original pin if the progress check is offline too. */ }
        mode='guess'
        positionText.textContent=reason
        confirmPin.textContent='Retry pin'
        alert(reason+' Your pin is still on the map.')
        return
      }
      mode='guess'
      positionText.textContent='Cannot check this photo. Retry or reload if the library changed.'
      return
    }finally{confirmPin.disabled=false}
  }
  const distance=verified?.distance??distanceMetres(target,guess)
  const score=verified?.score??points(distance)
  rounds.push({distance,score})
  if(isDaily) preloadNext(rounds.length)
  const line=L.polyline([guess,target],{color:'#173931',dashArray:'6 7'}).addTo(overlays)
  L.circleMarker(target,{color:'#fff',fillColor:'#ed5221',fillOpacity:1,radius:8}).addTo(overlays)
  map.fitBounds(line.getBounds(),{padding:[32,32],maxZoom:18,animate:false})
  heading.classList.remove('roundPanel')
  heading.classList.add('earned')
  heading.textContent='+'+score.toLocaleString()
  const unit=document.createElement('small')
  unit.textContent=' pts'
  heading.append(unit)
  window.gameMotion?.count(heading,score,'+')
  if(score===5000) window.gameMotion?.celebrate()
  window.gameMotion?.reveal(heading)
  byId('status').textContent=(photo.title?photo.title+' · ':'')+'Blue is your pin. Orange is the camera position.'
  positionText.textContent=Math.round(distance)+' m away · '+total().toLocaleString()+' pts total'
  confirmPin.textContent=rounds.length===5?'See results':'Next photo'
}
