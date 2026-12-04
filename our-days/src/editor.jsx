import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {Excalidraw,restoreElements} from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import './editor.css';
import ModuleDirectory from './module-directory.jsx';
import {ObjectBoard} from './object-board.mjs';
import {keepTextEditorAboveKeyboard} from './mobile-text-editor.js';

window.EXCALIDRAW_ASSET_PATH='/editor/';
const cloud=parent.Cloud,actor=cloud.user.id,DRAFT='our-days.cloud-draft.v2.'+actor,LEGACY='our-days.cloud-draft.v1',VIEW='our-days.viewport.v1';
const report=(type,value,extra={})=>parent.postMessage({source:'our-days-editor',type,value,...extra},location.origin);
let apiRef,model,latestFiles={},knownFiles={},leases=[],selected=[],applying=false,masked=new Map(),assetsDB,timer,draftTimer,retryTimer,saving=null,inFlight=null,lockBusy=false,lockAgain=false,lockTimer,lastSelection='',lastCollaborators='',setRecovery=()=>{},setBlocked=()=>{},legacyDraft=null,processingImage=false;
const pendingPhotos=new Map();
let photoRetryTimer;
const missingPhotos=()=>Object.fromEntries(Object.entries(knownFiles).filter(([id,file])=>!latestFiles[id]&&pendingPhotos.get(id)!==file.assetId));
async function hydratePhotos(files,start=onFile=>cloud.loadFiles(files,onFile)){
 const entries=Object.entries(files);
 if(!entries.length)return;
 for(const [id,file] of entries)pendingPhotos.set(id,file.assetId);
 try{
  await start((file,assetId)=>{
   if(knownFiles[file.id]?.assetId!==assetId||latestFiles[file.id])return;
   latestFiles[file.id]=file;
   if(document.body.dataset.boardReady==='true')apiRef?.addFiles([file]);
  });
 }catch{
  clearTimeout(photoRetryTimer);
  photoRetryTimer=setTimeout(()=>hydratePhotos(missingPhotos()),5000);
 }finally{
  for(const [id,file] of entries)if(pendingPhotos.get(id)===file.assetId)pendingPhotos.delete(id);
  status();
 }
}
let polling=false,viewportTimer,viewportSnapshot,storedViewport;
function saveViewport(){
 clearTimeout(viewportTimer);
 if(viewportSnapshot===storedViewport)return;
 try{localStorage.setItem(VIEW,viewportSnapshot);storedViewport=viewportSnapshot;}catch{}
}
const cachedAssets=new Map();
function openAssets(){return assetsDB??=new Promise((resolve,reject)=>{const req=indexedDB.open('our-days-whiteboard-assets',1);req.onupgradeneeded=()=>req.result.createObjectStore('files',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function storeAssets(files){const changed=Object.values(files||{}).filter(file=>cachedAssets.get(file.id)!==file.dataURL);if(!changed.length)return;const db=await openAssets();await new Promise((resolve,reject)=>{const tx=db.transaction('files','readwrite');for(const file of changed)tx.objectStore('files').put(file);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});for(const file of changed)cachedAssets.set(file.id,file.dataURL);}
async function draftFiles(){const db=await openAssets();return new Promise((resolve,reject)=>{const req=db.transaction('files','readonly').objectStore('files').getAll();req.onsuccess=()=>resolve(Object.fromEntries(req.result.map(file=>[file.id,file])));req.onerror=()=>reject(req.error);});}
function personalView(){try{const saved=JSON.parse(localStorage.getItem(VIEW)||localStorage.getItem('our-days.excalidraw.v1')||'{}');return {...saved.appState,...(saved.fontSizeVersion===1?{}:{currentItemFontSize:28})};}catch{return{currentItemFontSize:28};}}
const normalized=board=>({...board,elements:restoreElements(board.elements,null)});
const textEditIds=editing=>new Set(editing?[editing.id,...(editing.containerId?[editing.containerId]:[])]:[]);
function persist(){if(!model?.dirty.size)return;try{localStorage.setItem(DRAFT,JSON.stringify(model.draft(actor,latestFiles)));}catch{report('status','本机存储失败，请导出草稿');}}
function status(){if(model?.conflicts.size){setRecovery(true);report('status','有对象冲突，本机草稿已保留');}else if(model?.dirty.size)report('status',saving?'同步中':'待同步');else report('status',pendingPhotos.size?'白板已就绪 · 照片加载中':Object.keys(missingPhotos()).length?'白板已就绪 · 照片稍后重试':'已同步');}
function paint(){
 if(!apiRef||!model)return;
 const current=apiRef.getSceneElementsIncludingDeleted(),state=apiRef.getAppState(),editing=textEditIds(state.editingTextElement);
 for(const id of [state.newElement?.id,state.multiElement?.id,state.resizingElement?.id,state.editingLinearElement?.elementId,state.pendingImageElementId,state.croppingElementId]){
  if(id)editing.add(id);
 }
 if(state.cursorButton==='down')for(const [id,selected] of Object.entries(state.selectedElementIds))if(selected)editing.add(id);
 // An acknowledgement from an earlier edit can arrive before the current gesture is committed.
 const draft=new Map(current.filter(element=>editing.has(element.id)).map(element=>[element.id,element]));
 const foreign=leases.filter(item=>item.clientId!==cloud.clientId||item.owner!==actor),locked=new Set([...foreign.map(item=>item.id),...model.conflicts]);masked=new Map();
 const elements=model.elements.map(element=>{if(draft.has(element.id))return draft.get(element.id);if(!locked.has(element.id))return element;masked.set(element.id,element.locked);return {...element,locked:true};});
 for(const [id,element] of draft)if(!elements.some(item=>item.id===id))elements.push(element);
 const collaborators=new Map();for(const item of foreign){if(!collaborators.has(item.clientId))collaborators.set(item.clientId,{username:item.name,selectedElementIds:{}});collaborators.get(item.clientId).selectedElementIds[item.id]=true;}
 const selection=Object.fromEntries(Object.entries(state.selectedElementIds).filter(([id])=>!locked.has(id)));
 const next={};if(JSON.stringify(current)!==JSON.stringify(elements))next.elements=elements.map(element=>draft.get(element.id)??structuredClone(element));const collaboratorSignature=JSON.stringify([...collaborators]);if(collaboratorSignature!==lastCollaborators){next.collaborators=collaborators;lastCollaborators=collaboratorSignature;}if(JSON.stringify(state.selectedElementIds)!==JSON.stringify(selection))next.appState={selectedElementIds:selection};if(!Object.keys(next).length)return;applying=true;try{apiRef.updateScene(next);}finally{applying=false;}
}
async function receive(board,ack){
 if(!model||board.revision<model.remote.revision)return;
 knownFiles=board.files;leases=board.objectLeases||[];
 hydratePhotos(missingPhotos());
 model.receive(normalized(board),ack);paint();
 if(model.dirty.size)persist();else{localStorage.removeItem(DRAFT);if(!legacyDraft)localStorage.removeItem(LEGACY);setRecovery(false);}status();if(ack)scheduleLocks();
}
const initialScene=(async()=>{
 const {board,watchFiles}=await cloud.openBoard();
 knownFiles=board.files;leases=board.objectLeases||[];model=new ObjectBoard(normalized(board));
 let draft;try{draft=JSON.parse(localStorage.getItem(DRAFT)||localStorage.getItem(LEGACY)||'null');}catch{}
 if(draft){
  if(draft.version===2&&draft.owner===actor&&draft.baseElements&&draft.baseVersions){model=new ObjectBoard({...board,elements:restoreElements(draft.baseElements,null),versions:draft.baseVersions,revision:draft.revision});model.observe(restoreElements(draft.elements,null));model.receive(normalized(board));latestFiles={...await draftFiles().catch(()=>({})),...latestFiles};}
  else if(draft.revision===board.revision){model.observe(restoreElements(draft.elements,null));latestFiles={...await draftFiles().catch(()=>({})),...latestFiles};}
  else legacyDraft=draft;
 }
 hydratePhotos(missingPhotos(),watchFiles);
 return {elements:structuredClone(model.elements),files:{...latestFiles},appState:{currentItemFontFamily:2,currentItemFontSize:28,...personalView(),viewBackgroundColor:'#fffefb',activeTool:{type:'hand',customType:null,locked:false,lastActiveTool:null}}};
})();
function desired(){return [...new Set([...selected,...(model?.changes||[]).map(e=>e.id)])].filter(id=>!model.conflicts.has(id)&&!leases.some(l=>l.id===id&&(l.clientId!==cloud.clientId||l.owner!==actor)));}
async function updateLocks(){
 if(!model||parent.document.body.dataset.auth!=='ready'||legacyDraft)return;
 if(lockBusy){lockAgain=true;return;}lockBusy=true;
 try{const result=await cloud.request('/api/board/objects',{method:'POST',body:{clientId:cloud.clientId,ids:desired()}});leases=result.objectLeases;paint();}
 catch(error){if(error.status===409&&error.data?.board){for(const conflict of error.data.conflicts||[])if(model.dirty.has(conflict.id))model.conflicts.add(conflict.id);await receive(error.data.board);report('status',error.message);}}
 finally{lockBusy=false;if(lockAgain){lockAgain=false;updateLocks();}}
}
function scheduleLocks(){clearTimeout(lockTimer);lockTimer=setTimeout(updateLocks,60);}
function save(){
 clearTimeout(timer);clearTimeout(retryTimer);
 if(saving)return saving;
 saving=Promise.resolve().then(async()=>{
  while(model?.changes.length&&!legacyDraft&&parent.document.body.dataset.auth==='ready'){
   persist();await storeAssets(latestFiles);report('status','同步中');
   try{
    if(!inFlight){const snapshot=model.snapshot();model.begin(snapshot);const files=await cloud.uploadSceneFiles(snapshot.changes,latestFiles,knownFiles);inFlight={snapshot,payload:{...snapshot,files,clientId:cloud.clientId,mutationId:crypto.randomUUID(),retainIds:desired()}};}
    const value=await cloud.request('/api/board',{method:'PATCH',body:inFlight.payload}),snapshot=inFlight.snapshot;inFlight=null;await receive(value,snapshot);
   }catch(error){
    persist();await storeAssets(latestFiles).catch(()=>{});
    if(error.status===409&&error.data?.board){model.reject(inFlight?.snapshot);for(const conflict of error.data.conflicts||[])if(model.dirty.has(conflict.id))model.conflicts.add(conflict.id);inFlight=null;await receive(error.data.board);if(model.conflicts.size)setRecovery(true);if(model.changes.length)retryTimer=setTimeout(()=>save().catch(()=>{}),error.data.conflicts?.length?300:5000);}
    else{report('status','未同步，本机草稿已保留');retryTimer=setTimeout(()=>save().catch(()=>{}),5000);}
    if(error.status===409&&!model.conflicts.size)report('status',error.message);
    break;
   }
  }
 }).catch(error=>{persist();setRecovery(true);report('status','未同步：'+error.message);}).finally(()=>{saving=null;if(model?.dirty.size&&!model.conflicts.size&&!retryTimer)status();});return saving;
}
async function poll(){
 if(polling||document.hidden||!apiRef||!model||saving||legacyDraft||parent.document.body.dataset.view!=='whiteboard'||parent.document.body.dataset.auth!=='ready')return;
 polling=true;
 try{
  const presence=await cloud.request('/api/board/objects');
  const next=presence.objectLeases;
  const changed=next.length!==leases.length||next.some((item,index)=>{
   const previous=leases[index];
   return item.id!==previous.id||item.clientId!==previous.clientId||item.owner!==previous.owner||item.name!==previous.name;
  });
  leases=next;
  if(changed)paint();
  if(presence.revision>model.remote.revision)await receive(await cloud.request('/api/board'));
 }catch{}finally{polling=false;}
}
async function release(){selected=[];lastSelection='';try{await cloud.request('/api/board/objects',{method:'DELETE',body:{clientId:cloud.clientId},keepalive:true});}catch{}}
async function finish(){if(processingImage){report('status','图片仍在处理中');return false;}await save();if(model?.dirty.size)return false;await release();return true;}
async function exportDraft(){
 persist();const draft=legacyDraft||model?.draft(actor,latestFiles);if(!draft)return;
 const files={...await draftFiles().catch(()=>({})),...latestFiles},value={format:'our-days-backup',version:1,board:{elements:draft.elements,files:{}},imageFiles:files,meetings:[],rules:[],music:null,legacy:{},draft};
 const url=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='未同步白板草稿-'+Date.now()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
async function viewSharedAfterExport(){await exportDraft();clearTimeout(timer);clearTimeout(retryTimer);await saving;const board=await cloud.request('/api/board');legacyDraft=null;inFlight=null;model.reset(normalized(board));localStorage.removeItem(DRAFT);localStorage.removeItem(LEGACY);setRecovery(false);setBlocked(false);await receive(board);await release();}
window.addEventListener('beforeunload',event=>{if(model?.dirty.size||processingImage){persist();event.preventDefault();event.returnValue='';}});
window.addEventListener('pagehide',()=>{saveViewport();persist();storeAssets(latestFiles).catch(()=>{});release();});
window.addEventListener('online',()=>{save().catch(()=>{});poll();});
function operationInProgress(state){
 return processingImage||state.cursorButton==='down'||state.editingTextElement||state.editingFrame||state.editingLinearElement||
  state.newElement||state.multiElement||state.resizingElement||state.isResizing||state.isRotating||state.pendingImageElementId||state.croppingElementId;
}
function App(){
 const[api,setApi]=useState(null),[frames,setFrames]=useState([]),[activeTool,setActiveTool]=useState('hand'),[recovery,setDraft]=useState(false),[blocked,block]=useState(false);const frameSignature=useRef('');
 const handReset=useRef({pending:false,frame:0,editingText:false});
 function returnToHand(){
  const reset=handReset.current;
  if(!api||!reset.pending||reset.frame)return;
  reset.frame=requestAnimationFrame(()=>{
   reset.frame=0;
   const state=api.getAppState();
   if(state.isLoading||state.viewModeEnabled||operationInProgress(state))return;
   reset.pending=false;
   if(state.activeTool.type!=='hand'||state.activeTool.locked)api.setActiveTool({type:'hand',locked:false});
  });
 }
 useEffect(()=>{if(api)return keepTextEditorAboveKeyboard(api);},[api]);
 useEffect(()=>{apiRef=api;setRecovery=setDraft;setBlocked=block;if(!api)return;let cancelled=false;
  initialScene.then(()=>{if(cancelled)return;paint();if(Object.keys(latestFiles).length)api.addFiles(Object.values(latestFiles));document.body.dataset.boardReady='true';if(legacyDraft){setDraft(true);block(true);report('status','有旧版未同步草稿');}else{status();if(model.dirty.size)save();}}).catch(error=>report('status',error.message));
  const message=async event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.source!=='our-days-cloud')return;const data=event.data;
   if(data.type==='finish'){const ok=await finish();report('finished',null,{id:data.id,ok});}
   if(data.type==='refresh'||data.type==='state')poll();
   if(data.type==='enter')api.setActiveTool({type:'hand'});
   if(data.type==='session-changed'){persist();if(cloud.user?.id!==actor){location.reload();return;}block(parent.document.body.dataset.auth!=='ready');if(parent.document.body.dataset.auth==='ready')save();}
  };window.addEventListener('message',message);const polling=setInterval(poll,2000),heartbeat=setInterval(()=>{if(parent.document.body.dataset.view==='whiteboard')updateLocks();},10000);
  return()=>{cancelled=true;cancelAnimationFrame(handReset.current.frame);handReset.current.frame=0;window.removeEventListener('message',message);clearInterval(polling);clearInterval(heartbeat);};
 },[api]);
 return <><Excalidraw excalidrawAPI={setApi} initialData={initialScene} langCode="zh-CN" theme="light" viewModeEnabled={blocked}
  handleKeyboardGlobally={false} autoFocus={false} detectScroll={true}
  UIOptions={{welcomeScreen:false,tools:{image:true},canvasActions:{loadScene:false,saveToActiveFile:false,export:false,saveAsImage:false,clearCanvas:false,changeViewBackgroundColor:false,toggleTheme:false}}}
  onPointerUp={tool=>{if(tool.type==='laser'){handReset.current.pending=true;returnToHand();}}}
  onChange={(elements,appState,files)=>{
   if(appState.isLoading||applying||!model)return;
   setActiveTool(current=>current===appState.activeTool.type?current:appState.activeTool.type);
   const modules=elements.filter(e=>!e.isDeleted&&e.type==='frame').map(e=>({id:e.id,name:e.name?.trim()||''})),signature=JSON.stringify(modules);if(signature!==frameSignature.current){frameSignature.current=signature;setFrames(modules);}
   const viewport=JSON.stringify({fontSizeVersion:1,appState:{viewBackgroundColor:'#fffefb',scrollX:appState.scrollX,scrollY:appState.scrollY,zoom:appState.zoom,currentItemFontFamily:appState.currentItemFontFamily,currentItemFontSize:appState.currentItemFontSize,currentItemStrokeColor:appState.currentItemStrokeColor,objectsSnapModeEnabled:appState.objectsSnapModeEnabled}});
   if(viewport!==viewportSnapshot){viewportSnapshot=viewport;clearTimeout(viewportTimer);viewportTimer=setTimeout(saveViewport,250);}
   if(blocked||legacyDraft)return;
   const reset=handReset.current;
   if(reset.editingText&&!appState.editingTextElement)reset.pending=true;
   reset.editingText=!!appState.editingTextElement;
   selected=[...new Set([...Object.keys(appState.selectedElementIds||{}).filter(id=>appState.selectedElementIds[id]),...(appState.editingTextElement?[appState.editingTextElement.id]:[])])];const selection=selected.slice().sort().join('|');if(selection!==lastSelection){lastSelection=selection;scheduleLocks();}
   if(elements.some(e=>!e.isDeleted&&e.type==='image'&&(!e.fileId||(!files[e.fileId]&&!knownFiles[e.fileId])))){processingImage=true;report('status','正在处理图片');return;}
   processingImage=false;latestFiles={...latestFiles,...files};
   const editing=textEditIds(appState.editingTextElement),previous=JSON.stringify(model.elements);
   const canonical=restoreElements(elements.flatMap(e=>{
    if(editing.has(e.id))return model.elements.filter(item=>item.id===e.id);
    return [masked.has(e.id)?{...e,locked:masked.get(e.id)}:e];
   }),null);
   if(JSON.stringify(canonical)===previous){returnToHand();return;}
   reset.pending=true;returnToHand();
   model.observe(canonical);if(!model.dirty.size){status();return;}
   status();clearTimeout(draftTimer);draftTimer=setTimeout(()=>{persist();storeAssets(latestFiles).catch(()=>report('status','附件未存到本机，请保留页面'));},100);
   clearTimeout(timer);timer=setTimeout(()=>save().catch(()=>{}),350);scheduleLocks();
  }}/><ModuleDirectory api={api} frames={frames} activeTool={activeTool} readOnly={blocked} onJump={()=>api?.setActiveTool({type:'hand',locked:false})}/>
  {recovery&&<div className="draft-recovery" role="status"><span>{legacyDraft?'有旧版未同步草稿':'有对象未同步，本机草稿已保留'}</span><button type="button" onClick={()=>exportDraft().catch(error=>report('status',error.message))}>导出草稿</button><button type="button" onClick={()=>viewSharedAfterExport().catch(error=>report('status',error.message))}>导出并查看共享版</button></div>}
 </>;
}
class ErrorBoundary extends React.Component{state={error:false};static getDerivedStateFromError(){return{error:true};}componentDidCatch(){report('status','加载失败，数据已保留');}render(){return this.state.error?<p style={{padding:30}}>加载失败，请刷新。数据未被覆盖。</p>:this.props.children;}}
createRoot(document.getElementById('root')).render(<ErrorBoundary><App/></ErrorBoundary>);
