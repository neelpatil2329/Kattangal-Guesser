// Animate presentation only. Leaflet owns the map transforms and pin coordinates.
window.gameMotion=(()=>{
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const active=new Map()
  function play(element,frames,duration){
    if(reduced.matches||!element?.animate) return
    active.get(element)?.cancel()
    const effect=element.animate(frames,{duration,easing:'ease-out'})
    active.set(element,effect)
    effect.onfinish=effect.oncancel=()=>{
      if(active.get(element)===effect) active.delete(element)
    }
  }
  reduced.addEventListener?.('change',()=>{
    if(reduced.matches) for(const effect of active.values()) effect.cancel()
  })
  return {
    // Only touch the original text node. A new round replaces it.
    count(element,value,prefix='',suffix=''){
      const label=element.firstChild
      if(!value||reduced.matches||document.hidden||label?.nodeType!==3) return
      const final=label.data,start=performance.now()
      const format=new Intl.NumberFormat('en-US')
      let last=-50
      function step(now){
        if(!label.isConnected) return
        const elapsed=now-start
        if(elapsed>=360||reduced.matches||document.hidden){label.data=final;return}
        if(elapsed-last>=32){
          label.data=prefix+format.format(Math.round(value*(1-(1-elapsed/360)**3)))+suffix
          last=elapsed
        }
        requestAnimationFrame(step)
      }
      step(start)
    },
    celebrate(){
      if(reduced.matches||document.hidden||!document.body.animate) return
      const burst=document.createElement('div')
      burst.className='kg-burst'
      burst.setAttribute('aria-hidden','true')
      document.body.append(burst)
      for(let i=0;i<12;i++){
        const bit=document.createElement('i')
        burst.append(bit)
        const x=(i-5.5)*7, y=12+(i*7)%20
        play(bit,[{transform:'translate(0,0)'},{transform:'translate('+x/2+'vw,-'+y+'vh) rotate(160deg)',offset:.45},
          {transform:'translate('+x+'vw,12vh) rotate(360deg)',opacity:0}],820)
      }
      setTimeout(()=>burst.remove(),850)
    },
    photo(element){
      play(element,[{opacity:.5},{opacity:1}],150)
    },
    pin(marker){
      play(marker.getElement?.(),[
        {strokeWidth:'16px',strokeOpacity:.25},
        {strokeWidth:'3px',strokeOpacity:1}
      ],340)
    },
    reveal(element){
      play(element,[
        {textShadow:'0 0 0 transparent',color:'#fff'},
        {textShadow:'0 0 16px #9dd5beaa',color:'#9dd5be',offset:.32},
        {}
      ],650)
    }
  }
})()
