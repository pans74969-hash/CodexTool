'use strict';
const $=s=>document.querySelector(s);
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const validDate = (s) => { if(typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d=new Date(s+'T12:00:00'); return !isNaN(d) && localDate(d)===s && s>='1900-01-01'; };
const dayNumber = s => {const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)/86400000;};
const dayDiff = (a,b) => dayNumber(a)-dayNumber(b);
const displayDate = s => new Date(s+'T12:00:00').toLocaleDateString('zh-CN',{month:'long',day:'numeric',year:'numeric'});
function relativeDate(date,today=localDate()){
  const diff=dayDiff(date,today),weekdays=['周日','周一','周二','周三','周四','周五','周六'];
  if(diff===0)return '今天';if(diff===1)return '明天';if(diff===2)return '后天';
  const weekday=new Date(today+'T12:00:00').getDay();const monday=dayNumber(today)-((weekday+6)%7);
  const weekOffset=Math.floor((dayNumber(date)-monday)/7),day=weekdays[new Date(date+'T12:00:00').getDay()];
  if(diff>0&&weekOffset===0)return day;if(diff>0&&weekOffset===1)return '下'+day;
  if(diff===-1)return '昨天';if(diff===-2)return '前天';
  const d=new Date(date+'T12:00:00');return (date.slice(0,4)!==today.slice(0,4)?d.getFullYear()+'年':'')+(d.getMonth()+1)+'月'+d.getDate()+'日';
}

let meetingDate='',meetingPlace='',meetingBy='',meetings=Cloud.state.meetings,identity=Cloud.user.id,anchorButton=null;
function readMeetings(data){
  if(Array.isArray(data.meetings)){
    const dates=new Set();return data.meetings.filter(m=>m&&validDate(m.date)&&!dates.has(m.date)&&(dates.add(m.date),true)).map(m=>({date:m.date,by:['me','partner'].includes(m.by)?m.by:'',place:typeof m.place==='string'?m.place:''})).sort((a,b)=>a.date.localeCompare(b.date));
  }
  return validDate(data.meetingDate)?[{date:data.meetingDate,by:['me','partner'].includes(data.meetingBy)?data.meetingBy:'',place:typeof data.meetingPlace==='string'?data.meetingPlace:''}]:[];
}
function nearestMeeting(items,today=localDate()){return items.find(m=>m.date>=today)||items.at(-1);}
const ownerName=id=>Cloud.state.people?.find(person=>person.id===id)?.name||'未命名账号';
const moodOptions=$('#mood-options'),clearMood=$('#clear-mood'),moodFeedback=$('#mood-feedback');
let moodSaving=false;
moodOptions.replaceChildren();
for(const [id,label] of Object.entries(CalendarMoods)){
  const button=document.createElement('button');
  button.type='button';button.className='mood-option';button.dataset.mood=id;
  button.append(moodIcon(id),label);button.onclick=()=>chooseMood(id);moodOptions.append(button);
}
clearMood.onclick=()=>chooseMood(null);

function moodIcon(mood){
  const icon=document.createElement('span');
  icon.className='mood-icon';icon.dataset.mood=mood;icon.setAttribute('aria-hidden','true');
  return icon;
}
function moodsOn(date){
  const saved=Cloud.state.moods?.[date];
  return ['me','partner'].filter(owner=>saved?.[owner]).map(owner=>({owner,mood:saved[owner]}));
}
function moodDescription({owner,mood}){return ownerName(owner)+'：'+CalendarMoods[mood];}
function renderMoodPicker(){
  const {moodToday,moods}=Cloud.state,current=moods?.[moodToday]?.[identity];
  for(const button of moodOptions.querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(button.dataset.mood===current));
    button.disabled=!moodToday||moodSaving;
  }
  clearMood.hidden=!current;clearMood.disabled=moodSaving;
}
async function chooseMood(mood){
  const {moodToday,moods}=Cloud.state;
  if(!moodToday||moodSaving||(moods?.[moodToday]?.[identity]??null)===mood)return;
  moodSaving=true;moodFeedback.textContent='正在保存…';renderMoodPicker();
  try{
    await Cloud.setMood(moodToday,mood);
    moodFeedback.textContent=mood===null?'已清除今天的心情':'已记下今天的'+CalendarMoods[mood];
    if(mood!==null)drawSavedMood(moodToday,mood);
  }catch(error){
    moodFeedback.textContent=error.message||'心情保存失败，请重试';
    if(error.status===409)Cloud.refresh().catch(()=>{});
  }finally{
    moodSaving=false;renderMoodPicker();
  }
}
function drawSavedMood(date,mood){
  let dayButton=$(`#calendar-days [data-date="${date}"]`);
  if(!dayButton&&!isMarking){
    const savedDate=new Date(date+'T12:00:00');
    year=savedDate.getFullYear();month=savedDate.getMonth();
    render();
    dayButton=$(`#calendar-days [data-date="${date}"]`);
  }
  const badge=dayButton?.parentElement.querySelector(`.mood-badge[data-owner="${identity}"] .mood-icon[data-mood="${mood}"]`);
  if(!badge)return;
  badge.classList.add('mood-drawing');
  badge.scrollIntoView({block:'nearest'});
}
const RULE_KEY='our-days.rules.v1';
let savedRules=Cloud.state.rules,ruleTimer;

