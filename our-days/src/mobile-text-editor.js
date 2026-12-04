// The iframe has its own layout viewport. The keyboard shrinks the top page's visual viewport.
export function keepTextEditorAboveKeyboard(){
 const host=window.parent,viewport=host.visualViewport;
 const mobile=host.matchMedia('(any-pointer: coarse)');
 if(!viewport)return ()=>{};

 const visibleHeight=()=>viewport.height*viewport.scale;
 const keyboardIsVisible=()=>Math.max(host.document.documentElement.clientHeight,restingHeight)-visibleHeight()>=100;
 let editor=null,done=null,request=0,submitTimer,hadKeyboard=false,composing=false;
 let restingHeight=visibleHeight(),restingWidth=host.innerWidth;
 function resetPosition(){
  editor?.classList.remove('mobile-keyboard-editor');
  if(done)done.hidden=true;
 }
 const clear=()=>{
  clearTimeout(submitTimer);hadKeyboard=false;composing=false;
  resetPosition();
  editor?.removeEventListener('input',schedule);
  editor?.removeEventListener('compositionstart',onComposition);
  editor?.removeEventListener('compositionend',onComposition);
  done?.remove();done=null;
  editor=null;
 };
 function onComposition(event){composing=event.type==='compositionstart';done.disabled=composing;schedule();}
 function submit(){
  const target=editor;
  if(composing||!target?.isConnected)return;
  // Excalidraw's native Ctrl/Cmd+Enter submits the current textarea and selects the saved text.
  // A mobile keyboard can close while the textarea still has focus, so blur alone is insufficient.
  const shortcut=new KeyboardEvent('keydown',{key:'Enter',code:'Enter',ctrlKey:true,metaKey:true,cancelable:true});
  target.dispatchEvent(shortcut);
  if(!target.isConnected&&target===editor)clear();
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
  style.setProperty('--mobile-text-max-height',`${Math.min(available*.6,available-actionSpace-24,220)}px`);
  style.setProperty('--mobile-text-height','0px');
  editor.classList.add('mobile-keyboard-editor');
  style.setProperty('--mobile-text-height',`${editor.scrollHeight+2}px`);
  if(editor.selectionEnd===editor.value.length&&editor.scrollHeight>editor.clientHeight)editor.scrollTop=editor.scrollHeight;
 }

 function focus(event){
  if(!mobile.matches||!event.target.matches?.('textarea.excalidraw-wysiwyg'))return;
  clear();editor=event.target;
  done=document.createElement('button');
  done.type='button';done.textContent='完成';done.className='mobile-keyboard-done';done.hidden=true;
  done.addEventListener('pointerdown',event=>event.preventDefault());
  done.addEventListener('click',submit);
  editor.after(done);
  editor.addEventListener('input',schedule);
  editor.addEventListener('compositionstart',onComposition);
  editor.addEventListener('compositionend',onComposition);
  schedule();
 }
 function blur(event){if(event.target===editor)clear();}
 document.addEventListener('focusin',focus);
 document.addEventListener('focusout',blur);
 viewport.addEventListener('resize',schedule);
 viewport.addEventListener('scroll',schedule);
 window.addEventListener('resize',schedule);
 return ()=>{
  clear();cancelAnimationFrame(request);
  document.removeEventListener('focusin',focus);
  document.removeEventListener('focusout',blur);
  viewport.removeEventListener('resize',schedule);
  viewport.removeEventListener('scroll',schedule);
  window.removeEventListener('resize',schedule);
 };
}
