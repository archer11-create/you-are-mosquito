'use strict';
const rootURL=new URL('./',location.href), version=document.querySelector('meta[name=build]')?.content
const get=id=>document.getElementById(id)
const controls=document.createElement('div')
controls.innerHTML=`<div id="tools"><button id="settings">設定</button></div>
<div id="updates"><span>Alpha · ${version||'測試'}</span> <span id="notice" role="status"></span> <button hidden id="retry">重試</button></div>
<button id="shield" hidden>點一下繼續</button>`
document.body.append(controls)
const say=t=>get('notice').textContent=t
let worker=navigator.serviceWorker?.controller
function send(action,expected){worker?.postMessage({action,version,expected})}
window.loadFailed=()=>send('rollback')

let sceneReady=false
addEventListener('online',()=>{if(sceneReady)worker?send('check'):connect()})
navigator.serviceWorker?.addEventListener('controllerchange',()=>{
 const wasBound=!!worker
 worker=navigator.serviceWorker.controller
 if(sceneReady&&wasBound)send('check')
})
async function connect(){
 if(!version||!navigator.serviceWorker||!window.caches)return say('瀏覽器未支援離線，請保持連線')
 try{
 await navigator.serviceWorker.register(new URL('sw.js',rootURL),{scope:rootURL.href,updateViaCache:'none'})
 worker=(await navigator.serviceWorker.ready).active
 if(sceneReady)send('ready')
 }catch{problem()}
}
function problem(){
 say('離線資料未確認，請檢查連線及儲存空間')
 get('retry').hidden=false;get('retry').textContent='重試';get('retry').onclick=connect
}
navigator.serviceWorker?.addEventListener('message',({data,source})=>{
 if(source!==worker)return
 const {type,id}=data,b=get('retry')
 if(type==='rolled'){say('新版啟動失敗，重新載入可回到舊版');return}
 if(type==='failure')return problem()
 if(type==='reload'){if(document.body.classList.contains('title'))location.replace(rootURL.href);return}
 b.hidden=true
 if(type==='offline')say('已可離線遊玩')
 if(type==='update'||type==='newtab'){
 say(id===version?'本版已下載，可設為離線版本':'新版 '+id+' 已就緒');b.hidden=false;b.textContent='套用更新'
 b.onclick=()=>{if(document.body.classList.contains('title'))type==='newtab'?location.reload():send('switch',id)}
 }
})

