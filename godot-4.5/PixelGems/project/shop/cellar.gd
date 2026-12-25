extends Node2D

const Model=preload("res://shop/cellar_model.gd")
const Walker=preload("res://shop/cellar_walker.gd")
const SIZE:=Vector2i(216,320)
const LIGHT=preload("res://shop/cellar_light.gdshader")
const INK=preload("res://shop/cellar_ink.gdshader")
const GRID=Model.GRID
var world:=SubViewport.new()
var camera:=Camera3D.new()
var walker:=Walker.new()
var materials:Array[ShaderMaterial]=[]
var shop:=Node3D.new()
var underground:=Node3D.new()
var landing_wall:MeshInstance3D
var bolt:MeshInstance3D
var plaque:MeshInstance3D
var shutter:MeshInstance3D
var cabinet:MeshInstance3D
var edge:=ShaderMaterial.new()
var cursor:=0.
var direction:=0.
var testing:=false
var embedded:=false
var plate:=Sprite2D.new()
const RIM_DEPTH:=34
var rim_y:=SIZE.y
signal counter_frame(progress:float)
signal leave

# The counter scene still draws its actual stones above this line.
# The lip travels with the near edge of the desk, then its shadow crosses
# the cut to the back room. No screen grab, rescaling or room overview.
func _draw() -> void:
	if not embedded or cursor<=0. or cursor>=Walker.CUT:return
	var u:=cursor/Walker.CUT
	var full:=Rect2(Vector2.ZERO,Vector2(SIZE))
	draw_rect(full,Color("291830",.55*smoothstep(.16,1.,u)))
	if rim_y>=SIZE.y:return
	draw_rect(Rect2(0,rim_y,SIZE.x,RIM_DEPTH),Color("432432"))
	for band in [[0,1,"e2bd87"],[1,3,"885139"],[4,1,"512c32"],[5,1,"bd7947"],
			[6,3,"632f2a"],[9,13,"4f2930"],[22,2,"653234"],[24,1,"995033"],
			[25,3,"38212c"],[28,3,"241626"],[31,3,"160f1c"]]:
		draw_rect(Rect2(0,rim_y+band[0],SIZE.x,band[1]),Color(band[2]))

func piece(parent:Node,model:ArrayMesh,zone:int,at:=Vector3.ZERO) -> MeshInstance3D:
	var node:=MeshInstance3D.new()
	node.mesh=model
	node.position=at*GRID
	node.material_override=materials[zone]
	parent.add_child(node)
	return node

