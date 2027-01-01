'use strict';
const surface=get('canvas'),pad=document.createElement('div'),fingers=new Map()
pad.id='pad';pad.innerHTML='<div id="stick"><i></i></div><div id="lift">升<br>│<br>降</div><button id="dash">閃避</button><button id="bite">停靠</button><button id="watch">目標鎖定</button><button id="options">設定</button>'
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
 const ms=performance.now()-f.boostStart
 if(bound&&!f.consumed&&ms>=65){emit('leave');f.consumed=true}
 if(ms>=80&&!bound&&!busy){
  f.fast=true;stick.classList.add('fast');emit('boost',true);return
 }
 if(ms<180)f.timer=setTimeout(()=>activate(f),Math.max(8,(ms<65?65:80)-ms))
}
function axis(f,x,y){
 const radius=geometry5.radius,dx=x-f.x,dy=y-f.y
 const raw=Math.hypot(dx,dy)
 const ux=raw?dx/raw:0,uy=raw?dy/raw:0
 const v=Math.min(1,raw/radius)
 let old=f.level||0
 const mag=v<=.06?0:v<.35?(v-.06)*.2/.29:v<.70?.2+(v-.35)*.5/.35:Math.min(1,.7+2*(v-.7))
 if(f.unit&&mag>.14&&ux*f.unit[0]+uy*f.unit[1]<-.85){
  clearTimeout(f.timer);old=0;f.fast=false;emit('boost',false);stick.classList.remove('fast')
 }
 f.level=v
 if(raw>radius){f.x+=ux*(raw-radius);f.y+=uy*(raw-radius)}
 stick.style.transform='translate3d('+f.x+'px,'+f.y+'px,0)'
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
 else if(old<OUTER&&!f.fast){f.boostStart=performance.now();activate(f)}
}
function select(f,dx,dy){
 const d=Math.hypot(dx,dy)
 if(d>16)f.drag=true
 if(f.drag&&d<=8){f.cancel=true;f.escape=false;spot.hidden=true;emit('discard')}
 if(f.cancel||!f.drag)return
 const b=geometry5.dash
 f.escape=escapeTrial&&Math.hypot(f.x+dx-b.left-b.width/2,f.y+dy-b.top-b.height/2)<b.width*.35
 const u=Math.max(.05,Math.min(.95,.5+dx*1.6/innerWidth)),v=Math.max(.05,Math.min(.95,.5+dy*1.6/innerHeight))
 if(f.prev&&performance.now()-f.prev.t<50&&Math.hypot(dx-f.prev.dx,dy-f.prev.dy)<2)return
 f.prev={dx,dy,t:performance.now()}
 emit('aim',u,v);pin5(u*innerWidth,v*innerHeight)

}
const LOOK={slop:3,hold:200,fine:.18,slow:0.54,fast:2.2,angle:100,span:.32}
function turnGain(distance,ms,vertical=false){
 const speed=distance/Math.max(1,ms)*844/innerWidth
 const x=Math.min(1,Math.max(0,(speed-LOOK.slow)/(LOOK.fast-LOOK.slow)))
 const u=Math.min(1,Math.max(0,(speed-LOOK.fine)/(LOOK.slow-LOOK.fine)))
 const base=.55+.45*u*u*(3-2*u)
 return LOOK.angle*Math.PI/180/(innerWidth*LOOK.span)*(base+(vertical ? .35 : 1.2)*x*x*(3-2*x))
}
function move(e){
 const f=fingers.get(e.pointerId);if(!f)return
 const x=e.clientX,y=e.clientY,dx=x-f.x,dy=y-f.y,now=e.timeStamp||performance.now()
 record('move',f.role,x,y)
 if(!geometry5)measure5()
 if(!geometry5)return
 if(f.role==='stick'){
  if(Math.hypot(x-f.originX,y-f.originY)>LOOK.slop)f.moved=true
  if(!f.skin||f.moved)axis(f,x,y)
 }
 if(f.role==='look'&&Math.hypot(x-f.originX,y-f.originY)>LOOK.slop)f.moved=true
 if(f.moved&&tapOwner===f.id){emit('skin_cancel');tapOwner=null;spot.hidden=true}
 if(f.role==='bite'&&!f.cancel){
  select(f,dx,dy)
  get('dash').classList.toggle('escape',!!f.escape)
 }
 if(f.role==='look'&&(dx||dy)){
  const d=Math.hypot(dx,dy),elapsed=now-f.last
  if(f.moved||!f.skin)emit('look',dx*turnGain(d,elapsed),dy*turnGain(d,elapsed,true))
  f.x=x;f.y=y;f.last=now
 }
 if(f.role==='lift'){
  const b=geometry5.lift
  f.lift=Math.max(-1,Math.min(1,(.5-(y-b.top)/b.height)*2))
  get('lift').style.setProperty('--level',(50-f.lift*40)+'%');emit('lift',f.lift)
 }
}
function end(id,cancel=false){
 const f=fingers.get(id);if(!f)return
 fingers.delete(id);record(cancel?'cancel':'release',f.role)
 if(f.role==='stick'){
  if(tapOwner===id){emit(!cancel&&!f.moved&&performance.now()-f.start<=LOOK.hold?'skin_up':'skin_cancel');tapOwner=null;spot.hidden=true}
  clearTimeout(f.timer);stick.hidden=true;stick.classList.remove('fast');emit('stick',0,0);emit('boost',false)
 }
 if(f.role==='lift'){
  emit('lift',0);get('lift').style.setProperty('--level','50%')
 }
 if(f.role==='look'){
  emit('pointing',false)
  if(tapOwner===id){emit(!cancel&&!f.moved&&performance.now()-f.start<=LOOK.hold?'skin_up':'skin_cancel');tapOwner=null;spot.hidden=true}
 }
 if(f.role==='bite'){
  spot.hidden=true;get('dash').classList.remove('escape')
 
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
get('watch').onpointerdown=e=>{e.preventDefault();emit('gaze',.5,.5)}
get('options').onclick=()=>emit('menu')
// Snapshot after layout changes. No geometry reads on the drag path.
let geometry5=null
function measure5(){
 if(!touchMode||surface.dataset.control!=='PLAYING')return
 const buttons=['dash','lift','bite','options','watch','expand5'].map(id=>get(id).getBoundingClientRect())
 if(!buttons[0].width)return
 const radius=stick.offsetWidth/2
 if(radius>0)geometry5={radius,dash:buttons[0],lift:buttons[1],buttons}
}
function invalidate5(){
 geometry5=null
 requestAnimationFrame(measure5)
}
new ResizeObserver(invalidate5).observe(pad)
document.addEventListener('fullscreenchange',invalidate5)
pad.onpointerdown=e=>{
 if(!geometry5)measure5()
 if(!geometry5)return
 if(['watch','options','expand5'].includes(e.target.id))return
 e.preventDefault()
 let role=e.target.id
 if(role==='pad'){
  for(const b of geometry5.buttons){
   if(b.width&&e.clientX>b.left-10&&e.clientX<b.right+10&&e.clientY>b.top-10&&e.clientY<b.bottom+10)return
  }
  role=e.clientX<innerWidth*.45?'stick':'look'
 }
 if([...fingers.values()].some(f=>f.role===role)){
  for(const other of fingers.values())other.multi=true
  return
 }
 if(role==="bite"&&get("bite").ariaDisabled==="true")return
 pad.setPointerCapture(e.pointerId)
 const now=performance.now(),f={id:e.pointerId,x:e.clientX,y:e.clientY,start:now,last:e.timeStamp||now,role}
 fingers.set(f.id,f);record('press',role,f.x,f.y)
 f.originX=f.x;f.originY=f.y
 if(fingers.size>1)for(const v of fingers.values())v.multi=true
 if(role==='stick'){stick.hidden=false;stick.style.transform='translate3d('+f.x+'px,'+f.y+'px,0)';stick.firstChild.style.transform='none'}
 if(role==='look')emit('pointing',true)
 if((role==='stick'||role==='look')&&tapOwner===null&&!bound&&!busy&&![...fingers.values()].some(t=>t.role==='bite'||t.role==='dash')){
  tapOwner=f.id;emit('skin_down',f.x/innerWidth,f.y/innerHeight)
  if(f.skin)pin5(f.x,f.y)
 }
 if(role==='dash'){
  for(const v of fingers.values())if(v.role==='look')v.multi=true
  for(const other of fingers.values())if(other.role==='bite'){other.cancel=true;end(other.id,true)}
  if(tapOwner!==null){tapOwner=null;spot.hidden=true;emit("skin_cancel")}
  emit("dash")
 }
 if(role==='bite'){if(tapOwner!==null){tapOwner=null;spot.hidden=true;emit('skin_cancel')}f.cancel=bound||busy;emit('down')}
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
 const bite=get('bite'),label={'衣物鎖':'停靠','吸血中':'離開','淡點':'·','再點離開':'離開'}[text]||text
 if(bite.dataset.kind!==text||bite.dataset.mode!==String(touchMode)){
  bite.dataset.mode=String(touchMode)
  if(touchMode)paint5(text,attached);else bite.textContent=label
  ring.lastChild.textContent=touchMode?(['吸血中','被擋住了','再靠近一點','離開空間不足'].includes(text)?text:''):text==='淡點'?'':label
 }
 for(const el of [bite,ring]){
  if(el.dataset.kind!==text)el.dataset.kind=text
  el.style.setProperty('--arc',pct*3.6+'deg');el.style.setProperty('--fraction',pct/100)
 }
}

/* Touch HUD. Gameplay, settings and pause decisions belong to the scene. */
const glyph5={
 gear:'M9 3h6l1 3 3-1 3 5-2 2 2 2-3 5-3-1-1 3H9l-1-3-3 1-3-5 2-2-2-2 3-5 3 1z M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
 expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
 watch:'M8 3H3v5m0 8v5h5m8 0h5v-5m0-8V3h-5M15 9a3 3 0 1 0-6 0 3 3 0 1 0 6 0M6 18q6-9 12 0',
 dash:'M1 7h10M4 12h4M1 17h9m-2 4 7-11H9l13-7-6 9h5z',
 needle:'M3 21 15 9m-5 2 8-8 3 3-8 8z',
 bite:'M2 17 14 5m-5 2 5-5 3 3-5 5zM17 11q-8 10 0 11 8-1 0-11z',
 land:'M3 21h18M12 3v13m-6-6 6 6 6-6',
 leave:'M3 21h18M6 16 18 4H8m10 0v10',
 cancel:'M5 5l14 14m0-14L5 19',
 blocked:'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M5 5l14 14',
 lift:'M6 7l6-5 6 5M6 17l6 5 6-5M5 12h14',
 stick:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 12l7-7h-5m5 0v5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 slide:'M2 12h20m-6-6 6 6-6 6M8 6l-6 6 6 6',
 tap:'M9 10a5 5 0 1 1 8 0M5 10a9 9 0 0 1 17 0M8 22l-5-7q1-3 8 1V8q2-4 4 0v5l6 2-2 7z',
 drag:'M6 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0M6 18C21 18 4 5 20 5l-4-3m4 3-3 4',
 return:'M20 18H9a6 6 0 0 1 0-12h8m-5-4 5 4-5 4M19 13l-2 9',
 ring:'M12 2a10 10 0 1 1-10 10M7 12l4 4 6-8',
 near:'M2 12h12m-5-5 5 5-5 5M21 2q-7 10 0 20'
}
const pic5=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyph5[k]+'"/></svg>'
function add5(parent,id,html='',tag='div'){
 const el=document.createElement(tag);el.id=id;el.innerHTML=html;parent.append(el);return el
}
for(const [id,k,name] of [['options','gear','設定'],['watch','watch','目標鎖定'],['dash','dash','閃避']]){
 get(id).innerHTML=pic5(k)+(id==='options'?'':name);get(id).ariaLabel=name
}
get('lift').innerHTML='<i></i>'
const full5=add5(pad,'expand5',pic5('expand'),'button')
full5.ariaLabel='恢復全螢幕'
function syncFull5(){
 full5.hidden=!document.fullscreenEnabled||!!document.fullscreenElement
 if(get('restore5'))get('restore5').hidden=full5.hidden
}
function request5(){if(!pending)mobileScreen(true)}
full5.onclick=request5
document.addEventListener('fullscreenchange',()=>{if(touchMode)cancelTouches();syncFull5()})
addEventListener('resize',()=>{if(touchMode&&fingers.size)cancelTouches()})
syncFull5()
let tapOwner=null
const spot=add5(document.body,'spot5')
spot.hidden=true
window.f5Hit=hit=>{const f=fingers.get(tapOwner);if(f)f.skin=hit}
let spotTimer5
function pin5(x,y){clearTimeout(spotTimer5);spotTimer5=setTimeout(()=>spot.hidden=true,200);spot.hidden=false;spot.style.left=x+'px';spot.style.top=y+'px'}
function paint5(text,on){
 if(text==="被擋住了"||text==="再靠近一點")spot.hidden=true
 const [k,label]=on?['leave','離開']:({'中止':['cancel','取消'],'衣物鎖':['land','停靠'],'停靠':['land','停靠'],'吸血':['bite','吸血'],'被擋住了':['blocked','']}[text]||['needle',''])
 const b=get('bite')
 b.ariaDisabled=String(!label);b.ariaLabel=label||text;b.innerHTML=pic5(k)+label
}
const hud5=add5(document.body,'hud5','<b></b><b></b><div>怒氣值<meter min="0" max="100"></meter></div><strong></strong><output>叮咬成功 ＋1</output>')
const [total5,time5,anger5,message5,plus5]=hud5.children
let count5=0,scoreTimer5
window.f5Reset=()=>{
 bound=false;busy=false
 count5=0;clearTimeout(scoreTimer5);plus5.hidden=true;ring.classList.remove('success5','impact5')
 f5Menu('hide');cancelTouches()
}
plus5.hidden=true
window.f5HUD=(n,t,a,status,impact)=>{
 total5.textContent='叮咬 '+n+' 次'
 time5.textContent=t<0?'教程 '+n+'/3':String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
 anger5.firstElementChild.value=a;message5.textContent=status
 ring.classList.toggle('impact5',impact)
 if(n>count5){
  ring.style.setProperty("--arc","360deg")
  plus5.hidden=false;clearTimeout(scoreTimer5)
  if(!window.lessMotion?.())ring.classList.add('success5')
  scoreTimer5=setTimeout(()=>{plus5.hidden=true;ring.classList.remove('success5')},880)
 }
 count5=n
}
const menu5=add5(document.body,'menu5')
menu5.hidden=true
let prefs5,timer5,repeat5
function stop5(){clearTimeout(timer5);clearInterval(repeat5)}
function btn5(key,title){return '<button data-action="'+key+'">'+title+'</button>'}
function slider5(k){
 const [,title,min,max,step,def]=prefs5[k],cam=k==='look'||k==='vertical'
 return '<div class="field5"><label for="s5'+k+'">'+title+'</label><b id="v5'+k+'"></b><div>'+
 (cam?'<button data-adjust="'+k+'" data-d="-5">−</button>':'')+
 '<small>'+min+'</small><div class="rail5" style="--pos:'+100*(def-min)/(max-min)+'%"><input type="range" id="s5'+k+'" data-key="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'"></div><small>'+max+'</small>'+
 (cam?'<button data-adjust="'+k+'" data-d="5">＋</button>':'')+'</div></div>'
}
window.f5Values=json=>{
 prefs5=JSON.parse(json)
 for(const k of ['look','vertical','cruise','boost','dash']){
  if(!get('s5'+k))continue
  const v=prefs5[k][0];get('s5'+k).value=v
  get('v5'+k).textContent=k==='look'||k==='vertical'?v+'%':v.toFixed(2)+' m/s'
 }
 if(get('blur5')){get('blur5').classList.toggle('on5',prefs5.blur);get('off5').classList.toggle('on5',!prefs5.blur)}
 if(get('err5'))get('err5').textContent=prefs5.failed?'本次設定未保存':''
}
function book5(n){
 const item=(k,label)=>'<div>'+pic5(k)+label+'</div>'
 const pages=[
 '<div class="map5">'+item('stick','左拇指推動飛行<br>推住外圈加速')+item('slide','右側空白處滑動轉鏡')+item('gear','設定')+item('watch','目標鎖定')+item('lift','升降')+item('bite','吸血')+item('dash','閃避')+'</div>按一下目標鎖定，鏡頭轉向人類，不會一直跟隨。',
 '<div class="steps5">'+item('near','① 靠近外露皮膚')+item('tap','② 點皮膚開始吸血')+item('ring','③ 等進度環填滿')+item('leave','④ 點離開或閃避')+'</div>衣物與家具只能停靠。中途離開進度歸零，遇到危險可以立即閃避。',
 '<div class="steps5">'+item('drag','拖動吸血鍵選部位')+item('return','拖回取消<br>放開搖桿回中')+item('slide','向反方向推搖桿急停')+item('land','點停靠附著表面')+item('dash','點閃避緊急逃生')+'</div>升降條放手回中，仍可移動與轉鏡。'
 ]
 get('body5').innerHTML='<nav>'+['基本操作','停靠與吸血','進階操作'].map((t,i)=>btn5('p'+i,t)).join('')+'</nav>'+pages[n]
 menu5.querySelector('[data-action=p'+n+']').classList.add('on5')
}
window.f5Menu=(layer,json,title)=>{
 stop5();menu5.hidden=layer==='hide'||!touchMode
 if(menu5.hidden){menu5.replaceChildren();return}
 prefs5=JSON.parse(json)
 menu5.innerHTML='<header>'+btn5('back','← 返回')+(layer==='pause'?'已暫停':btn5('controls','操控')+btn5('guide','操作指南'))+'<span id="err5"></span>'+(title?'':btn5('play','繼續遊戲'))+'</header><div id="body5"></div>'
 const body=get('body5')
 const showControls=()=>{
  stop5()
  body.innerHTML='<div class="cols5"><div>'+['cruise','boost','dash'].map(slider5).join('')+'加速須快於一般，必要時連動。'+btn5('flight','還原飛行預設')+'</div><div>'+slider5('look')+slider5('vertical')+'高速動態模糊 <button id="blur5">開</button> <button id="off5">關</button> '+btn5('camera','還原鏡頭預設')+'<div id="trial5">試滑 <i>◎</i></div></div></div>'
  f5Values(JSON.stringify(prefs5))
  const test=get('trial5');let point,point5={x:0,y:0}
  test.onpointerdown=e=>{if(!point){test.setPointerCapture(e.pointerId);point=e}}
  test.onpointermove=e=>{
   if(point?.pointerId!==e.pointerId)return
   const x=e.clientX-point.clientX,y=e.clientY-point.clientY,d=Math.hypot(x,y),dt=e.timeStamp-point.timeStamp
   const offset=(n,k,vertical)=>Math.min(1,Math.max(-1,(vertical?point5.y:point5.x)+n*turnGain(d,dt,vertical)*prefs5[k][0]/100))
   point5={x:offset(x,'look',false),y:offset(y,'vertical',true)};test.firstElementChild.style.transform='translate('+point5.x*100+'px,'+point5.y*20+'px)'
   point=e
  }
  test.onlostpointercapture=test.onpointerup=test.onpointercancel=e=>{if(point?.pointerId===e.pointerId){point=null;point5={x:0,y:0};test.firstElementChild.style.transform=''}}
 }
 if(layer==='pause'){
  body.innerHTML='<div class="actions5">'+btn5('options','操控與操作指南')+'<button id="restore5">恢復全螢幕</button>'+btn5('restart','重新開始')+btn5('title','返回標題')+'</div>'
  get('restore5').onclick=request5;syncFull5()
 }else showControls()
 menu5.onclick=e=>{
  if(['blur5','off5'].includes(e.target.id))emit('panel','value','blur',+(e.target.id==='blur5'))
  const key=e.target.dataset.action;if(!key)return
  stop5()
  if(key==='controls')showControls()
  else if(key==='guide'||/^p\d$/.test(key))book5(+key[1]||0)
  else if(['flight','camera'].includes(key)){const b=e.target;if(b.dataset.confirm==='yes'){emit('panel','value',key,0);b.textContent=b.dataset.original;delete b.dataset.confirm}else{b.dataset.original=b.textContent;b.dataset.confirm='yes';b.textContent='再點確認還原';setTimeout(()=>{b.textContent=b.dataset.original;delete b.dataset.confirm},2500)}}
  else emit('panel',key==='back'&&layer==='pause'?'play':key)
 }
}
menu5.oninput=e=>{
 const k=e.target.dataset.key
 if(k)emit('panel','value',k,+e.target.value)

}
menu5.onpointerdown=e=>{
 const b=e.target,k=b.dataset.adjust;if(!k)return
 b.setPointerCapture(e.pointerId);stop5()
 const step=()=>emit('panel','value',k,prefs5[k][0]+Number(b.dataset.d))
 step();timer5=setTimeout(()=>repeat5=setInterval(step,110),420)
}
menu5.onlostpointercapture=menu5.onpointercancel=menu5.onpointerup=stop5
addEventListener('resize',stop5)
addEventListener('blur',stop5)
