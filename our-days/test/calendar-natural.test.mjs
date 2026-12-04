import test from 'node:test';
import assert from 'node:assert/strict';
import '../dist/calendar-rules.js';
import {createApp} from '../lib/app.mjs';
import {mkdtemp} from 'node:fs/promises';
import os from 'node:os';import path from 'node:path';
test('natural dates support weekday, offsets and month/year boundaries',()=>{
 const cases={
  '下周六见面':'2026-12-12','下个星期六见面':'2026-12-12','本周六见面':'2026-12-05','周六见面':'2026-12-05','下下周日见面':'2026-12-20','下礼拜天见面':'2026-12-13',
  '三天后见面':'2026-12-07','两周后见面':'2026-12-18','二十五天后见面':'2026-12-29','大后天见面':'2026-12-07','昨天见面':'2026-12-03',
  '下个月15号见面':'2027-01-15','下下个月1日见面':'2027-02-01','5号见面':'2026-12-05','1号见面':'2027-01-01','月底见面':'2026-12-31','下个月底见面':'2027-01-31',
  '12月15日见面':'2026-12-15','1月2号见面':'2027-01-02','明年5月1日见面':'2027-05-01','2027/1/2见面':'2027-01-02','2027.1.2 见面':'2027-01-02','下个月二十号见面':'2027-01-20','明年五月一日见面':'2027-05-01','一个月后见面':'2027-01-04'
 };
 for(const [text,date]of Object.entries(cases)){const [rule]=CalendarRules.compile([{id:text,text}],[],'2026-12-04');assert.equal(rule.date,date,text);assert.equal(rule.title,'见面',text);}
 assert.equal(CalendarRules.compile('本周一见面',[],'2026-12-06')[0].date,'2026-11-30');
 assert.equal(CalendarRules.compile('周一见面',[],'2026-12-06')[0].date,'2026-12-07');
 assert.equal(CalendarRules.compile('下周六见面',[],'2026-12-31')[0].date,'2027-01-09');
 assert.equal(CalendarRules.compile('下个月29号见面',[],'2028-01-04')[0].date,'2028-02-29');
 assert.equal(CalendarRules.compile('一个月后见面',[],'2026-01-31')[0].date,'2026-02-28');
 assert.ok(CalendarRules.compile('下个月30号见面',[],'2026-01-04')[0].error);
 assert.ok(CalendarRules.compile('2026-02-30见面',[],'2026-01-04')[0].error);
});
test('relative expressions stay anchored by note, including after restart and reordering',()=>{
 const blocks=[{id:'a',text:'下周六见面'},{id:'b',text:'下个月15号看电影'}];
 const initial=CalendarRules.compile(blocks,[],'2026-12-04');
 const later=CalendarRules.compile([...blocks].reverse(),JSON.parse(JSON.stringify(initial)),'2027-02-01');
 assert.equal(later.find(r=>r.recordId==='a').date,'2026-12-12');
 assert.equal(later.find(r=>r.recordId==='b').date,'2027-01-15');
 const another=CalendarRules.compile([...blocks,{id:'c',text:'下周六见面'}],initial,'2026-12-14');
 assert.equal(another.find(r=>r.recordId==='c').date,'2026-12-26');
});
test('legacy unrecognized notes recover dates from history rather than today',async()=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-natural-'));
 const original=await createApp({dataDir});
 const value={elements:[{id:'old-note',type:'text',text:'下周六见面',updated:Date.parse('2026-12-04T04:00:00Z')}],files:{}};
 original.db.prepare("UPDATE documents SET value=?,updated_at=? WHERE id='board'").run(JSON.stringify(value),Date.parse('2026-12-20T04:00:00Z'));
 original.db.prepare("UPDATE documents SET value=? WHERE id='rules'").run(JSON.stringify([{source:'下周六见面',note:true,index:0}]));
 original.db.prepare('INSERT INTO board_history(value,revision,created_at) VALUES(?,?,?)').run(JSON.stringify(value),1,Date.parse('2026-12-05T04:00:00Z'));
 await original.close();
 const restarted=await createApp({dataDir});
 try{const [rule]=JSON.parse(restarted.db.prepare("SELECT value FROM documents WHERE id='rules'").get().value);assert.equal(rule.recordedOn,'2026-12-04');assert.equal(rule.date,'2026-12-12');}finally{await restarted.close();}
});
