varying vec3 vP, vN;
varying vec2 vD;
uniform sampler2D bed;
uniform vec4 sockets[4];
uniform float preview;
uniform vec3 tip;
uniform vec3 shaft;
uniform vec3 sites[4],veins[4];
uniform vec3 tint;
uniform vec4 lifted;
vec4 sampleRock(vec3 p, vec3 w){
 return texture2D(bed,p.zy+0.21*p.xy)*w.x+
        texture2D(bed,p.xz-0.17*p.zy)*w.y+
        texture2D(bed,p.xy+0.15*p.zz)*w.z;
}
float band(float d,float w){
 float aa=max(.001,fwidth(d)*.58);
 return 1.-smoothstep(w-aa,w+aa,abs(d));
}
void main(){
 vec3 p=vP;
 vec3 V=vec3(0.,0.,1.);
 vec3 normal=normalize(vN);
 vec3 facet=normalize(cross(dFdx(p),dFdy(p)));
 vec3 W=pow(abs(normal),vec3(2.));
 vec4 t=sampleRock(p*.65,W);
 vec4 s=sampleRock(p*1.91+.2,W);
 vec4 g=sampleRock(p*.24+.35,W);
 float fresh=smoothstep(.006,.06,vD.x);
 float hollow=vD.y;
 float ao=1.-.78*hollow;
 float h=t.r*.036+g.g*.009;
 vec3 N=normalize(mix(normal,facet,.27+.33*fresh));
 vec3 n=normalize(cross(dFdx(p+V*h),dFdy(p+V*h)));
 // Fine grit uses per-fragment normals to avoid screen-aligned 2x2 steps.
 vec3 grit=vec3(t.g-.5,s.g-.5,t.b-.5);
 N=normalize(N+.41*(n-facet)+.37*(grit-dot(grit,N)*N));
 vec3 key=normalize(vec3(-.57,.94,.51));
 vec3 rim=normalize(vec3(.84,.48,-.48));
 vec3 ember=normalize(vec3(-1.,-.14,-.28));
 float base=clamp(.54+.83*(g.r-.5)+.6*(t.r-.5)+.32*(t.g-.5)+.23*(s.r-.5),.0,1.);
 float strata=sin(p.y*8.-p.x*4.+p.z*5.+t.r*3.+g.g);
 vec3 stone=mix(vec3(.126,.139,.15),vec3(.455,.477,.502),base)*tint;
 stone+=vec3(.049,.038,.017)*strata;
 stone=mix(stone,vec3(.52,.54,.55)*(.55+base),.66*fresh);
 float lip=smoothstep(.003,.021,vD.x)*(1.-smoothstep(.021,.087,vD.x));
 stone+=vec3(.076,.076,.072)*lip;
 // A short, non-emissive fracture, with a darker recess and a chipped lip.
 // Restrict it to the exposed face above a buried stone.
 float split=0., worn=0.;
 vec3 mineral=vec3(0.);
 for(int i=0;i<4;i++){
    vec2 q=p.xy-sites[i].xy;
    q*=1.-preview*.42;
    float a=.56+float(i)*1.74;
    q=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
    q+=vec2(g.g-.5,t.r-.5)*.079+vec2(s.r-.5,t.g-.5)*.031;
    float d=q.y+.19*abs(q.x)-.017*sin(q.x*33.)+.009*sin(q.x*64.);
    float fork=q.x-.52*q.y+.012*sin(49.*q.y);
    float mask=(1.-smoothstep(.07,.264,length(q)))*sites[i].z;
    float branch=smoothstep(-.015,.035,q.y)*(1.-smoothstep(.06,.178,q.y));
    float chip=band(d,.009+.005*t.g)+branch*.92*band(fork,.007);
    float lipLine=band(d+.018,.011)+branch*band(fork-.013,.009);
    // Small colored grains along the fracture indicate the buried mineral.
    float fleck=band(d,.021+.025*g.g)*smoothstep(.25,.61,.62*s.g+.38*t.a);
    float inclusion=mask*(1.-smoothstep(.04,.15,length(q)));
    mineral+=veins[i]*inclusion*(.73*fleck+.78*(1.-smoothstep(.025,.064,length(q))));
    float grain=smoothstep(.36,.68,s.g+.28*(t.a-.5));
    split=max(split,mask*min(1.,chip));
    worn=max(worn,mask*(.56*lipLine+.57*grain+.22*band(d,.038)));
 }
 stone=mix(stone,vec3(.66,.65,.61),min(1.,worn)*.78);
 stone*=1.-split*.80;
 float k=dot(N,key);
 vec3 fill=vec3(.60,.56,.525)+vec3(.20,.20,.19)*N.y;
 vec3 light=fill+vec3(1.12,1.03,.85)*max(0.,k);
 light+=vec3(.71,.74,.79)*max(0.,dot(N,rim));
 light+=vec3(.71,.62,.49)*max(0.,dot(N,ember))*smoothstep(.17,1.3,-p.x);
 light+=vec3(.24,.16,.105)*max(0.,-N.y)*smoothstep(.05,.96,-p.y);
 float shine=pow(max(0.,dot(N,normalize(key+V))),20.);
 float edge=pow(1.-max(0.,N.z),2.5);
 vec3 rgb=stone*light+vec3(1.,.91,.77)*(.043+.11*s.g)*shine;
 rgb+=.085*edge*vec3(1.,.95,.87)+.118*(t.b-.5)+.079*(s.g-.5);
 rgb+=.24*vec3(.88,.96,1.)*smoothstep(.68,.77,t.g*.63+s.g*.37)*max(.2,k);
 rgb+=mineral*(.86+.25*k);
 for(int i=0;i<4;i++){
    vec4 socket=sockets[i];
    vec2 offset=(p.xy-socket.xy-vec2(.022,-.034))/max(.05,socket.w);
    float inside=1.-smoothstep(socket.z-.09,socket.z+.065,p.z);
    rgb*=1.-.57*inside*(1.-smoothstep(.77,1.48,length(offset)))*step(.01,socket.w);
 }
 rgb*=ao*(.64+.36*smoothstep(-1.05,-.52,p.y));
 // Approximate occlusion by the shaft and bevel on the irregular stone.
 vec2 ray=shaft.xy+vec2(.29,-.33)*shaft.z;
 vec2 offset=p.xy-tip.xy;
 float along=clamp(dot(offset,ray)/dot(ray,ray),0.,1.47);
 float dz=max(0.,tip.z+shaft.z*along-p.z);
 float shade=length(offset-shaft.xy*along-vec2(.29,-.33)*dz);
 float shadow=exp(-shade*shade/(.003+.026*dz+.024*along*along))*exp(-2.1*dz);
 rgb*=1.-shadow*.64;
 vec2 below=(p.xy-lifted.xy)/max(.05,lifted.z);
 rgb*=1.-lifted.w*(.12+.52*exp(-.9*dot(below,below)));
 gl_FragColor=vec4(rgb,1.);
}
