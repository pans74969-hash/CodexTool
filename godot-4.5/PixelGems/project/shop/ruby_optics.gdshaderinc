// All positions are in the crystal's local frame. Evaluate the finite
// segment between two actual facets, including reflected images in the back.
uniform vec4 veil;       // cloud, dark crystal, feather, colour zoning
uniform vec4 site;       // centre and azimuth of the growth region
uniform float extinction;
#ifdef RUBY_INSPECT
uniform vec4 mist_site;
uniform vec4 feather_site;
uniform vec4 colour_site;
uniform float transmitted;
#endif

float ruby_nodule(vec3 p, vec3 d, float span, vec3 center, vec3 radii) {
	vec3 a=(p-center)/radii;
	vec3 b=d/radii;
	float t=clamp(-dot(a,b)/dot(b,b),0.,span);
	vec3 q=a+b*t;
	vec3 v=abs(q);
	float r=max(dot(v,vec3(.65,.58,.68)),max(max(v.x,v.y),v.z));
	return r<.72 ? 1. : (r<.95 ? .86 : 0.);
}

vec4 ruby_segment(vec3 p,vec3 d,float span) {
	vec3 axis=vec3(cos(site.w),sin(site.w),0.);
	vec3 side=vec3(-axis.y,axis.x,0.);
	vec3 q=p-site.xyz;
	vec4 result=vec4(0.);
	if(veil.y>0.){
		float radius=.028+.054*veil.y;
		vec3 s=vec3(radius,radius*.76,radius*1.21);
		result.y=ruby_nodule(q,d,span,vec3(0.),s);
		result.y=max(result.y,ruby_nodule(q,d,span,axis*.149+side*.068,s*.52));
		result.y=max(result.y,ruby_nodule(q,d,span,-axis*.083+side*.11,s*.33));
	}
	#ifdef RUBY_INSPECT
	q=p-mist_site.xyz;
	axis=vec3(cos(mist_site.w),sin(mist_site.w),0.);
	side=vec3(-axis.y,axis.x,0.);
#endif
	if(veil.x>0.) {
		float t=clamp(-dot(q,d),0.,span);
		vec3 point=q+t*d;
		float width=.25+.36*veil.x;
		vec3 v=vec3(dot(point,axis)*.74,dot(point,side)*1.15,point.z);
		float lobe=length(v)/width;
		if(lobe<1.45){
			float grain=cloud(point*15.+vec3(15.,22.,2.));
			float shape=cloud(point*6.+vec3(3.,12.,9.));
			float plume=1.-smoothstep(.13,1.14,lobe+.67*(shape-.51));
			float fleck=glint_id(floor(point*51.));
			float mist=plume*(.39+.72*grain+.32*fleck);
			result.x=veil.x*min(1.,floor(mist*7.+.4)/7.)*min(span*6.,1.);
		}
	}
	#ifdef RUBY_INSPECT
	q=p-feather_site.xyz;
	axis=vec3(cos(feather_site.w),sin(feather_site.w),0.);
	side=vec3(-axis.y,axis.x,0.);
#endif
	if(veil.z>0.) {
		// A chipped, feathered sheet. Its edge stays dark between flashes.
		vec3 normal=normalize(side+vec3(0.,0.,.53));
		vec3 across=cross(normal,axis);
		float den=dot(d,normal);
		if(abs(den)>.0001){
			float t=-dot(q,normal)/den;
			if(t>=0. && t<span){
				vec3 v=q+t*d;
				float u=dot(v,axis);
				float w=dot(v,across);
				float nick=glint_id(floor(v*22.));
				float edge=abs(u)/(.29+.60*veil.z);
				float vein=w+.04*sin(16.*u)+.034*floor(.5+sin(28.*u));
				float width=(.095+.19*veil.z)*sqrt(max(0.,1.-edge*edge));
				float split=abs(vein)+nick*.049;
				if(edge<1. && split<width){
					vec3 beam=view_to_cut*normalize(vec3(-.38,-.74,.59));
					float glint=smoothstep(.28,.93,abs(dot(beam,reflect(d,normal))));
					float rib=fract((u+.33*w)*11.+.043*nick);
					float feather=abs(vein-.37*(rib-.57)*width);
					float split_edge=abs(vein-.62*width);
					float reflection=smoothstep(.35,.92,glint+.24*(rib-.5));
					result.z=(.065+.26*reflection+.16*nick*reflection)*(1.-edge*.52);
					if (feather<.018 || split_edge<.012 || split>width-.023)
						result.z=mix(-.56,.94,glint);
					if (rib>.91 && vein<.0 && nick>.27) result.z=.2+.53*glint;
					if (abs(vein)<.014) result.z=glint>.52 ? -.56 : .82;
				}
			}
		}
	}
	#ifdef RUBY_INSPECT
	q=p-colour_site.xyz;
	side=vec3(-sin(colour_site.w),cos(colour_site.w),0.);
#endif
	if(veil.w>0.) {
		// Segment length inside a planar band of lighter growth.
		vec3 n=normalize(side+vec3(0.,0.,.18));
		float slope=dot(d,n);
		float h=dot(q,n);
		float width=.068+.17*veil.w;
		float travel=span*(1.-step(width,abs(h)));
		if(abs(slope)>.0001){
			vec2 times=clamp((vec2(-width,width)-h)/slope,vec2(0.),vec2(span));
			travel=abs(times.y-times.x);
		}
		result.w=veil.w*min(1.,travel*2.7);
	}
	return result;
}

vec3 ruby_body(vec3 c,vec4 path,float depth){
	c*=exp(-extinction*max(.0,depth-.4)*vec3(.63,.92,.85));
	c=mix(c,vec3(1.,.48,.54),.72*min(path.w,1.));
	c=mix(c,vec3(1.,.79,.80),.83*min(path.x,1.));
	c=mix(c,path.z<0. ? vec3(.25,.018,.13) : vec3(1.,.87,.82),min(abs(path.z),1.));
	c=mix(c,vec3(.105,.057,.105),min(path.y,1.));
	return c;
}
