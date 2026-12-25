shader_type spatial;
render_mode unshaded, cull_disabled, fog_disabled;
uniform float night;
uniform float depth;
uniform int zone;
uniform float cut;
uniform float section;
uniform float reveal;
uniform float light_up;
varying vec3 p;
varying vec3 normal_map;
varying vec3 color_map;

void vertex(){
	p=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz*vec3(.70710678,.8660254,.70710678);
	normal_map=MODEL_NORMAL_MATRIX*NORMAL;
	if(zone==1 || zone==2){
		p.xz=vec2(121.,87.)-p.xz;
		normal_map.xz=-normal_map.xz;
	}
	if(zone==4){
		VERTEX.y*=1.-.88*cut;
	}
	color_map=COLOR.rgb;
}

float rand2(vec2 v){return fract(sin(dot(v,vec2(13.17,78.417)))*3567.26);}
float spot(vec3 at,float radius){float t=max(0.,1.-distance(at,p)/radius);return t*t;}
float box_shadow(vec2 center,vec2 half_size){
	vec2 d=abs(p.xz-center)-half_size;
	return 1.-smoothstep(0.,3.,max(d.x,d.y));
}
vec3 sky(vec2 q){
	vec2 w=floor(q);
	vec3 c=mix(vec3(.99,.98,.79),vec3(.42,.80,.95),smoothstep(25.,51.,w.y));
	if(w.y<33.+3.*sin(.23*w.x)+sin(w.x))c=vec3(.38,.73,.63);
	if(w.y<29.+sin(.45*w.x)+2.*cos(.16*w.x))c=vec3(.78,.85,.38);
	float leaf=min(distance(w,vec2(54.,28.)),distance(w,vec2(15.,34.)))+rand2(w)*3.;
	if(leaf<12.)c=vec3(.75,.86,.30);
	if(leaf<9.)c=vec3(.46,.70,.24);
	if(leaf<6.)c=vec3(.22,.50,.32);
	if(w.y>40. && w.y<43. && w.x>27. && w.x<43.)c=vec3(1.,.99,.86);
	return mix(c,vec3(.12,.16,.34),night*.96);
}
vec3 masonry(vec2 uv,vec2 cell){
	float row=floor(uv.y/cell.y);
	uv.x+=cell.x*.5*mod(row,2.);
	vec2 tile=floor(uv/cell);
	vec2 f=mod(uv,cell);
	vec3 c=mix(vec3(.21,.22,.35),vec3(.35,.37,.53),rand2(tile));
	if(min(f.x,f.y)<1.)c*=.64;
	else if(f.y>cell.y-1.) c+=.035;
	return c;
}
void fragment(){
	vec3 n=normalize(normal_map);
	vec3 c=color_map;
	int mode=int(UV.x+.5);
	float lit=dot(n,vec3(-.5,.79,.34));
	float shade=lit<-.2?.68:(lit<.2?.78:(lit<.54?.89:1.08));
	// Keep the stair jamb and landing in place as the cut recedes diagonally
	// through the ground floor. The footprint never vanishes in one frame.
	if(zone==0 || zone==4){
		float plane=2.1*(p.z-22.)+121.-p.x+.22*p.y;
		if(plane>mix(555.,-8.,pow(section,.29)))discard;
	}
	if(zone==5 && p.y>mix(56.,-2.,smoothstep(.21,.59,reveal)))discard;
	if(zone==2 && mode==10 && p.x>mix(2.,25.,smoothstep(.01,.49,section)))discard;
	if(mode==0 && n.y>.8){
		float row=floor(p.z/7.);
		vec2 t=vec2(p.x+row*9.,p.z);
		c=mix(vec3(.72,.43,.27),vec3(.90,.65,.42),rand2(floor(t/vec2(29.,7.))));
		if(mod(t.x,29.)<.8 || mod(t.y,7.)<.9)c*=vec3(.81,.76,.78);
		else if(mod(t.y,7.)>6.)c+=.035;
		if(p.x<6. || p.z<31. || abs(p.z-87.)<4. || box_shadow(vec2(50,134),vec2(46,7))>.24 || box_shadow(vec2(66,69),vec2(16,7))>.24 || distance(p.xz,vec2(14.,163.))<7.)c*=vec3(.62,.61,.69);
	}else if(mode==6 && n.y>.8){
		c=masonry(p.xz,vec2(14.,11.));
		if(box_shadow(vec2(83.,27.),vec2(22.,11.))>.3)c*=.5;
	}else if(mode==7){
		c=masonry(vec2(abs(n.x)>.5?p.z:p.x,p.y+80.),vec2(12.,6.))*shade;
	}else if(mode==5 || mode==8){
		float k=dot(n,vec3(-.7,.62,.36));
		c*=k<-.1?.43:(k<.57?.9:1.2);
		c+=k>.68?vec3(.48):vec3(0.);
	}else if(mode!=3 && mode!=2){
		c=c*shade+(1.-shade)*vec3(.07,.02,.16);
	}
	if(zone==0 || zone==4){
		float u=p.z-94.-.48*(p.x-5.);
		float v=p.y+.68*(p.x-5.);
		if(u>16. && u<59. && v>19. && v<50. && mod(u-15.,14.5)>1.6 && abs(v-38.)>1.5 && mode!=5){
			c=mix(c*1.12,vec3(1.,.92,.64),.24);
		}
		if(mode==0 && p.z>142.){
			float light=1.-smoothstep(0.,48.,p.z-142.);
			c*=mix(vec3(.85,.84,.9),vec3(1.),light);
		}
		c=mix(c,c*vec3(.30,.34,.53)+vec3(.045,.035,.085),night);
		if(mode==2)c=sky(p.zy-vec2(94.,0.));
		if(p.z<85. && zone==0){
			float local=spot(vec3(96.,27.,43.),85.)+spot(vec3(29.,28.,46.),60.);
			c=c*mix(vec3(1.),vec3(1.6,1.37,1.09),night*local)+night*local*vec3(.24,.13,.02);
			c+=night*vec3(.08,.04,.02);
		}
	}else if(zone==5){
		c*=vec3(.47,.47,.65);
		c+=spot(vec3(102.,29.,3.),26.)*vec3(.86,.42,.10);
		if(mode==3)c=vec3(1.,.87,.44);
	}else if(zone==1){
		float on=smoothstep(.20,.91,light_up);
		float lamp=spot(vec3(68.,-54.,32.),49.)*smoothstep(.02,.44,light_up);
		float gem=spot(vec3(84.,-52.,27.),54.)*on;
		float stair=spot(vec3(82.,-68.,71.),46.)*smoothstep(.33,.78,depth);
		c=c*(vec3(.33,.39,.60)+on*vec3(.54,.51,.47))+vec3(.018,.018,.06);
		c+=lamp*vec3(.59,.28,.055)+gem*vec3(.0,.38,.52)+stair*vec3(.55,.28,.06);
		if(mode==3)c=mix(vec3(.38,.27,.32),vec3(1.,.92,.54),smoothstep(.02,.44,light_up));
		if(mode==8){
			float v=dot(n,vec3(-.69,.53,.51));
			vec3 mineral=v<.05?vec3(.03,.39,.63):(v<.56?vec3(.07,.84,.80):vec3(.72,1.,.92));
			if(n.y>.1)mineral+=vec3(.27,.19,.2);
			c=mix(color_map*shade*vec3(.33,.51,.76),mineral,on);
		}
	}else if(zone==2){
		float along=clamp((p.x-14.)/68.,0.,1.);
		float glow=1.-smoothstep(.07,.35,abs(along-depth));
		c*=mix(vec3(.91,.84,.85),vec3(.46,.5,.71),clamp(along+night*.53,0.,1.));
		c+=glow*vec3(.32,.18,.035);
		if(mode==3)c=mix(vec3(.39,.27,.27),vec3(1.,.96,.58),smoothstep(along-.25,along+.025,depth));
	}else{
		if(mode==9)c=vec3(.20,.14,.22);
		else c=mix(c,c*vec3(.92,.95,1.09)+vec3(.01,.02,.04),depth);
	}
	if(zone==1 || zone==2){
		float spill=smoothstep(-.06,.23,reveal+min(p.y,0.)*.009);
		c=mix(vec3(.095,.085,.15),c,spill);
	}
	if(zone==3){
		float pool=spot(vec3(108.,19.,17.),38.)*night;
		c=mix(c,c*vec3(.79,.78,.91),night);
		c+=pool*vec3(.33,.19,.06)+spot(vec3(37.,-55.,60.),48.)*light_up*vec3(.05,.34,.32);
	}
	ALBEDO=clamp(c,vec3(0.),vec3(1.));
}
