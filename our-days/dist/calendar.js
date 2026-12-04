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

let meetingDate='',meetingPlace='',meetingBy='',meetings=Cloud.state.meetings,identity=Cloud.user.id;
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
  if(id==='scared')continue; // Keep existing records readable after removing this option.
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
  moodOptions.dataset.owner=identity;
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
let year=new Date().getFullYear(),month=new Date().getMonth(),selectedDate='',isMarking=false;
let monthTransition,renderedCalendarSignature,gridMonth,gridRules,gridEvents=new Map(),gridCells=new Map();
let calendarDrawingFrame=0,calendarDrawing=[];
const reducedCalendarMotion=matchMedia('(prefers-reduced-motion: reduce)');
const crayonReveal=[
  {clipPath:'polygon(0 0,0 0,0 0,0 0,0 0,0 0,0 0)'},
  {clipPath:'polygon(0 0,62% 0,47% 17%,52% 33%,29% 52%,33% 71%,0 99%)',offset:.46},
  {clipPath:'polygon(0 0,100% 0,100% 24%,100% 48%,100% 73%,100% 100%,0 100%)'}
];
const ruleReveal=[{strokeDasharray:'1 1',strokeDashoffset:1},{strokeDasharray:'1 1',strokeDashoffset:0}];

function stopCalendarDrawing(){
  cancelAnimationFrame(calendarDrawingFrame);
  calendarDrawingFrame=0;
  for(const animation of calendarDrawing)animation.cancel();
  calendarDrawing=[];
}
function replayCalendarMarks(){
  stopCalendarDrawing();
  if(reducedCalendarMotion.matches||$('#view-calendar').hidden||document.body.dataset.auth!=='ready')return;
  calendarDrawingFrame=requestAnimationFrame(()=>{
    calendarDrawingFrame=0;
    for(const [index,day] of [...$('#calendar-days').children].entries()){
      const delay=Math.min(index*13,240);
      for(const mark of day.querySelectorAll('.meeting-heart,.day-moods .mood-icon')){
        const mood=mark.classList.contains('mood-icon');
        calendarDrawing.push(mark.animate(crayonReveal,{delay:delay+(mood?45:0),duration:340,easing:'ease-out',fill:'backwards'}));
      }
      for(const stroke of day.querySelectorAll('.rule-shape path,.event-shape path')){
        const label=stroke.parentElement.classList.contains('event-shape');
        calendarDrawing.push(stroke.animate(ruleReveal,{delay:delay+(label?65:0),duration:300,easing:'ease-out',fill:'backwards'}));
      }
    }
  });
}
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
  if(signature===renderedCalendarSignature){renderMoodPicker();return;}
  renderedCalendarSignature=signature;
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
  $('#calendar-month').textContent=year+'年 '+(month+1)+'月';
  const root=$('#calendar-days'),fragment=document.createDocumentFragment(),monthKey=year+'-'+month,monthChanged=monthKey!==gridMonth;
  const rulesKey=JSON.stringify(activeRules),meetingsByDate=new Map();
  for(const meeting of meetings)if(!meetingsByDate.has(meeting.date))meetingsByDate.set(meeting.date,meeting);
  if(monthChanged){closeDatePopover();gridCells=new Map();}
  if(monthChanged||gridRules!==rulesKey)gridEvents=new Map();
  gridMonth=monthKey;gridRules=rulesKey;
  const offset=(new Date(year,month,1,12).getDay()+6)%7,total=new Date(year,month+1,0).getDate(),cells=Math.ceil((offset+total)/7)*7;
  for(let i=0;i<cells;i++){
    const d=new Date(year,month,1-offset+i,12),date=localDate(d),entry=meetingsByDate.get(date),owner=entry?.by||'';
    if(!gridEvents.has(date))gridEvents.set(date,CalendarRules.occurrences(activeRules,date));
    const events=gridEvents.get(date),moods=moodsOn(date);
    const key=JSON.stringify([date===today,!!entry,owner,ownerName(owner),moods.map(moodDescription),events]);
    const previous=gridCells.get(date);
    if(previous?.key===key)continue;
    if(previous&&date===selectedDate)closeDatePopover();
    const cell=document.createElement('div'),number=document.createElement('button');
    cell.className='day'+(d.getMonth()!==month?' other':'')+(date===today?' today':'')+(entry?' meeting '+(owner?'by-'+owner:''):'');
    number.type='button';number.dataset.date=date;number.textContent=d.getDate();number.setAttribute('aria-label',displayDate(date)+(date===today?'，今天':'')+(entry?'，见面日'+(owner?'，'+ownerName(owner)+'敲定':''):''));number.setAttribute('aria-pressed',String(!!entry));if(date===today)number.setAttribute('aria-current','date');
    number.setAttribute('aria-haspopup','dialog');number.setAttribute('aria-controls','date-popover');number.setAttribute('aria-expanded','false');
    number.onclick=()=>openDatePopover(number,date);

    if(entry){
      const heart=document.createElement('img');
      heart.className='meeting-heart';heart.src='meeting-heart-crayon.svg';heart.alt='';heart.draggable=false;
      const dayNumber=document.createElement('span');dayNumber.className='meeting-date-number';dayNumber.textContent=number.textContent;
      number.replaceChildren(heart,dayNumber);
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
    if(events.length){cell.classList.add('has-events');number.setAttribute('aria-label',number.getAttribute('aria-label')+'，'+events.map(r=>r.title).join('，'));const labels=document.createElement('div');labels.className='day-events';labels.setAttribute('aria-hidden','true');for(const event of events.slice(0,2)){const label=document.createElement('span');label.append(ruleMark(event,'event-shape'),event.title);labels.append(label);}if(events.length>2){const more=document.createElement('small');more.textContent='+'+(events.length-2);labels.append(more);}labels.onclick=()=>openDatePopover(number,date);cell.append(labels);}
    cell.prepend(number);gridCells.set(date,{key,cell});
    if(previous){const focused=previous.cell.contains(document.activeElement);previous.cell.replaceWith(cell);if(focused)number.focus({preventScroll:true});}
    else fragment.append(cell);
  }
  if(monthChanged){root.replaceChildren(fragment);if(!isMarking)replayCalendarMarks();}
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
window.addEventListener('session-ready',replayCalendarMarks);
window.addEventListener('view-change',event=>{
  if(event.detail!=='calendar')stopCalendarDrawing();
  else if(document.body.dataset.view!=='calendar')replayCalendarMarks();
});
window.addEventListener('pageshow',event=>{if(event.persisted)replayCalendarMarks();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!isMarking)render();});
setInterval(()=>{if(!isMarking&&!window.SitePopovers.isOpen($('#date-popover')))render();},60000);renderMeetingSync(Cloud.state.meetingSync);render();


