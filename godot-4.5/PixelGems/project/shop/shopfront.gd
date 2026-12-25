extends Node2D

const Piece=preload("res://workshop/workpiece.gd")
const Art=preload("res://gallery/gem_art.gd")
const FRONT=preload("res://shop/shop_street.png")
const Visitor=preload("res://shop/guest_view.gd")
const TOOLS=preload("res://shop/shop_tools.png")
var font:=SystemFont.new()
var art:=Art.new()
const SIZE:=Vector2i(216,288)
const INK:=Color("272335")
const GREEN:=Color("136859")
const DIALOGUE:=[
	["这是我先生留下的，值多少钱？","他说，这颗石头像故乡的海。","我舍不得卖，今天就问问价。"],
	["老板，帮我看看这颗祖母绿吧。","我想把它做成戒指。","要送给我姐姐，明天她结婚。"]
]
const STONES:=[6,1]
var visitor:=Visitor.new()
var table:=ColorRect.new()
var shadow:=Node2D.new()
var shadow_y:=200.
var hull:=PackedVector3Array()
var guest:=0
var closed:=false
const CENTER:=Vector2(108,176)
const LOUPE:=Vector2(32,229)
const BOOK:=Vector2(184,229)
var gem:=ColorRect.new()
var crystal:=ShaderMaterial.new()
var clock:=0.
var spin:=Vector2.ZERO
var dragging:=false
var page:=0
var inspecting:=false
var ledger:=false
var preview:=false

func _ready() -> void:
	var args:=OS.get_cmdline_user_args()
	preview=args.has("--still")
	var window:=get_window()
	window.content_scale_size=SIZE
	if not preview:
		window.title="宝石工坊 · 白天营业"
		window.size=SIZE*clampi(floori(DisplayServer.screen_get_usable_rect().size.y/315.),2,5)
		window.move_to_center()
	font.font_names=PackedStringArray(["SimSun","Microsoft YaHei","Noto Sans CJK SC","PingFang SC"])
	font.font_weight=400
	font.disable_embedded_bitmaps=false
	font.hinting=TextServer.HINTING_NORMAL
	texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	var sprites:=ShaderMaterial.new()
	sprites.shader=preload("res://shop/paper.gdshader")
	material=sprites
	crystal.shader=preload("res://gallery/gem.gdshader")
	add_child(visitor)
	table.position=Vector2(0,93)
	table.size=Vector2(216,195)
	var finish:=ShaderMaterial.new()
	finish.shader=preload("res://shop/countertop.gdshader")
	table.material=finish
	table.mouse_filter=Control.MOUSE_FILTER_IGNORE
	table.z_index=-3
	add_child(table)
	shadow.z_index=-2
	shadow.draw.connect(draw_shadow)
	add_child(shadow)
	set_stone()
	gem.z_index=-1
	gem.size=Vector2(172,168)
	gem.material=crystal
	gem.position=CENTER-Vector2(86,84)
	gem.mouse_filter=Control.MOUSE_FILTER_IGNORE
	add_child(gem)
	update_stone()
	if preview:
		var folder:=args[args.find("--still")+1]
		await capture(folder+"/day.png")
		tap(LOUPE)
		spin.x=.45
		update_stone()
		await capture(folder+"/angle.png")
		tap(Vector2(49,39))
		tap(BOOK)
		await capture(folder+"/book.png")
		tap(Vector2(49,39))
		await capture(folder+"/last.png")
		tap(Vector2(108,49))
		await capture(folder+"/second.png")
		tap(LOUPE)
		await capture(folder+"/second_inspect.png")
		get_tree().quit()

