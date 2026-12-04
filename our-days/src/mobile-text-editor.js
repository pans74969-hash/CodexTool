import {CaptureUpdateAction,newElementWith,restoreElements,sceneCoordsToViewportCoords} from '@excalidraw/excalidraw';

// The iframe has its own layout viewport. The keyboard shrinks the top page's visual viewport.
export function keepTextEditorAboveKeyboard(api){
 const host=window.parent,viewport=host.visualViewport;
 const mobile=host.matchMedia('(any-pointer: coarse)');
 if(!viewport)return ()=>{};

 const visibleHeight=()=>viewport.height*viewport.scale;
 const keyboardIsVisible=()=>Math.max(host.document.documentElement.clientHeight,restingHeight)-visibleHeight()>=100;
 let editor=null,done=null,preview=null,caret=null,draft=null,focusArea='',focusZoom=1,request=0,submitTimer,hadKeyboard=false,composing=false;
 let restingHeight=visibleHeight(),restingWidth=host.innerWidth;
 function resetPosition(){
  editor?.classList.remove('mobile-keyboard-editor');
  if(done)done.hidden=true;
  if(preview)preview.hidden=true;
 }
 const clear=()=>{
  clearTimeout(submitTimer);hadKeyboard=false;composing=false;
  resetPosition();
  for(const event of ['input','select','keyup','pointerup','compositionupdate'])editor?.removeEventListener(event,schedule);
  editor?.removeEventListener('compositionstart',onComposition);
  editor?.removeEventListener('compositionend',onComposition);
  done?.remove();done=null;
  preview?.remove();preview=null;caret=null;
  draft=null;focusArea='';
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

 function showPosition(left,top,right,bottom,keyboardBottom,container){
  const state=api.getAppState(),editing=state.editingTextElement;
  if(!editing)return;
  const element=api.getSceneElements().find(item=>item.id===editing.id)??editing;
  draft=element;
  const area=[editing.id,...[left,top,right,keyboardBottom].map(Math.round)].join('|');
  const first=focusArea!==area;
  const minX=left+16,minY=top+4,maxX=right-16;
  const maxWidth=maxX-minX;
  const value=editor.value,textWidth=value?element.width:0;
  if(first){
   focusArea=area;
   focusZoom=Math.max(.25,Math.min(1.4,24/element.fontSize,maxWidth/Math.max(1,textWidth)));
  }
  const zoom=focusZoom;
  const width=Math.min(maxWidth,Math.max(2,textWidth*zoom));
  const lineHeight=element.fontSize*zoom*element.lineHeight;
  const height=Math.min(Math.max(lineHeight,bottom-minY),Math.max(lineHeight,element.height*zoom));
  const point=sceneCoordsToViewportCoords({sceneX:element.x,sceneY:element.y},state);
  const latestY=Math.max(minY,bottom-height);
  const nextX=first?(minX+maxX-width)/2:Math.max(minX,Math.min(point.x,maxX-width));
  const nextY=first?(minY+latestY)/2:Math.max(minY,Math.min(point.y,latestY));
  if(first||Math.abs(state.zoom.value-zoom)>.01||Math.abs(nextX-point.x)>.75||Math.abs(nextY-point.y)>.75){
   api.updateScene({appState:{zoom:{value:zoom},scrollX:(nextX-state.offsetLeft)/zoom-element.x,scrollY:(nextY-state.offsetTop)/zoom-element.y},captureUpdate:CaptureUpdateAction.NEVER});
   schedule();
  }
  const cursor=editor.selectionDirection==='backward'?editor.selectionStart:editor.selectionEnd;
  preview.replaceChildren(document.createTextNode(value.slice(0,cursor)),caret,document.createTextNode(value.slice(cursor)));
  preview.hidden=false;
  Object.assign(preview.style,{left:`${nextX-container.left}px`,top:`${nextY-container.top}px`,maxWidth:`${maxX-nextX}px`,
   maxHeight:`${Math.max(lineHeight,bottom-nextY)}px`,fontFamily:editor.style.fontFamily,fontSize:`${element.fontSize*zoom}px`,
   lineHeight:String(element.lineHeight),color:element.strokeColor});
  if(caret.offsetTop<preview.scrollTop)preview.scrollTop=caret.offsetTop;
  else if(caret.offsetTop+caret.offsetHeight>preview.scrollTop+preview.clientHeight)preview.scrollTop=caret.offsetTop+caret.offsetHeight-preview.clientHeight;
 }
 function schedule(){if(!request)request=requestAnimationFrame(position);}
 function position(){
  request=0;
  if(!mobile.matches||host.innerWidth!==restingWidth){
   restingHeight=visibleHeight();restingWidth=host.innerWidth;
   hadKeyboard=false;clearTimeout(submitTimer);
   resetPosition();
   return;
  }
  if(!editor?.isConnected){clear();restingHeight=visibleHeight();return;}

  if(!keyboardIsVisible()){
   resetPosition();
   if(hadKeyboard&&!composing){
    clearTimeout(submitTimer);
    submitTimer=setTimeout(()=>{if(!keyboardIsVisible())submit();},180);
   }
   return;
  }
  hadKeyboard=true;clearTimeout(submitTimer);

  const frame=window.frameElement.getBoundingClientRect();
  const container=editor.offsetParent?.getBoundingClientRect();
  if(!container)return;
  const left=Math.max(0,viewport.offsetLeft-frame.left);
  const right=Math.min(frame.width,viewport.offsetLeft+viewport.width-frame.left);
  const top=Math.max(0,viewport.offsetTop-frame.top);
  const bottom=Math.min(frame.height,viewport.offsetTop+viewport.height-frame.top);
  if(bottom-top<60||right-left<56){resetPosition();return;}

  const available=bottom-top,width=Math.min(right-left-24,520);
  const center=(left+right)/2-container.left,keyboardEdge=bottom-container.top-12;
  const actionSpace=available>=110?46:0;
  done.hidden=!actionSpace;
  done.style.left=`${center+width/2}px`;
  done.style.top=`${keyboardEdge}px`;
  const style=editor.style;
  style.setProperty('--mobile-text-center',`${center}px`);
  style.setProperty('--mobile-text-bottom',`${keyboardEdge-actionSpace}px`);
  style.setProperty('--mobile-text-width',`${width}px`);
  const editorSpace=available-actionSpace-24;
  const editorHeight=Math.max(Math.min(48,editorSpace),Math.min(available*.5,editorSpace-58,200));
  style.setProperty('--mobile-text-max-height',`${editorHeight}px`);
  style.setProperty('--mobile-text-height','0px');
  editor.classList.add('mobile-keyboard-editor');
  style.setProperty('--mobile-text-height',`${editor.scrollHeight+2}px`);
  if(editor.selectionEnd===editor.value.length&&editor.scrollHeight>editor.clientHeight)editor.scrollTop=editor.scrollHeight;
  showPosition(left,top,right,Math.max(top+12,bottom-12-actionSpace-editorHeight-8),bottom,container);
 }

 function focus(event){
  if(!mobile.matches||!event.target.matches?.('textarea.excalidraw-wysiwyg'))return;
  clear();editor=event.target;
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
 function blur(event){if(event.target===editor)clear();}
 document.addEventListener('focusin',focus);
 document.addEventListener('focusout',blur);
 document.addEventListener('selectionchange',selectionChanged);
 viewport.addEventListener('resize',schedule);
 viewport.addEventListener('scroll',schedule);
 window.addEventListener('resize',schedule);
 return ()=>{
  clear();cancelAnimationFrame(request);
  document.removeEventListener('focusin',focus);
  document.removeEventListener('focusout',blur);
  document.removeEventListener('selectionchange',selectionChanged);
  viewport.removeEventListener('resize',schedule);
  viewport.removeEventListener('scroll',schedule);
  window.removeEventListener('resize',schedule);
 };
}
