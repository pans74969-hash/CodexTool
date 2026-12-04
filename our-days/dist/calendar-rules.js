'use strict';
(function(root){
  const dateOf=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const dayIndex=s=>{const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)/86400000;};
  const indexedDate=index=>new Date(index*86400000).toISOString().slice(0,10);
  const relativeDays={大前天:-3,前天:-2,昨天:-1,今天:0,明天:1,后天:2,大后天:3};
  const numeral=s=>{
    if(/^\d+$/.test(s))return Number(s);
    const digits={零:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9};
    let sum=0,current=0;for(const c of s){if(c==='百'||c==='十'){sum+=(current||1)*(c==='百'?100:10);current=0;}else if(c in digits)current=digits[c];else return NaN;}return sum+current;
  };
  const validCalendarDate=(y,m,d)=>{const value=String(y).padStart(4,'0')+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');return y>=1900&&y<=9999&&indexedDate(dayIndex(value))===value?value:null;};
  function naturalDate(content,base){
    content=content.replace(/^((?:今年|明年|后年|\d{4}年)?)([\d零一二两三四五六七八九十]+)月([\d零一二两三四五六七八九十]+)[日号]/,(_,prefix,m,d)=>prefix+numeral(m)+'月'+numeral(d)+'日');
    content=content.replace(/^((?:本月|当月|这个月|这月|下下个月|下下月|下个月|下月|上个月|上月)?)([零一二两三四五六七八九十]+)[日号]/,(_,prefix,d)=>prefix+numeral(d)+'日');
    const [year,month,day]=base.split('-').map(Number),index=dayIndex(base),weekday=(new Date(index*86400000).getUTCDay()+6)%7;
    const result=(match,date,error)=>({date,title:match.at(-1).trim().replace(/^要\s*(?=见面)/,''),error});
    let m=content.match(/^(大前天|大后天|前天|昨天|今天|明天|后天)\s*[，,:：、]?\s*(\S.*)$/);
    if(m)return result(m,indexedDate(index+relativeDays[m[1]]));
    m=content.match(/^(本|这|下下|下|上上|上)?(?:个)?(?:周|星期|礼拜)([一二三四五六日天1-7末])\s*[，,:：、]?\s*(\S.*)$/);
    if(m){const target=m[2]==='末'?5:/[1-7]/.test(m[2])?Number(m[2])-1:'一二三四五六日'.indexOf(m[2]==='天'?'日':m[2]);const weeks={本:0,这:0,下:1,下下:2,上:-1,上上:-2};return result(m,indexedDate(m[1]?index-weekday+weeks[m[1]]*7+target:index+(target-weekday+7)%7));}
    m=content.match(/^([\d零一二两三四五六七八九十百]+)(?:个)?(天|日|周|星期|礼拜)(后|前)\s*[，,:：、]?\s*(\S.*)$/);
    if(m){const count=numeral(m[1]),days=count*(['天','日'].includes(m[2])?1:7);if(!Number.isSafeInteger(days)||days>36500)return result(m,null,'日期间隔过大');return result(m,indexedDate(index+days*(m[3]==='后'?1:-1)));}
    m=content.match(/^([\d一二两三四五六七八九十百]+)(?:个)?(月|年)(后|前)\s*[，,:：、]?\s*(\S.*)$/);
    if(m){const count=numeral(m[1]),offset=count*(m[2]==='年'?12:1)*(m[3]==='后'?1:-1);if(!Number.isSafeInteger(offset)||Math.abs(offset)>1200)return result(m,null,'日期间隔过大');const first=new Date(Date.UTC(year,month-1+offset,1)),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();return result(m,validCalendarDate(first.getUTCFullYear(),first.getUTCMonth()+1,Math.min(day,last)));}
    m=content.match(/^(?:(\d{4})[年\/.-](\d{1,2})[月\/.-](\d{1,2})(?:日|号)?|(今年|明年|后年)(\d{1,2})月(\d{1,2})[日号]|(\d{1,2})[月\/-](\d{1,2})(?:日|号)?)\s*[，,:：、]?\s*(\S.*)$/);
    if(m){let y=m[1]?Number(m[1]):year+(m[4]?{今年:0,明年:1,后年:2}[m[4]]:0),mo=Number(m[2]||m[5]||m[7]),d=Number(m[3]||m[6]||m[8]);let date=validCalendarDate(y,mo,d);if(!m[1]&&!m[4]&&date&&date<base)date=validCalendarDate(y+1,mo,d);return result(m,date,date?null:'日期无效');}
    m=content.match(/^(本月|当月|这个月|这月|下下个月|下下月|下个月|下月|上个月|上月)?\s*(\d{1,2})[日号]\s*[，,:：、]?\s*(\S.*)$/);
    if(m){const offset=m[1]?({本月:0,当月:0,这个月:0,这月:0,下下个月:2,下下月:2,下个月:1,下月:1,上个月:-1,上月:-1}[m[1]]):Number(m[2])<day?1:0,anchor=new Date(Date.UTC(year,month-1+offset,1));const date=validCalendarDate(anchor.getUTCFullYear(),anchor.getUTCMonth()+1,Number(m[2]));return result(m,date,date?null:'该月份没有这个日期');}
    m=content.match(/^(?:(本|这|下|上)(?:个)?)?月(底|初)\s*[，,:：、]?\s*(\S.*)$/);
    if(m){const offset=m[1]==='下'?1:m[1]==='上'?-1:0;return result(m,new Date(Date.UTC(year,month-1+offset+(m[2]==='底'?1:0),m[2]==='底'?0:1)).toISOString().slice(0,10));}
    return null;
  }
  const isMeeting=rule=>/^见面(?:日)?(?:$|[\s，,:：、·（(])/.test(rule.title||'');
  function parseLine(text,startDate,recordedOn){
    const source=text.trim();if(!source)return null;
    const suffix=source.match(/(?:\s+|[（(])(?:用)?(五角星|星形|星星|方形|方框|正方形|圆圈|圆形)(?:标记|圈起来)?[）)]?$/);
    const shape=suffix?(/星/.test(suffix[1])?'star':/方/.test(suffix[1])?'square':'circle'):'circle';
    const content=suffix?source.slice(0,suffix.index).trim():source;
    const relative=naturalDate(content,recordedOn);
    if(relative||isMeeting({title:content})){
      if(relative?.error)return {source,error:relative.error,recordedOn};
      const date=relative?relative.date:recordedOn,title=relative?relative.title:content;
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
    if(/^(?:(?:本|这|下下|下|上上|上)(?:个)?(?:周|星期|礼拜)|今天|明天|后天|大后天|下个月|\d{4}[年\/.-])/.test(content))return {source,error:'日期未识别，请写清日期和事项'};
    if(!/^每/.test(source))return {source,note:true};
    return {source,error:'未识别。例：明天见面 / 每周五看电影 / 每月15日约会'};
  }
  function compile(text,previous=[],today=dateOf(new Date())){
    const blocks=typeof text==='string'?[{id:'',text}]:text;
    const lines=blocks.flatMap(block=>block.text.split('\n').map(line=>({id:block.id,line,recordedOn:block.recordedOn})));
    const seen=new Set();return lines.map(({id,line,recordedOn},index)=>{
      const source=line.trim();if(!source)return null;
      let old=previous.find(r=>r.source===source&&!r.error&&!r.recordedOn);
      const recorded=previous.find(r=>r.source===source&&!r.error&&r.recordedOn&&r.recordId===id);
      let rule=parseLine(line,old?.startDate||today,recorded?.recordedOn||recordedOn||today);
      if(rule.note)rule={...rule,recordedOn:recorded?.recordedOn||recordedOn||today};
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
