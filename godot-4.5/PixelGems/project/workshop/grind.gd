extends Node2D

const Piece = preload("res://workshop/workpiece.gd")
const Buff = preload("res://workshop/polisher.gd")
const Art = preload("res://gallery/gem_art.gd")
const Bench = preload("res://workshop/bench.gd")
const MachineSound = preload("res://workshop/machine_sound.gd")
const Rock = preload("res://specimen/kimberlite.gdshader")
const SIZE := Vector2i(216,320)
const START := 90.
const LAP := 171
const RESET := Rect2(168,0,48,35)
const CHOICES := [3,0,1,2,4]
const STRIKES := [Vector2(57,107),Vector2(158,108),Vector2(128,145),Vector2(117,161)]
const TARGETS := [.59,.35,.73,.49,.29,.66]
const INK := Color("27253b")
const BLUE := Color("354971")
const DIM := Color("64677c")
const JADE := Color("117b62")
const ROSE := Color("b93854")
const Saw = preload("res://workshop/saw.gd")
const Grinder = preload("res://workshop/grinder.gd")
const AMBER := Color("9d571d")

enum Stage { MINE, STRIKE, LIFT, FREE, AIM, CUT, ROUGH, POLISH, DONE }
var stage := Stage.MINE
var preview := false
var standalone := false
var piece: Piece
var buff: Buff
var sound := MachineSound.new()
var ui := Bench.new()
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
	front.draw.connect(draw_front)
	add_child(sound)
	var start_page:="feed" if args.has("--feed") else "detail"
	if OS.has_feature("web"):
		var browser:=JavaScriptBridge.get_interface("window")
		web_event=JavaScriptBridge.create_callback(_web_message)
		browser.gemAction=web_event
		start_page="detail" if browser.gemStart=="detail" else "feed"
	show_page(start_page)
	reset(0)
	if OS.has_feature("web"):
		await RenderingServer.frame_post_draw
		if page_name=="feed":
			taps=clampi(int(JavaScriptBridge.eval("window.openHits || 0")),0,2)*2
			if taps==4:
				stage=Stage.LIFT
				age=0.
		JavaScriptBridge.eval("window.gemReady && window.gemReady()")

func _web_message(args: Array) -> void:
	if args.is_empty(): return
	match str(args[0]):
		"feed","detail": show_page(str(args[0]))
		"pause": set_hidden(true)
		"play": set_hidden(false)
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
	if piece!=null: refresh()

func reset(gem: int) -> void:
	kind = gem
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.onMineral && window.onMineral(%d)" % gem)
	piece = Piece.new(mat,gem)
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
	orbit=Basis.IDENTITY
	align_from=Basis.IDENTITY
	align_time=0.
	pause_spin=0.
	rock.set_shader_parameter("host_kind",kind)
	fall.palette=Piece.colors(Piece.ROCKS[kind])
	rock.set_shader_parameter("land",fall.palette)
	var stock := piece.raw.duplicate()
	rock.set_shader_parameter("count",stock.size())
	stock.resize(96)
	rock.set_shader_parameter("planes",stock)
	rock.set_shader_parameter("size_px",69.)
	rock.set_shader_parameter("scale_px",33.)
	stage = Stage.FREE if standalone else Stage.MINE
	if preview:
		piece.finished_preview()
		enter_rough()
	refresh()

func enter_rough() -> void:
	stage = Stage.ROUGH
	age = 0.
	buff = Buff.new(piece,LAP-START,not preview)
	buff.begin(piece.presentation(0.))

func half_zone() -> float:
	return .127-.009*step

func deviation(value: float) -> float:
	# Score the visible pixel, including both boundary lines on the meter.
	var mid: float=TARGETS[step]
	var left:=roundf(172.*(mid-half_zone()))
	var right:=roundf(172.*(mid+half_zone()))
	var point:=roundf(172.*value)
	if point<left: return (point-left)/left
	if point>right: return (point-right)/(172.-right)
	return 0.

