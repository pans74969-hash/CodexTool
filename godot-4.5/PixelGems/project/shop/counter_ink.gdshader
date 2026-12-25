shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, depth_test_disabled, fog_disabled;
uniform sampler2D screen_tex : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest, repeat_disable;
// Reverse Z for a perspective lens. Camera near 1, far 1200.
float distance_z(float d){return 1200./(1.+1199.*d);}
void vertex(){POSITION=vec4(VERTEX.xy,1.,1.);}
void fragment(){
	vec2 uv=SCREEN_UV,step_uv=1./VIEWPORT_SIZE;
	vec3 ink=vec3(.110,.098,.149);
	vec3 c=texture(screen_tex,uv).rgb;
	float z=distance_z(texture(depth_tex,uv).r);
	float zmin=distance_z(max(max(texture(depth_tex,uv+vec2(step_uv.x,0.)).r,
		texture(depth_tex,uv-vec2(step_uv.x,0.)).r),
		max(texture(depth_tex,uv+vec2(0.,step_uv.y)).r,
		texture(depth_tex,uv-vec2(0.,step_uv.y)).r)));
	float gap=z-zmin;
	if(gap>max(1.42,.018*zmin)){
		float strength=gap>zmin*.065?.96:.67;
		if(zmin>195.)strength*=.46;
		c=mix(c,ink,strength);
	}
	ALBEDO=c;
}
