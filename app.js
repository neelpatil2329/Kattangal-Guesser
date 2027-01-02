const ui = id => document.getElementById(id)
const action = ui('action')
const pools = {Kattangal:town,Campus:campus,Mixed:[...town,...campus]}
const format = n => n.toLocaleString('en-US')

if (window.L) practice()
else ui('map').textContent = 'Map unavailable. Check your connection and reload.'

function practice() {
  const map = L.map('map')
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom:19
  }).addTo(map)
  const layers = L.layerGroup().addTo(map)
  const dot = (location,color) => L.circleMarker(location,{
    radius:9,color:'white',fillColor:color,fillOpacity:1,interactive:false
  }).addTo(layers)
  let targets, results, phase, pin, area, timed, timer, deadline
  const total = () => results.reduce((sum,r) => sum+r.score,0)
  function show(state,title,hint,details,label) {
    phase = state
    ui('clock').classList.remove('urgent')
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches && ui('title').animate)
      ui('title').animate([{opacity:.4,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:200})
    ui('title').textContent = title
    ui('hint').textContent = hint
    ui('details').textContent = details
    ui('total').textContent = format(total()) + ' PTS'
    ui('progress').innerHTML = '<i class="active"></i>'.repeat(results.length) +
      '<i></i>'.repeat(5-results.length)
    action.textContent = label
    action.disabled = state === 'guess'
  }
  function expand(on) {
    document.body.classList.toggle('expanded',on)
    ui('expand').textContent = on ? 'Shrink map' : 'Expand map'
    ui('expand').setAttribute('aria-expanded',String(on))
    map.invalidateSize()
  }
  ui('expand').onclick = () => expand(!document.body.classList.contains('expanded'))
  document.addEventListener('keydown',e => {
    if (e.key === 'Escape') expand(false)
  })
  function next() {
    layers.clearLayers()
    pin = null
    map.setView(targets[results.length],17,{animate:false})
    dot(targets[results.length],'#ed5221')
    ui('round').textContent = 'ROUND ' + (results.length+1) + ' / 5'
    show('study','Remember this spot','Look for roads and landmarks around the orange dot.',
      timed ? '30 seconds after hiding' : 'Up to 5,000 points','Hide target')
  }
  let gameId
  function restart() {
    gameId=window.crypto?.randomUUID?.()
    clearInterval(timer)
    ui('clock').textContent = ''
    area = ui('area').value
    timed = ui('timed').checked
    ui('mode').textContent = area + (timed ? ' · Sprint' : ' · Classic')
    targets = area === 'Mixed'
      ? chooseFive([...chooseFive(town).slice(0,3), ...chooseFive(campus).slice(0,2)])
      : chooseFive(pools[area])
    results = []
    ui('rows').replaceChildren()
    next()
  }
  function storageKey() {
    return 'kg-v1-' + ui('area').value + (ui('timed').checked ? '-30' : '-free')
  }
  let requestNumber = 0
  async function leaderboard(save) {
    const output = ui('globalScores')
    if (window.location?.protocol !== 'https:' && window.location?.protocol !== 'http:') {
      output.textContent = 'Available on the hosted game.'
      return
    }
    const id = ++requestNumber
    const mode = storageKey().slice('kg-v1-'.length)
    output.textContent = 'Loading scores…'
    try {
      const response = await fetch('/api/scores?mode='+mode,save ? {
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({rounds:results.map(r=>r.score)})
      } : {})
      if (!response.ok) throw Error('Unavailable')
      const scores = await response.json()
      if (id === requestNumber) output.textContent = scores.map(format).join(' · ') || 'No scores yet.'
    } catch {
      if (id === requestNumber) output.textContent = 'Community scores unavailable.'
    }
  }
  function bests(save=false) {
    leaderboard(save)
    try {
      const key = storageKey()
      const list = JSON.parse(localStorage.getItem(key) || '[]')
      if (save) {
        list.push(total())
        list.sort((a,b)=>b-a)
        localStorage.setItem(key,JSON.stringify(list.slice(0,5)))
      }
      ui('best').textContent = list.slice(0,5).map(format).join(' · ') || 'No games yet on this device.'
    } catch {
      ui('best').textContent = 'Device storage unavailable.'
    }
  }
  ui('settings').onclick = () => {
    ui('area').value = area
    ui('timed').checked = timed
    bests()
    ui('options').showModal()
  }
  ui('area').onchange = ui('timed').onchange = () => bests()
  ui('start').onclick = () => { ui('options').close(); restart() }
  function drawRound({guess,target}) {
    layers.clearLayers()
    if (guess) {
      const line = L.polyline([guess,target],{color:'#173931',dashArray:'6 7'}).addTo(layers)
      dot(guess,'#215ff6')
      map.fitBounds(line.getBounds(),{padding:[42,42],maxZoom:18,animate:false})
    } else map.setView(target,17,{animate:false})
    dot(target,'#ed5221')
  }
  function finish(expired=false) {
    if (phase !== 'guess' || (!pin && !expired)) return
    clearInterval(timer)
    ui('clock').textContent = ''
    expand(false)
    const target = targets[results.length]
    const pos = pin?.getLatLng()
    const guess = pos ? [pos.lat,pos.lng] : null
    const distance = guess ? distanceMetres(guess,target) : null
    const score = guess ? points(distance) : 0
    const record = {guess,target,distance,score}
    results.push(record)
    drawRound(record)
    show('result','+' + format(score) + ' pts',guess ? 'Blue is your guess. Orange is the target.' : 'Time ran out before you placed a pin.',
      guess ? Math.round(distance) + ' m away' : 'No guess',results.length === 5 ? 'See results' : 'Next round')
    window.gameMotion?.count(ui('title'),score,'+',' pts')
    if(score===5000) window.gameMotion?.celebrate()
    window.gameMotion?.reveal(ui('total'))
    if (results.length === 5) {
      ui('area').value = area
      ui('timed').checked = timed
      bests(true)
      if(gameId && window.location?.protocol==='https:'){
        fetch('/api/account',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action:'solo',gameId,mode:ui('mode').textContent,rounds:results.map(r=>r.distance)})})
          .then(r=>{if(!r.ok && r.status!==401) ui('details').textContent+=' · Profile save failed'})
          .catch(()=>{})
      }
    }
  }
  function summary() {
    const distances = results.filter(r=>r.guess).map(r=>r.distance)
    show('summary',format(total())+' / 25,000','Select a round to review the map.',
      distances.length ? 'Closest guess · '+Math.round(Math.min(...distances))+' m' : 'No pins placed','Play again')
    ui('round').textContent = 'Results'
    const rows = results.map((r,i)=>{
      const row = document.createElement('button')
      row.className = 'review'
      row.innerHTML = 'Round '+(i+1)+'<span>'+(r.guess ? Math.round(r.distance)+' m' : 'Missed')+'</span>'+format(r.score)+' pts'
      row.onclick = () => {
        rows.forEach(b=>b.setAttribute('aria-pressed',String(b===row)))
        drawRound(r)
        ui('map').scrollIntoView({block:'nearest'})
      }
      return row
    })
    rows[4].setAttribute('aria-pressed','true')
    ui('rows').replaceChildren(...rows)
  }
  function tick() {
    const left = Math.ceil((deadline-Date.now())/1000)
    ui('clock').classList.toggle('urgent',left<=5)
    if (left <= 0) finish(true)
    else if(ui('clock').textContent!==left+' s') ui('clock').textContent = left+' s'
  }
  map.on('click',e => {
    if (phase !== 'guess') return
    if (timed && Date.now() >= deadline) return finish(true)
    if (pin) pin.setLatLng(e.latlng)
    else pin = dot(e.latlng,'#215ff6')
    window.gameMotion?.pin(pin)
    action.disabled = false
  })
  action.onclick = () => {
    expand(false)
    if (phase === 'summary') {
      ui('area').value = area
      ui('timed').checked = timed
      return restart()
    }
    if (phase === 'result') return results.length === 5 ? summary() : next()
    if (phase === 'guess') return finish()
    layers.clearLayers()
    map.fitBounds(pools[area],{padding:[40,40],maxZoom:16,animate:false})
    show('guess','Where was it?','Tap the map to place your pin. Tap again to move it.','','Confirm guess')
    if (timed) {
      deadline = Date.now()+30000
      tick()
      timer = setInterval(tick,200)
    }
  }
  restart()
}
