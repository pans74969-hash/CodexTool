// Coordinates stay in the crystal frame from extraction through polishing.
float cloud(vec3 p) {
	vec3 v=floor(p);
	vec3 u=smoothstep(vec3(0.),vec3(1.),fract(p));
	vec3 x=vec3(1.,0.,0.), y=x.zxy, z=x.yzx;
	return mix(mix(mix(glint_id(v),glint_id(v+x),u.x),mix(glint_id(v+y),glint_id(v+x+y),u.x),u.y),
		mix(mix(glint_id(v+z),glint_id(v+x+z),u.x),mix(glint_id(v+y+z),glint_id(v+x+y+z),u.x),u.y),u.z);
}

vec3 tone(float level) {
	return ramp[clamp(int(floor(level+.5)),0,8)].rgb;
}

vec3 zoned(vec3 p,vec3 c,float lightness) {
	if(kind==12){
		// Tourmaline colour bands follow a rounded triangular cross section.
		float r=mix(length(p.xy),max(-p.y*.5+abs(p.x)*.866,p.y)*1.24,.47)+.024*sin(p.y*22.);
		if(r<.625) c=mix(vec3(.64,.028,.23),vec3(1.,.65,.66),clamp(lightness+.14*p.x,0.,1.));
		else if(r<.738) c=mix(vec3(.98,.91,.72),c,.18);
		else c=mix(vec3(.015,.26,.19),c,.78);
	}
	if(kind==17){
		float r=max(abs(p.x),abs(p.y))+.045*p.z;
		if(r<.32 || (r>.53 && r<.72)) c=mix(c,vec3(.09,.64,.54)+lightness*vec3(.68,.37,.44),.79);
		else if(r<.36 || (r>.50 && r<.53)) c=mix(c,vec3(.79,.99,.94),.64);
	}
	return c;
}

vec3 material_body(vec3 p,vec3 eye,float shine) {
	vec2 q=p.xy/axes;
	float u=p.x+.19*p.z, v=p.y-.16*p.z;
	float noise=cloud(p*4.);
	float speck=glint_id(floor(p*43.));
	float broad=cloud(p*1.85+vec3(4.,3.,7.));
	float level=3.4+noise+2.*(broad-.5);
	vec3 c=tone(level);
	if(kind==18){
		// Opal patches switch hue together inside a single silica domain.
		float cell=glint_id(floor(p*vec3(12.,14.,9.)));
		float angle=fract(cell+eye.x*.48+eye.y*.27);
		c=tone(2.4+3.6*broad+1.5*noise-.89*length(q));
		if(cell>.68 && speck>.23 && angle<.39){
			vec3 patch=angle<.14 ? vec3(.36,1.,.53) : (angle<.26 ? vec3(1.,.97,.51) : vec3(1.,.39,.12));
			c=mix(c,patch,.15+.82*shine);
		}
	}else if(kind==19){
		float mist=length((q-eye.xy*1.5+vec2(.15,-.06))*vec2(1.2,.91))+.09*noise;
		c=tone(6.-2.15*length(q)+.8*broad);
		c=mix(c,vec3(.25,.61,1.),shine*(1.-smoothstep(.21,.83,mist)));
		c=mix(c,vec3(.84,1.,1.),shine*(1.-smoothstep(.08,.47,mist)));
	}else if(kind==20){
		float twin=u*1.3-.42*v;
		float lamella=glint_id(vec3(floor(twin*16.),2.,7.));
		float a=abs(.78*eye.x-.25*eye.y+.35*twin+.1*lamella+.18*(noise-.5));
		vec3 hue=a<.115 ? vec3(1.,.73,.23) : (a<.195 ? vec3(.25,.88,.78) : (a<.28 ? vec3(.04,.61,.97) : vec3(.11,.24,.76)));
		c=mix(tone(1.+level*.48),hue,shine*(1.-smoothstep(.32,.49,a))*(.65+.35*lamella));
		if(fract(twin*9.)<.075) c*=.54;
	}else if(kind==21){
		float r=min(length(vec2(u+.45,v+.27)),min(.83*length(vec2(u-.54,v+.49)),.91*length(vec2(u-.24,v-.62))));
		float ring=r*53.+1.9*noise+1.1*sin(r*12.);
		c=tone(3.85+1.84*sin(ring)+1.36*cos(ring*.54)+.81*sin(ring*2.));
	}else if(kind==22){
		// Two scales of iron-stained seams across a turquoise nodule.
		float a=abs(cloud(p*2.54+noise*.32)-.46);
		c=tone(3.6+3.*broad-1.2*noise);
		if(a<.025+.014*speck || (abs(noise-.53)<.021 && broad<.49))
			c=mix(vec3(.19,.115,.14),vec3(.65,.41,.20),speck*.74);
	}else if(kind==23){
		c=tone(1.5+2.15*noise+1.56*broad);
		if(abs(v+.43*u+.59*noise-.18)<.036 && broad>.38) c=mix(c,vec3(.93,.89,.79),.68);
		if(speck>.963 || (glint_id(floor(p*18.))>.955 && speck>.47))
			c=mix(vec3(.67,.38,.09),vec3(1.,.91,.52),.51+shine*.44*sin(eye.x*9.+speck*84.));
	}else if(kind==24){
		float jade=cloud(p*vec3(2.4,1.6,3.)+.68*noise);
		c=tone(1.4+5.2*smoothstep(.21,.89,jade)+1.55*noise+.37*speck);
		c+=shine*vec3(.08,.12,.06)*smoothstep(.7,1.,length(q));
	}else if(kind==25){
		vec2 w=abs(vec2(u+.24,v-.12));
		float band=pow(pow(w.x,2.6)+pow(w.y,2.6),1./2.6)+.16*noise;
		float a=fract(band*3.6+.14*sin(band*17.));
		c=tone(a<.12 ? 8. : (a<.22 ? 6. : (a<.26 ? 3. : 2.2+4.6*a)));
		if(band<.27) c=tone(2.+3.*speck);
	}else if(kind==26){
		float strand=glint_id(vec3(floor((v+.028*sin(u*5.+v*7.))*61.),7.,8.));
		float wave=abs(u-.09*sin(5.*v)-1.46*eye.x+.13*noise);
		c=tone(1.1+2.54*strand+1.7*broad+shine*4.2*(1.-smoothstep(.035,.41,wave)));
	}else if(kind==27){
		float edge=v+.16*sqrt(abs(cos(u*5.)))+.095*noise;
		float t=fract(edge*3.2+.27*sin(edge*6.));
		c=tone(t<.17 ? 8. : (t<.26 ? 6. : 3.5+2.*sin(4.*t)+noise));
	}else if(kind==29){
		float gap=q.x-1.53*eye.x+.035*q.y;
		c=tone(2.75+1.27*noise+1.1*shine*sign(gap)+2.65*shine*exp(-6.*abs(gap)));
		c=mix(c,vec3(1.,1.,.84),shine*(1.-smoothstep(.008,.052,abs(gap))));
	}
	return c;
}

