extends Node2D

signal leave
const Lens=preload("res://shop/seated_view.gd")
const Counter=preload("res://shop/trade_counter.gd")
const Trial=preload("res://shop/ruby_trial.gd")
const Seed=preload("res://shop/ruby_seed.gd")
const Dropper=preload("res://shop/growth_dropper.gd")
const SIZE:=Vector2i(216,320)
const RELEASE:=.28
const CONTACT:=.62
const BLOOM:=2.10
const REST:=CONTACT+BLOOM+.37
const REFILL:=.46
const WIDE:=.38
var lens:=Lens.new(true)
var ruby:=Seed.new()
var tool:=Dropper.new()
var trial:=Trial.new()
var step:=0
var refill:=REFILL
var elapsed:=-1.
var time:=0.
var look:=0.
var target:=0.
var finger:=-2
var origin:Vector2
var start_look:=0.
var dragged:=false
var surface:=Node2D.new()
var marks:=PackedVector3Array()

func _ready() -> void:
	var win:=get_window()
	win.title="宝石工坊 · 红宝石生长"
	if not leave.has_connections():
		win.content_scale_size=SIZE
		win.size=SIZE*clampi(floori(DisplayServer.screen_get_usable_rect().size.y/344.),2,4)
		win.move_to_center()
	var grey:=ShaderMaterial.new()
	grey.shader=preload("res://shop/grey_room.gdshader")
	surface.material=grey
	add_child(surface)
	surface.draw.connect(draw_desk)
	add_child(ruby)
	add_child(tool)
	ruby.form(trial.doses,0.)
	tool.trial=trial
	var rng:=RandomNumberGenerator.new()
	rng.seed=7352
	for i in 112:
		marks.append(Seed.FOOT+Vector3(rng.randf_range(-10.,10.),0.,rng.randf_range(-12.,12.)))
	refresh()

func reset() -> void:
	trial=Trial.new()
	tool.trial=trial
	refill=REFILL
	elapsed=-1.
	target=0.
	ruby.form(0,0.)
	refresh()

func pour() -> void:
	if elapsed>=0. or refill<REFILL or not trial.available() or look>0.:return
	step=trial.doses
	elapsed=0.

# Test shortcut until the shop provides a real end-of-business event.
func next_day() -> void:
	if elapsed>=0. or trial.available() or trial.doses>=Seed.DOSES:return
	trial.next_day()
	refill=0.
	target=0.

func _process(dt:float) -> void:
	time+=dt
	if not dragged:look=move_toward(look,target,dt*1.24)
	refill=minf(REFILL,refill+dt)
	if elapsed>=0.:
		var previous:=elapsed
		elapsed+=dt
		if previous<CONTACT and elapsed>=CONTACT:
			trial.consume()
		var growth:=clampf((elapsed-CONTACT)/BLOOM,0.,1.)
		ruby.form(step,growth)
		if elapsed>=REST:elapsed=-1.
	refresh()

func refresh() -> void:
	# Start at the loupe. On pulling back, rejoin the shop's seated
	# camera with the same desk height, pitch and field of view.
	var close:=1.-smoothstep(0.,WIDE,look)
	lens.tilt(smoothstep(WIDE,1.,look))
	var angle:=lerpf(atan2(-lens.forward.y,lens.forward.z),deg_to_rad(55.),close)
	lens.forward=Vector3(0,-sin(angle),cos(angle))
	lens.down=Vector3(0,-cos(angle),-sin(angle))
	lens.inspect(Seed.CENTER,close)
	lens.focal*=1.+5.8*close*close
	var after:=elapsed-CONTACT
	var pulse:=0.
	if after>=0.:pulse=exp(-after*5.)+.19*sin(PI*clampf(after/BLOOM,0.,1.))
	ruby.project(lens,pulse)
	tool.visible=close>.03
	if tool.visible:
		update_tool(after)
		tool.queue_redraw()
	surface.queue_redraw()

