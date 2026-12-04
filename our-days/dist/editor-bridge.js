'use strict';
(()=>{
const frame=document.getElementById('excalidraw-frame');
const send=(type,extra={})=>frame.contentWindow?.postMessage({source:'our-days-cloud',type,...extra},location.origin);
window.addEventListener('cloud-board-refresh',()=>send('refresh'));
window.addEventListener('cloud-state',e=>send('state',{state:e.detail}));
window.addEventListener('view-change',e=>{if(e.detail!=='whiteboard')send('finish');});
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.source!=='our-days-editor')return;
 if(event.data.type==='text'&&typeof event.data.value==='string')window.dispatchEvent(new CustomEvent('whiteboard-text',{detail:{text:event.data.value}}));
 if(event.data.type==='status'&&typeof event.data.value==='string'){const status=document.getElementById('board-save-status');status.textContent=event.data.value;status.title=event.data.value;}
});
})();