func _ready() -> void:
	var args:=OS.get_cmdline_user_args()
	testing=not embedded and args.has("--still")
	var window:=get_window()
	if not embedded:window.content_scale_size=SIZE
	if not testing and not embedded:
		window.title="宝石工坊 · 地下室"
		window.size=SIZE*clampi(floori(DisplayServer.screen_get_usable_rect().size.y/344.),2,4)
		window.move_to_center()
	world.size=SIZE
	world.own_world_3d=true
	add_child(world)
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	camera.near=.1
	camera.far=500.
	world.add_child(camera)
	camera.current=true
	for i in 6:
		var mat:=ShaderMaterial.new()
		mat.shader=LIGHT
		mat.set_shader_parameter("zone",i)
		materials.append(mat)
	world.add_child(shop)
	piece(shop,Model.new().upstairs(),0)
	piece(shop,Model.new().partition(),4,Vector3(0,0,23))
	piece(shop,Model.new().inner_door(),4,Vector3(14,0,86))
	piece(shop,Model.new().flap(),0,Vector3(Model.GATE,17,128))
	bolt=piece(shop,Model.new().latch(),0,Vector3(110,17,213))
	plaque=piece(shop,Model.new().plaque(),0,Vector3(99,43,212))
	shutter=piece(shop,Model.new().shutter(),0,Vector3(8,49,210))
	cabinet=piece(world,Model.new().sliding_unit(),0)
	# The cellar is viewed from the other side of the house. Both landings
	# still coincide in world space, with one continuous walking route.
	world.add_child(underground)
	underground.position=Model.MIRROR*GRID
	underground.rotation.y=PI
	piece(underground,Model.new().cellar(),1)
	piece(underground,Model.new().stairs(),2)
	landing_wall=piece(world,Model.new().recess(),5)
	world.add_child(walker)
	walker.build(materials[3])
	var outline:=MeshInstance3D.new()
	var quad:=QuadMesh.new()
	quad.size=Vector2(2,2)
	outline.mesh=quad
	outline.extra_cull_margin=512.
	edge.shader=INK
	outline.material_override=edge
	world.add_child(outline)
	plate.centered=false
	plate.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	plate.texture=world.get_texture()
	add_child(plate)
	render_pose()
	if testing:
		var folder:=args[args.find("--still")+1]
		print("WALK LENGTH ",walker.duration)
		print(walker.landing_time," ",walker.foot_time)
		for percent in [0,6,9,11,14,18,23,26,29,31,34,36,38,40,42,44,46,48,50,52,54,57,60,64,67,70,74,79,85,90,95,100,156,200]:
			direction=-1. if percent>100 else 1.
			cursor=walker.duration*minf(percent/100.,2.-percent/100.)
			render_pose()
			for i in 3:await RenderingServer.frame_post_draw
			var shot:=get_viewport().get_texture().get_image()
			shot.resize(SIZE.x*3,SIZE.y*3,Image.INTERPOLATE_NEAREST)
			assert(shot.save_png(folder+"/"+str(percent)+".png")==OK)
			print("POSE ",percent," ",walker.root_at)
		print("CELLAR PASS")
		get_tree().quit()