func act(pos: Vector2=Vector2(-1,-1)) -> void:
	page.tap(pos)

func perform(batch: int=1) -> void:
	match stage:
		Stage.MINE:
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
			error=deviation(cursor)
			cut_sections=mini(batch,Piece.STEPS-step)
			for i in cut_sections: hits.append(int(signf(error)))
			if saw!=null:
				saw.begin(error,orientation,offcuts)
			else:
				grinder=Grinder.new(piece,step,error,orientation,LAP-START)
			stage=Stage.CUT
			age=0.
		Stage.ROUGH:
			buff.quick_finish=batch>1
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

func cancel_pointer() -> void:
	pointer=-2
	dragging=false

func pointer_down(id: int,p: Vector2) -> void:
	if pointer!=-2 or not Rect2(Vector2.ZERO,SIZE).has_point(p): return
	hold_time=0.
	press_cursor=cursor
	pointer=id
	pressed_at=p
	last_point=p
	pressed_stage=stage
	dragging=false

func pointer_move(id: int,p: Vector2) -> void:
	if id!=pointer or stage!=pressed_stage: return
	if not dragging and p.distance_to(pressed_at)<4.: return
	dragging=true
	page.motion(p)

func pointer_up(id: int,p: Vector2,canceled: bool=false) -> void:
	if pointer!=id: return
	if not canceled: pointer_move(id,p)
	var tap:=not canceled and not dragging and stage==pressed_stage
	cancel_pointer()
	if tap and page.accept_tap(hold_time): act(pressed_at)

func _notification(what: int) -> void:
	if what in [NOTIFICATION_APPLICATION_FOCUS_OUT,NOTIFICATION_APPLICATION_PAUSED]:
		set_hidden(true)
	elif what in [NOTIFICATION_APPLICATION_FOCUS_IN,NOTIFICATION_APPLICATION_RESUMED]:
		set_hidden(false)

func set_hidden(value: bool) -> void:
	suspended=value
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
		if e.keycode==KEY_TAB and not preview and not standalone and not OS.has_feature("web"):
			show_page("detail" if page_name=="feed" else "feed")
		elif e.keycode==KEY_R: reset(kind)
		elif e.keycode==KEY_M and page_name=="detail" and not OS.has_feature("web"): get_tree().change_scene_to_file("res://specimen/rock_gallery.tscn")
		elif e.keycode in [KEY_SPACE,KEY_ENTER]: act()
		elif e.keycode in [KEY_LEFT,KEY_RIGHT] and stage in [Stage.MINE,Stage.DONE,Stage.FREE] and not preview:
			reset(CHOICES[posmod(CHOICES.find(kind)+(1 if e.keycode==KEY_RIGHT else -1),5)])

func debris(p: Vector2,amount: int,small: bool) -> void:
	for j in amount:
		var v:=Vector2(rng.randf_range(-108.,108.),rng.randf_range(-161.,-50.))
		var r:=rng.randi_range(1,2 if small else 4)
		var c:=Color.WHITE if small else Color(Piece.ROCKS[kind].split(" ")[rng.randi_range(2,7)])
		chips.append({"pos":p,"speed":v,"life":rng.randf_range(.25,.52),"r":r,"c":c})

func _process(dt: float) -> void:
	tick(minf(dt,.05))

