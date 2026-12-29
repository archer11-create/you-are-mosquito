'use strict';
const rootURL=new URL('./',location.href), version=document.querySelector('meta[name=build]')?.content
const get=id=>document.getElementById(id)
const controls=document.createElement('div')
controls.innerHTML=`<div id="tools"><button id="screen">全螢幕</button><select id="scale" aria-label="介面大小"><option>85%</option><option selected>100%</option><option>115%</option><option>125%</option></select><select id="quality" aria-label="畫質"><option>低畫質</option><option>中畫質</option><option selected>高畫質</option></select></div>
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
get('screen').hidden=!document.fullscreenEnabled
get('screen').onclick=async()=>{screenAsked=true;try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{say('無法全螢幕，可繼續遊玩')}}
for(const id of ['quality','scale']){
 const s=get(id)
 try{const i=localStorage.getItem('mp-preview-r2-'+id);if(i!==null&&s.options[i])s.selectedIndex=Number(i)}catch{}
 s.onchange=()=>{try{localStorage.setItem('mp-preview-r2-'+id,s.selectedIndex)}catch{};configure()}
}
function configure(){
 const scale=parseInt(get('scale').value)/100
 document.documentElement.style.setProperty('--size',scale)
 window.bridge?.('options',scale,get('quality').selectedIndex)
 window.refreshInsets?.()
}
let screenAsked=false
const tools=get('tools')
const pref=(id,label,initial)=>{
 const el=document.createElement('input')
 el.type='checkbox';el.id=id;el.checked=initial
 try{const value=localStorage.getItem('mp-preview-r2-'+id);if(value!==null)el.checked=value==='1'}catch{}
 const item=document.createElement('label')
 item.append(el,label);tools.append(item)
 el.onchange=()=>{try{localStorage.setItem('mp-preview-r2-'+id,Number(el.checked))}catch{};effects()}
 return el
}
const reduce=pref('less','減少動態',matchMedia('(prefers-reduced-motion: reduce)').matches)
const retreat={checked:!new URLSearchParams(location.search).has('classic')}
const altitude=pref('altitude','升降條',false)
const vibration=pref('vibrate','震動',true)
vibration.parentElement.hidden=!navigator.vibrate
window.lessMotion=()=>reduce.checked
window.pulse=()=>{if(vibration.checked&&navigator.vibrate)navigator.vibrate(12)}
function effects(){
 document.body.classList.toggle('altitude',altitude.checked)
 document.body.classList.toggle('still',reduce.checked)
 window.bridge?.('effects',reduce.checked,retreat.checked)
}
document.addEventListener('fullscreenchange',()=>{screenAsked=true})
window.mobileScreen=()=>{
 if(!touchMode||screenAsked||!document.fullscreenEnabled||document.fullscreenElement)return
 screenAsked=true
 try{document.documentElement.requestFullscreen().then(()=>screen.orientation?.lock?.('landscape')).catch(()=>{})}catch{}
}
window.closeTitleMenu=()=>document.body.classList.remove('titleMenu')
function titleMenu(guide){
 document.body.classList.add('titleMenu')
 get('canvas').focus({preventScroll:true})
 window.bridge('title_menu',guide)
}
addEventListener('keydown',e=>{
 if(!document.body.classList.contains('title')||e.repeat||e.altKey)return
 if(e.code==='Escape'&&document.body.classList.contains('titleMenu')){
  e.preventDefault();e.stopImmediatePropagation();window.bridge('title_back')
 }else if(e.code==='KeyH'){
  e.preventDefault();e.stopImmediatePropagation();titleMenu(true)
 }
},true)
let leaving=false
window.returnTitle=()=>{if(!leaving){leaving=true;location.reload()}}
window.titleReady=()=>{
 for(const [label,guide] of [['設定',false],['操作指南',true]]){
  const b=document.createElement('button');b.textContent=label;b.className='entry'
  b.onclick=()=>titleMenu(guide)
  tools.append(b)
 }
 effects()
 const main=get('cover').querySelector('button')
 main.innerHTML='叮咬開始<small>5分鐘叮咬挑戰</small>'
 main.insertAdjacentHTML('afterend','<button id="tutorial">新手教程<small>無時間限制，叮三下就過關</small></button>')
 document.body.classList.add('title')
 get('canvas').style.visibility='visible'
 get('cover').querySelector('section').insertAdjacentHTML('beforeend','<small id="help"></small>')
 configure();window.guide();sceneReady=true;connect()
}
window.beginGlide=()=>{
 document.body.classList.remove('title')
 document.body.classList.add('entering')
 const logo=document.querySelector('h1')
 const box=logo.getBoundingClientRect()
 Object.assign(logo.style,{position:'fixed',left:box.left+'px',top:box.top+'px',margin:'0',fontSize:getComputedStyle(logo).fontSize})
 logo.className='fadeLogo';document.body.append(logo);setTimeout(()=>logo.remove(),220)
 if(reduce.checked)logo.remove()
 get('cover').remove()
}
const guides=document.createElement('aside')
guides.id='guides';document.body.append(guides)
window.dismissGuide=side=>guides.querySelector('.'+side)?.remove()
let guideTime=0,guideRAF=0
function guideFrame(now){
 if(!guides.childElementCount)return
 if(document.body.dataset.phase==='PLAYING')guideTime-=Math.min(100,now-guideFrame.last)
 guideFrame.last=now
 if(guideTime<=0)guides.replaceChildren()
 else guideRAF=requestAnimationFrame(guideFrame)
}
window.resetRound=()=>{
 cancelAnimationFrame(guideRAF)
 guides.replaceChildren()
 window.cancelTouches()
 window.touchHint('停靠',false)
 document.body.classList.remove('active')
 document.body.classList.add('entering')
}
window.inPlay=tutorial=>{
 window.lesson=tutorial;taught=false
 document.body.classList.remove('entering');document.body.classList.add('active')
 guides.replaceChildren()
 if(!tutorial)return
 guides.innerHTML='<span class="left">'+(touchMode?'左側拖曳飛行 · 外圈加速':'WASD 飛行 · Space／X 升降')+'</span><span class="right">'+(touchMode?'右側滑動轉向 · 點按吸血或離開':'滑鼠轉向 · 左鍵長按吸血 · H 指南')+'</span>'
 guideTime=3000;guideFrame.last=performance.now();guideRAF=requestAnimationFrame(guideFrame)
}
addEventListener('keydown',e=>{if(/^Key[WASDX]$|^Space$/.test(e.code))dismissGuide('left')})
addEventListener('mousedown',()=>{if(document.pointerLockElement)dismissGuide('right')})
addEventListener('mousemove',e=>{if(document.pointerLockElement&&(e.movementX||e.movementY))dismissGuide('right')})
