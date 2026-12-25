shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, depth_test_disabled, fog_disabled;
uniform sampler2D screen_tex : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D depth_tex : hint_depth_texture, filter_nearest, repeat_disable;
uniform vec2 floor_axis=vec2(1.,0.);
void vertex(){POSITION=vec4(VERTEX.xy,1.,1.);}
void fragment(){
	vec2 uv=SCREEN_UV,step_uv=1./VIEWPORT_SIZE;
	vec3 ink=vec3(.110,.098,.149);
	vec3 c=texture(screen_tex,uv).rgb;
	// Orthographic reverse Z, near 0.1 and far 500.
	float z=500.-499.9*texture(depth_tex,uv).r;
	float zmin=500.-499.9*max(max(texture(depth_tex,uv+vec2(step_uv.x,0.)).r,
		texture(depth_tex,uv-vec2(step_uv.x,0.)).r),
		max(texture(depth_tex,uv+vec2(0.,step_uv.y)).r,
		texture(depth_tex,uv-vec2(0.,step_uv.y)).r));
	if(z>480.) {
		vec2 s=(floor(uv*VIEWPORT_SIZE)-vec2(110.,132.))*vec2(1.,2.);
		float dist=abs(dot(s,floor_axis))+abs(dot(s,vec2(-floor_axis.y,floor_axis.x)));
		c=vec3(.92549,.91373,.8902);
		if(dist<101.) c=vec3(.865,.850,.835);
		if(dist<97.) c=vec3(.795,.783,.79);
		if(zmin<480.) c=ink;
	}else if(z-zmin>4.2) c=mix(c,ink,z-zmin>10.?.78:.55);
	ALBEDO=c;
}
