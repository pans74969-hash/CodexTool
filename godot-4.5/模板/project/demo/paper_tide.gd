extends Control
## Self-contained touch and mouse example. Remove PaperTide from main.tscn to start empty.

const HORIZON := 0.45
const SUN_X := 0.64
const INK := Color("16344c")

@export_range(1.0, 8.0) var sail_speed := 2.4
var _time := 0.0
var _boat := Vector2(0.42, 0.69)
var _destination := _boat
var _ripple_age := 2.0
var _hint_alpha := 1.0
var _sky := GradientTexture2D.new()
var _water := GradientTexture2D.new()
var _font := SystemFont.new()


func _ready() -> void:
	_font.font_names = PackedStringArray(["Microsoft YaHei UI", "Microsoft YaHei", "SimHei"])
	_set_gradient(_sky, [Color("578fa4"), Color("eac2b5"), Color("ffac83"), Color("ffe5ab")])
	_set_gradient(_water, [Color("fcb696"), Color("5688a1"), Color("285c78"), Color("102e47")])


func _set_gradient(texture: GradientTexture2D, colors: PackedColorArray) -> void:
	var gradient := Gradient.new()
	gradient.offsets = PackedFloat32Array([0.0, 0.33, 0.67, 1.0])
	gradient.colors = colors
	texture.gradient = gradient
	texture.fill_to = Vector2.DOWN
	texture.height = 512


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		if not event.pressed or event.button_index != MOUSE_BUTTON_LEFT:
			return
	elif event is InputEventScreenTouch:
		if not event.pressed or event.index != 0:
			return
	else:
		return
	if event.device == InputEvent.DEVICE_ID_EMULATION:
		return
	var point: Vector2 = event.position / size
	_destination = point.clamp(Vector2(0.18, HORIZON + 0.10), Vector2(0.82, 0.88))
	_ripple_age = 0.0


func _process(delta: float) -> void:
	_time += delta
	_ripple_age += delta
	_boat = _boat.lerp(_destination, 1.0 - exp(-sail_speed * delta))
	if _ripple_age < 1.8:
		_hint_alpha = maxf(0.0, _hint_alpha - 3.0 * delta)
	queue_redraw()


func _draw() -> void:
	var w := size.x
	var h := size.y
	var unit := minf(w, h * 0.6)
	var coast := h * HORIZON
	var sun := Vector2(w * SUN_X, coast - unit * 0.19)
	draw_texture_rect(_sky, Rect2(0, 0, w, coast), false)
	for i in range(7, 0, -1):
		draw_circle(sun, unit * (0.14 + i * 0.026), Color(1, 0.88, 0.57, 0.055))
	draw_circle(sun, unit * 0.14, Color("fff1be"), true, -1, true)
	for i in 3:
		var bird := Vector2(w * 0.24 + i * 51, coast - unit * 0.39 + sin(i * 2.5) * 32)
		var wing := Vector2(18 - i * 2, -7 + sin(_time * 2.6 + i) * 4)
		var bend := Vector2(wing.x * 0.46, wing.y * 0.85)
		var mirror := Vector2(-1, 1)
		draw_polyline([bird + wing * mirror, bird + bend * mirror, bird, bird + bend, bird + wing], INK, 3, true)
	# Layered headlands, farthest first.
	_ridge([0.22, 0.35, 0.23, 0.28, 0.19, 0.06, 0.13, 0.05, 0.16, 0.25], Color("ce7973"))
	_ridge([0.24, 0.18, 0.21, 0.13, 0.11, 0.04, 0.00, 0.12, 0.17], Color("915e71"))
	_ridge([0.19, 0.11, 0.09, 0.03, 0.0, 0.0, 0.0, 0.03, 0.05, 0.12], Color("4e506a"))
	draw_texture_rect(_water, Rect2(0, coast, w, h - coast), false)
	for i in 76:
		var t := (i + 1.0) / 76.0
		var offset := sin(i * 11.8 + _time) * (0.05 + t * 0.13)
		var center := Vector2(sun.x + unit * offset, coast + h * 0.46 * t * t)
		var ray := Vector2.RIGHT * unit * (0.058 + sin(i * 2.8 + _time) * 0.046)
		draw_line(center - ray, center + ray, Color(1, 0.89, 0.64, 0.84 * (1.0 - t)), 1.0 + t * 4, true)
	for i in 36:
		var wave := Vector2(fposmod(i * 0.618 + 0.015 * sin(_time + i), 1.0), HORIZON + 0.016 * i)
		draw_line(wave * size, wave * size + Vector2(23 + i, 0), Color(0.9, 1, 1, 0.18), 2, true)
	if _ripple_age < 1.2:
		draw_set_transform(_destination * size, 0, Vector2(1, 0.34))
		draw_arc(Vector2.ZERO, 10 + _ripple_age * 115, 0, TAU, 48, Color(1, 1, 1, 0.8 - _ripple_age * 0.66), 3, true)
	_draw_boat(unit)
	draw_set_transform(Vector2.ZERO)
	if _hint_alpha > 0.0:
		draw_string(_font, Vector2(0, h * 0.89), "轻点水面，移动纸船", HORIZONTAL_ALIGNMENT_CENTER, w, 27, Color(0.89, 0.97, 1, _hint_alpha))


func _ridge(heights: Array, color: Color) -> void:
	var points := PackedVector2Array()
	var y := size.y * HORIZON
	for i in heights.size():
		points.append(Vector2(size.x * i / (heights.size() - 1), y - heights[i] * minf(size.x, size.y * 0.6)))
	points.append(Vector2(size.x, y + 1))
	points.append(Vector2(0, y + 1))
	draw_colored_polygon(points, color)


func _draw_boat(unit: float) -> void:
	var pos := _boat * size + Vector2(0, 5 * sin(_time * 1.8))
	var scale_factor := unit / 720.0 * (0.4 + _boat.y)
	draw_set_transform(pos, 0, Vector2(scale_factor, scale_factor * 0.15))
	draw_circle(Vector2.ZERO, 116, Color(0.03, 0.15, 0.27, 0.4))
	var tilt := sin(_time * 1.9) * 0.043 + (_destination.x - _boat.x) * 0.25
	draw_set_transform(pos, tilt, Vector2.ONE * scale_factor)
	var left := Vector2(-118, -69)
	var tip := Vector2(-20, -170)
	var right := Vector2(122, -80)
	var heel := Vector2(-68, 0)
	var fold := heel.lerp(right, 0.46)
	draw_colored_polygon([left, tip, fold], Color("f27059"))
	draw_colored_polygon([tip, heel.lerp(right, 0.77), fold], Color("fff4ce"))
	draw_colored_polygon([left, fold, heel], Color("ffbe83"))
	draw_colored_polygon([heel, right, Vector2(65, 0)], Color("fff0d9"))
