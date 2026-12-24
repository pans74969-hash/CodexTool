extends RefCounted

# A continuous split surface for each wall. In the working view the side
# seams run down the rock, the front seam runs across it. Each profile
# stores its intercept at 110 px, slope, and two offsets for the ridges.
const WEDGES:=[[5,4,3,2],[4,3,2,2],[4,5,3,3],[5,4,3,2],[4,4,2,3]]
const CORE:=10.
const EDGE:=19.
const SHORT:=.36
const SNAP:=.05
const RUN:=.078
const RELEASE:=.21
const END:=.63
# Scars are stored as coordinates along the fault, in the stone's frame.
# A glancing strike counts half, so the hardest wall takes at most 12.
var hairline:=0.
var scars:=PackedVector4Array()
var profiles:=PackedVector4Array()
var blows:=0
var precise:=0
var progress:=0
var previous:=0
var strength:=0
var breaking:=false
var active:=false
var point:=Vector2.ZERO
var hint_time:=0.
var too_far:=false
var wall:=0
var count:=0
var gem:=0
var covered:=false

func setup(kind:int,sealed:bool) -> void:
	gem=kind
	covered=sealed
	blows=0
	precise=0
	active=false
	profiles.clear()
	var span:=19. if sealed else 24.
	var bias:float=[-1.,2.,-2.,0.,1.][gem]
	for i in 4:
		var intercept:float=[108.-span,108.+span,129.,154.][i]
		var slope:float=[-.25,.29,.13,-.98][i]
		profiles.append(Vector4(intercept+bias,slope,float(5*gem+3*i),float(2*gem+5*i)))
	start_wall(0)

func required(index:int) -> int:
	return WEDGES[gem][index]+(1 if covered and index==0 else 0)

func start_wall(index:int) -> void:
	wall=index
	hairline=0.
	scars.clear()
	scars.resize(12)
	progress=0
	previous=0
	strength=0
	breaking=false
	hint_time=0.
	if index==4: return
	count=required(index)
	point=target()

# Keep the CPU chisel position on the shader's fault_offset() profile.
func line_point(u:float) -> Vector2:
	var f:=profiles[wall]
	var v:=f.x+f.y*(u-110.)
	v+=.36*(absf(fposmod(u+f.z,19.)-9.5)-4.75)
	v+=.44*(absf(fposmod(u+f.w,7.)-3.5)-1.75)
	return Vector2(u,v) if wall==2 else Vector2(v,u)

func station(steps:int) -> float:
	var a:float=[85. if covered else 98.,86. if covered else 98.,90.,138.][wall]
	var b:float=[145.,142.,129.,157.][wall]
	var t:=minf(1.,float(steps)/(2.*(count-1)))
	return lerpf(a,b,t+.039*sin(t*TAU))

func target() -> Vector2:
	return line_point(station(progress)).round()

func begin(pos:Vector2) -> bool:
	var focus:=target()
	# Keyboard and controller use the point under the chisel.
	if pos.x<0.: pos=focus
	var dist:=focus.distance_to(pos)
	too_far=dist>32. or pos.y<73. or pos.y>169. or pos.x<27. or pos.x>182.
	if too_far:
		hint_time=.58
		return false
	active=true
	strength=2 if dist<=CORE else 1 if dist<=EDGE else 0
	breaking=progress+strength>=count*2
	point=focus if strength>0 else pos.round()
	hint_time=0.
	return true

func impact() -> void:
	blows+=1
	if strength==2: precise+=1
	previous=progress
	if strength>0:
		scars[progress]=Vector4(station(progress),float(strength),float(progress)/float(count*2),1.)
	progress=mini(count*2,progress+strength)
	if previous<count*2-2 and progress>=count*2-2:
		hairline=station(previous)
	hint_time=.64

func fine() -> bool:
	return wall>=2

func upload(material:ShaderMaterial,show_path:bool,after_hit:float) -> void:
	var t:=after_hit if active and after_hit>=0. else 1.
	var threshold:=2*count-2
	var opening:=Vector3.ZERO
	# A small surface check stays at the penultimate contact, including
	# during the following wind-up. The final blow opens the whole fault.
	if progress>=threshold:
		var pivot:=hairline
		var run:=smoothstep(.028,.089,t) if previous<threshold else 1.
		opening=Vector3(pivot-15.*run,pivot+11.*run,.28*run)
		if progress==count*2:
			var wave:=smoothstep(SNAP,SNAP+RUN,t)
			var source:=station(previous)
			if wave>0.:
				opening.x=minf(opening.x,lerpf(source,24.,wave))
				opening.y=maxf(opening.y,lerpf(source,198.,wave))
			opening.z=lerpf(opening.z,1.,wave)
	material.set_shader_parameter("seam_visible",show_path and progress>0)
	material.set_shader_parameter("check_origin",hairline)
	material.set_shader_parameter("scars",scars)
	material.set_shader_parameter("opening",opening)

func prompt() -> String:
	if hint_time>0.:
		if too_far or strength==0: return "轻点凿尖下的石面"
		if breaking: return "围岩松动了"
		if strength==1: return "这里再补一锤"
	if progress>=count*2-2: return "出现细裂纹了，再敲一下"
	if fine(): return "换小凿，轻敲晶体边缘的围岩" if wall==2 else "轻敲底部，取出原石"
	return "点凿尖下的石面 · 拖动观察"
