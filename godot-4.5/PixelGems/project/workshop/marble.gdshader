shader_type spatial;
render_mode unshaded,cull_disabled,fog_disabled;
uniform int ore=-1;
uniform vec4 marks[16];
uniform int marked;
uniform float reach;
uniform vec3 origin_hit;
varying vec3 local;
varying vec3 eye;
void vertex(){
	local=VERTEX;
	eye=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
}
float hash(vec3 p){
	vec3 q=fract(p*vec3(.1031,.113,.13787));
	q+=dot(q,q.yzx+19.19);
	return fract((q.x+q.y)*q.z);
}
void fragment(){
	vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
	if(n.z<0.) n=-n;
	vec3 p=local;
	float grit=hash(floor(p));
	float aggregate=hash(floor(p*.21+vec3(.1,.53,.29)));
	float ridge=sin(p.x*.096+p.z*.078+p.y*.144);
	float layer=p.y*.59+p.x*.29+p.z*.21+ridge*4.3+sin(.16*p.z+.31*p.x)*1.4;
	float band=abs(mod(layer+aggregate*1.25,15.)-7.5);
	float vein=abs(mod(layer*.32-p.y*.51+3.*sin(p.z*.113+p.x*.082)+grit*.62,27.)-13.5);
	float light=dot(n,normalize(vec3(-.56,.86,.58)));
	float k=3.42+light*3.61+ridge*.48+(aggregate-.5)*.9;
	k+=grit<.032 ? -1. : (grit>.981 ? 1. : 0.);
	if(band<1.1) k+=1.15;
	if(band<.53 && aggregate<.48) k-=2.3;
	if(vein<1.35) k-=1.45;
	if(vein<.58) k-=1.12;
	if(vein>1.35 && vein<1.96) k+=1.17;
	bool outer=UV2.x<.5;
	// Fresh breaks have granular relief. Soften the lighting on the
	// narrow triangles that converge at the bottom of the socket.
	if(!outer){
		float fresh=UV2.x>1.5 ? 1.3+light*.78 : 4.7+light*1.26;
		k=fresh+ridge*.53+(aggregate-.5)*1.74+grit*.52;
		if(vein<1.35 || band<.77) k-=1.15;
	}
	// The green channel below the gem mask stores a second mineral.
	float inclusion=0.;
	if(ore>=0 && UV2.x<1.5){
		vec3 a=p+vec3(3.7,5.3,2.7)*float(ore);
		float cell=hash(floor(a*.098));
		float seam=abs(sin(.077*a.x+.053*a.y+.098*a.z+1.06*ridge+.15*aggregate));
		float ribs=.48*p.y+(.07+.26*sin(float(ore)))*p.x+.12*p.z+ridge*1.7;
		float slab=sin(ribs*.68+.12*aggregate);
		float base=outer ? 3.45+3.52*light+.45*ridge : 4.63+1.68*light;
		float flake=hash(floor(vec3(a.x*.18,ribs*.66,a.z*.23)));
		if(ore==0 || ore==7 || ore==17 || ore==23 || ore==24 || ore==27){
			// Calcite, serpentinite and manganese veins.
			k=base+.97*(aggregate-.5)+1.18*(grit-.45);
			if(seam<.16) k-=1.15;
			if(seam<.057 || (vein<.91 && cell>.44)) inclusion=.31;
			if(ore==7 && aggregate>.82) k+=1.25;
			if(ore==17 && vein<2.6) inclusion=.35;
			if(ore==23 && cell>.82 && band<3.) inclusion=.32;
			if(ore==24) k-=1.65*abs(sin(layer*.83+cell));
			if(ore==27 && seam<.34) inclusion=.27;
		}else if(ore==1 || ore==5 || ore==6 || ore==8 || ore==16 || ore==26){
			// Folded foliation, graphite seams and iron-rich layers.
			if(ore==26) slab=sin(.31*p.y-.06*p.x+.9*ridge+.13*aggregate);
			k=base+floor(slab*1.62+.5)+(flake-.5)*1.68;
			if(ore==1 || ore==5) k+=.7*sin(ribs*2.1);
			if(ore==8) k-=.92;
			if(slab>.65 && flake>.65) inclusion=.32;
			if(ore==16 && slab>.74) inclusion=.27;
			if(ore==26 && slab<-.13) inclusion=.21;
			if(grit>.96 && flake>.56) k+=2.4;
		}else if(ore==2 || ore==3 || ore==9 || ore==21 || ore==22 || ore==25 || ore==28){
			// Offset the centres in each cell so the vesicles never form rows.
			vec3 coord=a*.112;
			vec3 site=floor(coord);
			float rnd=hash(site);
			vec3 pit=fract(coord)-.31-.38*vec3(hash(site.zyx),hash(site+3.),hash(site-1.));
			if(ore==25 || ore==28) pit.y*=1.72;
			float rad=length(pit)+grit*.062;
			k=base-.53+1.34*(aggregate-.5)+1.75*(grit-.5);
			if(rad<.34 && rnd>.22){
				k+=rad<.27 ? -2.45 : .98;
				if(rnd>.75 || ore==3 || ore==25) inclusion=.31;
			}
			if(ore==21 || ore==22){
				k+=1.17*ridge+cell-.6;
				if(seam<.16 && (cell>.41 || ore==22)) inclusion=.25;
			}
			if(ore==3) k+=2.3*(cell-.5);
		}else if(ore==18){
			float flow=a.y*.19+a.x*.08+1.5*sin(a.z*.087+a.x*.07)+.13*grit;
			k=base+.65*sin(flow)+.53*sin(flow*2.6)+aggregate-.5;
			if(abs(sin(flow+1.))<.11) inclusion=.32;
		}else{
			// Interlocking feldspar laths with separate mica flakes and quartz.
			float length_scale=ore==12 || ore==14 || ore==20 ? .058 : .097;
			float lath=hash(floor(vec3(a.x*.16+.051*a.y,a.y*length_scale-.047*a.x,a.z*.12)));
			k=base+(lath-.5)*3.45+(grit-.5)*.87+.5*(cell-.5);
			if(lath>.84 || (ore==11 && flake>.84)) inclusion=.29;
			if(ore==13 && flake<.19) k+=1.8;
			if(ore==20 && band<.43) k+=1.51;
			if(ore==29 && band<.63 && cell>.26) inclusion=.17;
			if(ore==4 && vein<.65) k-=1.35;
		}
	}
	float d=length(p-origin_hit);
	float fracture=0.;
	for(int i=0;i<16;i++){
		if(i>=marked) break;
		vec3 q=p-marks[i].xyz;
		float r=length(q);
		float radius=marks[i].w*2.85;
		if(r<radius+grit*1.75) k=dot(q,vec3(-.6,.75,.24))>.7 ? 1.6 : 7.9;
		if(reach>12. && r<9. && abs(dot(q,vec3(.24,.85,-.43))+sin(r*.84))<.52) fracture=1.;
	}
	if(outer && reach>0. && d<reach){
		float width=.51+.52*grit+smoothstep(33.,130.,reach)*.68;
		if(UV.x<width) fracture=1.;
		else if(UV.x<width+1.05) k+=1.85;
	}
	// Indexed colour and relative depth are decoded on the pixel grid.
	ALBEDO=vec3(fracture>.5 ? .01 : (clamp(floor(k+.5),0.,8.)+1.)*.10,inclusion,clamp(.5+eye.z/360.,.01,.99));
}
