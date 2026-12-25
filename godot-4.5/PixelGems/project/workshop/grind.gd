extends Node2D

const Piece = preload("res://workshop/workpiece.gd")
const Buff = preload("res://workshop/polisher.gd")
const Art = preload("res://gallery/gem_art.gd")
const Bench = preload("res://workshop/bench.gd")
const MachineSound = preload("res://workshop/machine_sound.gd")
var haptics:=preload("res://workshop/haptics.gd").new()
const Rock = preload("res://specimen/kimberlite.gdshader")
const SIZE := Vector2i(216,320)
const START := 90.
const LAP := 171
const RESET := Rect2(168,0,48,35)
const CHOICES := [3,0,1,2,4]
const Mason = preload("res://workshop/masonry.gd")
const TARGETS := [.59,.35,.73,.49,.29,.66]
const INK := Color("27253b")
const BLUE := Color("354971")
const DIM := Color("64677c")
const JADE := Color("117b62")
const ROSE := Color("b93854")
const Saw = preload("res://workshop/saw.gd")
const Grinder = preload("res://workshop/grinder.gd")
const AMBER := Color("9d571d")

enum Stage { MINE, STRIKE, LIFT, FREE, AIM, CUT, ROUGH, POLISH, DONE, CHOOSE }
@export var christmas_entry:=false
const Station=preload("res://workshop/side_station.gd")
const Tray=preload("res://workshop/ore_tray.gd")
var tray:Tray
var station:Station
const Wave=preload("res://workshop/facet_wave.gd")
const SPEEDS:=[1,2,3,5]
var grind_speed:=2
# Negative until the first ordinary pass. Once dismissed, stay quiet across ores.
var speed_hint_time:=-1.
var unlimited:=false
var unlock_pending:=false
var unlock_age:=1.
var infinity_phase:=0.
var flash_polish:=false
var wave:Wave
var phrase_bag:Array[int]=[]
var last_phrase:=-1
var free_size:=0.
var exhibit_size:=59.
var stage := Stage.MINE
var preview := false
var standalone := false
var piece: Piece
var buff: Buff
var sound := MachineSound.new()
var ui := Bench.new()
var tools := Mason.new()
var seam:=preload("res://workshop/seam.gd").new()
var fall := preload("res://workshop/rockfall.gd").new()
var pointer := -2
var pressed_at := Vector2.ZERO
var last_point := Vector2.ZERO
var pressed_stage := Stage.MINE
var dragging := false
var orbit := Basis.IDENTITY
var pause_spin := 0.
var align_from := Basis.IDENTITY
var align_time := 0.
var host := ColorRect.new()
var rock := ShaderMaterial.new()
var chips: Array[Dictionary] = []
var rng := RandomNumberGenerator.new()
var step := 0
var taps := 0
var kind := 3
var enclosed:=false
var age := 0.
var clock := 0.
var dial := 0.
var cursor := 0.
var error := 0.
var hits: Array[int] = []
var grinder: Grinder
var saw: Saw
var offcuts: Array[ColorRect]=[]
var previous := Basis.IDENTITY
var orientation := Basis.IDENTITY
# Only the active page owns input and UI. The stone and its modifiers stay alive.
var page: Node2D
var page_name := ""
var num_blows := 1
var cut_sections := 1
var hold_time := 0.
var suspended := false
var press_cursor := 0.
var web_event: JavaScriptObject
var test_mode := false
var first_drawn:=false
var tried_music:=false
var warm_index:=0
const WARM_CUES:=[MachineSound.Cue.GRIND,MachineSound.Cue.POLISH]
const Lode=preload("res://workshop/ruby_lode.gd")
var ruby:Lode
@onready var mat: ShaderMaterial = $Stone.material
@onready var front: Node2D = $Front

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	preview = args.has("--polish")
	standalone = args.has("--bare") or get_tree().has_meta("take_diamond")
	if get_tree().has_meta("take_diamond"): get_tree().remove_meta("take_diamond")
	var win := get_window()
	win.content_scale_size = SIZE
	win.title = "像素宝石工坊"
	if not test_mode and not OS.has_feature("mobile") and not OS.has_feature("web"):
		var area := DisplayServer.screen_get_usable_rect(win.current_screen)
		win.size = SIZE * clampi((area.size.y-50)/SIZE.y,1,3)
		win.move_to_center()
	$Stone.size = Vector2(172,168)
	$Stone.material = mat.duplicate()
	mat = $Stone.material
	host.size = Vector2(216,178)
	host.position.y = 31.
	host.material = rock
	rock.shader = Rock
	rock.set_shader_parameter("mining",true)
	host.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(host)
	move_child(host,front.get_index())
	for i in 5:
		var offcut:=ColorRect.new()
		offcut.size=$Stone.size
		offcut.mouse_filter=Control.MOUSE_FILTER_IGNORE
		offcut.hide()
		add_child(offcut)
		move_child(offcut,front.get_index())
		offcuts.append(offcut)
	front.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	front.draw.connect(draw_front)
	add_child(sound)
	if not test_mode: haptics.restore()
	sound.feedback_triggered.connect(_impact)
	sound.beat_reached.connect(haptics.note)
	RenderingServer.frame_post_draw.connect(_first_draw,CONNECT_ONE_SHOT)
	var start_page:="feed" if args.has("--feed") else "detail"
	if OS.has_feature("web"):
		var browser:=JavaScriptBridge.get_interface("window")
		web_event=JavaScriptBridge.create_callback(_web_message)
		browser.gemAction=web_event
		start_page="detail" if browser.gemStart=="detail" else "feed"
	show_page("detail" if christmas_entry else start_page)
	if christmas_entry:
		start_alexandrite()
		if not tray.archive.entries.is_empty():
			tray.resume_floor()
			stage=Stage.CHOOSE
			refresh()
	elif page_name=="detail" and (args.has("--ruby") or (OS.has_feature("web") and JavaScriptBridge.eval("location.hash==='#ruby'"))):
		start_ruby()
	elif page_name=="feed" and not standalone and not preview: mystery()
	else: reset(0)
	if OS.has_feature("web"):
		await RenderingServer.frame_post_draw
		if page_name=="feed":
			taps=clampi(int(JavaScriptBridge.eval("window.openHits || 0")),0,2)*2
			if taps>0:
				seam.start_wall(taps)
				announce(kind)
			if taps==4:
				stage=Stage.LIFT
				age=0.
		JavaScriptBridge.eval("window.gemReady && window.gemReady()")

