'use strict';
(()=>{
 const names=['calendar','whiteboard'];
 function show(name){
  if(!names.includes(name))name='calendar';
  const pop=document.getElementById('date-popover');if(pop.matches(':popover-open'))pop.hidePopover();
  for(const view of names){const active=view===name,tab=document.getElementById('tab-'+view);tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;document.getElementById('view-'+view).hidden=!active;}
  window.dispatchEvent(new CustomEvent('view-change',{detail:name}));
  document.body.dataset.view=name;document.title=name==='calendar'?'日历':'白板';
  if(name==='whiteboard'&&window.Cloud?.user&&document.body.dataset.auth==='ready'){
   const frame=document.getElementById('excalidraw-frame');
   if(!frame.hasAttribute('src')){
    // The editor fetches its initial board through Cloud in this document.
    const preload=document.createElement('link');
    preload.rel='preload';preload.as='fetch';preload.crossOrigin='anonymous';preload.href='/api/board';
    document.head.append(preload);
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
