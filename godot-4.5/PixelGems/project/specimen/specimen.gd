extends Node2D

const Art = preload("res://gallery/gem_art.gd")
const Cuts = preload("res://gallery/cuts.gd")
const Glass = preload("res://gallery/gem.gdshader")
const HostRock = preload("res://specimen/kimberlite.gdshader")
const SIZE := Vector2i(216, 222)
const PIXELS := 69.
const RADIUS := .806
const GEM_CENTER := Vector3(-.075, -.25, .27)
const RAW_GLOSS := .24
const STONE = ["201f33", "33324b", "424864", "596180", "6d7d9d", "909fbf", "b1c3db", "d0e2fa", "eef8ff"]
var art := Art.new()
var rock := ShaderMaterial.new()
var crystal := ShaderMaterial.new()
var layer := ColorRect.new()
var phase := 0.
var yaw := 0.
var tilt := 0.
var automatic := true
var dragging := false
var preview_only := false

func _ready() -> void:
	if not preview_only:
		var win := get_window()
		win.content_scale_size = SIZE
		win.size = SIZE * (3 if DisplayServer.screen_get_usable_rect().size.y > 740 else 2)
		win.move_to_center()
		win.title = "钻石原石 · 拖动旋转　双击恢复　空格透视　回车取石"
		win.focus_exited.connect(_release)
	else:
		set_process(false)
		set_process_input(false)
	setup()
	pose(0.)

func _release() -> void:
	dragging = false
	rock.set_shader_parameter("see_inside", false)

func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.keycode == KEY_ENTER and event.pressed and not event.echo:
		get_tree().set_meta("take_diamond",true)
		get_tree().change_scene_to_file("res://workshop/grind.tscn")
		return
	if event is InputEventKey and event.keycode == KEY_SPACE:
		rock.set_shader_parameter("see_inside", event.pressed)
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		dragging = event.pressed and not event.double_click
		if event.pressed:
			automatic = event.double_click
	elif event is InputEventMouseMotion and dragging:
		yaw += event.relative.x * .018
		tilt = clampf(tilt - event.relative.y * .014, -.55, .15)

func _process(delta: float) -> void:
	if automatic:
		phase = fposmod(phase + TAU * delta / 8., TAU)
	pose(phase)

func setup() -> void:
	var rays := Cuts.new()
	crystal.shader = Glass
	rock.shader = HostRock
	rays.configure(crystal, 3)
	# Use a darker step of the diamond palette below the frost-white ridges.
	var tones: PackedColorArray = crystal.get_shader_parameter("ramp")
	for i in range(6, 1, -1):
		tones[i] = tones[i].lerp(tones[i - 1], .73)
	crystal.set_shader_parameter("ramp", tones)
	rays.faces.clear()
	for z in [1., -1.]:
		for x in [-1., 1.]:
			for y in [-1., 1.]:
				rays.plane(Vector2(x, y), z, 1.02)
	# Eight natural faces, narrow bevels and small chipped corners.
	for x in [-1., 1.]:
		for y in [-1., 1.]:
			rays.plane(Vector2(x, y), 0., .978)
			rays.plane(Vector2(x, 0.), y, .968)
			rays.plane(Vector2(0., x), y, .985)
		rays.plane(Vector2(x, 0.), 0., .904)
		rays.plane(Vector2(0., x), 0., .94)
		rays.plane(Vector2.ZERO, x, .921)
	var count := rays.faces.size()
	rays.faces.resize(Cuts.MAX_PLANES)
	for mat in [crystal, rock]:
		mat.set_shader_parameter("planes", rays.faces)
		mat.set_shader_parameter("count", count)
		mat.set_shader_parameter("scale_px", RADIUS*PIXELS)
	crystal.set_shader_parameter("workshop", true)
	var gloss := PackedFloat32Array()
	gloss.resize(57)
	# Keep the workshop's matte finish dominant even on the broad crystal faces.
	gloss.fill(RAW_GLOSS)
	crystal.set_shader_parameter("facet_gloss", gloss)
	var colors := PackedColorArray()
	for hex in STONE: colors.append(Color(hex))
	rock.set_shader_parameter("land", colors)
	rock.set_shader_parameter("size_px", PIXELS)
	# Draw the crystal first, then the host rock and its contact shadow.
	layer.size = Vector2(172, 152)
	layer.material = crystal
	add_child(layer)
	var host := ColorRect.new()
	host.size = Vector2(216, 178)
	host.material = rock
	add_child(host)

func pose(t: float) -> void:
	if automatic:
		tilt = -.245 + .133*cos(t)
		yaw = .04 + .715*sin(t)
	var rot := Basis(Vector3.BACK, -.04+.03*sin(t)) * Basis(Vector3.RIGHT, tilt) * Basis(Vector3.UP, yaw)
	var gem := Basis(Vector3.BACK, -.223)*Basis(Vector3.RIGHT, .202)*Basis(Vector3.UP, .41)
	var origin := Vector2(108, 81.+1.5*sin(t*2.))
	var delta := rot*GEM_CENTER
	var pivot := (origin+Vector2(delta.x, delta.y)*PIXELS).round()
	layer.position = pivot-Vector2(86, 68)
	for mat in [crystal, rock]:
		mat.set_shader_parameter("view_to_cut", (rot*gem).transposed())
		mat.set_shader_parameter("phase", t)
	rock.set_shader_parameter("eye_to_rock", rot.transposed())
	rock.set_shader_parameter("origin", origin)
	rock.set_shader_parameter("gem_pos", Vector3(pivot.x, pivot.y, delta.z))

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, SIZE), Art.PAPER)
	var txt := "钻石原石"
	for j in txt.length():
		draw_string(art.font, Vector2(108-9*txt.length()+18*j, 193), txt[j], HORIZONTAL_ALIGNMENT_CENTER, 18, 15, Art.INK)
	var title := "DIAMOND"
	var tone := Color(Cuts.GEMS[3].ramp[2])
	for x in [75, 130]: draw_rect(Rect2(x, 202, 11, 1), tone)
	for i in title.length():
		var rows: Array = Art.LETTERS[title[i]]
		for y in 5:
			for x in 4:
				if rows[y] & (8>>x): draw_rect(Rect2(91+i*5+x, 200+y, 1, 1), tone)