func render_pose() -> void:
	var t:=cursor
	if embedded:
		# Reveal only the rows below the moving edge. The source rectangles
		# stay pixel aligned in both directions and never scale the view.
		var line:=0
		if t<Walker.CUT:
			counter_frame.emit(t/Walker.CUT)
			line=clampi(rim_y+RIM_DEPTH,0,SIZE.y)
			t=Walker.CUT
		queue_redraw()
		plate.visible=line<SIZE.y
		plate.region_enabled=line>0
		plate.position.y=line
		plate.region_rect=Rect2(0,line,SIZE.x,SIZE.y-line)
		if not plate.visible and cursor>0.:return
	walker.pose_at(t,direction<0.)
	var pos:=walker.root_at
	var night:=smoothstep(.03,Walker.CUT,t)
	var shop_shot:=t<Walker.CUT
	var top:=walker.landing_time
	var floor_time:=walker.foot_time
	var depth:=clampf(-pos.y/Model.DROP,0.,1.)
	var arrive:=smoothstep(floor_time-.21,walker.duration,t)
	var sweep:=smoothstep(Walker.OPEN-.06,floor_time-.10,t)
	var slide:=smoothstep(Walker.CUT+.12,Walker.OPEN,t)-smoothstep(top,top+.48,t)
	cabinet.position=Vector3(Model.DRAWER_X-23.*smoothstep(.14,1.,slide),0,Model.DRAWER_Z+2.+6.5*smoothstep(0.,.14,slide))*GRID
	plaque.rotation.y=PI*night
	shutter.scale.y=maxf(.01,night)
	shutter.position.y=(13.+36.*shutter.scale.y)*GRID.y
	bolt.position.x=(110.+4.*night)*GRID.x
	shop.visible=t<top+.91
	underground.visible=not shop_shot
	landing_wall.visible=not shop_shot
	var aim:Vector3
	var zoom:float
	var yaw:float
	var pitch:float
	if shop_shot:
		# Lead the glance toward the back door before the foreground wipe.
		var push:=pow(t/Walker.CUT,2.)
		aim=Vector3(61,24,128).lerp(Vector3(36,26,91),push)
		zoom=.94+.46*push
		yaw=PI*.25+.18*push
		pitch=atan(1.095/sqrt(2.))-.12*push
	else:
		# The pivot follows the landing, then runs ahead of the actor down
		# the stairwell. The azimuth continues through the floor change.
		var reveal:=smoothstep(Walker.CUT,top,t)
		var drop:=smoothstep(top-.18,floor_time+.19,t)
		var target:=Vector3(106,14,11).lerp(Vector3(35,-66,13),drop)
		aim=Vector3(103,20,31).lerp(target,reveal)
		if embedded:aim.y+=12.*(1.-smoothstep(.10,Walker.CUT+.13,cursor))
		aim=aim.lerp(Vector3(30,-57,54),arrive)
		yaw=deg_to_rad(26.+22.*reveal+171.*sweep+6.*arrive)
		pitch=deg_to_rad(25.-10.*reveal+23.*smoothstep(top-.18,top+.78,t)-8.*arrive)
		zoom=2.55-.36*reveal-.88*smoothstep(top-.22,floor_time-.25,t)+.41*arrive
	var ray:=Vector3(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch))
	var center:=aim*GRID
	camera.size=float(SIZE.y)/zoom
	camera.look_at_from_position(center+ray*296.,center)
	var section:=smoothstep(top-.03,top+.91,t)
	for mat in materials:
		mat.set_shader_parameter("night",night)
		mat.set_shader_parameter("depth",depth)
		mat.set_shader_parameter("light_up",smoothstep(floor_time-.36,walker.bench_time,t))
		mat.set_shader_parameter("section",section)
		mat.set_shader_parameter("reveal",smoothstep(Walker.OPEN-.24,top+.41,t))
	materials[4].set_shader_parameter("cut",0. if shop_shot else 1.)
	edge.set_shader_parameter("slope",ray.y)
	edge.set_shader_parameter("azimuth",Vector2(cos(yaw),sin(yaw)))
	edge.set_shader_parameter("night",night)
	edge.set_shader_parameter("wipe",1. if embedded else clampf((t-Walker.CUT)/.16,-1.,1.))
	edge.set_shader_parameter("shade",smoothstep(.1,.44,t)*(1.-.76*arrive))
	edge.set_shader_parameter("half_span",Vector2(60.5,42.5 if not shop_shot else 95.))
	edge.set_shader_parameter("scale_px",zoom)
	var base:=Vector3(60.5,-12,117) if shop_shot else Vector3(60.5,-Model.DROP-13,42.5)
	edge.set_shader_parameter("base",camera.unproject_position(base*GRID))
	world.render_target_update_mode=SubViewport.UPDATE_ONCE

func _process(dt:float) -> void:
	if testing or direction==0.:return
	cursor=clampf(cursor+direction*minf(.05,dt),0.,walker.duration)
	render_pose()
	if cursor==0. or cursor==walker.duration:
		direction=0.
		if embedded and cursor==0.:leave.emit()

func _input(event:InputEvent) -> void:
	if testing:return
	if embedded and event is InputEventKey and event.pressed and not event.echo and event.keycode in [KEY_D,KEY_ESCAPE]:
		get_viewport().set_input_as_handled()
		if event.keycode==KEY_ESCAPE:
			leave.emit()
		else:
			if direction==0. or cursor<Walker.CUT:direction=-1.
		return
	if direction!=0.:return
	var tap:bool=event is InputEventScreenTouch and event.pressed
	tap=tap or (event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT and event.pressed)
	if event is InputEventKey and event.pressed and not event.echo:
		tap=event.keycode in [KEY_SPACE,KEY_ENTER] or (event.keycode==KEY_DOWN and cursor==0.) or (event.keycode==KEY_UP and cursor>0.)
	if tap:
		direction=1. if cursor==0. else -1.
		get_viewport().set_input_as_handled()
