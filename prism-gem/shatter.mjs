import {impacts} from './basalt.mjs'
const N=192
const {floor,round,abs,sin,cos,min,max,PI}=Math
const put=(f,x,y,c)=>{x=round(x);y=round(y);if(x>=0&&x<N&&y>=0&&y<N)f[y*N+x]=c}
const palette=x=>x.split(' ').map(s=>parseInt(s,16))
const silver=palette('070b20 242844 465879 6d88aa 9bbddd d2edff ffffff')
const bronze=palette('190f20 532c37 964937 c97738 eeb75d ffe8a4 fffff2')
function chisel(pic,step,t){
  if(t>5||t< -6)return
  let [x,y]=impacts[step],sign=step%2===1?-1:1
  let r=.62+.04*step+.01*t
  let vx=sign*sin(r),vy=-cos(r)
  let shift=t<0?-t*9+t*t*2.3:t===0?-2:t*16+t*t*2.7
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    let X=i-x,Y=j-y,u=round(X*vx+Y*vy-shift),v=(Y*vx-X*vy)*sign
    if(u<0)continue
    let ring=(u>=34&&u<43)||(u>=48&&u<=51)
    let rad=u<27?1+u/4:u<31?7.5:ring?10:u>51?9:8
    let a=v/rad
    if(abs(v)>round(rad))continue
    let colors=ring?bronze:silver
    let shade=a<-.65?2:a<-.36?3:a<.22?4:a<.65?6:3
    if(u>51)shade=[0,1,1,1,2,3,4][shade]
    if(u>54&&(u+round(a*3))%10<2)shade=1
    if([31,33,42,47,51].includes(u)||abs(v)>round(rad)-1)shade=0
    if(u===27||u===35)shade=min(shade+1,6)
    put(pic,i,j,colors[shade])
  }
}
function shock(f,step,t){
  if(t<0||t>20)return
  let [x,y]=impacts[step],seed=1293+541*step
  let random=()=>((seed=seed*16807%2147483647)/2147483647)
  for(let i=0;i<64;i++){
    let ang=random()*PI*2,sp=random()*6+2
    let vx=cos(ang)*sp,vy=sin(ang)*sp-3
    let t2=t+random()*1.5
    let a=round(x+vx*t2),b=round(y+vy*t2+.34*t2*t2)
    if(i<23){
      let r=(random()*3+.9)*(1-t/22)
      let w=t*.4+ang
      for(let m=-4;m<=4;m++)for(let n=-4;n<=4;n++){
        let u=m*cos(w)+n*sin(w),v=n*cos(w)-m*sin(w)
        if(abs(u)+.65*abs(v)<r&&abs(v)<r*.84)
          put(f,a+m,b+n,silver[n<0?4:n>1?1:2])
      }
    }else if(t<8){
      let color=i%2?bronze:silver
      for(let j=0;j<=max(0,4-t*.65);j++)put(f,a-j*vx*.32,b-j*vy*.32,color[max(2,6-floor(t/2)-j)])
    }
  }
  if(t<=4){
    let r=[13,20,13,7,4][t]
    for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
      let a=abs(i),b=abs(j)
      if((a+1)*(b+1)<r*1.5||a+b<r*.62||abs(a-b)<1&&a<r*.52)put(f,x+i,y+j,a+b<r*.7?0xffffff:0x8effff)
    }
  }
}
export {chisel,shock}
