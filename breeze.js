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
  // Use the original landscape as the only source of colour, below the mist.
  const grove=document.getElementById('grove')
  let renderGrove=()=>{},started=false
  function loadGrove(){
    started=true
    const photo=new Image()
    photo.onload=()=>{
      const gl=grove.getContext('webgl',{antialias:false,depth:false})
      if(!gl) return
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
            float t=clock-joint.x*.0016-abs(joint.w)*.16;
            float gust=.54*sin(1.6*t)+.31*sin(2.8*t+.7)+.15*sin(4.9*t);
            float lift=joint.w*(.46*gust+.12*sin(4.*t+joint.y*.07));
            vec2 point=uv+joint.z*vec2(gust,lift)/size;
            gl_Position=vec4(point*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
          }`)
        attach(gl.FRAGMENT_SHADER,`
          precision mediump float;
          uniform sampler2D scene;
          varying mediump vec2 uv;
          void main(){gl_FragColor=texture2D(scene,uv);}`)
        gl.linkProgram(program)
        if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return
        gl.useProgram(program)
        const texture=gl.createTexture()
        gl.bindTexture(gl.TEXTURE_2D,texture)
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
        for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
          gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE)
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,photo)

        // Precompute the bend once. Fix the stem and taper to zero outside each crown.
        const vertices=[],indices=[],cols=209,rows=118
        const trees=[...crowns,[1390,83,155,135,1535],[222,25,109,96,151]]
        for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++){
          const x=i*8,y=j*941/rows
          let bend=0,side=0
          for(const [cx,cy,r,h=r,root=cx] of trees){
            const dx=(x-cx)/r,dy=(y-cy)/h,d=dx*dx+dy*dy
            if(d>=1.6) continue
            const reach=Math.min(1,Math.abs(x-root)/r*1.7+Math.max(0,-dy))
            const weight=Math.min(7,r*.075)*reach*Math.min(1,(1.6-d)*.96)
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
        renderGrove(time)
      }
      grove.addEventListener('webglcontextlost',event=>{
        event.preventDefault()
        renderGrove=()=>{}
      })
      grove.addEventListener('webglcontextrestored',build)
      build()
    }
    photo.src='hills.webp'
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
    if(!reduced.matches&&!started) loadGrove()
    last=0
    if(reduced.matches) ctx.clearRect(0,0,width,height)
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
