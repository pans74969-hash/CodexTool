shader_type canvas_item;
render_mode unshaded;

uniform mat3 eye_to_rock;
uniform float phase;
uniform float size_px;
uniform vec2 origin;
uniform int kind;
uniform int indicator;
uniform vec4 highlights[27];
uniform vec4 land[9];
uniform vec4 grains[9];
uniform vec4 accents[9];

#include "res://specimen/rock_common.gdshaderinc"

vec3 turn_y(vec3 p, float t) {
	return vec3(cos(t)*p.x+sin(t)*p.z,p.y,cos(t)*p.z-sin(t)*p.x);
}

vec3 turn_z(vec3 p, float t) {
	return vec3(cos(t)*p.x-sin(t)*p.y,cos(t)*p.y+sin(t)*p.x,p.z);
}

// Broad planar breaks give each specimen its own silhouette.
float lamproite(vec3 p) {
	vec3 q=turn_z(p,.265);
	float d=block(q,vec3(.905,.912,.765));
	d=max(d,dot(q,vec3(-.48,-.84,.22))-.774);
	d=max(d,dot(q,vec3(.376,-.83,.415))-.698);
	d=max(d,dot(q,vec3(.21,.276,.94))-.743);
	d=min(d,block(turn_y(p-vec3(.59,.294,-.014),-.34),vec3(.48,.467,.718)));
	d=min(d,block(turn_z(p-vec3(-.687,.165,.37),-.13),vec3(.407,.397,.348)));
	d=min(d,block(turn_z(p-vec3(-.42,-.519,.1),.55),vec3(.38,.32,.511)));
	d=min(d,block(q-vec3(-.29,.548,.555),vec3(.376,.327,.291)));
	d=max(d,p.y+.096*p.x-.79);
	d=max(d,dot(p,vec3(-.237,.83,.485))-.83);
	d=max(d,dot(p,vec3(-.75,.135,.643))-.997);
	d=max(d,dot(p,vec3(.64,.348,.684))-.959);
	return d;
}

float eclogite(vec3 p) {
	vec3 q=turn_z(p,-.169);
	float d=block(q,vec3(1.118,.717,.823));
	d=max(d,dot(p,vec3(.438,-.786,.436))-.71);
	d=max(d,dot(p,vec3(.54,.733,.411))-.768);
	d=max(d,dot(p,vec3(.795,-.1,.58))-.975);
	d=max(d,dot(p,vec3(-.762,-.448,.463))-.919);
	d=min(d,block(turn_y(q-vec3(-.384,-.33,-.04),.43),vec3(.567,.485,.609)));
	d=min(d,block(q-vec3(.624,-.17,.462),vec3(.369,.364,.331)));
	d=min(d,block(q-vec3(-.707,.246,.454),vec3(.38,.429,.223)));
	d=max(d,dot(p,vec3(-.49,.648,.58))-.915);
	d=max(d,dot(p,vec3(-.116,.325,.938))-.831);
	d=max(d,dot(p,vec3(-.591,-.753,.288))-.951);
	return d;
}

float peridotite(vec3 p) {
	vec3 q=turn_z(p,.131);
	float d=block(q,vec3(.95,.666,.774));
	d=min(d,block(turn_y(q-vec3(.24,-.312,.023),.265),vec3(.524,.511,.67)));
	d=min(d,block(turn_z(p-vec3(.776,.16,-.019),-.49),vec3(.403,.445,.544)));
	d=min(d,block(turn_y(p-vec3(-.81,.17,.243),-.31),vec3(.373,.405,.451)));
	d=min(d,block(turn_y(p-vec3(-.55,-.343,.21),-.61),vec3(.321,.347,.435)));
	d=min(d,block(q-vec3(.33,.298,.554),vec3(.427,.401,.314)));
	d=min(d,block(turn_y(q-vec3(-.306,.242,.547),.298),vec3(.288,.335,.332)));
	d=min(d,block(p-vec3(.039,-.239,.647),vec3(.324,.256,.197)));
	d=max(d,dot(p,vec3(.27,.87,.413))-.811);
	d=max(d,dot(p,vec3(-.193,-.72,.665))-.796);
	d=max(d,dot(p,vec3(.68,.185,.707))-.973);
	d=max(d,dot(p,vec3(-.69,.256,.68))-.999);
	return d;
}

