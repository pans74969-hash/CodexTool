shader_type spatial;
render_mode unshaded,cull_disabled,fog_disabled;
uniform float clock;
uniform float growth;
uniform vec3 dye;
uniform float lit;
varying vec3 p;
varying vec3 n;
varying vec3 c;

void vertex(){
	p=VERTEX*vec3(1.,1.,-1.);
	n=NORMAL*vec3(1.,1.,-1.);
	c=COLOR.rgb;
}
float grain(vec2 v){
	vec3 w=fract(v.xyx*vec3(.1031,.1137,.1471));
	w+=dot(w,w.yxz+32.13);
	return fract((w.z+w.x)*w.y);
}
float pool(vec3 o,float r){
	float t=max(0.,1.-distance(o,p)/r);
	return t*t;
}
void fragment(){
	int m=int(UV.x+.5);
	float k=dot(n,vec3(-.54,.72,.43));
	vec3 rgb=c*(k<-.12?.52:(k<.48?.79:1.));
	float candle=pool(vec3(-11.,9.,34.5),33.)+pool(vec3(-20.,10.,72.),45.);
	float cyan=pool(vec3(0.,8.,18.6),26.)+pool(vec3(12.,5.,33.),12.);
	vec2 uv=p.xz-vec2(0.,18.6);
	float r=length(uv);
	float a=atan(uv.y,uv.x);
	float flicker=.95+.05*sin(5.7*clock)+.04*cos(9.8*clock);
	if(m==2){
		vec2 board=vec2(p.x,p.z+2.);
		float row=floor(board.y/8.);
		float q=grain(floor(board*vec2(.29,2.4)));
		rgb=mix(vec3(.28,.13,.16),vec3(.55,.285,.19),grain(vec2(row,1.)));
		if(mod(board.y,8.)<.22)rgb*=.45;
		if(q>.73)rgb+=.039;
		if(q<.12)rgb*=.9;
		if(abs(p.x)<13.8 && p.z<32.)rgb*=.54;
		if(distance(p.xz,vec2(12.,33.))<4. || distance(p.xz,vec2(-20.,72.))<4.7)rgb*=.54;
		if(p.z>90.)rgb*=.55;
	}
	if(m==3){
		vec2 b=p.xy;
		b.x+=mod(floor(b.y/8.),2.)*9.;
		float u=grain(floor(b/vec2(18.,8.)));
		rgb=mix(vec3(.14,.13,.22),vec3(.32,.31,.45),u);
		if(mod(b.y,8.)<.7 || mod(b.x,18.)<.62)rgb*=.49;
		else if(mod(b.y,8.)>7.3)rgb+=.04;
	}
	if(m==4){
		vec2 w=floor(p.xy*2.6);
		rgb=mix(vec3(.065,.179,.175),vec3(.105,.283,.245),1.-distance(p.xy,vec2(0.,40.))*.019);
		rgb+=(grain(w)-.5)*.025+(grain(floor(w/vec2(14.,4.)))-.5)*.012;
		if(abs(p.x)>34. || p.y>68.)rgb*=.72;
	}
	if(m==5){
		rgb*=.72+grain(floor(uv*5.))*.12;
		if(r<11.25)rgb*=.48;
		if(abs(max(abs(uv.x),abs(uv.y))-11.65)<.095)rgb+=vec3(.32,.25,.085);
	}
	if(m==6){
		rgb*=.78+.26*sin(a*3.+1.)+.13*cos(a*7.);
		if(r>9.45 && r<9.98 && abs(sin(a*30.))<.26)rgb=vec3(.91,.67,.31);
		if(r>9.48 && r<9.92 && fract(a/6.283185+.25)<growth)rgb=mix(dye,vec3(1.),.31);
	}
	if(m==9){
		rgb=c*(.42+.28*k+.24*sin(n.x*5.+n.z*2.));
		if(n.y>.12)rgb+=.16;
		if(n.y>.18 && n.x<-.35)rgb=vec3(.91,1.,.93);
	}
	rgb=rgb*vec3(.83,.84,.98)+vec3(.04,.019,.052);
	rgb+=candle*flicker*vec3(.76,.40,.09);
	if(m!=6)rgb+=cyan*mix(vec3(.02,.3,.26),dye*.45,lit);
	if(m==8)rgb=vec3(1.,.91,.45)+.27*step(.5,n.y);
	if(m==7){
		vec2 v=floor(uv*6.5)/6.5;
		float d=length(v);
		float wave=sin(d*3.2-clock*1.55+sin(a*3.+clock)*.86+sin(a*5.-clock)*.5);
		rgb=vec3(.035,.091,.173)+mix(vec3(.04,.61,.58),dye*.85,lit)*(.15+.35*pow(d/8.6,3.)+.08*wave+.32*exp(-.08*d*d));
		if(abs(d-6.8)<.087 || abs(d-4.32)<.073)rgb+=vec3(.07,.21,.20);
		if(wave>.93 && cos(a*4.+d)>.3)rgb+=vec3(.16,.34,.32);
		if(d>8.24)rgb+=vec3(.22,.48,.43);
		if(grain(v)>.993 && sin(clock*2.+v.x*31.)>.1)rgb=vec3(.84,1.,.86);
		if(d<4. && lit>.2)rgb*=.7;
	}
	ALBEDO=clamp(rgb,vec3(0.),vec3(1.));
}