function closeDatePopover(){window.SitePopovers.close($('#date-popover'));}
function openDatePopover(button,date){
  if(isMarking)return;
  const pop=$('#date-popover');
  if(window.SitePopovers.isOpen(pop)&&selectedDate===date){window.SitePopovers.close(pop,true);return;}
  selectedDate=date;$('#selected-date').textContent=displayDate(date);$('#save-error').textContent='';
  const entry=meetings.find(m=>m.date===date),existing=!!entry,owner=entry?.by||'';$('#set-date').hidden=existing;$('#clear-date').hidden=!existing;
  $('#popover-owner').textContent=existing?(owner?ownerName(owner)+'敲定':'见面日'):('由'+Cloud.user.name+'敲定');
  const moodList=$('#date-moods');moodList.replaceChildren();
  for(const mood of moodsOn(date)){
    const item=document.createElement('li');
    item.dataset.owner=mood.owner;item.append(moodIcon(mood.mood),moodDescription(mood));moodList.append(item);
  }
  const eventList=$('#date-events');eventList.replaceChildren();for(const event of CalendarRules.occurrences(activeRules,date)){const item=document.createElement('p');item.textContent=({circle:'○',star:'☆',square:'□'}[event.shape||'circle'])+' '+event.title;eventList.append(item);}
  pop.dataset.owner=existing?owner:identity;
  const position=()=>{
    const r=button.getBoundingClientRect(),p=pop.getBoundingClientRect();
    pop.style.left=Math.max(12,Math.min(r.left+r.width/2-p.width/2,innerWidth-p.width-12))+'px';
    pop.style.top=(r.bottom+10+p.height<=innerHeight-12?r.bottom+10:Math.max(12,r.top-p.height-10))+'px';
  };
  window.SitePopovers.open(pop,button,position,[...button.parentElement.querySelectorAll('.day-moods,.day-events')]);
  (existing?$('#clear-date'):$('#set-date')).focus({preventScroll:true});
}
document.addEventListener('scroll',closeDatePopover,{passive:true});
async function saveMeeting(clear=false){
  if(!validDate(selectedDate)||isMarking)return;
  const activeDate=selectedDate;isMarking=true;closeDatePopover();
  Cloud.meeting(activeDate,clear).catch(()=>{});
  if(clear){const heart=$('#calendar-days button[data-date="'+activeDate+'"] .meeting-heart');if(heart)await animateHeart(heart,true);}
  const d=new Date(activeDate+'T12:00:00');year=d.getFullYear();month=d.getMonth();render();
  if(!clear){const heart=$('#calendar-days button[data-date="'+activeDate+'"] .meeting-heart');if(heart)await animateHeart(heart,false);}
  isMarking=false;render();$('#calendar-days button[data-date="'+activeDate+'"]')?.focus({preventScroll:true});
}
$('#meeting-sync-retry').onclick=()=>Cloud.retryMeetings();
$('#set-date').onclick=()=>saveMeeting();$('#clear-date').onclick=()=>saveMeeting(true);