let activeRules=savedRules;
let year=new Date().getFullYear(),month=new Date().getMonth(),selectedDate='',animateDate='',isMarking=false;
let monthTransition,renderedCalendarSignature,gridMonth,gridRules,gridEvents=new Map(),gridCells=new Map();
function renderMeetingSync({pending,failed}={}){
  const banner=$('#meeting-sync-status'),message=$('#meeting-sync-message');
  const text=failed?'见面日未保存，已恢复原状态。':pending?'见面日同步中…':'';
  banner.hidden=!text;
  banner.dataset.failed=String(!!failed);
  if(message.textContent!==text)message.textContent=text;
  $('#meeting-sync-retry').hidden=!failed;
}
function render(){
  const today=localDate();
  const signature=JSON.stringify([year,month,today,meetings.map(m=>[m.date,m.by,m.place||'']),activeRules,Cloud.state.moods,Cloud.state.people,Cloud.user.id]);
  if(signature===renderedCalendarSignature&&!animateDate){renderMoodPicker();return;}
  renderedCalendarSignature=signature;
  closeDatePopover();
  renderMoodPicker();
  const next=nearestMeeting(meetings);meetingDate=next?.date||'';meetingBy=next?.by||'';meetingPlace=next?.place||'';
  $('#today').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
  $('#meeting-label').textContent=meetingDate&&dayDiff(meetingDate,today)<0?'上次见面':'下次见面';
  $('#meeting-relative').textContent=meetingDate?relativeDate(meetingDate):'未定';
  const daysUntil=meetingDate?dayDiff(meetingDate,today):0;
  $('#meeting-days').textContent=daysUntil>2?daysUntil+'天后':'';
  $('#meeting-detail').textContent=meetingDate?displayDate(meetingDate)+' · '+new Date(meetingDate+'T12:00:00').toLocaleDateString('zh-CN',{weekday:'long'})+(meetingPlace?' · '+meetingPlace:''):'';
  $('#meeting-owner').textContent=meetingDate?(meetingBy?ownerName(meetingBy)+'敲定':'') : '';
  $('#meeting-owner').dataset.owner=meetingBy;
  for(const id of ['me','partner']){const item=$('.owner-'+id)?.parentElement;if(item)item.lastChild.textContent=ownerName(id)+'敲定';}
  $('#calendar-month').textContent=year+'年 '+(month+1)+'月';
  const root=$('#calendar-days'),fragment=document.createDocumentFragment(),monthKey=year+'-'+month,monthChanged=monthKey!==gridMonth;
  const rulesKey=JSON.stringify(activeRules),meetingsByDate=new Map();
  for(const meeting of meetings)if(!meetingsByDate.has(meeting.date))meetingsByDate.set(meeting.date,meeting);
  if(monthChanged)gridCells=new Map();
  if(monthChanged||gridRules!==rulesKey)gridEvents=new Map();
  gridMonth=monthKey;gridRules=rulesKey;
  const offset=(new Date(year,month,1,12).getDay()+6)%7,total=new Date(year,month+1,0).getDate(),cells=Math.ceil((offset+total)/7)*7;
  for(let i=0;i<cells;i++){
    const d=new Date(year,month,1-offset+i,12),date=localDate(d),entry=meetingsByDate.get(date),owner=entry?.by||'';
    if(!gridEvents.has(date))gridEvents.set(date,CalendarRules.occurrences(activeRules,date));
    const events=gridEvents.get(date),moods=moodsOn(date);
    const key=JSON.stringify([date===today,!!entry,owner,ownerName(owner),moods.map(moodDescription),events]);
    const previous=gridCells.get(date);
    if(previous?.key===key&&date!==animateDate)continue;
    const cell=document.createElement('div'),number=document.createElement('button');
    cell.className='day'+(d.getMonth()!==month?' other':'')+(date===today?' today':'')+(entry?' meeting '+(owner?'by-'+owner:''):'');
    number.type='button';number.dataset.date=date;number.textContent=d.getDate();number.setAttribute('aria-label',displayDate(date)+(date===today?'，今天':'')+(entry?'，见面日'+(owner?'，'+ownerName(owner)+'敲定':''):''));number.setAttribute('aria-pressed',String(!!entry));if(date===today)number.setAttribute('aria-current','date');
    number.setAttribute('aria-haspopup','dialog');number.setAttribute('aria-expanded','false');
    number.onclick=()=>openDatePopover(number,date);

    if(entry){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 44 44');svg.setAttribute('aria-hidden','true');svg.classList.add('meeting-ring');
      const ink=document.createElementNS(svg.namespaceURI,'path');ink.setAttribute('d','M 30.5 5.5 C 18 -0.2 4.2 8.3 3.7 20.4 C 2.4 31.1 10.3 39.4 21.4 39.8 C 32.4 41.2 40.7 32.3 40.1 21.3 C 40.6 11.4 34.1 4.1 24.7 3.6');ink.setAttribute('pathLength','1');ink.classList.add('ink-stroke');svg.append(ink);number.append(svg);
      if(date===animateDate)ink.style.strokeDashoffset='1';
    }
    addRuleShapes(number,events,!!entry);
    if(moods.length){
      const strip=document.createElement('div');
      strip.className='day-moods';strip.setAttribute('aria-hidden','true');
      for(const mood of moods){
        const mark=document.createElement('span');
        mark.className='mood-badge';mark.dataset.owner=mood.owner;mark.title=moodDescription(mood);
        mark.append(moodIcon(mood.mood));strip.append(mark);
      }
      strip.onclick=()=>openDatePopover(number,date);
      number.setAttribute('aria-label',number.getAttribute('aria-label')+'，'+moods.map(moodDescription).join('，'));
      cell.append(strip);
    }
    if(events.length){cell.classList.add('has-events');number.setAttribute('aria-label',number.getAttribute('aria-label')+'，'+events.map(r=>r.title).join('，'));const labels=document.createElement('div');labels.className='day-events';labels.setAttribute('aria-hidden','true');for(const event of events.slice(0,2)){const label=document.createElement('span');label.textContent=({circle:'○',star:'☆',square:'□'}[event.shape||'circle'])+' '+event.title;labels.append(label);}if(events.length>2){const more=document.createElement('small');more.textContent='+'+(events.length-2);labels.append(more);}labels.onclick=()=>openDatePopover(number,date);cell.append(labels);}
    cell.prepend(number);gridCells.set(date,{key,cell});
    if(previous){const focused=previous.cell.contains(document.activeElement);previous.cell.replaceWith(cell);if(focused)number.focus({preventScroll:true});}
    else fragment.append(cell);
  }
  if(monthChanged)root.replaceChildren(fragment);
  animateDate='';
}
function changeMonth(direction,toToday=false){
  if(isMarking)return;
  const d=toToday?new Date():new Date(year,month+direction,1);
  year=d.getFullYear();month=d.getMonth();render();
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  monthTransition?.cancel();
  monthTransition=$('#calendar-days').animate([{opacity:.35,transform:'translateX('+(direction*10)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:180,easing:'cubic-bezier(.2,.7,.3,1)'});
}
$('#prev-month').onclick=()=>changeMonth(-1);
$('#next-month').onclick=()=>changeMonth(1);
$('#calendar-today').onclick=()=>changeMonth(0,true);
window.addEventListener('cloud-state',e=>{meetings=e.detail.meetings;activeRules=e.detail.rules;identity=Cloud.user.id;renderMeetingSync(e.detail.meetingSync);if(!isMarking){showRuleFeedback();render();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!isMarking)render();});
setInterval(()=>{if(!isMarking&&!$('#date-popover').matches(':popover-open'))render();},60000);renderMeetingSync(Cloud.state.meetingSync);render();


function closeDatePopover(){const pop=$('#date-popover');if(pop.matches(':popover-open'))pop.hidePopover();if(anchorButton)anchorButton.setAttribute('aria-expanded','false');}
function openDatePopover(button,date){
  const pop=$('#date-popover');const wasOpen=pop.matches(':popover-open')&&selectedDate===date;closeDatePopover();if(wasOpen)return;
  if(isMarking)return;
  selectedDate=date;anchorButton=button;$('#selected-date').textContent=displayDate(date);$('#save-error').textContent='';
  const entry=meetings.find(m=>m.date===date),existing=!!entry,owner=entry?.by||'';$('#set-date').hidden=existing;$('#clear-date').hidden=!existing;
  $('#popover-owner').textContent=existing?(owner?ownerName(owner)+'敲定':'见面日'):('由'+Cloud.user.name+'敲定');
  const moodList=$('#date-moods');moodList.replaceChildren();
  for(const mood of moodsOn(date)){
    const item=document.createElement('li');
    item.dataset.owner=mood.owner;item.append(moodIcon(mood.mood),moodDescription(mood));moodList.append(item);
  }
  const eventList=$('#date-events');eventList.replaceChildren();for(const event of CalendarRules.occurrences(activeRules,date)){const item=document.createElement('p');item.textContent=({circle:'○',star:'☆',square:'□'}[event.shape||'circle'])+' '+event.title;eventList.append(item);}
  pop.dataset.owner=existing?owner:identity;
  pop.showPopover();button.setAttribute('aria-expanded','true');
  const r=button.getBoundingClientRect(),p=pop.getBoundingClientRect();
  pop.style.left=Math.max(12,Math.min(r.left+r.width/2-p.width/2,innerWidth-p.width-12))+'px';
  pop.style.top=(r.bottom+10+p.height<=innerHeight-12?r.bottom+10:Math.max(12,r.top-p.height-10))+'px';
  (existing?$('#clear-date'):$('#set-date')).focus({preventScroll:true});
}
$('#date-popover').addEventListener('toggle',e=>{if(e.newState==='closed'&&anchorButton)anchorButton.setAttribute('aria-expanded','false');});
$('#date-popover').addEventListener('keydown',e=>{if(e.key==='Escape'){closeDatePopover();anchorButton?.focus({preventScroll:true});}});
window.addEventListener('resize',closeDatePopover);document.addEventListener('scroll',closeDatePopover,{passive:true});
async function saveMeeting(clear=false){
  if(!validDate(selectedDate)||isMarking)return;
  const activeDate=selectedDate;isMarking=true;closeDatePopover();
  Cloud.meeting(activeDate,clear).catch(()=>{});
  if(clear){const ring=$('#calendar-days button[data-date="'+activeDate+'"] .meeting-ring');if(ring)await animateInk(ring,true);}
  const d=new Date(activeDate+'T12:00:00');year=d.getFullYear();month=d.getMonth();animateDate=clear?'':activeDate;render();
  if(!clear){const ring=$('#calendar-days button[data-date="'+activeDate+'"] .meeting-ring');if(ring)await animateInk(ring,false);}
  isMarking=false;render();$('#calendar-days button[data-date="'+activeDate+'"]')?.focus({preventScroll:true});
}
$('#meeting-sync-retry').onclick=()=>Cloud.retryMeetings();
$('#set-date').onclick=()=>saveMeeting();$('#clear-date').onclick=()=>saveMeeting(true);

function animateInk(svg,erase){
 const ink=svg.querySelector('.ink-stroke');
 if(!ink||matchMedia('(prefers-reduced-motion: reduce)').matches){if(erase)svg.style.opacity='0';return Promise.resolve();}
 const ns=svg.namespaceURI,make=(tag,attrs={})=>{const n=document.createElementNS(ns,tag);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);return n;};
 const tool=make('g',{'class':'drawing-tool'});let track,total,mask;
 if(erase){
  const id='rub-'+crypto.randomUUID(),defs=make('defs');mask=make('mask',{id,maskUnits:'userSpaceOnUse',x:-10,y:-10,width:64,height:64});mask.append(make('rect',{x:-10,y:-10,width:64,height:64,fill:'white'}));defs.append(mask);svg.append(defs);ink.setAttribute('mask','url(#'+id+')');
  track=make('path',{d:'M 2 5 L 42 5 L 2 13 L 42 13 L 2 21 L 42 21 L 2 29 L 42 29 L 2 37 L 42 37 L 2 44',fill:'none',stroke:'black','stroke-width':14,'stroke-linecap':'round','stroke-linejoin':'round'});
  mask.append(track);total=track.getTotalLength();track.style.strokeDasharray=total+' '+total;track.style.strokeDashoffset=total;
  tool.append(make('rect',{x:-6,y:-4,width:12,height:8,rx:2,fill:'#ead8e3',stroke:'#b7a3b0','stroke-width':.6}),make('path',{d:'M -1 -4 H 4 Q 6 -4 6 -2 V 2 Q 6 4 4 4 H -1 Z',fill:'#fffcf8'}));
 }else{
  track=ink;total=ink.getTotalLength();ink.style.strokeDasharray='1 1';ink.style.strokeDashoffset='1';
  tool.append(make('path',{d:'M -1.35 -10 H 1.35 V -2.7 L 0 0 L -1.35 -2.7 Z',fill:'var(--ring,#6688ae)'}),make('path',{d:'M -1.35 -2.7 L 0 0 L 1.35 -2.7 Z',fill:'#d9c49f'}),make('path',{d:'M -.45 -.9 L 0 0 L .45 -.9 Z',fill:'#40404a'}));
 }
 svg.append(tool);
 return new Promise(resolve=>{let start;function step(now){start??=now;const t=Math.min(1,(now-start)/(erase?560:520));const p=erase?t:t-Math.sin(2*Math.PI*t)/(2*Math.PI);const point=track.getPointAtLength(total*p);
  if(erase)track.style.strokeDashoffset=String(total*(1-p));else ink.style.strokeDashoffset=String(1-p);
  tool.style.opacity=String(Math.min(1,t/.06,(1-t)/.08));tool.setAttribute('transform','translate('+point.x+' '+point.y+') rotate('+(erase?(-8+12*Math.sin(p*14)):25+6*Math.sin(p*6))+')');
  if(t<1&&svg.isConnected)requestAnimationFrame(step);else{tool.remove();if(erase)svg.style.opacity='0';else ink.style.strokeDashoffset='0';resolve();}}
 requestAnimationFrame(step);});
}

