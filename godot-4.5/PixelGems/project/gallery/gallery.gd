extends Node2D

const Cuts = preload("res://gallery/cuts.gd")
const Glass = preload("res://gallery/gem.gdshader")
const Sequence = preload("res://gallery/cut_sequence.gd")
const CARD := Vector2i(172,198)
const SIZE := CARD * 2
const CYCLE := 6.
const STEPS := 144
const Art = preload("res://gallery/gem_art.gd")

var cards: Array[Node2D] = []
var crystal: Array[ShaderMaterial] = []
var sequences: Array[Sequence] = []
var cutting := false
var cycle := CYCLE
var steps := STEPS
var art := Art.new()
var selection := -1
var paused := false
var angle := 0.
var dragging := false
var moved := false
var press_at := Vector2.ZERO
var prev_angle := 0.
var output := ""
var frame := 0
var stride := 1
var old_size := Vector2i.ZERO

func _ready() -> void:
	var win := get_window()
	old_size = win.size
	win.content_scale_size = SIZE
	for arg in OS.get_cmdline_user_args():
		if arg=="--cut": cutting = true
		if arg.begins_with("--frames="): output = arg.trim_prefix("--frames=")
		if arg.begins_with("--stride="): stride = maxi(1, arg.get_slice("=",1).to_int())
	if output.is_empty():
		win.size = SIZE * 2
		win.move_to_center()
	else:
		DirAccess.make_dir_recursive_absolute(output)
		RenderingServer.frame_post_draw.connect(capture)
	for i in Cuts.GEMS.size():
		var card := Node2D.new()
		add_child(card)
		cards.append(card)
		var body := ColorRect.new()
		body.size = Vector2(CARD.x,152)
		body.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var mat := ShaderMaterial.new()
		mat.shader = Glass
		Cuts.new().configure(mat,i)
		mat.set_shader_parameter("scale_px",Cuts.GEMS[i].size)
		crystal.append(mat)
		body.material = mat
		card.add_child(body)
		var particles := Node2D.new()
		card.add_child(particles)
		sequences.append(Sequence.new(mat,i,Cuts.GEMS[i],particles))
		card.draw.connect(art.caption.bind(card,i))
		card.queue_redraw()
	show_card(-1)
	set_cutting(cutting)

func set_cutting(enabled: bool) -> void:
	cutting = enabled
	cycle = Sequence.SECONDS if cutting else CYCLE
	steps = roundi(cycle*STEPS/CYCLE)
	paused = false
	dragging = false
	angle = 0.
	get_window().title = ("宝石切削 · C 看成品　R 重播" if cutting else "宝石图鉴 · C 看切削") + "　单击放大　拖动进度　空格暂停　G 海蓝宝"
	pose(0.)

func show_card(index: int) -> void:
	selection = index
	for i in cards.size():
		cards[i].visible = index<0 or index==i
		cards[i].scale = Vector2.ONE * (1 if index<0 else 2)
		cards[i].position = Vector2(CARD.x*(i%2),CARD.y*(i/2)) if index<0 else Vector2.ZERO
	queue_redraw()

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO,SIZE),Art.PAPER)
	if selection<0:
		for x in [0,1]:
			draw_rect(Rect2(16+x*CARD.x,198,140,1),Art.RULE)

func pose(t: float) -> void:
	var sec := t*cycle/TAU if cutting else -1.
	var show := (sec-Sequence.POLISH_END)*TAU/CYCLE if cutting else t
	for i in cards.size():
		var shift: float = Art.SHIFTS[i]
		var rot := Art.orientation(i,show)
		if cutting:
			rot = sequences[i].pose(sec,rot)
		if cutting or t==0.:
			sequences[i].update(sec,rot,show+shift)
		crystal[i].set_shader_parameter("view_to_cut",rot.transposed())
		crystal[i].set_shader_parameter("phase",show+shift)

func _process(delta: float) -> void:
	if not output.is_empty():
		angle = TAU*frame/steps
	elif not paused and not dragging:
		angle = fposmod(angle+TAU*delta/cycle,TAU)
	pose(angle)

func capture() -> void:
	var file := output.path_join("%03d.png" % frame)
	if get_viewport().get_texture().get_image().save_png(file)!=OK:
		push_error("Cannot save " + file)
		get_tree().quit(1)
		return
	frame += stride
	if frame>=steps:
		RenderingServer.frame_post_draw.disconnect(capture)
		get_tree().quit()

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		match event.keycode:
			KEY_C:
				if not event.echo: set_cutting(not cutting)
			KEY_R: set_cutting(cutting)
			KEY_SPACE: paused = not paused
			KEY_G:
				if event.echo: return
				get_window().content_scale_size = Vector2i(216,288)
				get_window().size = old_size
				get_window().move_to_center()
				get_tree().change_scene_to_file("res://main.tscn")
			KEY_ESCAPE: show_card(-1)
			KEY_1,KEY_2,KEY_3,KEY_4: show_card(event.keycode-KEY_1)
			KEY_LEFT,KEY_RIGHT:
				paused = true
				angle = fposmod(angle+(1. if event.keycode==KEY_RIGHT else -1.)*TAU/steps,TAU)
	elif event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT:
		dragging = event.pressed
		if dragging:
			moved = false
			press_at = event.position
			prev_angle = angle
		elif not moved and Rect2(Vector2.ZERO,SIZE).has_point(event.position):
			var pos := Vector2i(event.position)
			show_card(pos.x/CARD.x+2*(pos.y/CARD.y) if selection<0 else -1)
	elif dragging and event is InputEventMouseMotion:
		if absf(event.position.x-press_at.x)>2.: moved=true
		if moved: angle=fposmod(prev_angle+TAU*(event.position.x-press_at.x)/SIZE.x,TAU)
