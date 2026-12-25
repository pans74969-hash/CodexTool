extends Node2D

const SetOfRubies=preload("res://shop/ruby_samples.gd")
const SIZE:=Vector2i(288,432)
const PAPER:=Color("ece9e3")
const INK:=Color("322c38")
const SUB:=Color("6d6469")
const RULE:=Color("cfc5bd")
const WINE:=Color("8b2942")
const JADE:=Color("136958")
const MAIN:=Rect2(54,367,180,50)
const BACK:=Rect2(0,0,96,52)
const HERO:=Vector2(144,173)
const SMALL:=28.
const LARGE:=72.
var font:=SystemFont.new()
var overlay:=Node2D.new()
var jewels:Array[ColorRect]=[]
var order:Array[int]=[]
var ranks:Array[int]=[]
var focus:=-1
var pick:=-1
var zoom:=0.
var expanded:=false
var finger:=-2
var anchor:=Vector2.ZERO
var last:=Vector2.ZERO
var dragging:=false
var clock:=0.
var hold:=0.
var orbit:=Basis.IDENTITY
var tilt:=Basis.IDENTITY
var automatic:=true
var manual:=false

func _ready() -> void:
	var win:=get_window()
	win.title="宝石工坊 · 红宝石盲选"
	win.content_scale_size=SIZE
	if not OS.has_feature("web") and not OS.has_feature("mobile") and DisplayServer.get_name()!="headless":
		var area:=DisplayServer.screen_get_usable_rect(win.current_screen)
		win.size=SIZE*clampi((area.size.y-54)/SIZE.y,1,3)
		win.move_to_center()
	font.font_names=PackedStringArray(["Microsoft YaHei","Noto Sans CJK SC","PingFang SC"])
	font.font_weight=600
	var shader:=SetOfRubies.shader_variant()
	for i in SetOfRubies.CASES.size():
		var gem:=ColorRect.new()
		gem.size=Vector2(172,168)
		gem.mouse_filter=Control.MOUSE_FILTER_IGNORE
		gem.material=SetOfRubies.material(i,shader)
		add_child(gem)
		jewels.append(gem)
		order.append(i)
		ranks.append(i)
	ranks.sort_custom(func(a,b):return SetOfRubies.quote(a)>SetOfRubies.quote(b))
	add_child(overlay)
	overlay.z_index=2
	overlay.draw.connect(hud)
	restart()

func restart() -> void:
	automatic=true
	pick=-1
	order.shuffle()
	reset_angle()
	refresh()

func reset_angle() -> void:
	clock=0.
	hold=0.
	manual=false
	orbit=Basis.IDENTITY
	tilt=pose()

func pose() -> Basis:
	return Basis(Vector3.BACK,-.072)*Basis(Vector3.RIGHT,.13+.14*sin(clock*.88))*Basis(Vector3.UP,-.13+.38*sin(clock*.7))

func _process(dt:float) -> void:
	if (expanded and zoom<1.) or (not expanded and zoom>0.):
		zoom=move_toward(zoom,1. if expanded else 0.,dt*4.6)
		if zoom<=0.:focus=-1
		refresh()
	if finger!=-2 or not automatic:return
	if hold>0.:
		hold-=dt
		return
	if manual:
		orbit=orbit.slerp(Basis.IDENTITY,minf(1.,dt*3.8))
		if orbit.get_rotation_quaternion().get_angle()<.012:
			manual=false
			orbit=Basis.IDENTITY
	else:
		clock+=dt
		tilt=pose()
	refresh()

func grid(i:int) -> Vector2:
	return Vector2(53+91*(i%3),84+(i/3)*(79 if pick>=0 else 82))

func center(i:int) -> Vector2:
	return grid(i).lerp(HERO,smoothstep(0.,1.,zoom)).round() if focus==i else grid(i)

func thumb_size() -> float:
	return SMALL if pick<0 else 24.

