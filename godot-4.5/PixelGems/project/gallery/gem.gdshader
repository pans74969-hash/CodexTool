shader_type canvas_item;
render_mode unshaded, blend_disabled;

uniform vec4 planes[96];
uniform int count;
uniform int kind;
uniform vec2 axes=vec2(1.);
uniform vec4 ramp[9];
uniform vec4 fire[4];
// The seasonal alexandrite has separate daylight and tungsten responses.
uniform vec4 tungsten[9];
uniform float lamplight = 0.;
uniform float ior;
uniform mat3 view_to_cut;
uniform float phase;
uniform float scale_px;
uniform vec3 stock;
uniform bool carving = false;
uniform float cut_age[96];
uniform float polish = 1.;
uniform float shadow_scale = 1.;
// The workshop renders only the stone, above a separate moving lap.
uniform bool workshop = false;
uniform float girdle_radius = 2.;
uniform float feed_offset = 0.;
uniform float inverse_focal = 0.;
// Offcuts dissolve into pixels at the work area's edges, before the HUD.
uniform float offcut_y = -500.;
uniform vec4 rim_shadow=vec4(0.);
uniform int lap_face = -1;
uniform float show_facet = 0.;
uniform float facet_gloss[57];
uniform float reveal = 0.;
uniform float release_light = 0.;
// Additional half-spaces for the uncut crystal and any permanent overcuts.
uniform bool journey = false;
uniform vec4 limits[28];
uniform int limit_count = 0;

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

// The stock is an ellipsoid with small planar breaks. Negative IDs denote
// unworked material. The finished crystal keeps its original face indices.
vec3 crust_normal(int i) {
	float az=float(i)*2.39996+float(kind)*1.61;
	float z=1.-(float(i)+.5)/9.;
	return vec3(sqrt(1.-z*z)*vec2(cos(az),sin(az)),z);
}

vec4 raw_span(vec3 p,vec3 d,float grow) {
	vec3 bounds=stock+vec3(grow);
	vec3 q=p/bounds;
	vec3 v=d/bounds;
	float a=dot(v,v), b=dot(q,v);
	float disc=b*b-a*(dot(q,q)-1.);
	if (disc<0.) return vec4(1.,-1.,-1.,-1.);
	vec4 s=vec4((-b-sqrt(disc))/a,(-b+sqrt(disc))/a,-2.,-2.);
	for (int i=0; i<18; i++) {
		vec3 n=crust_normal(i);
		float den=dot(v,n);
		float gap=.925+.032*sin(14.2*float(i)+float(kind))-dot(q,n);
		if (abs(den)<.00001) {
			if (gap<0.) return vec4(1.,-1.,-1.,-1.);
			continue;
		}
		float dist=gap/den;
		if (den<0. && dist>s.x) s.xz=vec2(dist,-3.-float(i));
		if (den>0.) s.y=min(s.y,dist);
	}
	return s;
}

// When only one side of the heart notch has been cut, the untouched
// lobe stops at the symmetry plane instead of hiding the first incision.
vec4 half_lobe(vec4 s,float x,float dx,float grow) {
	if(abs(dx)<.000001) {
		if(x>grow) s.y=-100.;
	} else {
		float t=(grow-x)/dx;
		if(dx<0. && t>s.x) s.xz=vec2(t,-1.);
		if(dx>0. && t<s.y) s.yw=vec2(t,-1.);
	}
	return s;
}

