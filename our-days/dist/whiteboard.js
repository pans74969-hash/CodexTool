'use strict';
(()=>{
const KEY='our-days.whiteboard.v1',W=1400,H=900;
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const viewport=q('#board-viewport'),world=q('#board-world'),ink=q('#board-ink'),items=q('#board-items');
let objects=[],selected='',mode='select',zoom=1,editing='',undo=[],redo=[],gesture=null,saveTimer,readError=false;
const clone=()=>structuredClone(objects),status=t=>q('#board-save-status').textContent=t;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function validate(data){
 if(!data||data.version!==1||!Array.isArray(data.objects)||data.objects.length>3000)throw Error('格式错误');
 const ids=new Set();for(const o of data.objects){
  if(!o||typeof o.id!=='string'||ids.has(o.id)||!['text','heading','stroke'].includes(o.type)||!/^#[0-9a-f]{6}$/i.test(o.color)||!Number.isFinite(o.x)||!Number.isFinite(o.y)||o.x<0||o.y<0||o.x>W||o.y>H)throw Error('内容错误');ids.add(o.id);
  if(o.type==='stroke'){if(!Array.isArray(o.points)||o.points.length>15000||!o.points.length||o.points.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n))))throw Error('笔画错误');}
  else if(typeof o.text!=='string'||o.text.length>10000||!Number.isFinite(o.w)||o.w<80||o.w>W)throw Error('文字错误');
 }return data.objects;
}
try{
 const raw=localStorage.getItem(KEY);
 if(raw)objects=validate(JSON.parse(raw));
 else{const old=JSON.parse(localStorage.getItem('our-days.rules.v1')||'{}');if(typeof old.text==='string')objects=old.text.split('\n').filter(t=>t.trim()).map((text,i)=>({id:crypto.randomUUID(),type:'text',text,x:60+(i%3)*420,y:Math.min(800,60+Math.floor(i/3)*65),w:380,color:'#536a54'}));}
}catch{readError=true;status('读取失败，未覆盖原数据');}
function emit(){window.dispatchEvent(new CustomEvent('whiteboard-text',{detail:{text:objects.filter(o=>o.type==='text').map(o=>o.text).join('\n')}}));}
function save(){clearTimeout(saveTimer);if(readError){status('读取失败，无法保存');return;}try{localStorage.setItem(KEY,JSON.stringify({version:1,objects}));status('已保存');}catch{status('保存失败，请保留页面');}}
function checkpoint(before){if(JSON.stringify(before)===JSON.stringify(objects))return;undo.push(before);if(undo.length>60)undo.shift();redo=[];status('未保存');saveTimer=setTimeout(save,300);emit();controls();}
function controls(){q('#board-undo').disabled=!undo.length;q('#board-redo').disabled=!redo.length;q('#board-delete').disabled=!selected;all('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));world.dataset.mode=mode;q('#board-empty').hidden=objects.length>0;}
function pathData(o){return o.points.map((p,i)=>(i?'L':'M')+(p[0]+o.x)+' '+(p[1]+o.y)).join(' ');}
function draw(){
 ink.replaceChildren();items.replaceChildren();
 for(const o of objects){
  if(o.type==='stroke'){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',pathData(o));path.setAttribute('stroke',o.color);path.setAttribute('fill','none');path.setAttribute('stroke-width',o.id===selected?'4':'2.5');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');path.dataset.id=o.id;path.classList.add('board-stroke');ink.append(path);continue;}
  const node=document.createElement('div');node.className='board-object '+o.type+(o.id===selected?' selected':'');node.dataset.id=o.id;node.style.left=o.x+'px';node.style.top=o.y+'px';node.style.width=o.w+'px';node.style.color=o.color;node.tabIndex=0;node.setAttribute('aria-label',(o.type==='heading'?'标题：':'文字：')+(o.text||'空白'));node.setAttribute('role','group');
  const content=document.createElement('div');content.className='board-content';content.textContent=o.text;node.append(content);
  const handle=document.createElement('span');handle.className='resize-handle';handle.title='拖动调整宽度';handle.dataset.resize='true';node.append(handle);items.append(node);
 }
 controls();
}
function select(id){selected=id;all('.board-object').forEach(n=>n.classList.toggle('selected',n.dataset.id===id));all('.board-stroke').forEach(n=>n.setAttribute('stroke-width',n.dataset.id===id?'4':'2.5'));const o=objects.find(o=>o.id===id);if(o)q('#board-color').value=o.color;controls();}
function point(e){const r=world.getBoundingClientRect();return {x:clamp((e.clientX-r.left)/zoom,0,W),y:clamp((e.clientY-r.top)/zoom,0,H)};}
function setMode(m){finishEdit();mode=m;select('');controls();}
function edit(id){const o=objects.find(o=>o.id===id);if(!o||o.type==='stroke')return;finishEdit();mode='select';select(id);editing=id;const before=clone(),node=items.querySelector('[data-id="'+id+'"] .board-content');node.contentEditable='plaintext-only';node.setAttribute('role','textbox');node.setAttribute('aria-label',o.type==='heading'?'编辑标题':'编辑文字');node.classList.add('editing');node.focus();
 const range=document.createRange();range.selectNodeContents(node);range.collapse(false);getSelection().removeAllRanges();getSelection().addRange(range);
 node.onblur=()=>{if(editing!==id)return;editing='';o.text=node.innerText.slice(0,10000);node.contentEditable='false';node.classList.remove('editing');checkpoint(before);draw();};
 node.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();node.blur();viewport.focus();}e.stopPropagation();};
}
function finishEdit(){if(editing){const node=items.querySelector('.editing');node?.blur();}}
function add(type,pos){finishEdit();const before=clone();const r={x:(viewport.scrollLeft+40)/zoom,y:(viewport.scrollTop+50)/zoom};const o={id:crypto.randomUUID(),type,text:'',x:clamp(pos?.x??r.x,0,W-280),y:clamp(pos?.y??r.y,0,H-60),w:type==='heading'?280:340,color:q('#board-color').value};objects.push(o);selected=o.id;draw();checkpoint(before);edit(o.id);}
function bounds(o){if(o.type==='stroke'){const xs=o.points.map(p=>p[0]),ys=o.points.map(p=>p[1]);return {w:Math.max(...xs),h:Math.max(...ys)};}return {w:o.w,h:items.querySelector('[data-id="'+o.id+'"]')?.offsetHeight||55};}
function eraseAt(p){objects=objects.filter(o=>{if(o.type==='stroke')return !o.points.some(t=>Math.hypot(t[0]+o.x-p.x,t[1]+o.y-p.y)<13);const b=bounds(o);return !(p.x>=o.x&&p.x<=o.x+b.w&&p.y>=o.y&&p.y<=o.y+b.h);});draw();}
world.addEventListener('pointerdown',e=>{
 if(e.button!==0||editing)return;const p=point(e),id=e.target.closest('[data-id]')?.dataset.id;
 if(mode==='select'&&!id){select('');return;}
 e.preventDefault();world.setPointerCapture(e.pointerId);const before=clone();
 if(mode==='pen'){const o={id:crypto.randomUUID(),type:'stroke',x:0,y:0,points:[[p.x,p.y],[p.x+.05,p.y+.05]],color:q('#board-color').value};objects.push(o);selected=o.id;gesture={kind:'pen',o,before};draw();}
 else if(mode==='eraser'){gesture={kind:'eraser',before};eraseAt(p);}
 else{select(id);const o=objects.find(o=>o.id===id);gesture={kind:e.target.dataset.resize?'resize':'move',before,o,start:p,x:o.x,y:o.y,w:o.w};}
});
world.addEventListener('pointermove',e=>{
 if(!gesture)return;const p=point(e),g=gesture;
 if(g.kind==='pen'){if(g.o.points.length<15000){const last=g.o.points.at(-1);if(Math.hypot(p.x-last[0],p.y-last[1])>1){g.o.points.push([p.x,p.y]);ink.querySelector('[data-id="'+g.o.id+'"]')?.setAttribute('d',pathData(g.o));}}}
 else if(g.kind==='eraser')eraseAt(p);
 else if(g.kind==='resize'){g.o.w=clamp(g.w+p.x-g.start.x,100,W-g.o.x);items.querySelector('[data-id="'+g.o.id+'"]')?.style.setProperty('width',g.o.w+'px');}
 else{const b=bounds(g.o);g.o.x=clamp(g.x+p.x-g.start.x,0,Math.max(0,W-b.w));g.o.y=clamp(g.y+p.y-g.start.y,0,Math.max(0,H-b.h));if(g.o.type==='stroke')ink.querySelector('[data-id="'+g.o.id+'"]')?.setAttribute('d',pathData(g.o));else{const n=items.querySelector('[data-id="'+g.o.id+'"]');n.style.left=g.o.x+'px';n.style.top=g.o.y+'px';}}
});
function endGesture(e){if(!gesture)return;const before=gesture.before;if(gesture.kind==='pen'){const o=gesture.o,minX=Math.min(...o.points.map(p=>p[0])),minY=Math.min(...o.points.map(p=>p[1]));o.x=minX;o.y=minY;o.points=o.points.map(p=>[p[0]-minX,p[1]-minY]);}gesture=null;if(world.hasPointerCapture(e.pointerId))world.releasePointerCapture(e.pointerId);checkpoint(before);draw();}
world.addEventListener('pointerup',endGesture);world.addEventListener('pointercancel',endGesture);
world.addEventListener('dblclick',e=>{if(mode!=='select')return;const id=e.target.closest('[data-id]')?.dataset.id;if(id)edit(id);else add('text',point(e));});
all('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));all('[data-add-board]').forEach(b=>b.onclick=()=>add(b.dataset.addBoard));
q('#board-color').oninput=()=>{const o=objects.find(o=>o.id===selected);if(o){finishEdit();const before=clone();o.color=q('#board-color').value;draw();checkpoint(before);}};
function remove(){finishEdit();if(!selected)return;const before=clone();objects=objects.filter(o=>o.id!==selected);selected='';draw();checkpoint(before);}
q('#board-delete').onclick=remove;
function history(back){finishEdit();const stack=back?undo:redo,other=back?redo:undo;if(!stack.length)return;other.push(clone());objects=stack.pop();selected='';draw();emit();save();}
q('#board-undo').onclick=()=>history(true);q('#board-redo').onclick=()=>history(false);
viewport.onkeydown=e=>{if(editing||e.target.matches('input,textarea,[contenteditable=true],[contenteditable=plaintext-only]'))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();history(!e.shiftKey);return;}if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();return;}if(e.key==='Escape'){select('');return;}const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],o=objects.find(o=>o.id===selected);if(delta&&o){e.preventDefault();const before=clone(),b=bounds(o),step=e.shiftKey?10:1;o.x=clamp(o.x+delta[0]*step,0,Math.max(0,W-b.w));o.y=clamp(o.y+delta[1]*step,0,Math.max(0,H-b.h));draw();checkpoint(before);}};
function setZoom(z){finishEdit();zoom=clamp(z,.3,1.5);world.style.transform='scale('+zoom+')';q('#board-space').style.width=W*zoom+'px';q('#board-space').style.height=H*zoom+'px';q('#board-zoom-label').textContent=Math.round(zoom*100)+'%';}
q('#board-zoom-in').onclick=()=>setZoom(zoom+.1);q('#board-zoom-out').onclick=()=>setZoom(zoom-.1);q('#board-fit').onclick=()=>setZoom(viewport.clientWidth/W);
window.addEventListener('pagehide',()=>{finishEdit();if(saveTimer)save();});
window.addEventListener('storage',e=>{if(e.key!==KEY)return;if(editing||gesture||q('#board-save-status').textContent==='未保存'){status('另一页面有修改，当前内容尚未同步');return;}try{objects=e.newValue?validate(JSON.parse(e.newValue)):[];selected='';undo=[];redo=[];draw();emit();status('已同步');}catch{status('同步失败，保留当前内容');}});
draw();setZoom(1);if(!readError)emit();
})();
