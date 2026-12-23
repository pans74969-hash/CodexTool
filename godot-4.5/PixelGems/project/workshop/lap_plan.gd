extends RefCounted

const Cuts = preload("res://gallery/cuts.gd")
const Sequence = preload("res://gallery/cut_sequence.gd")
const Brilliant = preload("res://workshop/round_brilliant.gd")
const DIAMOND := 3
const RADIUS: float = Cuts.GEMS[DIAMOND].size
const STOCK: Vector3 = Sequence.STOCK[DIAMOND]
const GIRDLE := Brilliant.FACETS
const PASSES := GIRDLE+1

var stone := Brilliant.new()
var finish := PackedVector4Array()
var rough := PackedVector4Array()
var bases: Array[Basis] = []
var profiles: Array[PackedVector2Array] = []
var thickness := PackedFloat32Array()

func _init(mat: ShaderMaterial,prepare_grinding: bool=true) -> void:
	# Use the gallery's palette and rough stock, but true facet junctions
	# instead of the gallery's simplified set of shading planes.
	Cuts.new().configure(mat,DIAMOND)
	finish = stone.planes.duplicate()
	finish.resize(Cuts.MAX_PLANES)
	rough = finish.duplicate()
	var bounds: Array[Plane] = []
	# Identical to the eighteen irregular breaks in the shader's raw_span.
	for i in 18:
		var az := i*2.39996+DIAMOND*1.61
		var z := 1.-(i+.5)/9.
		var n := Vector3(sqrt(1.-z*z)*cos(az),sqrt(1.-z*z)*sin(az),z)/STOCK
		bounds.append(Plane(n,.925+.032*sin(14.2*i+DIAMOND)).normalized())
	for step in PASSES:
		var down := normal(step)
		var toward := Vector3.RIGHT
		if step==GIRDLE:
			toward = Vector3.BACK
		elif absf(down.z)<.999:
			# Roll about the grinding normal to show the preceding facet.
			var twist := -1.18 if step==0 else .42+.23*sin(step*1.57)
			toward = Vector3(down.y,-down.x,0.).normalized().rotated(down,twist)
		var right := down.cross(toward).normalized()
		bases.append(Basis(right,down,right.cross(down)).transposed())
		if prepare_grinding: profile(step,bounds.duplicate())
		if step!=GIRDLE:
			bounds.append(Plane(down,finish[step].w))
			var f := finish[step]
			f.w = (down*STOCK).length()+.025
			rough[step] = f
	mat.set_shader_parameter("scale_px",RADIUS)
	mat.set_shader_parameter("count",GIRDLE)
	mat.set_shader_parameter("stock",STOCK)
	mat.set_shader_parameter("workshop",true)
	mat.set_shader_parameter("carving",true)
	mat.set_shader_parameter("polish",0.)
	var age := PackedFloat32Array()
	age.resize(Cuts.MAX_PLANES)
	age.fill(2.)
	mat.set_shader_parameter("cut_age",age)

func normal(step: int) -> Vector3:
	if step==GIRDLE: return Vector3(0.,1.,0.)
	var f := finish[step]
	return Vector3(f.x,f.y,f.z)

func height(step: int) -> float:
	return RADIUS if step==GIRDLE else finish[step].w*RADIUS

func profile(step: int,bounds: Array[Plane]) -> void:
	# Intersect the previous planes. Refine the convex hull against the
	# ellipsoid at the contact point until the height error is below .003 px.
	var cloud := PackedVector3Array()
	var support := 0.
	var n := normal(step)
	for iteration in 32:
		cloud = Geometry3D.compute_convex_mesh_points(bounds)
		var tip := Vector3.ZERO
		support = 0.
		for p in cloud:
			var h := Vector2(p.x,p.y).length() if step==GIRDLE else n.dot(p)
			if h>support:
				support = h
				tip = p
		var q := tip/STOCK
		if q.length()<=1.00004: break
		bounds.append(Plane(q.normalized()/STOCK,1.).normalized())
	var depth := RADIUS*support-height(step)
	assert(depth>.01,"An indexed facet would not touch the stock.")
	thickness.append(depth)
	var projected := PackedVector2Array()
	for p in cloud:
		var v := bases[step]*p
		projected.append(Vector2(v.x,v.y)*RADIUS)
	profiles.append(Geometry2D.convex_hull(projected))

func contact_edges(step: int,remaining: float) -> Vector2:
	if step==GIRDLE: return Vector2(-2.,2.)
	var y := height(step)+remaining
	var hull := profiles[step]
	var edges := Vector2(100.,-100.)
	for i in range(1,hull.size()):
		var a := hull[i-1]
		var b := hull[i]
		if y<minf(a.y,b.y) or y>maxf(a.y,b.y) or is_equal_approx(a.y,b.y): continue
		var x := lerpf(a.x,b.x,(y-a.y)/(b.y-a.y))
		edges.x = minf(edges.x,x)
		edges.y = maxf(edges.y,x)
	return edges if edges.x<=edges.y else Vector2.ZERO