float granite(vec3 p) {
	vec3 q=turn_y(turn_z(p,-.123),.31);
	float d=block(q,vec3(.951,.776,.825));
	d=max(d,dot(q,vec3(-.619,-.604,.501))-.812);
	d=max(d,dot(q,vec3(.724,.269,.63))-.978);
	d=max(d,dot(q,vec3(.226,.839,.493))-.832);
	d=max(d,dot(q,vec3(.27,-.846,-.46))-.83);
	d=max(d,dot(p,vec3(-.425,-.232,.872))-.807);
	d=min(d,block(turn_y(q-vec3(.797,.199,.211),.17),vec3(.324,.449,.465)));
	d=min(d,block(turn_z(q-vec3(-.669,.22,.239),-.27),vec3(.447,.565,.593)));
	d=max(d,dot(p,vec3(-.429,.701,.57))-.932);
	d=max(d,dot(p,vec3(.85,-.02,.525))-1.038);
	return d;
}

float limestone(vec3 p) {
	vec3 q=turn_z(turn_y(p,-.255),.12);
	vec3 u=q;
	u.x+=q.y*.17;
	float d=block(u,vec3(1.086,.727,.797));
	d=max(d,dot(q,vec3(-.851,-.41,-.33))-.913);
	d=max(d,dot(q,vec3(.53,-.75,.394))-.76);
	d=max(d,dot(q,vec3(-.16,-.90,.38))-.766);
	d=max(d,dot(q,vec3(.301,.123,.942))-.828);
	d=max(d,dot(q,vec3(.685,.652,-.324))-.882);
	d=min(d,block(q-vec3(.738,.266,-.112),vec3(.434,.394,.626)));
	d=min(d,block(q-vec3(-.617,.296,.267),vec3(.529,.306,.562)));
	d=max(d,dot(q,vec3(-.665,.22,.71))-.981);
	d=max(d,dot(q,vec3(.93,-.265,.213))-1.024);
	d=max(d,dot(q,vec3(.183,.931,.315))-.819);
	d=max(d,dot(q,vec3(-.25,.62,.741))-.961);
	// A few eroded seams interrupt the outline, with intact rock in between.
	float y=q.y+.024*sin(q.x*4.+q.z)+.018*q.z;
	float r1=abs(y+.238),r2=abs(y-.139+.06*q.x);
	d+=max(0.,.072-r1*1.23)*smoothstep(-.23,.66,q.x+q.z*.36);
	d+=max(0.,.109-r2)*smoothstep(.01,.82,-q.x+.41*q.z);
	return d*.8;
}

float host_field(vec3 p) {
	if(kind==1) return lamproite(p);
	if(kind==2) return eclogite(p);
	if(kind==3) return peridotite(p);
	if(kind==4) return granite(p);
	if(kind==5) return limestone(p);
	return kimberlite(p*vec3(1.,.868,1.))*.90;
}

// Rotate the grains independently; the sockets remain fixed in the host.
float inclusion(vec3 p, int mineral) {
	vec3 a=abs(p);
	if(mineral==1) {
		// Rhombic dodecahedron.
		return max(max(a.x+a.y,a.y+a.z),a.z+a.x)*.707107-.89;
	}
	if(mineral==2) {
		float side=max(max(a.x,a.z)*1.24,(a.x+a.z)*.88)-.88;
		return max(side*.806,max(a.y-1.21,(a.y+.58*a.x+.47*a.z-1.39)*.797));
	}
	return max(max(max(a.x,a.y),a.z)-.891,(a.x+a.y+a.z-1.30)*.57735);
}

vec2 trace_at(vec3 p,vec3 center,float r,float angle,int slot,vec2 best){
	int mineral=indicator==4 ? slot : indicator;
	vec3 q=turn_z(turn_y((p-center)/r,angle*.61),angle);
	q.yz=mat2(vec2(.9165,.4),vec2(-.4,.9165))*q.yz;
	float dist=inclusion(q,mineral)*r;
	if(dist<best.x) return vec2(dist,float(mineral));
	return best;
}
vec2 inclusions(vec3 p) {
	vec2 b=vec2(9.,0.);
	b=trace_at(p,vec3(-.165,-.379,.313),.162,-.37,1,b);
	b=trace_at(p,vec3(.395,-.24,.548),.14,.62,2,b);
	b=trace_at(p,vec3(-.53,.052,.71),.124,.41,3,b);
	b=trace_at(p,vec3(-.04,.242,.798),.106,-.65,2,b);
	b=trace_at(p,vec3(.60,.22,.624),.088,-.4,1,b);
	b=trace_at(p,vec3(-.674,-.36,.39),.085,.81,2,b);
	b=trace_at(p,vec3(.592,-.401,.096),.107,.6,3,b);
	b=trace_at(p,vec3(-.819,.158,.487),.083,-.8,1,b);
	b=trace_at(p,vec3(.198,.013,.757),.057,-.3,3,b);
	b=trace_at(p,vec3(.886,.053,.401),.092,.82,3,b);
	b=trace_at(p,vec3(.631,-.142,.501),.062,-.15,1,b);
	b=trace_at(p,vec3(-.272,.035,.813),.047,.5,2,b);
	return b;
}
float matrix_field(vec3 p) {
	float d=host_field(p);
	if(indicator>0 && d<.55) d=min(d,inclusions(p).x);
	return d;
}
vec3 normal_at(vec3 p) {
	vec2 h=vec2(.003,0.);
	return normalize(vec3(matrix_field(p+h.xyy)-matrix_field(p-h.xyy),matrix_field(p+h.yxy)-matrix_field(p-h.yxy),matrix_field(p+h.yyx)-matrix_field(p-h.yyx)));
}


