const stable=value=>value&&typeof value==='object'?(Array.isArray(value)?value.map(stable):Object.fromEntries(Object.keys(value).sort().filter(key=>value[key]!==undefined).map(key=>[key,stable(value[key])]))):value;
const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
export class ObjectBoard{
 constructor(board){this.reset(board);}
 reset(board){this.remote=structuredClone(board);this.base=new Map(board.elements.map(e=>[e.id,structuredClone(e)]));this.versions={...board.versions};this.elements=structuredClone(board.elements);this.dirty=new Set();this.conflicts=new Set();this.sending=new Set();}
 observe(elements){this.elements=structuredClone(elements);for(const e of this.elements){if(same(e,this.base.get(e.id))&&!this.sending.has(e.id)){this.dirty.delete(e.id);this.conflicts.delete(e.id);}else this.dirty.add(e.id);}}
 begin(snapshot){for(const e of snapshot.changes)this.sending.add(e.id);}
 reject(snapshot){for(const e of snapshot?.changes||[])this.sending.delete(e.id);}
 receive(board,ack){
  const local=new Map(this.elements.map(e=>[e.id,e])),sent=new Map((ack?.changes||[]).map(e=>[e.id,e]));this.reject(ack);
  for(const e of board.elements){
   const id=e.id,current=local.get(id),acknowledged=sent.has(id)&&same(sent.get(id),e);
   if(!this.dirty.has(id)||acknowledged||same(current,e)&&!this.sending.has(id)){
    this.base.set(id,structuredClone(e));this.versions[id]=board.versions[id];this.conflicts.delete(id);
    if(!this.dirty.has(id)||same(current,e)){local.set(id,structuredClone(e));this.dirty.delete(id);}
   }else if((this.versions[id]??null)!==(board.versions[id]??null))this.conflicts.add(id);
  }
  this.remote=board;this.elements=[...local.values()].sort((a,b)=>typeof a.index==='string'&&typeof b.index==='string'?(a.index<b.index?-1:a.index>b.index?1:0):0);return this.elements;
 }
 get changes(){return this.elements.filter(e=>this.dirty.has(e.id)&&!this.conflicts.has(e.id));}
 snapshot(){const changes=this.changes;return {changes,baseVersions:Object.fromEntries(changes.map(e=>[e.id,this.versions[e.id]??null]))};}
 draft(owner,files){return {version:2,owner,revision:this.remote.revision,elements:this.elements,baseElements:[...this.base.values()],baseVersions:this.versions,files:Object.keys(files||{}),createdAt:Date.now()};}
}
