'use strict';
(()=>{
const frame=document.getElementById('excalidraw-frame');
const send=type=>{if(frame.hasAttribute('src'))frame.contentWindow?.postMessage({source:'our-days-cloud',type},location.origin);};
window.addEventListener('cloud-board-refresh',()=>send('refresh'));
let boardRevision=window.Cloud.state.boardRevision;
window.addEventListener('cloud-state',e=>{
 const revision=e.detail.boardRevision;
 if(revision!==boardRevision){boardRevision=revision;send('state');}
});
window.addEventListener('view-change',e=>{
 if(e.detail!=='whiteboard')send('finish');
 else if(document.body.dataset.view!=='whiteboard')send('enter');
});
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.source!=='our-days-editor')return;
 if(event.data.type==='text'&&typeof event.data.value==='string')window.dispatchEvent(new CustomEvent('whiteboard-text',{detail:{text:event.data.value}}));
 if(event.data.type==='status'&&typeof event.data.value==='string')document.getElementById('board-save-status').textContent=event.data.value;
});
})();
