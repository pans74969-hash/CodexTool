shader_type canvas_item;
render_mode unshaded;

uniform mat3 eye_to_rock;
uniform mat3 view_to_cut;
uniform vec4 planes[96];
uniform int count;
uniform vec4 land[9];
uniform float size_px;
uniform float scale_px;
uniform float phase;
uniform vec2 origin;
uniform vec3 gem_pos;
uniform bool see_inside = false;
uniform float excavation = 0.;
uniform int host_kind = 3;
uniform bool mining = false;
uniform bool enclosed = false;
uniform vec4 profiles[4];
uniform vec3 opening;
uniform float check_origin;
uniform vec4 scars[12];
uniform bool seam_visible = false;
// Each loose slice uses the same rock coordinates, grain and fracture plane
// as the material removed from the host by the current strike.
uniform int slice_id = -1;
uniform mat3 rock_to_gem;
uniform vec3 socket;

#include "res://specimen/rock_common.gdshaderinc"

// Match the gallery's ray interval, measured in world units along the view ray.
float face_depth(vec2 px, float grow) {
	vec3 p=view_to_cut*vec3((px-gem_pos.xy)/scale_px,0.);
	vec3 d=view_to_cut*vec3(0.,0.,-1.);
	float enter=-10.,leave=10.;
	for(int i=0;i<96;i++){
		if(i>=count) break;
		vec4 f=planes[i];
		float den=dot(d,f.xyz);
		float gap=f.w+grow-dot(p,f.xyz);
		if(abs(den)<.000001){
			if(gap<0.) return -10.;
		} else if(den<0.) enter=max(enter,gap/den);
		else leave=min(leave,gap/den);
		if(enter>leave) return -10.;
	}
	return gem_pos.z-enter*scale_px/size_px;
}

vec2 work_pixel(vec3 p) {
	return vec2(108.,112.)+69.*vec2(p.x,dot(p.yz,vec2(.97803,.20846)));
}

// This signed distance is shared by the growing trace, retained solid
// and falling slab. No extra cut appears when the last blow lands.
float fault_offset(vec2 px,int step) {
	vec4 f=profiles[step];
	float u=step==2 ? px.x : px.y;
	float v=f.x+f.y*(u-110.);
	v+=.36*(abs(mod(u+f.z,19.)-9.5)-4.75);
	v+=.44*(abs(mod(u+f.w,7.)-3.5)-1.75);
	return (step==2 ? px.y : px.x)-v;
}

float fracture(vec3 p,int step) {
	vec2 px=work_pixel(p);
	float across=fault_offset(px,step)/69.;
	if(step==0) return -across*.69;
	if(step==1) return across*.69;
	// The front plate releases above the transverse seam.
	if(step==2) return -across*.7;
	return 1.;
}

// A closed, chamfered core around the raw crystal. All the loose pieces
// sample this same solid, so the crown of the rock falls off with the sides.
float closed_rock(vec3 p) {
	vec3 q=p+vec3(.02,.025,-.012);
	// Tilt the host's fracture planes independently of the hidden crystal.
	vec2 axis=host_kind==0 ? vec2(.970,.243) : host_kind==1 ? vec2(.94,-.342) :
		host_kind==2 ? vec2(.852,.524) : host_kind==3 ? vec2(.988,-.156) : vec2(.926,.378);
	q.xy=mat2(axis,vec2(-axis.y,axis.x))*q.xy;
	vec3 a=abs(q);
	float d=max(a.x-1.01,max(a.y-.82,a.z-.86));
	d=max(d,.7071*max(a.x+a.y,max(a.x+a.z,a.y+a.z))-.846);
	d=max(d,.57735*(a.x+a.y+a.z)-.889);
	d=max(d,dot(q,vec3(-.27,-.91,.31))-.79);
	d=max(d,dot(q,vec3(.56,-.78,.26))-.79);
	d=max(d,dot(q,vec3(.12,-.61,.78))-.805);
	// Interlocking chunks and short broken ridges interrupt broad planes.
	vec3 v=vec3(.951*q.x-.309*q.y,.309*q.x+.951*q.y,q.z);
	d=min(d,block(v-vec3(-.25,-.57,.41),vec3(.37,.295,.31)));
	d=min(d,block(v-vec3(.39,-.41,.53),vec3(.28,.278,.305)));
	d=min(d,block(q-vec3(.29,-.65,.055),vec3(.301,.258,.39)));
	d=min(d,block(q-vec3(-.56,-.46,-.26),vec3(.35,.274,.324)));
	d=min(d,block(q-vec3(-.56,-.44,.38),vec3(.253,.244,.334)));
	d=min(d,block(v-vec3(.54,-.17,.52),vec3(.224,.287,.29)));
	return d;
}