func _web_message(args: Array) -> void:
	if args.is_empty(): return
	match str(args[0]):
		"feed","detail": show_page(str(args[0]))
		"ruby": start_ruby()
		"pause": set_hidden(true)
		"play": set_hidden(false)
		"speed": cycle_speed()
		"infinite": toggle_infinite()
		"vibration": toggle_vibration()
		"mute","sound": AudioServer.set_bus_mute(0,args[0]=="mute")

func show_page(name: String) -> void:
	if name==page_name or name not in ["feed","detail"]: return
	cancel_pointer()
	if page:
		front.remove_child(page)
		page.queue_free()
	if stage==Stage.AIM:
		previous=orientation
		orbit=Basis.IDENTITY
		saw=null
		age=0.
	page_name=name
	page=load("res://workshop/"+name+".tscn").instantiate()
	front.add_child(page)
	page.setup(self)
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.gemPage && window.gemPage('"+name+"')")
	else:
		get_window().title="宝石工坊 · "+("推荐流" if name=="feed" else "详情页")+"   Tab 切换"
	if ruby and name=="feed": mystery()
	elif piece!=null: refresh()

func mystery() -> void:
	# Reopening the mystery slot draws a different stone. Restart keeps it.
	var options:=CHOICES.duplicate()
	if piece!=null: options.erase(kind)
	reset(options.pick_random(),true)

func start_ruby() -> void:
	show_page("detail")
	reset(0,true,true)

func start_alexandrite() -> void:
	show_page("detail")
	reset(Piece.ALEXANDRITE,true,true)
	if not OS.has_feature("web"): get_window().title="宝石工坊"

func replay() -> void:
	if ruby: reset(kind,true,true,station!=null)
	else: reset(kind,enclosed)

func next_stone() -> void:
	if page_name=="feed" and not enclosed:
		mystery()
	else:
		reset(CHOICES[(CHOICES.find(kind)+1)%CHOICES.size()])

func announce(gem: int) -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.onMineral && window.onMineral(%d)" % gem)

func create_lode() -> Lode:
	return Lode.new(self)

func reset(gem: int,covered:bool=false,split_rock:bool=false,guided:bool=false) -> void:
	if speed_hint_time>=0.: speed_hint_time=Station.HINT_LENGTH
	if tray and tray.visible:
		tray.close()
	if ruby:
		ruby.dispose()
		ruby=null
	kind=gem
	enclosed=covered and not standalone and not preview
	mat.set_shader_parameter("lamplight",0.)
	station=Station.new() if guided or kind==Piece.ALEXANDRITE else null
	sound.set_workshop(station!=null)
	if not split_rock:
		seam.setup(kind,enclosed)
		rock.set_shader_parameter("profiles",seam.profiles)
	announce(-1 if enclosed else kind)
	piece = Piece.new(mat,gem,Piece.STATION_STEPS if station else Piece.STEPS)
	if station:
		station.fit_stock(piece.hull)
		free_size=Wave.fit(piece.hull)
	wave=null
	buff = null
	step = 0
	num_blows=1
	cut_sections=1
	taps = 0
	age = 0.
	clock = 0.
	dial = 0.
	cursor = 0.
	grinder = null
	saw=null
	for cap in offcuts: cap.hide()
	sound.chisel.stop()
	sound.slash.stop()
	error = 0.
	hits.clear()
	chips.clear()
	cancel_pointer()
	fall.clear()
	sound.tumble.stop()
	sound.fracture.stop()
	orbit=Basis.IDENTITY
	align_from=Basis.IDENTITY
	align_time=0.
	pause_spin=0.
	rock.set_shader_parameter("host_kind",kind)
	rock.set_shader_parameter("enclosed",enclosed)
	fall.palette=Piece.colors(Piece.ROCKS[kind])
	rock.set_shader_parameter("land",fall.palette)
	var stock := piece.raw.duplicate()
	rock.set_shader_parameter("count",stock.size())
	stock.resize(96)
	rock.set_shader_parameter("planes",stock)
	rock.set_shader_parameter("size_px",69.)
	rock.set_shader_parameter("scale_px",33.)
	stage = Stage.FREE if standalone else Stage.MINE
	if split_rock: ruby=create_lode()
	if station and not tray:
		tray=Tray.new()
		add_child(tray)
		move_child(tray,front.get_index())
		tray.setup(self)
		tray.feedback_requested.connect(sound.feedback)
		tray.hide()
	if preview:
		piece.finished_preview()
		enter_rough()
	refresh()

func case_available() -> bool:
	return station!=null and stage==Stage.MINE and ruby and ruby.taps==0 and not tray.archive.entries.is_empty()

func collect_gem() -> void:
	tray.open(self)
	unlock_pending=tray.archive.entries.size()==1
	station.idle=0.
	stage=Stage.CHOOSE
	age=0.
	cancel_pointer()

func enter_rough() -> void:
	if not station or preview: previous=piece.presentation(0.)
	stage = Stage.ROUGH
	age = 0.
	if station:
		station.fit_stock(piece.hull,true)
		if not unlimited: free_size=Wave.fit(piece.hull)
		buff=Buff.new(piece,Station.TRAVEL*piece.display_size()/station.finish_scale,false,Station.LAP)
	else:
		buff=Buff.new(piece,LAP-START,not preview)
	buff.begin(previous)

func half_zone() -> float:
	return .127-.009*step

# Scoring and drawing use the same inclusive pixel range.
func target_zone() -> Vector2i:
	var mid: float=TARGETS[step]
	return Vector2i(roundi(172.*(mid-half_zone())),roundi(172.*(mid+half_zone())))

func deviation(value: float) -> float:
	var zone:=target_zone()
	var point:=roundf(172.*value)
	if point<zone.x: return (point-zone.x)/zone.x
	if point>zone.y: return (point-zone.y)/(172.-zone.y)
	return 0.

func speed_visible() -> bool:
	return at_wheel() or infinite_visible()

func speed_hint_visible() -> bool:
	return stage==Stage.CUT and speed_hint_time>=0. and speed_hint_time<Station.HINT_LENGTH

func cycle_speed() -> void:
	if suspended or not speed_visible(): return
	speed_hint_time=Station.HINT_LENGTH
	if unlimited:
		toggle_infinite()
		return
	grind_speed=SPEEDS[(SPEEDS.find(grind_speed)+1)%SPEEDS.size()]
	sound.feedback(MachineSound.Feedback.TOGGLE, .94+.04*grind_speed)
	front.queue_redraw()

func next_phrase() -> int:
	if phrase_bag.is_empty():
		for i in Wave.VIEWS: phrase_bag.append(i)
		phrase_bag.shuffle()
		if phrase_bag.back()==last_phrase:
			phrase_bag.push_front(phrase_bag.pop_back())
	last_phrase=phrase_bag.pop_back()
	return last_phrase

