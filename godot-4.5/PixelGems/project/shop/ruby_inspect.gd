extends Node2D

const Samples=preload("res://shop/ruby_samples.gd")
const SIZE:=Vector2i(216,320)
const CENTER:=Vector2(108,151)
const PAPER:=Color("ece9e3")
const INK:=Color("302b38")
const DIM:=Color("645e68")
const RED:=Color("88283c")
const FACE:=Rect2(154,0,62,52)
const LAMP:=Rect2(22,248,172,54)
# Each inclusion is in the same local coordinate system as the polish planes.
# W is the in-plane growth angle, not a screen rotation.
const SPECK:=Vector4(-.54,-.31,.19,.48)
const MIST:=Vector4(-.12,.52,-.24,-.36)
const FEATHER:=Vector4(.56,-.10,-.01,-1.14)
const ZONE:=Vector4(.03,-.46,-.09,.25)
var pose:=Basis.IDENTITY
var at_rest:=Basis(Vector3.BACK,-.19)*Basis(Vector3.RIGHT,.24)*Basis(Vector3.UP,-.22)
var gem:=ColorRect.new()
var glass:ShaderMaterial
var hull:=PackedVector3Array()
var radius:=0.
var px:=1.
var font:=SystemFont.new()
var lamp_on:=false
var light:=0.
var finger:=-2
var first:=Vector2.ZERO
var prev:=Vector2.ZERO
var moved:=false
var returning:=false
var idle:=true
var time:=0.

func _ready() -> void:
	var win:=get_window()
	win.title="宝石工坊 · 红宝石观料"
	win.content_scale_size=SIZE
	if not OS.has_feature("web") and not OS.has_feature("mobile") and DisplayServer.get_name()!="headless":
		var area:=DisplayServer.screen_get_usable_rect(win.current_screen)
		win.size=SIZE*clampi((area.size.y-48)/SIZE.y,1,3)
		win.move_to_center()
	font.font_names=PackedStringArray(["Microsoft YaHei","Noto Sans CJK SC","PingFang SC"])
	font.font_weight=600
	glass=Samples.material(1,Samples.shader_variant(true))
	# A polished, uneven hexagonal blank with a broad viewing window.
	# No heart cleft, pavilion point or final jewellery outline yet.
	var cut:=Samples.Cuts.new()
	for i in 12:
		var a:=float(i)*TAU/12.+.12+.038*sin(7.7*i)
		var d:=Vector2.from_angle(a)
		var n:=Vector2(d.x*.92,d.y*1.08)
		var r:=.98+.061*sin(5.1*i)+.05*cos(1.89*i)
		cut.plane(n,.08*sin(float(i)),r)
		cut.plane(n,1.02+.15*cos(3.13*i),r+.21+.045*cos(3.5*i))
		cut.plane(n,-.92+.14*sin(3.8*i),r+.16+.05*sin(2.8*i))
		if i%2==0:cut.plane(n,-2.1,r+.69+.035*cos(float(i)))
	cut.plane(Vector2(.025,-.05),1.,.51)
	cut.plane(Vector2(-.06,.027),-1.,.59)
	var bounds:Array[Plane]=[]
	for p in cut.faces:bounds.append(Plane(Vector3(p.x,p.y,p.z),p.w))
	hull=Geometry3D.compute_convex_mesh_points(bounds)
	for v in hull:radius=maxf(radius,v.length())
	px=78./radius
	glass.set_shader_parameter("count",cut.faces.size())
	cut.faces.resize(Samples.Cuts.MAX_PLANES)
	glass.set_shader_parameter("planes",cut.faces)
	glass.set_shader_parameter("kind",7) # generic convex facet path, ruby palette and IOR
	glass.set_shader_parameter("scale_px",px)
	glass.set_shader_parameter("site",SPECK)
	glass.set_shader_parameter("mist_site",MIST)
	glass.set_shader_parameter("feather_site",FEATHER)
	glass.set_shader_parameter("colour_site",ZONE)
	glass.set_shader_parameter("veil",Vector4(.76,.94,.63,.48))
	gem.material=glass
	gem.size=Vector2(172,168)
	gem.position=CENTER-gem.size*.5
	gem.mouse_filter=Control.MOUSE_FILTER_IGNORE
	add_child(gem)
	pose=at_rest
	refresh()

