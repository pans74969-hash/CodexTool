import {scene,png} from './render.mjs'
const {sin,cos,sqrt,max,min,round,floor,abs,exp,PI,hypot}=Math
const N=192,L=N*N,TAU=PI*2
const clamp=(n,a=0,b=1)=>max(a,min(b,n))
function random(seed){return ()=>((seed=seed*16807%2147483647)/2147483647)}
const rnd=random(3271)
const pal=s=>s.split(' ').map(x=>parseInt(x,16))
const rock=pal('080919 141326 1f1d34 2c2a42 39384f 46475e 58596c 70717e 888991 a4a2a1 bfb8ab ddd0b7 fff2d1')
const basalt=pal('08091a 111328 1c213b 262f4d 354564 485977 627594 8096ac 9cb5c8 bed5e0 eaf9ff')
const rusty=pal('100d1b 211727 362236 523343 6e4749 89584d a97554 c48d60 e9af72 ffd996 fff3be')
const aqua=pal('090f26 092546 08476a 026996 0396bf 04d0ed 41fbff b2ffff ffffff')
const amount=4096,cache=Float32Array.from({length:amount},()=>rnd()-.5)
function noise(x,y){
  let i=floor(x),j=floor(y),k=i+j*337,u=x-i,v=y-j
  let a=cache[k&4095],b=cache[k+1&4095],c=cache[k+337&4095],d=cache[k+338&4095]
  return u+v<1?a+(b-a)*u+(c-a)*v:d+(c-d)*(1-u)+(b-d)*(1-v)
}
// Intersect a skewed convex boulder with 3D Voronoi cells. Each cell can move independently.
let planes=[]
for(let i=0;i<54;i++){
  let y=2*(i+.5)/54-1,a=i*2.399+1.22,r=sqrt(1-y*y),x=r*cos(a),z=r*sin(a)
  planes.push([x*.84+y*.11,y,z*1.06,52+8*rnd()+3*sin(a*2)])
}
planes.push([.11,1,.03,50],[-.15,-1,-.03,50],[-.57,-.86,.23,52],[.72,-.61,.32,51])
const seeds=[
 [-22,-21,43,1],[2,-36,27,1],[-45,-29,15,1],[-40,-4,25,1],
 [12,-4,49,2],[37,-23,33,2],[51,-10,11,2],[4,-42,-3,2],
 [-11,12,44,3],[-36,23,32,3],[-53,12,1,3],[19,26,38,3],[-10,39,18,3],
 [43,13,23,4],[35,37,11,4],[10,41,-9,4],[-30,39,-5,4],
 [1,0,1,4],[-43,-10,-20,4],[26,-20,-24,4],[3,5,-40,4],[53,5,-13,4],[-27,17,-31,4]
]
const pieces=seeds.map(([cx,cy,cz,stage],i)=>{
  let faces=planes.map(([x,y,z,d])=>[x,y,z,d-x*cx-y*cy-z*cz,false])
  for(let [x,y,z] of seeds){
    let a=x-cx,b=y-cy,c=z-cz,r=hypot(a,b,c)
    if(r)faces.push([a/r,b/r,c/r,r/2,true])
  }
  let sign=cx<0?-1:1
  let vx=sign*(2+rnd()*3)+.054*cx,vy=-4.5*rnd()-1+.044*cy
  return {cx,cy,cz,stage,faces,i,vx,vy,spin:(rnd()*.15+.04)*sign,roll:rnd()*.29-.145}
})
const depths=new Float32Array(L),ids=new Int8Array(L),norm=new Array(L)
const warpX=new Float32Array(L),warpY=new Float32Array(L)
for(let k=0;k<L;k++){
  let x=k%N,y=floor(k/N)
  warpX[k]=6*noise(x/15,y/14)+2*noise(x/4,y/5)+.9*noise(x/2,y/2)
  warpY[k]=6*noise(y/19,x/12)+2*noise(y/5,x/4)+.9*noise(y,x)
}
function fragment(piece,t,ox,oy){
  let {cx,cy,cz,faces,i,vx,vy,roll,spin}=piece
  let X=96+cx+ox+vx*t,Y=97+cy+oy+vy*t+.38*t*t,Z=cz+sin(i*4)*t
  if(Y>240||X< -50||X>245)return
  let a=t*spin,b=t*roll,ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b)
  let xs=[],ys=[];faces.forEach(([x,y,z,d,fresh])=>{
    let rx=x*ca-y*sa, ry=x*sa+y*ca, rz=z*cb+rx*sb
    rx=rx*cb-z*sb
    let inv=1/(rz||.000001),len=hypot(rx,ry,rz)
    let plane=[-rx*inv,-ry*inv,d*inv,rx/len,ry/len,rz/len,fresh]
    if(rz>=0)xs.push(plane)
    else ys.push(plane)
  })
  const R=i===17?53:47
  for(let y=max(0,floor(Y-R));y<=min(N-1,Y+R);y++){
    for(let x=max(0,floor(X-R));x<=min(N-1,X+R);x++){
      let k=y*N+x,w=clamp(1-t*.14),j=clamp(y-round(oy),0,191)*N+clamp(x-round(ox),0,191)
      let dx=x-X+w*warpX[j],dy=y-Y+w*warpY[j]
      let hi=80,lo=-80,hit
      for(let m=0;m<xs.length;m++){let f=xs[m],z=f[0]*dx+f[1]*dy+f[2];if(z<hi){hi=z;hit=f}}
      if(hi< -65||hi+Z<=depths[k])continue
      for(let m=0;m<ys.length;m++){let f=ys[m],z=f[0]*dx+f[1]*dy+f[2];if(z>lo){lo=z;if(lo>hi)break}}
      if(hi<lo||!hit)continue
      depths[k]=hi+Z;ids[k]=i;norm[k]=hit
    }
  }
}
const light=(x,y,z)=>-.55*x-.76*y+.34*z
function shade(k,x,y,z,face,id,stage,t){
  const [,,,nx,ny,nz,fresh]=face
  let edge=false,crack=false,ridge=0,shade=0,occlusion=0
  for(let j of [k-1,k-N,k+1,k+N]){
    if(ids[j]<0){edge=true;continue}
    let dz=z-depths[j]
    if(ids[j]!==id)crack=true
    if(norm[j]!==face&&dz>-.4&&dz<6)ridge+=.45
    if(dz< -3)shade+=1
  }
  for(let l of [2,5,11]){
    for(let j of [k-l,k-N*l,k+l,k+N*l,k-N*l-l]){
      let d=depths[j]-z
      if(d>l*.85)occlusion+=min(1,d/l-.85)
    }
  }
  let u=x+z*.22,v=y-.38*z
  let g=noise(u*.059,v*.062),h=noise(u*.23,v*.18),speck=noise(u*.59,v*.7)
  let seam=.49*u+v+noise(u/22,v/17)*11+4*noise(u/6,v/8)+1.35*speck
  let band=noise(seam*.16,u*.033),strata=noise(seam*.38,u*.07)
  let dot=light(nx,ny,nz),side=nx*.9-ny*.35-nz*.42
  let f=3.25+4.86*dot+1.95*g+1.36*h+1.95*band+strata+speck*1.05+ridge
  f-=occlusion*.21+shade*.48
  if(g+h*.55<-.32)f-=1.05
  if(h+speck*.6>.51)f+=1.42
  let colors=rock
  if(side>.26){colors=basalt;f+=4.7*(side-.26)}
  if(band+.45*g>.368){colors=rusty;f-=.7}
  if(fresh){colors=basalt;f+=.8;f-=clamp(1-t/3)*1.5}
  if(!fresh&&dot<-.22){f+=1.35*(-dot+.34);if(ny>.55)colors=basalt}
  if(edge)f+=dot>.44?2.2:side>.32?2.6:.4
  if(!fresh&&speck+.7*h>.58)f+=2.4
  const nearCore=abs(seam-118)
  if(nearCore<1.15+2*g+.74*h&&h+g>-.18){
    colors=rusty;f+=1.1+speck*2
  }
  if(crack&&!fresh){
    f-=2.15
    if(t===0&&stage<4){
      let span=abs(x-83)+abs(y-80)*1.24
      if(span<44&&g+.65*h>-.2){colors=aqua;f=5.6-abs(span-18)*.135+speck*2}
    }
  }
  if(fresh&&z>0&&t<1&&occlusion>2.9){
    colors=aqua;f=2.3+g*2+h
  }
  return colors[clamp(round(f),0,colors.length-1)]
}
function drawRock(stage,age=35,ox=0,oy=0){
  let pix=new Uint32Array(L)
  ids.fill(-1);depths.fill(-999)
  for(let p of pieces){
    if(p.stage<stage||p.stage===stage&&age>31)continue
    fragment(p,p.stage===stage?age:0,ox,oy)
  }
  for(let k=0;k<L;k++)if(ids[k]>=0){
    let id=ids[k],moving=pieces[id].stage===stage
    let x=k%N-ox,y=floor(k/N)-oy
    pix[k]=shade(k,x,y,depths[k],norm[k],id,stage,moving?age:0)
  }
  return pix
}
const hero=scene(31,true)
const sky=Array.from({length:42},(_,k)=>(6+round(k*.48))*65536+(9+round(k*1.22))*256+21+round(k*1.96))
const gleam=pal('24284b 324a70 4576aa 6ba6e1 95dcff dafaff ffffff')
const dust=pal('131b34 23365e 275893 419bcd 7be4ff')
export function stageLight(t,age){
  let out=new Uint32Array(L)
  let flare=age<14?exp(-age/6):0
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    let X=x-96,Y=y-95
    let light=exp(-X*X/4600-Y*Y/4700)*(32+flare*13)+6*exp(-X*X/5200-(Y-19)*(Y-19)/1400)
    out[y*N+x]=sky[min(41,round(light))]
  }
  const randomStar=random(2137)
  for(let i=0;i<44;i++){
    let x=round(randomStar()*162+15),y=round(randomStar()*159+14)
    if(hypot(x-96,y-91)<66||y>151&&abs(x-96)<55)continue
    let glow=clamp(.46+.52*sin(t*TAU/60+i*6.13))
    let k=x+y*N
    out[k]=gleam[round(3*glow)]
    if(i%6===1&&glow>.4){
      out[k+1]=out[k-1]=out[k+N]=out[k-N]=gleam[round(3*glow)]
      out[k]=gleam[round(5*glow)]
    }
  }
  for(let i=-8;i<=8;i++)for(let x=-56;x<=56;x++){
    let r=x*x/2304+i*i/54
    let u=abs(sin(.088*x+.05*t+i*.8))
    if(r<1&&u>.32+r*.6)out[(162+i)*N+96+x]=dust[round((1-r)*u*2)]
    if(r<.49)out[(162+i)*N+96+x]=sky[round(3+17*r)]
    if(abs(i)<2&&r<.64&&u>.52)out[(162+i)*N+96+x]=dust[round((1-r)*u*2.7)]
  }
  return out
}
export const impacts=[[0,0],[87,86],[122,73],[78,106],[132,103]]
export function assemble(stage,age=32,transparent=false,blank=null){
  let dx=age<8?round(3*cos(2.75*age)*(1-age/8)):0,dy=age<6?round(4*cos(age*1.8)*(1-age/6)):0
  let pic=transparent?new Uint32Array(L):stageLight(stage*36+age,age)
  let stones=drawRock(stage,age,dx,dy)
  const reveal=stage===4?clamp((age-1)/17):0
  const ease=1-(1-reveal)**3
  let zoom=.73+.27*ease+.044*sin(reveal*PI*1.6)*(1-reveal)
  let gem=blank??(reveal>0?scene((31+age)%120,true):hero)
  for(let k=0;k<L;k++){
    let c=stones[k],j=ids[k]
    let x=k%N-96-dx,y=floor(k/N)-96-dy
    let gx=96+round(x/zoom),gy=96+round((y-1+ease)/zoom)
    let d=gx<0||gx>=192||gy<0||gy>=192?0:gem[gx+gy*N]
    let level=37-(.007*x*x+.011*y*y)+ease*69
    let loose=j>=0&&pieces[j].stage===stage&&pieces[j].cz>12
    if(stage&&d&&(!c||(!loose||age>10)&&depths[k]<level)){
      let light=d
      if(stage<4){
        if(!c||!norm[k][6]&&depths[k]>20){if(c)pic[k]=c;continue}
        if(depths[k]>level-5)light=(d&0xfefefe)>>>1
      }
      pic[k]=light
    }else if(c)pic[k]=c
  }
  return pic
}
function proof(frames,name,cols,scale){
  let sheet=new Uint32Array(L*frames.length)
  for(let i=0;i<frames.length;i++){
    for(let y=0;y<N;y++)sheet.set(frames[i].subarray(y*N,y*N+N),(floor(i/cols)*N+y)*N*cols+i%cols*N)
  }
  png('work/'+name+'.png',sheet,N*cols,scale)
}
export {proof}
if(import.meta.main){
proof([0,1,2,3].map(i=>assemble(i)),'progress',2,3)
png('basalt.png',assemble(0),N,4)
png('basalt-clear.png',assemble(0,32,true),N,4)
}
