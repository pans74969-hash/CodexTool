import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {request as httpRequest} from 'node:http';
import {brotliDecompressSync,gunzipSync} from 'node:zlib';
import {createApp} from '../lib/app.mjs';
import {createBackup,restoreBackup} from '../lib/backup.mjs';

test('relative whiteboard dates stay tied to each note’s first saved day',()=>{
 const {compile,occurrences,nearestMeeting}=globalThis.CalendarRules;
 const first={id:'first-note',text:'明天见面'};
 const second={id:'second-note',text:'明天见面'};
 const initial=compile([first],[],'2026-12-04');
 const updated=compile([second,first],initial,'2026-12-06');
 assert.deepEqual(updated.map(({recordedOn,date})=>[recordedOn,date]),[
  ['2026-12-06','2026-12-07'],['2026-12-04','2026-12-05']
 ]);
 assert.equal(nearestMeeting(updated,'2026-12-06'),'2026-12-07');
 assert.deepEqual(occurrences(updated,'2026-12-05').map(rule=>rule.recordId),['first-note']);
 assert.deepEqual(compile([second,first],updated,'2026-12-08'),updated);
 assert.equal(compile('后天看电影',[],'2026-12-31')[0].date,'2027-01-02');
 const natural=compile('明天要见面',[],'2026-12-04');
 assert.equal(natural[0].title,'见面');
 assert.equal(nearestMeeting(natural,'2026-12-04'),'2026-12-05');
 const sameDay=compile('见面\n今天散步\n项目备注',[],'2026-12-04');
 assert.deepEqual(sameDay.slice(0,2).map(({recordedOn,date})=>[recordedOn,date]),[
  ['2026-12-04','2026-12-04'],['2026-12-04','2026-12-04']
 ]);
 assert.equal(sameDay[2].note,true);
 assert.deepEqual(compile('见面\n今天散步\n项目备注',sameDay,'2026-12-06'),sameDay);
 assert.equal(compile('2026-12-15 看电影',[],'2026-12-31')[0].title,'看电影');
});

test('whiteboard meetings support single dates and recurring schedules',()=>{
 const {compile,isMeeting,occurrences,nearestMeeting}=globalThis.CalendarRules;
 const rules=compile('每周三谈心\n2026年12月15日见面\n每月31日见面\n2026-02-30 见面',[],'2026-12-04');
 assert.deepEqual(occurrences(rules,'2026-12-09').map(rule=>rule.title),['谈心']);
 assert.deepEqual(occurrences(rules,'2026-12-15').filter(isMeeting).map(rule=>rule.kind),['once']);
 assert.equal(nearestMeeting(rules,'2026-12-04'),'2026-12-15');
 assert.equal(nearestMeeting(rules,'2027-02-01'),'2027-03-31');
 assert.equal(nearestMeeting(compile('2026-12-15 见面',[],'2026-12-25'),'2026-12-25'),'2026-12-15');
 assert.match(rules.at(-1).error,/日期无效/);
});

test('bundled music comes first and server tracks stream only to signed-in users',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-music-'));
 const app=await createApp({dataDir});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port;
 const setup=await fetch(origin+'/api/setup',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({me:{name:'甲',password:'abc123'},partner:{name:'乙',password:'def456'}})});
 assert.equal(setup.status,201);
 const headers={Cookie:setup.headers.get('set-cookie').split(';')[0]};
 const route='/api/background-music';
 assert.equal((await fetch(origin+route)).status,401);
 const bundled=await (await fetch(origin+route,{headers})).json();
 assert.deepEqual(bundled.map(track=>track.name),['Grrreta - 青萼时']);
 assert.equal((await fetch(origin+bundled[0].url)).status,401);
 const intro=await fetch(origin+bundled[0].url,{headers:{...headers,Range:'bytes=0-2'}});
 assert.equal(intro.status,206);
 assert.equal(await intro.text(),'ID3');
 await writeFile(path.join(dataDir,'music','Grrreta - 青萼时.mp3'),'duplicate');
 await writeFile(path.join(dataDir,'music','10-音乐.MP3'),'track two');
 await writeFile(path.join(dataDir,'music','2-音乐.mp3'),'track one');
 await writeFile(path.join(dataDir,'music','notes.txt'),'ignore');
 const tracks=await (await fetch(origin+route,{headers})).json();
 assert.deepEqual(tracks.map(track=>track.name),['Grrreta - 青萼时','2-音乐','10-音乐']);
 const localTrack=tracks[1];
 assert.equal((await fetch(origin+localTrack.url)).status,401);
 const part=await fetch(origin+localTrack.url,{headers:{...headers,Range:'bytes=0-4'}});
 assert.equal(part.status,206);
 assert.equal(part.headers.get('content-type'),'audio/mpeg');
 assert.equal(part.headers.get('content-range'),'bytes 0-4/9');
 assert.equal(await part.text(),'track');
 const head=await fetch(origin+localTrack.url,{headers,method:'HEAD'});
 assert.equal(head.headers.get('content-length'),'9');
 assert.equal(await head.text(),'');
});