func refresh() -> void:
	glass.set_shader_parameter("view_to_cut",pose.transposed())
	glass.set_shader_parameter("transmitted",light)
	queue_redraw()

func _process(dt:float) -> void:
	var target:=1. if lamp_on else 0.
	if light!=target:
		light=move_toward(light,target,dt*4.3)
		refresh()
	if finger!=-2:return
	if returning:
		pose=pose.slerp(at_rest,minf(1.,dt*13.)).orthonormalized()
		if pose.get_rotation_quaternion().angle_to(at_rest.get_rotation_quaternion())<.004:
			pose=at_rest
			returning=false
		refresh()
	elif idle:
		time+=dt
		pose=Basis(Vector3.UP,.27*sin(time*.82))*Basis(Vector3.RIGHT,.09*sin(time*1.16))*at_rest
		refresh()

func text(s:String,x:int,y:int,w:int,px_size:int,c:Color,align:=HORIZONTAL_ALIGNMENT_CENTER) -> void:
	draw_string(font,Vector2(x,y),s,align,w,px_size,c)

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO,Vector2(SIZE)),PAPER)
	text("红宝石",13,23,100,15,INK,HORIZONTAL_ALIGNMENT_LEFT)
	text("Al₂O₃",13,39,100,11,Color("455675"),HORIZONTAL_ALIGNMENT_LEFT)
	text("回正",153,23,50,12,DIM,HORIZONTAL_ALIGNMENT_RIGHT)
	# Project the actual silhouette to keep the shadow tight after a flip.
	var points:=PackedVector2Array()
	for p in hull:
		var v:=pose*p
		points.append(Vector2(v.x,v.y)*px)
	var outline:=Geometry2D.convex_hull(points)
	for j in 3:
		var poly:=PackedVector2Array()
		for v in outline:poly.append((CENTER+v*(1.-.035*j)+Vector2(8.,13.-2.*j)).round())
		draw_colored_polygon(poly,Color(.28,.20,.30,.085*(1.-.53*light)))
	var active:=1 if lamp_on else 0
	for i in 2:
		var x:=32+76*i
		var c:=RED if i==active else DIM
		text("自然光" if i==0 else "透光看",x,278,76,13,c)
		if i==active:draw_rect(Rect2(x+24,285,28,2),c)
	draw_rect(Rect2(108,267,1,12),Color("cbc4bd"))
	text("拖动翻面",0,310,216,10,DIM)

func down(id:int,p:Vector2) -> void:
	if finger!=-2:return
	first=p
	prev=p
	moved=false
	finger=id
	idle=false
	returning=false

func move(id:int,p:Vector2) -> void:
	if finger!=id:return
	if not moved and first.distance_to(p)<3.:return
	moved=true
	var delta:=p-prev
	prev=p
	if FACE.has_point(first) or LAMP.has_point(first):return
	pose=(Basis(Vector3.UP,delta.x*.021)*Basis(Vector3.LEFT,delta.y*.021)*pose).orthonormalized()
	refresh()

func up(id:int,p:Vector2,cancel:=false) -> void:
	if finger!=id:return
	if not cancel:move(id,p)
	finger=-2
	if cancel or moved:return
	if FACE.has_point(first):returning=true
	elif LAMP.has_point(first):lamp_on=first.x>=108.
	elif first.distance_to(CENTER)<87.:lamp_on=not lamp_on

func _notification(what:int) -> void:
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT:finger=-2

func _input(e:InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:down(e.index,e.position)
		else:up(e.index,e.position,e.canceled)
	elif e is InputEventScreenDrag:move(e.index,e.position)
	elif e is InputEventMouseButton and e.device!=InputEvent.DEVICE_ID_EMULATION:
		if e.button_index==MOUSE_BUTTON_LEFT:
			if e.pressed:down(-1,e.position)
			else:up(-1,e.position)
	elif e is InputEventMouseMotion and e.device!=InputEvent.DEVICE_ID_EMULATION:move(-1,e.position)
	elif e is InputEventKey and e.pressed and not e.echo:
		idle=false
		if e.keycode==KEY_R:returning=true
		if e.keycode==KEY_SPACE:lamp_on=not lamp_on
