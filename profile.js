const ui=id=>document.getElementById(id)
let signup=false
function node(tag,text){
  const item=document.createElement(tag)
  item.textContent=text
  return item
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
async function request(body){
  const status=ui('status')
  document.querySelectorAll('button').forEach(b=>b.disabled=true)
  status.textContent='Please wait…'
  try{
    const r=await fetch('/api/account',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
    const data=await r.json()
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
    status.textContent='Profiles require the hosted game. Check your connection and reload.'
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
