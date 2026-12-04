import {CaptureUpdateAction,newElementWith,restoreElements,sceneCoordsToViewportCoords} from '@excalidraw/excalidraw';

// The iframe has its own layout viewport. The keyboard shrinks the top page's visual viewport.
export function keepTextEditorAboveKeyboard(api){
 const host=window.parent,viewport=host.visualViewport;
 const mobile=host.matchMedia('(any-pointer: coarse)');
 if(!viewport)return ()=>{};
 const root=document.getElementById('root');
 const reducedMotion=host.matchMedia('(prefers-reduced-motion: reduce)');
 const origin=document.createElement('span');
 origin.className='mobile-text-origin';origin.hidden=true;origin.setAttribute('aria-hidden','true');
 root.append(origin);
 let originTimer;
 let pan=null,manuallyPanned=false;

 const visibleHeight=()=>viewport.height*viewport.scale;
 const keyboardIsVisible=()=>Math.max(host.document.documentElement.clientHeight,restingHeight)-visibleHeight()>=100;
 let editor=null,done=null,draft=null,camera=null,focusArea='',request=0,focusDeadline=0,submitTimer,hadKeyboard=false,composing=false;
 let measuredLayout='',measuredValue='',pendingScroll=null;
 let restingHeight=visibleHeight(),restingWidth=host.innerWidth;
 const clear=()=>{
  clearTimeout(submitTimer);hadKeyboard=false;composing=false;
  root.classList.remove('mobile-text-active','mobile-text-panning');
  pan=null;manuallyPanned=false;
  editor?.classList.remove('mobile-text-session');
  editor?.removeEventListener('input',rememberScroll,true);
  editor?.removeEventListener('compositionstart',onComposition);
  editor?.removeEventListener('compositionend',onComposition);
  done?.remove();done=null;
  draft=null;camera=null;focusArea='';
  measuredLayout='';measuredValue='';pendingScroll=null;
  editor=null;
 };
 function onComposition(event){composing=event.type==='compositionstart';done.disabled=composing;schedule();}
 function rememberScroll(){
  // Excalidraw resets scrollTop as it updates the scene for each input event.
  pendingScroll=editor.scrollTop;
  schedule();
 }
 function submit(){
  const target=editor;
  if(composing||!target?.isConnected)return;
  const value=target.value;
  const editing=api.getAppState().editingTextElement??draft;
  // Excalidraw's native Ctrl/Cmd+Enter submits the current textarea and selects the saved text.
  // A mobile keyboard can close while the textarea still has focus, so blur alone is insufficient.
  const shortcut=new KeyboardEvent('keydown',{key:'Enter',code:'Enter',ctrlKey:true,metaKey:true,cancelable:true});
  target.dispatchEvent(shortcut);
  if(target.isConnected){
   target.blur();
   // Reuse Excalidraw's mobile tap-outside path when the shortcut and blur did not close the editor.
   if(target.isConnected)document.querySelector('.excalidraw canvas.interactive')?.dispatchEvent(new PointerEvent('pointerdown'));
  }
  if(!target.isConnected&&target===editor)clear();
  if(!editing||!value.trim())return;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const state=api.getAppState();
   if(state.editingTextElement&&state.editingTextElement.id!==editing.id)return;
   const elements=api.getSceneElementsIncludingDeleted();
   const saved=elements.find(element=>element.id===editing.id);
   if(saved&&!saved.isDeleted&&saved.originalText===value&&!state.editingTextElement)return;
   const updated=newElementWith(saved??editing,{isDeleted:false,originalText:value,text:value});
   const next=saved?elements.map(element=>element.id===updated.id?updated:element):[...elements,updated];
   const restored=restoreElements(next,null,{repairBindings:true,refreshDimensions:true}).find(element=>element.id===updated.id);
   if(!restored)return;
   // Recover the edited object by its original ID if the text-tool placeholder disappeared.
   api.updateScene({elements:next.map(element=>element.id===updated.id?restored:element),
    appState:{editingTextElement:null,newElement:null,selectedElementIds:{[restored.containerId??restored.id]:true}},captureUpdate:CaptureUpdateAction.IMMEDIATELY});
  }));
 }

 const ease=t=>1-(1-t)**3;
 function showPosition(left,top,right,bottom,container,time,follow){
  const state=api.getAppState(),editing=state.editingTextElement;
  if(!editing){if(time<focusDeadline)schedule();return;}
  const element=api.getSceneElements().find(item=>item.id===editing.id)??editing;
  draft=element;
  const area=[editing.id,...[left,top,right,bottom].map(Math.round)].join('|');
  const first=focusArea!==area;
  const point=sceneCoordsToViewportCoords({sceneX:element.x,sceneY:element.y},state);
  const minX=left+16,minY=top+28,maxX=right-16;
  const zoom=state.zoom.value;
  follow=follow&&!pan&&!manuallyPanned;
  const movedOffAnchor=!camera&&(Math.abs(point.x-minX)>4||Math.abs(point.y-minY)>4);
  if(follow&&(first||movedOffAnchor)){
   focusArea=area;
   const nextZoom=first?Math.max(.15,Math.min(1.1,18/element.fontSize)):zoom;
   camera={start:time,from:point,zoom,nextZoom,x:minX,y:minY};
  }
  if(camera&&follow){
   const progress=reducedMotion.matches?1:Math.min(1,(time-camera.start)/280);
   const slide=ease(Math.min(1,progress/.72)),zoomProgress=ease(Math.max(0,(progress-.24)/.76));
   const x=camera.from.x+(camera.x-camera.from.x)*slide,y=camera.from.y+(camera.y-camera.from.y)*slide;
   const scale=camera.zoom+(camera.nextZoom-camera.zoom)*zoomProgress;
   if(Math.abs(point.x-x)>.5||Math.abs(point.y-y)>.5||Math.abs(zoom-scale)>.001){
    api.updateScene({appState:{zoom:{value:scale},scrollX:(x-state.offsetLeft)/scale-element.x,scrollY:(y-state.offsetTop)/scale-element.y},captureUpdate:CaptureUpdateAction.NEVER});
    schedule();
   }
   const arrived=Math.abs(point.x-x)<.75&&Math.abs(point.y-y)<.75&&Math.abs(zoom-scale)<.005;
   if(progress===1&&(arrived||time-camera.start>340))camera=null;
   else schedule();
  }
  origin.hidden=true;
  const fontSize=element.fontSize*zoom;
  const lineHeight=fontSize*element.lineHeight;
  const width=Math.max(fontSize*2,maxX-point.x);
  const maxHeight=Math.max(lineHeight,bottom-point.y);
  const style=editor.style;
  style.setProperty('--mobile-text-left',`${point.x-container.left}px`);
  style.setProperty('--mobile-text-top',`${point.y-container.top}px`);
  style.setProperty('--mobile-text-width',`${width}px`);
  style.setProperty('--mobile-text-font-size',`${fontSize}px`);
  style.setProperty('--mobile-text-max-height',`${maxHeight}px`);
  const layout=[width,maxHeight,fontSize,element.lineHeight,style.fontFamily].join('|');
  const scrollTop=pendingScroll??editor.scrollTop;
  const contentChanged=editor.value!==measuredValue;
  if(layout!==measuredLayout||contentChanged){
   measuredLayout=layout;measuredValue=editor.value;
   style.setProperty('--mobile-text-height','0px');
   style.setProperty('--mobile-text-height',`${editor.scrollHeight+2}px`);
   editor.scrollTop=editor.selectionStart===editor.value.length?editor.scrollHeight:scrollTop;
  }else if(pendingScroll!==null){
   editor.scrollTop=scrollTop;
  }
  pendingScroll=null;
 }
 function schedule(){if(!request)request=requestAnimationFrame(position);}
 function position(time){
  request=0;
  if(!mobile.matches){clear();return;}
  if(host.innerWidth!==restingWidth){
   restingHeight=visibleHeight();restingWidth=host.innerWidth;
   hadKeyboard=false;clearTimeout(submitTimer);focusArea='';camera=null;
  }
  if(!editor?.isConnected){clear();restingHeight=visibleHeight();return;}

  const frame=window.frameElement.getBoundingClientRect();
  const container=editor.offsetParent?.getBoundingClientRect();
  if(!container)return;
  const left=Math.max(0,viewport.offsetLeft-frame.left);
  const right=Math.min(frame.width,viewport.offsetLeft+viewport.width-frame.left);
  const top=Math.max(0,viewport.offsetTop-frame.top);
  const bottom=Math.min(frame.height,viewport.offsetTop+viewport.height-frame.top);
  if(bottom-top<60||right-left<56){done.hidden=true;return;}

  if(!keyboardIsVisible()){
   done.hidden=true;
   showPosition(left,top,right,bottom,container,time,!hadKeyboard);
   if(hadKeyboard&&!composing){
    clearTimeout(submitTimer);
    submitTimer=setTimeout(()=>{if(!keyboardIsVisible())submit();},180);
   }
   return;
  }
  hadKeyboard=true;clearTimeout(submitTimer);

  done.hidden=false;
  done.style.left=`${right-container.left-12}px`;
  done.style.top=`${bottom-container.top-12}px`;
  showPosition(left,top,right,bottom-68,container,time,true);
 }

 function focus(event){
  if(!mobile.matches||!event.target.matches?.('textarea.excalidraw-wysiwyg'))return;
  if(editor===event.target)return;
  clear();editor=event.target;
  focusDeadline=performance.now()+150;
  root.classList.add('mobile-text-active');
  editor.classList.add('mobile-text-session');
  editor.wrap='soft';
  done=document.createElement('button');
  done.type='button';done.textContent='完成';done.className='mobile-keyboard-done';done.hidden=true;
  done.addEventListener('pointerdown',event=>event.preventDefault());
  done.addEventListener('mousedown',event=>event.preventDefault());
  done.addEventListener('pointerup',event=>{
   if(event.pointerType==='touch'&&event.isPrimary&&document.elementFromPoint(event.clientX,event.clientY)===done)submit();
  });
  done.addEventListener('click',submit);
  editor.after(done);
  editor.addEventListener('input',rememberScroll,true);
  editor.addEventListener('compositionstart',onComposition);
  editor.addEventListener('compositionend',onComposition);
  schedule();
 }
 function markOrigin(event){
  if(editor||!mobile.matches||event.button!==0||!event.target.matches?.('canvas.interactive')||api.getAppState().activeTool.type!=='text')return;
  const bounds=root.getBoundingClientRect();
  origin.style.left=`${event.clientX-bounds.left}px`;
  origin.style.top=`${event.clientY-bounds.top}px`;
  origin.hidden=false;
  clearTimeout(originTimer);originTimer=setTimeout(()=>{origin.hidden=true;},800);
 }
 function stopCanvasEvent(event){event.preventDefault();event.stopImmediatePropagation();}
 // Excalidraw's normal canvas pointer-down closes the text field. Capture the gesture first.
 function startPan(event){
  if(!event.isTrusted||!editor?.isConnected||event.button!==0||!event.target.matches?.('canvas.interactive'))return;
  stopCanvasEvent(event);
  if(pan||!event.isPrimary)return;
  const {scrollX,scrollY,zoom}=api.getAppState();
  pan={id:event.pointerId,x:event.clientX,y:event.clientY,scrollX,scrollY,zoom:zoom.value,moved:false};
  event.target.setPointerCapture(event.pointerId);
 }
 function movePan(event){
  if(event.pointerId!==pan?.id)return;
  stopCanvasEvent(event);
  const dx=event.clientX-pan.x,dy=event.clientY-pan.y;
  if(!pan.moved&&Math.hypot(dx,dy)<4)return;
  pan.moved=true;manuallyPanned=true;camera=null;
  root.classList.add('mobile-text-panning');
  rememberScroll();
  api.updateScene({appState:{scrollX:pan.scrollX+dx/pan.zoom,scrollY:pan.scrollY+dy/pan.zoom},captureUpdate:CaptureUpdateAction.NEVER});
 }
 function endPan(event){
  if(event.pointerId!==pan?.id)return;
  stopCanvasEvent(event);
  const tapped=event.type==='pointerup'&&!pan.moved;
  pan=null;root.classList.remove('mobile-text-panning');
  if(tapped)submit();else schedule();
 }
 function blur(event){if(event.target===editor)clear();}
 window.addEventListener('pointerdown',startPan,true);
 window.addEventListener('pointermove',movePan,true);
 window.addEventListener('pointerup',endPan,true);
 window.addEventListener('pointercancel',endPan,true);
 document.addEventListener('pointerdown',markOrigin,true);
 document.addEventListener('focusin',focus);
 document.addEventListener('focusout',blur);
 viewport.addEventListener('resize',schedule);
 viewport.addEventListener('scroll',schedule);
 window.addEventListener('resize',schedule);
 return ()=>{
  clear();cancelAnimationFrame(request);
  clearTimeout(originTimer);origin.remove();
  window.removeEventListener('pointerdown',startPan,true);
  window.removeEventListener('pointermove',movePan,true);
  window.removeEventListener('pointerup',endPan,true);
  window.removeEventListener('pointercancel',endPan,true);
  document.removeEventListener('pointerdown',markOrigin,true);
  document.removeEventListener('focusin',focus);
  document.removeEventListener('focusout',blur);
  viewport.removeEventListener('resize',schedule);
  viewport.removeEventListener('scroll',schedule);
  window.removeEventListener('resize',schedule);
 };
}
