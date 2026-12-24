const quadVS = `#version 300 es
precision highp float;
out vec2 uv;
void main(){
 vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
 uv=p;gl_Position=vec4(2.*p-1.,0.,1.);
}`;
// Reconstruct the rounded skin over the current network. This pass
// only shades geometry and never feeds a velocity back into the solver.
const depositVS = `#version 300 es
precision highp float;
layout(location=0) in vec2 pos;
layout(location=1) in vec4 mat;
layout(location=2) in float radius;
out vec4 value;
void main(){
  gl_Position=vec4(pos/200.-1.,0.,1.);
  gl_PointSize=radius*2.;
  value=vec4(1.,mat.yzw)*(.054*mat.x);
}`;
const depositFS = `#version 300 es
precision highp float;
in vec4 value;
out vec4 outMass;
void main(){
 vec2 r=gl_PointCoord*2.-1.;
 float k=max(0.,1.-dot(r,r));
 outMass=value*k*k*k;
}`;
const fillingFS = `#version 300 es
precision highp float;
uniform sampler2D mass;
in vec2 uv;
out vec4 field;
void main(){
 vec4 v=texture(mass,uv);
 float d=v.r;
 vec3 mat=v.gba/max(.001,d);
 float skin=smoothstep(.045,.122,d);
 float bevel=smoothstep(.061,.335,d);
 float h=skin*clamp(mat.x*(.36+.64*bevel)+.16*clamp(d-.48,-.24,1.4),.105,.91);
 float color=clamp(mat.y+.093*(1.-bevel)-.025*bevel,0.,1.);
 field=vec4(h,color,.44*(1.-bevel),mat.z);
}`;
const meshVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec2 tex;
layout(location=2) in vec2 mat;
out vec2 st;
out float height;
out float shade;
flat out int kind;
void main(){
 gl_Position=vec4(pos.xy/200.-1.,.95-pos.z*.025,1.);
 st=tex;kind=int(mat.x);shade=mat.y;height=pos.z;
}`;
const meshFS = `#version 300 es
precision highp float;
uniform sampler2D atlas;
uniform sampler2D bone;
uniform sampler2D cracks;
uniform vec4 touch;
uniform float press;
in vec2 st;
in float height;
in float shade;
flat in int kind;
out vec4 surface;
void main(){
 vec2 p=gl_FragCoord.xy*.5;
 vec2 v=p-touch.xy;
 float d=length(v);
 vec3 c;
 float h=height;
 if(kind==9){
   vec2 t=st/2048.;
   vec4 base=texture(atlas,t);
   if(base.a<.51)discard;
   vec2 e=vec2(.0039,0.);
   vec2 grad=vec2(texture(bone,t+e).a-texture(bone,t-e).a,
                  texture(bone,t+e.yx).a-texture(bone,t-e.yx).a);
   vec2 rot=vec2(cos(shade),sin(shade));
   vec3 n=normalize(vec3(-mat2(rot,vec2(-rot.y,rot.x))*grad*3.6,1.));
   float key=dot(n,vec3(-.31,-.79,.52));
   float spec=pow(max(0.,dot(n,normalize(vec3(-.15,-.65,1.)))),12.);
   c=base.rgb*vec3(.96,.87,.75);
   c*=vec3(.54,.45,.42)+.7*key;
   c+=vec3(.24,.21,.26)*spec+.065*vec3(.95,.85,1.)*max(0.,n.z);
   c+=max(0.,-key)*vec3(.03,.045,.091);
   c+=vec3(.2,.182,.209)*pow(max(0.,-n.y),6.);
   h+=6.*texture(bone,t).a;
   surface=vec4(c,h/32.);
   return;
 }
 if(kind<=3){
   vec2 tc=st;
   float sink=press*(1.-smoothstep(9.,55.,d));
   if(kind==0)tc+=sink*(.21*v-vec2(0.,4.))*2.;
   vec4 material=texture(atlas,tc/2048.);
   if(material.a<.48)discard;
   c=material.rgb;
   // Suppress the violet sparkles baked into the original orange glaze.
   float violet=max(0.,c.b-c.g*.78);
   c+=vec3(.04,.09,-.7)*violet;
   if(kind==0||kind==1){
     vec2 n=(st-vec2(kind==0?396.:1196.,388.))/vec2(172.,178.);
     float r=length(n);
     float z=sqrt(max(0.,1.-r*r));
     float dome=1.-smoothstep(.89,1.02,r);
     float key=clamp(.61+.36*z-.43*n.y-.07*n.x,.36,1.19);
     c*=mix(vec3(.96,.88,.83),vec3(key,key*.87,key*.93),dome);
     c+=vec3(.095,.102,.155)*exp(-6.*dot(n+vec2(.15,.49),n+vec2(.15,.49)))*dome;
     h+=z*5.;
     if(kind==0){
       h=mix(10.,h,dome)-sink*5.;
       c*=1.-.28*sink;
       c+=.18*press*exp(-.009*pow(abs(d-31.),2.));
       vec4 cut=texture(cracks,tc/800.);
       c=mix(c,cut.rgb,cut.a*smoothstep(.32,.98,press)*(1.-smoothstep(31.,64.,d)));
     }
   }else if(kind==3)c=mix(c,vec3(1.,.68,.42),.6);
 }else if(kind==4){
   c=mix(vec3(.53,.126,.046),vec3(1.,.74,.43),st.y);
 }else if(kind==5){
   if(st.x+.48*st.y<.22||st.y-.54*st.x>.71||st.y+.42*st.x>1.17)discard;
   c=mix(vec3(.48,.064,.026),vec3(.99,.48,.133),st.x);
 }else{
   float rr=dot(st,st);
   if(rr>1.)discard;
   float z=sqrt(1.-rr);
   vec3 n=vec3(st,z);
   float key=dot(n,vec3(-.31,-.63,.71));
   float wet=pow(max(0.,dot(n,vec3(-.26,-.38,.888))),24.);
   if(kind==6)c=vec3(.016,.003,.005)+.06*max(0.,key)+.22*(1.-z);
   if(kind==6)c+=wet*1.08;
   h+=1.7*z;
 }
 surface=vec4(c*shade,clamp(h/32.,.05,1.));
}`;
const reliefFS = `#version 300 es
precision highp float;
uniform sampler2D field;
uniform sampler2D solid;
in vec2 uv;
out vec4 relief;
void main(){
 vec4 total=vec4(0.);
 for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
   vec2 q=uv+vec2(i,j)*.006;
   vec4 f=texture(field,q);
   float shell=texture(solid,q).a;
   float gel=clamp(f.r*(1.-.73*f.a),0.,.75);
   float w=float((3-abs(i))*(3-abs(j)));
   total+=vec4(max(shell,gel),smoothstep(.016,.21,max(gel,shell)),gel,shell)*w;
 }
 relief=total/81.;
}`;
const surfaceFS = `#version 300 es
precision highp float;
uniform sampler2D field;
uniform sampler2D solid;
uniform sampler2D roeTex;
uniform sampler2D bottom;
uniform sampler2D cover;
uniform sampler2D relief;
uniform sampler2D noiseTex;
uniform vec4 touch;
uniform float shake;
uniform vec4 shear;
uniform vec4 rubAt;
uniform float viewScale;
in vec2 uv;
out vec4 color;
vec2 ex=vec2(.0025,0.);
float heightAt(vec2 p){
 vec4 f=texture(field,p);
 float h=f.r;
 return h;
}
vec2 pressure(vec2 p){
 float r=length(p);
 float dim=1.-smoothstep(3.,30.,r);
 return p*(.095*dim-.023*exp(-.005*(r-31.)*(r-31.)));
}
// The top sheet moves farther than the filling. The trailing tension
// lines relax as soon as the direction changes or the rubbing stops.
vec4 pullFilm(vec2 p,vec2 force){
 float load=length(force);
 if(load<.008 || dot(p,p)>8100.)return vec4(0.);
 vec2 axis=force/load;
 vec2 side=vec2(-axis.y,axis.x);
 float x=dot(p,axis), y=dot(p,side);
 float reach=1.-smoothstep(11.,86.,length(p));
 float lip=x-21.+.012*y*y;
 float band=exp(-lip*lip*.012)*exp(-y*y*.001);
 float line=abs(y)-15.+x*.36;
 float tail=exp(-line*line*.08)*(1.-smoothstep(-18.,14.,x));
 vec2 slope=axis*band*.29+side*sign(y)*tail*.36;
 return vec4(force*reach,load*reach*slope);
}
float glint(vec3 n,vec3 light,float gloss){
 return pow(max(0.,dot(n,light)),gloss);
}
void main(){
 vec2 xy=vec2(uv.x,1.-uv.y);
 vec2 sheetWave=vec2(sin(xy.y*42.+sin(xy.y*65.))+.39*sin(xy.y*91.),
                      sin(xy.x*31.+sin(xy.x*92.))+.44*sin(xy.x*102.));
 vec2 seam=xy+.0027*sheetWave;
 vec2 pos=xy*400.;
 vec2 a=pos-touch.xy,b=pos-touch.zw;
 vec2 drag=pressure(a)+pressure(b);
 vec2 center=vec2(.5,.49);
 vec2 p=(xy-center)*viewScale+center+vec2(0.,shake*.0025)+drag*.0025;
 vec4 blur=texture(relief,p);
 vec2 slope=vec2(texture(relief,p+3.*ex).x-texture(relief,p-3.*ex).x,
                 texture(relief,p+3.*ex.yx).x-texture(relief,p-3.*ex.yx).x);
 vec2 n0=texture(noiseTex,p*.71).rg-.5;
 vec2 warp=.0065*slope+.00065*n0+.00095*drag;
 vec2 q=p+warp;
 vec4 shell=texture(solid,q);
 vec4 f=texture(field,q);
 vec4 bg=texture(bottom,seam+.0025*slope);
 vec3 c=bg.rgb;
 // The high lobes cast a broad penumbra. A second, short shadow grounds
 // the edge of the shell and the raised filling against the lower film.
 float farShadow=texture(relief,p-vec2(.008,.025)).r;
 farShadow=mix(farShadow,texture(relief,p-vec2(.004,.041)).r,.39);
 float contact=texture(relief,p-vec2(.003,.009)).g;
 float occ=min(.85,farShadow*.89+contact*.43);
 c*=1.-vec3(1.,1.,.93)*occ;
 float H=f.r;
 float skin=smoothstep(.022,.08,H);
 if(H>.008 || shell.a>.001){
   vec2 grad=vec2(heightAt(q+ex)-heightAt(q-ex),heightAt(q+ex.yx)-heightAt(q-ex.yx));
   vec3 n=normalize(vec3(-grad*12.8-slope*1.42,1.));
   float diffuse=dot(n,vec3(-.4,-.68,.61));
   // Continuous apricot folds and a deeper, more reflective red skin.
   // Only the material weights move. The light remains fixed to the table.
   float yolk=smoothstep(.46,.645,f.g);
   vec3 dough=mix(vec3(1.,.815,.621),vec3(1.,.525,.201),smoothstep(.13,.53,f.g));
   dough=mix(dough,vec3(.855,.084,.011),yolk);
   float bevel=1.-smoothstep(.215,.57,H);
   vec3 indirect=vec3(.69,.58,.50);
   dough*=indirect+diffuse*vec3(.456,.493,.513);
   dough*=1.-.128*bevel-.13*f.a;
   float shine=glint(n,normalize(vec3(-.30,-.37,1.)),14.);
   dough+=vec3(.092,.073,.05)*shine;
   dough+=yolk*vec3(.29,.22,.18)*glint(n,normalize(vec3(.21,-.39,1.)),46.);
   dough+=vec3(.055,.019,.007)*smoothstep(.24,.75,f.a);
   dough=mix(dough,dough*vec3(.93,.70,.51),smoothstep(.29,.44,f.b));
   c=mix(c,dough,skin);
   // The edges of the shards sink into the folds under pressure.
   float level=.18+min(.478,H*.85);
   float immersed=skin*(1.-smoothstep(level-.19,level+.06,shell.a));
   float solidMask=smoothstep(.04,.117,shell.a);
   float lip=texture(solid,q+vec2(-.0015,-.003)).a;
   float occlusion=max(0.,lip-max(shell.a,H*.53));
   c*=1.-.55*occlusion;
   vec3 piece=shell.rgb;
   piece*=.83+.17*blur.g-.36*slope.y-.15*slope.x;
   piece*=1.-.23*max(0.,blur.x-shell.a);
   piece=mix(piece,c,.45*(1.-smoothstep(.15,.38,shell.a)));
   piece+=vec3(.17,.14,.122)*max(0.,shell.a-lip);
   piece=mix(piece,dough,.26*immersed);
   piece=mix(piece,piece*vec3(1.08,.84,.64),.35*blur.b);
   c=mix(c,piece,solidMask*(1.-.29*immersed));

 }
 // Glossy meniscus over the fractured shell, under the printed plastic.
 vec3 juice=texture(roeTex,q).rgb;
 if(juice.r>.018){
   float stirred=clamp(juice.g/juice.r,0.,1.);
   float oil=clamp(juice.b/juice.r,0.,1.);
   vec2 dn=vec2(texture(roeTex,q+ex).r-texture(roeTex,q-ex).r,
                texture(roeTex,q+ex.yx).r-texture(roeTex,q-ex.yx).r);
   vec3 jn=normalize(vec3(-dn*4.8/(.41+juice.r)-slope*.85,1.));
   float edge=smoothstep(.025,.22,juice.r);
   float lit=dot(jn,normalize(vec3(-.48,-.58,.8)));
   vec3 custard=mix(vec3(.86,.265,.008),vec3(1.,.695,.035),.28+.39*oil+.31*edge);
   custard*=.84+.30*lit;
   float wet=glint(jn,normalize(vec3(-.35,-.37,1.)),35.);
   wet+=.58*glint(jn,normalize(vec3(.34,-.26,1.)),72.);
   custard+=vec3(.96,.85,.52)*wet;
   vec3 marbled=mix(c*vec3(1.14,1.06,.91),vec3(1.,.68,.18),.55+.28*oil);
   float mask=smoothstep(.018,.13,juice.r)*(1.-.53*smoothstep(.65,.98,shell.a));
   c=mix(c,mix(custard,marbled,stirred),mask);
 }
 float inBag=smoothstep(.45,.78,bg.a);
 // The print and the seams stay on the pouch while the sheet bows around
 // the shell and the two contact patches.
 float tension=min(length(a),length(b));
 vec4 rub=pullFilm(pos-rubAt.xy,shear.xy)+pullFilm(pos-rubAt.zw,shear.zw);
 vec2 filmUV=seam+warp*3.5+.003*drag-.018* rub.xy;
 vec4 film=texture(cover,filmUV);
 vec2 crease=texture(noiseTex,fract(xy*.97+warp)).ba-.5;
 float drape=smoothstep(.09,.46,blur.x);
 vec2 sheet=rub.zw+slope*1.69+.116*drag+crease*(.36+.32*drape)+.031*n0;
 vec3 nf=normalize(vec3(-sheet,1.));
 float soft=glint(nf,normalize(vec3(-.25,-.32,1.)),37.);
 float strip=dot(nf.xy,vec2(.88,-.47))+.43;
 float flash=.49*exp(-230.*strip*strip)*smoothstep(.13,.35,length(sheet));
 c=mix(c,vec3(1.,.98,.965),inBag*(flash+.24*soft+.005*blur.g));
 float band=dot(xy,vec2(.86,.4))+.19*sheet.x+.16*sheet.y;
 float diagonal=exp(-pow(abs((band-.396)*52.),2.))+.72*exp(-pow(abs((band-.83)*23.),2.));
 float border=smoothstep(.27,.475,max(abs(xy.x-.5),abs(xy.y-.5)));
 c+=vec3(.98,1.,1.)*(.22*diagonal*border+.17*max(0.,-sheet.y)*border)*inBag;
 c=mix(c,film.rgb,film.a*.96);
 c=mix(c,vec3(.998,.956,.84),inBag*.018);
 c*=1.-.14*(1.-smoothstep(11.,23.,tension));
 c=mix(c,vec3(1.,.992,.93),.89*(1.-smoothstep(.29,1.04,abs(tension-17.))));
 float alpha=max(max(bg.a,film.a),smoothstep(.33,.61,bg.a)*.74);
 c=clamp((c-.47)*1.135+.455,0.,1.);color=vec4(c*alpha,alpha);
}`;
