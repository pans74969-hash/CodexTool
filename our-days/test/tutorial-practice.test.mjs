import test from 'node:test';
import assert from 'node:assert/strict';
import {enclosingPracticeFrame} from '../src/tutorial-practice.mjs';
const note={id:'note',type:'text',x:100,y:100,width:200,height:35};
test('practice only completes when a live frame contains the entire note',()=>{
 const partial={id:'partial',type:'frame',x:90,y:90,width:120,height:80};
 const enclosing={id:'full',type:'frame',x:80,y:80,width:250,height:90};
 assert.equal(enclosingPracticeFrame([partial],note),null);
 assert.equal(enclosingPracticeFrame([partial,enclosing],note),enclosing);
 assert.equal(enclosingPracticeFrame([{...enclosing,isDeleted:true}],note),null);
 assert.equal(enclosingPracticeFrame([{...enclosing,type:'rectangle'}],note),null);
 assert.equal(enclosingPracticeFrame([enclosing],{...note,isDeleted:true}),null);
 assert.equal(enclosingPracticeFrame([enclosing],undefined),null);
});