test('each person logs in by name and actions use that account even with the same password',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-name-login-'));
 const app=await createApp({dataDir});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port;
 const send=(route,body,headers={},method='POST')=>fetch(origin+route,{method,headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 const people={me:{name:'甲',password:'abc123'},partner:{name:'乙',password:'abc123'}};
 assert.equal((await send('/api/setup',{...people,partner:{...people.partner,name:' 甲 '}})).status,400);
 assert.equal((await send('/api/setup',people)).status,201);
 assert.equal((await send('/api/login',{id:'me',password:'abc123'})).status,401);
 assert.equal((await send('/api/login',{name:'不存在',password:'abc123'})).status,401);
 const wrong=await send('/api/login',{name:'乙',password:'wrong'});assert.equal(wrong.status,401);assert.equal((await wrong.json()).error,'姓名或密码不正确');
 const mine=await send('/api/login',{name:'甲',password:'abc123'});assert.equal(mine.status,200);assert.equal((await mine.json()).user.id,'me');
 const hers=await send('/api/login',{name:' 乙 ',id:'me',password:'abc123'});assert.equal(hers.status,200);
 const session=await hers.json();assert.deepEqual(session.user,{id:'partner',name:'乙'});
 const headers={Cookie:hers.headers.get('set-cookie').split(';')[0],'X-CSRF-Token':session.csrf};
 const meeting=await send('/api/meetings/2026-12-12',{by:'me'},headers,'PUT');assert.equal(meeting.status,200);assert.equal((await meeting.json()).meetings[0].by,'partner');
});

test('six-character passwords work for setup, login and password changes; five are rejected',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-password-length-'));
 const app=await createApp({dataDir});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port;
 const send=(route,body,headers={})=>fetch(origin+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 const people={me:{name:'甲',password:'abc123'},partner:{name:'乙',password:'def456'}};
 assert.equal((await send('/api/setup',{...people,me:{...people.me,password:'abc12'}})).status,400);
 assert.equal((await send('/api/setup',{...people,partner:{...people.partner,password:'def45'}})).status,400);
 assert.equal((await send('/api/setup',people)).status,201);
 const login=await send('/api/login',{name:'甲',password:'abc123'});assert.equal(login.status,200);
 const session=await login.json(),headers={Cookie:login.headers.get('set-cookie').split(';')[0],'X-CSRF-Token':session.csrf};
 assert.equal((await send('/api/password',{current:'abc123',next:'new78'},headers)).status,400);
 assert.equal((await send('/api/password',{current:'abc123',next:'new789'},headers)).status,200);
 assert.equal((await send('/api/login',{name:'甲',password:'new789'})).status,200);
});

test('embedded browsers can log in using a same-origin Referer when Origin is missing',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-embedded-login-'));
 const app=await createApp({dataDir});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port;
 const send=(route,body,headers)=>fetch(origin+route,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
 const me={name:'甲',password:'abc123'};
 assert.equal((await send('/api/setup',{me,partner:{name:'乙',password:'def456'}},{Origin:origin})).status,201);
 const referer=origin+'/?from=wechat';
 for(const headers of [{Referer:referer},{Origin:'null',Referer:referer},{'Sec-Fetch-Site':'same-origin'}]){
  assert.equal((await send('/api/login',me,headers)).status,200);
 }
 for(const headers of [{},{Referer:'https://other.example/'},{Origin:'https://other.example',Referer:referer},{Referer:referer,'Sec-Fetch-Site':'cross-site'}]){
  const response=await send('/api/login',me,headers);
  assert.equal(response.status,403);
  assert.equal((await response.json()).error,'请求来源无效');
 }
 const proof=await fetch(origin+'/api/login-proof');
 assert.equal(proof.headers.get('cache-control'),'no-store');
 assert.match(proof.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
 const {token}=await proof.json(),cookie=proof.headers.get('set-cookie').split(';')[0];
 const proofHeaders={Cookie:cookie,'X-Login-Proof':token};
 assert.equal((await send('/api/login',me,{'X-Login-Proof':token})).status,403);
 assert.equal((await send('/api/login',me,{Cookie:cookie})).status,403);
 assert.equal((await send('/api/login',me,{...proofHeaders,Origin:'https://other.example'})).status,403);
 assert.equal((await send('/api/login',me,{...proofHeaders,'Sec-Fetch-Site':'cross-site'})).status,403);
 const loggedIn=await send('/api/login',me,proofHeaders);
 assert.equal(loggedIn.status,200);
 const {csrf}=await loggedIn.json(),sessionCookie=loggedIn.headers.get('set-cookie').split(';')[0];
 assert.equal((await send('/api/logout',{}, {Cookie:sessionCookie,'X-CSRF-Token':csrf})).status,200);
});

test('two-person server: auth, shared data, leases, migration and verified restore',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-test-'));
 const app=await createApp({dataDir,leaseMs:250});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
 t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port;
 const actors={};
 async function call(route,{actor,method='GET',body,headers={},raw=false,...extra}={}){
  const session=actors[actor],h={Origin:origin,...(session?{Cookie:session.cookie,'X-CSRF-Token':session.csrf}:{}),...headers};
  if(body&&!Buffer.isBuffer(body)){h['Content-Type']='application/json';body=JSON.stringify(body);}
  const response=await fetch(origin+route,{method,headers:h,body,...extra});
  const data=raw?await response.arrayBuffer():await response.json();
  return {status:response.status,data,response};
 }
 const capture=(id,result)=>{actors[id]={cookie:result.response.headers.get('set-cookie').split(';')[0],csrf:result.data.csrf};};
 const scene=()=>({elements:[{id:'note-one',type:'text',x:10,y:20,width:160,height:25,text:'每周三谈心',originalText:'每周三谈心'}],files:{}});
 await t.test('private APIs require authentication and reject cross-origin writes',async()=>{
  assert.equal((await call('/api/state')).status,401);
  assert.equal((await call('/api/setup',{method:'POST',body:{},headers:{Origin:'https://bad.example'}})).status,403);
  assert.equal((await call('/api/setup',{method:'POST',body:{me:{name:'我',password:'short'},partner:{name:'她',password:'short'}}})).status,400);
 });
 await t.test('one-time setup, password hashing, cookies and identity',async()=>{
  const first=await call('/api/setup',{method:'POST',body:{me:{name:'甲',password:'test-pass-me-123'},partner:{name:'乙',password:'test-pass-partner-123'}}});assert.equal(first.status,201);capture('me',first);
  assert.match(first.response.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  assert.equal((await call('/api/setup',{method:'POST',body:{}})).status,409);
  assert.equal((await call('/api/login',{method:'POST',body:{name:'乙',password:'wrong'}})).status,401);
  const second=await call('/api/login',{method:'POST',body:{name:'乙',password:'test-pass-partner-123'}});assert.equal(second.status,200);capture('partner',second);
  assert.equal(second.data.user.name,'乙');
  const hash=app.db.prepare('SELECT password_hash FROM users WHERE id=\'me\'').get().password_hash;assert(!hash.includes('test-pass'));assert.match(hash,/^[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.equal((await call('/api/meetings/2026-12-25',{actor:'me',method:'PUT',headers:{'X-CSRF-Token':'bad'}})).status,403);
 });
 await t.test('tutorial completion is persisted separately for each account',async()=>{
  assert.equal((await call('/api/state',{actor:'me'})).data.tutorialCompleted,false);
  assert.equal((await call('/api/state',{actor:'partner'})).data.tutorialCompleted,false);
  assert.equal((await call('/api/tutorial/complete',{method:'POST'})).status,401);
  const completed=await call('/api/tutorial/complete',{method:'POST',actor:'me',body:{user:'partner'}});
  assert.deepEqual(completed.data,{tutorialCompleted:true});
  assert.equal((await call('/api/tutorial/complete',{method:'POST',actor:'me'})).status,200);
  assert.equal((await call('/api/session?initial=1',{actor:'me'})).data.initialState.tutorialCompleted,true);
  assert.equal((await call('/api/state',{actor:'partner'})).data.tutorialCompleted,false);
 });

 await t.test('each account can change and clear only its own mood for today',async()=>{
  const initial=(await call('/api/state',{actor:'me'})).data;
  const route='/api/moods/'+initial.moodToday;
  assert.deepEqual(initial.moods,{});
  assert.equal((await call(route,{method:'PUT',body:{mood:'happy'}})).status,401);
  assert.equal((await call(route,{actor:'me',method:'PUT',body:{mood:'__proto__'}})).status,400);
  assert.equal((await call('/api/moods/2000-01-01',{actor:'me',method:'PUT',body:{mood:'happy'}})).status,409);
  assert.equal((await call(route,{actor:'me',method:'PUT',body:{mood:'happy'},headers:{'X-CSRF-Token':'bad'}})).status,403);

  const writes=await Promise.all([
   call(route,{actor:'me',method:'PUT',body:{mood:'scared',by:'partner'}}),
   call(route,{actor:'partner',method:'PUT',body:{mood:'anxious',by:'me'}})
  ]);
  assert(writes.every(result=>result.status===200&&!result.data.canMigrate));
  const saved=(await call('/api/state',{actor:'partner'})).data;
  assert.deepEqual(saved.moods[initial.moodToday],{me:'scared',partner:'anxious'});
  assert(saved.moodRevision>initial.moodRevision);
  const changed=await call(route,{actor:'me',method:'PUT',body:{mood:'tired'}});
  assert.deepEqual(changed.data.moods[initial.moodToday],{me:'tired',partner:'anxious'});
  const removed=await call(route,{actor:'me',method:'DELETE'});
  assert.deepEqual(removed.data.moods[initial.moodToday],{partner:'anxious'});
  const cleared=await call(route,{actor:'partner',method:'DELETE'});
  assert.deepEqual(cleared.data.moods,{});assert.equal(cleared.data.canMigrate,true);
 });
 await t.test('one-time migration preserves dates, moods, scene, rules and original records',async()=>{
  const moods={'2026-12-12':{me:'low',partner:'calm'}};
  const data={board:scene(),meetings:[{date:'2026-12-12',by:'me',place:''}],moods,rules:[{source:'每周三谈心',startDate:'2026-12-01'}],legacy:{notes:['kept']}};
  assert.equal((await call('/api/migrate',{actor:'me',method:'POST',body:{...data,moods:{'2026-12-12':{partner:'unknown'}}}})).status,400);
  const first=await call('/api/migrate',{actor:'me',method:'POST',body:data});assert.equal(first.status,200);assert.equal(first.data.rules[0].startDate,'2026-12-01');
  assert.equal((await call('/api/migrate',{actor:'partner',method:'POST',body:data})).status,409);
  const exp=await call('/api/export',{actor:'partner'});assert.deepEqual(exp.data.legacy,{notes:['kept']});assert.equal(exp.data.board.elements[0].text,'每周三谈心');assert.deepEqual(exp.data.state.moods,moods);
 });
 await t.test('per-date mutations share data and cannot spoof authors',async()=>{
  const next=await call('/api/meetings/2026-12-25',{actor:'partner',method:'PUT',body:{by:'me'}});assert.equal(next.status,200);assert.equal(next.data.meetings.find(m=>m.date==='2026-12-25').by,'partner');
  assert.equal((await call('/api/meetings/2026-02-30',{actor:'me',method:'PUT'})).status,400);
  const again=await call('/api/meetings/2026-12-25',{actor:'me',method:'PUT'});assert.equal(again.data.meetings.find(m=>m.date==='2026-12-25').by,'partner');
  await call('/api/meetings/2026-12-12',{actor:'partner',method:'DELETE'});assert.equal((await call('/api/state',{actor:'me'})).data.meetings.length,1);
 });
 await t.test('leases exclude other users and same-user tabs; revision checks prevent overwrite',async()=>{
  const first=await call('/api/board/lease',{actor:'me',method:'POST',body:{clientId:'tab-first-1234567890'}});assert.equal(first.status,200);
  assert.equal((await call('/api/board/lease',{actor:'partner',method:'POST',body:{clientId:'tab-partner-123456'}})).status,409);
  assert.equal((await call('/api/board/lease',{actor:'me',method:'POST',body:{clientId:'tab-other-123456789'}})).status,409);
  const save=await call('/api/board',{actor:'me',method:'PUT',headers:{'X-Edit-Lease':first.data.token},body:{...scene(),revision:first.data.board.revision}});assert.equal(save.status,200);
  assert.equal((await call('/api/board',{actor:'me',method:'PUT',headers:{'X-Edit-Lease':first.data.token},body:{...scene(),revision:first.data.board.revision}})).status,409);
  assert.equal((await call('/api/board',{actor:'partner',method:'PUT',headers:{'X-Edit-Lease':first.data.token},body:{...scene(),revision:save.data.revision}})).status,409);
  await new Promise(resolve=>setTimeout(resolve,280));
  assert.equal((await call('/api/board/lease',{actor:'partner',method:'POST',body:{clientId:'tab-partner-123456'}})).status,200);
 });
 let asset;
 await t.test('private media validates formats, deduplicates and supports byte ranges',async()=>{
  assert.equal((await call('/api/assets',{actor:'me',method:'POST',body:Buffer.from('<script>bad</script>'),headers:{'Content-Type':'audio/mpeg'}})).status,415);
  const wav=Buffer.alloc(64);wav.write('RIFF');wav.write('WAVE',8);
  const uploaded=await call('/api/assets',{actor:'me',method:'POST',body:wav,headers:{'Content-Type':'audio/wav'}});assert.equal(uploaded.status,201);asset=uploaded.data.assetId;
  assert.equal((await call('/api/assets/'+asset)).status,401);
  const part=await call('/api/assets/'+asset,{actor:'partner',headers:{Range:'bytes=0-3'},raw:true});assert.equal(part.status,206);assert.equal(Buffer.from(part.data).toString(),'RIFF');
  assert.equal((await call('/api/music',{actor:'me',method:'PUT',body:{assetId:asset,name:'测试音乐'}})).status,404);
 });
 await t.test('backup and restore verify hashes and preserve shared data, revoke sessions',async()=>{
  const snapshot=await createBackup(app.db,dataDir),destination=path.join(dataDir,'restore-check');await restoreBackup(snapshot,destination);
  const restored=new DatabaseSync(path.join(destination,'app.sqlite'));
  try{
   assert.equal(restored.prepare('SELECT count(*) n FROM users').get().n,2);
   assert.equal(restored.prepare('SELECT count(*) n FROM sessions').get().n,0);
   assert.equal(restored.prepare('SELECT count(*) n FROM meetings').get().n,1);
   const moods=JSON.parse(restored.prepare('SELECT value FROM documents WHERE id=?').get('moods').value);
   assert.deepEqual(moods['2026-12-12'],{me:'low',partner:'calm'});
  }finally{restored.close();}
  assert.equal((await readFile(path.join(destination,'assets',asset))).subarray(0,4).toString(),'RIFF');
  await writeFile(path.join(snapshot,'assets',asset),'corrupted');await assert.rejects(()=>restoreBackup(snapshot,path.join(dataDir,'bad-restore')),/校验失败/);
  await assert.rejects(()=>restoreBackup(snapshot,destination));
 });
 await t.test('password changes verify the old password and revoke existing sessions',async()=>{
  assert.equal((await call('/api/password',{actor:'me',method:'POST',body:{current:'wrong',next:'next-test-password-123'}})).status,400);
  const oldCookie=actors.me.cookie;
  const changed=await call('/api/password',{actor:'me',method:'POST',body:{current:'test-pass-me-123',next:'next-test-password-123'}});assert.equal(changed.status,200);capture('me',changed);
  assert.equal((await call('/api/state',{headers:{Cookie:oldCookie}})).status,401);
  assert.equal((await call('/api/login',{method:'POST',body:{name:'甲',password:'test-pass-me-123'}})).status,401);
  const signedIn=await call('/api/login',{method:'POST',body:{name:'甲',password:'next-test-password-123'}});assert.equal(signedIn.status,200);
  const state=await call('/api/state',{actor:'me'});assert.equal(state.data.viewer.id,'me');assert.equal(state.data.csrf,actors.me.csrf);
 });
 await t.test('repeated invalid login attempts are limited',async()=>{
  let result;for(let i=0;i<11;i++)result=await call('/api/login',{method:'POST',body:{name:'不存在',password:'bad'}});assert.equal(result.status,429);
 });
 await t.test('logout revokes the session and protected access',async()=>{assert.equal((await call('/api/logout',{actor:'me',method:'POST'})).status,200);assert.equal((await call('/api/state',{actor:'me'})).status,401);});
});

test('public binding requires HTTPS origin and a private bootstrap token',async()=>{
 await assert.rejects(()=>createApp({publicOrigin:'http://example.com',setupToken:'x'.repeat(32)}),/HTTPS/);
 await assert.rejects(()=>createApp({publicOrigin:'https://example.com',setupToken:'short'}),/SETUP_TOKEN/);
});

test('the first-page mood options and validation follow a live catalog update',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-mood-update-'));
 const publicDir=await mkdtemp(path.join(os.tmpdir(),'our-days-mood-public-'));
 const moodFile=path.join(publicDir,'moods.js');
 const initial="globalThis.CalendarMoods=Object.freeze({happy:'开心',scared:'害怕'});";
 await writeFile(moodFile,initial);
 await writeFile(path.join(publicDir,'index.html'),await readFile(new URL('../dist/index.html',import.meta.url)));
 const app=await createApp({dataDir,publicDir,eventsEnabled:false});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port;
 const headers={Origin:origin,'Content-Type':'application/json'};
 const setup=await fetch(origin+'/api/setup?initial=1',{method:'POST',headers,body:JSON.stringify({me:{name:'甲',password:'abc123'},partner:{name:'乙',password:'def456'}})});
 assert.equal(setup.status,201);
 const {csrf,initialState}=await setup.json();
 headers.Cookie=setup.headers.get('set-cookie').split(';')[0];
 headers['X-CSRF-Token']=csrf;
 const save=mood=>fetch(origin+'/api/moods/'+initialState.moodToday,{method:'PUT',headers,body:JSON.stringify({mood})});
 const original=await fetch(origin+'/moods.js');
 assert.equal(original.headers.get('cdn-cache-control'),'no-store');
 assert.equal(await original.text(),initial);
 const picker=async()=>{
  const page=await fetch(origin+'/');
  assert.equal(page.headers.get('cdn-cache-control'),'no-store');
  return [...(await page.text()).matchAll(/class="mood-option" data-mood="([^"]+)"/g)].map(match=>match[1]);
 };
 assert.deepEqual(await picker(),['happy']);
 assert.equal((await save('happy')).status,200);
 const rejected=await save('shy');
 assert.equal(rejected.status,400);
 assert.equal((await rejected.json()).error,'请选择有效的心情');
 const updated="globalThis.CalendarMoods=Object.freeze({happy:'开心',shy:'害羞',scared:'害怕'});";
 await writeFile(moodFile,updated);
 const current=await fetch(origin+'/moods.js',{headers:{'If-None-Match':original.headers.get('etag')}});
 assert.equal(current.status,200);
 assert.equal(await current.text(),updated);
 assert.deepEqual(await picker(),['happy','shy']);
 const saved=await save('shy');
 assert.equal(saved.status,200);
 assert.deepEqual((await saved.json()).moods[initialState.moodToday],{me:'shy'});
 assert.equal((await save('__proto__')).status,400);
});

test('static board resources compress and revalidate without caching private API responses',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-static-test-'));
 const app=await createApp({dataDir});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port;
 const get=(route,headers={},method='GET')=>new Promise((resolve,reject)=>{
  const request=httpRequest(origin+route,{headers,method},response=>{
   const chunks=[];
   response.on('data',chunk=>chunks.push(chunk));
   response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,body:Buffer.concat(chunks)}));
   response.on('error',reject);
  });
  request.on('error',reject);request.end();
 });

 const editor='/editor/editor.css';
 const original=await get(editor,{'Accept-Encoding':'gzip;q=0, br;q=0'});
 assert.equal(original.status,200);assert.equal(original.headers['content-encoding'],undefined);
 assert.equal(original.headers['cache-control'],'no-cache');
 const brotli=await get(editor,{'Accept-Encoding':'gzip, br'});
 assert.equal(brotli.headers['content-encoding'],'br');assert.equal(brotli.headers.vary,'Accept-Encoding');
 assert.deepEqual(brotliDecompressSync(brotli.body),original.body);
 const gzip=await get(editor,{'Accept-Encoding':'br;q=0, gzip'});
 assert.equal(gzip.headers['content-encoding'],'gzip');
 assert.deepEqual(gunzipSync(gzip.body),original.body);
 const head=await get(editor,{'Accept-Encoding':'gzip'},'HEAD');
 assert.equal(head.headers['content-length'],String(gzip.body.length));assert.equal(head.body.length,0);
 const unchanged=await get(editor,{'If-None-Match':original.headers.etag,'Accept-Encoding':'br'});
 assert.equal(unchanged.status,304);assert.equal(unchanged.headers.vary,'Accept-Encoding');assert.equal(unchanged.body.length,0);

 const site=await get('/');
 assert.match(site.body.toString(),/<main aria-busy="true" hidden inert>/);
 const frame=site.body.toString().match(/data-src="(\/editor\.html\?v=[a-f0-9]{16})"/)?.[1];
 assert.ok(frame);
 const warmModules=site.body.toString().match(/data-warm-modules="([^"]+)"/)?.[1].split(' ');
 assert.ok(warmModules?.length);
 const page=await get(frame);
 assert.equal(page.headers['cdn-cache-control'],'no-store');
 const script=page.body.toString().match(/src="(\/editor\/editor\.js\?v=[a-f0-9]{16})"/)?.[1];
 assert.ok(script);
 assert.ok(page.body.toString().includes('href="'+script+'"'));
 const editorScript=await get(script);
 assert.equal(editorScript.status,200);
 assert.equal(editorScript.headers['cdn-cache-control'],'no-store');
 const chunk=page.body.toString().match(/href="(\/editor\/chunks\/[^"]+)"/)?.[1];
 assert.ok(chunk);assert.match((await get(chunk)).headers['cache-control'],/immutable/);
 assert.ok(warmModules.includes(chunk));
 assert.ok(warmModules.every(asset=>page.body.toString().includes('href="'+asset+'"')));
 const session=await get('/api/session',{'Accept-Encoding':'br'});
 assert.equal(session.headers['cache-control'],'no-store');assert.equal(session.headers['content-encoding'],undefined);
 const attachment=await get('/api/assets/'+'0'.repeat(64),{'Accept-Encoding':'br'});
 assert.equal(attachment.status,401);assert.equal(attachment.headers['cache-control'],'no-store');
});

