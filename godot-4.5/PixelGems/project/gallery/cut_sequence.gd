extends RefCounted

# Each face keeps its optical ID throughout the cut. All times are absolute
# so stepping back, dragging, and replaying yield the same geometry and chips.
const SECONDS := 12.0
const END_CUT := 7.65
const POLISH_START := 7.9
const POLISH_END := 8.95
const STOCK := [
	Vector3(1.34,1.26,1.17), Vector3(1.19,1.46,1.16),
	Vector3(1.14,1.48,1.13), Vector3(1.26,1.28,1.22)
]

var target: PackedVector4Array
var work: PackedVector4Array
var start := PackedFloat32Array()
var duration := PackedFloat32Array()
var support := PackedFloat32Array()
var age := PackedFloat32Array()
var count: int
var kind: int
var radius: float
var mat: ShaderMaterial
var sparks: Node2D
var crumbs: Array[Rect2] = []
var pigment: Color

func _init(material: ShaderMaterial, index: int, stone: Dictionary, particles: Node2D) -> void:
	mat = material
	kind = index
	radius = stone.size
	pigment = Color(stone.ramp[5])
	sparks = particles
	sparks.draw.connect(draw_chips)
	target = mat.get_shader_parameter("planes")
	count = mat.get_shader_parameter("count")
	work = target.duplicate()
	for data in [start, duration, support, age]:
		data.resize(target.size())
	start.fill(-1.)
	var axes: Vector3 = STOCK[kind]
	mat.set_shader_parameter("stock",axes)
	for i in count:
		var f := target[i]
		# Support of the uncut ellipsoid in this plane's normal direction.
		support[i] = (Vector3(f.x,f.y,f.z)*axes).length()+.025
	match kind:
		0,2: shape_fancy()
		1: shape_emerald()
		3: shape_round()
	for i in count:
		assert(start[i]>=0. and start[i]+duration[i]<=END_CUT+.001)

func cut(id: int, t: float, seconds: float) -> void:
	assert(id>=0 and id<count and start[id]<0.)
	start[id] = t
	duration[id] = seconds

func sweep(ids: Array, begin: float, end: float, seconds: float) -> void:
	for j in ids.size():
		cut(ids[j],lerpf(begin,end,j/float(maxi(1,ids.size()-1))),seconds)

# The fancy outlines have six planes per segment, then the table, culet
# and (only for ruby) two pairs of planes framing the cleft.
func shape_fancy() -> void:
	var heart := kind==0
	var segments := 13 if heart else 12
	var first := 3 if heart else 0
	var opposite := segments-2-first if heart else segments-1
	cut(6*first+2,.82,.40)
	cut(6*opposite+2,1.36,.36)
	var back := []
	var belt := []
	var crown := []
	var corners := []
	for j in segments:
		# Cut alternating sides from the tip toward the shoulders.
		var i := (5-j/2 if j%2==0 else 6+j/2) if j<12 else 12
		back.append(i*6+3)
		back.append(i*6+4)
		belt.append(i*6)
		if i!=first and i!=opposite:
			crown.append(i*6+2)
		crown.append(i*6+1)
		corners.append(i*6+5)
	sweep(back,2.05,3.51,.20)
	cut(segments*6+1,3.48,.18)
	sweep(belt,3.71,4.94,.19)
	if heart:
		# Cut both sides together, opening the notch down the middle.
		for i in 4:
			cut(segments*6+2+i,5.11,.45)
	sweep(crown,5.56 if heart else 5.09,6.44,.15)
	sweep(corners,6.51,7.10,.13)
	cut(segments*6,7.23,.42)

func shape_emerald() -> void:
	# Eight edges, each with a belt, three crown steps and four back steps.
	var edge_order := [0,4,2,6,1,5,3,7]
	cut(2,.82,.40)
	cut(34,1.36,.36)
	for tier in 4:
		var ids := []
		for edge in edge_order:
			ids.append(edge*8+4+tier)
		sweep(ids,2.04+.37*tier,2.38+.37*tier,.18)
	var belt := []
	for edge in edge_order:
		belt.append(edge*8)
	sweep(belt,3.70,4.91,.24)
	for tier in 3:
		var ids := []
		for edge in edge_order:
			var id: int = edge*8+1+tier
			if start[id]<0.: ids.append(id)
		sweep(ids,5.1+.72*tier,5.69+.72*tier,.18)
	cut(64,7.23,.42)