float matrix_field(vec3 p) {
	vec3 q=p;
	if(host_kind==0) q.x+=.13*p.y;
	if(host_kind==1) q.y+=.15*p.x;
	if(host_kind==2) q.y*=.92;
	if(host_kind==4) q.x-=.17*p.y;
	float d=kimberlite(q);
	if(enclosed) d=min(d,closed_rock(p));
	if(mining) {
		// The front lip fractures with the first two blows.
		float lip=block(p-vec3(-.055,-.12,.66),vec3(.589,.449,.25));
		lip=max(lip,-p.y+.27*p.x-.526);
		d=min(d,lip);
	}
	int step=int(excavation);
	for(int i=0;i<4;i++){
		if(i>=step) break;
		d=max(d,fracture(p,i));
	}
	if(slice_id<0) return d;
	if(step==3) {
		float cut=fault_offset(work_pixel(p),3)*.0071;
		d=max(d,slice_id==0 ? cut : -cut);
	} else {
		d=max(d,-fracture(p,step));
	}
	// The back of a loose piece has a cavity where the gem was seated.
	if(d<.05) {
		vec3 qg=rock_to_gem*(p-socket);
		float gap=-10.;
		for(int i=0;i<24;i++){
			if(i>=count) break;
			gap=max(gap,dot(qg,planes[i].xyz)-planes[i].w*scale_px/size_px);
		}
		d=max(d,-gap);
	}
	return d;
}
vec3 normal_at(vec3 p) {
	vec2 h=vec2(.003,0.);
	return normalize(vec3(matrix_field(p+h.xyy)-matrix_field(p-h.xyy),matrix_field(p+h.yxy)-matrix_field(p-h.yxy),matrix_field(p+h.yyx)-matrix_field(p-h.yyx)));
}

// Abraded grains are anchored on the contacted face only. A shallow
// bevel catches light on one side and shades the crushed grains below.
vec3 seam_color(vec3 p,vec3 base) {
	int wall=int(excavation);
	vec2 px=work_pixel(p);
	if(wall>3 || p.z-.21314*p.y < -.15) return base;
	float u=wall==2 ? px.x : px.y;
	float offset=fault_offset(px,wall);
	float d=abs(offset);
	if(d>6.) return base;
	float noise=hash(floor(vec3(px,p.z*17.)));
	if(opening.z>.01 && u>=opening.x && u<=opening.y) {
		float width=.56+opening.z*1.08+noise*.26;
		// Short branching splinter on the waste side of the score.
		float branch=check_origin-4.-u;
		float side=wall==0 ? -offset : offset;
		if(branch>0. && branch<8. && abs(side-branch*.67)<.78) return mix(base,INK,.87);
		if(d<width) return mix(base,INK,.8+.2*opening.z);
		if(d<width+1.) return mix(base,offset>0. ? land[8].rgb : land[1].rgb,.73);
	}
	float wear=0.;
	for(int i=0;i<12;i++){
		vec4 mark=scars[i];
		if(mark.w<.5) continue;
		float taper=abs(u-mark.x+offset*.7);
		float scale=(wall<2 ? 1. : .72)*(.63+.18*mark.y);
		wear=max(wear,scale*(3.8+mark.z*2.)-taper*.53-d);
	}
	if(wear<.18+1.25*noise) return base;
	vec3 chalk=mix(land[8].rgb,vec3(1.),.46);
	if(offset<-.65) return mix(base,land[1].rgb,.66);
	return mix(base,chalk,.56+.41*noise);
}

