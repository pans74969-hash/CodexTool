extends RefCounted

const Cuts = preload("res://gallery/cuts.gd")
const Brilliant = preload("res://workshop/round_brilliant.gd")
const NAMES := ["红宝石","祖母绿","紫水晶","钻石","海蓝宝"]
const HOSTS := ["大理岩","云母片岩","玄武岩晶洞","金伯利岩","伟晶岩"]
const SHAPES := ["心形","阶梯形","梨形","圆明亮式","长方阶梯形"]
const ROCKS := [
	"47354b 69485b 906975 b28b8d cfa8a3 e3c1b3 f3d9c6 fcead7 fff9eb",
	"171d31 233139 2c4344 415555 617270 8f998d adb4a4 d4d7bb fff0d3",
	"191628 252138 39364b 504960 6b6374 857e91 a59cae c6bdca f2e2ed",
	"201f33 33324b 424864 596180 6d7d9d 909fbf b1c3db d0e2fa eef8ff",
	"312840 504359 796272 9e8180 bda192 d6bda8 eacfb5 f3e4d4 fff9ed"
]
const AQUA := "103653 165774 297f9f 49a8c3 6cc6de a4e2f3 c7f2fc effaff ffffff"
const STEPS := 6
const SCALE := 41.
var kind: int
var finish: PackedVector4Array
var raw: PackedVector4Array
var cuts: PackedVector4Array
var groups := PackedInt32Array()
var faces: int
var hull: PackedVector3Array
var shallow := false
var rim := 2.
var mat: ShaderMaterial

static func colors(s: String) -> PackedColorArray:
	var result := PackedColorArray()
	for code in s.split(" "): result.append(Color(code))
	return result

static func configure(m: ShaderMaterial, gem: int) -> void:
	Cuts.new().configure(m,1 if gem==4 else gem)
	if gem==4:
		m.set_shader_parameter("ramp",colors(AQUA))
		m.set_shader_parameter("fire",colors("4eb6d5 86e0f6 b5f5fd e9fcff"))
		m.set_shader_parameter("ior",1.58)

func _init(m: ShaderMaterial, gem: int) -> void:
	mat=m
	kind=gem
	configure(mat,kind)
	mat.set_shader_parameter("workshop",true)
	mat.set_shader_parameter("journey",true)
	mat.set_shader_parameter("carving",false)
	mat.set_shader_parameter("scale_px",SCALE)
	mat.set_shader_parameter("polish",0.)
	mat.set_shader_parameter("reveal",0.)
	mat.set_shader_parameter("girdle_radius",2.)
	if kind==3:
		finish=Brilliant.new().planes
	else:
		finish=mat.get_shader_parameter("planes")
		finish.resize(mat.get_shader_parameter("count"))
	if kind==4:
		for i in finish.size():
			var f:=finish[i]
			f.x*=.824
			f.y*=1.057
			finish[i]=f/Vector3(f.x,f.y,f.z).length()
	faces=finish.size()
	for i in faces:
		var n:=normal(i)
		var section:=posmod(roundi(atan2(n.y,n.x)*3./PI),STEPS)
		if absf(n.z)>.999: section=5 if n.z>0. else 3
		groups.append(section)
	raw=blank()
	finish.resize(Cuts.MAX_PLANES)
	cuts=finish.duplicate()
	for i in faces:
		var f:=cuts[i]
		f.w=2.7
		cuts[i]=f
	mat.set_shader_parameter("count",faces)
	mat.set_shader_parameter("planes",cuts)
	upload_limits()
	hull=vertices(cuts,true)

