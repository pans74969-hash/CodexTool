extends Node2D

const Art = preload("res://gallery/gem_art.gd")
const Rock = preload("res://specimen/rock_gallery.gdshader")
const Specimen = preload("res://specimen/specimen.tscn")

const NAMES := ["金伯利岩", "钾镁煌斑岩", "榴辉岩", "橄榄岩", "花岗岩", "石灰岩"]
const LABELS := ["KIMBERLITE", "LAMPROITE", "ECLOGITE", "PERIDOTITE", "GRANITE", "LIMESTONE"]
const LETTERS := {"C":[7,8,8,8,7], "G":[7,8,11,9,7], "K":[9,10,12,10,9], "P":[14,9,14,8,8], "X":[9,9,6,9,9]}
const SIZE := Vector2i(648, 444)
const CARD := Vector2i(216, 222)
const SCALES := [67., 63., 66., 66., 64., 66.]
const ROLLS := [-.035, -.05, -.04, -.11, .015, -.04]
const BIAS := [.03, -.115, .12, .16, .04, -.08]
# The three ramps describe the rock matrix, main grains and fine inclusions.
const BASE := [
	"201f33 33324b 424864 596180 6d7d9d 909fbf b1c3db d0e2fa eef8ff",
	"281e31 402637 583041 774243 95544a b7704c d89462 efb678 ffdb96",
	"172238 15313d 144448 1c5f58 25806b 4ca47b 78c895 ace1a8 e0f4c9",
	"202239 28333a 354838 506133 698334 91a842 b5ca55 cfe379 f6f6b3",
	"33253b 573a50 775060 99656c b97979 d99284 efae96 f8c9af fde2c5",
	"433947 665358 887169 a28d7d bfa78b d6c09f ebd6b1 f9e9c9 fff8e7",
]
const GRAINS := [
	"263143 344350 526261 6a826c 88a37d aac28b cddba5 e1ebb9 faf3ce",
	"392632 543536 705342 927044 ae9051 c9aa67 dec684 efdf9d fff3c3",
	"360e30 5c1136 841237 a91d42 cc274b eb415c ff6a7c ffabb0 fff2d8",
	"2b3030 373f35 525830 717131 928f33 b0b037 d7d855 e8ec88 fffdbc",
	"363049 50465c 696074 898193 a5a0ae c1c1c8 d7dbdf edeae6 fffbee",
	"635257 856b65 9f826c bc9873 d6af82 e6c599 f4d9ac f8e5c3 fff7da",
]
const ACCENTS := [
	"201f33 33324b 424864 596180 6d7d9d 909fbf b1c3db d0e2fa eef8ff",
	"51322c 71412d 914c2b b7622d d78032 f4a336 ffc55a ffe593 fff5c9",
	"25344b 30525c 3e6c73 56957c 7bb797 a4cfb1 c5dfc5 e1ebd8 fcfbef",
	"101b2a 172834 203839 2b4d40 42653d 57804b 78a551 a9c66c dce887",
	"161426 242036 342d43 42364b 4a4658 5a5262 6e6772 84808e a7a0ab",
	"433947 665358 887169 a28d7d bfa78b d6c09f ebd6b1 f9e9c9 fff8e7",
]

const TRACES := ["金伯利岩", "含镁铝榴石", "含铬透辉石", "含铬铁矿", "多种指示矿物", "钻石外露"]
const MINERALS := ["KIMBERLITE", "PYROPE", "CHROME DIOPSIDE", "CHROMITE", "MIXED", "DIAMOND"]
const TRACERS := [
	"340e30 560f36 811047 a21452 c72167 e73178 fa6594 ffa6be fff1de",
	"092b2b 044033 006745 008c55 12af62 39d77b 79ee99 b3f9bc e5ffdb",
	"0c0c18 141421 202031 2b2a3d 353449 4c4b62 6a6a80 9698ac d8dfeb",
]
const TONES := ["596180","a21452","008c55","353449","665387","576897"]

var art := Art.new()
var mats: Array[ShaderMaterial] = []
var bodies: Array[ColorRect] = []
var diamond := Specimen.instantiate()
var legend := Node2D.new()
var traces := false
var phase := 0.
var paused := false
var preview_only := false
var dragging := false
var start_x := 0.
var yaw_offset := 0.

func palette(ramp: String) -> PackedColorArray:
	var colors := PackedColorArray()
	for hex in ramp.split(" "):
		colors.append(Color(hex))
	return colors

