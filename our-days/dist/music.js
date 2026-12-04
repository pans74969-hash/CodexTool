'use strict';
(()=>{
 const get=id=>document.getElementById(id),audio=get('background-audio'),toggle=get('music-toggle'),settingsButton=get('music-settings'),panel=get('music-panel'),feedback=get('music-feedback');
 const KEY='our-days.music-settings.v1';
 let preferences={volume:.3,autoplay:true};
 try{const saved=JSON.parse(localStorage.getItem(KEY)||'{}');if(Number.isFinite(saved.volume))preferences.volume=Math.max(0,Math.min(1,saved.volume));if(typeof saved.autoplay==='boolean')preferences.autoplay=saved.autoplay;}catch{}
 let needsGesture=false,request=0,loading=true;
 let playlist=[],trackIndex=0;
 audio.volume=preferences.volume;
 get('music-volume').value=Math.round(preferences.volume*100);get('music-volume-value').value=Math.round(preferences.volume*100)+'%';get('music-autoplay').checked=preferences.autoplay;
 function savePreferences(){try{localStorage.setItem(KEY,JSON.stringify(preferences));}catch{feedback.textContent='设置未保存';}}
 function render(){
  const trackName=playlist[trackIndex]?.name||'';
  toggle.disabled=loading||!playlist.length;
  const playing=playlist.length>0&&!audio.paused;
  toggle.dataset.playing=String(playing);toggle.setAttribute('aria-label',playing?'暂停音乐':'播放音乐');toggle.title=toggle.getAttribute('aria-label');
  get('music-name').textContent=trackName||(loading?'正在加载音乐':'暂无音乐');get('music-name').title=trackName;
  settingsButton.title=trackName?'音乐 · '+trackName:'音乐';
 }
 function positionPanel(){const r=settingsButton.getBoundingClientRect(),p=panel.getBoundingClientRect();panel.style.left=Math.max(12,Math.min(r.right-p.width,innerWidth-p.width-12))+'px';panel.style.top=r.bottom+10+'px';}
 function openPanel(){if(!panel.matches(':popover-open'))panel.showPopover();positionPanel();}
 panel.addEventListener('toggle',e=>{settingsButton.setAttribute('aria-expanded',String(e.newState==='open'));});
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){panel.hidePopover();settingsButton.focus();}});
 settingsButton.addEventListener('click',()=>{if(panel.matches(':popover-open'))panel.hidePopover();else openPanel();});
 window.addEventListener('resize',()=>{if(panel.matches(':popover-open'))positionPanel();});
 async function playMusic(){
  if(!playlist.length)return;
  const attempt=++request;
  try{await audio.play();if(attempt===request){needsGesture=false;feedback.textContent='';}}
  catch(error){if(attempt!==request)return;if(error.name==='NotAllowedError'){needsGesture=true;feedback.textContent='点播放开始';}else if(error.name!=='AbortError')feedback.textContent='暂时无法播放音乐';}
  render();
 }
 function scheduleAutoplay(){
  const scheduled=request;
  const play=()=>{if(scheduled===request&&preferences.autoplay&&document.body.dataset.auth==='ready')playMusic();};
  if('requestIdleCallback' in window)window.requestIdleCallback(play,{timeout:1000});else setTimeout(play,250);
 }
 function useTrack(track){
  ++request;needsGesture=false;audio.pause();audio.loop=playlist.length===1;audio.src=track.url;render();
 }
 toggle.addEventListener('click',()=>{if(audio.paused)playMusic();else{++request;needsGesture=false;audio.pause();}});
 get('music-volume').addEventListener('input',e=>{preferences.volume=Number(e.target.value)/100;audio.volume=preferences.volume;get('music-volume-value').value=e.target.value+'%';savePreferences();});
 get('music-autoplay').addEventListener('change',e=>{preferences.autoplay=e.target.checked;if(!preferences.autoplay)needsGesture=false;savePreferences();});
 for(const event of ['play','pause','ended','emptied'])audio.addEventListener(event,render);
 audio.addEventListener('ended',()=>{
  if(playlist.length<2)return;
  trackIndex=(trackIndex+1)%playlist.length;
  useTrack(playlist[trackIndex]);playMusic();
 });
 audio.addEventListener('error',()=>{needsGesture=false;feedback.textContent='暂时无法播放音乐';render();});
 function retryAutoplay(e){if(needsGesture&&preferences.autoplay&&e.isTrusted&&!e.target.closest('#music-player,#music-panel')&&!(e.target instanceof HTMLInputElement)){needsGesture=false;playMusic();}}
 document.addEventListener('click',retryAutoplay,{capture:true});document.addEventListener('keydown',retryAutoplay,{capture:true});
 render();
 async function start(){
  try{playlist=(await Cloud.request('/api/background-music')).filter(track=>audio.canPlayType(track.mime));}
  catch{feedback.textContent='服务器音乐列表读取失败';}
  loading=false;
  const track=playlist[0];
  if(track){useTrack(track);if(preferences.autoplay)scheduleAutoplay();}
  render();
 }
 if(document.body.dataset.auth==='ready')start();
 else window.addEventListener('session-ready',start,{once:true});
})();
