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
 let editor=null,done=null,preview=null,caret=null,draft=null,camera=null,focusArea='',request=0,focusDeadline=0,submitTimer,hadKeyboard=false,composing=false;
 let restingHeight=visibleHeight(),restingWidth=host.innerWidth;
 function resetPosition(){
  editor?.classList.remove('mobile-keyboard-editor');
  if(done)done.hidden=true;
  if(preview)preview.hidden=true;
 }
 const clear=()=>{
  clearTimeout(submitTimer);hadKeyboard=false;composing=false;
  resetPosition();
  root.classList.remove('mobile-text-active','mobile-text-panning');
  pan=null;manuallyPanned=false;
  editor?.classList.remove('mobile-text-session');
  for(const event of ['input','select','keyup','pointerup','compositionupdate'])editor?.removeEventListener(event,schedule);
  editor?.removeEventListener('compositionstart',onComposition);
  editor?.removeEventListener('compositionend',onComposition);
  done?.remove();done=null;
  preview?.remove();preview=null;caret=null;
  draft=null;camera=null;focusArea='';
  editor=null;
 };
 function onComposition(event){composing=event.type==='compositionstart';done.disabled=composing;schedule();}
 function selectionChanged(){if(document.activeElement===editor)schedule();}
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
 function showPosition(left,top,right,bottom,container,time,follow=true){
  const state=api.getAppState(),editing=state.editingTextElement;
  if(!editing){if(time<focusDeadline)schedule();return;}
  const element=api.getSceneElements().find(item=>item.id===editing.id)??editing;
  draft=element;
  const area=[editing.id,...[left,top,right,bottom].map(Math.round)].join('|');
  const first=focusArea!==area;
  const point=sceneCoordsToViewportCoords({sceneX:element.x,sceneY:element.y},state);
  const minX=left+16,minY=top+14,maxX=right-16;
  const value=editor.value,zoom=state.zoom.value;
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
  const cursor=editor.selectionDirection==='backward'?editor.selectionStart:editor.selectionEnd;
  if(preview.textContent!==value||caret.previousSibling?.textContent.length!==cursor){
   preview.replaceChildren(document.createTextNode(value.slice(0,cursor)),caret,document.createTextNode(value.slice(cursor)));
  }
  preview.hidden=false;
  origin.hidden=true;
  preview.dataset.empty=String(!value);
  const availableWidth=Math.max(16,maxX-point.x);
  const previewWidth=element.autoResize?availableWidth:Math.min(availableWidth,Math.max(element.fontSize*zoom,element.width*zoom));
  preview.dataset.wrap=String(!element.autoResize);
  Object.assign(preview.style,{left:`${point.x-container.left}px`,top:`${point.y-container.top}px`,width:`${previewWidth}px`,
   maxHeight:`${Math.max(element.fontSize*zoom*element.lineHeight,bottom-point.y)}px`,fontFamily:editor.style.fontFamily,fontSize:`${element.fontSize*zoom}px`,
   lineHeight:String(element.lineHeight),color:element.strokeColor});
  if(caret.offsetTop<preview.scrollTop)preview.scrollTop=caret.offsetTop;
  else if(caret.offsetTop+caret.offsetHeight>preview.scrollTop+preview.clientHeight)preview.scrollTop=caret.offsetTop+caret.offsetHeight-preview.clientHeight;
  if(caret.offsetLeft<preview.scrollLeft)preview.scrollLeft=caret.offsetLeft;
  else if(caret.offsetLeft+caret.offsetWidth>preview.scrollLeft+preview.clientWidth)preview.scrollLeft=caret.offsetLeft+caret.offsetWidth-preview.clientWidth;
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
  if(bottom-top<60||right-left<56){resetPosition();return;}

  if(!keyboardIsVisible()){
   editor.classList.remove('mobile-keyboard-editor');done.hidden=true;
   showPosition(left,top,right,bottom,container,time,!hadKeyboard);
   if(hadKeyboard&&!composing){
    clearTimeout(submitTimer);
    submitTimer=setTimeout(()=>{if(!keyboardIsVisible())submit();},180);
   }
   return;
  }
  hadKeyboard=true;clearTimeout(submitTimer);

  const available=bottom-top,dockWidth=Math.min(right-left-24,520);
  const actionWidth=available>=80&&dockWidth>=170?72:0;
  const width=dockWidth-actionWidth,center=(left+right-actionWidth)/2-container.left,keyboardEdge=bottom-container.top-12;
  done.hidden=!actionWidth;
  done.style.left=`${center+(dockWidth+actionWidth)/2}px`;
  done.style.top=`${keyboardEdge}px`;
  const style=editor.style;
  style.setProperty('--mobile-text-center',`${center}px`);
  style.setProperty('--mobile-text-bottom',`${keyboardEdge}px`);
  style.setProperty('--mobile-text-width',`${width}px`);
  const editorSpace=available-24;
  const editorHeight=Math.max(Math.min(48,editorSpace),Math.min(available*.5,editorSpace-58,200));
  style.setProperty('--mobile-text-max-height',`${editorHeight}px`);
  const scrollTop=editor.scrollTop;
  style.setProperty('--mobile-text-height','0px');
  editor.classList.add('mobile-keyboard-editor');
  style.setProperty('--mobile-text-height',`${editor.scrollHeight+2}px`);
  if(editor.selectionStart===editor.selectionEnd&&editor.selectionEnd===editor.value.length)editor.scrollTop=editor.scrollHeight;
  else editor.scrollTop=scrollTop;
  showPosition(left,top,right,Math.max(top+12,bottom-12-editorHeight-8),container,time);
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
  done.addEventListener('click',submit);
  preview=document.createElement('div');preview.className='mobile-keyboard-preview';preview.hidden=true;preview.setAttribute('aria-hidden','true');
  caret=document.createElement('span');caret.className='mobile-keyboard-caret';
  editor.after(preview,done);
  for(const event of ['input','select','keyup','pointerup','compositionupdate'])editor.addEventListener(event,schedule);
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
  api.updateScene({appState:{scrollX:pan.scrollX+dx/pan.zoom,scrollY:pan.scrollY+dy/pan.zoom},captureUpdate:CaptureUpdateAction.NEVER});
  schedule();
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
 document.addEventListener('selectionchange',selectionChanged);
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
  document.removeEventListener('selectionchange',selectionChanged);
  viewport.removeEventListener('resize',schedule);
  viewport.removeEventListener('scroll',schedule);
  window.removeEventListener('resize',schedule);
 };
}
