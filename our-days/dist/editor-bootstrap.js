'use strict';
window.EXCALIDRAW_ASSET_PATH=new URL('/editor/',location.origin).href;

// Android IMEs can update the textarea before Excalidraw updates the text
// element's measured width. Keep the native editor wide enough during typing,
// without changing the saved text, font, zoom or wrapped text-box width.
(()=>{
 if(!matchMedia('(pointer:coarse)').matches)return;
 const canvas=document.createElement('canvas'),context=canvas.getContext('2d');
 let pending=0;
 function fit(target){
  if(!(target instanceof HTMLTextAreaElement)||!target.matches('.excalidraw-wysiwyg')||!context)return;
  const style=getComputedStyle(target);
  if(style.whiteSpace!=='pre')return;
  context.font=style.font||`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const lines=target.value.split('\n');
  const width=Math.max(parseFloat(style.fontSize)||16,...lines.map(line=>context.measureText(line).width))+4;
  target.style.minWidth=`${Math.ceil(width)}px`;
 }
 function schedule(event){
  const target=event.target;
  if(!(target instanceof HTMLTextAreaElement)||!target.matches('.excalidraw-wysiwyg'))return;
  fit(target);cancelAnimationFrame(pending);
  pending=requestAnimationFrame(()=>fit(target));
 }
 for(const name of ['focusin','input','compositionstart','compositionupdate','compositionend'])document.addEventListener(name,schedule,true);
 document.addEventListener('focusout',event=>{
  if(event.target instanceof HTMLTextAreaElement&&event.target.matches('.excalidraw-wysiwyg'))event.target.style.removeProperty('min-width');
 },true);
})();
