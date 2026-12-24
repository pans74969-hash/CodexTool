const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const code=fs.readFileSync(process.argv[2]+'/game.js','utf8').split("require('./douyin-scene-events.js')")[0];
let state,area,ready=0,saved;
const ctx={console,performance,setTimeout,clearTimeout,innerWidth:390,innerHeight:844,dy:{
 deferFeedReady:()=>()=>ready++,
 onLifecycleChange(fn){state=fn;fn({scene:'feed',visible:true})},
 watchSafeArea(fn){area=fn;fn({safeArea:{top:50,left:0,bottom:790,right:390},avoidAreas:[{left:330,top:50,right:390,bottom:700}]})},
 loadArchive:async()=>({ok:true,exist:true,archive:JSON.stringify({version:1,gems:'old'})}),
 saveArchive:async t=>{saved=JSON.parse(t);return {ok:true}}
}};
vm.runInNewContext(code,ctx);
const host=ctx.GemHost, events=[];
host.attach((k,...args)=>{events.push([k,...args]);if(k==='archive'){assert.equal(args[0],'old');host.accept()}});
host.ready();host.ready();assert.equal(ready,1);
const box=events.at(-1);
assert.equal(box[0],'layout');assert.ok(box[1]+box[3]<=330/390);
for(const [screen,units] of [[1,1],[3,1],[1,3],[3,3]]){
  ctx.devicePixelRatio=3;ctx.innerWidth=402*screen;ctx.innerHeight=874*screen;
  area({safeArea:{left:12*units,top:122*units,right:390*units,bottom:672*units},avoidAreas:[
    {left:340*units,right:402*units,top:375*units,bottom:790*units},
    {left:115*units,right:287*units,top:678*units,bottom:720*units}]});
  const [,x,y,w,h]=events.at(-1);
  assert.ok(w>.79 && x+w/2>.43 && x+w<=340/402+.001 && y+h/2>.43);
  console.log('402x874',screen,units,x,y,w,h)
}
ctx.innerWidth=ctx.innerHeight=791;
host.resize(1206,2373);
area({safeArea:{left:20,top:134,right:382,bottom:679},avoidAreas:[{left:322,top:362,right:382,bottom:679}]});
const [,x,y,w,h]=events.at(-1);
const width=Math.min(w*1206,h*2373*.75);
const left=(x+w/2)*1206-width/2;
assert.ok(Math.abs(left-60)<1 && Math.abs(width-906)<1);
console.log('iPhone board: left',left,'width',width);
state({scene:'detail',visible:false});state({scene:'detail',visible:true});
assert.deepEqual(events.filter(a=>a[0]==='state').map(a=>a[1]),[true,false,true]);
host.save('new');
setTimeout(()=>{assert.equal(saved.gems,'new');console.log('layout, lifecycle, ready, cloud merge scheduling OK')},50);
