export function calendarShell(html,moods,now=new Date()){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 const [year,month]=today.split('-').map(Number),offset=(new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7,total=new Date(Date.UTC(year,month,0)).getUTCDate(),count=Math.ceil((offset+total)/7)*7;
 let cells='';for(let i=0;i<count;i++){const date=new Date(Date.UTC(year,month-1,1-offset+i)),key=date.toISOString().slice(0,10);cells+='<div class="day'+(date.getUTCMonth()!==month-1?' other':'')+(key===today?' today':'')+'"><time class="day-number" datetime="'+key+'" aria-label="'+key+'"'+(key===today?' aria-current="date"':'')+'>'+date.getUTCDate()+'</time></div>';}
 const options=Object.entries(moods).filter(([id])=>id!=='scared').map(([id,label])=>'<button type="button" class="mood-option" data-mood="'+id+'" disabled aria-pressed="false"><span class="mood-icon" data-mood="'+id+'" aria-hidden="true"></span>'+label+'</button>').join('');
 html=html.replace('<div id="mood-options" class="mood-options" role="group" aria-labelledby="mood-title"></div>','<div id="mood-options" class="mood-options" role="group" aria-labelledby="mood-title">'+options+'</div>');
 return html.replace('<h2 id="calendar-month"></h2>','<h2 id="calendar-month">'+year+'年 '+month+'月</h2>').replace('<div id="calendar-days" class="calendar-days"></div>','<div id="calendar-days" class="calendar-days">'+cells+'</div>').replace('<strong id="meeting-relative">未定</strong>','<strong id="meeting-relative">—</strong>');
}
