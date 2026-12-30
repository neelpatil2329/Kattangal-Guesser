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
