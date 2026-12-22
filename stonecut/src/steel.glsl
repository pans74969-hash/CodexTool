varying vec2 coords;
varying vec3 norm;
uniform float section;
uniform sampler2D grain;
void main(){
 vec3 n=normalize(norm);
 vec2 uv=coords;
 float s=texture2D(grain,vec2(uv.x,.19*uv.x+uv.y)).r;
 float groove=texture2D(grain,vec2(uv.y,uv.x*.36)).g;
 float stripe=fract(uv.x*.55-uv.y*.76+section*.31);
 float light=.52+.25*cos(6.28*stripe)+.35*pow(max(cos(stripe*6.28),0.),9.);
 float response=dot(n,normalize(vec3(-.63,.65,.7)));
 light=light*.64+.1+.6*response;
 vec3 rgb=mix(vec3(.085,.139,.21),vec3(.90,.946,.98),clamp(light,0.,1.));
 rgb+=vec3(.68,.48,.22)*pow(max(dot(n,normalize(vec3(-.95,.26,.012))),0.),3.);
 rgb=mix(rgb,vec3(.082,.125,.18),.5*smoothstep(.88,1.,uv.y));
 rgb+=.48*(s-.71)+.38*(groove-.71);
 rgb+=.13*(smoothstep(.95,1.,uv.x)+smoothstep(.96,1.,1.-uv.x));
 if(section<.5)rgb=mix(rgb,vec3(.91,.89,.84),.62)+.13*(s-.60);
 if(section>.5)rgb=mix(rgb,vec3(.32,.31,.27),.22);
 if(section>1.5)rgb*=.55+.18*sin(uv.y*3.14);
 gl_FragColor=vec4(rgb,1.);
}
