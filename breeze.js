// The palm crowns are anchored in the original 1672 x 941 landscape.
;(()=>{
  const canvas=document.getElementById('breeze')
  const sky=document.getElementById('sunset')
  const ctx=canvas.getContext('2d')
  if(!ctx) return
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const {sin,cos,PI}=Math
  let width,height,scale,left,top,time=0,last=0,frame=0
  // Canopy centre, horizontal and vertical radii, optional stem x in village.webp.
  const crowns=[
    [777,716,101,89],[936,496,78,74],[1072,479,62,68],[994,562,44],
    [645,541,47],[704,490,36],[771,436,37],[825,417,26],[851,385,26],
    [918,376,35],[986,372,24],[1033,344,24],[1110,316,27],[1162,322,34],
    [1230,280,29],[1280,298,29],[1391,290,26],[1417,280,30],[1515,245,49],
    [1410,75,166,146,1530],[194,28,139,110,144],
    [112,788,210,156,92],[966,881,115,86,973]
  ]
  // Use the original landscape as the only source of colour, below the mist.
  let grove=document.getElementById('grove')
  // Switch the village lighting once per daylight boundary, never per frame.
  const daylight=document.createElement('canvas')
  daylight.id='daylight'
  daylight.width=grove.width
  daylight.height=grove.height
  grove.before(daylight)
  function unlitVillage(photo){
    const paint=daylight.getContext('2d')
    paint.drawImage(photo,0,0)
    // Only the village below the skyline. Match bright amber light and its
    // softer reflections, leaving the red roof tiles and green palms intact.
    const patch=paint.getImageData(750,300,922,641)
    const p=patch.data
    const ramp=t=>Math.max(0,Math.min(1,t))
    for(let i=0;i<p.length;i+=4){
      const r=p[i],g=p[i+1],b=p[i+2]
      if(r<95||r<=g||g<=b) continue
      const x=750+i/4%922,y=300+Math.floor(i/4/922)
      const road=y>655 || (y>560 && x<1270 && y<620)
      const amber=ramp((r-b-27)/45)*ramp((g-b-4)/22)
      const a=amber*ramp((r-95)/85)*ramp((g/r-.29)/.21)
      const shade=road?g*.62:19+g*.22
      p[i]+=a*(shade-r)
      p[i+1]+=a*(shade+13-g)
      p[i+2]+=a*(shade+19-b)
    }
    paint.putImageData(patch,750,300)
  }
  let renderGrove=()=>{}
  function loadGrove(){
    const photo=new Image()
    photo.onload=()=>{
      const root=document.documentElement
      const isDay=()=>['morning','day'].includes(root.dataset.scene)
      let source,refresh=()=>{}
      function lighting(){
        const next=isDay()?daylight:photo
        if(source===next) return
        if(next===daylight&&!daylight.dataset.ready){
          unlitVillage(photo)
          daylight.dataset.ready='true'
        }
        source=next
        refresh()
      }
      lighting()
      new MutationObserver(lighting).observe(root,{attributes:true,attributeFilter:['data-scene']})
      function enableMotion(){
        if(reduced.matches) return
        reduced.removeEventListener('change',enableMotion)
        startRenderer()
      }
      reduced.addEventListener('change',enableMotion)
      enableMotion()
      // Keep the painted fronds moving on browsers without WebGL.
      // Cache feathered crowns once per lighting change, then pivot at the stem.
      function startCanvas(){
        const layer=document.createElement('canvas')
        layer.width=grove.width
        layer.height=grove.height
        const paint=layer.getContext('2d')
        if(!paint) return
        grove.replaceWith(layer)
        layer.id='grove'
        grove=layer
        let patches
        refresh=()=>{
          patches=crowns.map(([x,y,r,h=r,root=x])=>{
            const patch=document.createElement('canvas')
            patch.width=2*r
            patch.height=2*h
            const brush=patch.getContext('2d')
            brush.drawImage(source,r-x,h-y)
            brush.translate(r,h)
            brush.scale(r,h)
            const mask=brush.createRadialGradient(0,0,.58,0,0,1)
            mask.addColorStop(0,'black')
            mask.addColorStop(1,'transparent')
            brush.globalCompositeOperation='destination-in'
            brush.fillStyle=mask
            brush.fillRect(-1,-1,2,2)
            return {patch,x,y,r,h,root}
          })
          renderGrove(time)
        }
        renderGrove=t=>{
          paint.drawImage(source,0,0)
          for(const {patch,x,y,r,h,root} of patches){
            const phase=t-x*.0024
            const angle=.085*sin(1.85*phase)+.022*sin(3.4*phase+y*.02)
            paint.save()
            paint.translate(root,y)
            paint.rotate(angle)
            paint.drawImage(patch,x-root-r,-h)
            paint.restore()
          }
        }
        refresh()
      }
      function startRenderer(){
        const gl=grove.getContext('webgl',{antialias:false,depth:false})
        if(!gl) return startCanvas()
        function build(){
          const program=gl.createProgram()
          function attach(type,source){
            const shader=gl.createShader(type)
            gl.shaderSource(shader,source)
            gl.compileShader(shader)
            gl.attachShader(program,shader)
            gl.deleteShader(shader)
          }
          attach(gl.VERTEX_SHADER,`
            attribute vec4 joint;
            uniform float clock;
            varying mediump vec2 uv;
            void main(){
              vec2 size=vec2(1672.,941.);
              uv=joint.xy/size;
              // A passing gust bends the frond first, then the tips follow.
              float t=clock-joint.x*.0024-abs(joint.w)*.32;
              float gust=.80*sin(1.85*t)+.20*sin(3.4*t+joint.y*.012);
              float flutter=sin(5.8*t+joint.y*.065+joint.w*2.);
              gust+=.11*flutter;
              float lift=joint.w*(.68*gust+.19*flutter);
              vec2 point=uv+joint.z*vec2(gust,lift)/size;
              gl_Position=vec4(point*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
            }`)
          attach(gl.FRAGMENT_SHADER,`
            precision mediump float;
            uniform sampler2D scene;
            varying mediump vec2 uv;
            void main(){gl_FragColor=texture2D(scene,uv);}`)
          gl.linkProgram(program)
          if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return startCanvas()
          gl.useProgram(program)
          const texture=gl.createTexture()
          gl.bindTexture(gl.TEXTURE_2D,texture)
          gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
          for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
            gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)


          // Precompute the bend once. Fix the stem and taper to zero outside each crown.
          const vertices=[],indices=[],cols=209,rows=118
          for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++){
            const x=i*8,y=j*941/rows
            let bend=0,side=0
            for(const [cx,cy,r,h=r,root=cx] of crowns){
              const dx=(x-cx)/r,dy=(y-cy)/h,d=dx*dx+dy*dy
              if(d>=1.6) continue
              const reach=Math.min(1,Math.abs(x-root)/r*1.7+Math.max(0,-dy))
              const edge=Math.min(1,x/32,(1672-x)/32,y/24,(941-y)/24)
              const weight=edge*Math.min(14,r*.132)*reach*Math.min(1,(1.6-d)*1.15)
              if(weight>bend){bend=weight;side=(x-root)/r}
            }
            const k=vertices.length/4
            vertices.push(x,y,bend,side)
            if(i&&j) indices.push(k-cols-2,k-cols-1,k,k,k-1,k-cols-2)
          }
          function upload(target,data){
            gl.bindBuffer(target,gl.createBuffer())
            gl.bufferData(target,data,gl.STATIC_DRAW)
          }
          upload(gl.ARRAY_BUFFER,new Float32Array(vertices))
          upload(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices))
          const joint=gl.getAttribLocation(program,'joint')
          gl.enableVertexAttribArray(joint)
          gl.vertexAttribPointer(joint,4,gl.FLOAT,false,0,0)
          const clock=gl.getUniformLocation(program,'clock')
          renderGrove=t=>{
            gl.uniform1f(clock,t)
            gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)
          }
          refresh=()=>{
            gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)
            renderGrove(time)
          }
          refresh()
        }
        grove.addEventListener('webglcontextlost',event=>{
          event.preventDefault()
          refresh=()=>{}
          renderGrove=()=>{}
        })
        grove.addEventListener('webglcontextrestored',build)
        build()
      }
    }
    photo.src='village.webp'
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
    if(!reduced.matches){renderGrove(time);air()}
  }
  function resize(){
    if(width===canvas.clientWidth && height===canvas.clientHeight) return
    width=canvas.clientWidth
    height=canvas.clientHeight
    // Keep the transparent wind layer under one megapixel, including on HiDPI displays.
    const dpr=Math.min(devicePixelRatio,1.5,Math.sqrt(950000/Math.max(1,width*height)))
    const w=Math.round(width*dpr),h=Math.round(height*dpr)
    if(canvas.width!==w) canvas.width=w
    if(canvas.height!==h) canvas.height=h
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
    grove.style.visibility=reduced.matches?"hidden":"visible"
    last=0
    if(reduced.matches) ctx.clearRect(0,0,width,height)
    if(!reduced.matches&&!document.hidden&&!document.body.classList.contains('paused'))
      frame=requestAnimationFrame(tick)
  }
  new ResizeObserver(resize).observe(canvas)
  new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class']})
  reduced.addEventListener('change',sync)
  document.addEventListener('visibilitychange',sync)
  loadGrove()
  resize()
  sync()
})()