func set_stone() -> void:
	Piece.configure(crystal,STONES[guest])
	crystal.set_shader_parameter("journey",true)
	crystal.set_shader_parameter("workshop",true)
	var gloss:=PackedFloat32Array()
	gloss.resize(96)
	gloss.fill(1.)
	crystal.set_shader_parameter("cut_age",gloss)
	crystal.set_shader_parameter("reveal",1.)
	var planes:Array[Plane]=[]
	var facets:PackedVector4Array=crystal.get_shader_parameter("planes")
	for i in int(crystal.get_shader_parameter("count")):
		var f:=facets[i]
		planes.append(Plane(Vector3(f.x,f.y,f.z),f.w))
	hull=Geometry3D.compute_convex_mesh_points(planes)

func oval(p:Vector2,w:int,h:int,c:Color) -> void:
	for dy in range(1-h,h):
		var dx:=roundi(w*sqrt(1.-float(dy*dy)/(h*h)))
		shadow.draw_rect(Rect2(p.x-dx,p.y+dy,2*dx,1),c)

func draw_shadow() -> void:
	var center:=Vector2(108,shadow_y-2)
	oval(center+Vector2(3,0),31,7,Color("58415046"))
	oval(center,23,5,Color("3024384f"))
	oval(center+Vector2(-2,1),17,4,Color("5b8ded") if guest==0 else Color("42c892"))
	oval(center+Vector2(-3,2),10,2,Color("c5f5fe"))
	for pos in [LOUPE,BOOK]:
		oval(pos+Vector2(2,14),16,3,Color("3a1e2c50"))

func update_stone() -> void:
	var phase:=clock*.64-.28
	var tilt:=.29 if inspecting else .63
	var pose:=Basis(Vector3.BACK,-.29)*Basis(Vector3.RIGHT,tilt+spin.y+.035*sin(phase))*Basis(Vector3.UP,-.24+spin.x+.19*sin(phase))
	crystal.set_shader_parameter("view_to_cut",pose)
	crystal.set_shader_parameter("phase",phase)
	var radius:float=(46. if guest==0 else 43.) if inspecting else 34.
	var stone_y:=CENTER.y+ (9. if inspecting else 0.)
	gem.position.y=stone_y-84.
	crystal.set_shader_parameter("scale_px",radius)
	var bottom:=0.
	var down:=pose*Vector3.UP
	for point in hull:bottom=maxf(bottom,down.dot(point))
	var contact:=roundf(stone_y+bottom*radius)+1.
	if contact!=shadow_y:
		shadow_y=contact
		shadow.queue_redraw()

func _process(dt:float) -> void:
	if preview or dragging:return
	clock+=dt
	var blink:=fmod(clock,4.15)>4.
	if blink!=closed:
		closed=blink
		visitor.set_guest(guest,closed)
		queue_redraw()
	update_stone()

func _input(event:InputEvent) -> void:
	if preview:return
	if event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT:
		dragging=false
		if event.pressed:tap(event.position)
	elif event is InputEventMouseMotion and dragging:
		spin+=Vector2(-event.relative.x,event.relative.y)*.026
		update_stone()
	elif event is InputEventScreenTouch and not Input.emulate_mouse_from_touch:
		dragging=false
		if event.pressed:tap(event.position)
	elif event is InputEventScreenDrag and not Input.emulate_mouse_from_touch and dragging:
		spin+=Vector2(-event.relative.x,event.relative.y)*.026
		update_stone()

func tap(at:Vector2) -> void:
	if at.y<119:
		page+=1
		if page>=DIALOGUE[guest].size():
			page=0
			guest=(guest+1)%DIALOGUE.size()
			visitor.set_guest(guest,closed)
			set_stone()
			spin=Vector2.ZERO
			inspecting=false
			ledger=false
	elif absf(at.x-LOUPE.x)<28 and absf(at.y-239)<35:
		inspecting=not inspecting
		ledger=false
	elif absf(at.x-BOOK.x)<28 and absf(at.y-239)<35:
		ledger=not ledger
		inspecting=false
	elif at.distance_to(gem.position+Vector2(86,84))<60:
		dragging=true
	update_stone()
	queue_redraw()

