shader_type canvas_item;
render_mode unshaded, blend_disabled;

// The visible solid is the intersection of an ellipsoid and all active half-spaces.
// RGB holds the pigment. Alpha stores the face index for the second pass.
uniform vec4 planes[48];
uniform int plane_count;
uniform int fresh_face;
uniform mat3 world_to_stone;
uniform vec2 center;
uniform float radius = 46.2;
uniform bool polished;

// The two lanes sample coarse and fine flecks in stone space. Keep the
// rounding of the cell boundaries and thresholds stable as the stone turns.
float rock_flecks(vec3 pos) {
	const vec2 cells = vec2(13., 20.);
	vec2 x = fract(floor(pos.x * cells) * .1031);
	vec2 y = fract(floor(pos.y * cells) * .103);
	vec2 z = fract(floor(pos.z * cells) * .0973);
	// Keep the GPU's dot-product rounding at both sampling frequencies.
	vec3 coarse = vec3(x.x, y.x, z.x);
	vec3 fine = vec3(x.y, y.y, z.y);
	vec2 offset = vec2(dot(coarse, coarse.yxz + 33.33), dot(fine, fine.yxz + 33.33));
	vec2 samples = fract(((x + offset) + (y + offset)) * (z + offset));
	return dot(step(vec2(.92, .93), samples), vec2(.041, .025));
}

vec3 rock(vec3 pos, vec2 screen) {
	float h = screen.y + 0.27*screen.x;
	vec3 stone = h < -0.38 ? vec3(0.56,0.60,0.61) :
				h < 0.40 ? vec3(0.466,0.51,0.53) : vec3(0.385,0.41,0.43);
	return stone - rock_flecks(pos);
}

const vec3 ICE = vec3(.816,.944,.982);
const vec3 SKY = vec3(.663,.884,.959);
const vec3 LAKE = vec3(.446,.772,.877);
const vec3 TEAL = vec3(.290,.660,.781);
const vec3 DEEP = vec3(.169,.538,.672);
const vec3 GLINT = vec3(.938,.995,1.0);

vec3 matte(vec3 normal) {
	float lit = dot(normal, normalize(vec3(-0.56,-0.74,0.82)));
	return lit > 0.48 ? ICE : lit > -0.11 ? SKY : vec3(.49,.79,.88);
}

// Orthographic camera. All intersections and normals stay in stone space.
// A path joins three facets. Its variation is constant until one hit changes.
uniform float ior : hint_range(1.01, 2.5, 0.01) = 1.59;
uniform float path_weight : hint_range(0., 1.) = .52;
uniform float key_cutoff : hint_range(.7, 1.) = .973;
uniform float fire_width : hint_range(0., 1.) = .64;
uniform int inspection = 0;
uniform vec3 lamp = vec3(.73, .40, -.55);
uniform vec3 softbox = vec3(-.29, -.87, -.4);
uniform vec3 rim_lamp = vec3(-.50, -.60, -.63);
uniform uint color_seed = 140764u;

float signature(ivec3 path) {
	// Small integer avalanche, independent of screen position and frame time.
	uint k = uint(path.x * 4096 + path.y * 64 + path.z + 1) + color_seed;
	k = (k ^ (k >> 16u)) * 0x7feb352du;
	k = (k ^ (k >> 15u)) * 0x846ca68bu;
	return float((k ^ (k >> 16u)) & 65535u) / 65535.;
}

// The origin is on a convex solid. Only outward crossings qualify.
// Skip the source plane explicitly to keep thin girdle facets stable.
int next_facet(vec3 p, vec3 d, int source, out float travel) {
	int target = -1;
	travel = 8.;
	for (int i = 0; i < 48; i++) {
		if (i >= plane_count) break;
		if (i == source) continue;
		vec4 plane = planes[i];
		float speed = dot(plane.xyz, d);
		if (speed <= .00001) continue;
		float t = (plane.w - dot(plane.xyz, p)) / speed;
		if (t >= -.00001 && t < travel) {
			target = i;
			travel = max(t, 0.);
		}
	}
	return target;
}

// Distance measured along the reflecting plane, in native pixel units.
float rim_distance(vec3 point, int face, vec3 normal) {
	float nearest = 1.;
	for (int i = 0; i < 48; i++) {
		if (i >= plane_count) break;
		if (i == face) continue;
		vec4 plane = planes[i];
		vec3 tangent = plane.xyz - normal * dot(normal, plane.xyz);
		float scale = length(tangent);
		if (scale > .0001) {
			nearest = min(nearest, (plane.w - dot(plane.xyz, point)) / scale);
		}
	}
	return nearest * radius;
}

