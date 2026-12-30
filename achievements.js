const {day}=require('./daily')
const gap=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000

function record(stats,rounds,date){
  const awards=stats.awards??={}
  const hits=rounds.filter(r=>Number.isFinite(r.distance))
  if(hits.some(r=>r.score===5000)) awards.perfect=true
  const close=hits.filter(r=>r.distance<=50).length
  awards.close=Math.max(awards.close||0,close)
  if(!date||rounds.length!==5||awards.last>=date) return
  awards.streak=gap(date,awards.last)===1?awards.streak+1:1
  awards.best=Math.max(awards.best||0,awards.streak)
  awards.last=date
}

// Old profiles retain only the most recent daily attempt and aggregate battle results.
function snapshot(user,today=day(Date.now())){
  const stats={awards:{...user.stats.awards}}
  if(user.daily) record(stats,user.daily.rounds,user.daily.date)
  const a=stats.awards
  const perfectGame=user.stats.battle.best===25000
  return {
    perfect:!!a.perfect||perfectGame,
    close:perfectGame?5:a.close||0,
    current:gap(today,a.last)<=1?a.streak||0:0,
    best:a.best||0
  }
}
module.exports={record,snapshot}