vec3 cabochon(vec3 p, vec3 dir, vec3 face) {
	vec3 c=material_body(p,-dir,1.);
	vec2 q=p.xy/axes;
	vec3 cap=normalize(vec3(q/axes,sqrt(max(.018,1.-dot(q,q)))*1.38));
	vec3 n=normalize(mix(face,cap,.9*smoothstep(.01,.43,face.z)));
	vec3 v=transpose(view_to_cut)*n;
	float light=dot(v,normalize(vec3(-.46,-.71,.62)));
	// Soft dome illumination and a narrow reflected window at grazing angles.
	float wax=(kind==22 || kind==24 || kind==23) ? .54 : 1.;
	float pearl=(kind==19 || kind==24 || kind==18) ? 1. : 0.;
	float facing=clamp(-dot(n,dir),0.,1.);
	float rim=1.-smoothstep(.05,.52,facing);
	c*=.72+.34*light-.13*rim;
	c+=pearl*tone(6.)*.28*smoothstep(.08,.65,v.y)*smoothstep(.15,.64,facing);
	c=mix(c,vec3(.74,.87,1.),rim*rim*.32*wax);
	vec3 mirror=transpose(view_to_cut)*reflect(dir,n);
	float spot=dot(mirror,normalize(vec3(-.55,-.68,.45)));
	float line=abs(mirror.x-.76+.19*mirror.y);
	float strip=(1.-smoothstep(.01,.062,line))*(1.-smoothstep(.12,.53,abs(mirror.y+.12)))*smoothstep(.12,.35,mirror.z);
	float glow=.26*smoothstep(.79,.985,spot)+.46*smoothstep(.963,.999,spot);
	c=mix(c,WHITE,wax*max(glow,.6*strip));
	if(spot>.993 || (spot>.975 && mirror.x<-.56 && mirror.y<-.68)) c=mix(c,WHITE,wax);
	return c;
}

// Only natural surfaces keep the weathered skin. A newly exposed plane
// reads the same internal pattern at its own depth instead of the rind.
vec3 rind(vec3 p,vec3 raw,float value) {
	float grit=glint_id(floor(p*34.));
	float patch=cloud(p*3.1)+.16*grit;
	float light=.43+.11*value;
	if(kind==21){
		vec2 q=vec2(p.x+.19*p.z,p.y-.16*p.z);
		float bulbs=1.;
		for(int i=0;i<3;i++){
			vec2 ctr=i==0 ? vec2(-.45,-.27) : i==1 ? vec2(.54,-.49) : vec2(.24,.62);
			vec2 d=q-ctr;
			bulbs=min(bulbs,length(d)*1.7);
		}
		float mound=abs(fract(bulbs*1.44+.28*patch)-.5);
		raw=mix(raw,tone(1.2+4.4*mound+patch+grit*.79)*light,.88);
		if(patch<.32) raw=mix(raw,vec3(.43,.24,.1)*light,.65);
	}else if(kind==24 || kind==25 || kind==18 || kind==22){
		vec3 skin=kind==24 ? vec3(.53,.52,.32) : kind==25 ? vec3(.51,.34,.26) : kind==18 ? vec3(.68,.34,.22) : vec3(.61,.4,.21);
		float crust=patch+abs(p.x)*.21-.31*p.z;
		if(kind==25) crust+=.14;
		raw=mix(raw,skin*light*(.62+.55*grit),smoothstep(.48,.61,crust));
	}else if(kind==23){
		if(patch>.81) raw=mix(raw,vec3(.82,.83,.86)*light,.82);
	}else if(kind==20 || kind==28 || kind==19){
		float row=fract((p.x-.17*p.y)*16.);
		if(row<.18) raw*=.73;
		if(row>.93) raw=mix(raw,WHITE,.38);
	}
	return raw;
}
