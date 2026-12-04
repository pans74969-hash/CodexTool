'use strict';
// Small local parser: only explicit dates and action phrases become board items.
function parseBoardNote(text, baseDate) {
  const format=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const shift=n=>{const d=new Date(baseDate+'T12:00:00');d.setDate(d.getDate()+n);return format(d);};
  const valid=s=>{const d=new Date(s+'T12:00:00');return !isNaN(d)&&format(d)===s;};
  const lines=text.split(/[\n。；;]/).map(s=>s.trim()).filter(Boolean),items=[];
  for(const line of lines){
    let date='',matched='',warning='';
    let m=line.match(/(?:(\d{4})[年\/-])?(\d{1,2})[月\/-](\d{1,2})(?:日|号)?/);
    if(m){const year=m[1]||baseDate.slice(0,4);date=`${year}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}`;matched=m[0];if(!valid(date)){date='';warning='日期无效，未加入看板';}}
    else if((m=line.match(/今天|明天|后天|大后天/))){matched=m[0];date=shift({'今天':0,'明天':1,'后天':2,'大后天':3}[matched]);}
    else if((m=line.match(/(下周|本周|这周|周|星期)([一二三四五六日天])/))){const d=new Date(baseDate+'T12:00:00'),weekday=(d.getDay()+6)%7,target='一二三四五六日'.indexOf(m[2]==='天'?'日':m[2]);let offset=target-weekday;if(m[1]==='下周')offset+=7;else if(['周','星期'].includes(m[1])&&offset<0)offset+=7;date=shift(offset);matched=m[0];}
    let time='';const tm=line.match(/(?:(上午|早上|下午|晚上|中午)\s*)?(\d{1,2})(?::(\d{2})|点(半|\d{1,2}分?)?)/);
    if(tm){let hour=Number(tm[2]);if(['下午','晚上'].includes(tm[1])&&hour<12)hour+=12;if(tm[1]==='中午'&&hour<11)hour+=12;const minute=tm[3]?Number(tm[3]):tm[4]==='半'?30:parseInt(tm[4]||'0',10);if(hour<=23&&minute<=59)time=String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');else warning='时间无效，未加入看板';}
    if(/不见面|不见了|取消.*见面|见面.*取消|可能|也许|要不要|如果|[?？]/.test(line)){items.push({kind:'note',text:line,warning:'待确定，仅保存笔记'});continue;}
    if(warning){items.push({kind:'note',text:line,warning});continue;}
    if(/见面/.test(line)&&date){items.push({kind:'meeting',text:line,date,time});continue;}
    if(/#待办(?:\s|$)|一起|打算|计划|想去|想做|准备|记得|要去/.test(line)){
      let title=line.replace(matched,'').replace(tm?.[0]||'\u0000','').replace(/#待办/g,'').replace(/^[，,\s]+|[，,\s]+$/g,'').trim();
      if(!title)title=line;items.push({kind:'plan',text:line,title,date,time:date?time:'',warning:time&&!date?'未识别到日期，时间未加入看板':''});
    }else items.push({kind:'note',text:line});
  }
  return items;
}
if(typeof module!=='undefined')module.exports={parseBoardNote};
