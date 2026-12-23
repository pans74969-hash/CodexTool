extends Node2D

# Camera space uses positive Y down and positive Z towards the viewer.
const LENGTH := 10.08
const FPS := 30
const LIMIT := 48
# Stepped crown and pavilion. Each tier follows its parent cut, keeping the
# outer girdle, cut timing and camera track fixed for the comparison.
const TIERS := [
	# parent index, radial offset, slope
	[0, 1.437, 2.40], [1, 1.437, 2.40], [4, 1.437, 2.40], [5, 1.437, 2.40],
	[2, 1.00, -0.57], [3, 1.00, -0.57],
	[6, 1.00, -0.57], [7, 1.00, -0.57],
	[10, 1.359, 1.72], [11, 1.359, 1.72], [12, 1.359, 1.72], [13, 1.359, 1.72],
	[0, 1.019, .9], [1, 1.019, .9],
]
const CUTS := [
	# second, outward azimuth, radial distance at z = 0, z coefficient
	[1.16, 0, 1.067, 1.17], [1.60, 180, 1.067, 1.17],
	[1.94, 0, 1.067, -1.215], [2.10, 180, 1.067, -1.215],
	[2.26, 270, 1.067, 1.17], [2.59, 90, 1.067, 1.17],
	[2.85, 270, 1.067, -1.245], [3.04, 90, 1.067, -1.245],
	[3.28, 270, 1.00, 0.0], [3.44, 90, 1.00, 0.0],
	[3.60, 45, 1.126, 0.75], [3.77, 225, 1.126, 0.75],
	[3.94, 135, 1.126, 0.75], [4.11, 315, 1.126, 0.75],
	[4.25, 180, 1.00, 0.0], [4.34, 0, 1.00, 0.0],
	[4.46, 180, 1.00, 0.64], [4.57, 0, 1.00, 0.64],
	[4.68, 270, 1.00, 0.64], [4.80, 90, 1.00, 0.64],
	[4.94, 225, 1.126, -1.10], [5.04, 315, 1.126, -1.10],
	[5.13, 135, 1.126, -1.10], [5.22, 45, 1.126, -1.10],
	[5.33, 225, 1.126, 0.86], [5.45, 315, 1.126, 0.86],
	[5.57, 135, 1.126, 0.86], [5.69, 45, 1.126, 0.86],
	[5.88, 0, 0.364, 1.0], # table
]

@onready var solid: ShaderMaterial = $Facets/Solid.material
@onready var finish: ShaderMaterial = $Print.material
var planes := PackedVector4Array()
var elapsed := 0.0
var paused := false
var capture := ""
var frame := 0
var last_frame := -1
var inspection := 0
var end_frame := roundi(LENGTH * FPS)

func _ready() -> void:
	get_window().title = "海蓝宝 · Aquamarine　G 宝石图鉴"
	assert(CUTS.size() + TIERS.size() <= LIMIT)
	planes.resize(LIMIT)
	$Facets.transparent_bg = true
	$Caption.draw.connect(draw_caption)
	$Caption.queue_redraw()
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--from-frame="):
			elapsed = clampi(arg.get_slice("=", 1).to_int(), 0, end_frame - 1) / float(FPS)
		if arg.begins_with("--until-frame="):
			end_frame = clampi(arg.get_slice("=", 1).to_int(), 1, roundi(LENGTH * FPS))
		if arg.begins_with("--inspect="):
			inspection = clampi(arg.get_slice("=", 1).to_int(), 0, 2)
		if arg.begins_with("--capture="):
			capture = arg.trim_prefix("--capture=")
			DirAccess.make_dir_recursive_absolute(capture)
		if arg.begins_with("--time="):
			elapsed = arg.trim_prefix("--time=").to_float()
			paused = true
	if not capture.is_empty():
		frame = roundi(elapsed * FPS)
		RenderingServer.frame_post_draw.connect(save_frame)
	set_inspection(inspection)
	show_time(elapsed)

func set_inspection(mode: int) -> void:
	inspection = mode
	solid.set_shader_parameter("inspection", mode)
	finish.set_shader_parameter("inspection", mode)

func save_frame() -> void:
	var path := capture.path_join("%03d.png" % frame)
	var error := get_viewport().get_texture().get_image().save_png(path)
	if error != OK:
		push_error("Cannot save " + path)
		get_tree().quit(1)
		return
	frame += 1
	if paused or frame >= end_frame:
		RenderingServer.frame_post_draw.disconnect(save_frame)
		get_tree().quit()

func _process(delta: float) -> void:
	if not capture.is_empty():
		elapsed = float(frame) / FPS
	elif not paused:
		elapsed = fposmod(elapsed + delta, LENGTH)
	var current := floori(elapsed * FPS + 0.00001)
	if current != last_frame:
		show_time(float(current) / FPS)
		last_frame = current

