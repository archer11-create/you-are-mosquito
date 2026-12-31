'use strict';
(() => {
 const $ = s => document.querySelector(s);
 const matchMediaSafe=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches||false;
 const pageTitle = document.title;
 // Local, on-demand measurements only. Encoded body and wire bytes differ.
 window.f4Timings=()=>({
   paint:performance.getEntriesByType('paint').map(e=>[e.name,e.startTime]),
   stages:performance.getEntriesByType('mark').map(e=>[e.name,e.startTime]),
   resources:performance.getEntriesByType('resource').map(e=>[new URL(e.name).pathname,e.startTime,e.responseEnd,e.transferSize,e.encodedBodySize,e.decodedBodySize,e.workerStart])
 });
 window.launchConfig.focusCanvas=false;
 const cover=$('#cover'), canvas=$('canvas'), button=$('#challenge'), retry=$('#reload'), status=$('#status'), bar=$('progress'), percent=$('output');
 let phase='loading', last=-1, timer, stalled=false;
 function fail(message, detail){
   if(phase==='playing'||phase==='failed')return;
   phase='failed';window.sceneLoadFailed=true;document.body.classList.add('preparing');button.disabled=true;$('#tutorial').disabled=true;window.loadFailed?.();clearTimeout(timer);console.error(detail);
   $('#track').hidden=true;percent.textContent='';status.textContent=message;
   retry.hidden=false;
 }
 function watch(){
   clearTimeout(timer);
   if(stalled){stalled=false;retry.hidden=true}
   // A slow WebAssembly compile or a suspended tab can delay the first draw.
   timer=setTimeout(()=>{
     if(phase!=='loading'&&phase!=='building')return;
     stalled=true;
     status.textContent=phase==='building'?'場景準備較久，仍在處理。可繼續等待或重新載入。':'下載暫停中，請檢查連線。可繼續等待或重新載入。';
     retry.hidden=false;
   },45000);
 }
 function progress(bytes,total){
   if(phase!=='loading')return;
   if(bytes>last){last=bytes;watch()}else if(stalled)return;
   status.textContent='正在載入遊戲資源…';
   if(total>0 && bytes>=0 && bytes<=total){
     bar.value=Math.floor(100*bytes/total);
     percent.textContent=bar.value+'%';
     if(bytes===total)building();
   }else{bar.removeAttribute('value');percent.textContent=''}
 }
 function building(){
   if(phase!=='loading')return;
   phase='building';performance.mark('f4-initializing');watch();status.textContent='正在建立遊戲場景…';
   bar.removeAttribute('value');percent.textContent='';
 }
 window.mosquitoReady=start=>{
   if(phase==='failed'||phase==='ready'||phase==='playing')return;
   document.title = pageTitle;
   clearTimeout(timer);stalled=false;retry.hidden=true;phase='ready';performance.mark('scene-drawn');
   bar.value=100;percent.textContent='';status.textContent='準備完成';
   window.titleReady?.();
   button.disabled=false;$('#tutorial').disabled=false;
   window.rearmTitle=()=>{if(phase==='playing')phase='ready'};
   button.onclick=event=>{
     if(phase!=='ready')return;
     button.disabled=false;
     try{
       canvas.style.visibility='visible';canvas.focus();
       window.mobileScreen?.();
       start(window.lessMotion?.()??matchMediaSafe(),event?.currentTarget?.id==='tutorial');phase='playing';if(window.beginGlide)window.beginGlide();else cover.remove();performance.mark('play');
     }catch(e){canvas.style.visibility='hidden';fail('無法開始遊戲，請重新載入。',e)}
   };
   const tutorial=document.querySelector('#tutorial');
   if(tutorial && tutorial!==button) tutorial.onclick=button.onclick;
 };

 const download=e=>fail(navigator.onLine?'遊戲資源載入失敗，請重新載入。':'網路連線中斷，請連線後重試。',e);
 addEventListener('offline',()=>{if(phase==='loading'&&!navigator.serviceWorker?.controller)download('offline')});
 addEventListener('error',e=>{if(e.error)fail('啟動發生錯誤，請重新載入。',e.error)});
 watch();
 if(!document.querySelector('link[rel=stylesheet]').sheet)return fail('介面資源載入失敗，請重新載入。','Missing CSS');
 const script=document.createElement('script');
 script.src=window.engineUrl;script.onerror=download;
 script.onload=async()=>{
   try{
     if(!Engine.isWebGLAvailable(2))return fail('需要 WebGL 2，請開啟硬體加速或更換瀏覽器。','WebGL2 unavailable');
     const missing=Engine.getMissingFeatures({threads:false});
     if(missing.length)return fail('瀏覽器缺少必要功能，請更新或更換瀏覽器。',missing);
     watch();
     performance.mark("r3-engine-start");
     const engine=new Engine(window.launchConfig);
     await engine.startGame({canvas,onProgress:progress,onExit:code=>fail('遊戲初始化中斷，請重新載入。',code)});
     performance.mark("r3-start-return");
     building();
   }catch(e){if(/fetch|network|download|404|failed to load/i.test(String(e)))download(e);else fail('遊戲初始化失敗，請重新載入。',e)}
 };
 document.head.append(script);
})();