// Cells are anchored in the sample. Moving the camera never re-rolls a grain.
vec3 cell_at(vec3 p,out float id,out float edge) {
	vec3 ip=floor(p),fp=fract(p);
	float best=9.,next=10.;
	vec3 delta=vec3(0.);
	id=0.;
	for(int i=0;i<27;i++){
		vec3 q=vec3(float(i%3),float((i/3)%3),float(i/9))-1.;
		vec3 k=ip+q;
		vec3 jitter=vec3(hash(k+.03),hash(k.yzx+4.31),hash(k.zxy+8.84));
		vec3 v=fp-q-.15-.7*jitter;
		float d=dot(v,v);
		if(d<best){
			next=best;
			best=d;
			delta=v;
			id=hash(k+12.156);
		} else next=min(next,d);
	}
	edge=sqrt(next)-sqrt(best);
	return delta;
}

int tone(float value) {
	return clamp(int(floor(value+.5)),0,8);
}

vec3 porphyry(vec3 p,float shade,vec3 col,float grit) {
	float id,edge;
	vec3 point=turn_z(p,.367);
	vec3 freq=kind==0 ? vec3(5.2,5.4,5.2) : vec3(6.,7.5,6.);
	vec3 v=cell_at(point*freq,id,edge);
	vec3 a=abs(v);
	float r=max(length(v)*.84,max(max(a.x,a.y),a.z));
	float tilt=dot(v,vec3(-.72,-.81,.4));
	float radius=(.272+.117*fract(id*33.));
	if(id<(kind==0 ? .41 : .31) && r<radius && edge>.024){
		int c=tone(shade+tilt*3.5+(fract(id*22.)-.5)*2.);
		if(r>radius-.044) return land[tone(shade-1.7)].rgb;
		if(tilt>.166 && r>radius*.59) c=min(8,c+2);
		return id<(kind==0 ? .267 : .199) ? grains[c].rgb : land[tone(shade-1.98)].rgb;
	}
	if(kind==1) {
		vec3 flakes=floor(turn_z(p,.5)*vec3(12.,35.,18.));
		float mica=hash(flakes);
		if(mica>.941 && grit>.09) return accents[tone(shade+(mica>.977?2.:0.))].rgb;
		if(mica<.065) return land[tone(shade-1.8)].rgb;
	} else if(id>.944 && r<.266) {
		return land[tone(shade+1.34)].rgb;
	}
	return col;
}

// Faceted almandine grains set into the green matrix.
vec3 garnet_bed(vec3 p,float shade,vec3 col,float grit) {
	float id,edge;
	vec3 v=cell_at(p*3.78+vec3(.27,.36,.11),id,edge);
	vec3 a=abs(v);
	float r=max(max(max(a.x,a.y),a.z),max(a.x+a.y,max(a.y+a.z,a.z+a.x))*.713);
	float radius=.292+.161*fract(id*7.41);
	if(id<.627 && r<radius && edge>.006) {
		if(r>radius-.039) return land[tone(shade-2.65)].rgb;
		vec3 bevel=normalize(sign(v)*step(vec3(r*.59),a));
		float flash=dot(transpose(eye_to_rock)*bevel,normalize(vec3(-.46,-.8,.34)));
		int c=tone(.67*shade+1.+flash*2.5+fract(id*75.)-.48);
		if(r>radius-.115 && flash>.71) c=min(8,c+2);
		return grains[c].rgb;
	}
	float tile=hash(floor(turn_z(p,-.38)*vec3(9.,16.,10.)));
	if(tile>.78) return accents[tone(shade-1.+grit)].rgb;
	if(tile<.153) return land[tone(shade-1.25)].rgb;
	return col;
}

vec3 olivine(vec3 p,float shade,vec3 col,float grit) {
	float id,edge;
	vec3 v=cell_at(turn_y(p,.346)*vec3(7.7,8.7,7.9),id,edge);
	float f=shade+(fract(id*24.)-.5)*2.4;
	if(id>.83) return accents[tone(f-.5)].rgb;
	if(edge<.052 && grit<.76) return land[tone(f-1.32)].rgb;
	if(v.y<-.18 && v.x<.06) f+=1.2;
	if(v.x>.26 && v.y>.04) f-=.95;
	if(edge<.104 && v.y<-.25 && shade>4.35) return grains[8].rgb;
	if(id<.462) return grains[tone(f)].rgb;
	return land[tone(f)].rgb;
}