test('origin diagnostics are opt-in, uncached and omit private request data',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-origin-diagnostic-'));
 const app=await createApp({dataDir,publicOrigin:'https://pair.example',setupToken:'test-token-'.repeat(4)});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port;
 const log=t.mock.method(console,'info',()=>{});
 const health=await fetch(origin+'/api/health');
 assert.equal(health.headers.get('server-timing'),null);
 assert.deepEqual(await health.json(),{ok:true});
 const editor=await fetch(origin+'/editor.html');
 const editorHtml=await editor.text(),etag=editor.headers.get('etag');
 assert.equal(editor.headers.get('server-timing'),null);
 const id='a17cb42f8e192b',ray='a64bc17f7a61d4d1-AMS';
 const probe=await new Promise((resolve,reject)=>{
  const request=httpRequest(origin+'/editor.html?diag='+id+'&other=private-query',{headers:{
   Host:'pair.example','If-None-Match':etag,'CF-Ray':ray,Cookie:'our_days_session=private-cookie'
  }},res=>{
   let body='';res.setEncoding('utf8');
   res.on('data',chunk=>{body+=chunk;});
   res.on('end',()=>resolve({status:res.statusCode,headers:new Headers(res.headers),body}));
   res.on('error',reject);
  });
  request.on('error',reject);request.end();
 });
 assert.equal(probe.status,200);
 assert.equal(probe.headers.get('x-our-days-diagnostic'),id);
 assert.equal(probe.headers.get('cache-control'),'no-store');
 assert.equal(probe.headers.get('cdn-cache-control'),'no-store');
 assert.match(probe.headers.get('server-timing'),/^our-days-node;dur=\d+\.\d{2}$/);
 assert.equal(probe.body,editorHtml);
 const healthProbe=await fetch(origin+'/api/health?diag=ab1234dc5678');
 assert.match(healthProbe.headers.get('server-timing'),/^our-days-node;dur=\d+\.\d{2}$/);
 assert.deepEqual(await healthProbe.json(),{ok:true});
 const session=await fetch(origin+'/api/session?diag='+id);
 assert.equal(session.headers.get('server-timing'),null);
 assert.equal(log.mock.callCount(),2);
 const [message,serialized]=log.mock.calls[0].arguments;
 assert.equal(message,'Origin timing');
 const entry=JSON.parse(serialized);
 assert.deepEqual(Object.keys(entry).sort(),['cfRay','finishMs','headersMs','id','route','status']);
 assert.equal(entry.id,id);
 assert.equal(entry.route,'/editor.html');
 assert.equal(entry.cfRay,ray);
 assert.ok(entry.finishMs>=entry.headersMs);
});

