'use strict';
const STORAGE_KEY = 'our-little-world.v1';
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const fresh = () => ({version:1, meetingDate:'', meetingPlace:'', startDate:'', moods:[], notes:[], records:[]});
let state = fresh(), filter = 'all', dateMode = 'meeting', toastTimer;
let storageProblem = false;
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const validDate = (s) => { if(typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d=new Date(s+'T12:00:00'); return !isNaN(d) && localDate(d)===s && s>='1900-01-01'; };
const dayNumber = s => {const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)/86400000;};
const dayDiff = (a,b) => dayNumber(a)-dayNumber(b);
const displayDate = s => new Date(s+'T12:00:00').toLocaleDateString('zh-CN',{month:'long',day:'numeric',year:'numeric'});
function validateData(data){
  if(!data || data.version!==1 || !Array.isArray(data.records) || data.records.length>10000) throw Error('备份格式不正确');
  for(const k of ['meetingDate','startDate']) if(typeof data[k]!=='string'||(data[k]&&!validDate(data[k]))) throw Error('日期格式不正确');
  if(typeof data.meetingPlace!=='string'||data.meetingPlace.length>100) throw Error('地点格式不正确');
  const ids=new Set();
  const records=data.records.map(r=>{
    if(!r || typeof r.id!=='string'||!r.id||ids.has(r.id)||!['plan','memory'].includes(r.type)||typeof r.title!=='string'||!r.title.trim()||r.title.length>100||typeof r.note!=='string'||r.note.length>5000||typeof r.date!=='string'||(r.date&&!validDate(r.date))||typeof r.time!=='string'||(r.time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))||(r.time&&!r.date)||typeof r.done!=='boolean'||!Number.isFinite(r.createdAt)) throw Error('记录格式不正确');
    ids.add(r.id);return {id:r.id,type:r.type,title:r.title,note:r.note,date:r.date,time:r.time,done:r.done,createdAt:r.createdAt,...(typeof r.sourceNoteId==='string'?{sourceNoteId:r.sourceNoteId}:{})};
  });
  const moods=data.moods??[];
  if(!Array.isArray(moods)||moods.length>20000)throw Error('心情记录格式不正确');
  const moodKeys=new Set();
  for(const m of moods){if(!m||!['me','partner'].includes(m.owner)||!validDate(m.date)||!['开心','平静','期待','想你','疲惫','低落','烦躁','复杂'].includes(m.value)||typeof m.note!=='string'||m.note.length>1000||moodKeys.has(m.owner+m.date))throw Error('心情记录格式不正确');moodKeys.add(m.owner+m.date);}
  const notes=data.notes??[];if(!Array.isArray(notes)||notes.length>10000)throw Error('笔记格式不正确');const noteIds=new Set();for(const n of notes){if(!n||typeof n.id!=='string'||noteIds.has(n.id)||typeof n.text!=='string'||!n.text.trim()||n.text.length>5000||!validDate(n.baseDate)||!Number.isFinite(n.createdAt))throw Error('笔记格式不正确');noteIds.add(n.id);}
  const baseline=data.noteBaseline;if(baseline&&(!validDate(baseline.meetingDate)&&baseline.meetingDate!==''))throw Error('原日期格式不正确');
  return {notes:notes.map(n=>({id:n.id,text:n.text,baseDate:n.baseDate,createdAt:n.createdAt})),...(baseline?{noteBaseline:{meetingDate:baseline.meetingDate,meetingPlace:typeof baseline.meetingPlace==='string'?baseline.meetingPlace:''}}:{}),version:1,meetingDate:data.meetingDate,meetingPlace:data.meetingPlace,startDate:data.startDate,records,moods:moods.map(m=>({owner:m.owner,date:m.date,value:m.value,note:m.note}))};
}
try{const saved=localStorage.getItem(STORAGE_KEY);if(saved)state=validateData(JSON.parse(saved));}catch(e){storageProblem=true;}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3500);}
function commit(next){
  if(storageProblem){toast('本地数据读取失败，请先导出备份后再导入恢复。');return false;}
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));state=next;render();return true;}catch(e){toast('未能保存，浏览器存储可能已满。请先导出备份。');return false;}
}
function icon(name){const el=document.createElementNS('http://www.w3.org/2000/svg','svg');const use=document.createElementNS(el.namespaceURI,'use');use.setAttribute('href','#'+name);el.append(use);return el;}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
let calendarYear=new Date().getFullYear(),calendarMonth=new Date().getMonth();
function relativeDate(date,today=localDate()){
  const diff=dayDiff(date,today),weekdays=['周日','周一','周二','周三','周四','周五','周六'];
  if(diff===0)return '今天';if(diff===1)return '明天';if(diff===2)return '后天';
  const weekday=new Date(today+'T12:00:00').getDay();const monday=dayNumber(today)-((weekday+6)%7);
  const weekOffset=Math.floor((dayNumber(date)-monday)/7),day=weekdays[new Date(date+'T12:00:00').getDay()];
  if(diff>0&&weekOffset===0)return day;if(diff>0&&weekOffset===1)return '下'+day;
  if(diff===-1)return '昨天';if(diff===-2)return '前天';
  const d=new Date(date+'T12:00:00');return (date.slice(0,4)!==today.slice(0,4)?d.getFullYear()+'年':'')+(d.getMonth()+1)+'月'+d.getDate()+'日';
}
function renderCalendar(){
  $('#calendar-month').textContent=calendarYear+'年 '+(calendarMonth+1)+'月';
  const root=$('#calendar-days');root.replaceChildren();
  const first=new Date(calendarYear,calendarMonth,1,12),offset=(first.getDay()+6)%7;
  const total=new Date(calendarYear,calendarMonth+1,0).getDate();const cells=Math.ceil((total+offset)/7)*7;
  for(let i=0;i<cells;i++){
    const d=new Date(calendarYear,calendarMonth,1-offset+i,12),date=localDate(d);
    const cell=el('div','calendar-day'+(d.getMonth()!==calendarMonth?' other':'')+(date===localDate()?' today':'')+(date===state.meetingDate?' meeting':''));
    const button=el('button','',String(d.getDate()));button.type='button';button.setAttribute('aria-label',displayDate(date)+(date===state.meetingDate?'，见面日':'，设为见面日'));if(date===localDate())button.setAttribute('aria-current','date');button.onclick=()=>{focusNote();$('#quick-note').value=displayDate(date)+'见面';previewNote($('#quick-note').value,$('#quick-preview'));};cell.append(button);root.append(cell);
  }
}
function renderMoods(){
  for(const owner of ['me','partner']){const m=state.moods.filter(m=>m.owner===owner).sort((a,b)=>b.date.localeCompare(a.date))[0];$('#mood-'+owner).textContent=m?({开心:'😊',平静:'😌',期待:'🤩',想你:'🥺',疲惫:'😴',低落:'😔',烦躁:'😤',复杂:'😶'}[m.value]+' '+m.value):'未记录';$('#mood-'+owner+'-note').textContent=m?relativeDate(m.date)+(m.note?' · '+m.note:''):'';}
}
function renderDates(){
  const today=localDate();$('#today').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
  const count=$('#meeting-countdown');count.replaceChildren();count.hidden=!state.meetingDate;
  if(state.meetingDate){const diff=dayDiff(state.meetingDate,today);$('#meeting-heading').textContent=diff<0?'上一次见面':'下次见面';count.append(el('strong','',relativeDate(state.meetingDate)),el('span','',diff<0?'见过面':'见面'));$('#meeting-detail').textContent=displayDate(state.meetingDate)+' · '+new Date(state.meetingDate+'T12:00:00').toLocaleDateString('zh-CN',{weekday:'long'})+(state.meetingPlace?' · '+state.meetingPlace:'');$('#set-meeting span').textContent='写见面安排';}
  else{$('#meeting-heading').textContent='下次见面';$('#meeting-detail').textContent='未设置日期';$('#set-meeting span').textContent='写见面安排';}
  const value=$('#together-value');value.replaceChildren();if(state.startDate){value.append(el('strong','',String(dayDiff(today,state.startDate))),document.createTextNode('天'));$('#together-caption').textContent='从 '+displayDate(state.startDate)+' 开始';}else{value.textContent='未设置';$('#together-caption').textContent='';}
  renderCalendar();renderMoods();
}
function render(){
  renderDates();renderNotes();
  const done=state.records.filter(r=>r.type==='plan'&&r.done).length;
  $('#record-count').textContent=state.records.length?`${state.records.length} 条 · ${done} 条已完成`:'0 条';
  const list=state.records.filter(r=>filter==='all'||(filter==='done'?r.type==='plan'&&r.done:r.type===filter));
  list.sort((a,b)=>Number(a.done)-Number(b.done)||(a.date&&b.date?a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||''):a.date?-1:b.date?1:0)||b.createdAt-a.createdAt);
  const container=$('#records');container.replaceChildren();
  for(const r of list){
    const card=el('article','record-card '+r.type+(r.done?' done':''));const top=el('div','card-top');const tag=el('span','record-tag',r.type==='memory'?'记录':r.done?'已完成':'待办');tag.prepend(icon(r.type==='memory'?'book':r.done?'check':'calendar'));
    const edit=el('button','icon-button');edit.type='button';edit.setAttribute('aria-label','编辑：'+r.title);edit.append(icon('edit'));edit.onclick=()=>openRecord(r);top.append(tag,edit);
    const heading=el('h3','',r.title);const note=el('p','record-note',r.note);const bottom=el('div','record-bottom');const date=el('span','record-date',r.date?relativeDate(r.date)+(r.time?' '+r.time:''):'未定日期');if(r.date)date.title=displayDate(r.date)+(r.time?' '+r.time:'');date.prepend(icon('calendar'));bottom.append(date);
    if(r.type==='plan'){const complete=el('button','complete-button',r.done?'已完成':'完成');complete.setAttribute('aria-label',(r.done?'撤销完成：':'标为完成：')+r.title);complete.setAttribute('aria-pressed',String(r.done));complete.prepend(icon('check'));complete.onclick=()=>{const next=structuredClone(state);next.records.find(x=>x.id===r.id).done=!r.done;if(commit(next))toast(r.done?'已放回想做清单':'已标记完成');};bottom.append(complete);}
    card.append(top,heading);if(r.note)card.append(note);card.append(bottom);container.append(card);
  }
  $('#empty-state').hidden=list.length>0;
  const empty=$('#empty-state');
  empty.querySelector('h3').textContent=state.records.length?'暂无记录':'暂无记录';
  empty.querySelector('p').textContent=state.records.length?(filter==='done'?'':''):'';
  empty.querySelector('[data-add]').lastChild.textContent=state.records.length?' 添加记录':' 添加记录';
  $$('.filter').forEach(b=>{b.classList.toggle('active',b.dataset.filter===filter);b.setAttribute('aria-pressed',String(b.dataset.filter===filter));});
  $('#board-title').textContent=filter==='memory'?'记录':filter==='plan'?'待办':filter==='done'?'已完成':'待办与记录';
  $('#save-status').textContent=storageProblem?'本地数据读取异常，请导出保留备份':'本地保存';
}
function setFilter(value){filter=value;render();}
function openRecord(record=null,idea=''){
  if(record?.sourceNoteId){openNote(record.sourceNoteId);return;}
  $('#record-form').reset();$('#record-error').textContent='';$('#record-id').value=record?.id||'';$('#record-dialog-title').textContent=record?'编辑记录':'添加记录';$('#record-title').value=record?.title||idea;$('#record-note').value=record?.note||'';$('#record-date').value=record?.date||'';$('#record-time').value=record?.time||'';
  $(`input[name="type"][value="${record?.type||(filter==='memory'?'memory':'plan')}"]`).checked=true;$('#delete-record').hidden=!record;$('#record-dialog').showModal();setTimeout(()=>$('#record-title').focus(),30);
}
$$('[data-add]').forEach(b=>b.onclick=()=>openRecord());$$('[data-idea]').forEach(b=>b.onclick=()=>openRecord(null,b.dataset.idea));$('#board-add').onclick=()=>openRecord();
$$('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$$('[data-filter]').forEach(b=>b.onclick=()=>setFilter(b.dataset.filter));
$$('[data-view]').forEach(b=>b.onclick=()=>{$$('.nav-item').forEach(n=>n.classList.toggle('active',n===b));setFilter(b.dataset.view);if(b.dataset.view!=='all')$('#board').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});});
$('#record-form').onsubmit=e=>{
  e.preventDefault();const title=$('#record-title').value.trim();const date=$('#record-date').value,time=$('#record-time').value;
  if(!title){$('#record-error').textContent='请输入标题。';return;}
  if(time&&!date){$('#record-error').textContent='设置具体时间时，也需要选一个日期。';return;}
  if(date&&!validDate(date)){$('#record-error').textContent='请填写有效日期。';return;}
  const next=structuredClone(state);const id=$('#record-id').value;const old=next.records.find(r=>r.id===id);const type=$('input[name="type"]:checked').value;
  const item={id:old?.id||crypto.randomUUID(),title,note:$('#record-note').value.trim(),date,time,type,done:type==='plan'?(old?.done||false):false,createdAt:old?.createdAt||Date.now()};
  if(old)next.records[next.records.indexOf(old)]=item;else next.records.push(item);
  if(commit(next)){$('#record-dialog').close();if(filter!=='all'&&filter!==type&&!(filter==='done'&&item.done))setFilter(type);toast(old?'已更新':'记录已保存');}
};
async function confirmAction(title,message){const d=$('#confirm-dialog');$('#confirm-title').textContent=title;$('#confirm-message').textContent=message;d.returnValue='';d.showModal();return new Promise(resolve=>d.addEventListener('close',()=>resolve(d.returnValue==='confirm'),{once:true}));}
$('#delete-record').onclick=async()=>{const id=$('#record-id').value;if(!await confirmAction('删除这条记录？','删除后无法恢复。也可以先导出一份备份。'))return;const next=structuredClone(state);next.records=next.records.filter(r=>r.id!==id);if(commit(next)){$('#record-dialog').close();toast('这条记录已删除');}};
function openDate(mode){dateMode=mode;const meeting=mode==='meeting';$('#date-form').reset();$('#date-title').textContent=meeting?'见面日期':'在一起的日期';$('#date-label-text').textContent=meeting?'见面日期':'开始日期';$('#special-date').value=meeting?state.meetingDate:state.startDate;$('#special-date').max=meeting?'9999-12-31':localDate();$('#place-field').hidden=!meeting;$('#meeting-place').value=state.meetingPlace;$('#date-error').textContent='';$('#clear-date').hidden=!$('#special-date').value;$('#date-dialog').showModal();}
$('#set-meeting').onclick=()=>{focusNote();};$('#set-start').onclick=()=>openDate('start');
$('#date-form').onsubmit=e=>{e.preventDefault();const date=$('#special-date').value;if(!validDate(date)){$('#date-error').textContent='请选择有效的日期。';return;}if(dateMode==='start'&&date>localDate()){$('#date-error').textContent='在一起的日子不能晚于今天。';return;}const next=structuredClone(state);if(dateMode==='meeting'){next.meetingDate=date;next.meetingPlace=$('#meeting-place').value.trim();}else next.startDate=date;if(commit(next)){if(dateMode==='meeting'){calendarYear=new Date(date+'T12:00:00').getFullYear();calendarMonth=new Date(date+'T12:00:00').getMonth();renderCalendar();}$('#date-dialog').close();toast('日期已保存');}};
$('#clear-date').onclick=async()=>{if(!await confirmAction('清除这个日期？','之后仍然可以重新设置。'))return;const next=structuredClone(state);if(dateMode==='meeting'){next.meetingDate='';next.meetingPlace='';}else next.startDate='';if(commit(next)){$('#date-dialog').close();toast('日期已清除');}};
$('#export-data').onclick=()=>{let data;if(storageProblem){try{data=localStorage.getItem(STORAGE_KEY)||JSON.stringify(state);}catch{toast('无法读取浏览器存储，请检查浏览器设置。');return;}}else data=JSON.stringify(state,null,2);const url=URL.createObjectURL(new Blob([data],{type:'application/json'}));const a=el('a');a.href=url;a.download='我们的日子-'+localDate()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('备份已导出');};
$('#import-data').onclick=()=>$('#import-file').click();
$('#import-file').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>20*1024*1024)throw Error('备份文件过大');const data=validateData(JSON.parse(await file.text()));if(!await confirmAction('用这份备份恢复记录？',`备份里有 ${data.records.length} 条记录。恢复会替换当前内容，建议先导出当前备份。`))return;const hadProblem=storageProblem;storageProblem=false;if(commit(data))toast('我们的日子，已经恢复');else storageProblem=hadProblem;}catch(error){toast('导入失败：'+(error instanceof SyntaxError?'文件不是有效的 JSON 备份':error.message));}};
render();if(storageProblem)toast('本地数据读取异常，原数据未被覆盖。请先导出备份。');
document.addEventListener('visibilitychange',()=>{if(!document.hidden)renderDates();});
window.addEventListener('storage',e=>{if(e.key!==STORAGE_KEY)return;try{state=e.newValue?validateData(JSON.parse(e.newValue)):fresh();storageProblem=false;render();toast('已同步此浏览器另一页的修改');}catch{storageProblem=true;render();toast('另一页的数据异常，请先导出备份。');}});
setInterval(renderDates,60000);

