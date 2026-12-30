// The palm crowns are anchored in the original 1672 x 941 landscape.
;(()=>{
  const canvas=document.getElementById('breeze')
  const sky=document.getElementById('sunset')
  const ctx=canvas.getContext('2d')
  if(!ctx) return
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const {sin,cos,PI}=Math
  let width,height,scale,left,top,time=0,last=0,frame=0
  const crowns=[
    [774,712,79],[936,482,61],[1069,476,58],[992,559,42],
    [772,431,30],[915,375,28],[1165,311,28],[1235,276,26],
    [1280,293,26],[1420,277,26],[1514,239,42]
  ]
  function wind(x){
    const t=time-x*.0016
    return .54*sin(1.6*t)+.31*sin(2.8*t+.7)+.15*sin(4.9*t)
  }

  // A bending stem carries paired, tapered leaflets. Tips lag behind the base.
  function frond(x,y,dx,dy,bow,phase,color,light){
    const length=Math.hypot(dx,dy)
    const gust=wind(x)
    const t=time*3+phase
    const bend=length*(.105*gust+.028*sin(t))
    const side=dx<0?-1:1
    function point(u){
      return [x+dx*u+bend*u*u,
        y+dy*u-4*bow*u*(1-u)+side*bend*u*u*.65+length*.018*u*sin(t-u*4)]
    }
    ctx.beginPath()
    ctx.moveTo(x,y)
    for(let i=1;i<=16;i++) ctx.lineTo(...point(i/16))
    ctx.strokeStyle=light
    ctx.lineWidth=Math.max(1,length*.012)
    ctx.stroke()
    const count=length>100?32:14
    ctx.fillStyle=color
    ctx.beginPath()
    for(let i=1;i<count;i++){
      const u=i/count
      const [px,py]=point(u)
      const span=length*(.04+.16*sin(PI*u))*(1+.15*sin(i*73+phase))
      for(const s of [-1,1]){
        const flutter=.08*sin(t*2.1-5*u+i*.7)+.25*gust
        const a=px+span*(side*(.43+s*.32)+flutter)
        const b=py+span*(.8+s*.23+flutter*.25)
        const w=length/count*(.24+.24*sin(PI*u))
        ctx.moveTo(px-w,py)
        ctx.quadraticCurveTo(a-w,py+span*.22,a,b)
        ctx.quadraticCurveTo(a+w,py+span*.15,px+w,py)
      }
    }
    ctx.fill()
  }
  function palms(){
    ctx.save()
    ctx.translate(left,top)
    ctx.scale(scale,scale)
    for(const [x,y,r] of crowns){
      if(left+(x+r)*scale<0||left+(x-r)*scale>width) continue
      const sway=r*.062*wind(x)
      for(const side of [-1,1]){
        for(let i=0;i<3;i++){
          frond(x+sway,y,side*r*[1.12,.86,.6][i],r*[.16,-.56,.64][i],r*.34,
            i+side+x,'#031c19',side>0?'#284628':'#103228')
        }
      }
    }
    // Silhouettes along the upper edge catch the strongest gusts.
    const near='#021619'
    frond(1535,0,-239,169,56,2,near,'#103133')
    frond(1535,0,-119,203,29,6,near,'#113133')
    frond(1535,0,131,92,24,4,near,'#113133')
    frond(151,0,161,83,45,1,near,'#062428')
    frond(151,0,82,110,15,4,near,'#062428')
    ctx.restore()
    if(left+1535*scale>width+110){
      frond(width+12,-12,-150,92,25,1,near,'#123537')
      frond(width+12,-12,-65,119,19,2,near,'#123537')
    }
  }
  function air(){
    for(let i=0;i<9;i++){
      const u=(time/(6+i%4)+i*.382)%1
      const x=(width+320)*u-160
      const y=height*(.13+(i*.237)%.7)
      const len=Math.min(width*.24,185)*(1+.2*sin(i))
      const wave=v=>y+11*sin(v*.014+time*.83+i)+5*sin(v*.022-time+i)
      const fade=sin(PI*u)**2*(.65+.35*sin(time*1.8+i))
      const gradient=ctx.createLinearGradient(x-len,0,x,0)
      gradient.addColorStop(0,'#d1fff000')
      gradient.addColorStop(.76,'#d1fff079')
      gradient.addColorStop(1,'#d1fff000')
      ctx.globalAlpha=fade
      ctx.strokeStyle=gradient
      ctx.lineWidth=1.4
      ctx.beginPath()
      for(let j=0;j<=24;j++){
        const v=x-len*j/24
        ctx.lineTo(v,wave(v))
      }
      ctx.stroke()
      if(i%2){
        ctx.save()
        ctx.translate(x,wave(x))
        ctx.rotate(.6*sin(time*3+i))
        ctx.scale(1,cos(time*4+i))
        ctx.fillStyle=i%3?'#abd66e':'#e3c277'
        ctx.beginPath()
        ctx.moveTo(-7,0)
        ctx.quadraticCurveTo(-1,-5,7,0)
        ctx.quadraticCurveTo(0,5,-7,0)
        ctx.fill()
        ctx.restore()
      }
    }
    ctx.globalAlpha=1
  }
  function draw(){
    ctx.clearRect(0,0,width,height)
    if(!reduced.matches){palms();air()}
  }
  function resize(){
    width=canvas.clientWidth
    height=canvas.clientHeight
    const dpr=Math.min(devicePixelRatio,1.5)
    canvas.width=Math.round(width*dpr)
    canvas.height=Math.round(height*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
    scale=Math.max(width*1.04/1672,height*1.04/941)
    const horizon=parseFloat(getComputedStyle(canvas).getPropertyValue('--horizon'))/100
    left=(width*1.04-1672*scale)*horizon-width*.02
    top=(height-941*scale)/2
    Object.assign(sky.style,{width:1672*scale+'px',height:941*scale+'px',left:left+'px',top:top+'px'})
    draw()
  }
  function tick(now){
    if(now-last>=32){
      if(last) time+=Math.min(now-last,100)/1000
      last=now
      draw()
    }
    frame=requestAnimationFrame(tick)
  }
  function sync(){
    cancelAnimationFrame(frame)
    last=0
    draw()
    if(!reduced.matches&&!document.hidden&&!document.body.classList.contains('paused'))
      frame=requestAnimationFrame(tick)
  }
  new ResizeObserver(resize).observe(canvas)
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']})
  reduced.addEventListener('change',sync)
  document.addEventListener('visibilitychange',sync)
  resize()
  sync()
})()