func shape_round() -> void:
	# Pairs of radial sectors have seven planes, followed by eight stars.
	var back := []
	var belt := []
	var crown := []
	var stars := []
	cut(1,.82,.40)
	cut(29,1.36,.36)
	for i in 8:
		var base := i*7
		back.append(base+2)
		back.append(base+6)
		belt.append(base)
		belt.append(base+3)
		if start[base+1]<0.: crown.append(base+1)
		crown.append(base+4)
		crown.append(base+5)
		stars.append(56+i)
	sweep(back,2.04,3.5,.19)
	cut(65,3.51,.13)
	sweep(belt,3.67,4.91,.18)
	sweep(crown,5.04,6.42,.17)
	sweep(stars,6.48,7.07,.18)
	cut(64,7.23,.42)

func pose(t: float, display: Basis) -> Basis:
	var pitch := .28+.07*sin(t*2.8)+PI*(smoothstep(1.65,2.48,t)+smoothstep(3.41,4.65,t))
	var yaw := -.23*cos(t*2.36)
	var roll := .10*sin(2.7*t)+.68*sin(PI*smoothstep(3.55,6.2,t))
	var working := Basis(Vector3.BACK,roll)*Basis(Vector3.RIGHT,pitch)*Basis(Vector3.UP,yaw)
	return working.slerp(display,smoothstep(7.6,POLISH_END,t))

func update(t: float, basis: Basis, phase: float) -> void:
	crumbs.clear()
	if t<0. or t>=END_CUT:
		mat.set_shader_parameter("planes",target)
		mat.set_shader_parameter("scale_px",radius)
		mat.set_shader_parameter("shadow_scale",1.)
	else:
		var size := radius*lerpf(.76,1.,smoothstep(3.55,6.7,t))
		mat.set_shader_parameter("scale_px",size)
		var side_view := 1.-absf(basis.z.z)
		var shrink := (.24*side_view+.09*smoothstep(1.,4.,t))*(1.-smoothstep(6.6,7.6,t))
		mat.set_shader_parameter("shadow_scale",1.-shrink)
		for i in count:
			var f := target[i]
			var u := (t-start[i])/duration[i]
			var offset := lerpf(support[i],f.w,1.-pow(1.-clampf(u,0.,1.),2.))
			work[i] = Vector4(f.x,f.y,f.z,offset)
			age[i] = u
			var since := t-start[i]-duration[i]*.42
			if since>=0. and since<.42:
				emit_chips(i,since,size,phase)
		mat.set_shader_parameter("planes",work)
		mat.set_shader_parameter("cut_age",age)
	mat.set_shader_parameter("carving",t>=0. and t<END_CUT)
	mat.set_shader_parameter("polish",1. if t<0. else smoothstep(POLISH_START,POLISH_END,t))
	sparks.queue_redraw()

func emit_chips(id: int, elapsed: float, size: float, phase: float) -> void:
	if duration[id]<.2 and id%3!=0: return
	var f := target[id]
	# A loose shard travels independently of the stone after it is cut.
	var release := start[id]+duration[id]*.42
	var basis := pose(release,Basis.IDENTITY)
	var n := basis*Vector3(f.x,f.y,f.z)
	if n.z<-.35 or absf(f.z)>.999: return
	var dir := Vector2(n.x,n.y).normalized()
	var center := Vector2(86.,68.+2.1*sin((phase-elapsed*TAU/6.)*2.+.3))
	var amount := 6 if duration[id]>.28 else 2
	var base := size*.95
	if release<1.8:
		base = size*(basis.transposed()*Vector3(dir.x,dir.y,0.)*STOCK[kind]).length()*.98
	if kind==0 and id>=count-4:
		dir = Vector2(-.25 if f.x>0 else .25,-1.).normalized()
		base = size*.65
	for k in amount:
		var u := elapsed/(.28+.06*(k%3))
		if u>=1.: continue
		var a := dir.rotated(sin(id*9.1+k*4.7)*.49)
		var p := center + a*(base+u*(19.+k*3.))
		p.y += 37.*u*u-22.*u
		if p.x<4. or p.x>167. or p.y<4. or p.y>128.: continue
		var w := 1+floori((1.-u)*(3+k%3))
		crumbs.append(Rect2(p.floor(),Vector2(w,maxi(1,w-1))))

func draw_chips() -> void:
	for rect in crumbs:
		sparks.draw_rect(rect,pigment.darkened(.29))
		if rect.size.x>1:
			sparks.draw_rect(Rect2(rect.position,Vector2(rect.size.x-1,rect.size.y)),pigment)
			sparks.draw_rect(Rect2(rect.position-Vector2(0,1),Vector2(rect.size.x-1,1)),Color.WHITE)