func update_tool(after:float) -> void:
	var busy:=elapsed>=0.
	var back:=smoothstep(.36,.87,elapsed) if busy else 1.-smoothstep(0.,REFILL,refill)
	var advance:=smoothstep(0.,RELEASE,elapsed)*(1.-smoothstep(RELEASE,.58,elapsed))
	tool.show_tube=busy or trial.available()
	tool.busy=busy
	tool.shown=floori(ruby.maturity)
	tool.modulate.a=1.-smoothstep(0.,.18,look)
	tool.press=advance
	var withdrawn:=Vector2(60,-102)*back
	var home:=Vector2(108,82.+sin(time*2.5)*1.4+advance*7.)
	tool.nozzle=(home+withdrawn).round()
	tool.fill=1.-smoothstep(.03,RELEASE,elapsed)
	tool.impact=lens.project(ruby.tip)
	tool.sparkle=lens.project(ruby.gleam)
	tool.flash=sin(PI*clampf((after-BLOOM+.24)/.55,0.,1.))
	tool.ripple=clampf(after/.43,0.,1.)
	tool.strength=0.
	if not tool.show_tube:return
	if elapsed<RELEASE:
		tool.strength=(.60+.47*advance)*smoothstep(.16,REFILL,refill)
		tool.stretch=1.+.15*advance
		tool.bead=tool.nozzle+Vector2.DOWN*(4.+advance*4.)
	elif elapsed<CONTACT:
		var t:=(elapsed-RELEASE)/(CONTACT-RELEASE)
		tool.strength=1.
		tool.stretch=1.14-.25*sin(t*PI)
		tool.bead=Vector2(108,97.).lerp(tool.impact,t*t)
	elif after<.115:
		tool.strength=1.-after/.115
		tool.stretch=.72
		tool.bead=tool.impact

func draw_desk() -> void:
	surface.draw_rect(Rect2(Vector2.ZERO,SIZE),Color("ece9e3"))
	var edge:=roundi(lens.project(Lens.TRADE_BACK).y)
	if edge>0:
		surface.draw_rect(Rect2(0,0,216,edge),Color("e6e2dc"))
		var corner:=lens.project(Lens.ROOM_CORNER)
		surface.draw_rect(Rect2(0,0,corner.x,edge),Color("dedbd6"))
		surface.draw_rect(Rect2(216.-corner.x,0,corner.x,edge),Color("d4d2cf"))
	for i in marks.size():
		var p:=lens.project(marks[i]).round()
		if p.y<0. or p.y>320. or p.x< -16. or p.x>216.:continue
		var w:=maxf(1.,roundf((lens.project(marks[i]+Vector3.RIGHT*(.03+.025*(i%6)))-p).x))
		surface.draw_rect(Rect2(p.x,p.y,w,1),Color("cdc8c2",.5))
		surface.draw_rect(Rect2(p.x-1,p.y+1,w,1),Color("fcf6eb",.68))
	Counter.draw(surface,lens,edge)
	ruby.shadow(surface,lens,tool.flash)

func pointer(id:int,p:Vector2,down:bool,cancel:=false) -> void:
	if down and finger==-2:
		finger=id
		origin=p
		start_look=look
		dragged=false
	elif not down and id==finger:
		move(id,p)
		finger=-2
		if cancel:target=start_look
		elif dragged:target=0. if look<WIDE*.5 else (WIDE if look<.68 else 1.)
		elif look>.03:target=0.
		elif not trial.available() and Dropper.DAY_HIT.has_point(p) and Dropper.DAY_HIT.has_point(origin):
			next_day()
		else:pour()
		dragged=false

func move(id:int,p:Vector2) -> void:
	if id!=finger or elapsed>=0.:return
	if absf(origin.y-p.y)>7.:dragged=true
	if dragged:look=clampf(start_look+(origin.y-p.y)/155.,0.,1.)

func _input(e:InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo:
		match e.keycode:
			KEY_R:reset()
			KEY_SPACE:next_day()
			KEY_ENTER:pour()
			KEY_T,KEY_ESCAPE:
				if leave.has_connections():leave.emit()
				else:
					get_tree().set_meta("ruby_trial",trial)
					get_tree().change_scene_to_file("res://shop/grey_room.tscn")
			KEY_UP,KEY_DOWN:
				if elapsed<0.:target=1. if e.keycode==KEY_UP else 0.
	elif e is InputEventScreenTouch:pointer(e.index,e.position,e.pressed,e.canceled)
	elif e is InputEventScreenDrag:move(e.index,e.position)
	elif e.device!=InputEvent.DEVICE_ID_EMULATION:
		if e is InputEventMouseButton:
			if e.button_index==MOUSE_BUTTON_LEFT:pointer(-1,e.position,e.pressed)
			elif e.pressed and e.button_index==MOUSE_BUTTON_RIGHT and elapsed<0.:
				target=WIDE if target==0. else 0.
		elif e is InputEventMouseMotion:move(-1,e.position)