func infinite_visible() -> bool:
	return station!=null and tray!=null and tray.archive.entries.size()>=1 and not unlock_pending and (stage!=Stage.CHOOSE or tray.ready_for_ore())

func toggle_infinite() -> void:
	if suspended or not infinite_visible(): return
	speed_hint_time=Station.HINT_LENGTH
	unlimited=not unlimited
	sound.feedback(MachineSound.Feedback.TOGGLE,1.22 if unlimited else .88)
	station.idle=0.
	if unlimited and stage!=Stage.CUT: free_size=Wave.fit(piece.hull)
	refresh()

# A global toggle affects the next action without changing a running pass.
func free_action() -> bool:
	if stage==Stage.CUT: return wave!=null
	if stage==Stage.POLISH: return flash_polish
	return unlimited

func picker_top() -> Vector2:
	return Vector2(0,-tray.extra) if stage==Stage.CHOOSE and tray and tray.ready_for_ore() else Vector2.ZERO

func infinite_rect() -> Rect2:
	var rect:=Station.ORE_SWITCH if stage==Stage.CHOOSE else Station.INFINITE_HIT
	rect.position+=picker_top()
	return rect

func speed_rect() -> Rect2:
	var rect:=Station.speed_rect(stage==Stage.CHOOSE)
	rect.position+=picker_top()
	return rect

func vibration_visible() -> bool:
	return station!=null and (stage!=Stage.CHOOSE or tray.ready_for_ore())

func vibration_rect() -> Rect2:
	var rect:=infinite_rect()
	if infinite_visible(): rect.position.x+=78.
	return rect

func vibration_hit(pos:Vector2) -> bool:
	return vibration_visible() and not page.web_label and vibration_rect().has_point(pos)

func toggle_vibration() -> void:
	if suspended or not vibration_visible(): return
	haptics.set_enabled(not haptics.enabled,not test_mode)
	front.queue_redraw()

func speed_hit(pos:Vector2) -> bool:
	if not station or page.web_label: return false
	if vibration_hit(pos): return true
	return (infinite_visible() and infinite_rect().has_point(pos)) or (speed_visible() and speed_rect().has_point(pos))

func act(pos: Vector2=Vector2(-1,-1)) -> void:
	if vibration_hit(pos):
		toggle_vibration()
		return
	if speed_hit(pos):
		if infinite_rect().has_point(pos): toggle_infinite()
		else: cycle_speed()
		return
	if station and stage==Stage.DONE and not tray.rocks.is_empty() and Tray.PREVIEW_HIT.has_point(pos) and tray.preview_alpha(tray.rocks.size()-1)>.2:
		collect_gem()
		refresh()
		return
	if case_available() and Tray.ICON_HIT.has_point(pos):
		stage=Stage.CHOOSE
		tray.browse()
		refresh()
		return
	if stage==Stage.CHOOSE:
		tray.choose(pos)
		return
	page.tap(pos)

func at_wheel() -> bool:
	return station!=null and stage in [Stage.AIM,Stage.CUT,Stage.ROUGH,Stage.POLISH]

func perform(batch: int=1,pos:=Vector2(-1,-1)) -> void:
	match stage:
		Stage.MINE:
			if ruby:
				if not ruby.begin(pos): return
				stage=Stage.STRIKE
				age=0.
				refresh()
				return
			if batch==1:
				if not orbit.is_equal_approx(Basis.IDENTITY):
					orbit=Basis.IDENTITY
					refresh()
					return
				if not seam.begin(pos): return
				num_blows=1 if seam.breaking else 0
			else:
				seam.active=false
				num_blows=mini(batch,4-taps)
			align_from=orbit
			align_time=0. if orbit.is_equal_approx(Basis.IDENTITY) else .25
			orbit=Basis.IDENTITY
			stage=Stage.STRIKE
			age=0.
		Stage.FREE:
			stage=Stage.AIM
			fall.clear()
			orbit=Basis.IDENTITY
			previous=orientation
			age=0.
		Stage.AIM:
			# The meter is held at the press position until tap or drag is known.
			orbit=Basis.IDENTITY
			error=0. if station and unlimited else deviation(cursor)
			cut_sections=mini(batch,piece.sections-step) if not station else 1
			if station and unlimited: cut_sections=piece.sections-step
			for i in cut_sections: hits.append(int(signf(error)))
			if station: sound.feedback(MachineSound.Feedback.LOCK,1.,-5. if unlimited else 0.)
			if station and unlimited:
				station.clear_hold()
				wave=Wave.new(piece,step,orientation,free_size,next_phrase())
				sound.start_phrase()
			elif station:
				var ratio:=Piece.SCALE/station.raw_scale
				grinder=Grinder.new(piece,step,error,orientation,Station.TRAVEL*ratio,Station.LAP)
			elif saw!=null:
				saw.begin(error,orientation,offcuts)
			else:
				grinder=Grinder.new(piece,step,error,orientation,LAP-START)
			stage=Stage.CUT
			age=0.
		Stage.ROUGH:
			flash_polish=station!=null and unlimited
			if flash_polish: sound.feedback(MachineSound.Feedback.REVEAL,1.25,-5.)
			elif station: sound.feedback(MachineSound.Feedback.TOGGLE,.94,-2.)
			if flash_polish: station.clear_hold()
			buff.quick_finish=batch>1 and not station
			orbit=Basis.IDENTITY
			buff.begin(orientation)
			stage=Stage.POLISH
			age=0.
		Stage.DONE:
			if preview:
				orbit=Basis.IDENTITY
				buff.begin(orientation)
				stage=Stage.POLISH
				age=0.
	refresh()

func _impact(kind_id:int) -> void:
	# The lock click, speed switch and result chime are audio-only at the lap.
	# The contact path below is the only source of vibration during a pass.
	if station and (stage in [Stage.ROUGH,Stage.POLISH] or (stage in [Stage.AIM,Stage.CUT] and not free_action())): return
	haptics.feedback(kind_id)

func cancel_pointer() -> void:
	if tray:
		tray.pressed=-1
		tray.finger=false
		tray.queue_redraw()
	pointer=-2
	dragging=false

func pointer_down(id: int,p: Vector2) -> void:
	var extra:=-picker_top().y
	if pointer!=-2 or not Rect2(Vector2.ZERO,SIZE).grow_individual(0,extra,0,extra).has_point(p): return
	sound.begin_music()
	if station: station.idle=0.
	if stage==Stage.CHOOSE and not speed_hit(p): tray.press(p)
	hold_time=0.
	press_cursor=cursor
	pointer=id
	pressed_at=p
	last_point=p
	pressed_stage=stage
	dragging=false