$('#prev-month').onclick=()=>{const d=new Date(calendarYear,calendarMonth-1,1);calendarYear=d.getFullYear();calendarMonth=d.getMonth();renderCalendar();};
$('#next-month').onclick=()=>{const d=new Date(calendarYear,calendarMonth+1,1);calendarYear=d.getFullYear();calendarMonth=d.getMonth();renderCalendar();};
$('#calendar-today').onclick=()=>{calendarYear=new Date().getFullYear();calendarMonth=new Date().getMonth();renderCalendar();};
function loadMood(){const owner=$('#mood-owner').value,date=$('#mood-date').value,m=state.moods.find(m=>m.owner===owner&&m.date===date);$('#mood-value').value=m?.value||'平静';$$('input[name="mood-emoji"]').forEach(r=>r.checked=r.value===$('#mood-value').value);$('#mood-note').value=m?.note||'';const history=$('#mood-history');history.replaceChildren(el('span','','最近 7 条 · 同日更新'));for(const item of state.moods.filter(m=>m.owner===owner).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,7)){history.append(el('p','',displayDate(item.date)+' · '+item.value+(item.note?' / '+item.note:'')));}}
$$('[data-mood]').forEach(b=>b.onclick=()=>{$('#mood-owner').value=b.dataset.mood;$('#mood-date').value=localDate();$('#mood-date').max=localDate();$('#mood-error').textContent='';loadMood();$('#mood-dialog').showModal();});
$('#mood-owner').onchange=loadMood;$('#mood-date').onchange=loadMood;
$('#mood-form').onsubmit=e=>{e.preventDefault();const owner=$('#mood-owner').value,date=$('#mood-date').value;if(!validDate(date)||date>localDate()){$('#mood-error').textContent='请选择今天或过去的日期。';return;}const next=structuredClone(state),item={owner,date,value:$('#mood-value').value,note:$('#mood-note').value.trim()};next.moods=next.moods.filter(m=>!(m.owner===owner&&m.date===date));next.moods.push(item);if(commit(next)){$('#mood-dialog').close();toast('心情已保存');}};

