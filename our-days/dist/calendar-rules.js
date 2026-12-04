'use strict';
(function(root){
  const dateOf=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const dayIndex=s=>{const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)/86400000;};
  function parseLine(text,startDate){
    const source=text.trim();if(!source)return null;
    const suffix=source.match(/(?:\s+|[（(])(?:用)?(五角星|星形|星星|方形|方框|正方形|圆圈|圆形)(?:标记|圈起来)?[）)]?$/);
    const shape=suffix?(/星/.test(suffix[1])?'star':/方/.test(suffix[1])?'square':'circle'):'circle';
    const content=suffix?source.slice(0,suffix.index).trim():source;
    let m=content.match(/^每(?:(两|二|2)周|周|星期)(?:周|星期)?([一二三四五六日天])\s*[，,:：、]?\s*(.+)$/);
    if(m){const weekday='一二三四五六日'.indexOf(m[2]==='天'?'日':m[2]),interval=m[1]?2:1,d=new Date(startDate+'T12:00:00');d.setDate(d.getDate()+(weekday-(d.getDay()+6)%7+7)%7);return {source,shape,title:m[3].trim(),kind:'weekly',weekday,interval,startDate,anchor:dateOf(d)};}
    m=content.match(/^每月\s*(\d{1,2})\s*(?:日|号)\s*[，,:：、]?\s*(.+)$/);
    if(m&&Number(m[1])>=1&&Number(m[1])<=31)return {source,shape,title:m[2].trim(),kind:'monthly',day:Number(m[1]),startDate};
    if(!/^每/.test(source))return {source,note:true};
    return {source,error:'未识别。例：每周三谈心 / 每两周周六看电影 / 每月15日约会'};
  }
  function compile(text,previous=[],today=dateOf(new Date())){
    const seen=new Set();return text.split('\n').map((line,index)=>{
      if(!line.trim())return null;let old=previous.find(r=>r.source===line.trim()&&!r.error);let rule=parseLine(line,old?.startDate||today);
      if(!old&&!rule.note&&!rule.error){old=previous.find(r=>!r.error&&!r.note&&r.title===rule.title&&r.kind===rule.kind&&r.weekday===rule.weekday&&r.interval===rule.interval&&r.day===rule.day);if(old)rule=parseLine(line,old.startDate);}
      if(seen.has(rule.source))return {...rule,index,error:'重复规则，仅采用第一条'};seen.add(rule.source);return {...rule,index};
    }).filter(Boolean);
  }
  function occurrences(rules,date){return rules.filter(r=>{
    if(r.note||r.error||date<r.startDate)return false;
    if(r.kind==='monthly')return Number(date.slice(8))===r.day;
    const diff=dayIndex(date)-dayIndex(r.anchor);return diff>=0&&diff%(7*r.interval)===0;
  });}
  const api={compile,occurrences};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CalendarRules=api;
})(typeof window!=='undefined'?window:globalThis);
