shader_type canvas_item;
render_mode unshaded, blend_disabled;

uniform vec4 planes[96];
uniform int count;
uniform int kind;
uniform vec4 ramp[9];
uniform vec4 fire[4];
uniform float ior;
uniform mat3 view_to_cut;
uniform float phase;
uniform float scale_px;

const vec3 PAPER = vec3(.92549,.91373,.8902);
const vec3 INK = vec3(.1098,.098,.149);
const vec3 WHITE = vec3(1.);
const vec2 CENTER = vec2(86., 68.);

// Slab interval in ray coordinates, plus IDs of the entering and leaving facets.
vec4 trim_ray(vec4 span, vec3 p, vec3 d, float grow, int i) {
	vec4 f = planes[i];
	float den = dot(d,f.xyz);
	float gap = f.w + grow - dot(p,f.xyz);
	if (abs(den) < .000001) {
		if (gap < 0.) span.y = -100.;
	} else {
		float t = gap/den;
		if (den < 0. && t > span.x) span.xz = vec2(t,float(i));
		if (den > 0. && t < span.y) span.yw = vec2(t,float(i));
	}
	return span;
}

vec4 span_of_stone(vec3 p, vec3 d, float grow) {
	vec4 s = vec4(-9., 9., -1., -1.);
	int common = kind==0 ? count-4 : count;
	for (int i=0; i<96; i++) {
		if (i==common || s.x>s.y) break;
		s=trim_ray(s,p,d,grow,i);
	}
	if (kind!=0 || s.x>s.y) return s;
	// A heart has two convex lobes. Merge their intervals only where they
	// actually touch. A ray passing through the cleft can miss both lobes.
	vec4 a = trim_ray(trim_ray(s,p,d,grow,common),p,d,grow,common+1);
	vec4 b = trim_ray(trim_ray(s,p,d,grow,common+2),p,d,grow,common+3);
	if (a.x>a.y || a.y<0.) return b;
	if (b.x>b.y || b.y<0.) return a;
	if (a.x>b.x) { vec4 tmp=a; a=b; b=tmp; }
	if (a.y>=b.x && b.y>a.y) a.yw=b.yw;
	return a;
}

float seam(vec3 p, int face) {
	vec3 normal = planes[face].xyz;
	float best = 8.;
	int common = kind==0 ? count-4 : count;
	for (int j=0; j<96; j++) {
		if (j>=count) break;
		if (j==face) continue;
		if (j>=common && ((p.x<0.) != (j<common+2))) continue;
		vec4 other=planes[j];
		float c=dot(normal,other.xyz);
		float gap=other.w-dot(other.xyz,p);
		if (abs(c)<.999 && gap>=0.) best=min(best,gap*inversesqrt(1.-c*c));
	}
	return best*scale_px;
}

float glint_id(vec3 marks) {
	vec3 q = fract((marks+1.)*vec3(.12461,.2717,.08861));
	q += dot(q,q.zxy + 19.72);
	return fract(q.z*(q.x+q.y));
}

// Reflections of a tall key light, black flags and a thin secondary strip.
// The same studio is sampled by the surface and the image inside the stone.
float studio(vec3 w) {
	float up=dot(w,normalize(vec3(-.48,-.78,.33)));
	float light=.47+.27*up;
	float ribbon=abs(w.x*.8+w.y*.49-w.z*.26+.23);
	light+=.28*(1.-smoothstep(.08,.28,ribbon));
	light-=.19*(1.-smoothstep(.025,.16,abs(w.y-.37*w.z-.33)));
	if (w.x>.72 && w.z<.25) light+=.22;
	return clamp(light,0.,1.);
}

