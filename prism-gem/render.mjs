import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
const n=192, size=n*n;
const count=Number(process.argv[2]||120);
function png(path, pixels, width, scale=1){
  const w=width*scale,h=pixels.length/width*scale;
  function u32(i){let b=Buffer.alloc(4);b.writeUInt32BE(i);return b}
  function chunk(key,...bytes){
    let b=Buffer.concat([Buffer.from(key),...bytes]);
    return Buffer.concat([u32(b.length-4),b,u32(crc32(b))])
  }
  const data=Buffer.alloc((4*w+1)*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let c=pixels[Math.floor(y/scale)*width+Math.floor(x/scale)];
    data.writeUInt32BE(c?c*256+255:0,y*(4*w+1)+1+4*x)
  }
  write(path,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',u32(w),u32(h),Buffer.from([8,6,0,0,0])),
    chunk('IDAT',deflateSync(data)),chunk('IEND')]))
}
function raw(i){return new Uint32Array(read('work/'+i+'.raw').buffer,0,size)}

const {round,cos,sin,PI,exp,abs,floor,min,max}=Math;
const tau=PI*2;
const mix=(a,b,f)=>{
  const ch=k=>round(((a>>k)&255)*(1-f)+((b>>k)&255)*f);
  return ch(16)<<16|ch(8)<<8|ch(0)
}
const sky=Array.from({length:24},(_,i)=>mix(0x030411,0x103d72,i/23))
const floorColors=[0x102059,0x142b72,0x16388a,0x173e97,0x2258c0,0x278afa,0x4bcfff,0x99faff];
const spark=[0x252461,0x39367f,0x5b62cc,0x8394ff,0x6edcfa,0xcaedff,0xffffff];
function scene(i,transparent=false){
  const t=tau*i/count
  let pixels=new Uint32Array(size);
  const put=(x,y,c)=>{if(x>=0&&x<n&&y>=0&&y<n)pixels[x+n*y]=c}
  function star(x,y,s,tint=0xb2f7ff){
    x=round(x); y=round(y)
    let h=round(s), w=round(s*.78)
    if(h<=0)return
    for(let a=-w;a<=w;a++)for(let b=-h;b<=h;b++){
      let u=abs(a)/(w||1), v=abs(b)/h;
      let d=Math.sqrt(u)+Math.sqrt(v);
      if(d<=1.05 || abs(a)===abs(b) && abs(a)<=s*.21){
        put(x+a,y+b,(d<.86||a===0&&b===0)?0xffffff:tint);
      }else if(s>10&&d<1.2)put(x+a,y+b,tint);
    }
  }
  if(!transparent){
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const dx=x-96,dy=y-95;
      const r=exp(-dx*dx/3800-dy*dy/3230);
      const glow=exp(-dx*dx/2170-((y-158)**2)/105);
      pixels[y*n+x]=sky[round(22*r+6*glow)];
    }
    // Fragments of coloured light under the point of the stone.
    for(let yy=-9;yy<=9;yy++)for(let xx=-57;xx<=57;xx++){
      let x=xx/(48+3*sin(t)),y=yy/7.6;
      let r=x*x+y*y;
      const stripe=(v,w)=>max(0,1-abs(v)/w)
      let b=.4*stripe(r-.27,.12)+.3*stripe(r-.81,.085)+.36*stripe(y,.25)
      for(let j=0;j<6;j++){
        let p=j*tau/6+t
        b+=stripe(x*cos(p)+y*.68*sin(p)-.24*cos(p*3+t),.105)*.4
      }
      let light=(b+.38)*exp(-r*1.97)*(.97-.12*sin(t))+.46*stripe(y,.22)*exp(-x*x*2.25)
      if(light>.19)put(96+xx,161+yy,floorColors[min(7,floor(4.6*light-.7))])
    }
    let seed=580;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647)
    for(let j=0;j<47;j++){
      let x=round(11+170*rand()),y=round(18+153*rand()), p=rand()*tau;
      if((x-96)**2+1.12*(y-86)**2<53**2||abs(y-158)<9) continue
      const brightness=(.5+.5*sin(t*(j%3+1)+p))**3;
      put(x,y+round(2*sin(p+t)),spark[round(3*brightness)])
    }
    for(let [x,y,phase,amp] of [[34,45,1,3],[149,36,4,4],[163,116,3,2],[51,136,5,3],[22,107,2,1.8],[120,25,2,1.6],[137,142,1,1.6]]){
      let s=amp*(.45+.55*cos(phase+2*t))**2;
      if(s>.8)star(x,y,s,0x778dff)
      else put(x,y,spark[round(1+2*s)])
    }
  }
  let crystal=raw(i)
  for(let k=0;k<size;k++){
    if(crystal[k]){
      let c=crystal[k];
      if(!(crystal[k-1]&&crystal[k+1]&&crystal[k-n]&&crystal[k+n])){
        if((c&255)<211)c=k%192>96?0x7175ff:0x1eabff
        else if((c&255)>247&&((c>>8)&255)>180)c=0xe3ffff
      }
      pixels[k]=c;
    }
  }
  const points=JSON.parse(read('work/'+i+'.json'))
  for(const [id,peak,r,hue] of [[5,.075,11,0xcefeff],[9,.15,6,0xa2f7ff],[2,.26,11,0xe4e4ff],[14,.36,10,0x8dffff],[7,.44,6,0x99efff],[0,.56,12,0xcfffff],[13,.67,6,0x96ffff],[15,.74,8,0x92f0ff],[3,.83,9,0xafffff],[8,.925,10,0xbcfcff]]){
    let delta=abs(i/count-peak)
    if(delta<.072){
      const s=r*cos(delta/.072*PI/2)**3
      star(points[id*2],points[id*2+1],s,hue)
    }
  }
  return pixels
}
if(import.meta.main){
let sheet=new Uint32Array(size*8);
for(let i=0;i<8;i++){
  let f=scene(Math.floor(i*count/8));
  for(let y=0;y<n;y++)sheet.set(f.subarray(y*n,(y+1)*n),((i>>2)*n+y)*4*n+i%4*n)
}
png('work/proof.png',sheet,n*4,2)
png('aquamarine.png',scene(Math.round(.26*count)),n,4)

}
export {scene,png,lzw}
// GIF89a with a single global colour table. Pixel art fits losslessly.
function lzw(data){
  const bytes=[],dict=new Map();
  let width=9,next=258,acc=0,bits=0
  function code(v){
    acc|=v<<bits;bits+=width;
    while(bits>=8){bytes.push(acc&255);acc>>>=8;bits-=8}
    if(next===1<<width&&width<12)width++;
  }
  code(256);
  let prefix=data[0];
  for(let i=1;i<data.length;i++){
    const k=(prefix<<8)|data[i],seen=dict.get(k)
    if(seen!==undefined){prefix=seen;continue}
    code(prefix);
    if(next<4096)dict.set(k,next++)
    else{code(256);dict.clear();width=9;next=258}
    prefix=data[i]
  }
  code(prefix);code(257);if(bits)bytes.push(acc&255)
  const out=[8];
  for(let i=0;i<bytes.length;i+=255)out.push(min(255,bytes.length-i),...bytes.slice(i,i+255))
  out.push(0)
  return Buffer.from(out)
}
function gif(scale){
  const w=scale*n,dim=[w&255,w>>8,w&255,w>>8];
  const palette=Buffer.alloc(768),map=new Map()
  let chunks=[Buffer.from('GIF89a'),Buffer.from([...dim,247,0,0]),palette,
              Buffer.from([33,255,11]),Buffer.from('NETSCAPE2.0'),Buffer.from([3,1,0,0,0])]
  let sheet=new Uint32Array(size*count)
  if(count%12!==0)throw Error('Expected complete rows of 12 frames')
  for(let j=0;j<count;j++){
    const i=(j+round(count*.26))%count;
    let frame=scene(i),sprite=scene(i,true)
    if(j===0)png('aquamarine-clear.png',sprite,n,4);
    for(let y=0;y<n;y++)sheet.set(sprite.subarray(y*n,(y+1)*n),(floor(j/12)*n+y)*12*n+j%12*n)
    let pixels=Buffer.alloc(w*w);
    for(let y=0;y<n;y++){
      for(let x=0;x<n;x++){
        let c=frame[y*n+x];
        if(!map.has(c)){
          palette.writeUIntBE(c,3*map.size,3);map.set(c,map.size)
        }
        const p=(y*w+x)*scale;
        pixels.fill(map.get(c),p,p+scale);
      }
      let line=y*w*scale;
      for(let k=1;k<scale;k++)pixels.copy(pixels,line+k*w,line,line+w)
    }
    chunks.push(Buffer.from([33,249,4,4,4,0,0,0,44,0,0,0,0,...dim,0]),lzw(pixels))
  }
  chunks.push(Buffer.from([59]))
  write('aquamarine.gif',Buffer.concat(chunks))
  png('aquamarine-sheet.png',sheet,n*12)
  console.log(count+' frames, '+map.size+' colours')
}
if(import.meta.main)gif(3)
