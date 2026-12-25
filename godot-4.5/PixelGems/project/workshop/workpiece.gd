extends "res://workshop/mineral_catalog.gd"
const World=preload("res://workshop/mineral_cuts.gd")

const Cuts = preload("res://gallery/cuts.gd")
const Brilliant = preload("res://workshop/round_brilliant.gd")
const ALEXANDRITE:=5
const DAY:="07223b 043f4a 005554 007258 009f71 19c590 50e5b4 9affe1 eefff1"
const NIGHT:="1e1034 420e47 680d51 940e51 c31553 e62660 ff5683 ff9ca5 fff0d6"
const AQUA := "103653 165774 297f9f 49a8c3 6cc6de a4e2f3 c7f2fc effaff ffffff"
const STEPS := 6
const STATION_STEPS := 4
var sections: int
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

static func configure_alexandrite(m:ShaderMaterial) -> void:
	# Stretch the brilliant's supporting planes into a vertical oval.
	# Normalize the planes again so edge widths and ray lengths are preserved.
	var cut:=Cuts.new()
	cut.brilliant()
	for j in cut.faces.size():
		var p:=cut.faces[j]
		p.x/=.92
		p.y/=1.10
		p.z/=.95
		cut.faces[j]=p/Vector3(p.x,p.y,p.z).length()
	m.set_shader_parameter("count",cut.faces.size())
	cut.faces.resize(Cuts.MAX_PLANES)
	m.set_shader_parameter("planes",cut.faces)
	m.set_shader_parameter("kind",ALEXANDRITE)
	m.set_shader_parameter("ior",1.75)
	m.set_shader_parameter("ramp",colors(DAY))
	m.set_shader_parameter("tungsten",colors(NIGHT))
	m.set_shader_parameter("fire",colors("74deff ff8855 a6ffdb ffcb91"))
	m.set_shader_parameter("lamplight",0.)

static func lamp_response(t:float) -> float:
	# Linger in mixed light so the viewer can see both colours.
	var u:=2.*t-1.
	return .5+u*(.29+.21*u*u)

static func oval_pose(t:float) -> Basis:
	var swing:=.49*sin(.86*t-.54)
	var tilt:=.19+.16*cos(1.16*t)
	return Basis(Vector3.BACK,-.17+.11*sin(.51*t))*Basis(Vector3.RIGHT,tilt)*Basis(Vector3.UP,swing)

static func configure(m: ShaderMaterial, gem: int) -> void:
	if gem>=6:
		var cut:=World.new()
		cut.design(gem)
		assert(cut.faces.size()<=Cuts.MAX_PLANES)
		m.set_shader_parameter("count",cut.faces.size())
		cut.faces.resize(Cuts.MAX_PLANES)
		m.set_shader_parameter("planes",cut.faces)
		m.set_shader_parameter("kind",gem)
		m.set_shader_parameter("ior",INDEX[gem-6])
		var ramp:=colors(TONES[gem-6])
		m.set_shader_parameter("ramp",ramp)
		m.set_shader_parameter("fire",PackedColorArray([ramp[4],ramp[6],ramp[7],ramp[8]]))
		m.set_shader_parameter("axes",cut.axes)
		return
	if gem==ALEXANDRITE:
		configure_alexandrite(m)
		return
	Cuts.new().configure(m,1 if gem==4 else gem)
	if gem==4:
		m.set_shader_parameter("ramp",colors(AQUA))
		m.set_shader_parameter("fire",colors("4eb6d5 86e0f6 b5f5fd e9fcff"))
		m.set_shader_parameter("ior",1.58)

func _init(m: ShaderMaterial, gem: int, section_count:=STEPS) -> void:
	sections=section_count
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
		# Assign each face once around the stone. Keep diagonal facets on
		# the same side of each quadrant boundary despite float rounding.
		var azimuth:=atan2(n.y,n.x)*sections/TAU
		var sector:=floori(azimuth+.50001) if sections==STATION_STEPS else roundi(azimuth)
		var section:=posmod(sector,sections)
		if absf(n.z)>.999: section=sections-1 if n.z>0. else sections/2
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

static func rough_pose(id:int,t:=0.) -> Basis:
	var angle:=.42+.22*sin(t*.72)
	if id==1: return Basis(Vector3.BACK,.21)*Basis(Vector3.RIGHT,.11)*Basis(Vector3.UP,angle)
	if id==2: return Basis(Vector3.BACK,-.12)*Basis(Vector3.RIGHT,.06)*Basis(Vector3.UP,angle)
	if id==ALEXANDRITE: return Basis(Vector3.BACK,-.17)*Basis(Vector3.RIGHT,-.25)*Basis(Vector3.UP,angle)
	if id==0: return Basis(Vector3.BACK,-.24)*Basis(Vector3.RIGHT,-.36)*Basis(Vector3.UP,angle)
	return Basis(Vector3.BACK,-.21+.07*sin(t))*Basis(Vector3.RIGHT,.18+.08*sin(t*.84))*Basis(Vector3.UP,angle)

func blank() -> PackedVector4Array:
	if kind>=6:
		var mineral:=World.new()
		mineral.grow(kind)
		# Every rough face must enclose the actual final hull, even on a tilted prism.
		var target:=vertices(finish,false)
		for i in mineral.faces.size():
			var f:=mineral.faces[i]
			f.w=maxf(f.w,reach(target,Vector3(f.x,f.y,f.z))+.048)
			mineral.faces[i]=f
		return mineral.faces
	var stock:=Cuts.new()
	if kind==ALEXANDRITE:
		# Prismatic stock with a bevelled termination and room for the oval.
		# Keep at least eight slots free for chips from the heavy hammer.
		for i in 8:
			var n:=Vector2.from_angle(TAU*i/8.+.093)
			var d:=1.16+.042*cos(i*2.4)
			stock.plane(n,0.,d)
			if i%2==1:
				stock.plane(n,1.16,d+.78)
				stock.plane(n,-1.08,d+.76)
		stock.plane(Vector2.ZERO,1.,1.30)
		stock.plane(Vector2.ZERO,-1.,1.24)
		return stock.faces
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

var size_factor:=1.

func display_size() -> float:
	return standard_size()*size_factor

func standard_size() -> float:
	if kind>=6:
		var axes:Vector2=mat.get_shader_parameter("axes")
		return 52./maxf(axes.x,axes.y)
	if kind==ALEXANDRITE: return 51.
	return 47. if kind==4 else float(Cuts.GEMS[kind].size)

func presentation(t: float) -> Basis:
	if kind>=6:
		var roll:=.13*sin(kind*2.31)+.12*sin(t*.65)
		return Basis(Vector3.BACK,roll)*Basis(Vector3.RIGHT,.14+.18*cos(t*.97))*Basis(Vector3.UP,.51*sin(t*.94-.66))
	if kind==ALEXANDRITE: return oval_pose(t)
	return preload("res://gallery/gem_art.gd").orientation(1 if kind==4 else kind,t)