function showRuleFeedback(){const root=$('#rule-feedback');root.replaceChildren();for(const r of activeRules){if(r.note)continue;const p=document.createElement('p');p.className=r.error?'rule-error':'rule-summary';if(r.error)p.textContent='第'+(r.index+1)+'行 · '+r.error;else{p.textContent=r.title+' · '+(r.kind==='monthly'?'每月'+r.day+'日':(r.interval===2?'每两周周':'每周')+'一二三四五六日'[r.weekday]);p.textContent+=' · '+({circle:'圆圈',star:'五角星',square:'方形'}[r.shape||'circle']);if(r.interval===2)p.textContent+=' · 从'+displayDate(r.anchor)+'起';if(r.kind==='monthly'&&r.day>28)p.textContent+=' · 无该日期的月份跳过';}root.append(p);}}
showRuleFeedback();

function addRuleShapes(button,events,hasMeeting){
  const ns='http://www.w3.org/2000/svg';
  if(hasMeeting)return;
  const marks=events.slice(0,1);
  marks.forEach((event,index)=>{
    const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 44 44');svg.setAttribute('aria-hidden','true');svg.classList.add('rule-shape');
    const path=document.createElementNS(ns,'path');
    const shapes={circle:'M 31 5 C 18 0 4 9 4 22 C 3 34 13 41 24 40 C 37 40 43 28 39 16 C 37 7 31 3 24 4',star:'M 22 2 L 28 15 L 42 17 L 31 27 L 34 41 L 22 34 L 9 41 L 12 27 L 2 17 L 16 15 Z',square:'M 6 5 Q 21 3 38 5 L 39 38 Q 20 40 5 38 L 5 4'};
    path.setAttribute('d',shapes[event.shape||'circle']);svg.append(path);
    svg.style.color=['#bd9569','#9b8eb1','#7c9b8b'][index%3];button.append(svg);
  });
}
