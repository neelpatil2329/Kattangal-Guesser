const el = id => document.getElementById(id)
const action = el('action')
const colors = ['#2563eb','#c02677','#05854d','#7c3aed','#006880','#9f4a18']
const token = sessionStorage.getItem('kg-seat') || crypto.randomUUID()
sessionStorage.setItem('kg-seat',token)
const initial = new URLSearchParams(location.search).get('room')
const error = text => el('error').textContent=text
let socket, state, map, layers, pin, deadline, retry=0, busy=false
const send = msg => socket.send(JSON.stringify(msg))
function connect(msg) {
  if(!window.L) return error('Map library unavailable. Reload to retry.')
  if(socket && socket.readyState<2) return
  error('Connecting…')
  const endpoint = location.protocol==='file:' ? 'ws://127.0.0.1:8192' :
    (location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/rooms'
  socket=new WebSocket(endpoint)
  socket.onopen=()=>send({...msg,token})
  socket.onmessage=e=>{
    const data=JSON.parse(e.data)
    busy=false
    if(data.error) {
      error(data.error)
      if(!state) socket.close(1000)
      else updateAction()
      return
    }
    error('')
    retry=0
    history.replaceState(null,'','?room='+data.code)
    render(data)
  }
  socket.onclose=e=>{
    busy=false
    if(e.code===1000 && !state) return
    if(state?.phase==='final') return
    if(e.code===4001) return error('Room expired. Choose New room to play again.')
    action.disabled=true
    if(state && retry<6) {
      error('Reconnecting to the room…')
      setTimeout(()=>connect({type:'join',code:state.code}),Math.min(5000,500*2**retry++))
    } else error('Connection closed. Reload to retry or open a new room.')
  }
}
el('create').onclick=()=>connect({type:'create'})
el('join').onsubmit=e=>{
  e.preventDefault()
  connect({type:'join',code:el('code').value.trim().toUpperCase()})
}
el('copy').onclick=async()=>{
  try {
    await navigator.clipboard.writeText(state.code)
    el('copy').textContent='Copied!'
    setTimeout(()=>el('copy').textContent='Copy '+state.code,1300)
  } catch {error('Room code: '+state.code)}
}
function expand(on) {
  document.body.classList.toggle('expanded',on)
  el('expand').textContent=on?'Shrink map':'Expand map'
  el('expand').setAttribute('aria-expanded',String(on))
  map.invalidateSize()
}
el('expand').onclick=()=>expand(!document.body.classList.contains('expanded'))
document.addEventListener('keydown',e=>{if(map && e.key==='Escape') expand(false)})
function dot(pos,color,radius=9) {
  return L.circleMarker(pos,{radius,color:'white',weight:2,fillColor:color,fillOpacity:1,interactive:false}).addTo(layers)
}
function setup() {
  el('entry').hidden=true
  el('game').hidden=false
  map=L.map('map').setView([11.32,75.937],15)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19
  }).addTo(map)
  layers=L.layerGroup().addTo(map)
  map.on('click',e=>{
    if(state.phase!=='guess'||state.players[state.me].locked||busy||Date.now()>=deadline) return
    if(pin) pin.setLatLng(e.latlng)
    else pin=dot(e.latlng,colors[state.me])
    updateAction()
  })
}
function updateAction() {
  const self=state.players[state.me]
  const lobby=state.phase==='lobby'
  const final=state.phase==='final'
  action.disabled=busy || !(final || (lobby && !state.me && state.players.length>1) ||
    (state.phase==='guess' && pin && !self.locked && Date.now()<deadline))
  action.textContent=busy?'Sending…':final?'Play another game':lobby?
    (state.me?'Waiting for host':state.players.length<2?'Waiting for friends':'Start game'):
    state.phase==='study'?'Study the orange dot':state.phase==='review'?'Round complete':
    self.locked?'Guess locked':'Lock guess'
}
action.onclick=()=>{
  if(state.phase==='final') return location.assign('battle.html')
  if(socket.readyState!==1 || action.disabled) return
  busy=true
  updateAction()
  if(state.phase==='lobby') send({type:'start'})
  else {
    const {lat,lng}=pin.getLatLng()
    send({type:'guess',index:state.index,lat,lng})
    expand(false)
  }
}
function standings(index) {
  const sorted=[...state.players].sort((a,b)=>b.total-a.total)
  el('players').replaceChildren(...sorted.map(p=>{
    const row=document.createElement('div')
    row.className='player'
    const result=p.rounds[index]
    const detail=result ? (result.pin ? result.distance+' m · +'+result.score : 'Missed') :
      state.phase==='guess' && p.locked ? 'Locked' : ''
    const marker=document.createElement('em')
    marker.style.background=colors[p.id]
    const score=document.createElement('b')
    score.textContent=p.total.toLocaleString('en-US')
    row.append(marker,p.name+(p.id===state.me?' (you) ':' '),detail,score)
    return row
  }))
}
function review(index) {
  layers.clearLayers()
  const target=state.targets?.[index]||state.target
  const bounds=[target]
  state.players.forEach(p=>{
    const pos=p.rounds[index].pin
    if(!pos) return
    bounds.push(pos)
    L.polyline([target,pos],{color:colors[p.id],dashArray:'5 6'}).addTo(layers)
    dot(pos,colors[p.id])
  })
  dot(target,'#f97316',7)
  map.fitBounds(bounds,{padding:[40,40],maxZoom:18,animate:false})
  standings(index)
  Array.from(el('history').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
}
function render(data) {
  const changed=state?.phase!==data.phase || state?.index!==data.index
  state=data
  deadline=Date.now()+data.end-data.now
  if(!map) setup()
  el('copy').textContent='Copy '+data.code
  const {players,phase,index,me}=data
  standings(index)
  if(changed) {
    expand(false)
    layers.clearLayers()
    pin=null
    const titles={lobby:'Room '+data.code,study:'Study the spot',guess:'Place your pin',review:'Round '+(index+1)+' results'}
    const hints={lobby:'Share the code with friends. The first player is the host.',study:'Remember the roads around the orange dot.',guess:'Tap to move your pin. Lock it before time runs out.',review:'Orange marks the target. Colours match the players.'}
    el('title').textContent=titles[phase]||'Final scores'
    el('hint').textContent=hints[phase]||'Choose a round below to review the pins.'
    if(phase==='study') {
      map.setView(data.target,17,{animate:false})
      dot(data.target,'#f97316')
    }
    if(phase==='guess') map.fitBounds([[11.316,75.93],[11.323,75.943]],{padding:[35,35],animate:false})
    if(phase==='final') {
      const best=Math.max(...players.map(p=>p.total))
      const winners=players.filter(p=>p.total===best)
      el('title').textContent=winners.length>1?'It’s a tie!':winners[0].name+' wins!'
      players[me].rounds.forEach((r,i)=>{
        const b=document.createElement('button')
        b.textContent='R'+(i+1)
        b.onclick=()=>review(i)
        el('history').append(b)
      })
    }
    if(phase==='review'||phase==='final') review(index)
  }
  updateAction()
  clock()
}
function clock() {
  if(!state) return
  const left=Math.max(0,Math.ceil((deadline-Date.now())/1000))
  el('clock').textContent=state.phase==='lobby'?state.players.length+' / 6':
    state.phase==='final'?'Final':'R'+(state.index+1)+'/5 · '+left+'s'
  if(!left && state.phase==='guess') action.disabled=true
}
setInterval(clock,200)
if(initial) connect({type:'join',code:initial})
