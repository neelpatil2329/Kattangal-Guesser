const el=id=>document.getElementById(id)
let items=[],current,map,pin,url
async function request(data){
  const response=await fetch('/api/locations',data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  const result=await response.json()
  if(!response.ok) throw Error(result.error)
  return result
}
function place(lat,lng,center=false){
  if(!map) return
  if(!pin){
    pin=L.marker([lat,lng],{draggable:true}).addTo(map)
    pin.on('dragend',()=>mark(pin.getLatLng()))
  }
  pin.setLatLng([lat,lng])
  if(center) map.setView([lat,lng],17)
}
function mark({lat,lng}){
  el('lat').value=lat.toFixed(7)
  el('lng').value=lng.toFixed(7)
  place(lat,lng)
}
for(const field of ['lat','lng']) el(field).onchange=()=>{
  if(['lat','lng'].every(k=>el(k).validity.valid)) place(el('lat').valueAsNumber,el('lng').valueAsNumber,true)
}
function preview(){
  if(url) URL.revokeObjectURL(url)
  const file=el('file').files[0]
  url=file?URL.createObjectURL(file):null
  const src=url||(current && '/api/locations?photo='+current.id)
  el('hint').hidden=!!src
  el('picture').hidden=!src
  if(src) el('picture').src=src
  else el('picture').removeAttribute('src')
}
el('picture').onerror=()=>{el('feedback').textContent='Preview unavailable. Check the photo.'}
el('file').onchange=preview
function edit(item){
  current=item
  el('editor').reset()
  el('feedback').textContent=''
  el('heading').textContent=item?'Edit location':'New location'
  el('remove').hidden=!item
  el('file').required=!item
  el("published").checked=item?.published===true
  if(pin){pin.remove();pin=null}
  if(item){
    for(const k of ['title','area','difficulty','lat','lng']) el(k).value=item[k]
    place(item.lat,item.lng,true)
  }
  preview()
  el('count').textContent=items.filter(i=>i.published).length+' live · '+items.length+' saved'
  el('list').replaceChildren(...items.map(entry=>{
    const button=document.createElement('button')
    button.textContent=(entry.published?'Live · ':'Draft · ')+entry.title+' · '+entry.area+' / '+entry.difficulty
    button.setAttribute('aria-pressed',String(entry===item))
    button.onclick=()=>edit(entry)
    return button
  }))
}
el('add').onclick=()=>edit()
async function compress(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error('Choose a JPEG, PNG or WebP.')
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,6000/bitmap.width,3000/bitmap.height)
  canvas.width=Math.max(1,Math.round(bitmap.width*scale))
  canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  for(const quality of [.91,.82,.7,.55,.4]){
    const jpeg=canvas.toDataURL('image/jpeg',quality).split(',')[1]
    if(jpeg && jpeg.length<=4000000) return jpeg
  }
  throw Error('Try a smaller photo.')
}
async function change(action){
  const data={action,id:current?.id,version:current?.version}
  el('feedback').textContent='Working…'
  el('fields').disabled=true
  document.querySelector('aside').inert=true
  try{
    if(action==='save'){
      data.published=el('published').checked
      for(const k of ['title','area','difficulty']) data[k]=el(k).value
      for(const k of ['lat','lng']) data[k]=el(k).valueAsNumber
      if(el('file').files.length) data.jpeg=await compress(el('file').files[0])
    }
    const result=await request(data)
    items=result.items
    edit(action==='delete'?undefined:current?items.find(i=>i.id===current.id):items[0])
    el('feedback').textContent=result.warning||(action==='delete'?'Location deleted.':data.published?'Published.':'Saved privately.')
  }catch(e){el('feedback').textContent=e.message}
  finally{el('fields').disabled=false;document.querySelector('aside').inert=false}
}
el('editor').onsubmit=e=>{e.preventDefault();change('save')}
el('remove').onclick=()=>{if(current && confirm('Delete '+current.title+' and its photo permanently?')) change('delete')}
request().then(result=>{
  items=result.items
  el('studio').hidden=false
  el('message').textContent='Publish five different spots to unlock photo games. Unpublishing or replacing a photo can interrupt active games.'
  if(window.L){
    map=L.map('map').setView([11.32,75.93],15)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map)
    map.on('click',e=>mark(e.latlng.wrap()))
  }else el('map').textContent='Map unavailable. Enter coordinates below.'
  edit()
}).catch(e=>{el('message').textContent=e.message})
