'use strict';
(()=>{
 const names=['calendar','whiteboard'];
 const frame=document.getElementById('excalidraw-frame');
 let currentPopover=null;

 function closePopover(panel,restoreFocus=false){
  if(!currentPopover||(panel&&panel!==currentPopover.panel))return;
  const current=currentPopover;
  currentPopover=null;
  current.trigger.setAttribute('aria-expanded','false');
  current.panel.hidePopover();
  if(restoreFocus&&current.trigger.isConnected)current.trigger.focus({preventScroll:true});
 }
 function openPopover(panel,trigger,position,relatedTriggers=[]){
  closePopover();
  panel.showPopover({source:trigger});
  currentPopover={panel,trigger,position,relatedTriggers};
  trigger.setAttribute('aria-expanded','true');
  position();
 }
 function togglePopover(panel,trigger,position){
  if(currentPopover?.panel===panel){closePopover(panel,true);return;}
  openPopover(panel,trigger,position);
  panel.focus({preventScroll:true});
 }
 function dismissWithEscape(event){
  if(event.key!=='Escape'||event.isComposing||!currentPopover)return;
  event.preventDefault();
  event.stopPropagation();
  closePopover(null,true);
 }
 function dismissOutside(event){
  if(!currentPopover||event.button!==0)return;
  const path=event.composedPath();
  const {panel,trigger,relatedTriggers}=currentPopover;
  if(![panel,trigger,...relatedTriggers].some(element=>path.includes(element)))closePopover();
 }
 document.addEventListener('pointerdown',dismissOutside,true);
 document.addEventListener('click',dismissOutside,true);
 document.addEventListener('keydown',dismissWithEscape,true);
 frame.addEventListener('load',()=>{
  const editor=frame.contentDocument;
  editor?.addEventListener('pointerdown',()=>closePopover(),true);
  editor?.addEventListener('keydown',dismissWithEscape,true);
 });
 const reposition=()=>currentPopover?.position();
 window.addEventListener('resize',reposition);
 window.addEventListener('scroll',reposition,{passive:true});
 window.SitePopovers={open:openPopover,close:closePopover,toggle:togglePopover,isOpen:panel=>currentPopover?.panel===panel};
 const guide=document.getElementById('board-guide'),guideToggle=document.getElementById('board-guide-toggle');
 guideToggle.onclick=()=>togglePopover(guide,guideToggle,()=>{
  const bounds=guideToggle.getBoundingClientRect();
  guide.style.left=Math.max(12,Math.min(bounds.right-guide.offsetWidth,innerWidth-guide.offsetWidth-12))+'px';
  guide.style.top=bounds.bottom+6+'px';
 });
 document.getElementById('board-guide-close').onclick=()=>closePopover(guide,true);
 function show(name){
  if(!names.includes(name))name='calendar';
  if(document.body.dataset.view!==name)closePopover();
  for(const view of names){const active=view===name,tab=document.getElementById('tab-'+view);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;document.getElementById('view-'+view).hidden=!active;}
  window.dispatchEvent(new CustomEvent('view-change',{detail:name}));
  document.body.dataset.view=name;document.title=name==='calendar'?'日历':'白板';
  if(name==='whiteboard'&&window.Cloud?.user&&document.body.dataset.auth==='ready'){
   if(!frame.hasAttribute('src')){
    window.Cloud.prefetchBoard();
    frame.src=frame.dataset.src;
   }
  }
 }
 for(const name of names){const tab=document.getElementById('tab-'+name);tab.onclick=()=>{if(location.hash!=='#'+name){history.pushState(null,'','#'+name);}show(name);};tab.onkeydown=e=>{let next;if(e.key==='ArrowRight'||e.key==='ArrowLeft')next=names[1-names.indexOf(name)];else if(e.key==='Home')next=names[0];else if(e.key==='End')next=names[1];if(next){e.preventDefault();document.getElementById('tab-'+next).focus();document.getElementById('tab-'+next).click();}};}
 window.addEventListener('session-ready',()=>show(location.hash.slice(1)));
 window.addEventListener('popstate',()=>show(location.hash.slice(1)));
 window.addEventListener('hashchange',()=>show(location.hash.slice(1)));
 show(location.hash.slice(1));
})();