func tick(dt: float) -> void:
	if suspended: return
	if pointer!=-2: hold_time+=dt
	var old:=age
	pause_spin=maxf(0.,pause_spin-dt)
	var inspecting: bool=(pointer!=-2 and page.freeze_pointer) or pause_spin>0.
	if not inspecting or stage not in [Stage.FREE,Stage.ROUGH,Stage.DONE]: age+=dt
	if stage!=Stage.MINE or not inspecting: clock+=dt
	if fall.advance(dt): sound.land()
	for j in range(chips.size()-1,-1,-1):
		var c:=chips[j]
		c.pos+=c.speed*dt
		c.speed.y+=544.*dt
		c.life-=dt
		if c.life<=0. or c.pos.y>205.: chips.remove_at(j)
	match stage:
		Stage.STRIKE:
			if old<.14+align_time and age>=.14+align_time:
				sound.strike(taps if num_blows==1 else taps/2)
				for j in num_blows: fall.split(host,front,taps+j)
				debris(STRIKES[taps],11,false)
			if age>=.42+align_time:
				taps+=num_blows
				age=0.
				stage=Stage.LIFT if taps==4 else Stage.MINE
		Stage.LIFT:
			if age>=.53:
				age=0.
				stage=Stage.FREE
		Stage.FREE:
			if page.auto_start and age>=.32: perform()
		Stage.AIM:
			if pointer==-2 or not page.freeze_pointer: dial=fposmod(dial+dt*(.78+.072*step),2.)
			cursor=1.-absf(1.-dial)
		Stage.CUT:
			var done:=saw.advance(dt) if saw!=null else grinder.advance(dt)
			if saw!=null:
				if saw.detached: sound.slice()
			elif grinder.contact:
				var x:=108.+rng.randf_range(grinder.edges.x,grinder.edges.y)
				debris(Vector2(x,LAP),int(dt*85.+rng.randf()),true)
			if done:
				saw=null
				grinder=null
				step+=cut_sections
				age=0.
				if step==Piece.STEPS:
					piece.finish_grinding()
					enter_rough()
				else:
					stage=Stage.AIM
					dial=page.dial_start(step)
					cursor=dial
					previous=piece.presentation(0.)
		Stage.POLISH:
			buff.advance(dt)
			if buff.elapsed>=buff.duration:
				stage=Stage.DONE
				age=0.
	refresh()

func raw_pose(t: float) -> Basis:
	var angle:=.42+.22*sin(t*.72)
	if kind==1: return Basis(Vector3.BACK,.21)*Basis(Vector3.RIGHT,.11)*Basis(Vector3.UP,angle)
	if kind==2: return Basis(Vector3.BACK,-.12)*Basis(Vector3.RIGHT,.06)*Basis(Vector3.UP,angle)
	if kind==0: return Basis(Vector3.BACK,-.24)*Basis(Vector3.RIGHT,-.36)*Basis(Vector3.UP,angle)
	return Basis(Vector3.BACK,-.21+.07*sin(t))*Basis(Vector3.RIGHT,.18+.08*sin(t*.84))*Basis(Vector3.UP,angle)

