// CLI injects dy before game.js. Keep a single workshop alive across both scenes.
const complete = dy.deferFeedReady();
let notify, scene='feed', snapshot, current='', accepted=false, finished=false;
const cloud=createCloudProgress(()=>({version:1,gems:current}), record=>{
  if(record.version!==1 || typeof record.gems!=='string') throw Error('Unsupported archive');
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
globalThis.GemHost={
  resize(width,height){
    if(width>0 && height>0){canvasW=width;canvasH=height;layout()}
  },
  attach(callback,width,height){
    canvasW=width;canvasH=height;
    notify=callback;
    dy.onLifecycleChange(state=>{
      scene=state.scene || 'feed';
      notify('state',state.visible,scene);
      if(state.visible){layout();void cloud.start()}
    });
    dy.watchSafeArea(next=>{snapshot=next;layout()});
  },
  ready(){if(!finished){finished=true;complete()}},
  accept(){accepted=true},
  save(encoded){current=encoded;cloud.changed()}
};
