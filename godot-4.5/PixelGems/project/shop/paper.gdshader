shader_type canvas_item;
render_mode unshaded;
// Add a one-pixel contour to the isolated shop figure.
void fragment() {
	if(textureSize(TEXTURE,0).x==72) {
		vec2 dx=vec2(TEXTURE_PIXEL_SIZE.x,0.);
		vec2 dy=vec2(0.,TEXTURE_PIXEL_SIZE.y);
		vec4 a=texture(TEXTURE,UV+dx);
		vec4 b=texture(TEXTURE,UV-dx);
		vec4 c=texture(TEXTURE,UV+dy);
		vec4 d=texture(TEXTURE,UV-dy);
		if(COLOR.a<.5 && max(max(a.a,b.a),max(c.a,d.a))>.5)COLOR=vec4(.11,.098,.15,1.);
		else if(COLOR.a>.5 && d.a>.5 && dot(COLOR.rgb-d.rgb,vec3(.3,.5,.2))>.29)
			COLOR.rgb*=vec3(.83,.76,.79);
	}
	if(textureSize(TEXTURE,0).x>500 && FRAGCOORD.y>168. && FRAGCOORD.y<251. && length(COLOR.rgb-vec3(.925,.906,.88))<.044) {
		discard;
	}
}
