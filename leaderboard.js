const el=id=>document.getElementById(id)
const table=document.querySelector('table')
let data,user,period='weekly'
function render(){
  const weekly=period==='weekly'
  el('weekly').setAttribute('aria-pressed',String(weekly))
  el('all').setAttribute('aria-pressed',String(!weekly))
  if(!data) return
  const date=new Date(data.start).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short'})
  el('period').textContent=weekly?'Week of '+date+' · Resets Monday at midnight IST. Matches count by start time.':'All recorded multiplayer matches · Best possible score 25,000'
  const rows=data[period]
  const mine=rows.find(row=>row.name===user?.name)
  el('personal').hidden=!user
  el('personal').textContent=mine?'Your rank #'+mine.rank+' · '+mine.best.toLocaleString()+' best · '+mine.games+' games':
    user?.stats.battle.listed?'Finish a multiplayer match to rank for this period.':'Join the leaderboard from your profile.'
  table.hidden=!rows.length
  el('status').textContent=rows.length?'':'No ranked players yet. Join from your profile and finish a multiplayer match.'
  table.tBodies[0].replaceChildren(...rows.map(row=>{
    const tr=document.createElement('tr')
    tr.dataset.rank=row.rank
    if(row===mine) tr.className='mine'
    for(const text of ['#'+row.rank,row.name,row.best.toLocaleString(),row.wins+'/'+row.games,row.rate+'%']){
      const td=document.createElement('td')
      td.textContent=text
      tr.append(td)
    }
    return tr
  }))
}
async function load(){
  el('retry').hidden=true
  el('status').textContent='Loading rankings…'
  try{
    const r=await fetch('/api/rankings')
    if(!r.ok) throw Error()
    data=await r.json()
    render()
  }catch{
    el('status').textContent='Could not load the leaderboard.'
    el('retry').hidden=false
  }
}
for(const key of ['weekly','all']) el(key).onclick=()=>{period=key;render()}
el('retry').onclick=load
fetch('/api/account').then(r=>r.json()).then(result=>{user=result.user;render()}).catch(()=>{})
load()
