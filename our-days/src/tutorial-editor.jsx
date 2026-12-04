import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import '@excalidraw/excalidraw/index.css';
import './editor.css';
import TutorialPractice from './tutorial-practice.jsx';
window.EXCALIDRAW_ASSET_PATH='/editor/';
function TutorialEditor(){
 const [mode,setMode]=useState('intro');
 useEffect(()=>{
  const receive=event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.source!=='our-days-cloud')return;if(event.data.type==='tutorial-mode')setMode(event.data.mode);};
  window.addEventListener('message',receive);
  const gesture=event=>{if(event.isTrusted)parent.postMessage({source:'our-days-editor',type:'tutorial-gesture'},location.origin);};document.addEventListener('pointerdown',gesture);
  parent.postMessage({source:'our-days-editor',type:'tutorial-ready'},location.origin);
  return()=>{window.removeEventListener('message',receive);document.removeEventListener('pointerdown',gesture);};
 },[]);
 return <TutorialPractice mode={mode}/>;
}
createRoot(document.getElementById('root')).render(<TutorialEditor/>);
