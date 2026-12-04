'use strict';
(function(root){
  const dateOf=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const dayIndex=s=>{const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)/86400000;};
  const indexedDate=index=>new Date(index*86400000).toISOString().slice(0,10);
  const relativeDays={今天:0,明天:1,后天:2};
  const isMeeting=rule=>/^见面(?:日)?(?:$|[\s，,:：、·（(])/.test(rule.title||'');
  function parseLine(text,startDate,recordedOn){
    const source=text.trim();if(!source)return null;
    const suffix=source.match(/(?:\s+|[（(])(?:用)?(五角星|星形|星星|方形|方框|正方形|圆圈|圆形)(?:标记|圈起来)?[）)]?$/);
    const shape=suffix?(/星/.test(suffix[1])?'star':/方/.test(suffix[1])?'square':'circle'):'circle';
    const content=suffix?source.slice(0,suffix.index).trim():source;
    const relative=content.match(/^(今天|明天|后天)\s*[，,:：、]?\s*(\S.*)$/);
    if(relative||isMeeting({title:content})){
      const date=relative?indexedDate(dayIndex(recordedOn)+relativeDays[relative[1]]):recordedOn;
      const title=relative?relative[2].trim().replace(/^要\s*(?=见面)/,''):content;
      return {source,shape,title,kind:'once',date,startDate:date,recordedOn};
    }
    const dated=content.match(/^(\d{4})(?:年(\d{1,2})月(\d{1,2})[日号]|-(\d{1,2})-(\d{1,2}))\s*[，,:：、]?\s*(\S.*)$/);
    if(dated){
      const date=dated[1]+'-'+(dated[2]||dated[4]).padStart(2,'0')+'-'+(dated[3]||dated[5]).padStart(2,'0');
      if(date<'1900-01-01'||indexedDate(dayIndex(date))!==date)return {source,error:'日期无效'};
      return {source,shape,title:dated[6].trim(),kind:'once',date,startDate:date};
    }
    let m=content.match(/^每(?:(两|二|2)周|周|星期)(?:周|星期)?([一二三四五六日天])\s*[，,:：、]?\s*(.+)$/);
    if(m){const weekday='一二三四五六日'.indexOf(m[2]==='天'?'日':m[2]),interval=m[1]?2:1,d=new Date(startDate+'T12:00:00');d.setDate(d.getDate()+(weekday-(d.getDay()+6)%7+7)%7);return {source,shape,title:m[3].trim(),kind:'weekly',weekday,interval,startDate,anchor:dateOf(d)};}
    m=content.match(/^每月\s*(\d{1,2})\s*(?:日|号)\s*[，,:：、]?\s*(.+)$/);
    if(m&&Number(m[1])>=1&&Number(m[1])<=31)return {source,shape,title:m[2].trim(),kind:'monthly',day:Number(m[1]),startDate};
    if(!/^每/.test(source))return {source,note:true};
    return {source,error:'未识别。例：明天见面 / 每周五看电影 / 每月15日约会'};
  }
  function compile(text,previous=[],today=dateOf(new Date())){
    const blocks=typeof text==='string'?[{id:'',text}]:text;
    const lines=blocks.flatMap(block=>block.text.split('\n').map(line=>({id:block.id,line})));
    const seen=new Set();return lines.map(({id,line},index)=>{
      const source=line.trim();if(!source)return null;
      let old=previous.find(r=>r.source===source&&!r.error&&!r.recordedOn);
      const recorded=previous.find(r=>r.source===source&&!r.error&&r.recordedOn&&r.recordId===id);
      let rule=parseLine(line,old?.startDate||today,recorded?.recordedOn||today);
      if(rule.recordedOn)rule.recordId=id;
      if(!old&&!rule.note&&!rule.error&&rule.kind!=='once'){old=previous.find(r=>!r.error&&!r.note&&r.title===rule.title&&r.kind===rule.kind&&r.weekday===rule.weekday&&r.interval===rule.interval&&r.day===rule.day);if(old)rule=parseLine(line,old.startDate,today);}
      const key=rule.recordedOn?JSON.stringify([id,source]):source;
      if(seen.has(key))return {...rule,index,error:'重复规则，仅采用第一条'};seen.add(key);return {...rule,index};
    }).filter(Boolean);
  }
  function occursOn(r,date){
    if(r.note||r.error||date<r.startDate)return false;
    if(r.kind==='once')return date===r.date;
    if(r.kind==='monthly')return Number(date.slice(8))===r.day;
    const diff=dayIndex(date)-dayIndex(r.anchor);return diff>=0&&diff%(7*r.interval)===0;
  }
  function occurrences(rules,date){
    const seen=new Set();
    return rules.filter(rule=>{
      if(!occursOn(rule,date)||seen.has(rule.source))return false;
      seen.add(rule.source);
      return true;
    });
  }
  function nearestMeeting(rules,today){
    let next='',previous='';
    for(const rule of rules.filter(isMeeting)){
      if(rule.error||rule.note)continue;
      if(rule.kind==='once'){
        if(rule.date>=today){if(!next||rule.date<next)next=rule.date;}
        else if(rule.date>previous)previous=rule.date;
        continue;
      }
      const first=dayIndex(rule.startDate),current=dayIndex(today);
      // A monthly date can skip one month. Weekly intervals are shorter.
      for(let offset=0;offset<=62;offset++){
        const candidate=indexedDate(Math.max(first,current)+offset);
        if(next&&candidate>=next)break;
        if(occursOn(rule,candidate)){next=candidate;break;}
      }
      for(let offset=1;offset<=62&&current-offset>=first;offset++){
        const candidate=indexedDate(current-offset);
        if(candidate<=previous)break;
        if(occursOn(rule,candidate)){previous=candidate;break;}
      }
    }
    return next||previous;
  }
  const api={compile,occurrences,isMeeting,nearestMeeting};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CalendarRules=api;
})(typeof window!=='undefined'?window:globalThis);