func _ready() -> void:
	if preview_only:
		set_process(false)
		set_process_input(false)
	else:
		var win := get_window()
		win.content_scale_size = SIZE
		var limit := DisplayServer.screen_get_usable_rect().size
		win.size = SIZE * (2 if limit.x >= SIZE.x*2 and limit.y >= SIZE.y*2+60 else 1)
		win.move_to_center()
		win.focus_exited.connect(func(): dragging = false)
	var minerals := palette(" ".join(TRACERS))
	for i in 6:
		var body := ColorRect.new()
		add_child(body)
		body.position = Vector2(i % 3 * CARD.x, (i / 3) * CARD.y)
		body.size = Vector2(CARD.x, 178)
		body.mouse_filter = Control.MOUSE_FILTER_IGNORE
		var mat := ShaderMaterial.new()
		mat.shader = Rock
		mat.set_shader_parameter("highlights", minerals)
		mats.append(mat)
		body.material = mat
		bodies.append(body)
	diamond.preview_only = true
	diamond.position = Vector2(2*CARD.x, CARD.y)
	add_child(diamond)
	add_child(legend)
	legend.draw.connect(draw_captions)
	set_page(traces)

func set_page(show_traces: bool) -> void:
	traces = show_traces
	if not preview_only:
		get_window().title = ("金伯利岩 · 选矿线索" if traces else "岩石图鉴") + "　Tab 切页　拖动旋转　空格暂停　双击复位　回车进工坊"
	for i in 6:
		var k := 0 if traces else i
		var mat := mats[i]
		mat.set_shader_parameter("kind", k)
		mat.set_shader_parameter("indicator", i if traces and i < 5 else 0)
		mat.set_shader_parameter("size_px", SCALES[k])
		mat.set_shader_parameter("land", palette(BASE[k]))
		mat.set_shader_parameter("grains", palette(GRAINS[k]))
		mat.set_shader_parameter("accents", palette(ACCENTS[k]))
	bodies[5].visible = not traces
	diamond.visible = traces
	legend.queue_redraw()
	pose(phase)

func _process(delta: float) -> void:
	if not paused and not dragging:
		phase = fposmod(phase + TAU*delta/8., TAU)
		pose(phase)

func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		if event.keycode == KEY_ENTER:
			get_tree().change_scene_to_file("res://workshop/grind.tscn")
			return
		if event.keycode == KEY_TAB:
			set_page(not traces)
		if event.keycode == KEY_SPACE:
			paused = not paused
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		dragging = event.pressed
		start_x = event.position.x
		if event.double_click:
			yaw_offset = 0.
			paused = false
			phase = 0.
			pose(phase)
	if event is InputEventMouseMotion and dragging:
		yaw_offset += (event.position.x-start_x)*.02
		start_x = event.position.x
		pose(phase)

func pose(t: float) -> void:
	phase = t
	for i in 6:
		var mat := mats[i]
		var k := 0 if traces else i
		var rot := Basis(Vector3.BACK, ROLLS[k] + .035*sin(t)) * Basis(Vector3.RIGHT, -.235 + .105*cos(t+.5)) * Basis(Vector3.UP, BIAS[k] + .62*sin(t) + yaw_offset)
		var y := 72. if k == 0 else 80.
		mat.set_shader_parameter("origin", Vector2(108, y + 1.35*sin(t*2.+k*.58)))
		mat.set_shader_parameter("eye_to_rock", rot.transposed())
		mat.set_shader_parameter("phase", t)
	if traces:
		diamond.automatic = false
		diamond.tilt = -.235 + .105*cos(t+.5)
		diamond.yaw = BIAS[0] + .62*sin(t) + yaw_offset
		diamond.pose(t)

func caption(cx: int, baseline: int, txt: String, title: String, tone: Color) -> void:
	for i in txt.length():
		var x := cx - 9*txt.length() + i*18
		legend.draw_string(art.font, Vector2(x, baseline), txt[i], HORIZONTAL_ALIGNMENT_CENTER, 18, 15, Art.INK)
	var w := title.length()*5-1
	var left := cx-ceili(w*.5)
	for x in [left-16, left+w+5]:
		legend.draw_rect(Rect2(x,baseline+9,11,1),tone)
	for i in title.length():
		if title[i] == " ": continue
		var rows: Array = Art.LETTERS.get(title[i], LETTERS.get(title[i]))
		for y in 5:
			for x in 4:
				if rows[y] & (8 >> x):
					legend.draw_rect(Rect2(left+i*5+x,baseline+7+y,1,1),tone)

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, SIZE), Art.PAPER)

func draw_captions() -> void:
	if traces:
		legend.draw_rect(Rect2(2*CARD.x, CARD.y+174, CARD.x, 48), Art.PAPER)
	for i in 6:
		var corner := Vector2i(i%3*CARD.x, (i/3)*CARD.y)
		if traces:
			caption(corner.x+108, corner.y+193, TRACES[i], MINERALS[i], Color(TONES[i]))
		else:
			caption(corner.x+108, corner.y+193, NAMES[i], LABELS[i], Color(BASE[i].split(" ")[3]))
		if i%3<2:
			legend.draw_rect(Rect2(corner.x+CARD.x,corner.y+27,1,162),Art.RULE)
		if i<3:
			legend.draw_rect(Rect2(corner.x+27,CARD.y,162,1),Art.RULE)
