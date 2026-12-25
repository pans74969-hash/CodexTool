shader_type spatial;
render_mode unshaded, cull_disabled, fog_disabled;

varying vec3 local;
varying vec3 facet;
varying vec3 tint;
void vertex(){
	local=VERTEX*vec3(.70710678,.8660254,.70710678);
	facet=NORMAL;
	tint=COLOR.rgb;
}

float hash(vec2 p){
	vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
	v+=dot(v,v.yzx+33.33);
	return fract((v.x+v.y)*v.z);
}

vec3 outside(vec2 p){
	float u=floor(p.x),v=floor(p.y);
	vec3 c=vec3(.52,.81,.90);
	if(v<48.) c=vec3(.72,.91,.91);
	if(v<40.) c=vec3(.95,.98,.84);
	if((v>45. && v<48. && u<56.) || length(vec2(u-51.,(v-47.)*1.5))<4.) c=vec3(1.,.99,.89);
	if(v<35.+3.*sin(u*.18)+sin(u*.35)) c=vec3(.34,.66,.67);
	if(v<30.+3.*sin(u*.16+1.)) c=vec3(.52,.76,.41);
	if(v<25.+3.*sin(u*.12)) c=vec3(.85,.91,.44);
	float d=length((p-vec2(78.,42.))*vec2(.83,1.));
	float d2=length((p-vec2(37.,25.))*vec2(.9,1.));
	float leaf=min(d,d2)+hash(floor(p*.45))*3.;
	if(leaf<11.) c=vec3(.70,.84,.29);
	if(leaf<8.) c=vec3(.45,.69,.26);
	if(leaf<5.) c=vec3(.19,.48,.27);
	if(mod(u-v,26.)<2.) c=mix(c,vec3(1.),.32);
	return c;
}

float footprint(vec2 p,vec2 center,vec2 half_size){
	vec2 d=abs(p-center)-half_size;
	return 1.-smoothstep(.0,3.5,max(d.x,d.y));
}
float shadows(vec2 p){
	float a=footprint(p,vec2(58.,63.),vec2(27.,7.));
	a=max(a,footprint(p,vec2(37.,50.),vec2(8.,13.)));
	a=max(a,footprint(p,vec2(11.,54.),vec2(8.,19.)));
	a=max(a,footprint(p,vec2(10.,17.),vec2(8.,13.)));
	a=max(a,footprint(p,vec2(35.,6.),vec2(23.,6.)));
	a=max(a,footprint(p,vec2(28.,75.),vec2(5.)));
	a=max(a,footprint(p,vec2(81.,11.),vec2(5.)));
	return a;
}
vec3 floor_color(vec2 p){
	float row=floor(p.y/6.);
	float long_axis=p.x+row*8.;
	float grain=hash(vec2(floor(long_axis/24.),row));
	vec3 col=mix(vec3(.73,.47,.32),vec3(.89,.65,.43),grain);
	if(mod(p.y,6.)<1. || mod(long_axis,24.)<1.) col*=vec3(.82,.81,.85);
	else if(mod(p.y,6.)>5.) col+=.035;
	else if(hash(floor(p*vec2(.17,.9)))>.91) col-=.046;
	if(min(p.x,p.y)<3.) col*=.65;
	return col;
}
void fragment(){
	vec3 c=tint;
	vec3 n=normalize(facet);
	vec3 p=local;
	float style=UV.x;
	if(style<.5){
		c=floor_color(p.xz);
	}else if(style<1.5){
		// Discrete value groups keep even tiny bevels readable.
		float brightness=dot(n,vec3(-.52,.73,.44));
		if(brightness<-.3) c=c*vec3(.69,.63,.70)+vec3(.025,.018,.048);
		else if(brightness<.2) c=c*vec3(.82,.8,.86)+vec3(.012,.006,.025);
		else if(brightness>.58) c=c*vec3(1.04,1.04,1.)+.047;
	}else if(style<2.5){
		c=outside(p.zy);
	}else if(style>3.5){
		c=tint;
		float reflection=mod(floor(p.x-p.z+p.y*.55+6.),20.);
		if(reflection<2. || reflection==4.) c+=.21;
	}
	if(style<1.5){
		float u=p.z+.54*p.x;
		float v=p.y+.68*p.x;
		bool sun=u>35. && u<79. && v>19. && v<56. && mod(u-35.,11.)>1.7 && abs(v-38.)>1.45;
		if(sun && !(p.x>18. && p.y<12. && u<75. && u>41. && p.x<35.)){
			c=mix(c*vec3(1.18,1.16,1.05),vec3(1.,.90,.65),.28);
		}else if(p.y<1.6) {
			c=c*vec3(.89,.86,.93)+vec3(.0,.0,.045);
		}
		if(p.y<1.6) {
			float shade=shadows(p.xz);
			c*=mix(vec3(1.),vec3(.64,.61,.71),step(.33,shade));
		}
	}
	ALBEDO=clamp(c,vec3(0.),vec3(1.));
}
