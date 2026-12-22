// Trace a view ray through the crown and off two pavilion facets.
// The tiny virtual pavilion is cut more finely than the silhouette mesh.
uniform float polish, diamond, buried;
uniform vec3 body;
varying vec3 col, N, P,worldPos;
varying vec3 viewLocal, normalLocal;
const float TAU=6.28318530718;

vec3 bounce(inout vec3 p, vec3 ray){
  float nearest=6.;
  vec3 normal=vec3(0.);
  for(int i=0;i<16;i++){
    float a=TAU*float(i)/16.;
    float slope=mix(.935,1.07,mod(float(i),2.));
    vec3 f=vec3(cos(a),sin(a),-slope);
    float outgoing=dot(f,ray);
    if(outgoing<=.0001)continue;
    float distance=(.94-dot(f,p))/outgoing;
    if(distance>.001 && distance<nearest) {
      nearest=distance;
      normal=f;
    }
  }
  p+=nearest*ray;
  return nearest<6.?reflect(ray,normalize(normal)):ray;
}
void main(){
  vec3 n=normalize(N);
  vec3 p=P;
  vec3 ray=refract(normalize(viewLocal),normalize(normalLocal),mix(.59,.414,diamond));
  ray=bounce(p,ray);
  ray=bounce(p,ray);
  // Internal reflections catch the workbench window, divided by its mullions.
  float light=dot(ray,normalize(vec3(-.42,.37,.81)));
  float pane=step(.12,abs(ray.x+.33*ray.y))*smoothstep(.45,.52,light);
  float shaft=1.-smoothstep(.07,.12,abs(ray.x+.17*ray.y+.24));
  float fire=max(0.,dot(ray,normalize(vec3(.46,-.33,.8))));
  float lum=.22+.48*pane+.42*shaft+.53*pow(fire,9.)+.13*ray.y;
  float window=dot(ray,vec3(.62,.36,.15))+.23*dot(P.xy,vec2(.8,-.6));
  float softbox=1.-smoothstep(.027,.08,abs(window-.25));
  float frame=1.-smoothstep(.03,.06,abs(window+.2));
  lum=lum*.91+.56*softbox-.17*frame;
  vec3 tint=body*(.12+lum);
  vec3 rgb=mix(col,tint,.52+.2*diamond)*(.87+.17*n.z+.12*P.y);
  rgb+=vec3(.92,.97,1.)*smoothstep(.8,1.25,lum)*(.4+.28*diamond);
  vec3 h=normalize(vec3(-.44,.32,1.));
  float glint=pow(max(0.,dot(n,h)),78.);
  float reflection=pow(max(0.,dot(n,normalize(vec3(-.15,.05,1.)))),35.);
  float stripe=P.x+.38*P.y-polish;
  rgb+=vec3(.94,.98,1.)*(.72*glint+.10*reflection+exp(-65.*stripe*stripe)*(.23+.48*reflection+.22*max(0.,n.y)));
  // Diffuse light is occluded at the foot of a crystal in its pocket.
  rgb*=1.-buried*(.1+.5*smoothstep(.33,1.12,length(P.xy))+.1*max(0.,-P.y));
  gl_FragColor=vec4(rgb,1.);
}
