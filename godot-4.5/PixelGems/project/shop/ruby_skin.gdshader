shader_type canvas_item;
render_mode unshaded;

// Trace the growing crystal in its own centimetre coordinates so the
// growth lines remain attached as the eye approaches or pulls away.
uniform vec4 planes[26];
uniform mat3 view_to_cut;
uniform float scale_px;
uniform float inverse_focal;
uniform float height;
uniform float center_height;
uniform float wet;
uniform float radius;
uniform float growth;

float grain(vec2 q) {
	vec3 p=fract(vec3(q.xyx)*vec3(.1071,.1037,.0973));
	p+=dot(p,p.zxy+33.33);
	return fract((p.x+p.z)*p.y);
}

void fragment() {
	vec2 pixel=floor(UV*vec2(172.,168.))+.5-vec2(86.,84.);
	vec2 slope=pixel*inverse_focal;
	vec3 o=view_to_cut*vec3(pixel/scale_px-3.*slope,3.);
	vec3 d=view_to_cut*normalize(vec3(slope,-1.));
	float entry=0., exit_t=10.;
	int face=0;
	for(int i=0;i<26;i++){
		vec4 f=planes[i];
		float den=dot(d,f.xyz);
		float gap=f.w-dot(o,f.xyz);
		if(abs(den)<.00001){
			if(gap<0.)exit_t=-1.;
		}else{
			float t=gap/den;
			if(den>0.)exit_t=min(exit_t,t);
			else if(t>entry){entry=t;face=i;}
		}
	}
	if(entry>=exit_t)discard;
	vec3 p=o+d*entry;
	p.z+=center_height;
	vec3 n=planes[face].xyz;
	vec2 xy=p.xy;
	float extent=-1.;
	for(int k=0;k<6;k++){
		extent=max(extent,dot(xy,planes[2+4*k].xy));
	}
	// Faint, broken hexagonal zoning at the cap, horizontal striae
	// on the sides. The gaps vary with the actual crystal, not TIME.
	float line=(face==1 ? extent : p.z+.023*xy.x);
	float v=line*16.5;
	float band=grain(vec2(floor(v),float(face)));
	float lengthwise=dot(xy,vec2(n.y,-n.x))+.23*xy.x;
	float noise=grain(floor(vec2(lengthwise,line)*vec2(15.,48.)));
	float grit=grain(floor(vec2(lengthwise+xy.x*.3,line)*65.));
	vec3 tint=band<.47 ? vec3(.24,.012,.12) : vec3(1.,.60,.58);
	float a=.052+.095*noise+.06*grit;
	if(fract(v)<.26 && noise>.28)a+=.17;
	if(face==1)a*=.66;
	if(grit>.97 && noise>.62){tint=vec3(1.,.83,.68);a=.47;}
	// A short capillary flash is followed by a flight of pink light
	// under the advancing faces, moving from the wet cap to the base.
	float path=(extent+.80*(height-p.z))/max(.1,radius+.8*height);
	float delta=path-mix(-.07,1.2,growth);
	float shine=(1.-smoothstep(.0,.085,abs(delta)))*(.27+.36*noise);
	if(abs(delta)<.014 && grit>.33)shine=.91;
	float halo=1.-smoothstep(.0,.29,abs(delta));
	shine+=halo*.11;
	shine*=smoothstep(0.,.06,growth)*(1.-smoothstep(.83,1.,growth));
	float damp=wet*(1.-smoothstep(.0,.26,length(xy)))*float(face==1);
	vec3 light=mix(vec3(1.,.85,.71),vec3(.73,1.,.87),wet);
	tint=mix(tint,light,clamp(shine*3.+damp*2.,0.,1.));
	a=max(a,max(shine,damp));
	COLOR=vec4(tint,a*smoothstep(9.,38.,scale_px));
}
