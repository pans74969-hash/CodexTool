shader_type spatial;
render_mode unshaded, cull_disabled, fog_disabled;

uniform bool blink=false;
varying vec3 p;
varying vec3 n;
varying vec3 tint;
varying float layer;

void vertex(){
	p=VERTEX;
	n=NORMAL;
	tint=COLOR.rgb;
	layer=UV.x;
}
float noise_at(vec2 q){
	vec3 v=fract(vec3(q.xyx)*vec3(.1071,.11369,.13787));
	v+=dot(v,v.yzx+19.19);
	return fract((v.x+v.y)*v.z);
}
float cluster(vec2 q){
	return noise_at(floor(q/3.))*.3+noise_at(floor(q/9.))*.4+noise_at(floor(q/18.))*.3;
}
vec3 avenue(vec2 q){
	float x=q.x, y=q.y;
	float fleck=cluster(q);
	vec3 c=y>148.?vec3(.47,.823,.921):vec3(.69,.912,.926);
	float cloud=sin(x*.053)+.52*sin(x*.1)+.44*fleck;
	if(abs(y-154.)<8.+8.*cloud || abs(y-195.)<6.-7.*cloud)c=vec3(1.,.995,.876);
	if(y<96.+18.*sin(x*.026)+18.*fleck)c=vec3(.41,.715,.726);
	if(y<71.+12.*sin(x*.031)+24.*fleck)c=vec3(.47,.77,.52);
	if(y<13.)c=vec3(.803,.864,.447);
	if(y< -15.)c=vec3(1.,.881,.644);
	if(y< -22. && mod(y+floor(x/18.)*1.2,13.)<1.8)c*=.93;
	// Distant cottages across the lane.
	float a=abs(mod(x+25.,102.)-51.);
	float roof=79.-a*.7+floor((x+25.)/102.)*4.;
	if(y>1. && a<44. && y<roof) {
		c=vec3(1.,.952,.783);
		if(y<23. || y>roof-11.)c=vec3(.95,.808,.647);
		if(mod(x+14.,29.)<14. && y<39. && y>16.)c=vec3(.42,.654,.659);
	}
	if(a<51. && y<roof+5. && y>roof-6.)c=fleck>.49?vec3(.955,.562,.305):vec3(.881,.414,.245);
	if(y<22.+fleck*17. && y>2.)c=fleck>.45?vec3(.57,.744,.246):vec3(.403,.65,.299);
	// Foliage grouped into blocks of light and shadow.
	float trunk=abs(abs(x)-149.+y*.095);
	if(trunk<7. && y<117. && y> -9.)c=vec3(.53,.353,.252);
	float d=length(vec2(trunk,(y-132.)*.8))-.145*abs(x-25.);
	if(d<14.+fleck*55.) {
		float light=fleck+(y-116.)*.0037;
		c=light<.35?vec3(.154,.453,.323):light<.49?vec3(.264,.609,.292):light<.64?vec3(.55,.772,.221):vec3(.832,.912,.342);
	}
	return mix(c,vec3(1.,.978,.826),.18);
}
vec3 portrait(vec3 pos){
	vec2 v=vec2(pos.x-5.,pos.y-64.);
	float a=abs(v.x);
	vec3 c=vec3(1.,.804,.596);
	if(v.x< -10. || v.y< -10.)c=vec3(.954,.61,.448);
	if(v.x< -12. || v.y< -12.)c=vec3(.849,.466,.351);
	if(v.y>5.+a*.15)c=vec3(.939,.605,.401);
	if(v.x< -9. && v.y>1.)c=vec3(.854,.434,.291);
	if(length(vec2((a-8.)*.62,v.y+4.))<2.1)c=vec3(.995,.619,.478);
	if(length(vec2(a-7.6,v.y+3.6))<.43 || length(vec2(a-9.5,v.y+4.1))<.38)c=vec3(.689,.341,.242);
	vec3 ink=vec3(.153,.088,.119);
	// Eyelashes, irises and a small light reflected from the window.
	float dx=a-5.6;
	float top=2.1-.23*abs(dx-.5);
	float low=-2.+.26*abs(dx);
	if(!blink){
	if(abs(dx)<3.3 && v.y<top && v.y>low) {
		c=vec3(1.,.948,.824);
		if(abs(dx+.26)<1.95){
			c=v.y<-.41?vec3(.14,.456,.386):ink;
			if(abs(dx+.26)<.85 && v.y> -1.1)c=ink;
			if(length(vec2(dx+.25+sign(v.x)*.74,v.y-.61))<.64)c=vec3(1.);
		}
	}
	if(dx> -3.1 && dx<3.96 && v.y>=top-.21 && v.y<top+1.02+.15*dx)c=ink;
	if(dx>2.65 && dx<3.6 && v.y<top && v.y>0.)c=ink;
	} else if(abs(dx)<3.3 && abs(v.y+.55+.21*abs(dx))<.55)c=ink;
	if(abs(dx)<3.5 && abs(v.y-5.6+.31*abs(dx))<.54)c=vec3(.43,.202,.145);
	if(abs(v.x+.48)<.76 && abs(v.y+4.45)<.54)c=vec3(.813,.424,.309);
	if(a<2.66 && abs(v.y+7.66-.11*a*a)<.48)c=vec3(.517,.193,.21);
	return c;
}
float spot(vec2 q,vec2 at,vec2 radius){return length((q-at)/radius);}
vec3 table(vec2 q) {
	float b=floor((q.y+8.)/14.);
	float grain=sin(q.x*.13+b*1.9)+.5*sin(q.x*.4+b);
	float k=mod(q.y+8.,14.);
	float v=noise_at(vec2(floor(q.x/6.),floor(q.y*1.7+grain)));
	vec3 c=mix(vec3(.583,.287,.191),vec3(.722,.372,.223),noise_at(vec2(b,1.)));
	if(v>.82)c+=vec3(.065,.047,.02);
	if(v<.17)c*=.91;
	if(k<.72)c*=.66;
	else if(k<1.33)c+=vec3(.14,.092,.043);
	float light=q.x+q.y*.78;
	if(light> -14. && light<36. || light>44. && light<77.)c+=vec3(.225,.178,.082);
	vec2 edge=abs(q-vec2(2.,49.))-vec2(20.,23.);
	float shade=min(spot(q,vec2(-36.,10.),vec2(13.,10.)),spot(q,vec2(-27.,55.),vec2(11.,10.)));
	shade=min(shade,spot(q,vec2(-19.,6.),vec2(10.,8.)));
	shade=min(shade,spot(q,vec2(22.,5.),vec2(10.,6.)));
	shade=min(shade,spot(q,vec2(35.,39.),vec2(17.,13.)));
	if(q.y>53. && abs(q.x+27.1-(q.y-53.)*.478)<2.9)c*=.68;
	if(shade<1. || max(edge.x,edge.y)<0. || abs(q.x-27.+(q.y-51.)*.09)<2. && abs(q.y-65.)<12.)
		c=mix(c,vec3(.242,.109,.182),shade<.8?.65:.43);
	return c;
}
void fragment(){
	int m=int(layer+.5);
	vec3 N=normalize(n);
	float key=dot(N,normalize(vec3(-.68,.66,.29)));
	vec3 c=tint;
	if(key<.0)c=c*vec3(.58,.49,.64)+vec3(.052,.016,.09);
	else if(key<.38)c=c*vec3(.88,.78,.79)+vec3(.023,.008,.041);
	else if(key>.8)c=c*1.11+vec3(.089,.06,.018);
	if(m==2){
		c=avenue(p.xy);
		float glass=p.x-.57*p.y;
		if(abs(glass+202.)<8. || abs(glass+217.)<2. || abs(glass-102.)<12. || abs(glass-121.)<3.)c=mix(c,vec3(1.,1.,.91),.18);
	}
	if(m==3){
		c=key<-.4?vec3(.5,.2,.106):key<.08?vec3(.699,.333,.127):key<.4?vec3(1.,.662,.224):key<.77?vec3(1.,.828,.338):vec3(1.,.971,.709);
		if(N.z>.94 && key<.35)c=vec3(.969,.555,.165);
	}
	if(m==4)c=table(p.xz);
	if(m==5){
		vec2 q=p.xz-vec2(0.,48.);
		c=q.x+q.y*.78<3.?vec3(.138,.396,.391):vec3(.083,.256,.309);
		if(length((q-vec2(1.3,5.))*vec2(.71,1.))<10.)c=vec3(.075,.155,.235);
		if(length((q-vec2(.6,4.))*vec2(.7,1.))<7.8)c=vec3(.071,.092,.161);
		if(noise_at(floor(q*1.7))>.91)c+=.046;
		vec2 d=abs(q);
		if(d.x>12. && d.y>13. && abs(d.x+d.y-29.)<.41)c=vec3(.977,.756,.36);
	}
	if(m==6){
		c=portrait(p);
		if(p.x< -5. && p.y<68. && p.y>56.)c=mix(c,vec3(1.,.89,.57),.33);
	}
	if(m==7 && p.x< -5. && N.x<-.48)c+=vec3(.19,.10,.04);
	if(m==7 && mod(p.y+.28*p.x,11.)<1.5 && key>.2)c+=vec3(.21,.128,.069);
	if(m==8){
		if(p.y<31. && abs(p.x-5.)<.56)c*=.62;
		vec2 pocket=vec2(abs(p.x+4.),p.y-.09*p.x);
		if(pocket.x<5. && pocket.y<11. && pocket.y>1.+pocket.x*.45)c*=.8;
		if(pocket.x<5. && abs(pocket.y-11.)<.7)c=vec3(.813,.623,.232);
		if(pocket.x<5. && abs(pocket.y-1.-pocket.x*.45)<.42)c*=.75;
		if(abs(p.x-5.)<13. && p.y>32.-abs(p.x-5.)*.19)c*=.66;
		if(abs(p.x-20.+p.y*.8)<4. && p.y<31.)c*=.65;
	}
	if(m==9){
		if(N.y<-.9)c=vec3(.61,.306,.16);
		if(mod(floor(p.y*1.3)+floor(atan(p.z+29.,p.x-5.)*29.),4.)<1.)c*=.887;
	}
	if(m==10) {
		vec2 q=p.xz-vec2(-28.6,53.);
		float k=q.x+.82*q.y;
		c=vec3(.295,.605,.68);
		if(length(q)<7.)c=vec3(.57,.815,.841);
		if(abs(k+4.)<1.6 || abs(k-.1)<.6)c=vec3(.94,1.,.943);
	}
	if(m==11){
		vec2 d=vec2(abs(p.x-32.),p.y-14.);
		if(abs(d.y-2.)<.35 && d.x<4. || abs(d.y-.25)<.35 && d.x<5. ||
			abs(d.x-4.85+d.y*.76)<.6 && d.y>0. && d.y<2. ||
			abs(d.x-5.-d.y*1.31)<.6 && d.y<0. || abs(d.x-1.78-d.y*.46)<.39 && d.y<1.)
			c=vec3(1.,.737,.317);
	}
	if(m==12)c=tint;
	if(m==13){
		if(abs(p.y-41.-p.x*.15)<.67)c+=vec3(.19,.1,.04);
		if(p.y<38.+abs(p.x-5.)*.36)c*=.8;
	}
	if(m==1 && p.z< -98. && N.z>.92 && N.y<.5 && p.x<29. && p.y>108.)c*=.91;
	if(m==1 && p.z< -100. && N.z>.95 && p.y>65.)c*=.81;
	if(m==1 && p.z>25. && p.x>20. && p.y<5. && N.z>.9 && p.y<1.2)c*=.67;
	ALBEDO=c;
}
