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
get('screen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{say('無法全螢幕，可繼續遊玩')}}
for(const id of ['quality','scale']){
 const s=get(id)
 try{const i=localStorage.getItem('mp-preview-'+id);if(i!==null&&s.options[i])s.selectedIndex=Number(i)}catch{}
 s.onchange=()=>{try{localStorage.setItem('mp-preview-'+id,s.selectedIndex)}catch{};configure()}
}
function configure(){
 const scale=parseInt(get('scale').value)/100
 document.documentElement.style.setProperty('--size',scale)
 window.bridge?.('options',scale,get('quality').selectedIndex)
 window.refreshInsets?.()
}
window.titleReady=()=>{
 document.body.classList.add('title')
 get('canvas').style.visibility='visible'
 get('cover').querySelector('section').insertAdjacentHTML('beforeend','<div id="mode">自由試玩 · 累計叮咬</div><small id="help"></small>')
 configure();window.guide();sceneReady=true;connect()
}
window.beginGlide=()=>{
 document.body.classList.remove('title')
 document.body.classList.add('entering')
 const logo=document.querySelector('h1')
 const box=logo.getBoundingClientRect()
 Object.assign(logo.style,{position:'fixed',left:box.left+'px',top:box.top+'px',margin:'0',fontSize:getComputedStyle(logo).fontSize})
 logo.className='fadeLogo';document.body.append(logo);setTimeout(()=>logo.remove(),220)
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)logo.remove()
 get('cover').remove()
}
window.inPlay=()=>{document.body.classList.remove('entering');document.body.classList.add('active')}