vec4 cut_span(vec3 p, vec3 d, float grow) {
	vec4 s = carving ? raw_span(p,d,grow) : vec4(-9., 9., -1., -1.);
	// The final round girdle is swept around the stone's axis. It does
	// not introduce any extra flat facets between the upper and lower halves.
	if (workshop && girdle_radius<1.5) {
		float r=girdle_radius+grow;
		float a=dot(d.xy,d.xy), b=dot(p.xy,d.xy), c=dot(p.xy,p.xy)-r*r;
		if (a<.000001) {
			if (c>0.) s.y=-10.;
		} else {
			float disc=b*b-a*c;
			if (disc<0.) return vec4(1.,-1.,-1.,-1.);
			float enter=(-b-sqrt(disc))/a;
			if (enter>s.x) s.xz=vec2(enter,-30.);
			float leave=(-b+sqrt(disc))/a;
			if (leave<s.y) s.yw=vec2(leave,-30.);
		}
	}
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
	if(journey) {
		bool emptyA=planes[common].w>2.6 && planes[common+1].w>2.6;
		bool emptyB=planes[common+2].w>2.6 && planes[common+3].w>2.6;
		if(emptyA!=emptyB) {
			a=half_lobe(a,-p.x,-d.x,grow);
			b=half_lobe(b,p.x,d.x,grow);
		}
	}
	if (a.x>a.y || a.y<0.) return b;
	if (b.x>b.y || b.y<0.) return a;
	if (a.x>b.x) { vec4 tmp=a; a=b; b=tmp; }
	if (a.y>=b.x && b.y>a.y) a.yw=b.yw;
	return a;
}

