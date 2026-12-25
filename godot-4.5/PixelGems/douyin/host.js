// CLI injects dy before game.js. Keep a single workshop alive across both scenes.
const complete = dy.deferFeedReady();
const splitMusic=false;
const bedRange=null;
// One decoded loop on the device audio clock. No per-frame scheduling of PCM.
let ctx, bed, gain, source, fallback, startedAt=0, offset=0, target=.84;
let requested=false, interrupted=false;
function pauseBed(){
  if(!source) return;
  offset=(ctx.currentTime-startedAt)%bed.duration;
  const old=source;
  source=null;
  try { old.stop(); old.disconnect() } catch {}
}
function setBedGain(){
  if(!gain) return;
  const volume=gain.gain;
  if(typeof volume.setTargetAtTime==='function'){
    volume.setTargetAtTime(target,ctx.currentTime,.055);
  } else volume.value=target;
}
function useEngine(){
  pauseBed();
  bed=null;
  if(gain && gain.disconnect) gain.disconnect();
  gain=null;
  const bytes=fallback;
  fallback=null;
  if(bytes) notify('music_pack',bytes);
}
function playBed(){
  if(!visible || interrupted || !requested || !bed || source) return;
  try {
    if(ctx.state==='suspended' && ctx.resume) {
      const resumed=ctx.resume();
      if(resumed && resumed.catch) resumed.catch(()=>{if(source) useEngine()});
    }
    source=ctx.createBufferSource();
    source.buffer=bed;
    source.loop=true;
    source.connect(gain);
    if(gain.gain.cancelScheduledValues) gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.value=0;
    setBedGain();
    startedAt=ctx.currentTime-offset;
    source.start(0,offset);
    musicReady=true;
  } catch { useEngine() }
}
async function loadBed(bytes){
  fallback=bytes;
  try {
    if(!bedRange || !dy.getAudioContext || bytes.length<bedRange[1]) return useEngine();
    if(!ctx) ctx=dy.getAudioContext();
    const decoded=await ctx.decodeAudioData(bytes.slice(...bedRange).buffer);
    if(!decoded || !(decoded.duration>0)) throw Error('No soundtrack');
    gain=ctx.createGain();
    gain.connect(ctx.destination);
    bed=decoded;
    musicReady=true;
    playBed();
  } catch { useEngine() }
}
// The facet animation follows a single decoded performance. If the device
// is still preparing it on tap, Godot plays the same MP3 for this whole pass.
let melody, melodyNode, melodyGain, melodyStart=0, melodyOffset=0, melodyActive=false, paused=false;
async function preparePhrase(encoded){
  if(melody || !dy.getAudioContext) return;
  try {
    if(!ctx) ctx=dy.getAudioContext();
    const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const data=encoded.replace(/=+$/,'');
    const bytes=new Uint8Array(Math.floor(data.length*3/4));
    let value=0, bits=0, n=0;
    for(let i=0;i<data.length;i++){
      value=(value<<6)|alphabet.indexOf(data[i]);
      bits+=6;
      if(bits>=8){bits-=8;bytes[n++]=value>>bits}
    }
    const clip=await ctx.decodeAudioData(bytes.buffer);
    if(!clip || Math.abs(clip.duration-5.56)>.1) return;
    melodyGain=ctx.createGain();
    melodyGain.connect(ctx.destination);
    melody=clip;
  } catch { melody=null }
}
function phraseTime(){
  if(!melodyActive) return -1;
  if(paused || interrupted || !visible) return -2;
  return melodyNode ? Math.max(0,ctx.currentTime-melodyStart) : melodyOffset;
}
function pauseMelody(){
  if(!melodyNode) return;
  melodyOffset=Math.max(0,ctx.currentTime-melodyStart);
  const node=melodyNode;
  melodyNode=null;
  try {node.stop();node.disconnect()} catch {}
}
function stopPhrase(){
  pauseMelody();
  melodyOffset=0;
  melodyActive=false;
}
function resumeMelody(){
  if(!melodyActive || melodyNode || interrupted || paused || !visible) return;
  if(melodyOffset>=melody.duration){stopPhrase();return}
  try {
    const node=ctx.createBufferSource();
    node.buffer=melody;
    node.connect(melodyGain);
    // Resume in the middle of a decay without a step from zero.
    const volume=melodyGain.gain;
    if(melodyOffset>0 && volume.setValueAtTime && volume.linearRampToValueAtTime){
      if(volume.cancelScheduledValues) volume.cancelScheduledValues(ctx.currentTime);
      volume.setValueAtTime(0,ctx.currentTime);
      volume.linearRampToValueAtTime(melodyLevel,ctx.currentTime+.012);
    }
    node.onended=()=>{if(melodyNode===node){melodyNode=null;melodyActive=false;node.disconnect()}};
    melodyStart=ctx.currentTime-melodyOffset;
    node.start(0,melodyOffset);
    melodyNode=node;
  } catch {stopPhrase()}
}
let melodyLevel=1;
let loadingMusic=false, musicReady=false, visible=false, attempts=0;
async function prepareMusic(){
  if(!splitMusic || !finished || !visible || musicReady || loadingMusic) return;
  loadingMusic=true;
  try {
    const bytes=await dy.godot.loadPackageFile('detail','detail/detail.bin');
    await loadBed(new Uint8Array(bytes));
    if(!musicReady) throw Error('Music mount failed');
  } catch(e) {
    if(++attempts<3) setTimeout(prepareMusic,attempts*600);
    else console.error('[GemHost] music package unavailable',String(e));
  } finally { loadingMusic=false }
}
let notify, scene='feed', snapshot, current='', accepted=false, finished=false;
let vibration=true,vibrationChanged=false;
const cloud=createCloudProgress(()=>({version:1,gems:current,vibration}), record=>{
  if(record.version!==1 || typeof record.gems!=='string') throw Error('Unsupported archive');
  if(!vibrationChanged && typeof record.vibration==='boolean'){
    vibration=record.vibration;
    notify('vibration',vibration);
  }
  if(!record.gems) return; // Preference saved before collecting the first gem.
  accepted=false;
  const local=current;
  if(!local) current=record.gems;
  notify('archive',record.gems);
  if(!accepted) throw Error('Invalid gem collection');
});
let canvasW=0,canvasH=0;
function layout(){
  // iOS can expose innerWidth == innerHeight. Use the actual Godot surface.
  const ratio=globalThis.devicePixelRatio || 1;
  const w=canvasW>0 ? canvasW/ratio : globalThis.innerWidth;
  const h=canvasH>0 ? canvasH/ratio : globalThis.innerHeight;
  if(!(w>0 && h>0)) return;
  // SDK rectangles may be expressed in screen points or backing pixels.
  const a=snapshot?.safeArea;
  const dpr=ratio;
  let unit=1;
  if(a && dpr>1){
    if(a.right>w*1.1 || a.bottom>h*1.1) unit=1/dpr;
    else if(a.right*dpr<=w*1.03 && a.bottom*dpr<=h*1.03 && a.right*dpr>=w*.72) unit=dpr;
  }
  const transformRect=b=>({left:b.left*unit,right:b.right*unit,top:b.top*unit,bottom:b.bottom*unit});
  const regions=resolveSafeRegions({left:0,top:0,right:w,bottom:h},snapshot,scene,{transformRect});
  const {safe,avoids}=regions;
  // Fit the 3:4 board itself, rather than maximizing empty rectangular area.
  let r,score=-Infinity;
  const edges=[safe.left,safe.right];
  for(const b of avoids) edges.push(Math.max(safe.left,b.left),Math.min(safe.right,b.right));
  edges.sort((a,b)=>a-b);
  for(const left of edges) for(const right of edges){
    if(right<=left) continue;
    const blocks=avoids.filter(b=>b.right>left && b.left<right).sort((a,b)=>a.top-b.top);
    let top=safe.top;
    for(const b of [...blocks,{top:safe.bottom,bottom:safe.bottom}]){
      const bottom=Math.min(b.top,safe.bottom);
      const width=Math.min(right-left,(bottom-top)*.75);
      if(width>0){
        const x=Math.max(left,Math.min((w-width)/2,right-width));
        const rank=width-.18*Math.abs(x+width/2-w/2)-.08*Math.abs((top+bottom-h)/2);
        if(rank>score){score=rank;r={left:x,right:x+width,top,bottom}}
      }
      top=Math.max(top,b.bottom);
    }
  }
  if(r) notify('layout',r.left/w,r.top/h,(r.right-r.left)/w,(r.bottom-r.top)/h);
}
let entering=false;
async function enterWorkshop(){
  if(entering || !visible || scene!=='feed') return;
  entering=true;
  try {
    const result=await dy.enterDetail();
    if(result===false || result?.ok===false) entering=false;
  } catch { entering=false }
  if(entering) setTimeout(()=>{entering=false},1500);
}
globalThis.GemHost={
  enterWorkshop,
  preparePhrase,phraseTime,stopPhrase,
  startPhrase(level){
    if(!melody || !visible || interrupted || ctx.state==='suspended') return false;
    stopPhrase();
    paused=false;
    melodyLevel=level;
    if(melodyGain.gain.cancelScheduledValues) melodyGain.gain.cancelScheduledValues(ctx.currentTime);
    melodyGain.gain.value=level;
    melodyActive=true;
    resumeMelody();
    return !!melodyNode;
  },
  pausePhrase(value){paused=value;if(value) pauseMelody();else resumeMelody()},
  startBed(){
    requested=true;
    playBed();
  },
  bedGain(value){target=value;setBedGain()},
  stopBed(){requested=false;pauseBed();offset=0},
  setVibration(value){
    vibration=!!value;
    vibrationChanged=true;
    cloud.changed();
  },
  pulse(){
    if(!visible || !vibration) return;
    if(typeof dy.vibrateShort==='function'){
      try { dy.vibrateShort({fail(){}}) } catch {}
    }
  },
  resize(width,height){
    if(width>0 && height>0){canvasW=width;canvasH=height;layout()}
  },
  attach(callback,width,height){
    canvasW=width;canvasH=height;
    notify=callback;
    if(dy.onAudioInterruptionBegin && dy.onAudioInterruptionEnd){
      dy.onAudioInterruptionBegin(()=>{interrupted=true;pauseBed();pauseMelody()});
      dy.onAudioInterruptionEnd(()=>{interrupted=false;playBed();resumeMelody()});
    }
    dy.onLifecycleChange(state=>{
      entering=false;
      scene=state.scene || 'feed';
      visible=state.visible;
      if(visible){playBed();resumeMelody()} else {pauseBed();pauseMelody()}
      notify('state',state.visible,scene);
      if(state.visible){layout();void cloud.start();void prepareMusic()}
    });
    dy.watchSafeArea(next=>{snapshot=next;layout()});
  },
  ready(){if(!finished){finished=true;complete();void prepareMusic()}},
  musicLoaded(){musicReady=true},
  accept(){accepted=true},
  save(encoded){current=encoded;cloud.changed()}
};
