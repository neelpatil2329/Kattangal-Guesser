const el = id => document.getElementById(id)
const action = el('action')
const colors = ['#2563eb','#c02677','#05854d','#7c3aed','#006880','#9f4a18']
const faces=['🐯','🦚','🐘','🐸','🦊','🐼']
const profile={avatar:0,color:0}
function picker(id,field,labels) {
  const buttons=labels.map((label,i)=>{
    const button=document.createElement('button')
    button.setAttribute('aria-label',label)
    if(field==='color') button.style.background=colors[i]
    else button.textContent=faces[i]
    button.onclick=()=>{
      profile[field]=i
      buttons.forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)))
    }
    return button
  })
  el(id).replaceChildren(...buttons)
  buttons[0].click()
}
picker('avatars','avatar',['Tiger','Peacock','Elephant','Frog','Fox','Panda'])
picker('colors','color',['Blue','Pink','Green','Purple','Teal','Brown'])
if(location.protocol==='https:'){
  fetch('/api/account').then(r=>r.json()).then(({user})=>{
    if(!user || state) return
    if(!el('nick').value) el('nick').value=user.name
    if(!profile.avatar) el('avatars').children[user.avatar].click()
  }).catch(()=>{})
}
const token = sessionStorage.getItem('kg-seat') || crypto.randomUUID()
sessionStorage.setItem('kg-seat',token)
const initial = new URLSearchParams(location.search).get('room')
const error = text => el('error').textContent=text
let pendingPin=null
let leaving=false
let socket, state, map, layers, pin, deadline, retry=0, busy=false
const send = msg => socket.send(JSON.stringify(msg))
const reactions=el('reactions')
const bursts=el('bursts')
for(const button of reactions.children) {
  button.onclick=()=>{
    if(socket?.readyState!==1 || reactions.hidden) return
    send({type:'react',emoji:button.textContent,index:state.index})
    for(const b of reactions.children) b.disabled=true
    setTimeout(()=>{for(const b of reactions.children) b.disabled=false},2100)
  }
}
function burst(id,emoji,remaining) {
  if(reactions.hidden) return
  const player=state.players[id]
  const bubble=node('div',player ? player.name+' ' : '')
  bubble.append(node('b',emoji))
  if(player) bubble.style.borderColor=colors[player.color]
  while(bursts.children.length>=3) bursts.firstChild.remove()
  bursts.append(bubble)
  setTimeout(()=>bubble.remove(),remaining)
}
function connect(msg) {
  if(!window.L) return error('Map library unavailable. Reload to retry.')
  if(leaving || (socket && socket.readyState<2)) return
  error('Connecting…')
  const endpoint = location.protocol==='file:' ? 'ws://127.0.0.1:8192' :
    (location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/rooms'
  socket=new WebSocket(endpoint)
  socket.onopen=()=>send({...msg,token,reactions:true,profile:{...profile,name:el('nick').value.trim()}})
  socket.onmessage=e=>{
    const data=JSON.parse(e.data)
    if(data.type==='reaction') return burst(data.id,data.emoji,data.remaining)
    if(data.type==='reactionFailed') return burst(null,'⚠️ Try again',2200)
    busy=false
    if(data.error) {
      pendingPin=null
      if(state){
        el('duration').value=String(state.seconds)
        el('difficulty').value=state.difficulty||'Mixed'
        el('difficulty').disabled=state.me!==0
      }
      error(data.error)
      if(!state) socket.close(1000)
      else updateAction()
      return
    }
    error('')
    retry=0
    if(state?.code!==data.code){
      sessionStorage.setItem('kg-room',data.code)
      history.replaceState(null,'','?room='+data.code)
    }
    if(pendingPin) {
      if(data.phase!=='guess'||data.index!==pendingPin.index||data.match!==pendingPin.match||data.players[data.me].locked) pendingPin=null
      else busy=true
    }
    render(data)
  }
  socket.onclose=e=>{
    busy=false
    pendingPin=null
    if(leaving || e.code===4003 || (e.code===1000 && !state)) return
    if(e.code===4002){
      action.disabled=true
      return error('This seat is open in another tab.')
    }
    if(state?.phase==='final' && e.code===4001) return error('Room expired. Create a new room to play again.')
    if(e.code===4001) return error('Room expired. Choose New room to play again.')
    action.disabled=true
    if(state && retry<6) {
      error('Reconnecting to the room…')
      setTimeout(()=>connect({type:'join',code:state.code}),Math.min(5000,500*2**retry++))
    } else error('Connection closed. Reload to retry or open a new room.')
  }
}
el('exit').onclick=e=>{
  leaving=true
  if(state && socket?.readyState===1){
    e.preventDefault()
    action.disabled=true
    el('exit').textContent='Leaving…'
    const leave=()=>location.replace('battle.html')
    socket.addEventListener('close',leave,{once:true})
    send({type:'leave'})
    setTimeout(leave,3000)
  }
}
window.addEventListener('pagehide',()=>{
  leaving=true
  if(socket?.readyState===1) socket.close(1000)
})
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload()})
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
function inviteURL(){
  const url=new URL('battle.html',location.href)
  url.searchParams.set('room',state.code)
  return url.href
}
function loadQR(){
  if(window.qrcode) return Promise.resolve()
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script')
    script.src='vendor/qrcode.js'
    script.onload=resolve
    script.onerror=reject
    document.head.append(script)
  })
}
el('qr').onclick=async()=>{
  if(location.protocol==='file:') return error('Use the hosted game to share a QR invitation.')
  try{
    if(!window.qrcode){
      el('qr').disabled=true
      el('qr').textContent='Loading…'
      await loadQR()
    }
    if(state?.phase!=='lobby'||leaving) return
    const qr=qrcode(0,'M')
    qr.addData(inviteURL(),'Byte')
    qr.make()
    const canvas=el('qrImage')
    const size=qr.getModuleCount()
    const unit=10
    canvas.width=canvas.height=(size+8)*unit
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.fillStyle='black'
    for(let row=0;row<size;row++) for(let col=0;col<size;col++)
      if(qr.isDark(row,col)) ctx.fillRect((col+4)*unit,(row+4)*unit,unit,unit)
    el('qrCode').textContent=state.code
    el('qrDialog').showModal()
  }catch{error('QR code unavailable. Copy the invite link instead.')}
  finally{el('qr').disabled=false;el('qr').textContent='Show QR code'}
}
el('link').onclick=async()=>{
  try{
    await navigator.clipboard.writeText(inviteURL())
    el('link').textContent='Link copied!'
    setTimeout(()=>el('link').textContent='Copy invite link',1400)
  }catch{error('Share this link: '+location.href)}
}
const difficulty=el('difficulty')
async function refreshLevels(){
  try{
    const response=await fetch('/api/photos?levels=1')
    if(!response.ok) return
    const {counts}=await response.json()
    for(const option of difficulty.options){
      const level=option.value
      option.value=level
      const n=counts[level]
      option.disabled=level!=='Mixed' && n<5
      option.textContent=level==='Mixed' && n<5?'Map practice':level+' · '+(n<5?n+'/5':n)
    }
  }catch{/* The room server validates availability on start. */}
}
difficulty.onchange=()=>{
  if(socket?.readyState!==1||state.me!==0) return
  difficulty.disabled=true
  send({type:'difficulty',level:difficulty.value})
}
el('duration').onchange=()=>send({type:'duration',seconds:Number(el('duration').value)})
function expand(on) {
  document.body.classList.toggle('expanded',on)
  el('expand').textContent=(on?'Shrink ':'Expand ')+(el('clue').hidden?'map':'photo')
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
  if(window.ResizeObserver) new ResizeObserver(()=>map.invalidateSize({pan:false})).observe(el('map'))
  map.on('click',e=>{
    if(state.phase!=='guess'||state.players[state.me].locked||busy||Date.now()>=deadline) return
    if(pin) pin.setLatLng(e.latlng)
    else pin=dot(e.latlng,colors[state.players[state.me].color])
    window.gameMotion?.pin(pin)
    updateAction()
  })
}
function updateAction() {
  const self=state.players[state.me]
  const ready=state.players.every(p=>p.ready)
  let enabled=false, label=''
  switch(state.phase){
    case 'lobby':
      enabled=state.me!==0 || (ready && state.players.length>1)
      label=state.me ? (self.ready?'Cancel ready':'Ready up') :
        state.players.length<2?'Waiting for friends':ready?'Start game':'Waiting for ready players'
      break
    case 'final':
      enabled=true
      label=(self.vote?'Cancel rematch':'Rematch')+' · '+state.players.filter(p=>p.vote).length+'/'+state.players.length
      break
    case 'guess':
      enabled=pin && !self.locked && Date.now()<deadline
      label=self.locked?'Guess locked':'Lock guess'
      break
    default: label=state.phase==='study'?(state.photo?'Study the photo':'Study the orange dot'):'Round complete'
  }
  if(['lobby','final'].includes(state.phase) && state.players.some(p=>p.presence && p.presence!=='online')){
    enabled=false
    label=state.players.some(p=>p.presence==='left')?'Player left · New room needed':'Waiting for reconnect'
  }
  action.disabled=busy || !enabled || socket.readyState!==1
  const locked=state.phase==='guess' && self.locked
  if(locked && !action.classList.contains('locked')) window.gameMotion?.reveal(action)
  action.classList.toggle('locked',!!locked)
  action.textContent=busy?'Sending…':label
}
action.onclick=()=>{
  if(socket.readyState!==1 || action.disabled) return
  busy=true
  updateAction()
  if(state.phase==='lobby') send({type:state.me?'ready':'start'})
  else if(state.phase==='final') send({type:'rematch',match:state.match,vote:!state.players[state.me].vote})
  else {
    const {lat,lng}=pin.getLatLng()
    pendingPin={type:'guess',match:state.match,index:state.index,lat,lng}
    send(pendingPin)
    expand(false)
  }
}
function node(tag,text) {
  const element=document.createElement(tag)
  element.textContent=text
  return element
}
const reviewRows=new Map()
function standings(index) {
  reviewRows.clear()
  const sorted=[...state.players].sort((a,b)=>b.total-a.total)
  if(state.phase==='final') return finalStandings(sorted,index)
  el('players').replaceChildren(...sorted.map(p=>{
    const row=document.createElement('div')
    row.className='player'
    const result=p.rounds[index]
    const detail=result ? (result.pin ? result.distance+' m · +'+result.score : 'Missed') :
      state.phase==='guess' ? (p.locked?'✓ Locked':'Choosing…') : ''
    const marker=node('div',faces[p.avatar])
    marker.className='face'
    marker.style.setProperty('--pin',colors[p.color])
    const name=node('strong',p.name+(p.id===state.me?' (you)':''))
    const offline=p.presence==='left'?'Left room':p.presence==='reconnecting'?'Reconnecting…':''
    const labels=[offline,p.id===0?'HOST':'',detail,p.vote?'Rematch ✓':''].filter(Boolean)
    if(labels.length) name.append(node('small',labels.join(' · ')))
    const value=state.phase==='lobby' && offline ? '—' : state.phase==='lobby' ? (p.ready?'✓ Ready':'Waiting') : p.total.toLocaleString('en-US')
    const total=node('b',value)
    row.append(marker,name,total)
    if(state.phase==='review'){
      reviewRows.set(p.id,{row,total,info:name.querySelector('small'),offline})
    }
    return row
  }))
}
function finalStandings(sorted,index){
  const container=el('players')
  const rank=p=>sorted.findIndex(other=>other.total===p.total)+1
  const detail=p=>{
    const round=p.rounds[index]
    return round?.pin?round.distance+' m · +'+round.score:'Missed'
  }
  const label=p=>p.presence==='left'?'Left room':p.presence==='reconnecting'?'Away':p.vote?'Rematch ✓':detail(p)
  // Preserve the podium during round reviews and rematch votes.
  if(!el('podium')){
    const stage=document.createElement('div')
    stage.id='podium'
    stage.setAttribute('role','list')
    stage.setAttribute('aria-label','Top finishers')
    for(const p of sorted.slice(0,3)){
      const step=document.createElement('div')
      step.className='step'
      step.dataset.rank=rank(p)
      step.setAttribute('role','listitem')
      const icon=node('b',faces[p.avatar])
      icon.style.setProperty('--pin',colors[p.color])
      const name=node('strong',p.name)
      name.title=p.name
      if(p.name.length+(p.id===state.me?5:0)>10) name.className='long'
      const score=node('span',p.total.toLocaleString('en-US'))
      const place=node('em',String(rank(p)))
      place.setAttribute('aria-label','Rank '+rank(p))
      step.append(icon,name,score,node('small',''),place)
      if(p.id===state.me) step.classList.add('self')
      stage.append(step)
    }
    container.replaceChildren(stage)
    if(sorted.length>3){
      const table=document.createElement('table')
      table.setAttribute('aria-label','Remaining finishers')
      const head=table.createTHead().insertRow()
      for(const title of ['Rank','Player','Round','Total']) head.append(node('th',title))
      const body=table.createTBody()
      for(const p of sorted.slice(3)){
        const row=body.insertRow()
        if(p.id===state.me) row.className='self'
        const icon=node('b',faces[p.avatar])
        icon.style.setProperty('--pin',colors[p.color])
        row.insertCell().textContent='#'+rank(p)
        row.insertCell().append(icon,node('strong',p.name))
        row.insertCell()
        row.insertCell().textContent=p.total.toLocaleString('en-US')
      }
      container.append(table)
    }
    container.scrollTop=0
  }
  const table=container.querySelector('table')
  if(table) table.tHead.rows[0].cells[2].textContent='Round '+(index+1)
  sorted.forEach((p,i)=>{
    const cell=i<3?el('podium').children[i].querySelector('small'):table.tBodies[0].rows[i-3].cells[2]
    cell.textContent=label(p)
    cell.title=p.name+(p.id===state.me?' (you)':'')+' · '+detail(p)
  })
  const distances=state.players[state.me].rounds.filter(r=>r.pin).map(r=>r.distance)
  el('accuracy').textContent=distances.length ?
    'Your pins · '+distances.length+'/5   ·   Best '+Math.min(...distances)+' m   ·   Average '+Math.round(distances.reduce((a,b)=>a+b,0)/distances.length)+' m' : 'No pins locked this game'
}
let selectedRound=4
let reveal=null
const lowMotion=matchMedia('(prefers-reduced-motion: reduce)')
function stopReveal(){
  if(reveal) cancelAnimationFrame(reveal.frame)
  reveal=null
}
function paintReveal(){
  if(!reveal) return
  cancelAnimationFrame(reveal.frame)
  // Follow the server's review window. Reconnecting never restarts the sequence.
  const elapsed=lowMotion.matches||reveal.done?Infinity:Math.max(0,8000-(deadline-Date.now()))
  const progress=n=>Math.max(0,Math.min(1,n))
  const settled=elapsed>=reveal.length
  for(const entry of reveal.entries){
    const {player,round,marker,path,halo,start,closest}=entry
    const age=elapsed-start
    const fall=progress(age/310)
    const line=progress((age-240)/440)
    const count=progress((age-300)/880)
    if(marker && !entry.landed){
      entry.landed=fall===1
      marker.style.opacity=String(progress(fall*4))
      marker.style.transform=fall===1?'':'translateY('+(-36*(1-fall)**2+4*Math.sin(fall*Math.PI))+'px)'
    }
    if(path && !entry.drawn){
      entry.drawn=line===1
      path.style.opacity=line===0?'0':'.94'
      path.style.strokeDashoffset=String(1-line)
    }
    if(halo && (settled||!halo.style.opacity)) halo.style.opacity=settled?'1':'0'
    const row=reviewRows.get(player.id)
    if(!row) continue
    const earned=count===1?round.score:Math.floor(round.score*(1-(1-count)**3))
    // Don't rewrite waiting or finished rows on every animation frame.
    const waiting=age<0,highlight=closest&&settled
    if(row.earned===earned && row.waiting===waiting && row.highlight===highlight) continue
    row.earned=earned
    row.waiting=waiting
    row.highlight=highlight
    const score=(player.total-round.score+earned).toLocaleString('en-US')
    const text=[row.offline,player.id===0?'HOST':'',closest&&settled?'Closest':'',
      age<0?'Revealing…':round.distance+' m · +'+earned.toLocaleString('en-US')].filter(Boolean).join(' · ')
    if(row.total.textContent!==score) row.total.textContent=score
    if(row.info.textContent!==text) row.info.textContent=text
    row.row.classList.toggle('closest',closest&&settled)
  }
  if(settled) reveal.done=true
  else reveal.frame=requestAnimationFrame(paintReveal)
}
lowMotion.addEventListener?.('change',paintReveal)
function review(index) {
  selectedRound=index
  stopReveal()
  layers.clearLayers()
  const target=state.targets?.[index]||state.target
  const guesses=state.players.filter(p=>p.rounds[index].pin).map(player=>{
    const round=player.rounds[index]
    return {player,round,metres:distanceMetres(round.pin,target)}
  }).sort((a,b)=>b.metres-a.metres)
  map.fitBounds([target,...guesses.map(g=>g.round.pin)],{padding:[40,40],maxZoom:18,animate:false})
  const live=state.phase==='review'
  const best=guesses.at(-1)?.metres
  for(const entry of guesses){
    const {round,player}=entry
    const line=L.polyline([round.pin,target],{color:colors[player.color],weight:3,interactive:false}).addTo(layers)
    entry.path=line.getElement?.()
    if(entry.path && live){
      entry.path.setAttribute('pathLength','1')
      entry.path.style.strokeDasharray='1 1'
    }
  }
  guesses.forEach((entry,i)=>{
    const {player,round,metres}=entry
    entry.start=i*570
    entry.closest=Math.abs(metres-best)<0.000001
    if(entry.closest){
      const ring=L.circleMarker(round.pin,{radius:16,weight:3,color:'#ffda8e',fill:false,
        interactive:false,className:'closest-ring'}).addTo(layers)
      entry.halo=ring.getElement?.()
    }
    entry.marker=dot(round.pin,colors[player.color],entry.closest?11:9).getElement?.()
  })
  dot(target,'#f97316',7)
  standings(index)
  if(live && guesses.length){
    reveal={entries:guesses,length:guesses.at(-1).start+1180}
    paintReveal()
  }
  Array.from(el('history').children).forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
}
// Keep image gestures independent of Leaflet and the shared room state.
function photoControls(){
  const box=el('clue'),img=el('scene'),pointers=new Map()
  let scale=1,x=0,y=0,w=0,h=0,frame=0
  function draw(){
    frame=0
    if(!w||!h||!img.naturalWidth)return
    const fit=Math.min(w/img.naturalWidth,h/img.naturalHeight)
    // Clamp to the visible photo, accounting for centred letterboxing.
    const limit=(pos,size,natural)=>{
      const center=size*(1-scale)/2
      const extra=Math.max(0,(natural*fit*scale-size)/2)
      return Math.min(center+extra,Math.max(center-extra,pos))
    }
    x=limit(x,w,img.naturalWidth)
    y=limit(y,h,img.naturalHeight)
    img.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'
    const label=Number(scale.toFixed(1))+'×'
    if(el('photoReset').textContent!==label) el('photoReset').textContent=label
    el('photoOut').disabled=scale<=1
    el('photoIn').disabled=scale>=5
  }
  function move(factor,cx=w/2,cy=h/2,dx=0,dy=0){
    const next=Math.min(5,Math.max(1,scale*factor))
    x=cx+(x+dx-cx)*next/scale
    y=cy+(y+dy-cy)*next/scale
    scale=next
    if(!frame)frame=requestAnimationFrame(draw)
  }
  function reset(){
    pointers.clear()
    w=box.clientWidth
    h=box.clientHeight
    scale=1
    x=y=0
    cancelAnimationFrame(frame)
    draw()
  }
  new ResizeObserver(()=>{
    if(!box.hidden && (w!==box.clientWidth||h!==box.clientHeight)) reset()
  }).observe(box)
  el('photoIn').onclick=()=>move(1.5)
  el('photoOut').onclick=()=>move(1/1.5)
  el('photoReset').onclick=reset
  box.onkeydown=e=>{
    if(e.key==='0')reset()
    else if(e.key==='+'||e.key==='=')move(1.5)
    else if(e.key==='-')move(1/1.5)
    else return
    e.preventDefault()
  }
  box.addEventListener('wheel',e=>{
    e.preventDefault()
    move(Math.exp(-e.deltaY*(e.deltaMode ? .06 : .002)),e.offsetX,e.offsetY)
  },{passive:false})
  function gesture(){
    const [a,b=a]=pointers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(b.x-a.x,b.y-a.y)}
  }
  box.onpointerdown=e=>{
    if(e.button!==0||pointers.size>=2)return
    box.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY})
  }
  box.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return
    const a=gesture()
    pointers.set(e.pointerId,{x:e.offsetX,y:e.offsetY})
    const b=gesture()
    move(a.d&&b.d?b.d/a.d:1,b.x,b.y,b.x-a.x,b.y-a.y)
  }
  box.onpointerup=box.onpointercancel=box.onlostpointercapture=e=>pointers.delete(e.pointerId)
  return reset
}
const resetPhoto=photoControls()
function showPhoto(open){
  el('photoTools').hidden=!open
  el('map').inert=open
  el('expand').textContent=(document.body.classList.contains('expanded')?'Shrink ':'Expand ')+(open?'photo':'map')
  el('clue').hidden=!open
  el('swap').textContent=open?'View map':'View photo'
}
el('swap').onclick=()=>showPhoto(el('clue').hidden)
el('scene').onerror=()=>{el('clue').classList.remove('kg-loading');el('scene').style.visibility='visible';el('hint').textContent='Photo unavailable. The library may have changed.'}
function render(data) {
  const changed=state?.phase!==data.phase || state?.index!==data.index || state?.match!==data.match
  if(changed) stopReveal()
  state=data
  deadline=Date.now()+data.end-data.now
  if(!map) setup()
  el('copy').textContent='Copy '+data.code
  const {players,phase,index,me}=data
  const left=players.filter(p=>p.presence==='left').map(p=>p.name)
  const away=players.filter(p=>p.presence==='reconnecting').map(p=>p.name)
  const votes=players.filter(p=>p.id!==me && p.vote).map(p=>p.name)
  let message=''
  if(left.length) message=left.join(', ')+' left the room. '+(phase==='lobby'?'Create a new room to play.':'Rematch unavailable until they return.')
  else if(away.length) message='Reconnecting · '+away.join(', ')
  else if(phase==='final' && votes.length) message=players[me].vote?
    'Rematch requested · Waiting for the others.':votes.join(', ')+(votes.length===1?' wants':' want')+' a rematch! Tap Rematch to accept.'
  else if(phase==='final' && players[me].vote) message='Rematch requested · Waiting for friends.'
  else if(phase==='lobby' && changed && players.length>1 && players.every(p=>p.ready)) message=me?'Rematch accepted! Waiting for the host.':'Rematch accepted! Start the next game.'
  const notice=el('notice')
  if(notice.textContent!==message) notice.textContent=message
  notice.hidden=!message
  el('exit').classList.toggle('leave',!left.length)
  el('exit').textContent=left.length?'New room':'Leave room'
  reactions.hidden=!['study','guess','review'].includes(phase)
  if(reactions.hidden || (changed && phase==='study')) bursts.replaceChildren()
  el('game').classList.toggle('lobby',phase==='lobby')
  el('game').classList.toggle('final',phase==='final')
  el('invite').hidden=phase!=='lobby'
  if(phase!=='lobby' && el('qrDialog').open) el('qrDialog').close()
  if(changed && phase==='lobby') refreshLevels()
  difficulty.disabled=me!==0
  difficulty.value=data.difficulty||'Mixed'
  el('duration').disabled=me!==0
  el('duration').value=String(data.seconds)

  if(!changed || (phase!=='final' && phase!=='review')) standings(phase==='final'?selectedRound:index)
  if(!changed && phase==='review') paintReveal()
  if(changed) {
    expand(false)
    layers.clearLayers()
    pin=null
    el('history').replaceChildren()
    el('accuracy').textContent=''
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches) el('title').animate([{opacity:0,transform:'translateY(6px)'},{opacity:1}],{duration:280})
    const titles={lobby:'Room '+data.code,study:'Study the spot',guess:'Place your pin',review:'Round '+(index+1)+' results'}
    const hints={lobby:'Share the code with friends. The first player is the host.',study:'Remember the roads around the orange dot.',guess:'Tap to move your pin. Lock it before time runs out.',review:'Orange marks the target. Colours match the players.'}
    el('title').textContent=titles[phase]||'Final scores'
    el('hint').textContent=hints[phase]||'Choose a round below to review the pins.'
    el('swap').hidden=!data.photo||phase!=='guess'
    if(data.nextPhoto){
      const next=new Image()
      next.src='/api/photos?photo='+data.nextPhoto
    }
    showPhoto(!!data.photo && phase==='study')
    if(data.photo){
      const url='/api/photos?photo='+data.photo
      if(el('scene').getAttribute('src')!==url){
        const scene=el('scene'),clue=el('clue')
        clue.classList.add('kg-loading')
        scene.style.visibility='hidden'
        scene.onload=()=>{
          clue.classList.remove('kg-loading')
          scene.style.visibility='visible'
          resetPhoto()
          window.gameMotion?.photo(scene)
        }
        el('scene').fetchPriority='high'
        el('scene').src=url
      }
      if(phase==='study'){
        resetPhoto()
        el('title').textContent='Study the photo'
        el('hint').textContent='Pinch, scroll or use + and − to zoom. Drag to look around.'
      }
    }
    if(phase==='study'&&!data.photo) {
      map.invalidateSize()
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
    if(phase==='review'||phase==='final'){
      review(index)
      if(phase==='review' && players[me].rounds[index]?.score===5000) window.gameMotion?.celebrate()
      window.gameMotion?.reveal(el('title'))
    }
  }
  updateAction()
  clock()
}
function clock() {
  if(!state || document.hidden) return
  const left=Math.max(0,Math.ceil((deadline-Date.now())/1000))
  const caption=state.phase==='lobby'?state.players.length+' / 6':
    state.phase==='final'?'Final':'R'+(state.index+1)+'/5 · '+left+'s'
  if(el('clock').textContent!==caption) el('clock').textContent=caption
  if(state.phase==='lobby'||state.phase==='final') return
  const length=state.phase==='guess'?state.seconds:state.phase==='study'?10:8
  el('timer').value=Math.max(0,(deadline-Date.now())/(length*1000))
  el('timer').classList.toggle('urgent',left<=5)
  el('clock').classList.toggle('urgent',state.phase==='guess' && left<=5)
  if(!left && state.phase==='guess') action.disabled=true
}
document.addEventListener('visibilitychange',clock)
setInterval(()=>{if(state?.phase==='guess'||state?.phase==='study'||state?.phase==='review') clock()},200)
if(initial && /^[A-Z2-9]{6}$/.test(initial)) {
  el('code').value=initial
  if(sessionStorage.getItem('kg-room')===initial) connect({type:'join',code:initial})
  else {
    el('create').hidden=true
    el('nick').focus()
  }
}