func refresh() -> void:
	var mining:=stage in [Stage.MINE,Stage.STRIKE]
	host.visible=mining
	page.sync()
	var pos:=Vector2(108,START)
	var scale_px:=Piece.SCALE
	var contact:=stage==Stage.CUT and grinder!=null and grinder.contact
	if mining or stage==Stage.LIFT:
		var k:=smoothstep(.0,.53,age) if stage==Stage.LIFT else 0.
		var camera:=orbit
		if stage==Stage.STRIKE and align_time>0.:
			camera=align_from.slerp(Basis.IDENTITY,smoothstep(0.,align_time,age))
		var turn:=camera*Basis(Vector3.RIGHT,-.21)*Basis(Vector3.UP,.18*sin(clock*1.8))
		# Fit the long axis of the rock inside the viewport when tipped upright.
		var zoom:=1.-.19*smoothstep(.04,.72,1.-absf(camera.y.y))
		var shift:=turn*Vector3(-.065,-.218,.15)
		var center:=Vector2(108,81.)
		var pivot:=(center+Vector2(shift.x,shift.y)*69.*zoom).round()
		pos=(pivot+host.position).lerp(Vector2(108,113),k)
		orientation=(turn*raw_pose(0.)).slerp(raw_pose(0.),k)
		scale_px=lerpf(33.*zoom,Piece.SCALE,k)
		rock.set_shader_parameter("size_px",69.*zoom)
		rock.set_shader_parameter("scale_px",33.*zoom)
		rock.set_shader_parameter("gem_pos",Vector3(pivot.x,pivot.y,shift.z))
		rock.set_shader_parameter("origin",center)
		rock.set_shader_parameter("view_to_cut",orientation.transposed())
		rock.set_shader_parameter("eye_to_rock",turn.transposed())
		rock.set_shader_parameter("phase",clock)
		var removed:=taps+(num_blows if stage==Stage.STRIKE and age>=.14+align_time else 0)
		rock.set_shader_parameter("excavation",float(removed))
		host.visible=removed<4
	elif stage==Stage.FREE:
		orientation=raw_pose(age)*Basis(Vector3.UP,age*.65)
		pos.y=113.+1.6*sin(age*2.)
	elif stage==Stage.AIM:
		orientation=previous
		if page_name=="feed":
			if saw==null: saw=Saw.new(piece,step,mini(2,Piece.STEPS-step))
			var u:=smoothstep(0.,.18,age)
			orientation=previous.slerp(saw.pose,u)
			pos=pos.lerp(Saw.PIVOT,u)
			scale_px=lerpf(Piece.SCALE,Saw.SCALE,u)
	elif stage==Stage.CUT and saw!=null:
		orientation=saw.view()
		var zoom:=smoothstep(.015,Saw.RETURN_TIME,saw.timer) if saw.returning else 0.
		var last:=step+cut_sections==Piece.STEPS
		pos=Saw.PIVOT.lerp(Vector2(108,START),zoom)
		scale_px=lerpf(Saw.SCALE,piece.display_size() if last else Piece.SCALE,zoom)
	elif stage==Stage.CUT:
		orientation=grinder.view
		pos.y+=grinder.drop
		if grinder.returning and step==Piece.STEPS-1:
			var zoom_back:=smoothstep(.45,1.,grinder.elapsed/Grinder.RETURN_TIME)
			scale_px=lerpf(Piece.SCALE,piece.display_size(),zoom_back)
	elif stage==Stage.ROUGH:
		orientation=piece.presentation(age*.95)
		scale_px=piece.display_size()
	elif stage==Stage.POLISH:
		orientation=buff.view
		scale_px=piece.display_size()
		pos.y+=buff.drop
	elif stage==Stage.DONE:
		var show:=smoothstep(0.,.72,age)
		orientation=piece.presentation(age*TAU/8.+.45*sin(show*PI))
		scale_px=piece.display_size()*(1.+.075*show)
		pos.y+=5.*show+2.*sin(age*2.)-6.*sin(show*PI)
	if stage in [Stage.FREE,Stage.AIM,Stage.ROUGH,Stage.DONE]: orientation=orbit*orientation
	if buff!=null:
		mat.set_shader_parameter("cut_age",buff.gloss)
		mat.set_shader_parameter("polish",buff.progress)
		mat.set_shader_parameter("reveal",buff.reveal)
	mat.set_shader_parameter("phase",clock)
	mat.set_shader_parameter("scale_px",scale_px)
	mat.set_shader_parameter("feed_offset",pos.y-roundf(pos.y))
	mat.set_shader_parameter("view_to_cut",orientation.transposed())
	$Stone.position=pos.round()-Vector2(86,84)
	var result:=stage==Stage.CUT and (saw.returning if saw!=null else grinder.returning)
	sound.respond(stage==Stage.CUT and grinder!=null and not result,contact,(result and error==0.) or stage==Stage.DONE or stage==Stage.LIFT,result and error!=0.,stage==Stage.POLISH)
	queue_redraw()
	front.queue_redraw()