func refresh() -> void:
	var view:=(orbit*tilt).transposed()
	for i in order.size():
		var gem:=jewels[order[i]]
		gem.visible=focus<0 or i==focus
		if not gem.visible:continue
		gem.position=center(i)-gem.size*.5
		gem.material.set_shader_parameter("view_to_cut",view)
		gem.material.set_shader_parameter("scale_px",lerpf(thumb_size(),LARGE,smoothstep(0.,1.,zoom)))
	queue_redraw()
	overlay.queue_redraw()

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO,Vector2(SIZE)),PAPER)
	var z:=smoothstep(0.,1.,zoom)
	for i in order.size():
		if focus>=0 and i!=focus:continue
		var p:=center(i)+Vector2(4.+6.*z,4.+6.*z)
		# A shallow, stepped contact shadow keeps the tray clear at small sizes.
		for j in 3:
			var radius:=lerpf(thumb_size(),LARGE,z)*(.97-j*.14)
			var col:Color=[Color("dfdad5"),Color("d2ccc9"),Color("c3bdbe")][j]
			var h:=roundi(radius*.72)
			for y in range(-h,h+1,2):
				var u:=float(y)/h
				var x:=roundi(radius*sqrt(maxf(0.,1.-u*u)))
				draw_rect(Rect2(p.x-x-roundf(.22*y),p.y+y,x*2,2),col)

func label(s:String,x:int,y:int,w:int,px:int,color:Color,align:=HORIZONTAL_ALIGNMENT_CENTER) -> void:
	while px>10 and font.get_string_size(s,HORIZONTAL_ALIGNMENT_LEFT,-1,px).x>w:px-=1
	overlay.draw_string(font,Vector2(x,y),s,align,w,px,color)

func line(y:int) -> void:
	overlay.draw_rect(Rect2(17,y,SIZE.x-34,1),RULE)

func chevron(x:int,y:int,side:int) -> void:
	for i in 5:
		for dir in [-1,1]:
			overlay.draw_rect(Rect2(x+side*(4-i)*2-1,y+dir*i*2-1,3,3),SUB)

func button(title:String) -> void:
	var box:=MAIN.grow(-4.)
	if finger!=-2 and MAIN.has_point(anchor) and not dragging:box.position.y+=2
	for i in 2:
		var p:=box.position+Vector2(0,2 if i==0 else 0)
		var c:=JADE.darkened(.23) if i==0 else JADE
		overlay.draw_rect(Rect2(p+Vector2(3,0),box.size-Vector2(6,0)),c)
		overlay.draw_rect(Rect2(p+Vector2(0,3),box.size-Vector2(0,6)),c)
	label(title,54,roundi(box.get_center().y)+6,180,16,Color("fff9e9"))

func money(i:int) -> String:
	return "¥%d"%SetOfRubies.quote(order[i])

func hud() -> void:
	if focus<0:
		label("红宝石盲选" if pick<0 else "游戏估价",17,29,128,17,INK,HORIZONTAL_ALIGNMENT_LEFT)
		label("2.00 ct  ·  心形" if pick<0 else "重新盲选",146,28,125,13,SUB if pick<0 else JADE,HORIZONTAL_ALIGNMENT_RIGHT)
		line(42)
		if pick<0:
			line(373)
			label("哪一颗最值钱？",0,396,288,15,INK)
			label("点按放大  ·  拖动旋转",0,418,288,12,SUB)
		else:
			var best:=order.find(ranks[0])
			for i in order.size():
				var p:=grid(i)
				var c:=JADE if i==best else WINE if i==pick else SUB
				label(money(i),int(p.x)-42,int(p.y)+37,84,12,c)
				if i==pick or i==best:
					for dx in [-1,1]:
						for dy in [-1,1]:
							var corner:=p+Vector2(dx*33,dy*27-2)
							overlay.draw_rect(Rect2(corner-Vector2(6 if dx>0 else 0,0),Vector2(7,2)),c)
							overlay.draw_rect(Rect2(corner-Vector2(0,5 if dy>0 else 0),Vector2(2,7)),c)
			line(371)
			label("选中了最高价  "+money(best) if pick==best else "你选的 "+money(pick)+"    最高 "+money(best),0,397,288,15,JADE if pick==best else INK)
			label("点开查看估价依据",0,418,288,12,SUB)
		return
	chevron(23,23,-1)
	label("全部",33,29,40,14,INK)
	label("%02d  /  12"%(focus+1),175,29,95,14,SUB,HORIZONTAL_ALIGNMENT_RIGHT)
	line(43)
	if zoom<.98:return
	chevron(24,171,-1)
	chevron(264,171,1)
	if pick<0:
		label("拖动翻面，观察内部",0,318,288,14,SUB)
		label("轻点"+("暂停" if automatic else "继续")+"转动",0,342,288,12,SUB)
		button("就选这颗")
	else:
		var id:=order[focus]
		var rank:=ranks.find(id)+1
		var tag:="你的选择  ·  " if focus==pick else ""
		label(tag+"第 %d 名"%rank,0,69,288,14,JADE if rank==1 else WINE if focus==pick else SUB)
		label(money(focus),0,298,288,23,JADE if rank==1 else INK)
		label(SetOfRubies.colour(id),0,322,288,14,WINE)
		label(SetOfRubies.CASES[id][3],12,344,264,13,SUB)
		button("查看全部估价")

