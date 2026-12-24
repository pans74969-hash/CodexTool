extends Node2D

const Piece=preload("res://workshop/workpiece.gd")
const Village=preload("res://workshop/winter_village.gd")
const SIZE:=Vector2i(216,320)
const BUTTON:=Rect2(20,270,176,42)
var stone:=ColorRect.new()
var mat:=ShaderMaterial.new()
var village:=Village.new()
var time:=0.
var motion:=0.
var orbit:=Basis.IDENTITY
var pose:=Basis.IDENTITY
var wait_spin:=0.
var lit:=false
var mix_time:=0.
var warmth:=0.
var pointer:=-2
var start:=Vector2.ZERO
var last:=Vector2.ZERO
var dragging:=false
var paused:=false
var test_mode:=false

func _ready() -> void:
	var win:=get_window()
	win.content_scale_size=SIZE
	win.title="圣诞奇迹 · 亚历山大变石"
	if not test_mode and not OS.has_feature("web") and not OS.has_feature("mobile"):
		var area:=DisplayServer.screen_get_usable_rect(win.current_screen)
		win.size=SIZE*clampi((area.size.y-50)/SIZE.y,1,3)
		win.move_to_center()
	stone.size=Vector2(172,168)
	stone.mouse_filter=Control.MOUSE_FILTER_IGNORE
	mat.shader=preload("res://gallery/gem.gdshader")
	stone.material=mat
	add_child(stone)
	Piece.configure(mat,Piece.ALEXANDRITE)
	mat.set_shader_parameter("scale_px",59.)
	mat.set_shader_parameter("journey",true)
	mat.set_shader_parameter("workshop",true)
	mat.set_shader_parameter("reveal",1.)
	var finish:=PackedFloat32Array()
	finish.resize(Piece.Cuts.MAX_PLANES)
	finish.fill(1.)
	mat.set_shader_parameter("cut_age",finish)
	tick(0.)
	if OS.has_feature("web"):
		await RenderingServer.frame_post_draw
		JavaScriptBridge.eval("window.gemReady && window.gemReady()")

func _notification(what:int) -> void:
	if what in [NOTIFICATION_APPLICATION_FOCUS_OUT,NOTIFICATION_APPLICATION_PAUSED]:
		paused=true
		pointer=-2
		dragging=false
	elif what in [NOTIFICATION_APPLICATION_FOCUS_IN,NOTIFICATION_APPLICATION_RESUMED]:
		paused=false

func _process(dt:float) -> void:
	tick(minf(.05,dt))

func tick(dt:float) -> void:
	if paused: return
	time+=dt
	mix_time=move_toward(mix_time,1. if lit else 0.,dt/2.65)
	warmth=Piece.lamp_response(mix_time)
	wait_spin=maxf(0.,wait_spin-dt)
	if pointer==-2 and wait_spin==0.: motion+=dt
	pose=orbit*Piece.oval_pose(motion)
	mat.set_shader_parameter("view_to_cut",pose.transposed())
	mat.set_shader_parameter("phase",time*1.54)
	mat.set_shader_parameter("lamplight",warmth)
	stone.position=Vector2(22,roundf(20.+2.*sin(motion*1.89)))
	queue_redraw()

func _draw() -> void:
	village.paint(self,time,warmth,lit,pointer!=-2 and BUTTON.has_point(start))

func down(id:int,p:Vector2) -> void:
	if pointer!=-2 or not Rect2(Vector2.ZERO,SIZE).has_point(p): return
	pointer=id
	start=p
	last=p
	dragging=false

func move(id:int,p:Vector2) -> void:
	if pointer!=id or start.y>=208.: return
	if not dragging and p.distance_to(start)<4.: return
	dragging=true
	var shift:=p-last
	last=p
	orbit=(Basis(Vector3.UP,shift.x*.019)*Basis(Vector3.RIGHT,-shift.y*.019)*orbit).orthonormalized()
	wait_spin=1.2

func up(id:int,p:Vector2,canceled:bool) -> void:
	if pointer!=id: return
	if not canceled:
		move(id,p)
		if not dragging and ((BUTTON.has_point(start) and BUTTON.has_point(p)) or start.y<208.):
			lit=not lit
	pointer=-2
	dragging=false

func _input(e:InputEvent) -> void:
	if paused: return
	if e is InputEventScreenTouch:
		if e.pressed and not e.canceled: down(e.index,e.position)
		else: up(e.index,e.position,e.canceled)
	elif e is InputEventScreenDrag: move(e.index,e.position)
	elif e is InputEventMouseButton and e.button_index==MOUSE_BUTTON_LEFT and e.device!=InputEvent.DEVICE_ID_EMULATION:
		if e.pressed: down(-1,e.position)
		else: up(-1,e.position,false)
	elif e is InputEventMouseMotion and e.device!=InputEvent.DEVICE_ID_EMULATION: move(-1,e.position)
	elif e is InputEventKey and e.pressed and not e.echo:
		if e.keycode in [KEY_SPACE,KEY_ENTER]: lit=not lit
		elif e.keycode==KEY_R:
			orbit=Basis.IDENTITY
			wait_spin=0.
			lit=false