vec3 crystal(vec3 hit, vec3 dir, int entry) {
	vec3 normal=planes[entry].xyz;
	mat3 to_view=transpose(view_to_cut);
	vec3 surf=to_view*reflect(dir,normal);
	vec3 d=refract(dir,normal,1./ior);
	vec3 p=hit;
	float depth=0.;
	vec3 route=vec3(float(entry),0.,0.);
	float internal_edge=100.;
	float bounce_glow=0.;
	for (int j=0; j<3; j++) {
		vec3 start=p+.00014*d;
		vec4 clip=span_of_stone(start,d,0.);
		if (clip.w<0. || clip.y<0. || clip.x>clip.y) break;
		int id=int(clip.w);
		p=start+clip.y*d;
		depth+=clip.y;
		vec3 n=planes[id].xyz;
		if (j==0) {
			route.y=clip.w;
			internal_edge=seam(p,id);
			d=reflect(d,n);
			bounce_glow=studio(to_view*d);
		} else {
			if (j==1) route.z=clip.w;
			vec3 leave=refract(d,-n,ior);
			if (dot(leave,leave)>.1) { d=leave; break; }
			d=reflect(d,n);
		}
	}
	float source=studio(to_view*d);
	float mark=glint_id(route);
	float zone=glint_id(route.yzx);
	float facing=clamp(-dot(normal,dir),0.,1.);
	float edge=seam(hit,entry);
	float level=.55*source+.19*bounce_glow+.51*mark-.24;
	level+=.15*(1.-facing)+.052*(1.7-depth);
	// Gradations in the step cut, streaks along the long axis of the pear.
	if (kind==1) level+=.11*cos((abs(p.x)+.22*p.y)*13.0+1.6*d.z);
	if (kind==2) level+=.11*hit.y-.06*p.x;
	if (kind==3) level=.55+(level-.51)*1.34+.16*(source-.5);
	float bar=surf.x*.78+surf.y*.59+.27*surf.z+.12;
	float band=abs(bar+.52*dot(hit,vec3(.7,.4,-.55)));
	level+=.11*(1.-smoothstep(.05,.26,band));
	int idx=clamp(int(floor(level*8.4+.63)),0,8);
	vec3 col=ramp[idx].rgb;
	// A thin ghost at the first internal junction, independent of crown edges.
	if (internal_edge<.45) col=mix(col,ramp[7].rgb,.58);
	float flash=dot(surf,normalize(vec3(-.39,-.81,.43)));
	float strip=abs(dot(hit,vec3(.42,.76,.12))+.63*surf.x+.25);
	if ((flash>.904 && strip<.26) || (band<.062 && surf.y<.25)) col=ramp[7].rgb;
	if ((flash>.969 && strip<.14) || (band<.031 && surf.y<.1)) col=WHITE;
	if (kind==3 && ((zone<.136 && mark>.26) || (internal_edge<.90 && zone>.72))) {
		col=fire[clamp(int(mark*4.),0,3)].rgb;
	}
	if (kind!=3 && internal_edge<.50 && zone>.78) col=fire[2].rgb;
	float ridge=edge*max(.44,facing);
	if (ridge<.42 && zone>.14) col=mix(col,ramp[8].rgb,.56);
	if (ridge<.48 && surf.y<-.27) col=ramp[8].rgb;
	if (ridge<.72 && flash>.86) col=WHITE;
	return col;
}

vec3 caustic(vec2 xy) {
	vec2 q=xy-vec2(93.,137.);
	q.x-=.27*q.y;
	vec2 size=vec2(kind==1 || kind==2 ? 38. : 44.,8.5);
	vec2 g=q/size;
	float expansion=1.+.043*cos(phase*2.);
	if (length(g)>expansion) return PAPER;
	vec3 c=vec3(.757,.754,.777);
	g.x+=.09*sin(phase);
	float ripple=.083*sin(g.x*7.5+phase*2.+g.y*2.4);
	g.y+=.14*g.x*sin(phase+.4);
	if (length(g*vec2(1.24,1.46))+ripple<1.) {
		c=mix(fire[0].rgb,PAPER,.26);
		float v=length((g+vec2(.15,.03))*vec2(1.2,1.82));
		if (kind==3) c=mix(fire[clamp(int((g.x+.82)*2.44),0,3)].rgb,WHITE,.18);
		if (v<.72+ripple) c=mix(fire[1].rgb,PAPER,.32);
		if (v<.5+ripple) c=mix(fire[3].rgb,WHITE,.25);
		if (length((g-vec2(.31,-.06))*vec2(1.,2.))<.23-ripple) c=mix(fire[2].rgb,WHITE,.37);
		vec2 beam=g+vec2(.16,.025);
		beam.y-=beam.x*(.7+.64*cos(phase));
		if (abs(beam.x)+.55*abs(beam.y)<.219+.44*ripple) c=WHITE;
	}
	return c;
}

bool star(vec2 point, vec2 center, float t) {
	float rise=max(0.,cos(t)*11.-10.);
	if (rise<.03) return false;
	vec2 q=abs(point-floor(center));
	return max(q.x,q.y)<=floor(6.*rise) && q.x*q.y<=floor(rise*2.25);
}

void fragment() {
	vec2 pixel=floor(UV*vec2(172.,152.))+.5;
	vec2 center=CENTER+vec2(0.,2.1*sin(phase*2.+.3));
	vec2 screen=(pixel-center)/scale_px;
	vec3 col=caustic(pixel);
	if (dot(screen,screen)<1.93) {
		vec3 dir=view_to_cut*vec3(0.,0.,-1.);
		vec3 eye=view_to_cut*vec3(screen,3.);
		vec4 hit=span_of_stone(eye,dir,0.);
		if (hit.x<=hit.y && hit.z>=0.) {
			col=crystal(eye+hit.x*dir,dir,int(hit.z));
		} else {
			vec4 bigger=span_of_stone(eye,dir,1.07/scale_px);
			if (bigger.x<=bigger.y) col=INK;
		}
	}
	vec2 offset=floor(pixel)-floor(center);
	if (star(offset,scale_px*vec2(-.52,-.61),phase+.28) ||
		star(offset,scale_px*vec2(.63,.37),phase-2.56) ||
		star(offset,scale_px*vec2(.21,-.28),phase-4.62)) col=WHITE;
	COLOR=vec4(col,1.);
}