func pointer_move(id: int,p: Vector2) -> void:
	if id!=pointer or stage!=pressed_stage: return
	var slop:=8. if stage==Stage.CHOOSE and tray.mode in [Tray.Mode.BOX,Tray.Mode.ORES] else 4.
	if not dragging and p.distance_to(pressed_at)<slop: return
	dragging=true
	if stage==Stage.CHOOSE:
		tray.drag(p-last_point)
		last_point=p
		return
	page.motion(p)

func pointer_up(id: int,p: Vector2,canceled: bool=false) -> void:
	if pointer!=id: return
	if not canceled: pointer_move(id,p)
	if station and not canceled and stage==pressed_stage:
		if stage==Stage.CHOOSE and dragging: tray.swipe(p-pressed_at)
		if stage==Stage.DONE and pressed_at.y>=241. and pressed_at.y-p.y>64.:
			replay()
			return
	var tap:=not canceled and not dragging and stage==pressed_stage
	cancel_pointer()
	if tap and vibration_hit(pressed_at):
		toggle_vibration()
		return
	if station and stage==Stage.DONE and age>=Tray.VIEW_TIME and not canceled:
		collect_gem()
		refresh()
		return
	if tap and page.accept_tap(hold_time): act(pressed_at)

func _notification(what: int) -> void:
	if what in [NOTIFICATION_APPLICATION_FOCUS_OUT,NOTIFICATION_APPLICATION_PAUSED]:
		set_hidden(true)
	elif what in [NOTIFICATION_APPLICATION_FOCUS_IN,NOTIFICATION_APPLICATION_RESUMED]:
		set_hidden(false)

func set_hidden(value: bool) -> void:
	suspended=value
	haptics.set_hidden(value)
	cancel_pointer()
	if is_node_ready():
		sound.pause_all(value)

func _input(e: InputEvent) -> void:
	if suspended: return
	if e is InputEventScreenTouch:
		if e.pressed and not e.canceled: pointer_down(e.index,e.position)
		else: pointer_up(e.index,e.position,e.canceled)
	elif e is InputEventScreenDrag:
		pointer_move(e.index,e.position)
	elif e is InputEventMouseButton and e.button_index==MOUSE_BUTTON_LEFT and e.device!=InputEvent.DEVICE_ID_EMULATION:
		if e.pressed: pointer_down(-1,e.position)
		else: pointer_up(-1,e.position)
	elif e is InputEventMouseMotion and e.device!=InputEvent.DEVICE_ID_EMULATION:
		pointer_move(-1,e.position)
	elif e is InputEventKey and e.pressed and not e.echo:
		sound.begin_music()
		if e.keycode==KEY_TAB and not christmas_entry and not preview and not standalone and not OS.has_feature("web"):
			show_page("detail" if page_name=="feed" else "feed")
		elif e.keycode==KEY_A and not standalone and not preview: start_alexandrite()
		elif e.keycode==KEY_B and not christmas_entry and not standalone and not preview: start_ruby()
		elif e.keycode==KEY_R: replay()
		elif e.keycode==KEY_M and not christmas_entry and page_name=="detail" and not OS.has_feature("web"): get_tree().change_scene_to_file("res://specimen/rock_gallery.tscn")
		elif e.keycode in [KEY_SPACE,KEY_ENTER]: act()
		elif e.keycode in [KEY_LEFT,KEY_RIGHT] and stage==Stage.CHOOSE and pointer==-2:
			tray.turn_page(-1 if e.keycode==KEY_LEFT else 1)
		elif e.keycode in [KEY_LEFT,KEY_RIGHT] and not christmas_entry and stage in [Stage.MINE,Stage.DONE,Stage.FREE] and not preview:
			reset(CHOICES[posmod(CHOICES.find(kind)+(1 if e.keycode==KEY_RIGHT else -1),5)])

func grinding_sparks(p: Vector2,amount: int) -> void:
	for j in amount:
		var v:=Vector2(rng.randf_range(-108.,108.),rng.randf_range(-161.,-50.))
		if station: v=Vector2(rng.randf_range(18.,94.),rng.randf_range(-137.,87.))
		var r:=rng.randi_range(1,2)
		chips.append({"pos":p,"speed":v,"life":rng.randf_range(.25,.52),"r":r})

func _first_draw() -> void:
	first_drawn=true

func prepare_next() -> void:
	# Do not hold Ready or advance the game while preparing later stages.
	# Each consumer can still load synchronously on a fast tap.
	if not first_drawn or suspended or not station: return
	if not tried_music:
		tried_music=true
		sound.prepare_music()
		return
	if stage==Stage.CHOOSE:
		if tray.ready_for_ore() and tray.gems.is_empty() and pointer==-2: tray.ensure_slots()
		return
	if stage==Stage.MINE and ruby and ruby.taps==0: return
	if station.discs.is_empty():
		station.prepare_discs()
		return
	if warm_index<WARM_CUES.size():
		sound.prepare_cue(WARM_CUES[warm_index])
		warm_index+=1
		return
	if unlimited and not sound.phrase.stream:
		sound.prepare_phrase()
		return
	if warm_index<WARM_CUES.size()+MachineSound.ACCENTS.size():
		sound.prepare_feedback(warm_index-WARM_CUES.size())
		warm_index+=1
		return
	if stage in [Stage.POLISH,Stage.DONE] and tray.gems.is_empty(): tray.ensure_slots()

func _process(dt: float) -> void:
	prepare_next()
	tick(dt if wave else minf(dt,.05))

func release_at() -> float:
	return align_time+Mason.HIT+(seam.RELEASE if seam.active else Mason.HOLD)

