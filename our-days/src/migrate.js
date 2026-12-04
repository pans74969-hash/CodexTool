import {convertToExcalidrawElements,restoreElements} from '@excalidraw/excalidraw';
export function convertLegacy(prior,rules){
 const objects=prior?.objects||(rules?.text||'').split('\n').filter(Boolean).map((text,i)=>({type:'text',text,x:70,y:70+i*55,color:'#536a54'}));
 const text=convertToExcalidrawElements(objects.filter(o=>o.type!=='stroke').map(o=>({type:'text',id:o.id,x:o.x,y:o.y,text:o.text||' ',fontSize:o.type==='heading'?32:20,fontFamily:2,strokeColor:o.color||'#536a54',customData:{role:o.type==='heading'?'heading':'text'}})));
 const strokes=restoreElements(objects.filter(o=>o.type==='stroke').map(o=>({type:'freedraw',id:o.id,x:o.x,y:o.y,points:o.points,width:Math.max(...o.points.map(p=>p[0])),height:Math.max(...o.points.map(p=>p[1])),strokeColor:o.color,strokeWidth:2,pressures:[],simulatePressure:true})),null);
 return {elements:[...text,...strokes],files:{}};
}
