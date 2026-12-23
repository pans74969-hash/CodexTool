shader_type canvas_item;
render_mode unshaded, blend_disabled;

uniform float glare;
uniform float time_sec;
uniform float turn;
uniform int inspection;

const vec3 PAPER = vec3(.867,.859,.847);
const vec3 SHADOW = vec3(.722,.73,.754);
const vec3 OUTLINE = vec3(.094,.091,.111);
const vec3 EDGE = vec3(.94,.99,1.0);

// Quantized overlapping caustics, independent of the crystal silhouette.
float pool(vec2 p, vec2 axes, float slope, float phase) {
	p.y += slope*p.x;
	vec2 q = p / axes;
	float wave = sin(phase + 4.0*q.y + 5.0*q.x) * .054
			+ sin(phase*.7 - 6.0*q.x + 5.0*q.y) * .038;
	return length(q) + wave;
}

vec3 floor_light(vec2 pixel) {
	float t = time_sec;
	float cut = .67*smoothstep(1.16,1.35,t)+.33*smoothstep(1.60,1.79,t);
	float small = smoothstep(2.0,5.0,t);
	float reveal = smoothstep(6.60,6.84,t);
	vec2 p = pixel - vec2(128.,201.2);
	p.y -= (1.-cut)*p.x*.112;
	p.x += 0.56*p.y*cut*(1.-reveal);
	vec2 radius = mix(vec2(65.,29.),vec2(55.,20.),cut);
	radius -= small * vec2(7.,3.);
	radius = mix(radius,vec2(61.,19.5),reveal);
	vec2 s = p/radius;
	float dist = mix(length(s),max(max(abs(s.x),abs(s.y)),dot(abs(s),vec2(.62,.65))),cut*(1.-reveal));
	vec3 col = dist<=1. ? SHADOW : PAPER;
	if (reveal>0.) {
		vec2 g = (s-vec2(.073,.035))/max(.01,reveal);
		float phase = t*2.5 + 3.*turn;
		vec2 drift = vec2(.043*sin(phase),.048*cos(t*3.18));
		vec2 k = g - drift + vec2(.19-.17*turn, .065);
		if (pool(g, vec2(.84,.76), .1, phase)<1.) col=vec3(.52,.84,.943);
		if (pool(k, vec2(.57,.42), -.21, -phase)<1. ||
				pool(k-vec2(.23,-.15), vec2(.31,.29), .42, phase)<1.) col=vec3(.72,.933,1.);
		if (pool(k+.7*drift, vec2(.35,.26), -.5, phase)<1.) col=vec3(.865,.98,1.);
		if (pool(k-vec2(.038,.0), vec2(.18,.15), -.72+.92*turn, -phase)<1.) col=vec3(1.);
	} else if (length(p)<.74) col=EDGE;
	return col;
}

float seed(vec2 tile) {
	vec3 s = fract(tile.xyx * vec3(.139,.173,.113));
	s += dot(s, s.zxy + 19.7);
	return fract(s.x * (s.y + s.z));
}

// Keep timing tied to the playback clock, including when scrubbing backwards.
bool twinkle(vec2 pixel) {
	vec2 tile = floor(pixel / 21.);
	float local = (time_sec-7.2) / 1.9 + seed(tile);
	float cycle = floor(local);
	vec2 key = tile + cycle * vec2(7.,11.);
	if (seed(key+2.) > .37) return false;
	float progress = fract(local);
	if (progress > .17) return false;
	vec2 offset = floor(vec2(seed(key+3.),seed(key+5.))*13.)+4.5;
	vec2 p = abs(pixel - tile*21. - offset);
	float arm = floor(3.4*sin(progress*PI/.17));
	return min(p.x,p.y)<.5 && max(p.x,p.y)<=arm;
}

void fragment() {
	vec2 pixel = floor(UV*vec2(216.,288.)) + .5;
	vec2 x=vec2(TEXTURE_PIXEL_SIZE.x,0.);
	vec2 y=vec2(0.,TEXTURE_PIXEL_SIZE.y);
	vec4 face=texture(TEXTURE,UV);
	float left=texture(TEXTURE,UV-x).a;
	float right=texture(TEXTURE,UV+x).a;
	float top=texture(TEXTURE,UV-y).a;
	float bottom=texture(TEXTURE,UV+y).a;
	vec3 col=floor_light(pixel);
	if (face.a > .01) {
		col=face.rgb;
		float edge=max(max(left,right),max(top,bottom));
		if (edge > face.a+.013 && (inspection == 0 || time_sec < 6.72)) {
			float weight = edge>.52 ? .64 : .76;
			col = mix(col,EDGE,time_sec<6.72 ? 1. : weight);
		}
		if (time_sec>7.21 && inspection == 0 && twinkle(pixel)) col=vec3(1.);
		col=mix(col,vec3(.998,.99,1.),glare*.985);
	} else if (max(max(left,right),max(top,bottom)) > .01) {
		col=OUTLINE;
	}
	COLOR=vec4(col,1.);
}