func tick(dt: float) -> void:
	if suspended: return
	haptics.advance(dt)
	if unlimited: infinity_phase=fposmod(infinity_phase+dt/1.85,1.)
	else: infinity_phase=0.
	unlock_age=minf(1.,unlock_age+dt)
	if stage==Stage.CHOOSE:
		if pointer==-2 and tray.ready_for_ore(): station.idle+=dt
		tray.update_view(tray.elapsed+dt)
		if unlock_pending and tray.ready_for_ore():
			unlock_pending=false
			unlock_age=0.
		if tray.rocks.is_empty() and tray.mode==Tray.Mode.ORES:
			tray.close()
			stage=Stage.MINE
			station.idle=0.
			refresh()
		elif tray.picked>=0 and tray.elapsed>=Tray.PICK_TIME:
			reset(tray.choices[tray.picked],true,true,true)
		else: front.queue_redraw()
		return
	if pointer!=-2: hold_time+=dt
	if station and pointer==-2 and stage in [Stage.MINE,Stage.AIM,Stage.ROUGH]:
		station.idle+=dt
	if at_wheel():
		station.arrival=minf(.68,station.arrival+dt)
		station.spin=fposmod(station.spin+dt*(8.6 if grinder or stage==Stage.POLISH else 1.3),TAU)
	var old:=age
	seam.hint_time=maxf(0.,seam.hint_time-dt)
	pause_spin=maxf(0.,pause_spin-dt)
	var inspecting: bool=(pointer!=-2 and page.freeze_pointer) or pause_spin>0.
	# Looking at the finished gem must not delay the next ore or the case.
	if (station and stage==Stage.DONE) or not inspecting or stage not in [Stage.FREE,Stage.ROUGH,Stage.DONE]:
		age+=dt
	if stage!=Stage.MINE or not inspecting: clock+=dt
	if fall.advance(dt): sound.land()
	if station and fall.chips_landed: sound.feedback(MachineSound.Feedback.CHIPS,1.,-3.)
	if ruby:
		var striking:=stage==Stage.STRIKE
		ruby.tick(dt,old)
		if striking:
			refresh()
			return
	for j in range(chips.size()-1,-1,-1):
		var c:=chips[j]
		c.pos+=c.speed*dt
		c.speed.y+=544.*dt
		c.life-=dt
		if c.life<=0. or c.pos.y>(232. if station else 205.): chips.remove_at(j)
	match stage:
		Stage.DONE:
			if station and age>=Tray.VIEW_TIME and pointer==-2: collect_gem()
		Stage.STRIKE:
			if old<Mason.HIT+align_time and age>=Mason.HIT+align_time:
				if seam.active: seam.impact()
				var strike_index:=taps if seam.active or num_blows==1 else taps/2
				sound.strike(strike_index,seam.strength if num_blows==0 else -1,seam.active and seam.fine())
				if seam.active:
					fall.powder(seam.point,Mason.axis(taps),seam.fine())
					if seam.strength>0 and seam.previous>=2:
						fall.burst(seam.point,Mason.axis(taps),false,seam.fine())
				else:
					fall.burst(Mason.TIPS[taps],Mason.axis(taps),true)
			var snap_time:=align_time+Mason.HIT+seam.SNAP
			if seam.active and seam.breaking and old<snap_time and age>=snap_time:
				sound.crack(seam.fine())
				fall.spall(seam.point,Mason.axis(taps),seam.fine())
			var detach:=release_at()
			if num_blows>0 and old<detach and age>=detach:
				if enclosed and taps==0: announce(kind)
				for j in num_blows: fall.split(host,front,taps+j,.012+j*.055)
			var duration:=Mason.END
			if seam.active: duration=seam.END if seam.breaking else seam.SHORT
			if age>=duration+align_time:
				taps+=num_blows
				if num_blows>0: seam.start_wall(taps)
				seam.active=false
				age=0.
				stage=Stage.LIFT if taps==4 else Stage.MINE
		Stage.LIFT:
			var duration:=ruby.PryBar.FLIGHT+ruby.PryBar.SETTLE if station else .53
			if age>=duration:
				age=0.
				if station:
					stage=Stage.AIM
					previous=raw_pose(0.)
					fall.clear()
					station.idle=0.
				else: stage=Stage.FREE
		Stage.FREE:
			if page.auto_start and age>=.32: perform()
		Stage.AIM:
			if pointer==-2 or not page.freeze_pointer or speed_hit(pressed_at):
				dial=fposmod(dial+dt*(.78+.072*step),2.)
			cursor=1.-absf(1.-dial)
		Stage.CUT:
			var done:=false
			if wave:
				var before:=wave.completed
				done=wave.advance(sound.phrase_step(wave.elapsed,dt))
				if wave.completed!=before:
					sound.beat_reached.emit(wave.completed-1)
			elif station and station.held_feed>0.: station.lift(dt)
			elif saw: done=saw.advance(dt)
			else: done=grinder.advance(dt*grind_speed if station else dt)
			# Leave the first contact unobstructed. Prompt only while another
			# face is being worked, well away from the next timing challenge.
			if station and grinder and speed_hint_time<Station.HINT_LENGTH:
				if done or grinder.returning:
					if speed_hint_time>=0.: speed_hint_time=Station.HINT_LENGTH
				elif speed_hint_time>=0.:
					speed_hint_time+=dt
				elif grinder.sequential>=2 and age>=.65 and pointer==-2 and not unlimited:
					speed_hint_time=0.
			if saw!=null:
				if saw.detached: sound.slice()
			elif grinder and grinder.contact and not station:
				var x:=108.+rng.randf_range(grinder.edges.x,grinder.edges.y)
				grinding_sparks(Vector2(x,LAP),int(dt*85.+rng.randf()))
			if done:
				if wave:
					previous=wave.view
				elif station and grinder:
					# Fast passes can finish the return in the same tick it starts.
					sound.finish_group(error)
					previous=grinder.view
					station.held_feed=grinder.drop*station.raw_scale/Piece.SCALE
					if unlimited: free_size=Wave.fit(piece.hull)
				else:
					previous=piece.presentation(0.)
				wave=null
				saw=null
				grinder=null
				step+=cut_sections
				age=0.
				if station: station.idle=0.
				if step==piece.sections:
					piece.finish_grinding()
					enter_rough()
				else:
					stage=Stage.AIM
					dial=page.dial_start(step)
					cursor=dial
		Stage.POLISH:
			if flash_polish:
				if buff.elapsed==0. and dt>0.: haptics.emit_pulse(.55)
				buff.flash(dt)
			elif station and station.held_feed>0.: station.lift(dt)
			elif station:
				# Retract the head at a constant speed regardless of grinding speed.
				var last:=buff.duration-buff.REVEAL
				var amount:=dt*grind_speed*buff.duration/18.6
				if buff.elapsed>=last: amount=dt*buff.REVEAL/.64
				else: amount=minf(amount,last-buff.elapsed)
				buff.advance(amount)
			else: buff.advance(dt)
			if buff.elapsed>=buff.duration:
				if station:
					sound.feedback(MachineSound.Feedback.GLINT,1.,-4. if flash_polish else 0.)
					exhibit_size=59.
					for v in piece.hull: exhibit_size=minf(exhibit_size,66./maxf(.01,v.length()))
					tray.prepare_preview(kind)
				stage=Stage.DONE
				age=0.
	refresh()
	var touching:=stage==Stage.CUT and grinder!=null and grinder.contact
	var remaining:=INF
	if touching:
		remaining=(grinder.turn+grinder.duration-grinder.elapsed)/(grind_speed if station else 1.)
	if stage==Stage.POLISH: touching=buff.contact
	haptics.rub(sound.pressure,stage==Stage.POLISH,dt,touching,remaining)

