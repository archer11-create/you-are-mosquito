'use strict';
const surface=get('canvas'),pad=document.createElement('div'),fingers=new Map()
pad.id='pad';pad.innerHTML='<div id="stick"><i></i></div><div id="lift">升<br>│<br>降</div><button id="dash">閃避</button><button id="bite">停靠</button><button id="watch">注視</button><button id="options">設定</button>'
document.body.append(pad)
window.touchMode=matchMedia('(pointer:coarse)').matches
const portraitNow=()=>matchMedia('(orientation:portrait)').matches&&(touchMode||matchMedia('(any-pointer:coarse)').matches)
const emit=(...a)=>{record(...a);return window.bridge?.(...a)}
let trace=null
function guide(){
 document.body.classList.toggle('touch',touchMode)

}
window.guide=guide
function device(t){
 if(t===touchMode||portraitNow()&&!t)return
 cancelTouches();window.touchMode=t;guide();refreshInsets()

}
addEventListener('keydown',e=>{if(!e.repeat&&['KeyW','KeyS','KeyA','KeyD','KeyH','Escape'].includes(e.code))device(false)},true)
addEventListener('click',e=>{if(e.pointerType==='touch')device(true)},true)
addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.pointerType==='mouse')device(e.pointerType==='touch')},true)
const OUTER=.85,INNER=.78
const prototype=new URLSearchParams(location.search)
const escapeTrial=prototype.has('escape')
trace=prototype.has('trace')?[]:null
window.r2Trace=trace
window.traceFlight=record
function record(...a){if(trace){trace.push([performance.now(),...a]);if(trace.length>500)trace.shift()}}
let bound=false,busy=false,liftRAF=0
const stick=get('stick')
stick.hidden=true
function activate(f){
 if(f.level<OUTER||!fingers.has(f.id))return
 const ms=performance.now()-f.start
 if(bound&&!f.consumed&&ms>=65){emit('leave');f.consumed=true}
 if(ms>=80&&!bound&&!busy){
  f.fast=true;stick.classList.add('fast');emit('boost',true);return
 }
 if(ms<180)f.timer=setTimeout(()=>activate(f),Math.max(8,(ms<65?65:80)-ms))
}
function axis(f,x,y){
 const radius=stick.offsetWidth/2,dx=x-f.x,dy=y-f.y
 const raw=Math.hypot(dx,dy)
 const ux=raw?dx/raw:0,uy=raw?dy/raw:0
 const reach=Math.max(1,Math.min(radius,uy>0?(innerHeight-f.y)/uy:radius))
 const v=Math.min(1,raw/reach),old=f.level||0
 const mag=Math.pow(Math.max(0,Math.min(1,(v-.07)/(.85-.07))),1.7)
 f.level=v
 if(raw>radius){f.x+=ux*(raw-radius)*.45;f.y+=uy*(raw-radius)*.45}
 stick.style.left=f.x+'px';stick.style.top=f.y+'px'
 stick.style.setProperty('--angle',Math.atan2(uy,ux)+'rad')
 stick.firstChild.style.transform='translate('+ux*v*radius*.72+'px,'+uy*v*radius*.72+'px)'
 emit('stick',mag*ux,-mag*uy)
 if(bound&&f.anchor&&v>.6&&ux*f.anchor[0]+uy*f.anchor[1]<-.65&&!f.reverse){
  emit('leave');f.reverse=true;f.consumed=true
 }
 f.unit=[ux,uy]
 if(v<INNER){
  f.consumed=false;f.reverse=false
  if(f.fast){emit('boost',false);stick.classList.remove('fast');f.fast=false}
 }
 if(v<OUTER)clearTimeout(f.timer)
 else if(old<OUTER){f.start=performance.now();activate(f)}
}
function select(f,dx,dy){
 const d=Math.hypot(dx,dy)
 if(d>16)f.drag=true
 if(f.drag&&d<=8){f.cancel=true;f.escape=false;emit('discard')}
 if(f.cancel||!f.drag)return
 const b=get('dash').getBoundingClientRect()
 f.escape=escapeTrial&&Math.hypot(f.x+dx-b.left-b.width/2,f.y+dy-b.top-b.height/2)<b.width*.35
 const u=Math.max(.05,Math.min(.95,.5+dx*1.6/innerWidth)),v=Math.max(.05,Math.min(.95,.5+dy*1.6/innerHeight))
 if(f.prev&&performance.now()-f.prev.t<50&&Math.hypot(dx-f.prev.dx,dy-f.prev.dy)<2)return
 f.prev={dx,dy,t:performance.now()}
 emit('aim',u,v)

}
const LOOK={slop:3,hold:200,slow:0.7,fast:2.2,angle:82,span:.32}
function turnGain(distance,ms){
 const speed=distance/Math.max(1,ms)*844/innerWidth
 const x=Math.min(1,Math.max(0,(speed-LOOK.slow)/(LOOK.fast-LOOK.slow)))
 return LOOK.angle*Math.PI/180/(innerWidth*LOOK.span)*(1+x*x*(3-2*x))
}
function move(e){
 const f=fingers.get(e.pointerId);if(!f)return
 const x=e.clientX,y=e.clientY,dx=x-f.x,dy=y-f.y,now=e.timeStamp||performance.now()
 record('move',f.role,x,y)
 if(f.role==='stick'){
  if(Math.hypot(x-f.originX,y-f.originY)>LOOK.slop)f.moved=true
  axis(f,x,y)
 }
 if(f.role==='bite'&&!f.cancel){
  select(f,dx,dy)
  get('dash').classList.toggle('escape',!!f.escape)
 }
 if(f.role==='look'&&Math.hypot(dx,dy)>0){
  if(Math.hypot(x-f.originX,y-f.originY)>LOOK.slop)f.moved=true
  const gain=turnGain(Math.hypot(dx,dy),now-f.last)
  emit('look',dx*gain,dy*gain)
  f.x=x;f.y=y;f.last=now
 }
 if(f.role==='lift'){
  const b=get('lift').getBoundingClientRect()
  f.lift=Math.max(-1,Math.min(1,(.5-(y-b.top)/b.height)*3))
  get('lift').style.setProperty('--level',(50-f.lift*40)+'%');emit('lift',f.lift)
 }
}
function end(id,cancel=false){
 const f=fingers.get(id);if(!f)return
 fingers.delete(id);record(cancel?'cancel':'release',f.role)
 if(f.role==='stick'){
  if(!cancel&&!f.moved&&!f.multi&&performance.now()-f.start<=LOOK.hold)emit('skin_up');else emit('skin_cancel')
  clearTimeout(f.timer);stick.hidden=true;stick.classList.remove('fast');emit('stick',0,0);emit('boost',false)
 }
 if(f.role==='lift'){
  const t=performance.now()
  function settle(){
   const v=cancel?0:Math.max(0,1-(performance.now()-t)/120)
   emit('lift',f.lift*v);get('lift').style.setProperty('--level',(50-f.lift*v*40)+'%')
   if(v)liftRAF=requestAnimationFrame(settle)
  }
  settle()
 }
 if(f.role==='look'){
  emit('pointing',false)
  if(!cancel&&!f.moved&&!f.multi&&performance.now()-f.start<=LOOK.hold)emit('skin_up');else emit('skin_cancel')
 }
 if(f.role==='bite'){
  get('dash').classList.remove('escape')
 
  if(cancel||f.cancel||f.escape)emit('discard')
  else emit('up')
  if(!cancel&&!f.cancel&&f.escape)emit('dash')
 }
}
function cancelTouches(){
 cancelAnimationFrame(liftRAF)
 for(const id of [...fingers.keys()])end(id,true)
 emit('touch_cancel')
}
window.cancelTouches=cancelTouches
addEventListener('contextmenu',e=>{if(e.target.closest('#pad,canvas'))e.preventDefault()})
get('watch').onclick=()=>emit('gaze',.5,.5)
get('options').onclick=()=>emit('menu')
pad.onpointerdown=e=>{
 if(['watch','options'].includes(e.target.id))return
 e.preventDefault()
 let role=e.target.id
 if(role==='pad'){
  for(const id of ['dash','lift','bite','options','watch']){
   const b=get(id).getBoundingClientRect()
   if(b.width&&e.clientX>b.left-10&&e.clientX<b.right+10&&e.clientY>b.top-10&&e.clientY<b.bottom+10)return
  }
  role=e.clientX<innerWidth*.45?'stick':'look'
 }
 if([...fingers.values()].some(f=>f.role===role)){
  for(const other of fingers.values())other.multi=true
  return
 }
 pad.setPointerCapture(e.pointerId)
 const now=performance.now(),f={id:e.pointerId,x:e.clientX,y:e.clientY,start:now,last:e.timeStamp||now,role}
 fingers.set(f.id,f);record('press',role,f.x,f.y)
 f.originX=f.x;f.originY=f.y
 if(fingers.size>1)for(const v of fingers.values())v.multi=true
 if(role==='stick'){stick.hidden=false;emit('skin_down',f.x/innerWidth,f.y/innerHeight)}
 if(role==='lift')cancelAnimationFrame(liftRAF)
 if(role==='look'){emit('pointing',true);if(!f.multi)emit('skin_down',f.x/innerWidth,f.y/innerHeight)}
 if(role==='dash'){
  for(const v of fingers.values())if(v.role==='look')v.multi=true
  for(const other of fingers.values())if(other.role==='bite'){other.cancel=true;end(other.id,true)}
  emit('dash')
 }
 if(role==='bite'){f.cancel=bound||busy;emit('down')}
 move(e)
}
pad.onpointermove=move
pad.onpointerup=e=>{move(e);end(e.pointerId)}
pad.onpointercancel=pad.onlostpointercapture=e=>end(e.pointerId,true)
let suspended=false,eligible=0
function shield(){
 const p=portraitNow(),s=get('shield')
 s.hidden=!p&&!suspended
 s.textContent=p?'請橫放手機':'點一下繼續'
 s.disabled=p
}
function interrupt(){
 if(!document.hidden&&document.hasFocus()&&!portraitNow())return
 suspended=surface.dataset.control!=='READY';cancelTouches();shield()
}
function back(){if(['READY','PAUSED_MENU','CONTROLS_MENU'].includes(surface.dataset.control))suspended=false;eligible=performance.now()+180;shield()}
addEventListener('blur',interrupt);addEventListener('focus',back)
document.addEventListener('visibilitychange',()=>document.hidden?interrupt():back())
addEventListener('resize',()=>{if(portraitNow())interrupt();else back()})
get('shield').onclick=()=>{
 if(portraitNow()||performance.now()<eligible||!document.hasFocus())return
 suspended=false;shield()
 if(surface.dataset.control==='PAUSED_BACKGROUND')emit('resume_click',320,320,320,320)
}
const insetProbe=document.createElement('div')
insetProbe.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
document.body.append(insetProbe)
new MutationObserver(()=>{if(['READY','PAUSED_MENU','CONTROLS_MENU'].includes(surface.dataset.control)){suspended=false;shield()}}).observe(surface,{attributes:true,attributeFilter:['data-control']})
function refreshInsets(){
 const s=getComputedStyle(insetProbe)
 emit('insets',parseFloat(s.paddingLeft)/innerWidth,parseFloat(s.paddingTop)/innerHeight,parseFloat(s.paddingRight)/innerWidth,parseFloat(s.paddingBottom)/innerHeight,touchMode)
}
window.refreshInsets=refreshInsets
addEventListener('resize',refreshInsets);window.visualViewport?.addEventListener('resize',refreshInsets);addEventListener('orientationchange',refreshInsets)
guide();shield()
addEventListener('keydown',e=>{
 if(e.key==='Alt'&&!e.repeat&&['PAUSED_MENU','CONTROLS_MENU'].includes(surface.dataset.control)){
  suspended=true;eligible=Infinity;shield()
 }
},true)
addEventListener('keyup',e=>{if(e.key==='Alt'&&suspended)back()},true)

const ring=document.createElement('div')
ring.id='reticle'
ring.innerHTML='<i></i><small></small>'
document.body.append(ring)

window.touchHint=(text,attached,pct,focused)=>{
 record('hint',text,pct)
 if(attached&&!bound)for(const f of fingers.values())if(f.role==='stick'){
  f.anchor=f.unit;f.consumed=f.level>=INNER;f.fast=false;stick.classList.remove('fast')
 }
 bound=attached;busy=text==='中止'
 const bite=get('bite'),label={'衣物鎖':'停靠 🔒','吸血中':'離開','淡點':'·','再點離開':'離開'}[text]||text
 if(bite.dataset.kind!==text){
  bite.textContent=label
  ring.lastChild.textContent=text==='淡點'?'':label
 }
 if(get('watch').getAttribute('aria-pressed')!==String(focused))get('watch').setAttribute('aria-pressed',String(focused))
 ring.classList.toggle('focused',focused)
 for(const el of [bite,ring]){
  if(el.dataset.kind!==text)el.dataset.kind=text
  el.style.setProperty('--arc',pct*3.6+'deg');el.style.setProperty('--fraction',pct/100)
 }
}