vec3 feldspar(vec3 p,float shade,float grit) {
	float id,edge;
	vec3 v=cell_at(turn_z(p,.31)*vec3(7.7,10.6,9.1),id,edge);
	float small=hash(floor(p*19.1+1.44));
	float f=shade+(fract(id*26.)-.5)*1.37;
	if(edge<.074 && small<.42) f-=.96;
	if(grit>.89) f+=1.37;
	if(id<.114 || (small<.054 && edge<.25)) return accents[tone(f)].rgb;
	if(id<.526 || (small<.27 && edge<.061)) return grains[tone(f)].rgb;
	return land[tone(f)].rgb;
}

vec3 bedding(vec3 p,float shade,vec3 col,float grit) {
	vec3 q=turn_z(turn_y(p,-.255),.12);
	float y=q.y+.024*sin(q.x*4.+q.z)+.018*q.z;
	float dist=min(abs(y-.139+.06*q.x),min(abs(y+.238),abs(y+.577)));
	if(dist<.019) return land[tone(shade-1.95)].rgb;
	if(dist<.045) return land[tone(shade+.93)].rgb;
	float line=abs(fract(7.57*y+.041*sin(q.x*13.))-.5);
	if(line<.074 && grit<.85) return grains[tone(shade-.71)].rgb;
	if(line<.15 && grit>.34) return land[tone(shade+.62)].rgb;
	float pit=hash(floor(q*vec3(16.,19.,16.)));
	if(pit<.035) return land[tone(shade-2.1)].rgb;
	if(pit>.962) return land[tone(shade+.95)].rgb;
	return col;
}

vec3 surface(vec3 p,vec3 n){
	vec3 key=eye_to_rock*normalize(vec3(-.63,-.94,.48));
	vec3 front=transpose(eye_to_rock)*n;
	float light=dot(n,key);
	float ao=matrix_field(p+n*.122);
	float level=3.49+3.22*light+.39*front.z+.73*(hash(floor(n*20.+.5))-.5);
	if(ao<.049) level-=.97;
	if(ao<.021) level-=.90;
	float grit=hash(floor(p*20.));
	float fleck=hash(floor(p*8.));
	if(grit>.938 && fleck>.51) level+=1.35;
	if(grit<.10 && fleck<.43) level-=1.16;
	float ridge=matrix_field(p+.037*(key-n*light));
	if(ridge>.009 && light>.04 && grit>.15) level+=1.65;
	if(ridge<-.009 && level<4.) level-=1.;
	vec3 col=land[tone(level)].rgb;
	if(kind<=1) col=porphyry(p,level,col,grit);
	if(kind==2) col=garnet_bed(p,level,col,grit);
	if(kind==3) col=olivine(p,level,col,grit);
	if(kind==4) col=feldspar(p,level,grit);
	if(kind==5) col=bedding(p,level,col,grit);
	if(indicator>0) {
		vec2 pick=inclusions(p);
		if(pick.x<host_field(p)) {
			int gem=int(pick.y);
			float flash=dot(reflect(vec3(0.,0.,-1.),front),normalize(vec3(-.44,-.69,.45)));
			float lightness=level+.94*(hash(floor(n*22.+.5))-.5);
			if(host_field(p)<.014) lightness-=1.41;
			if(flash>.80) lightness+=1.66;
			if(gem==3 && flash<.73) lightness-=.78;
			if(gem!=3 && grit>.927) lightness+=.92;
			if(gem!=3 && fleck<.28) lightness-=.57;
			return highlights[9*(gem-1)+tone(lightness)].rgb;
		}
		if(pick.x<.011) return INK;
		if(pick.x<.025) return land[tone(level-2.)].rgb;
	}
	return col;
}

void fragment() {
	vec2 px=floor(UV*vec2(216.,178.))+.5;
	vec2 screen=(px-origin)/size_px;
	vec3 ray=eye_to_rock*vec3(0.,0.,-1.);
	vec3 eye=eye_to_rock*vec3(screen,2.);
	float z=0.,near_d=1.;
	vec3 p=eye;
	for(int i=0;i<88;i++){
		float dist=matrix_field(p);
		near_d=min(near_d,dist);
		if(dist<.00024 || z>3.7) break;
		z+=dist*.914;
		p=eye+ray*z;
	}
	if(near_d>(kind==5 ? .011 : .0145)){
		if(px.y<144.) discard;
		COLOR=vec4(cast_shadow(px),1.);
	} else {
		vec3 col=INK;
		if(near_d<.00024) col=surface(p,normal_at(p));
		COLOR=vec4(col,1.);
	}
}
