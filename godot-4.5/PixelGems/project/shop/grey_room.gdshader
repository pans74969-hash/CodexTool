shader_type canvas_item;

// Only the counter, tray and room drawing canvases use this material.
// The ore meshes, case and workshop controls keep their own materials.
void vertex(){
	vec3 rgb=round(COLOR.rgb*255.);
	float hi=max(rgb.r,max(rgb.g,rgb.b));
	float lo=min(rgb.r,min(rgb.g,rgb.b));
	if(lo>=160. && hi-lo<=30.){
		float grey=clamp((rgb.g-233.)*.98+177.,0.,255.);
		COLOR.rgb=(vec3(grey)+vec3(-2.,0.,3.))/255.;
	}else if(all(equal(rgb,vec3(156.,144.,147.)))){
		COLOR.rgb=vec3(98.,100.,108.)/255.;
	}else if(all(equal(rgb,vec3(101.,88.,97.)))){
		COLOR.rgb=vec3(58.,55.,65.)/255.;
	}
}
