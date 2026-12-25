shader_type spatial;
render_mode unshaded,cull_disabled,depth_draw_never,depth_test_disabled,fog_disabled;
uniform sampler2D screen_tex:hint_screen_texture,filter_nearest,repeat_disable;
uniform sampler2D depth_tex:hint_depth_texture,filter_nearest,repeat_disable;
uniform vec2 base;
uniform float scale_px;
uniform float night;
uniform float wipe;
uniform float shade;
uniform vec2 azimuth;
uniform float slope;
uniform vec2 half_span;
void vertex(){POSITION=vec4(VERTEX.xy,1.,1.);}
void fragment(){
	vec2 uv=SCREEN_UV;
	vec2 d=1./VIEWPORT_SIZE;
	float z=texture(depth_tex,uv).r;
	float closer=max(max(texture(depth_tex,uv+vec2(d.x,0.)).r,texture(depth_tex,uv-vec2(d.x,0.)).r),
		max(texture(depth_tex,uv+vec2(0.,d.y)).r,texture(depth_tex,uv-vec2(0.,d.y)).r));
	vec3 c=texture(screen_tex,uv).rgb;
	vec3 ink=vec3(.105,.085,.155);
	if(z<.0001){
		vec2 q=(uv*VIEWPORT_SIZE-base)*vec2(1.,1./slope)/scale_px;
		vec2 delta=abs(vec2(dot(q,azimuth),dot(q,vec2(-azimuth.y,azimuth.x))))*.70710678-half_span;
		float dist=max(delta.x,delta.y);
		c=mix(vec3(.92549,.91373,.8902),vec3(.16,.15,.24),night);
		if(dist<2.3)c=mix(c,ink,.14);
		if(dist<.4)c=mix(c,ink,.21);
		if(closer>.001)c=ink;
	}else if((closer-z)*500.>5.){
		c=mix(c,ink,(closer-z)*500.>13.?.76:.47);
	}
	// A close timber upright sweeps across the lens on the cut. Work at the
	// native pixel grid to keep the edge as crisp as the rest of the room.
	float edge=length((uv-.5)*vec2(1.12,1.));
	c*=1.-shade*.58*smoothstep(.21,.71,edge);
	float post=uv.x-.5+.19*(uv.y-.5)+wipe*1.34;
	if(abs(post)<.69){
		c=vec3(.073,.053,.103);
		if(abs(post)>.63)c=vec3(.16,.083,.102);
		if(abs(post)>.67)c=vec3(.36,.20,.135);
		if(post<-.681)c=vec3(.69,.39,.20);
	}
	ALBEDO=c;
}
