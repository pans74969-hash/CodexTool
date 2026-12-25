import {scene,png,lzw} from './render.mjs'
import {stageLight,assemble,proof} from './basalt.mjs'
import {chisel,shock} from './shatter.mjs'
import {readFileSync as read, writeFileSync as write} from 'node:fs'
const {sin,cos,atan2,PI,hypot,floor,ceil,min,max,round,abs}=Math
const N=192,L=N*N
const raw=i=>new Uint32Array(read('work/cut/'+i+'.raw').buffer)
const blank=raw(0)
const path=JSON.parse(read('work/cut/lines.json'))
const color=s=>s.split(' ').map(c=>parseInt(c,16))
const metal=color('081127 16223b 2a3857 465d80 798fb0 b6d9ee e3faff ffffff')
const blade=color('122042 2d456e 516798 728db6 9ebddb cdefff ffffff')
const brass=color('46212a 77402e ab5e29 e48c30 ffc861 fff0a9 ffffe2')
const ice=color('1953db 009fff 08ceff 2cf3ff 88fffd d3ffff ffffff')
const put=(b,x,y,c)=>{x=round(x);y=round(y);if(x>=0&&x<N&&y>=0&&y<N)b[y*N+x]=c}
function glint(b,x,y,r){
  for(let a=-r;a<=r;a++)for(let j=-r;j<=r;j++){
    if((abs(a)+1)*(abs(j)+1)<=r+1)put(b,x+a,y+j,abs(a)+abs(j)<r*.7?0xffffff:0x88fffd)
  }
}
function wheel(b,x,y,nx,ny,t){
  let cx=x+nx*13,cy=y+ny*13
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    let a=i-cx,v=j-cy,h=a*nx+v*ny,s=a*ny-v*nx
    if(h<3||abs(s)>6.6)continue
    let band=h<19||abs(h-24)<1.5
    let grade=abs(s)>5.7?0:s< -4?2:s<1?3:s<3?5:2
    if(h>26&&((h+s*.32)%6)<1.5)grade=1
    put(b,i,j,(band?brass:metal)[grade])
  }
  for(let i=-15;i<=15;i++)for(let j=-15;j<=15;j++){
    let r=hypot(i,j),angle=atan2(j,i),a=angle-t*.51
    if(r>14.5)continue
    let l=-cos(angle-.96),spark=cos(angle*2-1.4),sheen=round(3+spark*1.7+cos(a*11)*.45)
    let c=blade[sheen]
    if(r>13.52&&sin(18*a)<.22)continue
    if(r>12.2)c=blade[l>.4?6:l>-.45?5:3]
    else if(r>11.3)c=metal[1]
    else if(r>10)c=blade[5]
    else if(r>8.2&&cos(6*a)>.83)c=metal[2]
    else if(r<7.3)c=metal[1]
    if(r<6.25)c=brass[round(3.4+2*l)]
    if(r<4.7)c=brass[2]
    if(r<3.7)c=metal[1]
    if(r<2.8)c=metal[round(4+2*cos(2*a))]
    put(b,cx+i,cy+j,c)
  }
}
function sparks(f,x,y,nx,ny,dx,dy,t){
  for(let k=1;k<=28;k++){
    let h=(sin(389.6*k+1.93*t)*.5+.5)**2,l=h*(12+k*.6),r=cos(71*k+t*.2)*h*19
    for(let i=0;i<=round(h*2);i++){
      put(f,x-dx*(l+i)+nx*r,y-dy*(l+i)+ny*r,(k%3?ice:brass)[round(6-h*3)])
    }
  }
  glint(f,x,y,6+round(cos(t*4)*2))
}
// Tangent coordinate of the first and last contact with the uncut silhouette.
const axes=path.map(([nx,ny,h],pass)=>{
  let a=raw((pass*28+7)+'a'),dot=nx*nx+ny*ny
  let x=95.5+nx*h/dot,y=95.5+ny*h/dot
  let dx=-ny,dy=nx
  if(pass===2||pass===4){dx*=-1;dy*=-1}
  let left=100,right=-100
  for(let u=-100;u<=100;u++){
    if(a[round(x+dx*u)+N*round(y+dy*u)]){left=min(left,u);right=max(right,u)}
  }
  return {x,y,dx,dy,nx,ny,left,right,a}
})
function cut(pass,t){
  const {x,y,dx,dy,nx,ny,left,right,a}=axes[pass]
  let frame=t<6?t:t<=16?6+round((t-6)*.6):t-4
  let num=pass*28+1+frame
  let p=raw(num),chip=frame>=6&&frame<=24?raw(num+'b'):null
  let b=stageLight(170+pass*32+t,t>=16?t-13:40)
  let u=left+(right-left)*(t-6)/10
  for(let k=0;k<L;k++){
    let xx=k%N-x,yy=floor(k/N)-y,l=xx*dx+yy*dy,d=xx*nx+yy*ny
    let c=chip?.[k]||p[k]
    if(t>=6&&t<=16&&l>u)c=a[k]
    if(c)b[k]=c
    if(t>=5&&t<=17&&l>=left&&l<=right){
      if(l<=u&&abs(d)<(t<18?1.55:.65))b[k]=abs(d)<.78&&t<18?0xffffff:ice[t>=18?2:4]
      if(l>u&&abs(d)<.54&&floor(l+108)%5<3)b[k]=ice[5]
    }
  }
  if(t>=2&&t<=20){
    let px=x+dx*u,py=y+dy*u,raise=max(0,6-t,t-16)**2*8
    wheel(b,px+nx*raise,py+ny*raise,nx,ny,t)
    if(t>=6&&t<=16)sparks(b,px,py,nx,ny,dx,dy,t)
  }
  if(t>16&&t<=22)glint(b,x+dx*(right-7),y+dy*(right-7),23-t)
  return b
}
function polish(t){
  let out=stageLight(330+t,t>39?t-40:26)
  let obj=raw(141+t)
  const sweep=t>=36&&t<50?(t-36)*13:null
  let leftEdge=192,rightEdge=0
  for(let k=0;k<L;k++){
    let c=obj[k];if(!c)continue
    let x=k%N,y=floor(k/N)
    let u=x+.42*(y-94)
    if(sweep!==null&&abs(u-sweep)<11&&t>=40){
      let p=abs(u-sweep)
      if(p<1.6)c=0xffffff
      else if(p<5)c=ice[5]
      else if((c&255)>235)c=ice[4]
    }
    out[k]=c
    if(x<leftEdge%N||leftEdge===192)leftEdge=k
    if(x>rightEdge%N)rightEdge=k
  }
  if(t>=3&&t<38){
    let k=t%4<2?leftEdge:rightEdge
    glint(out,k%N,round(k/N),t%2?7:3)
    for(let i=0;i<9;i++)put(out,k%N+sin(i*28+t)*20,k/N+cos(i+t)*14,ice[i%6])
  }
  if(t>=41&&t<=54)glint(out,69,61,round(10*sin(PI*(t-41)/13)))
  return out
}
proof([0,1,2,3,4].flatMap(i=>[6,11,16,19,22,31].map(t=>cut(i,t))),'saw',6,1)
proof([0,9,17,25,33,43,46,55].map(polish),'polish',4,2)
const rest=[0,1,2,3].map(s=>assemble(s,26,false,blank))
const seq=[rest[0]]
for(let s=1;s<=4;s++)for(let t=-5;t<=26;t++){
  let f=t<0?rest[s-1].slice():assemble(s,t,false,blank)
  chisel(f,s,t);shock(f,s,t);seq.push(f)
}
for(let p=0;p<5;p++)for(let t=0;t<32;t++)seq.push(cut(p,t))
for(let t=0;t<56;t++)seq.push(polish(t))
for(let t=1;t<=120;t++){
  let f=stageLight(385+t,99),g=scene(t%120,true)
  seq.push(f.map((v,k)=>g[k]||v))
}
proof([0,32,64,96,128,140,157,170,207,240,270,280,291,303,337,376].map(k=>seq[k]),'process',4,2)
png('rough.png',seq[128],N,3)
function atlas(start,end,name){
  let buf=new Uint32Array(16*Math.ceil((end-start)/16)*L)
  seq.slice(start,end).forEach((f,i)=>{
    for(let y=0;y<N;y++)buf.set(f.subarray(y*N,y*N+N),(floor(i/16)*N+y)*N*16+(i%16)*N)
  })
  png(name,buf,16*N)
  return read(name).toString('base64')
}
write('strike.html',read('strike-template.html','utf8')
  .replace('ATLAS_SOURCE_A',atlas(0,256,'work/cut/atlasA.png'))
  .replace('ATLAS_SOURCE_B',atlas(256,seq.length,'work/cut/atlasB.png')))