func show_one(index:int) -> void:
	focus=posmod(index,order.size())
	expanded=true
	refresh()

func back() -> void:
	expanded=false
	if zoom==0.:focus=-1
	refresh()

func activate(p:Vector2) -> void:
	if focus<0:
		if pick>=0 and p.x>151 and p.y<44:
			restart()
			return
		for i in order.size():
			if Rect2(grid(i)-Vector2(43,36),Vector2(86,77)).has_point(p):
				show_one(i)
				return
		return
	if BACK.has_point(p):
		back()
		return
	if not expanded or zoom<1.:return
	if MAIN.has_point(p):
		if pick<0:
			pick=focus
			reset_angle()
			refresh()
		else:back()
	elif p.y>90 and p.y<256 and (p.x<48 or p.x>240):
		show_one(focus+(-1 if p.x<48 else 1))
	elif p.y>90. and p.y<356.:
		automatic=not automatic
		hold=0.
		refresh()

func down(id:int,p:Vector2) -> void:
	if finger!=-2:return
	finger=id
	last=p
	anchor=p
	dragging=false
	overlay.queue_redraw()

func move(id:int,p:Vector2) -> void:
	if id!=finger:return
	if not dragging and anchor.distance_to(p)<4.:return
	dragging=true
	if anchor.y>49. and anchor.y<367.:
		var delta:=p-last
		var gain:=.018 if focus>=0 else .025
		orbit=(Basis(Vector3.UP,delta.x*gain)*Basis(Vector3.LEFT,delta.y*gain)*orbit).orthonormalized()
		manual=true
		hold=2.3
		refresh()
	last=p

func up(id:int,p:Vector2,canceled:=false) -> void:
	if id!=finger:return
	finger=-2
	overlay.queue_redraw()
	if not canceled and not dragging and anchor.distance_to(p)<6.:activate(anchor)

func _notification(what:int) -> void:
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT:finger=-2

func _input(e:InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:down(e.index,e.position)
		else:up(e.index,e.position,e.canceled)
	elif e is InputEventScreenDrag:move(e.index,e.position)
	elif e is InputEventMouseButton and e.device!=InputEvent.DEVICE_ID_EMULATION:
		if e.button_index==MOUSE_BUTTON_LEFT:
			if e.pressed:down(-1,e.position)
			else:up(-1,e.position)
		elif e.pressed and e.button_index==MOUSE_BUTTON_RIGHT:back()
	elif e is InputEventMouseMotion and e.device!=InputEvent.DEVICE_ID_EMULATION:move(-1,e.position)
	elif e is InputEventKey and e.pressed and not e.echo:
		match e.keycode:
			KEY_ESCAPE:back()
			KEY_LEFT,KEY_RIGHT:show_one(maxi(0,focus)+(1 if e.keycode==KEY_RIGHT else -1))
			KEY_SPACE:automatic=not automatic
			KEY_R:reset_angle()
		refresh()
