'use strict';
(()=>{
 const names=['calendar','whiteboard'];
 const liveFrame=document.getElementById('excalidraw-frame');
 const tutorialFrame=document.createElement('iframe');tutorialFrame.id='tutorial-frame';tutorialFrame.title='白板操作引导';tutorialFrame.hidden=true;liveFrame.after(tutorialFrame);
 let frame=liveFrame,touring=false;
 let currentPopover=null;

 function closePopover(panel,restoreFocus=false){
  if(!currentPopover||(panel&&panel!==currentPopover.panel))return;
  const current=currentPopover;
  currentPopover=null;
  current.trigger.setAttribute('aria-expanded','false');
  current.panel.hidePopover();
  if(restoreFocus&&current.trigger.isConnected)current.trigger.focus({preventScroll:true});
 }
 function openPopover(panel,trigger,position,relatedTriggers=[]){
  closePopover();
  panel.showPopover({source:trigger});
  currentPopover={panel,trigger,position,relatedTriggers};
  trigger.setAttribute('aria-expanded','true');
  position();
 }
 function togglePopover(panel,trigger,position){
  if(currentPopover?.panel===panel){closePopover(panel,true);return;}
  openPopover(panel,trigger,position);
  panel.focus({preventScroll:true});
 }
 function dismissWithEscape(event){
  if(event.key!=='Escape'||event.isComposing||!currentPopover)return;
  event.preventDefault();
  event.stopPropagation();
  closePopover(null,true);
 }
 function dismissOutside(event){
  if(!currentPopover||event.button!==0)return;
  const path=event.composedPath();
  const {panel,trigger,relatedTriggers}=currentPopover;
  if(![panel,trigger,...relatedTriggers].some(element=>path.includes(element)))closePopover();
 }
 document.addEventListener('pointerdown',dismissOutside,true);
 document.addEventListener('click',dismissOutside,true);
 document.addEventListener('keydown',dismissWithEscape,true);
 frame.addEventListener('load',()=>{
  const editor=frame.contentDocument;
  editor?.addEventListener('pointerdown',()=>closePopover(),true);
  editor?.addEventListener('keydown',dismissWithEscape,true);
 });
 const reposition=()=>currentPopover?.position();
 window.addEventListener('resize',reposition);
 window.addEventListener('scroll',reposition,{passive:true});
 window.SitePopovers={open:openPopover,close:closePopover,toggle:togglePopover,isOpen:panel=>currentPopover?.panel===panel};
 const guideToggle=document.getElementById('board-guide-toggle');
 guideToggle.onclick=()=>startTour();
 guideToggle.removeAttribute('aria-expanded');
 guideToggle.setAttribute('aria-controls','site-tour');
 function show(name){
  if(!names.includes(name))name='calendar';
  if(document.body.dataset.view!==name)closePopover();
  for(const view of names){const active=view===name,tab=document.getElementById('tab-'+view);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;document.getElementById('view-'+view).hidden=!active;}
  window.dispatchEvent(new CustomEvent('view-change',{detail:name}));
  document.body.dataset.view=name;document.title=name==='calendar'?'日历':'白板';
  if(name==='whiteboard'&&window.Cloud?.user&&document.body.dataset.auth==='ready'){
   if(!frame.hasAttribute('src')){
    if(touring){frame.src='/tutorial.html?v='+(document.querySelector('meta[name=app-version]')?.content||'current');}
    else{window.Cloud.prefetchBoard();frame.src=frame.dataset.src;}
    document.getElementById('board-save-status').textContent='白板加载需要稍等…';
   }
  }
 }
 for(const name of names){const tab=document.getElementById('tab-'+name);tab.onclick=()=>{if(location.hash!=='#'+name){history.pushState(null,'','#'+name);}show(name);};tab.onkeydown=e=>{let next;if(e.key==='ArrowRight'||e.key==='ArrowLeft')next=names[1-names.indexOf(name)];else if(e.key==='Home')next=names[0];else if(e.key==='End')next=names[1];if(next){e.preventDefault();document.getElementById('tab-'+next).focus();document.getElementById('tab-'+next).click();}};}
 window.addEventListener('popstate',()=>show(location.hash.slice(1)));
 window.addEventListener('hashchange',()=>show(location.hash.slice(1)));
 show(location.hash.slice(1));

 // The tour observes the real editor DOM. It never creates frames or changes notes.
 const tourKey=()=>window.Cloud?.user?.id?'our-days-tour-v7:'+window.Cloud.user.id:null;
 const help=document.createElement('button');
 help.id='site-tour-open';help.type='button';help.textContent='使用引导';
 help.setAttribute('aria-haspopup','dialog');help.setAttribute('aria-controls','site-tour');
 document.querySelector('.header-right').prepend(help);help.onclick=()=>startTour();
 const tour=document.createElement('section');
 tour.id='site-tour';tour.hidden=true;
 tour.innerHTML='<svg class="tour-shade" aria-hidden="true"><path fill-rule="evenodd"/></svg><div class="tour-outline" aria-hidden="true"></div><section class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-description" tabindex="-1"><div class="tour-top"><span id="tour-progress"></span><button type="button" id="tour-close" aria-label="关闭引导">×</button></div><h2 id="tour-title"></h2><p id="tour-description"></p><p id="tour-wait" role="status" hidden>正在加载白板…</p><div class="tour-actions"><button type="button" id="tour-back">上一步</button><button type="button" id="tour-next">开始了解</button></div></section>';
 document.body.append(tour);
 const el=id=>document.getElementById(id),card=tour.querySelector('.tour-card');
 const steps=[
  {view:'whiteboard',editor:'#tutorial-note-target',mode:'intro',title:'在这里记录想记的事',text:'白板上可以写字、放照片。写好的内容可以自由移动，按你喜欢的方式摆放。'},
  {view:'whiteboard',editor:'.tour-practice-stage .module-frame-tool',action:'tool',title:'先点画框工具',text:'点击亮着的这个按钮。'},
  {view:'whiteboard',editor:'.tour-practice-stage',action:'draw',title:'现在把文字框住',text:'从文字左上方向右下方拖动，让文字完整地留在框内。'},
  {view:'whiteboard',editor:'.tour-practice-stage .module-shortcut[title="谈心记录"]',action:'jump',title:'试着找到刚才那条记录',text:'点右侧的「谈心记录」，跳回你刚才画的区域。'},
  {view:'whiteboard',editor:'.module-shortcut[title="谈心记录"]',mode:'record',title:'入口就在右侧',text:'以后点这个名字，就能回到刚才那块内容。'},
  {view:'whiteboard',editor:'#tutorial-note-target',mode:'record',dateLink:true,title:'带日期的记录，也能在日历看',text:'比如这条「每月20号谈心日」。接下来去日历看看。'},
  {view:'calendar',selector:'.day:not(.other):has([data-date$="-20"])',title:'就在对应的日期上',text:'刚才那条记录，已经显示在20号了。以后在白板修改，日历也会跟着更新。'},
  {view:'calendar',selector:'#mood-options',action:'mood',title:'选一个今天的心情',text:'点一个符合你现在心情的表情。'},
  {view:'calendar',selector:()=>'.day.today .mood-badge[data-owner="'+window.Cloud.user.id+'"]',title:'心情就显示在今天这里',text:'你刚选的表情会留在今天的日期下面。想换时，再选一个就好。'},
  {celebration:true,title:'恭喜你学会使用我们的记录网站了',text:'愿我们长长久久，感情一直好好的。'}
 ];
 let step=0,active=false,raf=0,returnFocus=null,previousOverflow='',previousInert=false,startedAt=0,activeTourKey=null,stepReady=false,lastFocus=0,tourStartedAt=0;
 el('tour-close').hidden=true;
 const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
 let practiceProgress={tool:false,draw:false,jump:false,mood:false},cueAudio=null;
 function cue(kind='click',unlock=false){
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio||(!cueAudio&&!unlock))return;
   cueAudio??=new Audio();const context=cueAudio;
   const play=()=>{if(context.state!=='running')return;const notes=kind==='success'?[740,988]:kind==='guide'?[660,784]:[540];notes.forEach((frequency,i)=>{const osc=context.createOscillator(),gain=context.createGain(),at=context.currentTime+i*.085;osc.type='sine';osc.frequency.value=frequency;gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(kind==='click'?.025:.04,at+.008);gain.gain.exponentialRampToValueAtTime(.0001,at+.12);osc.connect(gain);gain.connect(context.destination);osc.start(at);osc.stop(at+.14);});};
   if(unlock)context.resume().then(play).catch(()=>{});else play();
  }catch{}
 }
 const taskStatus=document.createElement('p');taskStatus.id='tour-task-status';taskStatus.setAttribute('role','status');el('tour-description').after(taskStatus);
 const replay=document.createElement('button');replay.type='button';replay.textContent='再放一次';replay.hidden=true;el('tour-next').before(replay);replay.onclick=()=>celebrate();
 window.addEventListener('message',event=>{
  if(!active||event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.source!=='our-days-editor')return;
  if(event.data.type==='tutorial-ready'){frame.contentWindow.postMessage({source:'our-days-cloud',type:'tutorial-mode',mode:steps[step].mode||steps[step].action||'record'},location.origin);return;}
  if(event.data.type==='tutorial-gesture'){cue('click',true);return;}
  if(event.data.type!=='tour-practice-progress')return;
  if(event.data.action==='ready'){el('board-save-status').textContent='已准备好';document.body.dataset.tourLoading='false';window.dispatchEvent(new Event('tutorial-content-ready'));return;}
  const action=event.data.action;
  if(['tool','draw','jump'].includes(action)){
   const done=event.data.done===true;if(done&&!practiceProgress[action])cue('success');practiceProgress[action]=done;
   if(done&&steps[step].action===action&&['tool','jump'].includes(action)){step++;renderStep();}
  }
 });
 document.addEventListener('click',event=>{
  if(!active)return;
  if(event.target.closest('.tour-card button'))cue('click',true);
  if(steps[step].action==='mood'&&event.target.closest('#mood-options button[data-mood]')){practiceProgress.mood=true;cue('success',true);step++;renderStep();}
 });
 let fireworkTimers=[],celebrationAudio=null;
 function clearCelebration(){
  fireworkTimers.forEach(clearTimeout);fireworkTimers=[];
  tour.querySelector('.tour-fireworks')?.remove();tour.classList.remove('tour-celebrating');
  celebrationAudio?.close().catch(()=>{});celebrationAudio=null;
 }
 function celebrate(){
  clearCelebration();tour.classList.add('tour-celebrating');
  if(motion()){
   const layer=document.createElement('div');layer.className='tour-fireworks';layer.setAttribute('aria-hidden','true');tour.querySelector('.tour-shade').after(layer);
   layer.classList.add('tour-confetti');
   const colors=['#ffd56b','#b69bff','#58d8c5','#ff8caf','#79baff'];
   const burst=side=>{
    const width=innerWidth,height=innerHeight;
    for(let i=0;i<48;i++){
     const spark=document.createElement('i'),dx=(side===0?1:-1)*width*(.18+Math.random()*.6),lift=height*(.3+Math.random()*.45),turn=360+Math.random()*720;
     spark.style.cssText=`left:${side===0?0:100}%;top:82%;background:${colors[i%colors.length]};width:${5+Math.random()*6}px;height:${12+Math.random()*20}px;border-radius:1px;box-shadow:none;`;
     layer.append(spark);spark.animate([{transform:'translate(0,0) rotate(0deg)',opacity:1},{transform:`translate(${dx*.6}px,${-lift}px) rotate(${turn*.4}deg)`,opacity:1,offset:.38},{transform:`translate(${dx}px,${height*.35}px) rotate(${turn}deg)`,opacity:0}],{duration:3200+Math.random()*1400,easing:'ease-out',fill:'forwards'});
    }
   };
   [0,650].forEach(delay=>fireworkTimers.push(setTimeout(()=>{burst(0);burst(1);},delay)));
  }
  try{
   const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
   const context=new Audio();celebrationAudio=context;
   context.resume().then(()=>{
    if(celebrationAudio!==context)return;
    const buffer=context.createBuffer(1,Math.floor(context.sampleRate*.16),context.sampleRate),samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++)samples[i]=(Math.random()*2-1)*(1-i/samples.length);
    const pop=context.createBufferSource(),filter=context.createBiquadFilter(),popGain=context.createGain();pop.buffer=buffer;filter.type='lowpass';filter.frequency.value=1800;popGain.gain.value=.16;pop.connect(filter);filter.connect(popGain);popGain.connect(context.destination);pop.start();
    [523.25,659.25,783.99].forEach((frequency,i)=>{
     const oscillator=context.createOscillator(),gain=context.createGain(),at=context.currentTime+i*.16;
     oscillator.type='sine';oscillator.frequency.value=frequency;
     gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(.08,at+.025);gain.gain.exponentialRampToValueAtTime(.0001,at+1.1);
     oscillator.connect(gain);gain.connect(context.destination);oscillator.start(at);oscillator.stop(at+1.2);
    });
   }).catch(()=>{});
  }catch{}
 }
 function enterAnimation(delay=0){if(motion())card.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{delay,duration:260,easing:'ease-out',fill:'backwards'});}
 function focusFrame(item){if(item.frameName&&frame.contentWindow){frame.contentWindow.postMessage({source:'our-days-cloud',type:'tour-focus',name:item.frameName},location.origin);lastFocus=performance.now();}}
 function closeTour(completed=false){
  if(!active)return;
  if(completed!==true&&performance.now()-tourStartedAt<60000)return;
  active=false;cancelAnimationFrame(raf);tour.hidden=true;
  clearCelebration();
  frame.contentWindow?.postMessage({source:'our-days-cloud',type:'tour-clear'},location.origin);
  touring=false;tutorialFrame.hidden=true;tutorialFrame.removeAttribute('src');liveFrame.hidden=false;frame=liveFrame;
  tour.querySelector('.tour-example')?.remove();
  document.querySelector('main').inert=previousInert;document.body.style.overflow=previousOverflow;
  window.dispatchEvent(new CustomEvent('tour-sound-state',{detail:{active:false}}));
  document.body.dataset.tourLoading='false';window.dispatchEvent(new Event('tutorial-content-ready'));
  show(location.hash.slice(1));
  try{if(activeTourKey)localStorage.setItem(activeTourKey,'seen');}catch{}
  if(returnFocus?.isConnected&&!returnFocus.closest('[hidden]'))returnFocus.focus({preventScroll:true});
 }
 function startTour(){
  if(active)return;
  closePopover();active=true;step=0;returnFocus=document.activeElement;activeTourKey=tourKey();
  tourStartedAt=performance.now();el('tour-close').hidden=true;
  practiceProgress={tool:false,draw:false,jump:false,mood:false};
  touring=true;liveFrame.hidden=true;tutorialFrame.hidden=false;frame=tutorialFrame;
  document.body.dataset.tourLoading='true';
  window.dispatchEvent(new CustomEvent('tour-sound-state',{detail:{active:true}}));
  previousOverflow=document.body.style.overflow;previousInert=document.querySelector('main').inert;
  document.body.style.overflow='hidden';document.querySelector('main').inert=true;
  tour.hidden=false;renderStep();
 }
 function renderStep(){
  cancelAnimationFrame(raf);const item=steps[step];startedAt=performance.now();stepReady=false;lastFocus=0;
  clearCelebration();
  if(item.view){show(item.view);history.replaceState(null,'','#'+item.view);}
  document.querySelector('main').inert=!item.action;
  tour.classList.toggle('tour-interactive',!!item.action);
  if(item.view==='whiteboard')frame.contentWindow?.postMessage({source:'our-days-cloud',type:'tutorial-mode',mode:item.mode||item.action||'record'},location.origin);
  if(item.action==='mood')document.getElementById('calendar-today')?.click();
  replay.hidden=!item.celebration;taskStatus.hidden=true;
  el('tour-title').textContent='正在加载'+(item.view==='whiteboard'?'白板':'日历');el('tour-description').textContent='';
  tour.querySelector('.tour-example')?.remove();focusFrame(item);
  el('tour-progress').textContent=`${step+1} / ${steps.length}`;
  el('tour-back').hidden=step===0;el('tour-next').textContent=step===steps.length-1?'完成':item.dateLink?'去日历看看':'下一步';
  if(item.selector)document.querySelector(typeof item.selector==='function'?item.selector():item.selector)?.scrollIntoView({block:'center',behavior:'instant'});
  card.focus({preventScroll:true});layoutTour();
  if(!stepReady)enterAnimation();
 }
 function targetBounds(item){
  if(item.selector)return document.querySelector(typeof item.selector==='function'?item.selector():item.selector)?.getBoundingClientRect();
  if(!item.editor)return null;
  try{
   const doc=frame.contentDocument;
   if(doc?.body?.dataset.boardReady!=='true')return null;
   const target=doc?.querySelector(item.editor)||doc?.querySelector(item.fallback||':not(*)');
   if(!target)return null;
   const r=target.getBoundingClientRect(),f=frame.getBoundingClientRect();
   const sx=f.width/frame.offsetWidth,sy=f.height/frame.offsetHeight;
   return {left:Math.max(f.left,f.left+(frame.clientLeft+r.left)*sx),top:Math.max(f.top,f.top+(frame.clientTop+r.top)*sy),right:Math.min(f.right,f.left+(frame.clientLeft+r.right)*sx),bottom:Math.min(f.bottom,f.top+(frame.clientTop+r.bottom)*sy)};
  }catch{return null;}
 }
 function layoutTour(){
  if(!active)return;
  el('tour-close').hidden=performance.now()-tourStartedAt<60000;
  const item=steps[step],raw=targetBounds(item);
  if(!raw&&item.frameName&&performance.now()-lastFocus>1000)focusFrame(item);
  const width=document.documentElement.clientWidth,height=window.visualViewport?.height||innerHeight;
  let bounds=null;
  if(raw&&raw.right>raw.left&&raw.bottom>raw.top){
   bounds={left:Math.max(8,raw.left-7),top:Math.max(8,raw.top-7),right:Math.min(width-8,raw.right+7),bottom:Math.min(height-8,raw.bottom+7)};
   if(bounds.right<=bounds.left||bounds.bottom<=bounds.top)bounds=null;
  }
  const waiting=!bounds&&!item.celebration;
  if((bounds||item.celebration)&&!stepReady){
   stepReady=true;el('tour-title').textContent=item.title;el('tour-description').textContent=item.text;
   cue('guide');
   if(item.dateLink){
    const example=document.createElement('aside');example.className='tour-example';example.setAttribute('aria-label','从记录到日历');
    example.innerHTML='<div class="tour-sample-note">每月20号谈心日</div><div class="tour-sample-arrow" aria-hidden="true">→</div><div class="tour-sample-date"><strong>20</strong><span>谈心日</span></div>';
    el('tour-description').after(example);
   }
   if(motion())tour.querySelector('.tour-outline').animate([{boxShadow:'0 0 0 0 #b7b2f899'},{boxShadow:'0 0 0 13px #b7b2f800'},{boxShadow:'0 0 0 0 #b7b2f899'}],{duration:750,iterations:2,easing:'ease-out'});
   enterAnimation(380);
   if(item.celebration)celebrate();
  }
  el('tour-wait').hidden=!waiting;
  el('tour-wait').textContent=performance.now()-startedAt>15000?'加载比平时慢一些，请再稍等。':'白板加载需要稍等，准备好就会继续。';
  const taskPending=!!item.action&&!practiceProgress[item.action];
  el('tour-next').disabled=waiting||taskPending;
  taskStatus.hidden=!item.action||waiting;
  taskStatus.textContent=taskPending?({tool:'点一下画框按钮',draw:'框住文字后就能继续',jump:'点右侧的「谈心记录」',mood:'点选一个表情'})[item.action]:'完成了！';
  const shade=tour.querySelector('.tour-shade');shade.style.width=width+'px';shade.style.height=height+'px';shade.setAttribute('preserveAspectRatio','none');shade.setAttribute('viewBox',`0 0 ${width} ${height}`);
  let path=`M0 0H${width}V${height}H0Z`;
  const outline=tour.querySelector('.tour-outline');outline.hidden=!bounds;
  if(bounds){
   const {left:l,top:t,right:r,bottom:b}=bounds;
   path+=` M${l} ${t}V${b}H${r}V${t}Z`;
   Object.assign(outline.style,{left:l+'px',top:t+'px',width:r-l+'px',height:b-t+'px'});
  }
  shade.querySelector('path').setAttribute('d',path);
  const cw=card.offsetWidth,ch=card.offsetHeight,gap=16;
  let x=(width-cw)/2,y=(height-ch)/2;
  if(bounds){
   if(width-bounds.right>=cw+gap+12){x=bounds.right+gap;y=bounds.top;}
   else if(bounds.left>=cw+gap+12){x=bounds.left-cw-gap;y=bounds.top;}
   else if(height-bounds.bottom>=ch+gap+12){x=(width-cw)/2;y=bounds.bottom+gap;}
   else if(bounds.top>=ch+gap+12){x=(width-cw)/2;y=bounds.top-ch-gap;}
   else{
    // Large calendar: point at its date grid so the explanation can sit above it.
    if(item.selector==='.calendar'){
     const grid=document.getElementById('calendar-days').getBoundingClientRect();
     bounds.top=Math.max(8,grid.top-7);
     outline.style.top=bounds.top+'px';outline.style.height=Math.max(0,bounds.bottom-bounds.top)+'px';
     shade.querySelector('path').setAttribute('d',`M0 0H${width}V${height}H0Z M${bounds.left} ${bounds.top}V${bounds.bottom}H${bounds.right}V${bounds.top}Z`);
    }
    y=Math.max(12,bounds.top-ch-gap);x=(width-cw)/2;
   }
  }
  card.style.left=Math.max(12,Math.min(x,width-cw-12))+'px';
  card.style.top=Math.max(12,Math.min(y,height-ch-12))+'px';
  raf=requestAnimationFrame(layoutTour);
 }
 el('tour-close').onclick=()=>closeTour();
 el('tour-back').onclick=()=>{if(step>0){step--;renderStep();}};
 el('tour-next').onclick=()=>{if(el('tour-next').disabled)return;if(step===steps.length-1)closeTour(true);else{step++;renderStep();}};
 tour.addEventListener('keydown',event=>{
  if(event.key==='Escape'){event.preventDefault();closeTour();}
  if(event.key==='Tab'){
   const controls=[...card.querySelectorAll('button')].filter(button=>!button.hidden&&!button.disabled);
   const first=controls[0],last=controls.at(-1);
   if(event.shiftKey&&(document.activeElement===first||document.activeElement===card)){event.preventDefault();last.focus();}
   else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===card)){event.preventDefault();first.focus();}
  }
 });
 window.addEventListener('session-ready',()=>{
  const key=tourKey();if(!key){show(location.hash.slice(1));return;}
  let seen=false;try{seen=localStorage.getItem(key)==='seen';}catch{}
  if(!seen)startTour();else show(location.hash.slice(1));
 });
})();
