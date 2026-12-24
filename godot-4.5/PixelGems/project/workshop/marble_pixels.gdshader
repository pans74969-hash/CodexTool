shader_type canvas_item;
render_mode unshaded;
uniform vec4 accent;
uniform vec4 land[9];
uniform float opacity=1.;
const vec3 INK=vec3(.11,.098,.149);
void fragment(){
	vec2 texel=TEXTURE_PIXEL_SIZE;
	vec4 px=texture(TEXTURE,UV);
	bool crystal=px.g>.5;
	bool empty=px.a<.5;
	bool rim=false;
	for(int i=0;i<4;i++){
		vec2 offset=i==0 ? vec2(1.,0.) : i==1 ? vec2(-1.,0.) : i==2 ? vec2(0.,1.) : vec2(0.,-1.);
		vec4 other=texture(TEXTURE,UV+offset*texel);
		if(other.a>.5 && other.g<.5 && (empty || crystal || other.b>px.b+.064)) rim=true;
	}
	if(!rim && (empty || crystal)) discard;
	int k=clamp(int(round(px.r*10.))-1,0,8);
	vec3 tone=land[k].rgb;
	if(px.g>.06) tone=mix(tone,accent.rgb*(.48+.105*float(k)),.86);
	COLOR=vec4(rim || px.r<.045 ? INK : tone,opacity);
}
