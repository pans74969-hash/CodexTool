'use strict';
(()=>{
 const get=id=>document.getElementById(id),clientId=crypto.randomUUID();
 let user=null,csrf='',shared=null,events=null,started=false,appReady=null,stateSignature='',refreshing=null,stateTag='',boardPrefetch=null;
 const legacyKeys=['our-little-world.v1','our-days.rules.v1','our-days.excalidraw.v1','our-days.whiteboard.v1'];
 const $new=(tag,attrs={})=>{const node=document.createElement(tag);for(const [key,value]of Object.entries(attrs))node.setAttribute(key,value);return node;};
 const auth=$new('section',{id:'auth-screen','aria-label':'登录'});
 auth.innerHTML='<div class="auth-card"><h1 id="auth-title">正在连接</h1><p id="auth-description"></p><form id="auth-form" hidden><div id="login-fields"><label>姓名<input id="login-name" name="username" type="text" autocomplete="username" maxlength="30" required></label><label>密码<input id="login-password" name="password" type="password" required autocomplete="current-password" maxlength="128"></label></div><div id="setup-fields" hidden><label>第一位姓名<input id="setup-me-name" maxlength="30" required></label><label>第一位密码<input id="setup-me-password" type="password" autocomplete="new-password" minlength="6" maxlength="128"></label><label>第二位姓名<input id="setup-partner-name" maxlength="30" required></label><label>第二位密码<input id="setup-partner-password" type="password" autocomplete="new-password" minlength="6" maxlength="128"></label><label id="setup-token-label" hidden>初始化口令<input id="setup-token" type="password" autocomplete="off"></label></div><p id="auth-error" role="alert"></p><button id="auth-submit" type="submit">重试连接</button></form><button id="auth-retry" type="button" hidden>重试连接</button></div>';
 auth.hidden=true;
 document.body.append(auth);
 const main=document.querySelector('main');main.inert=false;
 const openingView=location.hash==='#whiteboard'?'whiteboard':'calendar';document.body.dataset.view=openingView;
 for(const name of ['calendar','whiteboard']){get('view-'+name).hidden=name!==openingView;get('tab-'+name).setAttribute('aria-selected',String(name===openingView));}

 let setup=false,connected=false;
 const meetingSync=new MeetingSync({send:op=>{if(user?.id!==op.by)throw Error('账号已切换，请重新操作');return request('/api/meetings/'+op.date,{method:op.clear?'DELETE':'PUT',keepalive:true});},changed:()=>publishState(),saved:value=>updateState(value)});

 async function request(route,options={}){
  const method=options.method||'GET',headers={...options.headers};if(method!=='GET'&&csrf)headers['X-CSRF-Token']=csrf;
  let body=options.body;if(body&&!(body instanceof Blob)&&!(body instanceof ArrayBuffer)){headers['Content-Type']='application/json';body=JSON.stringify(body);}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),60000);let response;try{response=await fetch(route,{...options,method,headers,body,signal:controller.signal,credentials:'same-origin'});}finally{clearTimeout(timeout);}
  if(response.status===304&&options.allowNotModified)return response;
  if(!response.ok){let data;try{data=await response.json();}catch{}const error=Object.assign(Error(data?.error||'连接失败，请重试'),{status:response.status,data});if(response.status===401&&started){get('background-audio')?.pause();get('excalidraw-frame').contentWindow?.postMessage({source:'our-days-cloud',type:'session-changed'},location.origin);document.body.dataset.auth='locked';auth.hidden=false;get('auth-form').hidden=false;get('auth-retry').hidden=true;setup=false;get('auth-title').textContent='请重新登录';get('setup-fields').hidden=true;get('login-fields').hidden=false;get('auth-submit').textContent='登录';for(const input of get('login-fields').querySelectorAll('input,select'))input.disabled=false;for(const input of get('setup-fields').querySelectorAll('input'))input.disabled=true;}throw error;}
  if(options.raw)return response;return response.json();
 }
 function updateState(value){if(value.meetings&&value.meetings!==shared?.meetings)meetingSync.accept(value.meetings);publishState(value);}
 function publishState(value=shared){
  if(!value)return;
  value={...value,meetings:meetingSync.items,meetingSync:meetingSync.status};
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
  const version=meetingSync.version,token=csrf,headers=stateTag?{'If-None-Match':stateTag}:{};
  return refreshing=request('/api/state',{raw:true,allowNotModified:true,headers}).then(async response=>{
   if(response.status===304)return;
   const value=await response.json();
   if(version!==meetingSync.version||token!==csrf)return;
   updateState(value);stateTag=response.headers.get('ETag')||'';
  }).finally(()=>{refreshing=null;});
 }
 function prefetchBoard(){
  if(!boardPrefetch||boardPrefetch.token!==csrf){
   const pending={token:csrf,promise:request('/api/board').then(board=>{
    const files=loadFiles(board.files);files.catch(()=>{});return {board,files};
   })};
   boardPrefetch=pending;
   pending.promise.catch(()=>{if(boardPrefetch===pending)boardPrefetch=null;});
  }
 }
 function openBoard(){
  const pending=boardPrefetch;boardPrefetch=null;
  if(pending?.token===csrf)return pending.promise;
  return request('/api/board').then(board=>({board,files:loadFiles(board.files)}));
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
 async function loadFiles(files){
  const entries=Object.entries(files),result=new Array(entries.length);
  let next=0,failed=false;
  async function downloadImages(){
   while(!failed&&next<entries.length){
    const index=next++,[id,file]=entries[index];
    try{result[index]={id,mimeType:file.mimeType,created:file.created,dataURL:await imageURL(file.assetId)};}catch(error){failed=true;throw error;}
   }
  }
  await Promise.all(Array.from({length:Math.min(3,entries.length)},downloadImages));
  return result;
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
  meeting(date,clear){return meetingSync.change(date,clear,user.id);},
  retryMeetings(){return meetingSync.retry();},
  async setMood(date,mood){
   const session=csrf;
   const result=await request('/api/moods/'+date,mood===null?{method:'DELETE'}:{method:'PUT',body:{mood}});
   if(session===csrf)publishState({...shared,...result});
  },
  async setMusic(track){const asset=await upload(track.blob,track.name),music=await request('/api/music',{method:'PUT',body:{assetId:asset.assetId,name:track.name}});shared.music=music;updateState({...shared});return music;},
  async acquire(){return request('/api/board/lease',{method:'POST',body:{clientId}});},
  async renew(token){return request('/api/board/lease',{method:'POST',body:{clientId},headers:{'X-Edit-Lease':token}});},
  async release(token){return request('/api/board/lease',{method:'DELETE',headers:{'X-Edit-Lease':token}});},
  async saveBoard(value,token){return request('/api/board',{method:'PUT',body:value,headers:{'X-Edit-Lease':token}});},
  migratePackage
 };
 function accountUI(){
  const button=$new('button',{id:'account-toggle',type:'button','aria-label':'账号与备份','aria-controls':'account-panel','aria-expanded':'false'});button.textContent=user.name;get('music-player').before(button);
  const panel=$new('section',{id:'account-panel',popover:'auto','aria-label':'账号与备份'});
  panel.innerHTML='<strong id="account-name"></strong><button id="migration-local" type="button">迁移此浏览器的旧数据</button><button id="migration-import" type="button">导入备份到空白空间</button><input id="migration-file" type="file" accept="application/json,.json" hidden><button id="server-backup" type="button">创建服务器备份</button><details><summary>修改密码</summary><form id="password-form"><input id="password-current" type="password" placeholder="原密码" aria-label="原密码" autocomplete="current-password"><input id="password-next" type="password" placeholder="新密码，至少6位" aria-label="新密码" autocomplete="new-password" minlength="6" maxlength="128" required><button type="submit">保存新密码</button></form></details><button id="account-logout" type="button">退出登录</button><p id="account-feedback" role="status"></p>';
  document.body.append(panel);get('account-name').textContent=user.name;
  button.onclick=()=>{if(panel.matches(':popover-open'))panel.hidePopover();else{panel.showPopover();const r=button.getBoundingClientRect();panel.style.left=Math.max(12,Math.min(r.right-panel.offsetWidth,innerWidth-panel.offsetWidth-12))+'px';panel.style.top=r.bottom+10+'px';}};
  panel.addEventListener('toggle',event=>button.setAttribute('aria-expanded',String(event.newState==='open')));
  window.addEventListener('resize',()=>{if(panel.matches(':popover-open'))panel.hidePopover();});
  async function action(fn,message){get('account-feedback').textContent='处理中…';for(const button of panel.querySelectorAll('button'))button.disabled=true;try{await fn();get('account-feedback').textContent=message;}catch(error){get('account-feedback').textContent=error.message;}finally{for(const button of panel.querySelectorAll('button'))button.disabled=false;updateState(shared);}}
  get('migration-local').onclick=()=>action(async()=>{const value=await localPackage();download(value,'迁移前备份-'+Date.now()+'.json');await migratePackage(value);},'迁移完成，原数据已保留');
  get('server-backup').onclick=()=>action(()=>request('/api/backup',{method:'POST'}),'服务器备份已创建');
  get('migration-import').onclick=()=>{get('migration-file').value='';get('migration-file').click();};
  get('migration-file').onchange=()=>{const file=get('migration-file').files[0];if(file)action(async()=>{if(file.size>250*1024*1024)throw Error('备份文件过大');await migratePackage(JSON.parse(await file.text()));},'导入完成');};
  get('password-form').onsubmit=event=>{event.preventDefault();action(async()=>{const value=await request('/api/password',{method:'POST',body:{current:get('password-current').value,next:get('password-next').value}});csrf=value.csrf;get('password-form').reset();get('excalidraw-frame').contentWindow?.postMessage({source:'our-days-cloud',type:'session-changed'},location.origin);},'密码已更新，其他登录已退出');};
  get('account-logout').onclick=()=>action(async()=>{if(!await finishEditor())throw Error('白板还未同步，请先保存或导出草稿');await request('/api/logout',{method:'POST'});location.reload();},'');
 }
 function finishEditor(){const frame=get('excalidraw-frame');if(!frame.hasAttribute('src'))return Promise.resolve(true);return new Promise(resolve=>{const id=crypto.randomUUID(),timeout=setTimeout(()=>{window.removeEventListener('message',handler);resolve(false);},15000);function handler(event){if(event.origin===location.origin&&event.source===frame.contentWindow&&event.data?.source==='our-days-editor'&&event.data.type==='finished'&&event.data.id===id){clearTimeout(timeout);window.removeEventListener('message',handler);resolve(event.data.ok);}}window.addEventListener('message',handler);frame.contentWindow.postMessage({source:'our-days-cloud',type:'finish',id},location.origin);});}
 async function start(initialState){
  const wasStarted=started;
  stateTag='';
  updateState(initialState??await request('/api/state'));
  if(!started){
   started=true;accountUI();updateState(shared);
   const scripts=['calendar-rules.js','moods.js','calendar.js','editor-bridge.js','music.js'];
   appReady=Promise.all(scripts.map(file=>new Promise((resolve,reject)=>{
    const script=$new('script');
    // Download together and run in insertion order.
    script.async=false;
    script.src=file+'?v='+(document.querySelector('meta[name=app-version]')?.content||'current');
    script.onload=resolve;script.onerror=()=>reject(Error('页面加载失败，请刷新'));
    document.head.append(script);
   })));
  }
  await appReady;
  document.body.dataset.auth='ready';auth.hidden=true;main.inert=false;main.removeAttribute('aria-busy');get('entry-login')?.remove();window.dispatchEvent(new Event('session-ready'));
  get('account-toggle').textContent=user.name;get('account-name').textContent=user.name;if(wasStarted)get('excalidraw-frame').contentWindow?.postMessage({source:'our-days-cloud',type:'session-changed'},location.origin);
  events?.close();if(shared.realtime!==false){events=new EventSource('/api/events');events.addEventListener('update',event=>{try{const data=JSON.parse(event.data);if(data.kind==='board')window.dispatchEvent(new Event('cloud-board-refresh'));if(data.kind!=='ping'&&data.kind!=='objects'&&!document.hidden)refresh().catch(()=>{});}catch{}});}
  if(shared.canMigrate&&hasLocalData()){get('account-feedback').textContent='此浏览器有旧数据，可迁移到共享空间';get('account-toggle').click();}
 }
 async function connect(){
  auth.hidden=true;document.body.dataset.auth='checking';main.inert=false;main.setAttribute('aria-busy','true');
  get('auth-form').hidden=true;get('auth-retry').hidden=true;get('auth-title').textContent='正在恢复登录…';
  const session=await request('/api/session?initial=1');connected=true;setup=!session.configured;user=session.user;csrf=session.csrf;
  get('auth-title').textContent=setup?'创建两人账号':'登录';get('auth-description').textContent=setup?'仅首次设置。密码至少6位。':'';
  get('setup-fields').hidden=!setup;get('login-fields').hidden=setup;get('setup-token-label').hidden=!session.setupTokenRequired;get('auth-submit').textContent=setup?'创建并进入':'登录';
  for(const input of get('login-fields').querySelectorAll('input,select'))input.disabled=setup;
  for(const input of get('setup-fields').querySelectorAll('input'))input.disabled=!setup;
  get('setup-token').disabled=!setup||!session.setupTokenRequired;
  get('auth-form').hidden=!!user||(setup&&session.setupAllowed===false);if(setup&&session.setupAllowed===false){get('auth-title').textContent='等待账号初始化';get('auth-description').textContent='请先在运行网站的电脑上创建两人账号，再刷新此页登录。';}if(user)await start(session.initialState);else{auth.hidden=true;document.body.dataset.auth='guest';main.removeAttribute('aria-busy');get('board-save-status').textContent='登录后查看白板';if(!get('entry-login')){const login=$new('button',{id:'entry-login',type:'button'});login.textContent=setup?'创建账号':'登录';login.onclick=()=>{auth.hidden=false;document.body.dataset.auth='locked';};get('music-player').before(login);}}

 }
 get('auth-form').onsubmit=async event=>{
  event.preventDefault();get('auth-error').textContent='';get('auth-submit').disabled=true;
  try{if(!connected){await connect();return;}const value=setup?await request('/api/setup?initial=1',{method:'POST',headers:{'X-Setup-Token':get('setup-token').value},body:{me:{name:get('setup-me-name').value,password:get('setup-me-password').value},partner:{name:get('setup-partner-name').value,password:get('setup-partner-password').value}}}):await request('/api/login?initial=1',{method:'POST',body:{name:get('login-name').value.trim(),password:get('login-password').value}});user=value.user;csrf=value.csrf;get('auth-form').reset();await start(value.initialState);}catch(error){get('auth-error').textContent=error.message;}finally{get('auth-submit').disabled=false;}
 };
 setInterval(()=>{if(!document.hidden&&user&&document.body.dataset.auth==='ready')refresh().catch(()=>{});},15000);
 window.addEventListener('beforeunload',event=>{if(meetingSync.pending.size){event.preventDefault();event.returnValue='';}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&user)refresh().catch(()=>{});});
 function connectionError(error){auth.hidden=false;document.body.dataset.auth='locked';get('auth-title').textContent='连接失败';get('auth-description').textContent=error.message;get('auth-form').hidden=true;get('auth-retry').hidden=false;}
 get('auth-retry').onclick=()=>connect().catch(connectionError);
 connect().catch(connectionError);
})();
