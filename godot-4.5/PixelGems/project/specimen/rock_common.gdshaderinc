const vec3 PAPER = vec3(.92549,.91373,.8902);
const vec3 INK = vec3(.1098,.098,.149);
// The opaque host blocks the rainbow caustic of a free, polished diamond.
vec3 cast_shadow(vec2 px) {
	vec2 q=px-vec2(112.,158.);
	q.x-=.27*q.y;
	float r=length(q/vec2(56.,10.5));
	if(r>1.+.024*cos(phase*2.)) return PAPER;
	if(length((q-vec2(-2.,-.5))/vec2(39.,6.5))<1.) return vec3(.687,.698,.749);
	return vec3(.757,.754,.777);
}

float hash(vec3 p) {
	vec3 q=fract(p*vec3(.1031,.113,.13787));
	q+=dot(q,q.yzx+19.19);
	return fract((q.x+q.y)*q.z);
}

// An outcrop assembled from fractured, flat-sided fragments.
float block(vec3 p,vec3 r) {
	vec3 q=p/r;
	vec3 a=abs(q);
	float d=max(max(a.x,a.y),a.z);
	d=max(d,.635*(max(max(a.x+a.z,a.y+a.x),a.y+a.z)));
	d=max(d,.486*(a.x+a.y+a.z));
	d=max(d,dot(q,vec3(.44,-.49,.47))+.107);
	d=max(d,dot(q,vec3(-.59,-.32,.57))+.047);
	return (d-1.)*min(min(r.x,r.y),r.z);
}
float kimberlite(vec3 p) {
	vec3 u=p-vec3(.028,.13,-.063);
	float d=abs(u.z)-.79;
	d=max(d,abs(u.x+.077*u.y)-1.085);
	d=max(d,abs(u.y-.09*u.x)-.63);
	d=max(d,dot(u,vec3(.14,.97,-.20))-.652);
	d=max(d,dot(u,vec3(-.36,.89,.235))-.756);
	d=max(d,dot(u,vec3(.61,.69,.44))-.763);
	d=max(d,dot(u,vec3(.87,.42,-.22))-.994);
	d=max(d,dot(u,vec3(.24,.36,.90))-.748);
	d=max(d,dot(u,vec3(-.66,.19,.74))-.841);
	d=max(d,dot(u,vec3(-.94,-.32,.04))-1.01);
	d=max(d,dot(u,vec3(-.39,-.76,-.52))-.714);
	d=max(d,dot(u,vec3(.60,-.64,-.45))-.81);
	d=max(d,dot(u,vec3(.36,-.88,.25))-.66);
	d=max(d,dot(u,vec3(-.18,-.97,.11))-.67);
	d=max(d,dot(p,vec3(-.17,-.805,.568))-.487);
	d=max(d,dot(u,vec3(.61,-.49,.63))-.892);
	d=max(d,dot(u,vec3(.89,-.40,.21))-1.06);
	d=max(d,dot(u,vec3(.767,-.18,.611))-.904);
	d=max(d,dot(u,vec3(.75,.614,.08))-.881);
	d=max(d,dot(u,vec3(.79,.04,-.62))-.948);
	d=max(d,dot(u,vec3(-.85,.49,-.19))-.988);
	d=max(d,dot(u,vec3(-.79,-.14,-.61))-.958);
	d=max(d,dot(u,vec3(-.79,.44,.42))-.937);
	d=max(d,dot(u,vec3(.18,.72,-.63))-.781);
	d=max(d,dot(u,vec3(-.32,.78,.55))-.794);
	vec3 q=vec3(.93*p.x+.37*p.z,p.y,.93*p.z-.37*p.x);
	vec3 v=vec3(.961*p.x-.276*p.y,.961*p.y+.276*p.x,p.z);
	d=min(d,block(q-vec3(.735,-.158,.117),vec3(.287,.323,.31)));
	d=min(d,block(p-vec3(-.71,-.082,.364),vec3(.29,.247,.268)));
	d=min(d,block(v-vec3(-.341,-.032,.54),vec3(.267,.322,.26)));
	d=min(d,block(q-vec3(.326,.228,.584),vec3(.412,.407,.235)));
	d=min(d,block(v-vec3(.157,.071,.618),vec3(.21,.284,.175)));
	d=min(d,block(q-vec3(-.382,-.2,.392),vec3(.193,.313,.212)));
	d=min(d,block(v-vec3(.481,.381,.532),vec3(.336,.319,.169)));
	d=min(d,block(q-vec3(-.058,.281,.777),vec3(.118,.138,.109)));
	d=min(d,block(p-vec3(-.89,-.032,-.27),vec3(.277,.273,.213)));
	d=min(d,block(v-vec3(.506,-.124,.492),vec3(.156,.20,.155)));
	d=min(d,block(p-vec3(-.879,.181,.396),vec3(.241,.227,.217)));
	d=min(d,block(q-vec3(.91,.044,-.22),vec3(.307,.361,.353)));
	d=max(d,dot(p,vec3(-.815,.21,.53))-1.067);
	d=max(d,dot(p,vec3(-.24,.53,.844))-.936);
	d=max(d,dot(p,vec3(.291,.25,.931))-.856);
	d=max(d,dot(p,vec3(.87,-.28,.39))-1.104);
	d=max(d,dot(p,vec3(-.84,-.49,.23))-.992);
	d=max(d,dot(p,vec3(.47,-.31,.826))-.865);
	d=max(d,dot(p,vec3(.686,.638,.352))-.948);
	d=max(d,dot(p,vec3(-.54,.745,.39))-.901);
	return d;
}
