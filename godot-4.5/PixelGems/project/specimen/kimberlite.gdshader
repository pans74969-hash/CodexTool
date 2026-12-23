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

float fracture(vec3 p,int step) {
	if(step==0) return -p.x-.24*p.y+.14*p.z-.28;
	if(step==1) return p.x-.15*p.y+.24*p.z-.37;
	if(step==2) return p.z-.16*p.y-.15;
	return 1.9-p.z+.47*p.y;
}

float matrix_field(vec3 p) {
	vec3 q=p;
	if(host_kind==0) q.x+=.13*p.y;
	if(host_kind==1) q.y+=.15*p.x;
	if(host_kind==2) q.y*=.92;
	if(host_kind==4) q.x-=.17*p.y;
	float d=kimberlite(q);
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
	d=max(d,-fracture(p,step));
	// Fractures through the side walls run across the stone. The front
	// and back faces split vertically to fall clear of the crystal.
	float t=step<2 ? p.y+.11*p.z : p.x+.12*p.y;
	float u=step<2 ? abs(p.x)-.6 : p.y-.16;
	float ridge=abs(u+.13*p.z)-.24;
	float a=(step<2 ? -.04 : -.13)+.27*u+.24*ridge;
	float b=(step<2 ? .35 : .205)-.23*u+.18*abs(u-.14*p.z);
	if(slice_id==0) d=max(d,t-a);
	else if(slice_id==1) d=max(d,max(a-t,t-b));
	else d=max(d,b-t);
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
	float depth=slice_id<0 ? face_depth(px,0.) : -10.;
	float rim=slice_id<0 ? face_depth(px,1.07/scale_px) : -10.;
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