vec4 span_of_stone(vec3 p, vec3 d, float grow) {
	vec4 s = cut_span(p,d,grow);
	for(int i=0;i<28;i++) {
		if(i>=limit_count || s.x>s.y) break;
		vec4 f=limits[i];
		float den=dot(d,f.xyz);
		float gap=f.w+grow-dot(p,f.xyz);
		if(abs(den)<.000001) {
			if(gap<0.) s.y=-100.;
		} else {
			float t=gap/den;
			if(den<0. && t>s.x) s.xz=vec2(t,-100.-float(i));
			if(den>0. && t<s.y) s.yw=vec2(t,-100.-float(i));
		}
	}
	return s;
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

vec3 crust(vec3 p,int id) {
	vec3 n=id==-2 ? normalize(p/(stock*stock)) : normalize(crust_normal(-id-3)/stock);
	vec3 key=view_to_cut*normalize(vec3(-.65,-.83,.61));
	vec3 cell=floor(p*17.);
	float grain=glint_id(cell);
	float layer=glint_id(floor(p*6.));
	float light=dot(n,key)+.18*layer;
	float shade=light>.86 ? .64 : (light>.34 ? .51 : (light>-.27 ? .40 : .29));
	shade+=grain>.92 ? .10 : (grain<.11 ? -.09 : 0.);
	vec3 tone=mix(vec3(shade),ramp[1].rgb,.21);
	// Flecks of mineral run through the rind in object space.
	float vein=abs(p.y+.39*p.x+.21*p.z+.11*sin(p.x*5.+float(kind))-.085*layer);
	if ((vein<.072 && grain>.22) || (layer>.88 && grain>.73))
		tone=ramp[light>.41 ? 4 : 2].rgb;
	if (grain>.982) tone=mix(ramp[6].rgb,WHITE,.2);
	return tone;
}

#include "res://workshop/mineral_body.gdshaderinc"

vec3 unfinished(vec3 p,int id) {
	vec3 n=limits[id].xyz;
	vec3 v=transpose(view_to_cut)*n;
	float light=dot(v,normalize(vec3(-.54,-.79,.59)));
	float grit=glint_id(floor(p*31.));
	float band=glint_id(floor(p*vec3(6.,11.,9.)));
	float value=3.48+2.48*light+.67*(band-.5);
	if(grit<.06) value-=.85;
	if(grit>.93) value+=.93;
	float edge=10.;
	for(int i=0;i<28;i++){
		if(i>=limit_count) break;
		if(i!=id) edge=min(edge,limits[i].w-dot(limits[i].xyz,p));
	}
	if(edge*scale_px<.62) value+=1.65;
	// A glancing reflection on exposed faces as the rough turns in air.
	if(release_light>0.) {
		float spec=dot(v,normalize(vec3(-.48,-.36,.8)));
		value+=release_light*(.6+3.1*smoothstep(.78,.97,spec));
	}
	if(kind==0 || kind==6 || kind==12 || kind==8 || kind==1 || kind==4 || kind==14 || kind==11){
		float line=(kind==6 || kind==0) ? p.y : ((kind==12) ? p.z : p.x+.32*p.z);
		if(fract(line*13.+.032*band)<.21) value-=.86;
	}
	if(kind==2 || kind==11) value+=p.y*.65;
	vec3 raw=zoned(p,tone(value),value*.12);
	if(kind>=18 && kind!=28) raw=mix(raw,material_body(p,view_to_cut[2],0.)*(.51+.1*value),.73);
	if(kind>=18) raw=rind(p,raw,value);
	return mix(raw,vec3(.87,.86,.91),.14);
}

float gloss_at(int id) {
	if(journey) return cut_age[id];
	return facet_gloss[id];
}

vec3 matte_cut(vec3 p,int id) {
	vec3 n=planes[id].xyz;
	vec3 v=transpose(view_to_cut)*n;
	float light=dot(v,normalize(vec3(-.54,-.79,.82)))+.28*(glint_id(n*15.)-.5);
	int k=clamp(int(floor(light*2.7+3.7)),1,7);
	vec3 c=mix(ramp[k].rgb,vec3(.84,.84,.86),.23);
	c=zoned(p,c,float(k)*.125);
	if(kind>=18 && kind!=28) c=mix(c,material_body(p,view_to_cut[2],0.)*(.56+.09*float(k)),.69);
	if (workshop) {
		// Keep the gallery's unpolished color steps, with restrained scuff
		// marks fixed to each facet, including the horizontal table.
		vec3 axis=abs(n.z)>.99 ? vec3(1.,0.,0.) : normalize(cross(n,vec3(0.,0.,1.)));
		vec2 uv=scale_px*vec2(dot(p,axis),dot(p,cross(n,axis)));
		float row=floor(uv.y-.22*uv.x);
		float stroke=glint_id(vec3(floor(uv.x/10.+fract(.37*row)*4.),row,9.));
		float dust=glint_id(vec3(floor(uv),float(id)));
		if (stroke<.12 || dust<.036) c=mix(c,ramp[max(k-2,0)].rgb,.23);
		if (stroke>.91 || dust>.95) c=mix(c,ramp[8].rgb,.37);
	}
	float edge=seam(p,id)*max(.4,v.z);
	if (edge<.55) c=ramp[8].rgb;
	// The free pass lights only the visible polygons being ground together.
	if (journey && lap_face==-3 && cut_age[id]>0.) {
		float amount=cut_age[id];
		// A pale, solid patch follows the advancing plane, even where
		// its boundary is still formed by the irregular raw crystal.
		for(int i=0;i<28;i++) {
			if(i>=limit_count) break;
			edge=min(edge,(limits[i].w-dot(limits[i].xyz,p))*scale_px);
		}
		vec3 pale=mix(ramp[8].rgb,WHITE,.48);
		vec3 facet_tint=edge<1.05 ? WHITE : mix(c,pale,.59);
		c=mix(c,facet_tint,amount);
	}
	if (workshop && id==count-1 && show_facet>0.)
		c=mix(c,fire[0].rgb,show_facet*(edge<.84 ? .95 : .23));
	if (carving) {
		float u=cut_age[id];
		if (u<.94) c=WHITE;
		else if (u<1.24) c=ramp[7].rgb;
	}
	return c;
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

#ifdef RUBY_LOUPE
#include "res://shop/ruby_optics.gdshaderinc"
#endif

vec3 crystal(vec3 hit, vec3 dir, int entry) {
	vec3 normal=planes[entry].xyz;
	if(kind>=18 && kind!=28) return cabochon(hit,dir,normal);
	mat3 to_view=transpose(view_to_cut);
	vec3 surf=to_view*reflect(dir,normal);
	vec3 d=refract(dir,normal,1./ior);
	vec3 p=hit;
	float depth=0.;
	vec3 route=vec3(float(entry),0.,0.);
	float internal_edge=100.;
	float bounce_glow=0.;
	float clarity=1.;
#ifdef RUBY_LOUPE
	vec4 trace=vec4(0.);
#endif
	for (int j=0; j<3; j++) {
		vec3 start=p+.00014*d;
		vec4 clip=span_of_stone(start,d,0.);
		if ((clip.w<0. && clip.w!=-30.) || clip.y<0. || clip.x>clip.y) break;
		int id=int(clip.w);
		p=start+clip.y*d;
		depth+=clip.y;
#ifdef RUBY_LOUPE
		vec4 segment=ruby_segment(start,d,clip.y)*(j==0 ? 1. : (j==1 ? .47 : .23));
		trace.xy=max(trace.xy,segment.xy);
		if(abs(segment.z)>abs(trace.z)) trace.z=segment.z;
		trace.w+=segment.w;
#endif
		vec3 n;
		if (id==-30) n=normalize(vec3(p.xy,0.));
		else {
			n=planes[id].xyz;
			if (workshop) clarity=min(clarity,.54+.46*gloss_at(id));
		}
		if (j==0) {
			route.y=clip.w;
			if (id>=0) internal_edge=seam(p,id);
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
	float level=.76*source+.22*bounce_glow+.36*mark-.30;
	level+=.15*(1.-facing)+.052*(1.7-depth);
	// Gradations in the step cut, streaks along the long axis of the pear.
	if (kind==1) level+=.11*cos((abs(p.x)+.22*p.y)*13.0+1.6*d.z);
	if (kind==2) level+=.11*hit.y-.06*p.x;
	if (kind==3) level=.55+(level-.51)*1.34+.16*(source-.5);
	float warm=0.;
	if (kind==5) {
		// Rays exiting towards the string of bulbs pick up warm light
		// earlier. Reflected paths stay distinct through the transition.
		vec3 exit_ray=to_view*d;
		float lamp=dot(exit_ray,normalize(vec3(.58,-.74,.36)));
		float bias=.245*lamp+.34*(zone-.5)+.09*(surf.x+p.y*.65);
		warm=smoothstep(.385,.615,lamplight+bias*4.*lamplight*(1.-lamplight));
		level=.49+(level-.445)*1.19+.14*(source-.5);
		level+=warm*(.31*smoothstep(.68,.99,lamp)-.032);
	}
	float bar=surf.x*.78+surf.y*.59+.27*surf.z+.12;
	float band=abs(bar+.52*dot(hit,vec3(.7,.4,-.55)));
	// Deep paths retain the body colour, short ones catch the pavilion light.
	level+=.09*(1.-smoothstep(.03,.19,band));
	level+=.10*(studio(surf)-.5)-.07*smoothstep(1.4,3.5,depth);
	level=.46+1.12*(level-.46);
	int idx=clamp(int(floor(level*8.4+.63)),0,8);
	vec3 col=zoned(hit,ramp[idx].rgb,level);
	if(kind==8) col=mix(col,col.bgr*vec3(.78,.62,1.)+vec3(.08,.01,.46),.59*smoothstep(-.44,.4,dir.x+surf.y*.17));
	if(kind==16) col=mix(col,tone(level*8.).bgr*vec3(.96,1.,.52),.77*smoothstep(-.18,.52,dir.x+.39*d.x));
	if(kind==14) col*=vec3(.99,1.-.37*abs(hit.y),1.);
	if(kind==15 && zone<.1 && mark>.48) col=mix(col,vec3(.44,.92,1.),.74);
	if(kind==28){
		float copper=glint_id(floor(hit*31.));
		if(copper>.867) col=mix(vec3(.75,.24,.08),vec3(1.,.95,.69),smoothstep(-.44,.76,sin(copper*94.+dir.x*14.)));
	}
	vec3 bright=ramp[7].rgb;
	vec3 rim=ramp[8].rgb;
	if(kind==5){
		col=mix(col,tungsten[idx].rgb,warm);
		bright=mix(bright,tungsten[7].rgb,warm);
		rim=mix(rim,tungsten[8].rgb,warm);
		if (zone<.075 && idx>2) col=mix(col,fire[warm>.5 ? 1 : 0].rgb,.63);
	}
	// A thin ghost at the first internal junction, independent of crown edges.
	if (internal_edge<.32) col=mix(col,bright,.18+.25*source);
	float flash=dot(surf,normalize(vec3(-.39,-.81,.43)));
	float strip=abs(dot(hit,vec3(.42,.76,.12))+.63*surf.x+.25);
	float window=1.-smoothstep(.015,.082,band);
	float key=smoothstep(.89,.99,flash)*(1.-smoothstep(.06,.24,strip));
	float reflection=max(key,window*(1.-smoothstep(-.52,.28,surf.y)));
	col=mix(col,bright,.12*window+.64*reflection);
	if (reflection>.84) col=mix(col,WHITE,.78);
	if (source>.90 && mark>.58) col=mix(col,WHITE,.64);
	if (kind==3 && ((zone<.082 && mark>.26) || (internal_edge<.90 && zone>.72))) {
		col=fire[clamp(int(mark*4.),0,3)].rgb;
	}
	if (kind!=3 && internal_edge<.35 && zone>.86) col=fire[warm>.5 ? 3 : 2].rgb;
	if(kind==5 && internal_edge<.79 && zone<.34 && surf.y<.35){
		// Small echoes of the green and red bulbs follow the pavilion.
		col=mix(col,mix(tungsten[6].rgb,ramp[6].rgb,warm),.67*lamplight);
	}
	float ridge=edge*max(.44,facing);
#ifdef RUBY_LOUPE
	col=mix(ruby_body(col,trace,depth),col,.65*reflection);
#ifdef RUBY_INSPECT
	// In inspection mode a diffuse backlight suppresses repeated images.
	// Sample only the direct chord, clipped to this crystal's two surfaces.
	if(transmitted>0.){
		float length_in_stone=max(0.,span_of_stone(hit+.0001*dir,dir,0.).y);
		vec4 direct=ruby_segment(hit,dir,length_in_stone);
		direct.x=min(1.,direct.x*1.25);
		direct.z=clamp(direct.z*1.38,-1.,1.);
		float light=clamp(1.-.52*length_in_stone+.11*source,.0,1.);
		vec3 tint=mix(ramp[3].rgb,ramp[7].rgb,floor(light*12.)/12.);
		vec3 transmission=ruby_body(tint,direct,length_in_stone);
		col=mix(col,transmission,transmitted*(.94-.23*reflection));
	}
#endif
#endif
	if (ridge<.42 && zone>.14) col=mix(col,rim,.12+.28*source);
	if (ridge<.48 && surf.y<-.27) col=mix(col,rim,.63);
	if (ridge<.72 && flash>.86) col=WHITE;
	if (clarity<1.) col=mix(ramp[5].rgb,col,clarity);
	return col;
}

vec3 caustic(vec2 xy) {
	vec2 q=xy-vec2(93.,137.);
	q.x-=.27*q.y;
	vec2 size=vec2(kind==1 || kind==2 ? 38. : 44.,8.5);
	size*=shadow_scale;
	vec2 g=q/size;
	float expansion=1.+.043*cos(phase*2.)+(1.-polish)*.12;
	if (length(g)>expansion) return PAPER;
	vec3 c=vec3(.757,.754,.777);
	if (polish<.01) return c;
	g/=max(.001,smoothstep(.04,.80,polish));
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
	vec2 pixel=floor(UV*vec2(172.,journey ? 168. : 152.))+.5;
	if (offcut_y > -300.) {
		float y=pixel.y+offcut_y;
		float alpha=COLOR.a*smoothstep(29.,49.,y)*(1.-smoothstep(178.,199.,y));
		float rank=fract(dot(floor(pixel),vec2(.75487766,.5698403)));
		if (rank>=alpha) discard;
	}
	if(journey) pixel.y-=16.;
	vec2 center=CENTER+vec2(0.,2.1*sin(phase*2.+.3));
	if (workshop) center=CENTER+vec2(0.,feed_offset);
	vec2 screen=(pixel-center)/scale_px;
	vec3 col=workshop ? PAPER : caustic(pixel);
	bool covered=false;
	// The blank and its ink outline extend past the finished cut's bounding circle.
	if (journey || dot(screen,screen)<(carving ? 2.45 : 1.93)) {
		// A fixed pinhole looking down the lap spindle. The ray crosses
		// the workpiece centre plane at screen, then diverges with depth.
		vec2 slope=(pixel-center)*inverse_focal;
		vec3 dir=view_to_cut*normalize(vec3(slope,-1.));
		vec3 eye=view_to_cut*vec3(screen-3.*slope,3.);
		vec4 hit=span_of_stone(eye,dir,0.);
		if (hit.x<=hit.y) {
			covered=true;
			vec3 p=eye+hit.x*dir;
			int face=int(hit.z);
			if (face==-30) {
				float light=dot(normalize(p.xy),(view_to_cut*vec3(-.65,-.6,.5)).xy);
				col=ramp[light>.1 ? 6 : (light>-.54 ? 4 : 3)].rgb;
				if (polish>.95 && light>.39) col=WHITE;
			} else if (face<=-100) col=unfinished(p,-100-face);
			else if (face<0) col=crust(p,face);
			else if (workshop && polish>0.) {
				// The lap changes finish only. Reuse the original 57 face IDs
				// for the surface, transmitted light and internal reflections.
				float gloss=gloss_at(face);
				if (gloss<=0.) col=matte_cut(p,face);
				else if (gloss>=1.) col=crystal(p,dir,face);
				else col=mix(matte_cut(p,face),crystal(p,dir,face),gloss);
				if (lap_face==-3 && reveal>0. && reveal<1.) {
					float sweep=dot(screen,vec2(.61,.81))+1.36-2.72*reveal;
					if (abs(sweep)<.14) col=mix(col,ramp[7].rgb,.58);
					if (abs(sweep)<.055 || abs(sweep-.225)<.015) col=WHITE;
				}
			}
			else if (polish>=1.) col=crystal(p,dir,face);
			else if (polish<=0.) col=matte_cut(p,face);
			else {
				float front=dot(screen,vec2(.61,.81))+1.49-2.98*polish;
				col=front>0. ? matte_cut(p,face) : crystal(p,dir,face);
				if (abs(front)<.17) col=ramp[7].rgb;
				if (abs(front)<.093 || abs(front-.245)<.014) col=WHITE;
			}
			// Light only the visible surface currently touching the lap. The
			// ray's face ID follows the growing polygon even through the heart cleft.
			if (journey && ((lap_face>=0 && face==lap_face) || (lap_face==-2 && face==-30))) {
				// A thin slurry desaturates the entire contact polygon evenly.
				vec3 base=mix(ramp[4].rgb,ramp[6].rgb,.36);
				vec3 milk=mix(base,vec3(.95,.95,.91),.43);
				col=mix(col,milk,polish>0. ? .49 : .66);
			}
		} else {
			vec4 bigger=span_of_stone(eye,dir,1.07/scale_px);
			if (bigger.x<=bigger.y) { col=INK; covered=true; }
		}
	}
	if (covered && rim_shadow.w>0.) {
		float gap=abs(length(pixel-center-rim_shadow.xy)-rim_shadow.z+4.);
		col*=1.-rim_shadow.w*.28*(1.-smoothstep(1.,10.,gap));
	}
#ifndef RUBY_LOUPE
	vec2 offset=floor(pixel)-floor(center);
	if (polish>.61 && (!workshop || reveal>.87) && (star(offset,scale_px*vec2(-.52,-.61),phase+.28) ||
		star(offset,scale_px*vec2(.63,.37),phase-2.56) ||
		star(offset,scale_px*vec2(.21,-.28),phase-4.62))) { col=WHITE; covered=true; }
	#endif
	if (workshop && !covered) discard;
	COLOR=vec4(col,1.);
}
