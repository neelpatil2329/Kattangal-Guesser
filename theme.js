// Use Kattangal's local hour even when the player is travelling.
;(()=>{
  const clock=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',hourCycle:'h23'})
  function phase(date){
    const hour=Number(clock.format(date))
    if(hour<6 || hour>=19) return 'night'
    if(hour<10) return 'morning'
    if(hour<17) return 'day'
    return 'sunset'
  }
  if(typeof document==='undefined'){module.exports=phase;return}

  const key='kg-theme'
  const choices=['auto','morning','day','sunset','night']
  const root=document.documentElement
  let choice='auto'
  function read(){
    try{
      const value=localStorage.getItem(key)
      choice=choices.includes(value)?value:'auto'
    }catch{}
  }
  function apply(){
    const current=phase(new Date())
    const scene=choice==='auto'?current:choice
    if(root.dataset.scene!==scene) root.dataset.scene=scene
    const select=document.getElementById('theme')
    if(select){
      select.value=choice
      select.options[0].textContent='Auto · '+select.options[choices.indexOf(current)].textContent
    }
    if(document.body){
      let meta=document.querySelector('meta[name="theme-color"]')
      if(!meta){
        meta=document.createElement('meta')
        meta.name='theme-color'
        document.head.append(meta)
      }
      meta.content=getComputedStyle(root).getPropertyValue('--ink').trim()
    }
  }
  read()
  apply()
  document.addEventListener('DOMContentLoaded',()=>{
    const select=document.getElementById('theme')
    select?.addEventListener('change',()=>{
      choice=select.value
      try{localStorage.setItem(key,choice)}catch{}
      apply()
    })
    apply()
  })
  window.addEventListener('storage',e=>{
    if(e.key===key||e.key===null){read();apply()}
  })
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) apply()})
  window.addEventListener('pageshow',apply)
  setInterval(()=>{
    if(!document.hidden && choice==='auto' && root.dataset.scene!==phase(new Date())) apply()
  },30000)
})()
