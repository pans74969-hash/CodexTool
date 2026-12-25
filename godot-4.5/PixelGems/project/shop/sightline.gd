extends "res://workshop/grind.gd"

const SeatedView=preload("res://shop/seated_view.gd")
const Cellar=preload("res://shop/cellar.gd")
var cellar:Cellar
var desk_exit:=0.
var entry_look:=0.
const DOWN_SWIPE:=46.
const Cubes=preload("res://shop/perspective_cubes.gd")
const Counter=preload("res://shop/trade_counter.gd")
const Visitor=preload("res://shop/counter_silhouette.gd")
const TableSpecimen=preload("res://shop/table_specimen.gd")
const DRAG_SLOP:=9.
const DRAG_LENGTH:=172.
var sample_ore=load("res://shop/counter_ore.gd").new()
var counter_item:TableSpecimen
var show_sample:=true
var cubes_enabled:=false
var show_visitor:=true
var visitor:=Visitor.new()
var still_preview:=false
var look:=0.
var goal:=0.
var auto_start:=0.
var auto_time:=0.
var auto_duration:=0.
var settling:=false
var aiming:=false
var anchor_y:=0.
var anchor_view:=0.
var active_id:=-2
var pager_layer:=Node2D.new()
var resting_counter:=Node2D.new()
var pieces:Array[TableSpecimen]=[]
var finished_view:=false
var focus_item:=-1
var focus_time:=0.
var focus_goal:=0.
var focus_start:=0.
var focus_progress:=1.
const FOCUS_DURATION:=.42
var feet:=PackedVector3Array()
var camera_model:=SeatedView.new(true)
var surface:=TableBrush.new()

# Project the picker's own sand strokes and oval shadows. Both edges
# of a scanline have the same depth because the head only pitches.
class TableBrush extends Bench:
	var lens:SeatedView
	func box(x:int,y:int,w:int,h:int,tone:Color) -> void:
		var a:=lens.on_desk(Vector2(x,y)).round()
		if a.y>=SeatedView.CENTER.y*2.:return
		var b:=lens.on_desk(Vector2(x+w,y+h)).round()
		if b.y>a.y and b.x>a.x:canvas.draw_rect(Rect2(a,b-a),tone)

	func hull(points:PackedVector2Array,tone:Color) -> void:
		var outline:=PackedVector2Array()
		for p in points:outline.append(lens.on_desk(p))
		canvas.draw_colored_polygon(outline,tone)


