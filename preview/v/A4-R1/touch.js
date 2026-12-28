'use strict';
const surface=get('canvas'),pad=document.createElement('div'),fingers=new Map()
pad.id='pad';pad.innerHTML='<div id="stick"><i></i></div><div id="lift">升<br>│<br>降</div><button id="dash">閃避</button><button id="bite">停靠</button><button id="options">設定</button>'
document.body.append(pad)
window.touchMode=matchMedia('(pointer:coarse)').matches
const portraitNow=()=>matchMedia('(orientation:portrait)').matches&&(touchMode||matchMedia('(any-pointer:coarse)').matches)
const emit=(...a)=>window.bridge?.(...a)
function guide(){
 document.body.classList.toggle('touch',touchMode)
 if(get('help'))get('help').textContent=touchMode?'左側飛行，外圈加速。右側轉向，滑槽升降。點按停靠或吸血，再點離開。':'WASD 飛行 · Space／X 升降 · 滑鼠轉向 · 右鍵閃避加速 · 長按左鍵停靠吸血 · H 指南'
}
window.guide=guide
function device(t){
 if(t===touchMode||portraitNow()&&!t)return
 cancelTouches();window.touchMode=t;guide();refreshInsets()
 if(surface.dataset.control==='PLAYING')emit('menu')
}
addEventListener('keydown',e=>{if(!e.repeat&&['KeyW','KeyS','KeyA','KeyD','KeyH','Escape'].includes(e.code))device(false)},true)
addEventListener('click',e=>{if(e.pointerType==='touch')device(true)},true)
addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||e.pointerType==='mouse')device(e.pointerType==='touch')},true)
const OUTER=.85,INNER=.78,RADIUS=44
let lastTap=-Infinity,resetLift=0,attached=false
function stickTime(f){
 if(fingers.get(f.id)!==f || f.level<OUTER)return
 const elapsed=performance.now()-f.since
 if(attached && elapsed>=65 && !f.exit){
  f.exit=true;emit('leave')
 }
 if(elapsed>=80 && !attached && !f.boost){
  get('stick').style.borderColor='#fdab73'
  f.boost=true;emit('boost',true)
 }
 if(elapsed<80 || (attached&&elapsed<180))f.timer=setTimeout(()=>stickTime(f),Math.max(8,elapsed<65?65-elapsed:80-elapsed))
}
function end(id,cancel=false){
 const f=fingers.get(id);if(!f)return
 fingers.delete(id)
 if(f.role==='stick'){get('stick').style.borderColor='';clearTimeout(f.timer);get('stick').hidden=true;emit('stick',0,0);emit('boost',false)}
 if(f.role==='lift'){
  get('lift').style.setProperty('--level','50%')
  const start=performance.now()
  function settle(){
   const ratio=1-(performance.now()-start)/120
   if(cancel||ratio<=0){resetLift=0;emit('lift',0);return}
   emit('lift',f.lift*ratio);resetLift=requestAnimationFrame(settle)
  }
  settle()
 }
}
function cancelTouches(){if(resetLift){cancelAnimationFrame(resetLift);resetLift=0;emit("lift",0)}for(const id of [...fingers.keys()])end(id,true)}
window.cancelTouches=cancelTouches
get('stick').hidden=true
function move(e){
 const f=fingers.get(e.pointerId);if(!f)return
 const x=e.clientX,y=e.clientY,dx=x-f.x,dy=y-f.y
 if(f.role==='look'){emit('look',dx,dy);f.x=x;f.y=y;return}
 if(f.role==='stick'){
 const d=Math.hypot(dx,dy),r=Math.max(RADIUS,d)
 const was=f.level||0
 f.level=d/RADIUS
 if(f.level<INNER&&f.boost){f.boost=false;emit('boost',false)}
 if(f.level<OUTER){clearTimeout(f.timer);f.exit=false}
 else if(was<OUTER){f.since=performance.now();stickTime(f)}
 get('stick').style.borderColor=f.boost?'#fdab73':''
 get('stick').firstChild.style.transform='translate('+dx*32/r+'px,'+dy*32/r+'px)'
 emit('stick',d<6?0:dx/r,d<6?0:-dy/r);return
 }
 const b=get(f.role).getBoundingClientRect()
 if(x<b.left||x>b.right||y<b.top||y>b.bottom)return end(e.pointerId)
 if(f.role==='lift'){
  f.lift=Math.min(1,Math.max(-1,(.5-(y-b.top)/b.height)*4))
  get('lift').style.setProperty('--level',(50-f.lift*40)+'%')
  emit('lift',f.lift)
 }
}
get('options').onclick=()=>{if(surface.dataset.control==='PLAYING')emit('menu')}
pad.onpointerdown=e=>{
 if(e.target.id==='options')return
 e.preventDefault();pad.setPointerCapture(e.pointerId)
 let role=e.target.id

 if(role==='pad'){
 for(const id of ['dash','lift','bite','options']){
 const b=get(id).getBoundingClientRect()
 if(e.clientX>b.left-10&&e.clientX<b.right+10&&e.clientY>b.top-10&&e.clientY<b.bottom+10)return
 }
 role=e.clientX<innerWidth*.45?'stick':'look'
 }
 if([...fingers.values()].some(f=>f.role===role))return
 if(role==='lift'&&resetLift){cancelAnimationFrame(resetLift);resetLift=0}
 fingers.set(e.pointerId,{role,id:e.pointerId,x:e.clientX,y:e.clientY})
 if(role==='stick'){const s=get('stick');s.hidden=false;s.style.left=e.clientX+'px';s.style.top=e.clientY+'px'}
 window.dismissGuide?.(role==='stick'?'left':'right')
 if(role==='dash'||(role==='bite'&&performance.now()-lastTap>=170)){
  if(role==='bite')lastTap=performance.now()
  emit(role,true)
  window.pulse?.()
 }
 move(e)
}
pad.onpointermove=move;pad.onpointerup=e=>end(e.pointerId)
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
 suspended=true;cancelTouches();shield()
}
function back(){eligible=performance.now()+180;shield()}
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
function refreshInsets(){
 const s=getComputedStyle(insetProbe)
 emit('insets',parseFloat(s.paddingLeft)/innerWidth,parseFloat(s.paddingTop)/innerHeight,parseFloat(s.paddingRight)/innerWidth,parseFloat(s.paddingBottom)/innerHeight,touchMode)
}
window.refreshInsets=refreshInsets
addEventListener('resize',refreshInsets)
guide();shield()
addEventListener('keydown',e=>{
 if(e.key==='Alt'&&!e.repeat&&['READY','PAUSED_MENU','CONTROLS_MENU'].includes(surface.dataset.control)){
  suspended=true;eligible=Infinity;shield()
 }
},true)
addEventListener('keyup',e=>{if(e.key==='Alt'&&suspended)back()},true)
window.touchHint=(text,bound)=>{attached=bound;get('bite').textContent=({'停靠':'待機','可停靠':'停靠','衣物鎖':'衣物停靠','可吸血':'吸血','受阻':'離開受阻'})[text]||text;get('bite').style.background=text==='可吸血'?'#d93e30':text==='衣物鎖'?'#ad6216':''}
