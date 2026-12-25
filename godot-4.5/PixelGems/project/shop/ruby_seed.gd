extends ColorRect

const Lens=preload("res://shop/seated_view.gd")
const Cuts=preload("res://gallery/cuts.gd")
const OPTICS=preload("res://gallery/gem.gdshader")
const Trial=preload("res://shop/ruby_trial.gd")
# The reference prism (.207 cm apothem, .27 cm tall) encloses
# .0354101 cm^3. For this demo set 1 cm^3 of ruby to 20 carats.
const REFERENCE:=Vector2(.207,.27)
const REFERENCE_CT:=.70820229
const DOSES:=Trial.MAX_DOSES
const FOOT:=Vector3(0,0,17.8)
const CENTER_HEIGHT:=.18
const CENTER:=FOOT+Vector3.UP*CENTER_HEIGHT
const TURN:=-.24
const CORNERS:=[.94,1.04,.97,1.02,.94,1.03]
const ORDER:=[.17,.05,.27,.11,.0,.21]
const RUBY=Cuts.GEMS[0]
var paint:=ShaderMaterial.new()
var skin:=ShaderMaterial.new()
var planes:=PackedVector4Array()
var vertices:=PackedVector3Array()
var height:=0.
var shade:=PackedVector3Array()
var patch:=PackedVector3Array()
var tip:=Vector3.ZERO
var gleam:=Vector3.ZERO
var maturity:=-1.

func _ready() -> void:
	size=Vector2(172,168)
	mouse_filter=Control.MOUSE_FILTER_IGNORE
	paint.shader=OPTICS
	material=paint
	var surface:=ColorRect.new()
	surface.mouse_filter=Control.MOUSE_FILTER_IGNORE
	surface.size=size
	skin.shader=preload("res://shop/ruby_skin.gdshader")
	skin.set_shader_parameter("center_height",CENTER_HEIGHT)
	surface.material=skin
	add_child(surface)
	# The gallery's shape 0 has a heart cleft. Use generic convex optics
	# with the very same red body, fire and refractive index.
	paint.set_shader_parameter("kind",6)
	paint.set_shader_parameter("ior",RUBY.ior)
	var fire:=PackedColorArray()
	for c in RUBY.glow:fire.append(Color(c))
	paint.set_shader_parameter("fire",fire)
	paint.set_shader_parameter("workshop",true)
	paint.set_shader_parameter("journey",true)
	var polish:=PackedFloat32Array()
	polish.resize(Cuts.MAX_PLANES)
	polish.fill(1.)
	paint.set_shader_parameter("cut_age",polish)
	form(0,0.)

func face(normal:Vector3,d:float) -> void:
	var n:=normal.normalized()
	planes.append(Vector4(n.x,n.y,n.z,d/normal.length()))

# Only mass accumulates. With the shape held constant, doubling mass
# increases the linear dimensions by the cube root of two.
static func dimensions(step:int) -> Vector2:
	return REFERENCE*pow(Trial.weight(step)/100./REFERENCE_CT,1./3.)

func form(step:int,u:float) -> void:
	if maturity==step+u:return
	maturity=step+u
	var old:=dimensions(step)
	var next:=dimensions(step+1)
	# The liquid first wets the cap. Each family of parallel planes
	# advances at its own rate. No plane ever retreats into the seed.
	var lift:=smoothstep(.0 if step%2 else .18,.92,u)
	height=lerpf(old.y,next.y,lift)
	planes.clear()
	face(Vector3.FORWARD,0.)
	face(Vector3(.045,-.055,1.),height)
	for i in 6:
		var a:=i*TAU/6.+TURN
		var n:=Vector3(cos(a),sin(a),0)
		var t:=smoothstep(ORDER[(i+step)%6],.86+.14*float(i%2),u)
		var r:float=lerpf(old.x,next.x,t)*CORNERS[i]
		face(n,r)
		# Terminations alternate in pitch. Narrow secondary faces
		# open between the broad hexagonal faces as the crystal grows.
		var slope:=1.03 if i%2 else 1.45
		face(n+Vector3.BACK*slope,r*.69+height*slope)
		face(n-Vector3.BACK*.73,r*.81)
		var b:=a+PI/6.
		face(Vector3(cos(b),sin(b),.36),r*1.06+height*.29)
	var bounds:Array[Plane]=[]
	for f in planes:bounds.append(Plane(Vector3(f.x,f.y,f.z),f.w))
	vertices=Geometry3D.compute_convex_mesh_points(bounds)
	var cast:=PackedVector2Array()
	var contact:=PackedVector2Array()
	var best:=-INF
	for v in vertices:
		var xy:=Vector2(v.x,-v.y)
		cast.append(xy+Vector2(.49,-.31)*v.z)
		if v.z<.012:contact.append(xy)
		var score:=v.z-.38*v.x-.11*v.y
		if score>best:
			best=score
			gleam=FOOT+Vector3(v.x,v.z,-v.y)
	shade=onto_desk(cast)
	patch=onto_desk(contact)
	tip=FOOT+Vector3.UP*height
	var facets:=planes.duplicate()
	for i in facets.size():facets[i].w-=CENTER_HEIGHT*facets[i].z
	facets.resize(Cuts.MAX_PLANES)
	paint.set_shader_parameter("count",planes.size())
	paint.set_shader_parameter("planes",facets)
	facets.resize(planes.size())
	skin.set_shader_parameter("planes",facets)
	skin.set_shader_parameter("height",height)
	skin.set_shader_parameter("growth",u)
	skin.set_shader_parameter("radius",lerpf(old.x,next.x,u))

func onto_desk(points:PackedVector2Array) -> PackedVector3Array:
	var result:=PackedVector3Array()
	for p in Geometry2D.convex_hull(points):result.append(FOOT+Vector3(p.x,0,p.y))
	return result

func project(lens:Lens,pulse:float) -> void:
	var point:=lens.project(CENTER)
	position=point.round()-size*.5
	var depth:=(CENTER-lens.eye).dot(lens.forward)
	visible=depth>0. and point.y<397.
	if not visible:return
	var pitch:=atan2(-lens.forward.y,lens.forward.z)
	for shader in [paint,skin]:
		shader.set_shader_parameter("view_to_cut",Basis(Vector3.RIGHT,pitch-PI*.5))
		shader.set_shader_parameter("scale_px",lens.focal/depth)
		shader.set_shader_parameter("inverse_focal",1./lens.focal)
	skin.set_shader_parameter("wet",pulse*pulse)
	var palette:=PackedColorArray()
	for hex in RUBY.ramp:
		var c:=Color(hex)
		palette.append(c.lerp(Color("ffded1"),pulse*.36))
	paint.set_shader_parameter("ramp",palette)

func shadow(canvas:CanvasItem,lens:Lens,pulse:float) -> void:
	if not visible:return
	for region in [shade,patch]:
		var polygon:=PackedVector2Array()
		for v in region:polygon.append(lens.project(v))
		canvas.draw_colored_polygon(polygon,Color("51495e",.38) if region==shade else Color("342537",.67))
	# A small pool of transmitted red light on the far lip of the shadow.
	var caustic:=PackedVector2Array()
	for p in patch:
		var v:Vector3=FOOT+(p-FOOT)*.68+Vector3(.51,0,-.21)*height
		caustic.append(lens.project(v))
	canvas.draw_colored_polygon(caustic,Color("ff6e79",.4+pulse*.42))
