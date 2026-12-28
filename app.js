const ui = id => document.getElementById(id)
const action = ui('action')
const origin = [11.319,75.934]
const samples = [[11.322,75.937],[11.317,75.938],[11.318,75.931],
  [11.323,75.933],[11.316,75.932],[11.320,75.938],[11.321,75.930]]

if (window.L) practice()
else ui('map').textContent = 'Map unavailable. Check your connection and reload.'

function practice() {
  ui('map').textContent = ''
  const map = L.map('map')
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom:19
  }).addTo(map)
  const layers = L.layerGroup().addTo(map)
  const dot = (location,color) => L.circleMarker(location,{
    radius:9,color:'white',fillColor:color,fillOpacity:1
  }).addTo(layers)
  let targets, scores, phase, pin
  const total = () => scores.reduce((sum,n) => sum+n,0)
  function show(state,title,hint,details,label) {
    phase = state
    ui('title').textContent = title
    ui('hint').textContent = hint
    ui('details').textContent = details
    ui('total').textContent = total() + ' PTS'
    ui('progress').innerHTML = '<i class="active"></i>'.repeat(scores.length) +
      '<i></i>'.repeat(5-scores.length)
    action.textContent = label
    action.disabled = state === 'guess'
  }
  function next() {
    layers.clearLayers()
    pin = null
    map.setView(origin,15,{animate:false})
    map.panInside(targets[scores.length],{padding:[35,35],animate:false})
    dot(targets[scores.length],'#ed5221')
    ui('round').textContent = 'ROUND ' + (scores.length+1) + ' / 5'
    show('study','Remember this spot','Look for nearby roads and buildings. Hide the orange dot when you are ready.','Up to 5,000 points','Hide target')
  }
  function restart() {
    targets = chooseFive(samples)
    scores = []
    next()
  }
  map.on('click',e => {
    if (phase !== 'guess') return
    if (pin) pin.setLatLng(e.latlng)
    else pin = dot(e.latlng,'#215ff6')
    action.disabled = false
  })
  action.onclick = () => {
    if (phase === 'summary') return restart()
    if (phase === 'study') {
      layers.clearLayers()
      map.setView(origin,14,{animate:false})
      return show('guess','Where was it?','Tap the map to place your pin. Tap again to move it.','','Confirm guess')
    }
    if (phase === 'result') {
      if (scores.length < 5) return next()
      return show('summary',total() + ' / 25000','Your five rounds',
        scores.map((n,i) => 'Round ' + (i+1) + '   ' + n + ' pts').join('\n'),'Play again')
    }
    if (!pin) return
    const {lat,lng} = pin.getLatLng()
    const target = targets[scores.length]
    const distance = distanceMetres([lat,lng],target)
    const score = points(distance)
    scores.push(score)
    const line = L.polyline([[lat,lng],target],{color:'#173931',dashArray:'6 7'}).addTo(layers)
    dot(target,'#ed5221')
    map.fitBounds(line.getBounds(),{padding:[40,40],maxZoom:18,animate:false})
    show('result','+' + score + ' pts','Blue marks your guess. Orange marks the target.',
      Math.round(distance) + ' m away',scores.length === 5 ? 'See results' : 'Next round')
  }
  restart()
}
