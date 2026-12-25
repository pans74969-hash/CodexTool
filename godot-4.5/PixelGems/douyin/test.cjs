const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const code=fs.readFileSync(process.argv[2]+'/game.js','utf8').split("require('./douyin-scene-events.js')")[0];
let state,area,ready=0,saved,loads=0,mounted=0;
const split=fs.existsSync(process.argv[2]+'/detail/detail.bin');
async function checkMusic(fail){
 let state,interrupt,resume,starts=[],stops=0,mounts=0,decodes=0,ramps=[];
 const pack=fs.readFileSync(process.argv[2]+'/detail/detail.bin');
 const track=fs.readFileSync(process.argv[2]+'-src/assets/quiet_workshop.mp3');
 const melody=fs.readFileSync(process.argv[2]+'-src/assets/marimba.mp3');
 const context={
  currentTime:1, destination:{},
  async decodeAudioData(data){
   if(melody.equals(Buffer.from(data))){
    if(fail) throw Error('unsupported');
    return {duration:5.56}
   }
   decodes++;assert.ok(track.equals(Buffer.from(data)));
   if(fail) throw Error('unsupported');
   return {duration:48}
  },
  createGain(){return {connect(){},gain:{
   setTargetAtTime(){},cancelScheduledValues(){},setValueAtTime(v){this.value=v},
   linearRampToValueAtTime(v,t){ramps.push([this.value,v,t-context.currentTime])}
  }}},
  createBufferSource(){return {connect(){},disconnect(){},stop(){stops++},start(t,pos){
   assert.equal(!!this.loop,this.buffer.duration===48);starts.push(pos)
  }}}
 };
 const env={...ctx,dy:{...ctx.dy,
  deferFeedReady:()=>()=>{}, godot:{async loadPackageFile(){return pack}},
  getAudioContext:()=>context,onLifecycleChange(fn){state=fn;fn({visible:true})},
  onAudioInterruptionBegin(fn){interrupt=fn},onAudioInterruptionEnd(fn){resume=fn},
  watchSafeArea(){},loadArchive:async()=>({ok:true,exist:false})
 }};
 vm.runInNewContext(code,env);
 const app=env.GemHost;
 app.attach((event)=>{if(event==='music_pack'){mounts++;app.musicLoaded()}});
 app.ready();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(decodes,1);assert.equal(starts.length,0);
 app.startBed();app.startBed();app.bedGain(.65);
 context.currentTime=5;state({visible:false});resume();state({visible:true});
 context.currentTime=6;interrupt();resume();app.stopBed();
 assert.deepEqual(starts,fail?[]:[0,4,5]);
 assert.equal(stops,starts.length);assert.equal(mounts,Number(fail));
 starts=[];
 await app.preparePhrase(melody.toString('base64'));
 assert.equal(app.startPhrase(.79),!fail);
 if(!fail){
  context.currentTime+=1.25;assert.equal(app.phraseTime(),1.25);
  interrupt();context.currentTime+=2;assert.equal(app.phraseTime(),-2);
  resume();assert.equal(app.phraseTime(),1.25);
  context.currentTime+=.5;app.pausePhrase(true);
  context.currentTime+=1;app.pausePhrase(false);
  assert.equal(app.phraseTime(),1.75);
  assert.equal(ramps.length,2);
  for(const [from,to,duration] of ramps){
   assert.equal(from,0);assert.equal(to,.79);assert.ok(Math.abs(duration-.012)<1e-6);
  }
  assert.deepEqual(starts,[0,1.25,1.75]);app.stopPhrase();
 }
 assert.equal(app.phraseTime(),-1);
 console.log('Soundtrack loop, pause, resume and fallback OK',fail);
}
const ctx={console,performance,setTimeout,clearTimeout,innerWidth:390,innerHeight:844,dy:{
 deferFeedReady:()=>()=>ready++,
 godot:{async loadPackageFile(name,path){
   assert.equal(ready,1);assert.equal(name,'detail');loads++;
   return fs.readFileSync(process.argv[2]+'/'+path)
 }},
 onLifecycleChange(fn){state=fn;fn({scene:'feed',visible:true})},
 watchSafeArea(fn){area=fn;fn({safeArea:{top:50,left:0,bottom:790,right:390},avoidAreas:[{left:330,top:50,right:390,bottom:700}]})},
 loadArchive:async()=>({ok:true,exist:true,archive:JSON.stringify({version:1,gems:'old'})}),
 saveArchive:async t=>{saved=JSON.parse(t);return {ok:true}}
}};
vm.runInNewContext(code,ctx);
const host=ctx.GemHost, events=[];
host.attach((k,...args)=>{
  events.push([k,...args]);
  if(k==='archive'){assert.equal(args[0],'old');host.accept()}
  if(k==='music_pack'){assert.equal(Buffer.from(args[0]).toString('ascii',0,4),'GDPC');host.musicLoaded();mounted++}
});
host.ready();host.ready();assert.equal(ready,1);
const box=events.at(-1);
let requests=0;
ctx.dy.enterDetail=()=>{requests++};
host.enterWorkshop();host.enterWorkshop();
assert.equal(requests,1);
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
host.pulse(); // Unsupported device.
let pulses=0;
ctx.dy.vibrateShort=()=>pulses++;
host.pulse();
state({scene:'detail',visible:false});host.pulse();
state({scene:'detail',visible:true});host.pulse();
host.enterWorkshop();assert.equal(requests,1);
assert.equal(pulses,2);
let longPulses=0;
ctx.dy.vibrateLong=()=>longPulses++;
host.pulse();
host.setVibration(false);
host.pulse();
assert.equal(longPulses,0);assert.equal(pulses,3);
ctx.dy.vibrateShort=()=>{throw Error('disabled')};
host.pulse();
assert.deepEqual(events.filter(a=>a[0]==='state').map(a=>a[1]),[true,false,true]);
host.save('new');
if(split) Promise.all([checkMusic(false),checkMusic(true)]).catch(e=>{console.error(e);process.exitCode=1});
setTimeout(()=>{assert.equal(saved.gems,'new');assert.equal(saved.vibration,false);assert.equal(loads,Number(split));assert.equal(mounted,loads);console.log('layout, lifecycle, ready, package and cloud merge scheduling OK')},50);