func blank() -> PackedVector4Array:
	var stock:=Cuts.new()
	if kind==3:
		# The entire finished brilliant fits between the eight natural faces.
		for x in [-1.,1.]:
			for y in [-1.,1.]:
				for z in [-1.,1.]:
					stock.plane(Vector2(x,y),z,1.56)
			stock.plane(Vector2(x,0),0.,1.427)
			stock.plane(Vector2(0,x),0.,1.48)
			stock.plane(Vector2.ZERO,x,1.429)
	else:
		# Hexagonal prism, with a pointed termination for quartz.
		for j in 6:
			var axis:=Vector2.from_angle(j*PI/3.+.12)
			var n:=Vector2(axis.x,0)
			var radius: float=[1.195,.94,.947,0.,1.044][kind]
			stock.plane(n,axis.y,radius)
			if kind==2:
				stock.plane(n+Vector2(0,-1.18),axis.y,1.885)
			elif kind==0:
				stock.plane(n+Vector2(0,-1.05),axis.y,1.969)
			elif kind==4:
				stock.plane(n+Vector2(0,-1.12),axis.y,2.265)
			stock.plane(n+Vector2(0,1.31),axis.y,2.45 if kind!=0 else 2.15)
		stock.plane(Vector2.UP,0.,[1.04,1.435,1.56,0.,1.34][kind])
		stock.plane(Vector2.DOWN,0.,[1.115,1.374,1.24,0.,1.30][kind])
	return stock.faces

func normal(i: int) -> Vector3:
	var f:=finish[i]
	return Vector3(f.x,f.y,f.z)

func vertices(work: PackedVector4Array, with_raw: bool, radius: float=-1.) -> PackedVector3Array:
	var bounds: Array[Plane]=[]
	var all:=raw.duplicate() if with_raw else PackedVector4Array()
	var common:=faces-4 if kind==0 else faces
	for i in common:
		if work[i].w<2.6: all.append(work[i])
	if radius<0.: radius=2. if with_raw else 1.
	if kind==3 and radius<1.5:
		var r:=radius
		for i in 64: all.append(Vector4(cos(TAU*i/64.),sin(TAU*i/64.),0.,r))
	for f in all:
		bounds.append(Plane(Vector3(f.x,f.y,f.z),f.w))
	if kind!=0: return Geometry3D.compute_convex_mesh_points(bounds)
	var right_empty:=work[common].w>2.6 and work[common+1].w>2.6
	var left_empty:=work[common+2].w>2.6 and work[common+3].w>2.6
	if right_empty and left_empty:
		return Geometry3D.compute_convex_mesh_points(bounds)
	var result:=PackedVector3Array()
	for j in 2:
		var branch:=bounds.duplicate()
		if right_empty or left_empty: branch.append(Plane(Vector3.LEFT if j==0 else Vector3.RIGHT,0.))
		for k in 2:
			var f:=work[common+2*j+k]
			branch.append(Plane(Vector3(f.x,f.y,f.z),f.w))
		result.append_array(Geometry3D.compute_convex_mesh_points(branch))
	return result

func upload_limits(keep_blank: bool=true) -> void:
	var limits:=raw.duplicate() if keep_blank else PackedVector4Array()
	assert(limits.size()<=28)
	mat.set_shader_parameter("limit_count",limits.size())
	limits.resize(28)
	mat.set_shader_parameter("limits",limits)

func reach(points: PackedVector3Array,axis: Vector3) -> float:
	var r:=0.
	for p in points: r=maxf(r,axis.dot(p))
	return r

static func depth_factor(error: float) -> float:
	return 1.-signf(error)*(.056+.205*absf(error))

func set_face(id: int,height: float) -> void:
	var f:=cuts[id]
	f.w=height
	cuts[id]=f
	mat.set_shader_parameter("planes",cuts)

func set_rim(radius: float) -> void:
	rim=radius
	mat.set_shader_parameter("girdle_radius",rim)

func finish_grinding() -> void:
	# The original crystal still bounds the unground material after a short pass.
	upload_limits(shallow)
	hull=vertices(cuts,shallow,rim)

func finished_preview() -> void:
	cuts=finish.duplicate()
	mat.set_shader_parameter("planes",finish)
	if kind==3: set_rim(1.)
	upload_limits(false)
	hull=vertices(finish,false)

func display_size() -> float:
	return 47. if kind==4 else float(Cuts.GEMS[kind].size)

func presentation(t: float) -> Basis:
	return preload("res://gallery/gem_art.gd").orientation(1 if kind==4 else kind,t)