func _ready() -> void:
	christmas_entry=true
	super()
	if stage!=Stage.CHOOSE:
		tray.resume_floor()
		stage=Stage.CHOOSE
		refresh()
	add_child(sample_ore)
	counter_item=TableSpecimen.new(sample_ore,sample_ore.KIND,sample_ore.FOOT,Tray.YAW[sample_ore.KIND])
	add_child(pager_layer)
	pager_layer.draw.connect(draw_fading_pager)
	pager_layer.hide()
	surface.lens=camera_model
	tray.add_child(resting_counter)
	tray.move_child(resting_counter,0)
	resting_counter.draw.connect(draw_counter_at_rest)
	sync_table()
	get_window().title="宝石工坊 · 高柜原石"
	var args:=OS.get_cmdline_user_args()
	if args.has("--cellar"):get_window().title="宝石工坊 · 台面与地下室"
	if args.has("--cubes"):
		visitor.elapsed=Visitor.WALK_TIME
		set_cubes(true)
		set_look(.44)
		goal=look
	if args.has("--still"):
		sound.silent=true
		still_preview=true
		visitor.elapsed=Visitor.WALK_TIME
		var folder:=args[args.find("--still")+1]
		set_cubes(true)
		for tilt in [0.,.32,.44,.55,.8,.94,1.]:
			set_look(tilt)
			goal=look
			for frame in 3:await RenderingServer.frame_post_draw
			var frame_image:=get_viewport().get_texture().get_image()
			frame_image.resize(SIZE.x*3,SIZE.y*3,Image.INTERPOLATE_NEAREST)
			frame_image.save_png(folder+"/cube"+str(roundi(tilt*100))+".png")
		print("CUBE FEET ",feet," / ",sample_ore.FOOT)
		set_cubes(false)
		set_look(0.)
		var original:=tray.batch_index
		for page_id in 2:
			if page_id:
				var next:=tray.adjacent_page(tray.batch_index,1)
				pointer_down(-1,Vector2(164,130))
				pointer_up(-1,Vector2(39,139))
				assert(tray.batch_index==next)
			var prefix:=folder+("/more" if page_id else "/")
			for step in [0.,.04,.18,.38,.44,.55,.8,1.,.38,0.]:
				set_look(step)
				goal=step
				for frame in 3:await RenderingServer.frame_post_draw
				var shot:=get_viewport().get_texture().get_image()
				shot.resize(SIZE.x*3,SIZE.y*3,Image.INTERPOLATE_NEAREST)
				if shot.save_png(prefix+str(roundi(step*100))+".png")!=OK:push_error("Cannot write preview")
			check_motion()
		set_look(1.)
		goal=1.
		visitor.elapsed=0.
		assert(not visitor.advance(.1,.5))
		for frame in 121:
			visitor.advance(1./60.,1.)
			queue_redraw()
			if frame in [0,19,39,59,79,99,120]:
				for draw_frame in 2:await RenderingServer.frame_post_draw
				var arrival:=get_viewport().get_texture().get_image()
				arrival.resize(SIZE.x*3,SIZE.y*3,Image.INTERPOLATE_NEAREST)
				arrival.save_png(folder+"/walk"+str(frame)+".png")
		assert(visitor.elapsed==Visitor.WALK_TIME)
		assert(not visitor.advance(.1,1.))
		set_look(0.)
		print("WALK PASS")
		if tray.batch_index!=original:
			tray.turn_page(-1)
			assert(tray.batch_index==original)
		var test_point:=tray.rocks[0].center
		pointer_down(-1,test_point)
		pointer_up(-1,test_point)
		assert(tray.picked==0)
		print("LOOK PASS")
		await get_tree().create_timer(.15).timeout
		get_tree().quit()