// The shell owns browser lock transitions. Only a confirmed lock permits play.
window.bindFlightPointer = notify => {
 window.bridge=notify;const canvas=document.querySelector('canvas');
 let mode='READY', timer, generation=0, retryTimer, promiseLock=false;
 let unlockedAt=-Infinity, resumeDown=false, background=true;
 const escapeGuardMs=1400;
 const locked=()=>document.pointerLockElement===canvas;
 const active=()=>!document.hidden && document.hasFocus();
 // Opt-in local timeline. No character input, URLs or persistent identifiers.
 if(new URLSearchParams(location.search).has('trace')){
   // Wall time between Godot post-draw callbacks, not display refresh or GPU time.
   const frames=window.r3Frames=[];
   let prev,prevPhase;
   window.r3Draw=(phase,speed,selecting)=>{
     const now=performance.now();
     if(prevPhase!==phase){
       performance.clearMarks('r3-phase-'+phase);
       performance.mark('r3-phase-'+phase);
     }
     if(prev!==undefined && prevPhase===phase && active() && mode==='PLAYING'){
       frames.push([now,now-prev,phase,speed,selecting]);
       if(frames.length>3600)frames.splice(0,300);
     }
     prev=active() && mode==='PLAYING'?now:undefined;
     prevPhase=phase;
   };
   const log=e=>{
     if(!active())prev=undefined;
     if(e.type==='keydown' && (e.repeat || !['Escape','Alt','h','H'].includes(e.key)))return;
     window.traceFlight?.('control',e.type,e.key||'',mode,active(),locked(),
       document.activeElement===canvas,!!document.fullscreenElement);
   };
   for(const ev of ['focus','blur','keydown'])window.addEventListener(ev,log);
   for(const ev of ['visibilitychange','fullscreenchange','pointerlockchange','pointerlockerror'])document.addEventListener(ev,log);
 }
 function set(next){
   clearTimeout(timer);
   clearTimeout(retryTimer);
   resumeDown=false;
   if(mode!==next){
     const rows=window.pauseTrail??=[]
     rows.push([Math.round(performance.now()),mode,next,document.hidden,document.hasFocus(),locked()])
     if(rows.length>48)rows.shift()
   }
   mode=next;
   canvas.dataset.control=next;
   document.body.dataset.phase=next;
   if(next!=='PLAYING')window.cancelTouches?.();
 }
 function release(){
   if(locked()) document.exitPointerLock();
 }
 function pause(reason){
   if(mode==='READY')return;
   set(active() && reason!=='background'?'PAUSED_MENU':'PAUSED_BACKGROUND');
   release();
   notify(reason);
 }
 function failed(id){
   if(id===generation && mode==='RESUME_PENDING')pause('failed');
 }
 function request(){
   if(mode==='RESUME_PENDING'||mode==='PLAYING')return;
   const id=++generation;
   set('RESUME_PENDING');
   timer=setTimeout(()=>failed(id),3000);
   // A user-initiated Escape can briefly prevent re-lock even with activation.
   function attempt(retried){
     if(id!==generation || mode!=='RESUME_PENDING')return;
     if(!active() || document.activeElement!==canvas)return failed(id);
     try{
       const result=canvas.requestPointerLock();
       promiseLock=!!result?.catch;
       result?.catch(error=>{
         if(id!==generation || mode!=='RESUME_PENDING')return;
         const transient=error.name==='SecurityError' &&
           /immediately after the user has exited/i.test(error.message);
         if(!retried && transient && active() && navigator.userActivation?.isActive){
           const delay=Math.max(0,escapeGuardMs-(performance.now()-unlockedAt));
           retryTimer=setTimeout(()=>{
             if(navigator.userActivation.isActive)attempt(true);
             else failed(id);
           },delay);
         }else failed(id);
       });
     }catch(e){queueMicrotask(()=>failed(id))}
   }
   canvas.focus({preventScroll:true});
   if(window.touchMode){
     if(!document.body.classList.contains('title'))window.mobileScreen();
     queueMicrotask(()=>{
       if(id!==generation || mode!=='RESUME_PENDING')return;
       if(!active() || portrait()){sync();return}
       set('PLAYING');
       notify('locked');
     });
     return;
   }
   queueMicrotask(()=>attempt(false));
 }
 document.addEventListener('pointerlockchange',()=>{
   if(!locked())unlockedAt=performance.now();
   if(locked()){
     if(mode==='RESUME_PENDING' && active() && document.activeElement===canvas){
       set('PLAYING');
       notify('locked');
     }else if(mode!=='PLAYING')release();
   }else if(mode==='PLAYING')pause('unlock');
 });
 document.addEventListener('pointerlockerror',()=>{if(!promiseLock)failed(generation)});

 const portrait=()=>portraitNow();
 // Use the browser's foreground clock: hidden tabs may stop Godot frames.
 let eligibleAt=0;
 const sync=()=>{
   if(mode==='READY'||document.body.classList.contains('titleMenu')||!get('result').hidden)return;
   if(!active()){
     if(!background){background=true;pause('background')}
     return;
   }
   if(portrait()){
     if(mode!=='PORTRAIT_BLOCKED'){set('PORTRAIT_BLOCKED');release();notify('portrait')}
     return;
   }
   if(background||mode==='PORTRAIT_BLOCKED'){
     background=false;
     eligibleAt=performance.now()+180;
     notify('foreground');
   }
 };
 function validClick(e){
   return e.isTrusted && e.button===0 && !e.altKey && mode==='PAUSED_BACKGROUND'
     && active() && !portrait() && performance.now()>=eligibleAt;
 }
 // Keep the settings button in the normal Godot UI path. Map CSS to the
 // aspect-preserving logical viewport, including letterbox offsets.
 function point(e){
   const r=canvas.getBoundingClientRect(), k=Math.min(r.width/1280,r.height/800);
   return [(e.clientX-r.left)/k,(e.clientY-r.top)/k];
 }
 canvas.addEventListener('mousedown',e=>{
   resumeDown=validClick(e)?point(e):false;
 },true);
 canvas.addEventListener('mouseup',e=>{
   const down=resumeDown;resumeDown=false;
   if(down && validClick(e))notify('resume_click',...down,...point(e));
 },true);
 window.addEventListener('blur',sync);
 window.addEventListener('focus',sync);
 window.addEventListener('resize',sync);
 document.addEventListener('visibilitychange',sync);
 window.flightPointer=action=>{
   if(action==='title'){background=false;set('READY');release();return}
   if(action==='resume' && (!active()||portrait())){background=false;queueMicrotask(sync);return}
   if(action==='resume'){background=false;request()}
   if(action==='background'){set('PAUSED_BACKGROUND');release()}
   if(action==='portrait'){set('PORTRAIT_BLOCKED');release()}
   if(action==='alt'){set('ALT_HELD');release()}
   if(action==='controls'){background=false;rememberLayer();set('CONTROLS_MENU');release()}
   if(action==='pause' && mode!=='READY'){
     rememberLayer();
     set('PAUSED_MENU');
     release();
   }
 };
 set('READY');
};
