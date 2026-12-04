'use strict';
globalThis.MeetingSync=class MeetingSync{
 constructor({send,changed,saved}){this.send=send;this.changed=changed;this.saved=saved;this.confirmed=[];this.pending=new Map();this.failed=new Map();this.tail=Promise.resolve();this.version=0;}
 accept(items){this.confirmed=items;for(const [date,op]of this.failed)if(op.clear?!items.some(item=>item.date===date):items.some(item=>item.date===date))this.failed.delete(date);}
 get items(){const items=new Map(this.confirmed.map(item=>[item.date,item]));for(const op of this.pending.values()){if(op.clear)items.delete(op.date);else if(!items.has(op.date))items.set(op.date,{date:op.date,by:op.by,place:''});}return [...items.values()].sort((a,b)=>a.date.localeCompare(b.date));}
 get status(){return {pending:this.pending.size,failed:this.failed.size};}
 change(date,clear,by){
  const op={date,clear,by};this.pending.set(date,op);this.failed.delete(date);this.version++;this.changed();
  const task=this.tail.then(async()=>{
   try{const value=await this.send(op);this.confirmed=value.meetings;if(this.pending.get(date)===op)this.pending.delete(date);this.version++;this.saved(value);return value;}
   catch(error){if(this.pending.get(date)===op){this.pending.delete(date);this.failed.set(date,op);}this.version++;this.changed();throw error;}
  });this.tail=task.catch(()=>{});return task;
 }
 retry(){return Promise.allSettled([...this.failed.values()].map(op=>this.change(op.date,op.clear,op.by)));}
};
