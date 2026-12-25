shader_type canvas_item;
render_mode unshaded;
uniform vec2 vanishing_point=vec2(108.,51.);
float hash(vec2 p){
	vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
	v+=dot(v,v.yzx+33.33);
	return fract((v.x+v.y)*v.z);
}
void fragment(){
	vec2 p=floor(FRAGCOORD.xy);
	vec2 v=p-vanishing_point;
	// Invert perspective on a level surface. The rail and the cloth share the
	// same horizon as the street, at the customer's eye level.
	float z=146./max(v.y,1.);
	vec2 table=vec2(v.x*z,145.-110.*z);
	float seam=mod(table.y,41.);
	float grain=hash(floor(table*vec2(.074,.82)));
	vec3 wood=mix(vec3(.49,.246,.177),vec3(.715,.397,.224),hash(vec2(floor(table.y/41.),1.)));
	if(grain<.16)wood*=.927;
	if(grain>.86)wood+=vec3(.045,.032,.024);
	if(seam<1.2)wood*=.72;
	if(seam>39.8)wood+=vec3(.125,.09,.05);
	if(table.x+table.y*.52>12. && table.x+table.y*.52<92.)wood+=vec3(.14,.1,.046);
	vec3 c=wood;
	float d=min(126.-abs(table.x),min(table.y+73.,90.-table.y));
	if(d>-4.)c=mix(wood,vec3(.158,.092,.151),.52);
	if(d>=0.)c=vec3(.207,.134,.142);
	if(d>=1.)c=vec3(.621,.358,.207);
	if(d>=2.)c=vec3(.94,.699,.344);
	if(d>=3.2)c=vec3(.827,.783,.714);
	if(d>=4.5)c=vec3(.92549,.91373,.8902);
	if(d>7. && d<8.6)c=vec3(.823,.782,.744);
	COLOR=vec4(c,1.);
}