addEventListener('offline',()=>{if(get('notice').textContent==='已可離線遊玩')say('目前離線 · 可遊玩')})
const tools=get('tools'),reduce=matchMedia('(prefers-reduced-motion: reduce)')
const retreat={checked:!new URLSearchParams(location.search).has('classic')}
window.lessMotion=()=>reduce.matches
function effects(){
 document.body.classList.toggle('still',reduce.matches)
 window.bridge?.('effects',reduce.matches,retreat.checked)
}
reduce.addEventListener('change',effects)
let optedOut=false,pending=false,entered=false
document.addEventListener('fullscreenchange',()=>{
 if(document.fullscreenElement){
  entered=true
  try{screen.orientation?.lock?.('landscape')?.catch(()=>{})}catch{}
 }else if(entered){entered=false;optedOut=true;if(touchMode&&get("canvas").dataset.control==="PLAYING")window.bridge("menu")}
 refreshInsets()
})
window.mobileScreen=(explicit=false)=>{
 if(!touchMode||navigator.userActivation?.isActive===false||pending||(optedOut&&!explicit)||!document.fullscreenEnabled||document.fullscreenElement)return
 pending=true
 try{document.documentElement.requestFullscreen().catch(()=>{}).finally(()=>pending=false)}catch{pending=false}
}
const isTitle=()=>document.body.classList.contains('title')
get('settings').onclick=()=>{mobileScreen();titleMenu(false)}
const early=get('early'),earlyBlur=get('earlyBlur')
let pendingBlur=null
function applyEarlyBlur(){
 if(sceneReady && pendingBlur!==null){
  window.bridge('early_blur',pendingBlur)
  pendingBlur=null
 }
}
earlyBlur.onchange=()=>{
 pendingBlur=earlyBlur.value===''?null:earlyBlur.value==='on'
 applyEarlyBlur()
}
function titleMenu(guide){
 if(window.sceneLoadFailed)return
 if(!sceneReady){if(!early.open)early.showModal();return}
 if(!document.body.classList.contains('titleMenu'))rememberLayer()
 document.body.classList.add('titleMenu')
 window.bridge('title_menu',guide)
}
window.closeTitleMenu=()=>{document.body.classList.remove('titleMenu');flightPointer('title')}
addEventListener('keydown',e=>{
 if(!isTitle()||e.repeat||e.altKey||early.open)return
 if(e.code==='Escape'&&document.body.classList.contains('titleMenu')){
  e.stopImmediatePropagation();window.bridge('title_back')
 }else if(e.code==='KeyH'){e.stopImmediatePropagation();titleMenu(true)}
},true)
const coverEl=get('cover')
const badgeKey='mp-preview-r3-f3-p1-tutorial-completed'
window.titleReady=()=>{
 get('canvas').style.visibility='visible'
 effects()
 document.body.classList.remove('preparing')
 get('earlyNote').textContent='準備完成。返回大廳可開始遊戲或開啟完整設定。'
 try{if(localStorage.getItem(badgeKey)==='1')document.body.classList.add('learned')}catch{}
 document.body.classList.add('title','altitude')
 window.bridge('options',1,2)
 refreshInsets();guide();sceneReady=true;applyEarlyBlur();connect()
}
window.beginGlide=()=>{
 coverEl.hidden=true
 document.body.classList.remove('title','titleMenu')
 document.body.classList.add('entering')
}
window.resetRound=()=>{
 lastSeen(0);cancelTouches();touchHint('淡點',false,0,false)
 document.body.classList.remove('active')
 document.body.classList.add('entering')
 lessonHint('','');get('result').hidden=true;get('targetDot').hidden=true
}
window.inPlay=tutorial=>{
 performance.clearMarks('f4-controls');performance.mark('f4-controls')
 window.lesson=tutorial
 document.body.classList.remove('entering');document.body.classList.add('active')
}
window.returnTitle=()=>{
 rearmTitle();resetRound();document.body.classList.remove('entering');document.body.classList.add('title')
 flightPointer('title');coverEl.hidden=false;window.lesson=false
}
const overlay=document.createElement('div')
overlay.innerHTML='<div id="targetDot" hidden></div><aside id="coach" hidden><span></span><button>跳過引導</button></aside><section id="result" hidden><h2>教程完成　3/3</h2><p></p><strong>抓到節奏了！<br>真正的午後對決，現在開始。</strong><button>進入叮咬開始</button><button>再玩一次</button><button>回到大廳</button></section>'
document.body.append(overlay)
const coach=get('coach'),card=get('result')
coach.lastChild.onclick=()=>bridge('skip')
window.lessonHint=(msg,zone)=>{
 coach.hidden=!msg;coach.firstChild.textContent=msg
 coach.dataset.zone=zone
 coach.classList.toggle('alert',zone==='error')
 for(const el of document.querySelectorAll('#pad button,#lift'))el.classList.toggle('teach',!!msg&&el.id===zone)
}
window.completeLesson=seconds=>{
 document.body.classList.add('learned')
 try{localStorage.setItem(badgeKey,'1')}catch{card.querySelector('h2').textContent+='（本次未能保存）'}
 lessonHint('','');card.querySelector('p').textContent='用時 '+seconds.toFixed(1)+' 秒';card.hidden=false
}
card.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
 if(card.hidden)return
 card.hidden=true;if(i!==2)mobileScreen();bridge('result',i)
})
window.targetDot=(x,y)=>{
 const dot=get('targetDot')
 dot.hidden=x<0||x>1||y<0||y>1
 dot.style.left=x*100+'%';dot.style.top=y*100+'%'
}

function rememberLayer(){
 if(!touchMode)return
 const layer=get('canvas').dataset.control
 if(history.state?.gameLayer===layer)return
 const method=history.state?.gameLayer&&layer!=='PAUSED_MENU'?'replaceState':'pushState'
 history[method]({gameLayer:layer},'',location.href)
}
addEventListener('popstate',()=>{
 if(document.body.classList.contains('titleMenu'))bridge('title_back')
 else if(['PAUSED_MENU','CONTROLS_MENU'].includes(get('canvas').dataset.control))bridge('back')
})

const memoryButton=document.createElement('button')
memoryButton.id='lastSeen'
memoryButton.hidden=true
memoryButton.onclick=()=>bridge('recall')
document.body.append(memoryButton)
window.lastSeen=side=>{
 memoryButton.hidden=!side
 memoryButton.dataset.side=String(side)
 memoryButton.textContent=side<0?'← 人類位置':'人類位置 →'
}