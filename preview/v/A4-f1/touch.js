'use strict';
const surface=get('canvas'),pad=document.createElement('div'),fingers=new Map()
pad.id='pad';pad.innerHTML='<div id="stick"><i></i></div><div id="lift">升<br>│<br>降</div><button id="dash">閃避</button><button id="bite">停靠</button><button id="options">設定</button>'
document.body.append(pad)
window.touchMode=matchMedia('(pointer:coarse)').matches
const portraitNow=()=>matchMedia('(orientation:portrait)').matches&&(touchMode||matchMedia('(any-pointer:coarse)').matches)
const emit=(...a)=>window.bridge?.(...a)
function guide(){
 document.body.classList.toggle('touch',touchMode)
 if(get('help'))get('help').textContent=touchMode?'左側滑動飛行，右側拖曳轉向。滑槽升降，按閃避後持續加速。長按停靠或吸血，放開離開。':'WASD 飛行 · Space／X 升降 · 滑鼠轉向 · 右鍵閃避加速 · 長按左鍵停靠吸血 · H 指南'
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
function end(id,cancel=false){
 const f=fingers.get(id);if(!f)return
 fingers.delete(id)
 if(f.role==='stick'){get('stick').hidden=true;emit('stick',0,0)}
 if(f.role==='lift')emit('lift',0)
 if(cancel&&f.role==='bite')return emit('touch_cancel')
 if(['dash','bite'].includes(f.role))emit(f.role,false,cancel)
}
function cancelTouches(){for(const id of [...fingers.keys()])end(id,true)}
window.cancelTouches=cancelTouches
get('stick').hidden=true
function move(e){
 const f=fingers.get(e.pointerId);if(!f)return
 const x=e.clientX,y=e.clientY,dx=x-f.x,dy=y-f.y
 if(f.role==='look'){emit('look',dx,dy);f.x=x;f.y=y;return}
 if(f.role==='stick'){
 const d=Math.hypot(dx,dy),r=Math.max(42,d)
 get('stick').firstChild.style.transform='translate('+dx*32/r+'px,'+dy*32/r+'px)'
 emit('stick',d<6?0:dx/r,d<6?0:-dy/r);return
 }
 const b=get(f.role).getBoundingClientRect()
 if(x<b.left||x>b.right||y<b.top||y>b.bottom)return end(e.pointerId)
 if(f.role==='lift')emit('lift',y<b.top+b.height/2?1:-1)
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
 fingers.set(e.pointerId,{role,x:e.clientX,y:e.clientY})
 if(role==='stick'){const s=get('stick');s.hidden=false;s.style.left=e.clientX+'px';s.style.top=e.clientY+'px'}
 if(role==='dash'||role==='bite')emit(role,true,false)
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
window.touchHint=text=>{get('bite').textContent=text;get('bite').style.background=text==='可吸血'?'#d93e30':text==='衣物鎖'?'#ad6216':''}