vec3 pigment_step(float value) {
	if (value < .23) return DEEP;
	if (value < .36) return TEAL;
	if (value < .505) return LAKE;
	if (value < .725) return SKY;
	if (value < .815) return ICE;
	return GLINT;
}

vec3 glass(vec3 pos, vec3 ray, vec3 n, int entry) {
	vec3 into = refract(ray, n, 1. / ior);
	float depth;
	int back = next_facet(pos, into, entry, depth);
	if (back < 0) return TEAL;
	vec3 point = pos + into * depth;
	vec3 mirror = normalize(planes[back].xyz);
	vec3 reflected = reflect(into, mirror);
	float distance_out;
	int far_face = next_facet(point, reflected, back, distance_out);
	if (far_face < 0) return SKY;

	// At the far interface the incident medium is the crystal.
	vec3 inward = -normalize(planes[far_face].xyz);
	vec3 outgoing = refract(reflected, inward, ior);
	if (dot(outgoing, outgoing) < .001) outgoing = reflect(reflected, inward);
	ivec3 path = ivec3(entry, back, far_face);
	float variation = signature(path);
	if (inspection == 1) return vec3(variation, signature(path.yzx), signature(path.zxy));

	vec3 key = world_to_stone * normalize(lamp);
	float exposure = .5 + .5 * dot(outgoing, key);
	float level = mix(exposure, variation, path_weight);
	// Grazing facets reflect more of the pale studio surround.
	float grazing = 1. - clamp(dot(-ray, n), 0., 1.);
	float tilt = length(n.xy);
	level += .17 * smoothstep(.08,.63,grazing);
	// A narrow reflected image of the far edge is visible through the crown.
	vec3 exit_point = point + distance_out * reflected;
	float far_rim = rim_distance(exit_point, far_face, inward);
	if (tilt > .1 && far_rim < 1.15) level += .23;
	level += .085 * tilt;
	vec3 color = pigment_step(level);
	if (inspection == 2) return color;

	// Restrict dispersion to a fine edge inside the reflected image.
	if (rim_distance(point, back, mirror) < fire_width) {
		float hue = signature(path.zxy);
		color = hue < .09 ? vec3(1.,.945,.76) : (hue < .47 ? GLINT : vec3(.65,.964,1.));
	}
	vec3 light_dir = world_to_stone * normalize(softbox);
	vec3 r = reflect(ray,n);
	float shine = dot(r, light_dir);
	float rim = dot(r,world_to_stone * normalize(rim_lamp));
	float fill = dot(r, world_to_stone * normalize(vec3(.30,.86,.41)));
	if (shine > key_cutoff || (rim > .996 && (far_rim < 1.5 || variation > .7))) color = vec3(1.);
	else if (fill > .78 && (variation > .68 || far_rim < 1.6)) {
		color = variation > .86 && far_rim < .75 ? vec3(1.,.97,.82) : GLINT;
	} else if (fill > .78 && exposure > .45) color = ICE;
	else if (tilt > .1 && far_rim < .62 && variation > .45) color = GLINT;
	else if (tilt > .1 && signature(path.yzx) < .10 * exposure) color = ICE;
	return color;
}


void fragment() {
	vec2 uv = (UV*vec2(216.,288.)-center)/radius;
	vec3 o = world_to_stone * vec3(uv,3.0);
	vec3 d = world_to_stone * vec3(0.,0.,-1.);
	vec3 axes = vec3(1.355,1.257,1.335);
	vec3 v = d/axes;
	vec3 q = o/axes;
	float a=dot(v,v);
	float b=dot(q,v);
	float det=b*b-a*(dot(q,q)-1.);
	float low=(-b-sqrt(max(0.,det)))/a;
	float high=(-b+sqrt(max(0.,det)))/a;
	int id=-1;
	vec3 norm=vec3(0.);
	if (det >= 0.) {
		for (int i=0; i<48; i++) {
			if (i>=plane_count) break;
			vec4 plane=planes[i];
			float den=dot(plane.xyz,d);
			float num=plane.w-dot(plane.xyz,o);
			if (den<-.00001) {
				float dist=num/den;
				if (dist>low) {
					id=i;
					norm=plane.xyz;
					low=dist;
				}
			} else if (den>.00001) {
				high=min(high,num/den);
			} else if (num<0.) {
				high=-1.;
			}
		}
	}
	vec4 result=vec4(0.);
	if (det>=0. && high>=low) {
		vec3 pos=o+low*d;
		vec3 pigment;
		if (id<0) pigment=rock(pos,uv);
		else if (polished) pigment=glass(pos,d,normalize(norm),id);
		else if (id==fresh_face) pigment=vec3(1.);
		else pigment=matte(normalize(norm));
		result=vec4(pigment,float(id+2)/56.);
	}
	COLOR=result;
}