vec3 color_rock(vec3 p,vec3 n,vec3 gem_center) {
	vec3 key=eye_to_rock*normalize(vec3(-.63,-.94,.48));
	vec3 front=transpose(eye_to_rock)*n;
	vec3 pn=floor(n*20.+.5);
	float light=dot(n,key);
	float ao=matrix_field(p+n*.122);
	float level=3.32+3.32*light+.46*front.z+.73*(hash(pn)-.5);
	if(ao<.049) level-=.97;
	if(ao<.021) level-=.90;
	// Use only a few chips, in the same pixel scale as the gallery.
	vec3 cell=floor(p*20.);
	float grit=hash(cell);
	float fleck=hash(floor(p*8.));
	if(host_kind==0 && abs(sin(7.*p.y+4.*p.x+sin(p.x*10.)+.3*fleck))<.16) level-=1.7;
	if(host_kind==1 && fract(9.*p.y+2.*p.x+.2*fleck)<.22) level+=1.66;
	if(host_kind==2 && fleck>.75) level-=1.45;
	if(host_kind==4) level+=floor(fleck*4.)-1.5;
	if(grit>.938 && fleck>.51) level+=1.35;
	if(grit<.10 && fleck<.43) level-=1.16;
	vec3 local=view_to_cut*transpose(eye_to_rock)*(p-gem_center);
	float gap=dot(abs(local),vec3(.57735))-.59*scale_px/size_px;
	if (host_kind==3 && gap<.016) return INK;
	if (host_kind==3 && gap<.085) level-=1.2;
	vec3 l=view_to_cut*transpose(eye_to_rock)*key;
	for(int i=1;i<9;i++) {
		if(dot(abs(local+.085*float(i)*l),vec3(.57735))<.59*scale_px/size_px){
			level-=1.87;
			break;
		}
	}
	int k=clamp(int(floor(level+.5)),0,7);
	vec3 col=land[k].rgb;
	if(fleck>.905 && grit>.92 && k>3) col=land[8].rgb;
	// Broken short traces of light along exposed ridges.
	float ridge=matrix_field(p+.037*(key-n*light));
	if(ridge>.009 && light>.04 && grit>.15) col=land[min(k+2,8)].rgb;
	if(ridge<-.009 && k<4) col=land[max(k-1,0)].rgb;
	if(seam_visible && slice_id<0) col=seam_color(p,col);
	return col;
}

void fragment() {
	vec2 px=floor(UV*vec2(216.,178.))+.5;
	vec2 screen=(px-origin)/size_px;
	vec3 ray=eye_to_rock*vec3(0.,0.,-1.);
	vec3 eye=eye_to_rock*vec3(screen,2.);
	float z=0.,near_d=1.;
	vec3 p=eye;
	for(int i=0;i<88;i++){
		float dist=matrix_field(p);
		near_d=min(near_d,dist);
		if(dist<.00024 || z>3.7) break;
		z+=dist*.932;
		p=eye+ray*z;
	}
	bool exposed=slice_id<0 && (!enclosed || excavation>0.);
	float depth=exposed ? face_depth(px,0.) : -10.;
	float rim=exposed ? face_depth(px,1.07/scale_px) : -10.;
	bool through=depth>-5.;
	if(near_d>.014) {
		if(slice_id>=0 || px.y<145. || rim>-5.) discard;
		COLOR=vec4(cast_shadow(px),1.);
	} else if(through && (depth>2.-z || near_d>=.00024)) {
		// The exposed crystal receives less light near the lip of the socket.
		vec3 hit=eye+ray*(2.-depth);
		float gap=matrix_field(hit);
		float shade=gap<.025 ? .39 : (gap<.076 ? .23 : (gap<.14 ? .11 : 0.));
		COLOR=vec4(land[1].rgb,shade);
	} else {
		vec3 col=INK;
		if(near_d<.00024 && rim<2.-z) {
			vec3 pos=eye_to_rock*vec3((gem_pos.xy-origin)/size_px,gem_pos.z);
			col=color_rock(p,normal_at(p),slice_id>=0 ? socket : pos);
		}
		COLOR=vec4(col,see_inside && through ? .28 : 1.);
	}
}