func show_time(t: float) -> void:
	var count := 0
	var flash := -1
	for cut in CUTS:
		var dt: float = t - cut[0]
		if dt < 0.0:
			break
		var a := deg_to_rad(float(cut[1]))
		var n := Vector3(cos(a), sin(a), cut[3])
		if count == CUTS.size() - 1:
			n = Vector3.BACK
		# Slide the cutting plane through the old solid, sealing the exposed face.
		var duration := 0.22 if count == 0 else 0.104
		var offset: float = cut[2] + (1.36 * n.length() - cut[2]) * pow(1.0 - clampf(dt / duration, 0.0, 1.0), 2.0)
		planes[count] = Vector4(n.x,n.y,n.z,offset)
		if dt < (0.17 if count < 14 else 0.098) or (count == CUTS.size() - 1 and t < 6.79):
			flash = count
		count += 1
	if count == CUTS.size():
		var opening := 0.9 * (1.0 - smoothstep(6.06, 6.65, t))
		for tier in TIERS:
			var parent := planes[tier[0]]
			planes[count] = Vector4(parent.x, parent.y, tier[2], tier[1] + opening)
			count += 1
	# A shallow turn keeps the table visible while the two large reflections separate.
	var turn := smoothstep(8.17,11.44,t) * 1.41
	var roll := 0.017 * sin(t * 2.0) - turn
	var pitch := 0.34 + 0.035 * sin(t * 2.0) - 0.17 * turn
	pitch -= .025 * smoothstep(1.32,1.87,t) * (1.0-smoothstep(2.24,2.72,t))
	var yaw := -0.11 * (1.0 - smoothstep(1.16,1.84,t)) + 0.37 * turn
	yaw += 0.016 * sin(t * 3.3) * smoothstep(6.62,7.56,t)
	var pose := Basis(Vector3.FORWARD, -roll) * Basis(Vector3.RIGHT,pitch) * Basis(Vector3.UP,yaw)
	var center := Vector2(102.5, 122.5 - 2.9 * cos(3.18 * t))
	center.y = lerpf(center.y,122.7 + 2.8 * cos(3.17*(t-7.92)) - 2.8*turn,smoothstep(6.6,7.43,t))
	var shine := smoothstep(6.06,6.66,t) * (1.0 - smoothstep(6.70,7.46,t))
	solid.set_shader_parameter("planes",planes)
	solid.set_shader_parameter("plane_count",count)
	solid.set_shader_parameter("fresh_face",flash)
	solid.set_shader_parameter("world_to_stone",pose.inverse())
	solid.set_shader_parameter("center",center)
	solid.set_shader_parameter("radius",46.2 + 2.7 * turn)
	solid.set_shader_parameter("polished",t >= 6.72)
	finish.set_shader_parameter("glare",shine)
	finish.set_shader_parameter("time_sec",t)
	finish.set_shader_parameter("turn",turn)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed:
		match event.keycode:
			KEY_G:
				if not event.echo:
					get_tree().change_scene_to_file("res://gallery/gallery.tscn")
			KEY_D:
				if not event.echo:
					set_inspection((inspection + 1) % 3)
			KEY_SPACE: paused = not paused
			KEY_R:
				elapsed = 0.0
				paused = false
			KEY_LEFT, KEY_RIGHT:
				paused = true
				elapsed = fposmod(elapsed + (1.0 if event.keycode == KEY_RIGHT else -1.0) / FPS, LENGTH)
	elif event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		if event.pressed:
			paused = not paused
	elif event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
		paused = true
		elapsed = clampf(event.position.x / 216.0,0.0,0.999) * LENGTH

func draw_caption() -> void:
	var ink := Color("2a2926")
	var blue := Color("459ebb")
	# 14 px hand-set mineral label, with a small 5 px Latin and chemical legend.
	var glyphs := [
		[0x0820,0x2420,0x13ff,0x0440,0x0880,0x21fc,0x1124,0x0124,0x0fff,0x0924,0x1124,0x11fe,0x2004,0x201c],
		[0x0210,0x3fff,0x0210,0x1040,0x1240,0x13fe,0x12a0,0x1110,0x0000,0x1ffc,0x1244,0x1244,0x1244,0x3fff],
		[0x0100,0x0080,0x3fff,0x2001,0x0000,0x1ffe,0x0080,0x0080,0x0ffc,0x0080,0x0090,0x0088,0x0080,0x3fff]
	]
	for i in 3:
		for y in 14:
			for x in 14:
				if glyphs[i][y] & (1 << (13 - x)):
					$Caption.draw_rect(Rect2(22+16*i+x,24+y,1,1),Color("686660"))
					$Caption.draw_rect(Rect2(21+16*i+x,24+y,1,1),ink)
	$Caption.draw_rect(Rect2(21,42,46,1),blue)
	small_text("Aquamarine",47,Color("585652"))
	small_text("Be3Al2Si6O18",58,blue)

func small_text(value: String, y: int, color: Color) -> void:
	var glyph := {
		"A":[2,5,7,5,5],"q":[0,3,5,3,1,1],"u":[0,5,5,5,7],"a":[0,6,3,5,3],
		"m":[0,27,21,21,21],"r":[0,5,6,4,4],"i":[1,0,1,1,1],"n":[0,6,5,5,5],
		"e":[0,2,5,6,3],"B":[6,5,6,5,6],"l":[2,2,2,2,1],"S":[3,4,2,1,6],
		"O":[2,5,5,5,2],"3":[6,1,2,1,6],"2":[6,1,2,4,7],"6":[3,4,6,5,2],"1":[2,6,2,2,7],"8":[2,5,2,5,2]
	}
	var x := 21
	for c in value:
		var width := 5 if c == "m" else (1 if c == "i" else 3)
		for row in glyph[c].size():
			for col in width:
				if glyph[c][row] & (1 << (width-1-col)):
					$Caption.draw_rect(Rect2(x+col,y+row+(1 if c.is_valid_int() else 0),1,1),color)
		x += width+1
