extends Node2D

const Room=preload("res://shop/interior.gd")
const Piece=preload("res://workshop/workpiece.gd")
const Crystal=preload("res://gallery/gem.gdshader")
const SIZE:=Vector2i(216,192)
var camera:=Camera3D.new()
var edges:=ShaderMaterial.new()
var stones:Array[ColorRect]=[]
var viewport3d:=SubViewport.new()
var held:=false
var turn:=0.
var time:=0.
var preview:=false

func _ready() -> void:
	var args:=OS.get_cmdline_user_args()
	preview=args.has("--still")
	var window:=get_window()
	window.content_scale_size=SIZE
	if not preview:
		window.title="宝石工坊 · 白天的店铺"
		window.size=SIZE*clampi(floori(DisplayServer.screen_get_usable_rect().size.y/215.),2,5)
		window.move_to_center()
	viewport3d.size=SIZE
	viewport3d.own_world_3d=true
	viewport3d.render_target_update_mode=SubViewport.UPDATE_ONCE
	add_child(viewport3d)
	var world:=MeshInstance3D.new()
	world.name="JewelleryShop"
	world.mesh=Room.new().model()
	var shading:=ShaderMaterial.new()
	shading.shader=preload("res://shop/daylight.gdshader")
	world.material_override=shading
	viewport3d.add_child(world)
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	camera.size=float(SIZE.y)
	camera.near=.1
	camera.far=500.
	viewport3d.add_child(camera)
	var outline:=MeshInstance3D.new()
	var quad:=QuadMesh.new()
	quad.size=Vector2(2,2)
	outline.mesh=quad
	outline.extra_cull_margin=512.
	edges.shader=preload("res://shop/ink.gdshader")
	outline.material_override=edges
	viewport3d.add_child(outline)
	var plate:=Sprite2D.new()
	plate.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	plate.centered=false
	plate.texture=viewport3d.get_texture()
	add_child(plate)
	for kind in [0,4,1]:
		var gem:=ColorRect.new()
		var mat:=ShaderMaterial.new()
		mat.shader=Crystal
		Piece.configure(mat,kind)
		mat.set_shader_parameter("workshop",true)
		mat.set_shader_parameter("scale_px",7.1 if kind==4 else 6.25)
		var finish:=PackedFloat32Array()
		finish.resize(57)
		finish.fill(1.)
		mat.set_shader_parameter("facet_gloss",finish)
		gem.material=mat
		gem.size=Vector2(172,152)
		gem.mouse_filter=Control.MOUSE_FILTER_IGNORE
		add_child(gem)
		stones.append(gem)
	set_camera(0.)
	refresh_gems()
	if preview:
		var folder:=args[args.find("--still")+1]
		await capture(folder+"/day.png")
		set_camera(-.20)
		refresh_gems()
		await capture(folder+"/angle.png")
		get_tree().quit()

func set_camera(angle:float) -> void:
	turn=angle
	edges.set_shader_parameter("floor_axis",Vector2(cos(turn),sin(turn)))
	var center:=Vector3(45.,27.,45.)*Room.GRID
	var ray:=Vector3(1,sqrt(2./3.),1).normalized().rotated(Vector3.UP,turn)
	camera.look_at_from_position(center+ray*300.,center)
	viewport3d.render_target_update_mode=SubViewport.UPDATE_ONCE
	for i in stones.size():
		var location:=Vector3(35+i*16,24. if i==0 else 25.,60)*Room.GRID+Room.COUNTER_SHIFT*Room.GRID
		stones[i].position=camera.unproject_position(location).round()-Vector2(86,68)

func refresh_gems() -> void:
	for i in stones.size():
		var m:=stones[i].material as ShaderMaterial
		var phase:=time*.8+i*1.76
		var view:=Basis(Vector3.RIGHT,.49)*Basis(Vector3.UP,turn+sin(phase)*.28)*Basis(Vector3.BACK,-.13)
		m.set_shader_parameter("view_to_cut",view)
		m.set_shader_parameter("phase",phase)

func _process(dt:float) -> void:
	if preview: return
	time+=dt
	if not held and turn!=0.: set_camera(move_toward(turn,0.,dt*.55))
	refresh_gems()

func _input(e:InputEvent) -> void:
	if preview:return
	if e is InputEventMouseButton and e.button_index==MOUSE_BUTTON_LEFT: held=e.pressed
	if e is InputEventMouseMotion and held:
		set_camera(clampf(turn-e.relative.x*.006,-.25,.25))

func capture(path:String) -> void:
	for i in 4: await RenderingServer.frame_post_draw
	var frame:=get_viewport().get_texture().get_image()
	print("Viewport: ",frame.get_size()," ",path)
	frame.resize(SIZE.x*5,SIZE.y*5,Image.INTERPOLATE_NEAREST)
	if frame.save_png(path)!=OK: push_error("Cannot write "+path)
