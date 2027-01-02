const ui=id=>document.getElementById(id)
let signup=false
function node(tag,text){
  const item=document.createElement(tag)
  item.textContent=text
  return item
}
function showBadges(stats,name){
  const {perfect,close,current,best}=stats.awards
  const {wins}=stats.battle
  const badges=[
    ['🎯','Bullseye','Score 5,000 on one pin',Number(perfect),1],
    ['📍','Local expert','Land all five pins within 50 m in one game',close,5],
    ['🏆','First victory','Win a multiplayer game outright',wins,1],
    ['👑','Champion','Win five multiplayer games outright',wins,5],
    ['🔥','On a roll','Complete three daily challenges in a row',best,3],
    ['🗓️','Full week','Complete seven daily challenges in a row',best,7]
  ]
  const unlocked=badges.filter(([, , ,value,goal])=>value>=goal).map(b=>b[1])
  try{
    const key='kg-earned-'+name
    const seen=JSON.parse(localStorage.getItem(key)||'[]')
    const fresh=unlocked.filter(title=>!seen.includes(title))
    localStorage.setItem(key,JSON.stringify(unlocked))
    if(fresh.length){
      const toast=node('div','★ Unlocked · '+fresh.join(' · '))
      toast.className='kg-toast'
      toast.setAttribute('role','status')
      document.body.append(toast)
      setTimeout(()=>toast.remove(),3400)
    }
  }catch{ /* Badge cards still work when browser storage is disabled. */ }
  ui('streak').textContent=current+'-day streak · Best '+best
  ui('earned').textContent=badges.filter(([, , ,value,goal])=>value>=goal).length+' / '+badges.length
  ui('badges').replaceChildren(...badges.map(([symbol,title,description,value,goal])=>{
    const card=node('article','')
    const earned=value>=goal
    const icon=node('div',symbol)
    icon.setAttribute('aria-hidden','true')
    const meter=node('progress','')
    meter.setAttribute('aria-label',title)
    meter.max=goal
    meter.value=Math.min(value,goal)
    card.classList.toggle('earned',earned)
    card.append(icon,node('h3',title),node('p',description),meter,
      node('strong',earned?'✓ Unlocked':value+' / '+goal))
    return card
  }))
}
function display(user){
  ui('auth').hidden=!!user
  ui('dashboard').hidden=ui('logout').hidden=!user
  ui('manage').hidden=true
  if(!user) return
  fetch('/api/locations?status=1').then(r=>{
    if(r.ok && !ui('dashboard').hidden) ui('manage').hidden=false
  }).catch(()=>{})
  const listed=!!user.stats.battle.listed
  ui('ranking').textContent=listed?'Leave leaderboard':'Join leaderboard'
  ui('ranking').onclick=()=>request({action:'ranking',listed:!listed})
  ui('username').textContent=user.name
  showBadges(user.stats,user.name)
  const names=['Tiger','Peacock','Elephant','Frog','Fox','Panda']
  ui('faces').replaceChildren(...['🐯','🦚','🐘','🐸','🦊','🐼'].map((face,avatar)=>{
    const b=node('button',face)
    b.setAttribute('aria-label',names[avatar])
    b.setAttribute('aria-pressed',String(user.avatar===avatar))
    b.onclick=()=>request({action:'avatar',avatar})
    return b
  }))
  ui('stats').replaceChildren(...['battle','solo'].map(kind=>{
    const s=user.stats[kind]
    const block=node('article','')
    block.append(node('b',kind==='solo'?'Solo practice':'Multiplayer'))
    block.append(node('div',s.games+' games · '+s.best.toLocaleString()+' best'))
    if(kind==='battle') block.append(node('div',s.wins+' wins · '+(s.games?Math.round(100*s.wins/s.games)+'%':'—')+' win rate'))
    block.append(node('div',s.pins?Math.round(s.metres/s.pins)+' m average error':'No pins yet'))
    return block
  }))
  ui('history').replaceChildren(...user.history.map(r=>{
    const row=node('div','')
    row.className='record'
    const title=node('div',r.label)
    title.append(node('time',new Date(r.date).toLocaleString()))
    row.append(title,node('b',r.outcome+' · '+r.score.toLocaleString()))
    return row
  }))
  if(!user.history.length) ui('history').textContent='Finish a game to see it here.'
}
function guestView(){
  const list=ui('deviceBests')
  list.replaceChildren()
  try{
    for(const area of ['Kattangal','Campus','Mixed']){
      for(const mode of ['free','30']){
        const scores=JSON.parse(localStorage.getItem('kg-v1-'+area+'-'+mode)||'[]')
        if(!Number.isFinite(scores?.[0]))continue
        const row=node('div','')
        row.className='record'
        row.append(node('div',area+(mode==='30'?' · 30 s':' · Free')),node('b',scores[0].toLocaleString()+' pts'))
        list.append(row)
      }
    }
    if(!list.children.length) list.textContent='Finish a practice game to see a score here.'
  }catch{list.textContent='Browser scores unavailable.'}
  ui('offline').hidden=false
}
ui('retryProfile').onclick=()=>request()
async function request(body){
  const status=ui('status')
  document.querySelectorAll('button').forEach(b=>b.disabled=true)
  status.textContent='Please wait…'
  try{
    const r=await fetch('/api/account',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
    const data=await r.json()
    if(r.status>=500){
      guestView()
      status.textContent=body?'Could not confirm that change. Check your profile before trying again.':'Cloud storage unavailable. Your account could not be loaded.'
      return
    }
    ui('offline').hidden=true
    if(!r.ok){
      if(r.status===401) display(null)
      status.textContent=data.error
      return
    }
    ui('password').value=''
    ui('confirm').value=''
    document.querySelector('details').open=false
    display(data.user)
    status.textContent=body?.action==='avatar'?'Avatar saved.':''
  }catch{
    guestView()
    status.textContent='Could not reach your profile. Check your connection or try again later.'
  }finally{
    document.querySelectorAll('button').forEach(b=>b.disabled=false)
  }
}
ui('switch').onclick=()=>{
  signup=!signup
  ui('heading').textContent=ui('submit').textContent=signup?'Create account':'Sign in'
  ui('switch').textContent=signup?'Already registered? Sign in':'Create an account'
  ui('password').autocomplete=signup?'new-password':'current-password'
  ui('help').hidden=!signup
  ui('status').textContent=''
}
ui('auth').onsubmit=e=>{
  e.preventDefault()
  request({action:signup?'register':'login',name:ui('name').value,password:ui('password').value})
}
ui('delete').onclick=()=>request({action:'delete',confirm:ui('confirm').value})
ui('logout').onclick=()=>request({action:'logout'})
request()
