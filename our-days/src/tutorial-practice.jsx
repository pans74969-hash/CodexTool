import React,{useEffect,useState,useRef} from 'react';
import {Excalidraw,convertToExcalidrawElements,sceneCoordsToViewportCoords} from '@excalidraw/excalidraw';
import ModuleDirectory from './module-directory.jsx';
import {enclosingPracticeFrame} from './tutorial-practice.mjs';

const report=(action,done)=>parent.postMessage({source:'our-days-editor',type:'tour-practice-progress',action,done},location.origin);
export default function TutorialPractice({mode}){
 const [api,setApi]=useState(null),[frames,setFrames]=useState([]),[tool,setTool]=useState('selection');
 const positioned=useRef(null),lastReport=useRef(null);
 const stage=useRef(null);const [noteBounds,setNoteBounds]=useState(null);
 const [initial]=useState(()=>({elements:convertToExcalidrawElements([{id:'tour-note',type:'text',x:0,y:0,text:'每月20号谈心日',fontSize:28,fontFamily:2}],{regenerateIds:false}),appState:{viewBackgroundColor:'#fffefb',currentItemFontSize:28,currentItemFontFamily:2,activeTool:{type:'selection'}}}));
 useEffect(()=>{
  if(!api)return;
  if(mode==='draw')api.setActiveTool({type:'frame',locked:true});
  else if(api.getAppState().activeTool.locked)api.setActiveTool({type:'selection',locked:false});
  positioned.current=null;
  const move=()=>{
   const note=api.getSceneElements().find(e=>e.id==='tour-note'),state=api.getAppState();
   if(!note)return;
   positioned.current=mode;
   api.updateScene({appState:mode==='jump'?{scrollX:-1500,scrollY:-1000}:{scrollX:state.width/2-note.x-note.width/2,scrollY:state.height/2-note.y-note.height/2,zoom:{value:1}}});
   report('ready',true);
  };
  const id=requestAnimationFrame(move);return()=>cancelAnimationFrame(id);
 },[api,mode]);
 const change=(elements,state)=>{
  if(state.isLoading)return;
  const note=elements.find(e=>e.id==='tour-note');
  if(note&&api&&stage.current){
   const root=stage.current.getBoundingClientRect(),point=sceneCoordsToViewportCoords({sceneX:note.x,sceneY:note.y},state),next={left:point.x-root.left,top:point.y-root.top,width:note.width*state.zoom.value,height:note.height*state.zoom.value};
   setNoteBounds(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next);document.body.dataset.boardReady='true';
  }
  if(mode==='tool'&&state.activeTool.type==='frame')report('tool',true);
  if(api&&note&&positioned.current!==mode){positioned.current=mode;api.updateScene({appState:mode==='jump'?{scrollX:-1500,scrollY:-1000}:{scrollX:state.width/2-note.x-note.width/2,scrollY:state.height/2-note.y-note.height/2,zoom:{value:1}}});}
  setTool(previous=>previous===state.activeTool.type?previous:state.activeTool.type);
  const frame=enclosingPracticeFrame(elements,elements.find(e=>e.id==='tour-note'));
  const modules=elements.filter(e=>e.type==='frame'&&!e.isDeleted).map(e=>({id:e.id,name:e.name||''}));
  setFrames(previous=>JSON.stringify(previous)===JSON.stringify(modules)?previous:modules);
  if(mode==='draw'&&!state.newElement&&!state.resizingElement){
   if(lastReport.current!==!!frame){lastReport.current=!!frame;report('draw',!!frame);}
   if(frame&&!frame.name){api?.updateScene({elements:elements.map(e=>e.id===frame.id?{...e,name:'谈心记录'}:e)});}
  }
 };
 return <div className="tour-practice" aria-label="引导练习白板"><div className="tour-practice-stage" data-mode={mode} ref={stage}>
  <Excalidraw excalidrawAPI={setApi} initialData={initial} onChange={change} langCode="zh-CN" theme="light" handleKeyboardGlobally={false} autoFocus={false} detectScroll={true}
   UIOptions={{welcomeScreen:false,tools:{image:false},canvasActions:{loadScene:false,saveToActiveFile:false,export:false,saveAsImage:false,clearCanvas:false,changeViewBackgroundColor:false,toggleTheme:false}}}/>
  <ModuleDirectory api={api} frames={frames} activeTool={tool} readOnly={false} onJump={id=>{
   if(mode!=='jump')return;
   const elements=api.getSceneElements(),frame=enclosingPracticeFrame(elements,elements.find(e=>e.id==='tour-note'));
   if(frame?.id===id)report('jump',true);
  }}/>
  {noteBounds&&<div id="tutorial-note-target" style={{position:'absolute',pointerEvents:'none',...noteBounds}} aria-hidden="true"/>}
 </div></div>;
}
