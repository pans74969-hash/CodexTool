import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../lib/app.mjs';

test('automatic object editing merges separate changes and protects occupied or stale objects',async t=>{
 const app=await createApp({dataDir:await mkdtemp(path.join(os.tmpdir(),'our-days-objects-')),leaseMs:500});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));t.after(()=>app.close());
 const origin='http://127.0.0.1:'+app.server.address().port,actors={};
 async function call(route,actor='me',method='GET',body){const auth=actors[actor],response=await fetch(origin+route,{method,headers:{Origin:origin,'Content-Type':'application/json',...(auth?{Cookie:auth.cookie,'X-CSRF-Token':auth.csrf}:{})},body:body&&JSON.stringify(body)});const data=await response.json();return{status:response.status,data,response};}
 function capture(id,result){actors[id]={csrf:result.data.csrf,cookie:result.response.headers.get('set-cookie').split(';')[0]};}
 capture('me',await call('/api/setup','me','POST',{me:{name:'甲',password:'abc123'},partner:{name:'乙',password:'def456'}}));capture('partner',await call('/api/login','partner','POST',{name:'乙',password:'def456'}));
 const clients={me:'client-me-1234567890',partner:'client-partner-123456'},element=(id,x=0)=>({id,type:'rectangle',x,y:0,width:10,height:10});let serial=0;
 function payload(actor,changes,board,retainIds=[]){return{clientId:clients[actor],mutationId:'mutation-1234567890-'+(++serial),changes,baseVersions:Object.fromEntries(changes.map(e=>[e.id,board.versions[e.id]??null])),files:{},retainIds};}
 const empty=(await call('/api/board')).data;
 let a=await call('/api/board','me','PATCH',payload('me',[element('a'),element('b')],empty));assert.equal(a.status,200);
 let b=await call('/api/board','partner','PATCH',payload('partner',[element('c')],empty));assert.equal(b.status,200);assert.equal(b.data.elements.length,3);
 const base=b.data,request=payload('me',[element('a',5)],base);a=await call('/api/board','me','PATCH',request);assert.equal(a.status,200);
 const duplicate=await call('/api/board','me','PATCH',request);assert.equal(duplicate.status,200);assert.equal(duplicate.data.revision,a.data.revision);
 b=await call('/api/board','partner','PATCH',payload('partner',[element('b',9)],base));assert.equal(b.status,200);assert.equal(b.data.elements.find(e=>e.id==='a').x,5);
 const stale=await call('/api/board','partner','PATCH',payload('partner',[element('a',99)],base));assert.equal(stale.status,409);assert.equal(stale.data.board.elements.find(e=>e.id==='a').x,5);
 assert.equal((await call('/api/board/objects','me','POST',{clientId:clients.me,ids:['a']})).status,200);
 const held=(await call('/api/board')).data;
 assert.equal((await call('/api/board','partner','PATCH',payload('partner',[element('a',10)],held))).status,409);
 const stealing=payload('partner',[element('c',10)],held,['a']);assert.equal((await call('/api/board','partner','PATCH',stealing)).status,409);
 assert.equal((await call('/api/board/objects','partner','POST',{clientId:clients.me,ids:['a']})).status,409);
 assert.equal((await call('/api/board/objects','me','POST',{clientId:'another-tab-1234567890',ids:['a']})).status,409);
 assert.equal((await call('/api/board','partner','PATCH',payload('partner',[element('c',2)],held))).status,200);
 assert.equal((await call('/api/board/lease','partner','POST',{clientId:clients.partner})).status,409);
 await call('/api/board/objects','me','DELETE',{clientId:clients.me});assert.equal((await call('/api/board/objects','partner','POST',{clientId:clients.partner,ids:['a']})).status,200);
 await new Promise(resolve=>setTimeout(resolve,550));assert.equal((await call('/api/board/objects','me','POST',{clientId:clients.me,ids:['a']})).status,200);
 const latest=(await call('/api/board')).data;assert.equal(latest.elements.find(e=>e.id==='a').x,5);assert.equal(latest.elements.find(e=>e.id==='b').x,9);
});