// Shared exact palette, cropped to the changing pixels for each frame.
function animate(scale,start,end,name){
  const w=N*scale,dim=[w&255,w>>8,w&255,w>>8]
  const palette=Buffer.alloc(768),map=new Map()
  let chunks=[Buffer.from('GIF89a'),Buffer.from([...dim,247,0,0]),palette,
              Buffer.from([33,255,11]),Buffer.from('NETSCAPE2.0'),Buffer.from([3,1,0,0,0])]
  for(let j=start;j<=end;j++){
    let f=seq[j],prev=j===start?null:seq[j-1],x0=N,y0=N,x1=0,y1=0
    for(let k=0;k<L;k++)if(!prev||prev[k]!==f[k]){
      let x=k%N,y=floor(k/N)
      x0=min(x0,x);x1=max(x1,x);y0=min(y0,y);y1=max(y1,y)
    }
    if(x1<x0)x0=y0=x1=y1=0
    let W=(x1-x0+1)*scale,H=(y1-y0+1)*scale
    let pixels=Buffer.alloc(W*H)
    for(let y=y0;y<=y1;y++){
      let line=(y-y0)*W*scale
      for(let x=x0;x<=x1;x++){
        let c=f[y*N+x],p=line+(x-x0)*scale
        if(!map.has(c)){palette.writeUIntBE(c,3*map.size,3);map.set(c,map.size)}
        pixels.fill(map.get(c),p,p+scale)
      }
      for(let k=1;k<scale;k++)pixels.copy(pixels,line+k*W,line,line+W)
    }
    let delay=j===start?80:j===end?34:j===128?48:j<=288&&j%32===0?14:j<=128?3:4
    const head=Buffer.from([33,249,4,4,delay,0,0,0,44,0,0,0,0,0,0,0,0,0])
    ;[x0*scale,y0*scale,W,H].forEach((v,i)=>head.writeUInt16LE(v,9+2*i))
    chunks.push(head,lzw(pixels))
  }
  chunks.push(Buffer.from([59]))
  write(name,Buffer.concat(chunks))
  console.log(name,map.size,'colors',end-start+1,'frames')
}
animate(2,128,389,'cutting.gif')
animate(3,0,389,'shatter.gif')
