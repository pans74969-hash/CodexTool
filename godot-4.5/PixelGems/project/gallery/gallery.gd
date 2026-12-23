extends Node2D

const Cuts = preload("res://gallery/cuts.gd")
const Glass = preload("res://gallery/gem.gdshader")
const CARD := Vector2i(172,198)
const SIZE := CARD * 2
const CYCLE := 6.
const STEPS := 144
const PAPER := Color("ece9e3")
const INK := Color("302b38")
const RULE := Color("d4cdc4")

var cards: Array[Node2D] = []
var crystal: Array[ShaderMaterial] = []
var font := SystemFont.new()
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
		if arg.begins_with("--frames="): output = arg.trim_prefix("--frames=")
		if arg.begins_with("--stride="): stride = maxi(1, arg.get_slice("=",1).to_int())
	if output.is_empty():
		win.size = SIZE * 2
		win.move_to_center()
	else:
		DirAccess.make_dir_recursive_absolute(output)
		RenderingServer.frame_post_draw.connect(capture)
	win.title = "宝石图鉴 · 单击放大或返回　拖动旋转　空格暂停　G 海蓝宝"
	font.font_names = PackedStringArray(["Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", "SimHei"])
	font.font_weight = 500
	font.antialiasing = TextServer.FONT_ANTIALIASING_NONE
	font.hinting = TextServer.HINTING_NORMAL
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
		card.draw.connect(caption.bind(card,i))
		card.queue_redraw()
	show_card(-1)
	pose(0.)

func show_card(index: int) -> void:
	selection = index
	for i in cards.size():
		cards[i].visible = index<0 or index==i
		cards[i].scale = Vector2.ONE * (1 if index<0 else 2)
		cards[i].position = Vector2(CARD.x*(i%2),CARD.y*(i/2)) if index<0 else Vector2.ZERO
	queue_redraw()

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO,SIZE),PAPER)
	if selection<0:
		for x in [0,1]:
			draw_rect(Rect2(16+x*CARD.x,198,140,1),RULE)

func caption(card: Node2D, index: int) -> void:
	var gem: Dictionary = Cuts.GEMS[index]
	var tone := Color(gem.ramp[2])
	var label: String = gem.name
	for i in label.length():
		var x := CARD.x/2-9*label.length()+i*18
		card.draw_string(font,Vector2(x,169),label[i],HORIZONTAL_ALIGNMENT_CENTER,18,15,INK)
	var title: String = gem.latin
	var width := title.length()*5 - 1
	var left := floori((CARD.x-width)*.5)
	for x in [left-16,left+width+5]:
		card.draw_rect(Rect2(x,178,11,1),tone)
	for i in title.length():
		var rows: Array = LETTERS[title[i]]
		for y in 5:
			for x in 4:
				if rows[y] & (8 >> x):
					card.draw_rect(Rect2(left+i*5+x,176+y,1,1),tone)

func pose(t: float) -> void:
	for i in cards.size():
		var gem: Dictionary = Cuts.GEMS[i]
		var shift := [0.,1.82,3.43,5.1][i] as float
		var p: Vector3 = gem.tilt + gem.motion * Vector3(
			sin(2.*t+shift),sin(t+.42*shift),sin(t+shift))
		var rot := Basis(Vector3.BACK,p.z) * Basis(Vector3.RIGHT,p.x) * Basis(Vector3.UP,p.y)
		crystal[i].set_shader_parameter("view_to_cut",rot.transposed())
		crystal[i].set_shader_parameter("phase",t+shift)

func _process(delta: float) -> void:
	if not output.is_empty():
		angle = TAU*frame/STEPS
	elif not paused and not dragging:
		angle = fposmod(angle+TAU*delta/CYCLE,TAU)
	pose(angle)

func capture() -> void:
	var file := output.path_join("%03d.png" % frame)
	if get_viewport().get_texture().get_image().save_png(file)!=OK:
		push_error("Cannot save " + file)
		get_tree().quit(1)
		return
	frame += stride
	if frame>=STEPS:
		RenderingServer.frame_post_draw.disconnect(capture)
		get_tree().quit()

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		match event.keycode:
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
				angle += (1. if event.keycode==KEY_RIGHT else -1.)*TAU/STEPS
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
		if moved: angle=prev_angle+TAU*(event.position.x-press_at.x)/SIZE.x

const LETTERS := {
	"A":[6,9,15,9,9], "B":[14,9,14,9,14], "D":[14,9,9,9,14], "E":[15,8,14,8,15],
	"H":[9,9,15,9,9], "I":[14,4,4,4,14], "L":[8,8,8,8,15], "M":[9,15,15,9,9],
	"N":[9,13,15,11,9], "O":[6,9,9,9,6], "R":[14,9,14,10,9], "S":[7,8,6,1,14],
	"T":[14,4,4,4,4], "U":[9,9,9,9,6], "Y":[9,9,6,4,4]
}