func box(x:int,y:int,w:int,h:int,c:Color) -> void:
	draw_rect(Rect2(x,y,w,h),c)

func paper(x:int,y:int,w:int,h:int,c:Color) -> void:
	box(x+3,y,w-6,h,c)
	box(x+1,y+1,w-2,h-2,c)
	box(x,y+3,w,h-6,c)

func speech() -> void:
	var fill:=Color("fffbef")
	var line:String=DIALOGUE[guest][page]
	var wide:=line.length()*12+22
	var x:=floori((216-wide)*.5)
	paper(x,96,wide,24,Color("58435348"))
	paper(x,94,wide,24,INK)
	paper(x+1,95,wide-2,22,fill)
	for i in 6:
		box(107-i,89+i,2+i*2,1,INK)
		if i>0:box(108-i,89+i,i*2,1,fill)
	draw_string(font,Vector2(x+9,110),line,HORIZONTAL_ALIGNMENT_LEFT,-1,12,INK)
	for i in 3:box(x+wide-11+i,109+i,5-2*i,1,GREEN)

func tool(pos:Vector2,id:int,title:String,active:bool) -> void:
	var w:=TOOLS.get_width()/2
	draw_texture_rect_region(TOOLS,Rect2(pos-Vector2(21,21),Vector2(42,42)),Rect2(w*id,0,w,TOOLS.get_height()))
	draw_string(font,pos+Vector2(-23,33),title,HORIZONTAL_ALIGNMENT_CENTER,46,12,GREEN if active else INK)

func _draw() -> void:
	# The far end of the lane and the eyes sit at the same elevation.
	draw_texture_rect(FRONT,Rect2(0,-14,216,76),false)
	box(0,0,216,62,Color("fffae555"))
	box(0,62,216,34,Color("1f5152"))
	for x in [0,42,168,211]:
		box(x,0,5,62,Color("213444"))
		box(x+1,0,3,60,Color("36615d"))
		box(x+1,0,1,60,Color("689382"))
	for x in [4,44,84,124,164,204]:
		box(x,65,2,28,Color("173740"))
		box(x+2,65,1,28,Color("407163"))
	box(0,59,216,7,INK)
	box(0,60,216,1,Color("f5c883"))
	box(0,61,216,3,Color("ad5b35"))
	box(0,65,216,1,Color("433035"))
	draw_texture_rect(visitor.get_texture(),Rect2(72,0,72,100),false)
	box(0,93,216,4,INK)
	box(0,94,216,2,Color("e8ab6b"))
	speech()
	tool(LOUPE,0,"收起" if inspecting else "鉴定",inspecting)
	tool(BOOK,1,"合上" if ledger else "账本",ledger)
	if inspecting:
		if guest==0:
			draw_string(font,Vector2(65,278),"蓝宝石",HORIZONTAL_ALIGNMENT_CENTER,40,12,GREEN)
			draw_string(art.font,Vector2(109,278),"Al₂O₃",HORIZONTAL_ALIGNMENT_CENTER,44,12,GREEN)
		else:
			draw_string(font,Vector2(39,278),"祖母绿",HORIZONTAL_ALIGNMENT_CENTER,40,12,GREEN)
			draw_string(art.font,Vector2(82,278),"Be₃Al₂Si₆O₁₈",HORIZONTAL_ALIGNMENT_CENTER,95,12,GREEN)
	elif ledger:
		draw_string(font,Vector2(0,278),"今日　有客询价　尚未成交",HORIZONTAL_ALIGNMENT_CENTER,216,12,GREEN)

func capture(path:String) -> void:
	for i in 3:await RenderingServer.frame_post_draw
	var frame:=get_viewport().get_texture().get_image()
	frame.resize(SIZE.x*4,SIZE.y*4,Image.INTERPOLATE_NEAREST)
	if frame.save_png(path)!=OK:push_error("Cannot write "+path)