function projectNotes(next){
  if(!next.noteBaseline)next.noteBaseline={meetingDate:next.meetingDate,meetingPlace:next.meetingPlace};
  const oldDone=new Map(next.records.filter(r=>r.sourceNoteId).map(r=>[r.sourceNoteId+'|'+r.title+'|'+r.date+'|'+r.time,r.done]));
  next.records=next.records.filter(r=>!r.sourceNoteId);next.meetingDate=next.noteBaseline.meetingDate;next.meetingPlace=next.noteBaseline.meetingPlace;
  for(const n of [...next.notes].sort((a,b)=>a.createdAt-b.createdAt)){
    parseBoardNote(n.text,n.baseDate).forEach((item,i)=>{if(item.kind==='meeting'){next.meetingDate=item.date;next.meetingPlace='';}if(item.kind==='plan'){const id=n.id+':'+i;next.records.push({id,sourceNoteId:n.id,type:'plan',title:item.title.slice(0,100),note:item.text,date:item.date,time:item.time,done:oldDone.get(n.id+'|'+item.title.slice(0,100)+'|'+item.date+'|'+item.time)||false,createdAt:n.createdAt});}});
  }
  return next;
}
function previewNote(text,target,baseDate=localDate()){
  target.replaceChildren();for(const item of parseBoardNote(text,baseDate)){const line=el('p','',item.kind==='meeting'?'见面 · '+displayDate(item.date):item.kind==='plan'?'待办 · '+item.title+(item.date?' · '+displayDate(item.date):' · 未定日期')+(item.time?' '+item.time:''):'笔记 · '+item.text);if(item.warning)line.append(el('small','',item.warning));target.append(line);}
}
function renderNotes(){const root=$('#note-list');if(!root)return;root.replaceChildren();$('#note-count').textContent=state.notes.length+' 条';if(!state.notes.length){root.append(el('p','note-empty','暂无笔记'));return;}for(const n of [...state.notes].sort((a,b)=>b.createdAt-a.createdAt)){const card=el('article','source-note'),body=el('p','',n.text),foot=el('div','note-footer'),date=el('time','',displayDate(n.baseDate)),edit=el('button','text-button','编辑');edit.onclick=()=>openNote(n.id);foot.append(date,edit);card.append(body,foot);root.append(card);}}
function openNote(id){const n=state.notes.find(n=>n.id===id);if(!n)return;$('#note-edit-id').value=id;$('#note-edit-text').value=n.text;previewNote(n.text,$('#edit-preview'),n.baseDate);$('#note-dialog').showModal();}
function focusNote(){$('#quick-note').scrollIntoView({behavior:'smooth',block:'center'});$('#quick-note').focus();}
$$('[data-add]').forEach(b=>b.onclick=focusNote);$('#board-add').onclick=focusNote;
$('#quick-note').oninput=()=>previewNote($('#quick-note').value,$('#quick-preview'));
$('#quick-note-form').onsubmit=e=>{e.preventDefault();const text=$('#quick-note').value.trim();if(!text)return;const next=structuredClone(state);next.notes.push({id:crypto.randomUUID(),text,baseDate:localDate(),createdAt:Date.now()});projectNotes(next);if(commit(next)){$('#quick-note').value='';$('#quick-preview').replaceChildren();toast('笔记已保存');}};
$('#note-edit-text').oninput=()=>{const n=state.notes.find(n=>n.id===$('#note-edit-id').value);previewNote($('#note-edit-text').value,$('#edit-preview'),n.baseDate);};
$('#note-edit-form').onsubmit=e=>{e.preventDefault();const text=$('#note-edit-text').value.trim();if(!text)return;const next=structuredClone(state),n=next.notes.find(n=>n.id===$('#note-edit-id').value);n.text=text;projectNotes(next);if(commit(next)){$('#note-dialog').close();toast('笔记已更新');}};
$('#delete-note').onclick=async()=>{if(!await confirmAction('删除笔记？','从这条笔记提取的待办和日期也会重新计算。'))return;const next=structuredClone(state);next.notes=next.notes.filter(n=>n.id!==$('#note-edit-id').value);projectNotes(next);if(commit(next)){$('#note-dialog').close();toast('笔记已删除');}};
$$('input[name="mood-emoji"]').forEach(r=>r.onchange=()=>$('#mood-value').value=r.value);