func raw_pose(t: float) -> Basis:
	return Piece.rough_pose(kind,t)

func refresh() -> void:
	var mining:=stage in [Stage.MINE,Stage.STRIKE]
	var kick:=Mason.kick(taps,age-align_time) if stage==Stage.STRIKE and not ruby else Vector2.ZERO
	if stage==Stage.STRIKE and (num_blows==0 or (seam.active and seam.fine())): kick=(kick*.4).round()
	host.position=Vector2(0,31)+kick
	for b in fall.blocks: b.node.position=host.position
	host.visible=mining
	$Stone.visible=stage!=Stage.CHOOSE
	page.sync()
	if stage==Stage.CHOOSE:
		if ruby: ruby.layer.hide()
		sound.respond(false,false,false,false,false)
		queue_redraw()
		front.queue_redraw()
		return
	var pos:=Vector2(108,START)
	var scale_px:=Piece.SCALE
	var contact:=stage==Stage.CUT and grinder!=null and grinder.contact
	if ruby:
		ruby.layer.visible=mining or stage==Stage.LIFT
		if stage==Stage.STRIKE and not ruby.pry:
			kick=Mason.kick(ruby.tool,age-ruby.CONTACT+Mason.HIT,ruby.from_below())
			if ruby.fine: kick=(kick*.42).round()
		ruby.layer.position=ruby.center-ruby.layer.size*.5+kick
		ruby.shell.crystal.visible=mining
	if ruby and (mining or stage==Stage.LIFT):
		host.hide()
		var lift:=smoothstep(.0,.53,age) if stage==Stage.LIFT else 0.
		var crystal:=ruby.crystal_offset()
		pos=ruby.center+kick+Vector2(crystal.x,crystal.y)*ruby.framing
		orientation=ruby.crystal_turn()*raw_pose(0.)
		scale_px=ruby.shell.gem_size*ruby.zoom*ruby.framing
		if stage==Stage.LIFT and station:
			var u:=clampf(age/ruby.PryBar.FLIGHT,0.,1.)
			ruby.lift(u)
			pos=ruby.pry.flight_position(pos,Station.REST,age)
			orientation=ruby.pry.flight_turn(orientation,raw_pose(0.),age)
			scale_px=lerpf(scale_px,free_size if unlimited else station.raw_scale,smoothstep(0.,.64,u))+2.*sin(PI*u)
		elif stage==Stage.LIFT:
			ruby.lift(lift)
			pos=pos.lerp(Vector2(108,113),lift)
			pos.y-=sin(PI*lift)*10.
			orientation=orientation.slerp(raw_pose(0.),lift)
			scale_px=lerpf(scale_px,Piece.SCALE,lift)
	elif mining or stage==Stage.LIFT:
		var k:=smoothstep(.0,.53,age) if stage==Stage.LIFT else 0.
		var camera:=orbit
		if stage==Stage.STRIKE and align_time>0.:
			camera=align_from.slerp(Basis.IDENTITY,smoothstep(0.,align_time,age))
		var detailed:=seam.active if stage==Stage.STRIKE else page_name=="detail"
		var sway:=0. if detailed or seam.progress>0 else .18*sin(clock*1.8)
		var turn:=camera*Basis(Vector3.RIGHT,-.21)*Basis(Vector3.UP,sway)
		# Fit the long axis of the rock inside the viewport when tipped upright.
		var zoom:=1.-.19*smoothstep(.04,.72,1.-absf(camera.y.y))
		var shift:=turn*(Vector3(-.02,-.025,.012) if enclosed else Vector3(-.065,-.218,.15))
		var center:=Vector2(108,81.)
		var pivot:=(center+Vector2(shift.x,shift.y)*69.*zoom).round()
		pos=(pivot+host.position).lerp(Vector2(108,113),k)
		orientation=(turn*raw_pose(0.)).slerp(raw_pose(0.),k)
		scale_px=lerpf((27. if enclosed else 33.)*zoom,Piece.SCALE,k)
		rock.set_shader_parameter("size_px",69.*zoom)
		rock.set_shader_parameter("scale_px",scale_px)
		rock.set_shader_parameter("gem_pos",Vector3(pivot.x,pivot.y,shift.z))
		rock.set_shader_parameter("origin",center)
		rock.set_shader_parameter("view_to_cut",orientation.transposed())
		rock.set_shader_parameter("eye_to_rock",turn.transposed())
		rock.set_shader_parameter("phase",clock)
		var removed:=taps+(num_blows if stage==Stage.STRIKE and age>=release_at() else 0)
		rock.set_shader_parameter("excavation",float(removed))
		if mining and removed==taps:
			seam.upload(rock,detailed,age-align_time-Mason.HIT)
		else:
			rock.set_shader_parameter("seam_visible",false)
		host.visible=removed<4
		$Stone.visible=not enclosed or removed>0
	elif at_wheel():
		scale_px=station.finish_scale if buff else station.raw_scale
		if wave:
			orientation=wave.view
		elif stage==Stage.CUT:
			orientation=grinder.view
		elif stage==Stage.POLISH:
			orientation=buff.view
			scale_px=lerpf(scale_px,piece.display_size(),buff.reveal)
		else:
			orientation=previous
		if buff and station.held_feed>0.:
			scale_px=lerpf(station.raw_scale,station.finish_scale,station.lift_fraction())
	elif stage==Stage.FREE:
		orientation=raw_pose(age)*Basis(Vector3.UP,age*.65)
		pos.y=113.+1.6*sin(age*2.)
	elif stage==Stage.AIM:
		orientation=previous
		if page_name=="feed":
			if saw==null: saw=Saw.new(piece,step,mini(2,piece.sections-step))
			var u:=smoothstep(0.,.18,age)
			orientation=previous.slerp(saw.pose,u)
			pos=pos.lerp(Saw.PIVOT,u)
			scale_px=lerpf(Piece.SCALE,Saw.SCALE,u)
	elif stage==Stage.CUT and saw!=null:
		orientation=saw.view()
		var zoom:=smoothstep(.015,Saw.RETURN_TIME,saw.timer) if saw.returning else 0.
		var last:=step+cut_sections==piece.sections
		pos=Saw.PIVOT.lerp(Vector2(108,START),zoom)
		scale_px=lerpf(Saw.SCALE,piece.display_size() if last else Piece.SCALE,zoom)
	elif stage==Stage.CUT:
		orientation=grinder.view
		pos.y+=grinder.drop
		if grinder.returning and step==piece.sections-1:
			var zoom_back:=smoothstep(.45,1.,grinder.elapsed/Grinder.RETURN_TIME)
			scale_px=lerpf(Piece.SCALE,piece.display_size(),zoom_back)
	elif stage==Stage.ROUGH:
		orientation=piece.presentation(age*.95)
		scale_px=piece.display_size()
	elif stage==Stage.POLISH:
		orientation=buff.view
		scale_px=piece.display_size()
		pos.y+=buff.drop
	elif stage==Stage.DONE and station:
		tray.preview_at(age,pointer!=-2)
		var settle:=smoothstep(0.,.64,age)
		orientation=piece.presentation(age)
		scale_px=lerpf(piece.display_size(),exhibit_size*piece.size_factor,settle)
		pos.y=157.+2.*sin(age*1.89)*settle
	elif stage==Stage.DONE:
		var show:=smoothstep(0.,.72,age)
		orientation=piece.presentation(age*TAU/8.+.45*sin(show*PI))
		scale_px=piece.display_size()*(1.+.075*show)
		pos.y+=5.*show+2.*sin(age*2.)-6.*sin(show*PI)
	if stage in [Stage.FREE,Stage.AIM,Stage.ROUGH,Stage.DONE]: orientation=orbit*orientation
	var active:=-1
	var inverse_focal:=0.
	if at_wheel() and free_action():
		pos=Station.REST
		scale_px=wave.size_px if wave else free_size
		if wave:
			active=-3
			mat.set_shader_parameter("cut_age",wave.light)
		elif stage==Stage.POLISH:
			scale_px=lerpf(free_size,piece.display_size(),buff.reveal)
	elif at_wheel():
		pos=station.stone_position(self)
		scale_px*=station.projection
		inverse_focal=(1.-buff.reveal if buff else 1.)/Station.FOCAL
		if contact: active=grinder.face
		elif stage==Stage.POLISH and buff.contact: active=buff.order[buff.index]
	if station and stage==Stage.LIFT and not unlimited:
		inverse_focal=smoothstep(.12,ruby.PryBar.FLIGHT,age)/Station.FOCAL
	mat.set_shader_parameter("inverse_focal",inverse_focal)
	mat.set_shader_parameter("lap_face",active)
	mat.set_shader_parameter("rim_shadow",station.rim_shadow(pos) if at_wheel() and not free_action() else Vector4.ZERO)
	if buff!=null:
		mat.set_shader_parameter("cut_age",buff.gloss)
		mat.set_shader_parameter("polish",buff.progress)
		mat.set_shader_parameter("reveal",buff.reveal)
	var release_light:=0.
	if station and stage==Stage.LIFT:
		release_light=smoothstep(.01,.11,age)*(1.-smoothstep(.16,.3,age))
	mat.set_shader_parameter("release_light",release_light)
	mat.set_shader_parameter("phase",clock)
	mat.set_shader_parameter("scale_px",scale_px)
	mat.set_shader_parameter("feed_offset",pos.y-roundf(pos.y))
	mat.set_shader_parameter("view_to_cut",orientation.transposed())
	$Stone.position=pos.round()-Vector2(86,84)
	var result:=stage==Stage.CUT and not wave and (saw.returning if saw!=null else grinder.returning)
	var instant:=station!=null and free_action()
	var success:=(result and error==0.) or (not station and stage in [Stage.DONE,Stage.LIFT])
	var polishing:=stage==Stage.POLISH and not instant
	if polishing:
		contact=buff.contact
		if station: polishing=buff.reveal<.25
	var area:=0.
	if contact: area=buff.contact_area if polishing else grinder.contact_area
	sound.respond(stage==Stage.CUT and grinder!=null and not result,contact,success,result and error!=0.,polishing,area)
	queue_redraw()
	front.queue_redraw()