function animateHeart(heart,erase){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
 const resting={opacity:1,transform:'scale(1)'},hidden={opacity:0,transform:'scale(.6)'};
 return heart.animate(erase?[resting,hidden]:[hidden,resting],{duration:150,easing:'ease-out',fill:'both'}).finished.catch(()=>{});
}

function showRuleFeedback(){const root=$('#rule-feedback');root.replaceChildren();for(const r of activeRules){if(r.note)continue;const p=document.createElement('p');p.className=r.error?'rule-error':'rule-summary';if(r.error)p.textContent='第'+(r.index+1)+'行 · '+r.error;else{p.textContent=r.title+' · '+(r.kind==='monthly'?'每月'+r.day+'日':(r.interval===2?'每两周周':'每周')+'一二三四五六日'[r.weekday]);p.textContent+=' · '+({circle:'圆圈',star:'五角星',square:'方形'}[r.shape||'circle']);if(r.interval===2)p.textContent+=' · 从'+displayDate(r.anchor)+'起';if(r.kind==='monthly'&&r.day>28)p.textContent+=' · 无该日期的月份跳过';}root.append(p);}}
showRuleFeedback();

function addRuleShapes(button,events,hasMeeting){
  if(hasMeeting||!events.length)return;
  const mark=ruleMark(events[0],'rule-shape');
  mark.style.color='#bd9569';
  button.append(mark);
}

function ruleMark(event,className){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 44 44');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add(className);
  const shapes={
    circle:'M 31 5 C 18 0 4 9 4 22 C 3 34 13 41 24 40 C 37 40 43 28 39 16 C 37 7 31 3 24 4',
    star:'M 22 2 L 28 15 L 42 17 L 31 27 L 34 41 L 22 34 L 9 41 L 12 27 L 2 17 L 16 15 Z',
    square:'M 6 5 Q 21 3 38 5 L 39 38 Q 20 40 5 38 L 5 4'
  };
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',shapes[event.shape]||shapes.circle);
  path.setAttribute('pathLength','1');
  svg.append(path);
  return svg;
}
