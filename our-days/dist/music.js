'use strict';
(()=>{
 const get=id=>document.getElementById(id),audio=get('background-audio'),toggle=get('music-toggle'),settingsButton=get('music-settings'),panel=get('music-panel'),fileInput=get('music-file'),choose=get('music-choose'),feedback=get('music-feedback');
 const KEY='our-days.music-settings.v1';
 let preferences={volume:.3,autoplay:true};
 try{const saved=JSON.parse(localStorage.getItem(KEY)||'{}');if(Number.isFinite(saved.volume))preferences.volume=Math.max(0,Math.min(1,saved.volume));if(typeof saved.autoplay==='boolean')preferences.autoplay=saved.autoplay;}catch{}
 let objectURL='',trackName='',currentAssetId='',uploading=false,needsGesture=false,request=0,loading=true;
 let playlist=[],trackIndex=0;
 audio.volume=preferences.volume;
 get('music-volume').value=Math.round(preferences.volume*100);get('music-volume-value').value=Math.round(preferences.volume*100)+'%';get('music-autoplay').checked=preferences.autoplay;
 function savePreferences(){try{localStorage.setItem(KEY,JSON.stringify(preferences));}catch{feedback.textContent='设置未保存';}}
 async function storeTrack(track){uploading=true;choose.disabled=true;try{const saved=await Cloud.setMusic(track);currentAssetId=saved.assetId;}finally{uploading=false;render();}}
 function render(){
  toggle.disabled=loading;choose.disabled=loading||uploading;choose.hidden=playlist.length>0;
  const playing=!!objectURL&&!audio.paused;
  toggle.dataset.playing=String(playing);toggle.setAttribute('aria-label',!objectURL?'选择音乐':playing?'暂停音乐':'播放音乐');toggle.title=toggle.getAttribute('aria-label');
  get('music-name').textContent=trackName||'未选择音乐';get('music-name').title=trackName;
  settingsButton.title=trackName?'音乐 · '+trackName:'音乐';
 }
 function positionPanel(){const r=settingsButton.getBoundingClientRect(),p=panel.getBoundingClientRect();panel.style.left=Math.max(12,Math.min(r.right-p.width,innerWidth-p.width-12))+'px';panel.style.top=r.bottom+10+'px';}
 function openPanel(){if(!panel.matches(':popover-open'))panel.showPopover();positionPanel();}
 panel.addEventListener('toggle',e=>{settingsButton.setAttribute('aria-expanded',String(e.newState==='open'));});
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){panel.hidePopover();settingsButton.focus();}});
 settingsButton.addEventListener('click',()=>{if(panel.matches(':popover-open'))panel.hidePopover();else openPanel();});
 window.addEventListener('resize',()=>{if(panel.matches(':popover-open'))positionPanel();});
 async function playMusic(){
  if(!objectURL)return;
  const attempt=++request;
  try{await audio.play();if(attempt===request){needsGesture=false;feedback.textContent='';}}
  catch(error){if(attempt!==request)return;if(error.name==='NotAllowedError'){needsGesture=true;feedback.textContent='点播放开始';}else if(error.name!=='AbortError')feedback.textContent='无法播放，请换一首音乐';}
  render();
 }
 function scheduleAutoplay(){
  const scheduled=request;
  const play=()=>{if(scheduled===request&&preferences.autoplay&&document.body.dataset.auth==='ready')playMusic();};
  if('requestIdleCallback' in window)window.requestIdleCallback(play,{timeout:1000});else setTimeout(play,250);
 }
 function useTrack(track){
  ++request;needsGesture=false;audio.pause();const previous=objectURL;
  objectURL=track.blob?URL.createObjectURL(track.blob):track.url||'/api/assets/'+track.assetId;currentAssetId=track.assetId||'';trackName=track.name;audio.loop=playlist.length<2;audio.preload=track.blob?'metadata':'none';audio.src=objectURL;if(track.blob)audio.load();if(previous.startsWith('blob:'))URL.revokeObjectURL(previous);render();
 }
 toggle.addEventListener('click',()=>{if(!objectURL){openPanel();return;}if(audio.paused)playMusic();else{++request;needsGesture=false;audio.pause();}});
 choose.addEventListener('click',()=>{fileInput.value='';fileInput.click();});
 fileInput.addEventListener('change',()=>{
  const file=fileInput.files[0];if(!file)return;
  if(!(file.type.startsWith('audio/')||/\.(mp3|m4a|aac|ogg|oga|wav|flac|opus|webm)$/i.test(file.name))){feedback.textContent='请选择音频文件';return;}
  const track={name:file.name.replace(/\.[^.]+$/,''),blob:file};feedback.textContent='';
  useTrack(track);const source=objectURL;
  audio.addEventListener('loadedmetadata',async()=>{if(objectURL!==source)return;try{await storeTrack(track);}catch{feedback.textContent='音乐未同步，当前页面仍可播放';}},{once:true});
  playMusic();
 });
 get('music-volume').addEventListener('input',e=>{preferences.volume=Number(e.target.value)/100;audio.volume=preferences.volume;get('music-volume-value').value=e.target.value+'%';savePreferences();});
 get('music-autoplay').addEventListener('change',e=>{preferences.autoplay=e.target.checked;if(!preferences.autoplay)needsGesture=false;savePreferences();});
 for(const event of ['play','pause','ended','emptied'])audio.addEventListener(event,render);
 audio.addEventListener('ended',()=>{
  if(playlist.length<2)return;
  trackIndex=(trackIndex+1)%playlist.length;
  useTrack(playlist[trackIndex]);playMusic();
 });
 audio.addEventListener('error',()=>{needsGesture=false;feedback.textContent='无法播放，请换一首音乐';render();});
 function retryAutoplay(e){if(needsGesture&&preferences.autoplay&&e.isTrusted&&!e.target.closest('#music-player,#music-panel')&&!(e.target instanceof HTMLInputElement)){needsGesture=false;playMusic();}}
 document.addEventListener('click',retryAutoplay,{capture:true});document.addEventListener('keydown',retryAutoplay,{capture:true});
 window.addEventListener('cloud-state',event=>{const track=event.detail.music;if(!loading&&!playlist.length&&!uploading&&track?.assetId&&track.assetId!==currentAssetId){const playing=!audio.paused;useTrack(track);if(playing)playMusic();}});
 render();
 async function start(){
  try{playlist=(await Cloud.request('/api/background-music')).filter(track=>audio.canPlayType(track.mime));}
  catch{feedback.textContent='服务器音乐列表读取失败';}
  loading=false;
  const track=playlist[0]||Cloud.state.music;
  if(track){useTrack(track);if(preferences.autoplay)scheduleAutoplay();}
  render();
 }
 start();
})();