func _draw() -> void:
	ui.canvas=self
	ui.box(0,0,216,320,Art.PAPER)
	if saw!=null:
		ui.oval(108,199,54,6,Color("c1c0c6"))
		ui.oval(108,197,34,4,Color("9298ae"))
		return
	if stage==Stage.CHOOSE: return
	if station and (stage==Stage.DONE or at_wheel()):
		var normal:=at_wheel() and not free_action()
		if normal: station.cast_floor(self)
		var pressure:float=station.engagement if normal else 0.
		station.cast_stone(self,piece.hull,orientation,$Stone.position+Vector2(86,84),float(mat.get_shader_parameter("scale_px")),pressure)
		return
	if page.backdrop(): return
	if stage in [Stage.AIM,Stage.CUT,Stage.ROUGH,Stage.POLISH,Stage.DONE]:
		var gloss: float=buff.progress if buff!=null else -1.
		ui.workshop(self,LAP,clock,stage in [Stage.CUT,Stage.POLISH],0.,0.,gloss,buff.reveal if buff!=null else 0.,age)
		ui.box(177,3,38,24,Art.PAPER)
		if gloss<0.:
			ui.box(90,LAP+20,36,13,Color("162649"))
			ui.label(page.readout(),LAP+31,10,Color("dbf6ff"))
	elif station and ruby.seating>.0 and stage in [Stage.MINE,Stage.STRIKE,Stage.LIFT]:
		var k:=ruby.seating
		var x:=roundi(ruby.center.x+ruby.right_shadow)
		var y:=roundi(lerpf(189.,ruby.seat_floor,k))
		var opacity:=ruby.spread if stage==Stage.LIFT else 1.
		if stage==Stage.LIFT:
			var catch:=smoothstep(.25,.46,age)
			ui.oval(roundi($Stone.position.x+86.),233,roundi(15.+14.*catch),4,Color("cdc9c8",catch))
			ui.oval(roundi($Stone.position.x+86.),232,roundi(9.+9.*catch),2,Color("acacba",catch))
		if k<.8: ui.oval(roundi(108.+ruby.left_shadow),189,34,5,Color("c1c0c6"))
		ui.oval(x,y,roundi(36.+16.*k),6,Color("c1c0c6",opacity))
		ui.oval(x,y-1,roundi(24.+10.*k),4,Color("a5adbf",opacity))
	elif ruby and ruby.spread>.02:
		for x in [ruby.left_shadow,ruby.right_shadow]:
			var floor_y:=roundi(lerpf(ruby.BENCH_FLOOR+2.,189.,ruby.spread)) if station and ruby.splitting else 189
			ui.oval(roundi(108.+x*ruby.framing),floor_y,36,6,Color("c1c0c6"))
			ui.oval(roundi(108.+x*ruby.framing),floor_y-1,24,4,Color("a5adbf"))
	elif station and stage in [Stage.MINE,Stage.STRIKE]:
		ui.oval(109,int(ruby.BENCH_FLOOR)+2,roundi(59.*ruby.ORE_SCALE),roundi(7.*ruby.ORE_SCALE),Color("c1c0c6"))
		ui.oval(108,int(ruby.BENCH_FLOOR)+1,roundi(38.*ruby.ORE_SCALE),roundi(4.*ruby.ORE_SCALE),Color("a5adbf"))
	else:
		ui.oval(111,189,45,7,Color("c1c0c6"))
		ui.oval(109,188,28,4,Color("a5adbf"))