func check_motion() -> void:
	var positions:=PackedVector2Array()
	for rock in tray.rocks:positions.append(rock.position)
	var start:=tray.rocks[0].center
	pointer_down(-1,start)
	tray.update_rocks()
	sync_table()
	assert(tray.rocks[0].position==positions[0])
	pointer_move(-1,start-Vector2(0,DRAG_SLOP+.01))
	assert(look<.001)
	var drift:=0.
	var last_edge:=camera_model.project(SeatedView.TRADE_BACK).y
	assert(camera_model.project(SeatedView.TRADE_LIP).y<0.)
	assert(sample_ore.FOOT.y==SeatedView.TRADE_RISE)
	for foot in feet:assert(foot.z<SeatedView.TRADE_FRONT)
	for tick_id in range(1,101):
		set_look(tick_id*.01)
		var edge:=camera_model.project(SeatedView.TRADE_BACK).y
		var lip:=camera_model.project(SeatedView.TRADE_LIP).y
		var base:=camera_model.project(SeatedView.TRADE_BASE).y
		var sample:=camera_model.project(sample_ore.FOOT).y
		assert(edge<sample and sample<lip and lip<base)
		assert(base<camera_model.project(feet[0]).y)
		for point in [SeatedView.TRADE_BACK,SeatedView.TRADE_LIP,SeatedView.TRADE_BASE]:
			var left:=camera_model.project(point+Vector3.LEFT*60.)
			var right:=camera_model.project(point+Vector3.RIGHT*60.)
			assert(left.x<0. and right.x>SIZE.x and left.y==right.y)
		assert(edge>last_edge)
		last_edge=edge
		assert(is_equal_approx(camera_model.eye.distance_to(camera_model.neck),SeatedView.NECK_TO_EYE.length()))
		for i in tray.rocks.size():
			var rock:=tray.rocks[i]
			if not rock.visible:continue
			var piece:=pieces[i]
			var point:Vector3=rock.stone.node.transform*(piece.yaw.inverse()*piece.base)
			var scale_px:=SeatedView.CENTER.y/tan(deg_to_rad(rock.camera.fov)*.5)
			var contact:=SeatedView.CENTER+Vector2(point.x,-point.y)*scale_px/(rock.camera.position.z-point.z)
			var error:=(contact-camera_model.project(feet[i])).abs()
			drift=maxf(drift,maxf(error.x,error.y))
	assert(drift<.01)
	assert(is_equal_approx(atan2(-camera_model.forward.y,camera_model.forward.z),SeatedView.CONVERSATION_GAZE))
	assert(last_edge>0. and last_edge<SIZE.y)
	assert(is_equal_approx(camera_model.eye.y,camera_model.upright_height))
	print("Tracking ",feet.size()," rocks: max contact error per axis ",drift," px; edge ",last_edge)
	pointer_up(-1,start-Vector2(0,200))
	assert(look==1. and picking())
	pointer_down(-1,Vector2(108,27))
	pointer_up(-1,Vector2(108,241))
	assert(look==0. and picking())
	for target in [1.,0.]:
		aim_at(target)
		for frame in 60:
			if look==target:break
			var previous:=absf(target-look)
			advance_tilt(1./60.)
			assert(absf(target-look)<previous)
		assert(look==target)
	for i in tray.rocks.size():assert(tray.rocks[i].position==positions[i])

func picking() -> bool:
	return stage==Stage.CHOOSE and tray!=null and tray.ready_for_ore()

func _process(dt:float) -> void:
	if cellar:return
	super(dt)
	sync_table()
	if focus_progress<1. and not suspended and picking():
		focus_progress=minf(1.,focus_progress+dt/FOCUS_DURATION)
		focus_time=lerpf(focus_start,focus_goal,smoothstep(0.,1.,focus_progress))
		if focus_time==0.:focus_item=-1
		set_look(look)
	if not aiming and look!=goal and not suspended:
		advance_tilt(dt)
	if not still_preview and not suspended and show_visitor and picking():
		if visitor.advance(dt,look) and look>0.:queue_redraw()
	if finished_view and station:station.idle=0.

func aim_at(target:float,released:=false) -> void:
	auto_start=look
	goal=target
	settling=released
	auto_time=0.
	auto_duration=.10+.76*absf(goal-look)

func advance_tilt(dt:float) -> void:
	auto_time+=dt
	if auto_time>=auto_duration:
		set_look(goal)
		return
	var t:=auto_time/auto_duration
	# Ease out a gesture already in motion. A key starts from rest.
	var progress:=1.-(1.-t)*(1.-t) if settling else smoothstep(0.,1.,t)
	set_look(lerpf(auto_start,goal,progress))

func set_cubes(enabled:bool) -> void:
	cubes_enabled=enabled
	get_window().title="宝石工坊 · 高柜方块" if enabled else "宝石工坊 · 高柜原石"
	front.visible=not enabled
	tray.modulate.a=0. if enabled else 1.
	if enabled:clear_focus()
	set_look(look)

func open_cellar() -> void:
	if cellar or active_id!=-2 or not picking() or cubes_enabled:return
	entry_look=look
	cellar=Cellar.new()
	cellar.embedded=true
	cellar.z_index=100
	cellar.counter_frame.connect(frame_counter)
	cellar.leave.connect(func():
		cellar.queue_free()
		cellar=null
		set_look(entry_look)
	)
	add_child(cellar)
	cellar.direction=1.

