'use strict';
(()=>{
 const get=id=>document.getElementById(id);
 const timing=new URLSearchParams(location.search).get('perf')==='1'?{
  measure(name,start,end=performance.now()){performance.measure('our-days: '+name,{start,end});},
  report(){
   const entries=performance.getEntriesByType('measure').filter(entry=>entry.name.startsWith('our-days: '));
   console.table(entries.map(entry=>({阶段:entry.name.slice(10),耗时毫秒:Math.round(entry.duration)})));
   const frames=[window,get('excalidraw-frame')?.contentWindow].filter(Boolean);
   const assets=frames.flatMap(frame=>frame.performance.getEntriesByType('resource'));
   console.table(assets.sort((a,b)=>b.duration-a.duration).slice(0,6).map(entry=>({
    资源:new URL(entry.name).pathname.split('/').at(-1),耗时毫秒:Math.round(entry.duration),传输KB:Math.round(entry.transferSize/1024)
   })));
  }
 }:null;
 if(timing)window.OurDaysTiming=timing;
 function randomId(){
  if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
 }
 const clientId=randomId();
 let user=null,csrf='',shared=null,events=null,started=false,appReady=null,stateSignature='',refreshing=null,stateTag='',boardPrefetch=null;
 const legacyKeys=['our-little-world.v1','our-days.rules.v1','our-days.excalidraw.v1','our-days.whiteboard.v1'];
 const $new=(tag,attrs={})=>{const node=document.createElement(tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,value);return node;};
 const auth=get('auth-screen');
 const main=document.querySelector('main');
 const openingView=location.hash==='#whiteboard'?'whiteboard':'calendar';document.body.dataset.view=openingView;
 for(const name of ['calendar','whiteboard']){get('view-'+name).hidden=name!==openingView;get('tab-'+name).setAttribute('aria-selected',String(name===openingView));}

 let setup=false,connected=false;
 function showEntry(phase,title='',description=''){
  const ready=phase==='ready';
  document.body.dataset.auth=phase;
  auth.hidden=ready;
  main.hidden=!ready;
  main.inert=!ready;
  main.setAttribute('aria-busy',String(phase==='checking'||phase==='loading'));
  if(!ready){get('auth-title').textContent=title;get('auth-description').textContent=description;}
 }

 async function request(route,{timeoutMs=60000,...options}={}){
  const method=options.method||'GET',headers={...options.headers};if(method!=='GET'&&csrf)headers['X-CSRF-Token']=csrf;
  let body=options.body;if(body&&!(body instanceof Blob)&&!(body instanceof ArrayBuffer)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),timeoutMs);let response;try{response=await fetch(route,{...options,method,headers,body,signal:controller.signal,credentials:'same-origin'});}finally{clearTimeout(timeout);}
  if(response.status===304&&options.allowNotModified)return response;
  if(!response.ok){let data;try{data=await response.json();}catch{}const error=Object.assign(Error(data?.error||'连接失败，请重试'),{status:response.status,data});if(response.status===401&&started){window.SitePopovers.close();get('background-audio')?.pause();get('excalidraw-frame').contentWindow?.postMessage({source:'our-days-cloud',type:'session-changed'},location.origin);showEntry('locked','请重新登录','登录后可以继续使用。');get('auth-form').hidden=false;get('auth-retry').hidden=true;setup=false;get('setup-fields').hidden=true;get('login-fields').hidden=false;get('auth-submit').textContent='登录';for(const input of get('login-fields').querySelectorAll('input,select'))input.disabled=false;for(const input of get('setup-fields').querySelectorAll('input'))input.disabled=true;}throw error;}
  if(options.raw)return response;return response.json();
 }
 function updateState(value){
  if(!value)return;
  if((value.moodRevision??0)<shared?.moodRevision){
   value.moodRevision=shared.moodRevision;
   value.moods=shared.moods;
  }
  if(shared?.moodToday>value.moodToday)value.moodToday=shared.moodToday;
  if(value.viewer){const changed=user?.id!==value.viewer.id||csrf!==value.csrf;user=value.viewer;csrf=value.csrf;if(get('account-toggle')){get('account-toggle').textContent=user.name;get('account-name').textContent=user.name;}if(changed)get('excalidraw-frame').contentWindow?.postMessage({source:'our-days-cloud',type:'session-changed'},location.origin);}
  shared=value;const signature=JSON.stringify(value);
  if(signature!==stateSignature){stateSignature=signature;window.dispatchEvent(new CustomEvent('cloud-state',{detail:value}));}
  if(get('migration-local'))get('migration-local').hidden=!value.canMigrate||!hasLocalData();
  if(get('migration-import'))get('migration-import').disabled=!value.canMigrate;
 }
 function refresh(){
  if(refreshing)return refreshing;
  const token=csrf,headers=stateTag?{'If-None-Match':stateTag}:{};
  return refreshing=request('/api/state',{raw:true,allowNotModified:true,headers}).then(async response=>{
   if(response.status===304)return;
   const value=await response.json();
   if(token!==csrf)return;
   updateState(value);stateTag=response.headers.get('ETag')||'';
  }).finally(()=>{refreshing=null;});
 }
 async function fetchBoard(){
  const startedAt=timing&&performance.now();
  const board=await request('/api/board');
  timing?.measure('白板 · 场景数据',startedAt);
  const filesStartedAt=timing&&performance.now();
  const ready=[];
  let onFile;
  const files=loadFiles(board.files,(file,assetId)=>{
   if(onFile)onFile(file,assetId);else ready.push([file,assetId]);
  }).finally(()=>timing?.measure('白板 · 附件准备',filesStartedAt));
  files.catch(()=>{});
  return {board,watchFiles(callback){
   onFile=callback;
   for(const [file,assetId] of ready)callback(file,assetId);
   ready.length=0;
   return files;
  }};
 }
 function prefetchBoard(){
  if(!boardPrefetch||boardPrefetch.token!==csrf){
   const pending={token:csrf,promise:fetchBoard()};
   boardPrefetch=pending;
   pending.promise.catch(()=>{if(boardPrefetch===pending)boardPrefetch=null;});
  }
 }
 function openBoard(){
  const pending=boardPrefetch;boardPrefetch=null;
  if(pending?.token===csrf)return pending.promise;
  return fetchBoard();
 }
 const blobDataURL=blob=>new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});
 async function localStore(name,store){
  if(indexedDB.databases&&!(await indexedDB.databases()).some(db=>db.name===name))return [];
  return new Promise((resolve,reject)=>{const open=indexedDB.open(name);open.onupgradeneeded=()=>{open.transaction.abort();resolve([]);};open.onerror=()=>{if(open.error?.name!=='AbortError')reject(open.error);};open.onsuccess=()=>{const db=open.result;if(!db.objectStoreNames.contains(store)){db.close();resolve([]);return;}const tx=db.transaction(store,'readonly'),read=tx.objectStore(store).getAll();read.onsuccess=()=>{resolve(read.result);db.close();};read.onerror=()=>{reject(read.error);db.close();};};});
 }
 function hasLocalData(){return legacyKeys.some(key=>!!localStorage.getItem(key));}
 async function localPackage(){
  const raw=Object.fromEntries(legacyKeys.map(key=>[key,localStorage.getItem(key)]).filter(([,value])=>value!==null)),parsed={};for(const [key,value]of Object.entries(raw))parsed[key]=JSON.parse(value);
  let board=parsed['our-days.excalidraw.v1'];
  if(!board){const migrate=await import('/editor/migrate.js');board=migrate.convertLegacy(parsed['our-days.whiteboard.v1'],parsed['our-days.rules.v1']);}
  const files=await localStore('our-days-whiteboard-assets','files'),imageFiles=Object.fromEntries(files.map(file=>[file.id,file]));Object.assign(imageFiles,board.files||{});
  const records=parsed['our-little-world.v1']||{},meetings=Array.isArray(records.meetings)?records.meetings:(records.meetingDate?[{date:records.meetingDate,by:records.meetingBy||'me',place:records.meetingPlace||''}]:[]);
  const music=(await localStore('our-days-music','tracks'))[0];
  return {format:'our-days-backup',version:1,board:{elements:board.elements||[],files:board.files||{}},imageFiles,meetings:meetings.map(item=>({...item,by:['me','partner'].includes(item.by)?item.by:'me'})),rules:parsed['our-days.rules.v1']?.rules||[],music:music?.blob?{name:music.name,dataURL:await blobDataURL(music.blob)}:null,legacy:{localStorage:raw},draft:localStorage.getItem('our-days.cloud-draft.v1')};
 }
 function download(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'})),a=$new('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 async function upload(blob,name='附件'){return request('/api/assets',{method:'POST',body:blob,headers:{'Content-Type':blob.type||'application/octet-stream','X-File-Name':encodeURIComponent(name)}});}
 async function assetBlob(id){return (await request('/api/assets/'+id,{raw:true})).blob();}
 const downloads=new Map(),imageCache=new Map(),imageCacheLimit=16*1024*1024;
 let imageCacheToken='',imageCacheSize=0;
 function imageURL(assetId){
  const token=csrf;
  if(imageCacheToken!==token){imageCache.clear();downloads.clear();imageCacheToken=token;imageCacheSize=0;}
  const cached=imageCache.get(assetId);
  if(cached){imageCache.delete(assetId);imageCache.set(assetId,cached);return cached;}
  if(downloads.has(assetId))return downloads.get(assetId);
  const download=assetBlob(assetId).then(blobDataURL).then(url=>{
   const weight=url.length*2;
   if(csrf===token&&imageCacheToken===token&&weight<=imageCacheLimit){
    imageCache.set(assetId,url);imageCacheSize+=weight;
    while(imageCacheSize>imageCacheLimit){const oldest=imageCache.keys().next().value;imageCacheSize-=imageCache.get(oldest).length*2;imageCache.delete(oldest);}
   }
   return url;
  }).finally(()=>{if(downloads.get(assetId)===download)downloads.delete(assetId);});
  downloads.set(assetId,download);return download;
 }
 async function loadFiles(files,onFile){
  const entries=Object.entries(files),session=csrf;
  let next=0,failed=false;
  async function downloadImages(){
   while(session===csrf&&next<entries.length){
    const [id,{mimeType,created,assetId}]=entries[next++];
    try{
     const dataURL=await imageURL(assetId);
     if(session===csrf)onFile({id,mimeType,created,dataURL},assetId);
    }catch{failed=true;}
   }
  }
  await Promise.all(Array.from({length:Math.min(3,entries.length)},downloadImages));
  if(failed)throw Error('部分白板照片加载失败');
 }
 async function uploadSceneFiles(elements,files,known={}){
  const result={};for(const id of new Set(elements.filter(e=>!e.isDeleted&&e.type==='image').map(e=>e.fileId))){
   if(known[id]){result[id]=known[id];continue;}
   const file=files[id];if(!file?.dataURL)throw Error('图片数据缺失，请保留原浏览器的数据');
   const blob=await (await fetch(file.dataURL)).blob(),asset=await upload(blob,'白板图片');result[id]={assetId:asset.assetId,mimeType:asset.mimeType,created:file.created||Date.now()};
  }return result;
 }
 async function migratePackage(value){
  if(value.format!=='our-days-backup'||value.version!==1||!value.board)throw Error('备份文件格式不正确');
  const files=await uploadSceneFiles(value.board.elements,value.imageFiles||{});
  let music=null;if(value.music?.dataURL){const asset=await upload(await (await fetch(value.music.dataURL)).blob(),value.music.name);music={assetId:asset.assetId,name:value.music.name};}
  const state=await request('/api/migrate',{method:'POST',body:{board:{elements:value.board.elements,files},meetings:value.meetings||[],moods:value.moods,rules:value.rules||[],music,legacy:value.legacy||{}}});updateState(state);window.dispatchEvent(new Event('cloud-board-refresh'));return state;
 }
 window.Cloud={request,prefetchBoard,openBoard,clientId,get user(){return user;},get state(){return shared;},refresh,upload,assetBlob,loadFiles,uploadSceneFiles,
  async setMood(date,mood){
   const session=csrf;
   const result=await request('/api/moods/'+date,mood===null?{method:'DELETE'}:{method:'PUT',body:{mood}});
   if(session===csrf)updateState({...shared,...result});
  },
  async acquire(){return request('/api/board/lease',{method:'POST',body:{clientId}});},
  async renew(token){return request('/api/board/lease',{method:'POST',body:{clientId},headers:{'X-Edit-Lease':token}});},
  async release(token){return request('/api/board/lease',{method:'DELETE',headers:{'X-Edit-Lease':token}});},
  async saveBoard(value,token){return request('/api/board',{method:'PUT',body:value,headers:{'X-Edit-Lease':token}});},
  migratePackage
 };
 function accountUI(){
  const button=$new('button',{id:'account-toggle',type:'button','aria-label':'账号与备份','aria-haspopup':'dialog','aria-controls':'account-panel','aria-expanded':'false'});button.textContent=user.name;get('music-player').before(button);
  const panel=$new('section',{id:'account-panel',popover:'manual',tabindex:'-1',role:'dialog','aria-label':'账号与备份'});
  panel.innerHTML='<strong id="account-name"></strong><button id="migration-local" type="button">迁移此浏览器的旧数据</button><button id="migration-import" type="button">导入备份到空白空间</button><input id="migration-file" type="file" accept="application/json,.json" hidden><button id="server-backup" type="button">创建服务器备份</button><details><summary>修改密码</summary><form id="password-form"><input id="password-current" type="password" placeholder="原密码" aria-label="原密码" autocomplete="current-password"><input id="password-next" type="password" placeholder="新密码，至少6位" aria-label="新密码" autocomplete="new-password" minlength="6" maxlength="128" required><button type="submit">保存新密码</button></form></details><button id="account-logout" type="button">退出登录</button><p id="account-feedback" role="status"></p>';
  document.body.append(panel);get('account-name').textContent=user.name;
  function positionPanel(){const r=button.getBoundingClientRect();panel.style.left=Math.max(12,Math.min(r.right-panel.offsetWidth,innerWidth-panel.offsetWidth-12))+'px';panel.style.top=r.bottom+10+'px';}
  button.onclick=()=>window.SitePopovers.toggle(panel,button,positionPanel);
  async function action(fn,message){get('account-feedback').textContent='处理中…';for(const button of panel.querySelectorAll('button'))button.disabled=true;try{await fn();get('account-feedback').textContent=message;}catch(error){get('account-feedback').textContent=error.message;}finally{for(const button of panel.querySelectorAll('button'))button.disabled=false;updateState(shared);}}
  get('migration-local').onclick=()=>action(async()=>{const value=await localPackage();download(value,'迁移前备份-'+Date.now()+'.json');await migratePackage(value);},'迁移完成，原数据已保留');
  get('server-backup').onclick=()=>action(()=>request('/api/backup',{method:'POST'}),'服务器备份已创建');
  get('migration-import').onclick=()=>{get('migration-file').value='';get('migration-file').click();};
  get('migration-file').onchange=()=>{const file=get('migration-file').files[0];if(file)action(async()=>{if(file.size>250*1024*1024)throw Error('备份文件过大');await migratePackage(JSON.parse(await file.text()));},'导入完成');};
  get('password-form').onsubmit=event=>{event.preventDefault();action(async()=>{const value=await request('/api/password',{method:'POST',body:{current:get('password-current').value,next:get('password-next').value}});csrf=value.csrf;get('password-form').reset();get('excalidraw-frame').contentWindow?.postMessage({source:'our-days-cloud',type:'session-changed'},location.origin);},'密码已更新，其他登录已退出');};
  get('account-logout').onclick=()=>action(async()=>{if(!await finishEditor())throw Error('白板还未同步，请先保存或导出草稿');await request('/api/logout',{method:'POST'});location.reload();},'');
 }
 function finishEditor(){const frame=get('excalidraw-frame');if(!frame.hasAttribute('src'))return Promise.resolve(true);return new Promise(resolve=>{const id=randomId(),timeout=setTimeout(()=>{window.removeEventListener('message',handler);resolve(false);},15000);function handler(event){if(event.origin===location.origin&&event.source===frame.contentWindow&&event.data?.source==='our-days-editor'&&event.data.type==='finished'&&event.data.id===id){clearTimeout(timeout);window.removeEventListener('message',handler);resolve(event.data.ok);}}window.addEventListener('message',handler);frame.contentWindow.postMessage({source:'our-days-cloud',type:'finish',id},location.origin);});}
 async function start(initialState){
  const wasStarted=started;
  showEntry('loading','正在准备日历','正在读取你们的心情和日程。');
  get('auth-form').hidden=true;
  get('auth-retry').hidden=true;
  stateTag='';
  updateState(initialState??await request('/api/state'));
  const scriptsStartedAt=timing&&performance.now();
  if(!started){
   started=true;accountUI();updateState(shared);
   const scripts=['calendar-rules.js','moods.js','calendar.js','editor-bridge.js','music.js'];
   appReady=Promise.all(scripts.map(file=>new Promise((resolve,reject)=>{
    const script=$new('script');
    // Download together and run in insertion order.
    script.async=false;
    script.src=file+'?v='+(document.querySelector('meta[name=app-version]')?.content||'current');
    const timeout=setTimeout(()=>reject(Error('页面资源加载超时')),15000);
    script.onload=()=>{clearTimeout(timeout);resolve();};
    script.onerror=()=>{clearTimeout(timeout);reject(Error('页面资源加载失败'));};
    document.head.append(script);
   })));
  }
  await appReady;
  if(!get('calendar-days').querySelector('[data-date]'))throw Error('日历初始化失败');
  showEntry('ready');
  window.dispatchEvent(new Event('session-ready'));
  if(!wasStarted){
   timing?.measure('日历 · 脚本准备',scriptsStartedAt);
   timing?.measure('日历 · 页面可用',0);
  }
  get('account-toggle').textContent=user.name;get('account-name').textContent=user.name;if(wasStarted)get('excalidraw-frame').contentWindow?.postMessage({source:'our-days-cloud',type:'session-changed'},location.origin);
  events?.close();if(shared.realtime!==false){events=new EventSource('/api/events');events.addEventListener('update',event=>{try{const data=JSON.parse(event.data);if(data.kind==='board')window.dispatchEvent(new Event('cloud-board-refresh'));if(data.kind!=='ping'&&data.kind!=='objects'&&!document.hidden)refresh().catch(()=>{});}catch{}});}
  if(shared.canMigrate&&hasLocalData()){get('account-feedback').textContent='此浏览器有旧数据，可迁移到共享空间';get('account-toggle').click();}
 }
 async function connect(){
  showEntry('checking','正在确认登录','请稍等片刻。');
  get('auth-form').hidden=true;get('auth-retry').hidden=true;
  const sessionStartedAt=timing&&performance.now();
  const session=await request('/api/session?initial=1',{timeoutMs:12000});connected=true;setup=!session.configured;user=session.user;csrf=session.csrf;
  timing?.measure('日历 · 恢复登录状态',sessionStartedAt);
  get('setup-fields').hidden=!setup;get('login-fields').hidden=setup;get('setup-token-label').hidden=!session.setupTokenRequired;get('auth-submit').textContent=setup?'创建并进入':'登录';
  for(const input of get('login-fields').querySelectorAll('input,select'))input.disabled=setup;
  for(const input of get('setup-fields').querySelectorAll('input'))input.disabled=!setup;
  get('setup-token').disabled=!setup||!session.setupTokenRequired;
  const waitingForSetup=setup&&session.setupAllowed===false;
  get('auth-form').hidden=!!user||waitingForSetup;
  if(user){await start(session.initialState);return;}
  if(waitingForSetup)showEntry('locked','等待账号初始化','请先在运行网站的电脑上创建两人账号，再刷新此页。');
  else showEntry('locked',setup?'创建两人账号':'登录',setup?'首次使用时，为两个人分别创建账号。':'');
 }
 async function signIn(credentials){
  const route='/api/login?initial=1',options={method:'POST',body:credentials};
  try{return await request(route,options);}
  catch(error){
   if(error.status!==403||error.data?.code!=='invalid-origin')throw error;
   const {token}=await request('/api/login-proof');
   return request(route,{...options,referrerPolicy:'no-referrer',headers:{'X-Login-Proof':token}});
  }
 }
 get('auth-form').onsubmit=async event=>{
  event.preventDefault();get('auth-error').textContent='';get('auth-submit').disabled=true;
  try{if(!connected){await connect();return;}const value=setup?await request('/api/setup?initial=1',{method:'POST',headers:{'X-Setup-Token':get('setup-token').value},body:{me:{name:get('setup-me-name').value,password:get('setup-me-password').value},partner:{name:get('setup-partner-name').value,password:get('setup-partner-password').value}}}):await signIn({name:get('login-name').value.trim(),password:get('login-password').value});user=value.user;csrf=value.csrf;get('auth-form').reset();await start(value.initialState);}catch(error){if(document.body.dataset.auth==='loading')connectionError(error);else get('auth-error').textContent=error.message;}finally{get('auth-submit').disabled=false;}
 };
 setInterval(()=>{if(!document.hidden&&user&&document.body.dataset.auth==='ready')refresh().catch(()=>{});},15000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user)refresh().catch(()=>{});});
 function connectionError(error){
  const loading=document.body.dataset.auth==='loading';
  showEntry('error',loading?'页面没加载好':'暂时连不上',error.name==='AbortError'?'响应超时，请重试。':error.message==='Failed to fetch'?'请检查网络后重试。':error.message);
  get('auth-form').hidden=true;get('auth-retry').hidden=false;
  get('auth-retry').textContent=appReady?'重新加载':'重试';
 }
 get('auth-retry').onclick=()=>appReady?location.reload():connect().catch(connectionError);
 connect().catch(connectionError);
})();