func text_at(x: int,y: int,word: String,sz: int,c: Color) -> void:
	front.draw_string(ui.art.font,Vector2(x-60,y),word,HORIZONTAL_ALIGNMENT_CENTER,120,sz,c)

func bevel(x: int,y: int,w: int,h: int,c: Color) -> void:
	ui.box(x+2,y,w-4,h,INK)
	ui.box(x,y+2,w,h-4,INK)
	ui.box(x+2,y+1,w-4,h-3,c)
	ui.box(x+1,y+2,w-2,h-5,c)
	ui.box(x+3,y+1,w-6,1,c.lightened(.35))

func button(word: String) -> void:
	bevel(34,269,148,34,BLUE)
	ui.label(word,291,15,Color.WHITE)
	for x in [48,167]:
		ui.box(x-3,285,7,1,Color("ffd695"))
		ui.box(x,282,1,7,Color("b4ebff"))
		ui.box(x-1,284,3,3,Color.WHITE)

func result_color(outcome: int) -> Color:
	return AMBER if outcome<0 else ROSE if outcome>0 else JADE

func meter(compact: bool=false) -> void:
	var fixed:=stage==Stage.CUT
	if station:
		# A tap commits one group even while the individual facets are moving.
		for i in piece.sections:
			var x:=25+i*12
			var lit:=i<hits.size()
			for dy in range(-4,5):
				var r:=4-absi(dy)
				ui.box(x-r,245+dy,2*r+1,1,JADE if lit else Color("9695a2"))
				if r>=2: ui.box(x-r+2,245+dy,2*r-3,1,Color("47c896") if lit else Art.PAPER)
			if lit: ui.box(x-1,243,2,1,Color.WHITE)
	var zone:=target_zone()
	var good:=deviation(cursor)==0.
	var c:=JADE if good else INK
	var msg:="进入绿区时点击切削" if saw!=null else "指针进入绿区时点击"
	if fixed:
		c=result_color(hits[step])
		msg="磨少了" if error<0. else "磨多了" if error>0. else "刚刚好"
	if fixed and saw!=null:
		msg="切浅了 · 留下余料" if error<0. else "切深了 · 损失材料" if error>0. else "命中 · 切面精准"
	if not station: ui.label(msg,244,13,c)
	var left:=22+zone.x
	var right:=22+zone.y
	var point:=22+roundi(172*cursor)
	bevel(19,260,178,16,Color("bd6b67"))
	ui.box(21,261,left-21,13,Color("e1a460"))
	ui.box(left,261,right-left+1,13,JADE)
	ui.box(left+2,263,right-left-3,9,Color("47c896"))
	for i in range(1,16):
		ui.box(22+roundi(172.*i/16.),270,1,3,Color("ffe6cd"))
	ui.box(left,261,1,13,Color.WHITE)
	ui.box(right,261,1,13,Color.WHITE)
	ui.box(point-2,256,5,23,INK)
	ui.box(point-1,258,3,19,Color.WHITE)
	for i in 6:
		ui.box(point-6+i,251+i,13-i*2,1,INK)
		if i<4: ui.box(point-4+i,252+i,9-i*2,1,Color("ffd77c"))
	if station:
		if fixed:
			ui.label(msg,297,12,c)
		elif pointer==-2 and step==0 and station.idle>.55:
			# The finger drops on the beat, just below the green band.
			var y:=279 if good else 284
			front.draw_texture(station.glove,Vector2((left+right)/2-5,y))
		return
	if compact: return
	for i in piece.sections:
		var color:=result_color(hits[i]) if i<hits.size() else INK if i==step else Color("b8b5bc")
		ui.box(55+i*18,287,15,4,color)
	var detail:="左侧欠磨     ·     右侧过磨"
	if fixed and saw!=null:
		detail="切削中"
	elif fixed:
		detail="第 %d 组  ·  打磨完成"%(step+1) if grinder.returning else "第 %d 组  ·  第 %d / %d 面"%[step+1,grinder.index+1,grinder.order.size()]
		if not grinder.returning and grinder.face==Grinder.GIRDLE: detail="第 6 组  ·  滚磨腰围"
		if grinder.contact:
			ui.box(108+roundi(grinder.edges.x),LAP,maxi(1,roundi(grinder.edges.y-grinder.edges.x)),1,Color("fff6cb"))
	ui.label(detail,309,11,DIM)

func draw_front() -> void:
	ui.canvas=front
	fall.draw(ui)
	if ruby: ruby.draw_tools()
	elif (stage==Stage.MINE and orbit.is_equal_approx(Basis.IDENTITY)) or (stage==Stage.STRIKE and age>=align_time):
		var strike:=stage==Stage.STRIKE
		var detailed:=seam.active if strike else page_name=="detail"
		var tip:Vector2=Mason.TIPS[taps]
		if detailed:
			tip=seam.point if strike else seam.target()
			if strike and num_blows==0:
				var move:=smoothstep(Mason.HIT+.064,seam.SHORT,age-align_time)
				tip=tip.lerp(seam.target(),move)+Mason.axis(taps)*sin(PI*move)*6.
		tools.draw(front,taps,age-align_time if strike else -1.,clock,age,tip,strike and num_blows==0,detailed,not detailed or seam.progress==0 and seam.hint_time==0.)
	if saw!=null and (stage==Stage.CUT or age>=.18): saw.draw(ui)
	for chip in chips:
		var p: Vector2=chip.pos
		var s: int=chip.r
		ui.box(int(p.x)-1,int(p.y)-1,s+2,s+2,Color("f4b155"))
		ui.box(int(p.x),int(p.y),s,s,Color.WHITE)
	page.draw_ui()