func frame_counter(u:float) -> void:
	var move:=smoothstep(.0,1.,u)
	set_look(entry_look*(1.-smoothstep(0.,.74,u)),move)
	var rim:=camera_model.project(Vector3(0,0,SeatedView.NEAR_EDGE))
	cellar.rim_y=roundi(rim.y)

func _input(e:InputEvent) -> void:
	if cellar:return
	if not picking() or suspended:
		if look>0.:reset_view()
		super(e)
		return
	if e is InputEventMouseButton and e.pressed and active_id==-2 and look==0. and not cubes_enabled:
		if e.button_index in [MOUSE_BUTTON_RIGHT,MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
			if e.button_index==MOUSE_BUTTON_WHEEL_DOWN or (e.button_index==MOUSE_BUTTON_RIGHT and focus_goal>0.):
				focus_on(-1)
			elif focus_item<0:
				focus_on(tray.hit(e.position))
			return
	if e is InputEventKey and e.pressed and not e.echo:
		if e.keycode==KEY_J and not cubes_enabled and active_id==-2:
			finished_view=not finished_view
			set_look(look)
			return
		if e.keycode==KEY_ESCAPE and focus_item>=0:
			focus_on(-1)
			return
		if e.keycode==KEY_D and not cubes_enabled:
			get_viewport().set_input_as_handled()
			open_cellar()
			return
		if e.keycode==KEY_B:
			if active_id==-2:set_cubes(not cubes_enabled)
			return
		if e.keycode==KEY_S:
			show_sample=not show_sample
			set_look(look)
			return
		if e.keycode==KEY_V:
			cancel_pointer()
			aiming=false
			active_id=-2
			show_visitor=true
			visitor.elapsed=0.
			aim_at(1.)
			queue_redraw()
			return
		if e.keycode==KEY_C:
			show_visitor=not show_visitor
			queue_redraw()
			return
		if e.keycode in [KEY_UP,KEY_DOWN,KEY_SPACE]:
			cancel_pointer()
			aiming=false
			active_id=-2
			aim_at(1. if e.keycode==KEY_UP or (e.keycode==KEY_SPACE and look<.5) else 0.)
			return
	if (look>0. or aiming or cubes_enabled or focus_item>=0) and not (e is InputEventMouseButton or e is InputEventScreenTouch or e is InputEventMouseMotion or e is InputEventScreenDrag):return
	super(e)

func pointer_down(id:int,p:Vector2) -> void:
	if picking():
		if active_id!=-2:return
		active_id=id
		anchor_view=look
		anchor_y=p.y
		goal=look
		aiming=look>0. or cubes_enabled or focus_item>=0
		if aiming:return
	super(id,p)
	# The tray normally raises a pressed stone 3 px before the gesture is
	# known. In this view the tap is resolved on release instead.
	if picking() and tray.pressed>=0:tray.pressed=-1

func pointer_move(id:int,p:Vector2) -> void:
	if id==active_id and picking():
		var up:=anchor_y-p.y
		if not aiming and up>DRAG_SLOP and up>absf(p.x-pressed_at.x)*1.25:
			cancel_pointer()
			anchor_y-=DRAG_SLOP
			up-=DRAG_SLOP
			aiming=true
		if aiming:
			set_look(clampf(anchor_view+up/DRAG_LENGTH,0.,1.))
			goal=look
			return
	super(id,p)

func pointer_up(id:int,p:Vector2,canceled:bool=false) -> void:
	if active_id==id:
		if not canceled:pointer_move(id,p)
		active_id=-2
		var delta:=p-pressed_at
		if not canceled and not aiming and picking() and anchor_view==0. and pointer==id and delta.y>maxf(DOWN_SWIPE,absf(delta.x)*1.4):
			cancel_pointer()
			open_cellar()
			return
		if aiming:
			aiming=false
			if focus_item>=0 and not canceled and absf(anchor_y-p.y)<DRAG_SLOP:focus_on(-1)
			if cubes_enabled and not canceled:goal=look
			else:aim_at(anchor_view if canceled else roundf(look),true)
			return
	if finished_view and picking() and not canceled and pointer==id and not dragging and tray.hit(p)>=0 and tray.page_direction(p)==0:
		cancel_pointer()
		focus_on(tray.hit(p))
		return
	super(id,p,canceled)
	sync_table()

func set_hidden(value:bool) -> void:
	super(value)
	if value:
		active_id=-2
		aiming=false
		aim_at(roundf(look),true)

func clear_focus() -> void:
	focus_item=-1
	focus_goal=0.
	focus_time=0.
	focus_progress=1.

func focus_on(index:int) -> void:
	if index<0 and focus_item<0:return
	if index>=0:focus_item=index
	focus_start=focus_time
	focus_goal=1. if index>=0 else 0.
	focus_progress=0.

func clear_table() -> void:
	for piece in pieces:piece.dispose()
	pieces.clear()
	feet.clear()
	clear_focus()

func arrange() -> void:
	clear_table()
	camera_model.tilt(0.)
	# Locations measured on the lower table. The last odd sample is centred.
	var rows:=ceili(tray.rocks.size()*.5)
	for i in tray.rocks.size():
		var single:=i==tray.rocks.size()-1 and i%2==0
		var x:=0. if single else (-6.45 if i%2==0 else 6.45)
		var z:float=[[],[19.],[24.6,12.],[28.,17.75,8.5]][rows][i/2]
		var foot:=Vector3(x,0,z)
		var piece:=TableSpecimen.new(tray.rocks[i],tray.choices[i],foot,Tray.YAW[tray.choices[i]])
		piece.register(camera_model)
		pieces.append(piece)
		feet.append(foot)
	tray.queue_redraw()
	pager_layer.queue_redraw()

func sync_table() -> void:
	# Reusing a page's TextureRects swaps the underlying meshes.
	if stage!=Stage.CHOOSE or tray.rocks.is_empty():
		if not pieces.is_empty():
			clear_table()
			finished_view=false
			reset_view()
		return
	if pieces.size()!=tray.rocks.size() or pieces[0].mesh!=tray.rocks[0].stone:
		arrange()
		set_look(look)
	if not picking():
		if finished_view or look>0.:
			finished_view=false
			reset_view()
		# Keep the workshop's fade and pickup timing, including case open/close.
		for i in pieces.size():
			var piece:=pieces[i]
			if not piece.rock.visible:continue
			var turn:=smoothstep(0.,Tray.PICK_TIME,tray.elapsed) if tray.picked==i else 0.
			piece.render(camera_model,false,turn)
		resting_counter.hide()
	elif not pieces[0].rock.position.is_zero_approx() or (finished_view and pieces[0].rock.visible):
		set_look(look)
	elif look==0. and not cubes_enabled and focus_item<0 and not finished_view:
		resting_counter.show()

func draw_fading_pager() -> void:
	if tray.adjacent_page(tray.batch_index,1)==tray.batch_index:return
	tray.ui.canvas=pager_layer
	tray.draw_pager(tray.batch_index,tray.ore_pages.size(),true)
	tray.ui.canvas=tray

func reset_view() -> void:
	goal=0.
	clear_focus()
	set_look(0.)

func at_rest() -> bool:
	return look==0. and desk_exit==0. and not cubes_enabled and not finished_view and focus_time==0.

func inspect_item(close:float) -> void:
	camera_model.inspect(feet[focus_item]+Vector3.UP*2.,close)

func set_look(amount:float,depart:=0.) -> void:
	desk_exit=depart
	look=amount
	camera_model.tilt(look)
	var close:=focus_time*(1.-smoothstep(0.,.52,maxf(look,depart)))
	if close>0.:inspect_item(close)
	elif look>=.52 or depart>=.52:
		clear_focus()
	if depart>0.:camera_model.step_back(depart)
	var rest:=at_rest()
	resting_counter.visible=rest and picking()
	var fade:=1.-smoothstep(0.,.09,maxf(maxf(look,depart),close))
	pager_layer.visible=not rest and not cubes_enabled and fade>0.
	pager_layer.modulate.a=fade
	front.modulate.a=fade
	tray.self_modulate.a=1. if rest else 0.
	tray.jewel_case.modulate.a=fade
	if show_sample and not cubes_enabled and look>0.:
		counter_item.render(camera_model,finished_view)
	else:
		sample_ore.hide()
		if counter_item.jewel:counter_item.jewel.hide()
	if not cubes_enabled:
		for piece in pieces:piece.render(camera_model,finished_view)
	queue_redraw()

# In the unmodified picker, sand is drawn on the tray and stones are
# its children. Paint the riser between them even with the head fully down.
func draw_counter_at_rest() -> void:
	Counter.draw(resting_counter,camera_model,roundi(camera_model.project(SeatedView.TRADE_BACK).y))

func _draw() -> void:
	if at_rest():
		super()
		return
	draw_rect(Rect2(Vector2.ZERO,Vector2(SIZE)),Art.PAPER)
	var edge:=roundi(camera_model.project(SeatedView.TRADE_BACK).y)
	if edge>0:draw_room(mini(edge,SIZE.y))
	var brush:=tray.ui
	var show_ground:=not cubes_enabled and camera_model.on_desk(Vector2(108,0)).y<=SIZE.y
	if show_ground:
		surface.canvas=self
		tray.ui=surface
		tray.ground(1.)
		tray.ui=brush
	if edge<SIZE.y:Counter.draw(self,camera_model,edge)
	if cubes_enabled:
		var anchors:=feet.duplicate()
		if show_sample:anchors.insert(0,sample_ore.FOOT)
		Cubes.draw(self,camera_model,anchors)
		return
	if show_sample:counter_item.draw_footprint(self,camera_model,finished_view)
	if not show_ground:return
	brush.canvas=self
	for piece in pieces:
		piece.draw_footprint(self,camera_model,finished_view)
		if piece.rock.visible and front.modulate.a>0.:
			var label:Vector2=piece.rock.label.get_center()
			draw_set_transform((camera_model.on_desk(label)-label).round())
			piece.rock.caption(brush,piece.kind,front.modulate.a)
			draw_set_transform(Vector2.ZERO)
	brush.canvas=tray

func draw_room(edge:int) -> void:
	var base:=camera_model.project(SeatedView.ROOM_CORNER)
	var higher:=camera_model.project(SeatedView.ROOM_CORNER+Vector3.UP*60.)
	var top_x:=base.x-base.y*(higher.x-base.x)/(higher.y-base.y)
	var w:=float(SIZE.x)
	var bottom:=roundf(base.y)
	draw_rect(Rect2(0,0,w,edge),Color("dedbd6"))
	draw_rect(Rect2(w*.5,0,w*.5,edge),Color("d4d2cf"))
	if bottom>0:
		draw_colored_polygon(PackedVector2Array([Vector2(w-top_x,0),Vector2(top_x,0),
			Vector2(base.x,bottom),Vector2(w-base.x,bottom)]),Color("e6e2dc"))
	if bottom<edge:
		var side:=camera_model.project(SeatedView.ROOM_CORNER-Vector3.BACK*100.)
		var x:=base.x+(edge-base.y)*(side.x-base.x)/(side.y-base.y)
		draw_colored_polygon(PackedVector2Array([Vector2(w-base.x,bottom),Vector2(base.x,bottom),
			Vector2(x,edge),Vector2(w-x,edge)]),Color("d9d4cc"))
	if show_visitor:
		visitor.draw(self,camera_model)
		if edge<SIZE.y:draw_rect(Rect2(0,edge,w,SIZE.y-edge),Art.PAPER)
