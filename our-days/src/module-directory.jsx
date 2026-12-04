import React, {useState} from 'react';

const FrameIcon=()=> <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M7 3v18M17 3v18M3 7h18M3 17h18"/></svg>;

export default function ModuleDirectory({api,frames,activeTool,readOnly,onJump}){
 const [activeId,setActiveId]=useState(null);
 const jump=id=>{
  const frame=api?.getSceneElements().find(e=>e.id===id&&e.type==='frame');
  if(!frame)return;
  api.scrollToContent(frame,{fitToViewport:true,viewportZoomFactor:.78,animate:!matchMedia('(prefers-reduced-motion: reduce)').matches,duration:350});
  setActiveId(id);
  onJump?.(id);
 };
 return <aside className="module-tools" aria-label="画框与模块" onPointerDown={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
  <button type="button" className="module-frame-tool" disabled={readOnly} title="画框工具 — F" aria-label="画框工具" aria-pressed={activeTool==='frame'} onClick={()=>api?.setActiveTool({type:'frame'})}><FrameIcon/></button>
  {frames.length>0&&<nav className="module-shortcuts" aria-label="模块快捷跳转">{frames.map((frame,index)=>{
   const name=frame.name||`未命名 ${index+1}`;
   return <button key={frame.id} type="button" className="module-shortcut" title={name} aria-label={`跳转到${name}`} aria-current={activeId===frame.id?'location':undefined} onClick={()=>jump(frame.id)}><span>{name}</span></button>;
  })}</nav>}
 </aside>;
}