test('production setup checks the bootstrap secret and issues Secure cookies',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-public-test-')),secret='test-bootstrap-secret-'.repeat(3);
 const app=await createApp({dataDir,publicOrigin:'https://pair.example',setupToken:secret});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port,body=JSON.stringify({me:{name:'甲',password:'test-me-password'},partner:{name:'乙',password:'test-partner-password'}});
 const headers={Host:'pair.example',Origin:'https://pair.example','Content-Type':'application/json','X-Setup-Token':'wrong'};
 const setup=()=>new Promise((resolve,reject)=>{const req=httpRequest(base+'/api/setup',{method:'POST',headers},res=>{res.resume();res.on('end',()=>resolve({status:res.statusCode,headers:res.headers}));});req.on('error',reject);req.end(body);});
 assert.equal((await setup()).status,403);
 headers['X-Setup-Token']=secret;
 const created=await setup();assert.equal(created.status,201);assert.match(created.headers['set-cookie'][0],/; Secure/);
 assert.equal((await fetch(base+'/api/health')).status,200);
});


test('public trial keeps setup local, preserves CSRF and uses secure public cookies',async t=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-tunnel-test-'));
 const app=await createApp({dataDir,publicOrigin:'https://pair.trycloudflare.com',setupToken:'x'.repeat(48),localSetupOnly:true,eventsEnabled:false});
 await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const port=app.server.address().port,localOrigin='http://127.0.0.1:'+port;
 const send=(route,headers={},method='GET',input)=>new Promise((resolve,reject)=>{const req=httpRequest(localOrigin+route,{method,headers},res=>{const parts=[];res.on('data',part=>parts.push(part));res.on('end',()=>{const text=Buffer.concat(parts).toString();resolve({status:res.statusCode,headers:res.headers,data:text?JSON.parse(text):null});});});req.on('error',reject);req.end(input&&JSON.stringify(input));});
 const publicHeaders={Host:'pair.trycloudflare.com',Origin:'https://pair.trycloudflare.com','Content-Type':'application/json','CF-Connecting-IP':'203.0.113.1'};
 assert.equal((await send('/api/session',publicHeaders)).data.setupAllowed,false);
 const input={me:{name:'甲',password:'trial-me-password'},partner:{name:'乙',password:'trial-partner-password'}};
 assert.equal((await send('/api/setup',publicHeaders,'POST',input)).status,403);
 assert.equal((await send('/api/session',{...publicHeaders,Host:'127.0.0.1:'+port})).status,403);
 const local=await send('/api/setup',{Origin:localOrigin,'Content-Type':'application/json'},'POST',input);assert.equal(local.status,201);assert(!local.headers['set-cookie'][0].includes('; Secure'));
 const login=await send('/api/login',publicHeaders,'POST',{name:'甲',password:'trial-me-password'});assert.equal(login.status,200);assert.match(login.headers['set-cookie'][0],/; Secure/);
 publicHeaders.Cookie=login.headers['set-cookie'][0].split(';')[0];publicHeaders['X-CSRF-Token']=login.data.csrf;
 assert.equal((await send('/api/state',publicHeaders)).data.realtime,false);
 assert.equal((await send('/api/events',publicHeaders)).status,204);
 assert.equal((await send('/api/meetings/2026-12-12',{...publicHeaders,Origin:localOrigin},'PUT')).status,403);
 assert.equal((await send('/api/meetings/2026-12-12',publicHeaders,'PUT')).status,200);
});
test('persistent sessions renew without changing identity or CSRF, survive restart, and expire correctly',async()=>{
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'our-days-session-'));
 let app=await createApp({dataDir});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
 let origin='http://127.0.0.1:'+app.server.address().port;
 try{
  const setup=await fetch(origin+'/api/setup',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({me:{name:'甲',password:'abc123'},partner:{name:'乙',password:'def456'}})});
  const cookie=setup.headers.get('set-cookie').split(';')[0],session=await setup.json();assert.match(setup.headers.get('set-cookie'),/Max-Age=7776000/);
  app.db.prepare('UPDATE sessions SET expires=?').run(Date.now()+86400000);
  const renewed=await fetch(origin+'/api/session',{headers:{Cookie:cookie}}),value=await renewed.json();assert.equal(value.user.id,'me');assert.equal(value.csrf,session.csrf);assert.match(renewed.headers.get('set-cookie'),/Max-Age=7776000/);
  assert(app.db.prepare('SELECT expires FROM sessions').get().expires>Date.now()+89*86400000);
  await app.close();app=await createApp({dataDir});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+app.server.address().port;
  assert.equal((await fetch(origin+'/api/state',{headers:{Cookie:cookie}})).status,200);
  app.db.prepare('UPDATE sessions SET expires=?').run(Date.now()-1);
  const expired=await fetch(origin+'/api/session',{headers:{Cookie:cookie}});assert.equal((await expired.json()).user,null);assert.equal(expired.headers.get('set-cookie'),null);
  assert.equal((await fetch(origin+'/api/state',{headers:{Cookie:cookie}})).status,401);
 }finally{await app.close();}
});
