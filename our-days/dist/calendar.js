'use strict';
const $=s=>document.querySelector(s);
const localDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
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

let identity=Cloud.user.id;
const ownerName=id=>Cloud.state.people?.find(person=>person.id===id)?.name||'未命名账号';
const moodOptions=$('#mood-options'),clearMood=$('#clear-mood'),moodFeedback=$('#mood-feedback');
const calendarSounds={
  mood:{duration:.16,frequency:1650,end:1050,volume:.17},
  date:{duration:.24,frequency:970,end:1410,volume:.15},
  erase:{duration:.19,frequency:1130,end:540,volume:.17}
};
let calendarAudio,calendarNoise,calendarSource,calendarSoundVersion=0;
function playCalendarSound(kind){
  if($('#view-calendar').hidden||document.hidden||document.body.dataset.auth!=='ready'||document.body.dataset.tourActive==='true')return;
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  const version=++calendarSoundVersion;
  try{
    const context=calendarAudio??=new Audio();
    function play(){
      if(version!==calendarSoundVersion||context.state!=='running'||$('#view-calendar').hidden||document.hidden||document.body.dataset.tourActive==='true')return;
      if(!calendarNoise){
        calendarNoise=context.createBuffer(1,Math.ceil(context.sampleRate*.24),context.sampleRate);
        const samples=calendarNoise.getChannelData(0);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      }
      const {duration,frequency,end,volume}=calendarSounds[kind];
      const source=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
      source.buffer=calendarNoise;
      const start=context.currentTime;
      filter.type='bandpass';filter.Q.value=.75;
      filter.frequency.setValueAtTime(frequency,start);
      filter.frequency.exponentialRampToValueAtTime(end,start+duration);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(volume,start+.025);
      gain.gain.linearRampToValueAtTime(volume*.35,start+duration*.53);
      gain.gain.linearRampToValueAtTime(volume*.62,start+duration*.68);
      gain.gain.linearRampToValueAtTime(0,start+duration);
      source.connect(filter);filter.connect(gain);gain.connect(context.destination);
      calendarSource?.stop();
      calendarSource=source;
      source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();if(calendarSource===source)calendarSource=null;};
      source.start(start,0,duration);
    }
    if(context.state==='running')play();
    else context.resume().then(play).catch(()=>{});
  }catch{} // Audio is optional on browsers that block it.
}
const pendingMoods=new Map();
let moodQueue=Promise.resolve();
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
function moodAt(date,owner){
  const pending=pendingMoods.get(date);
  return pending?.owner===owner?pending.mood:Cloud.state.moods?.[date]?.[owner]??null;
}
function moodsOn(date){
  return ['me','partner'].map(owner=>({owner,mood:moodAt(date,owner)})).filter(entry=>entry.mood!==null);
}
function moodDescription({owner,mood}){return ownerName(owner)+'：'+CalendarMoods[mood];}
function renderMoodPicker(){
  const {moodToday}=Cloud.state,current=moodAt(moodToday,identity);
  moodOptions.dataset.owner=identity;
  for(const button of moodOptions.querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(button.dataset.mood===current));
    button.disabled=!moodToday;
  }
  clearMood.hidden=!current;
}
function chooseMood(mood){
  const {moodToday:date}=Cloud.state;
  if(!date||moodAt(date,identity)===mood)return;
  const op={owner:identity,mood};
  pendingMoods.set(date,op);
  moodFeedback.textContent='正在同步…';
  render();
  if(mood!==null)drawMood(date,mood);
  playCalendarSound(mood===null?'erase':'mood');
  moodQueue=moodQueue.then(async()=>{
    if(pendingMoods.get(date)!==op)return;
    if(Cloud.user?.id!==op.owner){pendingMoods.delete(date);return;}
    let feedback;
    try{
      await Cloud.setMood(date,mood);
      feedback=mood===null?'已清除今天的心情':'已记下今天的'+CalendarMoods[mood];
    }catch(error){
      feedback=error.message||'心情保存失败，请重试';
      if(error.status!==400)Cloud.refresh().catch(()=>{});
    }
    if(pendingMoods.get(date)!==op)return;
    pendingMoods.delete(date);
    if(Cloud.user?.id!==op.owner)return;
    if(Cloud.state.moodToday===date)moodFeedback.textContent=feedback;
    render();
  });
}
function drawMood(date,mood){
  let dayButton=$(`#calendar-days [data-date="${date}"]`);
  if(!dayButton){
    const savedDate=new Date(date+'T12:00:00');
    year=savedDate.getFullYear();month=savedDate.getMonth();
    render();
    dayButton=$(`#calendar-days [data-date="${date}"]`);
  }
  const badge=dayButton?.parentElement.querySelector(`.mood-badge[data-owner="${identity}"] .mood-icon[data-mood="${mood}"]`);
  if(!badge)return;
  animateMood(badge);
}
const animatedMoodIcons=new WeakSet();
function animateMood(icon){
 if(!icon||animatedMoodIcons.has(icon)||reducedCalendarMotion.matches||$('#view-calendar').hidden)return;
 animatedMoodIcons.add(icon);
 icon.animate(crayonReveal,{duration:420,easing:'ease-out'});
}
let activeRules=Cloud.state.rules;
let year=new Date().getFullYear(),month=new Date().getMonth();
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
      for(const mark of day.querySelectorAll('.meeting-heart,.day-moods .mood-icon:not(.mood-drawing)')){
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
function render(){
  const today=localDate();
  const signature=JSON.stringify([year,month,today,activeRules,Cloud.state.moods,[...pendingMoods],Cloud.state.people,Cloud.user.id]);
  if(signature===renderedCalendarSignature){renderMoodPicker();return;}
  renderedCalendarSignature=signature;
  renderMoodPicker();
  const meetingDate=CalendarRules.nearestMeeting(activeRules,today);
  $('#today').textContent=new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
  $('#meeting-label').textContent=meetingDate&&dayDiff(meetingDate,today)<0?'上次见面':'下次见面';
  $('#meeting-relative').textContent=meetingDate?relativeDate(meetingDate):'未定';
  const daysUntil=meetingDate?dayDiff(meetingDate,today):0;
  $('#meeting-days').textContent=daysUntil>2?daysUntil+'天后':'';
  $('#meeting-detail').textContent=meetingDate?displayDate(meetingDate)+' · '+new Date(meetingDate+'T12:00:00').toLocaleDateString('zh-CN',{weekday:'long'}):'';
  $('#calendar-month').textContent=year+'年 '+(month+1)+'月';
  const root=$('#calendar-days'),fragment=document.createDocumentFragment(),monthKey=year+'-'+month,monthChanged=monthKey!==gridMonth;
  const rulesKey=JSON.stringify(activeRules);
  if(monthChanged)gridCells=new Map();
  if(monthChanged||gridRules!==rulesKey)gridEvents=new Map();
  gridMonth=monthKey;gridRules=rulesKey;
  const offset=(new Date(year,month,1,12).getDay()+6)%7,total=new Date(year,month+1,0).getDate(),cells=Math.ceil((offset+total)/7)*7;
  for(let i=0;i<cells;i++){
    const d=new Date(year,month,1-offset+i,12),date=localDate(d);
    if(!gridEvents.has(date))gridEvents.set(date,CalendarRules.occurrences(activeRules,date));
    const dailyRules=gridEvents.get(date),hasMeeting=dailyRules.some(CalendarRules.isMeeting);
    const events=dailyRules.filter(rule=>!CalendarRules.isMeeting(rule)),moods=moodsOn(date);
    const labels=dailyRules.filter(rule=>!CalendarRules.isMeeting(rule)||!/^见面(?:日)?$/.test(rule.title));
    const key=JSON.stringify([date===today,dailyRules,moods.map(moodDescription)]);
    const previous=gridCells.get(date);
    if(previous?.key===key)continue;
    const cell=document.createElement('div'),number=document.createElement('time');
    cell.className='day'+(d.getMonth()!==month?' other':'')+(date===today?' today':'')+(hasMeeting?' meeting':'');
    number.className='day-number';number.dateTime=date;number.dataset.date=date;number.textContent=d.getDate();number.setAttribute('aria-label',displayDate(date)+(date===today?'，今天':'')+(hasMeeting?'，见面日':''));if(date===today)number.setAttribute('aria-current','date');

    if(hasMeeting){
      const heart=document.createElement('img');
      heart.className='meeting-heart';heart.src='meeting-heart-crayon.svg';heart.alt='';heart.draggable=false;
      const dayNumber=document.createElement('span');dayNumber.className='meeting-date-number';dayNumber.textContent=number.textContent;
      number.replaceChildren(heart,dayNumber);
    }
    addRuleShapes(number,events,hasMeeting);
    if(moods.length){
      const strip=document.createElement('div');
      strip.className='day-moods';strip.setAttribute('aria-hidden','true');
      for(const mood of moods){
        const mark=document.createElement('span');
        mark.className='mood-badge';mark.dataset.owner=mood.owner;mark.title=moodDescription(mood);
        mark.append(moodIcon(mood.mood));strip.append(mark);
        const oldIcon=previous?.cell.querySelector(`.mood-badge[data-owner="${mood.owner}"] .mood-icon`);
        if(previous&&oldIcon?.dataset.mood!==mood.mood)animateMood(mark.firstElementChild);
      }
      number.setAttribute('aria-label',number.getAttribute('aria-label')+'，'+moods.map(moodDescription).join('，'));
      cell.append(strip);
    }
    if(labels.length){
      const items=document.createElement('div');items.className='day-events';
      for(const event of labels){
        const label=document.createElement('span');
        const talkCircle=event.shape==='circle'&&/^谈心(?:日)?$/.test(event.title);
        if(!CalendarRules.isMeeting(event)&&!talkCircle)label.append(ruleMark(event,'event-shape'));
        label.append(event.title);items.append(label);
      }
      cell.append(items);
    }
    cell.prepend(number);gridCells.set(date,{key,cell});
    if(previous)previous.cell.replaceWith(cell);
    else fragment.append(cell);
  }
  if(monthChanged){root.replaceChildren(fragment);replayCalendarMarks();}
}
function visibleDateMarks(){
  const marks=new Set();
  for(const [date,rules] of gridEvents){
    for(const rule of rules)marks.add(JSON.stringify([date,rule.title,rule.shape]));
  }
  return marks;
}
let lastCalendarMarks;
function changeMonth(direction,toToday=false){
  const d=toToday?new Date():new Date(year,month+direction,1);
  const changed=year!==d.getFullYear()||month!==d.getMonth();
  year=d.getFullYear();month=d.getMonth();render();
  if(changed&&visibleDateMarks().size)playCalendarSound('date');
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  monthTransition?.cancel();
  monthTransition=$('#calendar-days').animate([{opacity:.35,transform:'translateX('+(direction*10)+'px)'},{opacity:1,transform:'translateX(0)'}],{duration:180,easing:'cubic-bezier(.2,.7,.3,1)'});
}
$('#prev-month').onclick=()=>changeMonth(-1);
$('#next-month').onclick=()=>changeMonth(1);
$('#calendar-today').onclick=()=>changeMonth(0,true);
window.addEventListener('cloud-state',e=>{activeRules=e.detail.rules;identity=Cloud.user.id;showRuleFeedback();render();});
window.addEventListener('view-change',event=>{
  if(event.detail!=='calendar'){
    if(document.body.dataset.view==='calendar')lastCalendarMarks=visibleDateMarks();
    ++calendarSoundVersion;
    calendarSource?.stop();
    stopCalendarDrawing();
  }else if(document.body.dataset.view!=='calendar'){
    replayCalendarMarks();
    const marks=visibleDateMarks();
    if(lastCalendarMarks&&[...lastCalendarMarks].some(mark=>!marks.has(mark)))playCalendarSound('erase');
    else if(marks.size)playCalendarSound('date');
    lastCalendarMarks=null;
  }
});
window.addEventListener('pageshow',event=>{if(event.persisted)replayCalendarMarks();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
setInterval(render,60000);render();

function showRuleFeedback(){const root=$('#rule-feedback');root.replaceChildren();for(const r of activeRules){if(r.note)continue;const p=document.createElement('p');p.className=r.error?'rule-error':'rule-summary';if(r.error)p.textContent='第'+(r.index+1)+'行 · '+r.error;else{const schedule=r.kind==='once'?displayDate(r.date):r.kind==='monthly'?'每月'+r.day+'日':(r.interval===2?'每两周周':'每周')+'一二三四五六日'[r.weekday];p.textContent=r.title+' · '+schedule;p.textContent+=' · '+(CalendarRules.isMeeting(r)?'爱心':{circle:'圆圈',star:'五角星',square:'方形'}[r.shape||'circle']);if(r.interval===2)p.textContent+=' · 从'+displayDate(r.anchor)+'起';if(r.kind==='monthly'&&r.day>28)p.textContent+=' · 无该日期的月份跳过';}root.append(p);}}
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
