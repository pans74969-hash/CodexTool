import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../dist/meeting-sync.js';
import {ObjectBoard} from '../src/object-board.mjs';
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return{promise,resolve,reject};};
const item=(id,x=0)=>({id,type:'rectangle',x,y:0,locked:false});
const scene=(elements,revision=1)=>({elements,revision,files:{},versions:Object.fromEntries(elements.map(e=>[e.id,JSON.stringify(e)]))});

test('meeting marks appear before the network responds and survive stale polling',async()=>{
 const response=deferred();let sync;sync=new MeetingSync({send:()=>response.promise,changed:()=>{},saved:value=>sync.accept(value.meetings)});sync.accept([]);
 const saving=sync.change('2026-12-12',false,'partner');assert.equal(sync.items[0].by,'partner');assert.equal(sync.status.pending,1);
 sync.accept([]);assert.equal(sync.items.length,1);
 response.resolve({meetings:[{date:'2026-12-12',by:'partner'}]});await saving;assert.equal(sync.status.pending,0);assert.equal(sync.items.length,1);
});
test('rapid mark then cancel is ordered and the older response cannot flash the mark back',async()=>{
 const first=deferred(),second=deferred(),sent=[];let sync;sync=new MeetingSync({send:op=>{sent.push(op.clear);return op.clear?second.promise:first.promise;},changed:()=>{},saved:value=>sync.accept(value.meetings)});sync.accept([]);
 const add=sync.change('2026-12-12',false,'me'),remove=sync.change('2026-12-12',true,'me');assert.equal(sync.items.length,0);
 await Promise.resolve();assert.deepEqual(sent,[false]);first.resolve({meetings:[{date:'2026-12-12',by:'me'}]});await add;assert.equal(sync.items.length,0);
 second.resolve({meetings:[]});await remove;assert.deepEqual(sent,[false,true]);assert.equal(sync.status.pending,0);
});
test('failed optimistic meeting changes roll back and can be retried',async()=>{
 let fail=true,sync;sync=new MeetingSync({send:async()=>{if(fail)throw Error('offline');return{meetings:[]};},changed:()=>{},saved:value=>sync.accept(value.meetings)});sync.accept([{date:'2026-12-12',by:'partner'}]);
 const saving=sync.change('2026-12-12',true,'me');assert.equal(sync.items.length,0);await assert.rejects(saving,/offline/);assert.equal(sync.items.length,1);assert.equal(sync.status.failed,1);
 fail=false;await sync.retry();assert.equal(sync.items.length,0);assert.equal(sync.status.failed,0);
});
test('polling confirms a write whose network response was lost',async()=>{
 let sync;sync=new MeetingSync({send:async()=>{throw Error('response lost');},changed:()=>{},saved:()=>{}});sync.accept([]);
 await assert.rejects(sync.change('2026-12-12',false,'me'));assert.equal(sync.status.failed,1);
 sync.accept([{date:'2026-12-12',by:'me'}]);assert.equal(sync.status.failed,0);assert.equal(sync.items.length,1);
});
test('remote edits to another object merge while local changes stay immediate',()=>{
 const model=new ObjectBoard(scene([item('a'),item('b')]));model.observe([item('a',5),item('b')]);model.receive(scene([item('a'),item('b',9)],2));
 assert.deepEqual(model.elements.map(e=>e.x),[5,9]);assert.deepEqual(model.snapshot().changes.map(e=>e.id),['a']);assert.equal(model.conflicts.size,0);
});
test('a slow save response preserves edits made while it was in flight',()=>{
 const model=new ObjectBoard(scene([item('a')]));model.observe([item('a',5)]);const sent=model.snapshot();model.begin(sent);model.observe([item('a',10)]);model.receive(scene([item('a',5)],2),sent);
 assert.equal(model.elements[0].x,10);assert.equal(model.changes[0].x,10);assert.equal(model.snapshot().baseVersions.a,JSON.stringify(item('a',5)));
});
test('undo during a slow save is sent after acknowledgement instead of being lost',()=>{
 const model=new ObjectBoard(scene([item('a')]));model.observe([item('a',5)]);const sent=model.snapshot();model.begin(sent);model.observe([item('a')]);assert.equal(model.dirty.size,1);model.receive(scene([item('a',5)],2),sent);assert.equal(model.changes[0].x,0);
});
test('same-object conflicts retain local content without overwriting the remote version',()=>{
 const model=new ObjectBoard(scene([item('a'),item('b')]));model.observe([item('a',5),item('b',3)]);model.receive(scene([item('a',9),item('b')],2));
 assert.equal(model.elements[0].x,5);assert(model.conflicts.has('a'));assert.deepEqual(model.changes.map(e=>e.id),['b']);
});
test('native canvas mutations cannot mutate the save baseline or a captured request',()=>{
 const input=scene([item('a')]),model=new ObjectBoard(input);input.elements[0].x=99;assert.equal(model.base.get('a').x,0);
 const local=[item('a',5)];model.observe(local);const sent=model.snapshot();local[0].x=10;model.observe(local);assert.equal(sent.changes[0].x,5);assert.equal(model.changes[0].x,10);
});
test('normalizing key order in an acknowledged object does not create a false conflict',()=>{
 const model=new ObjectBoard(scene([]));model.observe([item('a',5)]);const sent=model.snapshot();model.begin(sent);
 const reordered={locked:false,y:0,x:5,type:'rectangle',id:'a'};model.receive(scene([reordered],2),sent);
 assert.equal(model.dirty.size,0);assert.equal(model.conflicts.size,0);
});
