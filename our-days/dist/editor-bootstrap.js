'use strict';
window.EXCALIDRAW_ASSET_PATH=new URL('/editor/',location.origin).href;

(()=>{
 if(window===parent||!location.pathname.endsWith('/editor.html'))return;
 const send=type=>parent.postMessage({source:'our-days-editor',type},location.origin);
 window.addEventListener('error',event=>{
  if(event.target instanceof HTMLScriptElement&&event.target.type==='module')send('board-load-error');
 },true);
 const timing=parent.OurDaysTiming,opened=parent.performance.getEntriesByName('our-days: 打开白板').at(-1);
 const measuring=timing&&opened;
 const originOffset=performance.timeOrigin-parent.performance.timeOrigin;
 const frameReady=originOffset+performance.now();
 if(measuring)timing.measure('白板 · 入口与启动脚本',opened.startTime,frameReady);
 let toolbarSeen=false,sceneSeen=false;
 const observer=new MutationObserver(()=>{
  if(!toolbarSeen&&document.querySelector('input[data-testid=toolbar-hand]')){
   toolbarSeen=true;
   if(measuring)requestAnimationFrame(()=>{
    const ready=originOffset+performance.now();
    timing.measure('白板 · 编辑器资源与渲染',frameReady,ready);
    timing.measure('白板 · 工具栏出现',opened.startTime,ready);
   });
  }
  if(!sceneSeen&&document.body?.dataset.boardReady==='true'){
   sceneSeen=true;
  }
  if(toolbarSeen&&sceneSeen){
   observer.disconnect();
   send('board-ready');
   if(measuring)requestAnimationFrame(()=>timing.measure('白板 · 场景就绪',opened.startTime,originOffset+performance.now()));
  }
 });
 observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['data-board-ready']});
})();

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