func _draw() -> void:
	ui.canvas=self
	ui.box(0,0,216,320,Art.PAPER)
	if saw!=null:
		ui.oval(108,199,54,6,Color("c1c0c6"))
		ui.oval(108,197,34,4,Color("9298ae"))
		return
	if page.backdrop(): return
	if stage in [Stage.AIM,Stage.CUT,Stage.ROUGH,Stage.POLISH,Stage.DONE]:
		var gloss: float=buff.progress if buff!=null else -1.
		ui.workshop(self,LAP,clock,stage in [Stage.CUT,Stage.POLISH],0.,0.,gloss,buff.reveal if buff!=null else 0.,age)
		ui.box(177,3,38,24,Art.PAPER)
		if gloss<0.:
			ui.box(90,LAP+20,36,13,Color("162649"))
			ui.label(page.readout(),LAP+31,10,Color("dbf6ff"))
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

func tool() -> void:
	var target: Vector2=STRIKES[taps]
	var swing:=0.
	if stage==Stage.STRIKE:
		var local_time:=age-align_time
		swing=smoothstep(.0,.14,local_time)*(1.-smoothstep(.15,.36,local_time))
	var side: int=-1 if taps==0 else 1
	var tip:=target+Vector2(side*9.,-12.-2.*sin(clock*6.))*(1.-swing)
	var steel:=Color("c9ddf1")
	var bronze:=Color("e69c4a")
	# A pixel grid rotated by 45 degrees, with a steel tip, ferrule and grip.
	for y in range(-8,41):
		for x in range(-8,41):
			var u:=x+y
			var v:=x-y
			var w:=mini(6,2+u/4)
			if u>=33: w=10 if u<39 or u>=65 else 8
			if u<0 or u>70 or absi(v)>w: continue
			var c:=INK
			if absi(v)<=w-2 and u>1 and u<69:
				if u<32 or (u>34 and u<38) or (u>65 and u<69):
					c=Color("f6fbff") if v<-1 else steel if v<2 else BLUE
				elif u>39 and u<64:
					c=Color("ffcf77") if v<-3 else bronze if v<2 else Color("925034")
					if (u==45 or u==57): c=Color("995337")
			ui.box(int(tip.x)+side*x,int(tip.y)-y,1,1,c)
	if swing>.9:
		ui.box(int(target.x)-11,int(target.y),23,1,Color.WHITE)
		ui.box(int(target.x),int(target.y)-9,1,19,Color.WHITE)

func result_color(outcome: int) -> Color:
	return AMBER if outcome<0 else ROSE if outcome>0 else JADE

func meter(compact: bool=false) -> void:
	var fixed:=stage==Stage.CUT
	var middle: float=TARGETS[step]
	var width:=half_zone()
	var good:=deviation(cursor)==0.
	var c:=JADE if good else INK
	var msg:="进入绿区时点击切削" if saw!=null else "指针进入绿区时点击"
	if fixed:
		c=result_color(hits[step])
		msg="欠磨 · 留下余料" if error<0. else "过磨 · 磨得太深" if error>0. else "命中 · 深度刚好"
	if fixed and saw!=null:
		msg="切浅了 · 留下余料" if error<0. else "切深了 · 损失材料" if error>0. else "命中 · 切面精准"
	ui.label(msg,244,13,c)
	var left:=roundi(22+172*(middle-width))
	var right:=roundi(22+172*(middle+width))
	var point:=roundi(22+172*cursor)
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
	if compact: return
	for i in Piece.STEPS:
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
	if (stage==Stage.MINE and orbit.is_equal_approx(Basis.IDENTITY)) or (stage==Stage.STRIKE and age>=align_time):
		tool()
	if saw!=null and (stage==Stage.CUT or age>=.18): saw.draw(ui)
	for chip in chips:
		var p: Vector2=chip.pos
		var s: int=chip.r
		ui.box(int(p.x)-1,int(p.y)-1,s+2,s+2,INK if s>2 else Color("f4b155"))
		ui.box(int(p.x),int(p.y),s,s,chip.c)
	page.draw_ui()
