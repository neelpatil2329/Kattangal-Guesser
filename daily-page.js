const el=id=>document.getElementById(id)
let player
async function refresh(body){
  el('status').textContent=''
  el('visibility').disabled=true
  try{
    const response=await fetch('/api/daily',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
    if(!response.ok) throw Error()
    const state=await response.json()
    player=state.player
    el('date').textContent=new Date(state.date).toLocaleDateString('en-IN',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric'}).toUpperCase()
    const n=player?.rounds.length||0
    el('streak').hidden=!player
    if(player){
      const {current,best}=player.awards
      el('streak').textContent='Daily streak · '+current+' day'+(current===1?'':'s')+' · Personal best '+best
    }
    el('sharing').hidden=!player
    el('visibility').textContent=player?.listed?'Leave daily board':'Join daily board'
    el('progress').textContent=n===5?'Completed · '+player.score.toLocaleString()+' / 25,000':
      !state.available?n?'A photo is unavailable. Your locked pins are saved.':'Waiting for five distinct published locations. No attempt has been used today.':
      !player?'Sign in to save your five guesses.':n?n+' of 5 locked · '+player.score.toLocaleString()+' points':'Ready for your first photo?'
    el('start').hidden=!state.available||n===5
    el('start').href=player?'viewer.html?daily':'profile.html'
    el('start').textContent=!player?'Sign in':n?'Resume round '+(n+1):'Play today'
    const board=await fetch('/api/daily?board=1')
    if(!board.ok) throw Error()
    const {players}=await board.json()
    el('empty').textContent=players.length?'':'No public scores yet today.'
    document.querySelector('table').hidden=!players.length
    document.querySelector('tbody').replaceChildren(...players.map(row=>{
      const tr=document.createElement('tr')
      tr.dataset.rank=row.rank
      if(row.name===player?.name) tr.className='mine'
      for(const value of ['#'+row.rank,row.name,row.score.toLocaleString()]){
        const td=document.createElement('td')
        td.textContent=value
        tr.append(td)
      }
      return tr
    }))
  }catch{
    el('empty').textContent=''
    if(!player && el('start').hidden){
      el('progress').textContent='Daily challenge unavailable. Try map practice while online scores are offline.'
      el('start').href='play.html'
      el('start').textContent='Map practice'
      el('start').hidden=false
    }
    el('status').textContent='Could not refresh online scores. Try again later.'
  }finally{el('visibility').disabled=false}
}
el('visibility').onclick=()=>refresh({action:'visibility',listed:!player.listed})
refresh()
