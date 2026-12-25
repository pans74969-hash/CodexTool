extends Node2D

const Lens=preload("res://shop/seated_view.gd")
const Model=preload("res://shop/nursery_model.gd")
const Piece=preload("res://workshop/workpiece.gd")
const Jewel=preload("res://gallery/gem.gdshader")
const SIZE:=Vector2i(216,320)
const KINDS:=[0,4,1]
const DYES:=[Color("ff507a"),Color("5de8ff"),Color("44f5a6")]
const CHALK:=Color("ede8c9")
const AMBER:=Color("ffd578")
const MINT:=Color("90f9d2")
const STUDY:=[Vector2(0,50),Vector2(-18,27),Vector2(18,27)]
const NAMES:=["催生","双生","凝露"]
const EFFECTS:=["生长加快一倍","每次收获两颗","晶体再长大两成"]
const GROW_TIME:=12.
const BATH:=Vector3(0,3.3,18.6)
var room:=SubViewport.new()
var camera:=Camera3D.new()
var paint:=ShaderMaterial.new()
var lens:=Lens.new()
var font:=SystemFont.new()
var jewels:Array[ColorRect]=[]
var labels:=Node2D.new()
var now:=0.
var look:=0.
var goal:=0.
var pointer:=-2
var start:=Vector2.ZERO
var first:=0.
var moved:=false
var planted:=-1
var flight:=0.
var growth:=0.
var flash:=0.
var focus_lost:=false
var points:=1
var learned:=[false,false,false]
var stock:=[0,0,0]
var message:=""
var until:=0.
var preview:=false

func _ready() -> void:
	var args:=OS.get_cmdline_user_args()
	preview=args.has("--still")
	var win:=get_window()
	win.content_scale_size=SIZE
	win.title="宝石工坊 · 地下培育室"
	if not preview:
		win.size=SIZE*clampi(floori(DisplayServer.screen_get_usable_rect().size.y/344.),2,4)
		win.move_to_center()
	font.font_names=PackedStringArray(["Microsoft YaHei","Noto Sans CJK SC","PingFang SC"])
	font.font_weight=600
	room.size=SIZE
	room.own_world_3d=true
	add_child(room)
	camera.fov=rad_to_deg(Lens.FOV)
	camera.near=1.
	camera.far=1200.
	room.add_child(camera)
	var scene:=MeshInstance3D.new()
	scene.mesh=Model.new().room()
	paint.shader=preload("res://shop/nursery.gdshader")
	scene.material_override=paint
	room.add_child(scene)
	var outline:=MeshInstance3D.new()
	var quad:=QuadMesh.new()
	quad.size=Vector2(2,2)
	outline.mesh=quad
	outline.extra_cull_margin=512.
	var edge:=ShaderMaterial.new()
	edge.shader=preload("res://shop/counter_ink.gdshader")
	outline.material_override=edge
	room.add_child(outline)
	var layer:=Sprite2D.new()
	layer.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	layer.texture=room.get_texture()
	layer.centered=false
	add_child(layer)
	for i in 3:
		var stone:=ColorRect.new()
		stone.mouse_filter=Control.MOUSE_FILTER_IGNORE
		stone.size=Vector2(172,152)
		var mat:=ShaderMaterial.new()
		mat.shader=Jewel
		Piece.configure(mat,KINDS[i])
		mat.set_shader_parameter("workshop",true)
		if i==1:
			# Pear-cut aquamarine distinguishes the central seed from the step cut.
			var oval:=Piece.Cuts.new()
			oval.fancy(false)
			mat.set_shader_parameter("count",oval.faces.size())
			oval.faces.resize(Piece.Cuts.MAX_PLANES)
			mat.set_shader_parameter("planes",oval.faces)
		var polish:=PackedFloat32Array()
		polish.resize(57)
		polish.fill(1.)
		mat.set_shader_parameter("facet_gloss",polish)
		stone.material=mat
		add_child(stone)
		jewels.append(stone)
	add_child(labels)
	labels.draw.connect(overlay)
	update_scene()
	if preview:await check(args[args.find("--still")+1])

func socket(i:int) -> Vector3:
	return Vector3((i-1)*8.,2.55,.6)

func ask(s:String) -> void:
	message=s
	until=now+1.65

func select_seed(i:int) -> void:
	planted=i
	flight=0.
	growth=0.
	flash=0.
	until=now

func learn(i:int) -> void:
	if learned[i]:
		ask(EFFECTS[i]+" · 已掌握")
	elif i!=0 and not learned[0]:
		ask("先学会催生")
	elif points==0:
		ask("收获宝石获得研究点")
	else:
		points-=1
		learned[i]=true
		ask(EFFECTS[i])

func tap(p:Vector2) -> void:
	if look>.5:
		for i in 3:
			var q:=board(STUDY[i])
			if absf(q.x-p.x)<36. and p.y>q.y-20 and p.y<q.y+34:
				learn(i)
				return
		if p.y>224.:goal=0.
		return
	if p.y<35.:
		goal=1.
		return
	if planted<0:
		for i in 3:
			if p.distance_to(lens.project(socket(i)))<29.:
				select_seed(i)
				return
		if p.distance_to(lens.project(BATH))<72.:ask("点下方一颗晶种")
	elif growth>=1. and p.distance_to(lens.project(BATH))<83.:
		var n:=2 if learned[1] else 1
		stock[planted]+=n
		points+=1
		ask(Piece.NAMES[KINDS[planted]]+" ×"+str(n)+"   研究点 +1")
		planted=-1
		growth=0.
		flash=0.
	elif growth<1.:
		ask("还需 "+str(ceili((1.-growth)*GROW_TIME/(2. if learned[0] else 1.)))+" 秒")
	else:ask("轻点中央收获")

func advance(dt:float) -> void:
	now+=dt
	if pointer==-2:
		look=lerpf(look,goal,1.-exp(-12.*dt))
		if absf(look-goal)<.001:look=goal
	flash=maxf(0.,flash-dt)
	if planted>=0:
		if flight<1.:
			flight=minf(1.,flight+dt/.38)
		elif growth<1.:
			growth=minf(1.,growth+dt*(2. if learned[0] else 1.)/GROW_TIME)
			if growth>=1.:flash=.85
	update_scene()

func update_scene() -> void:
	lens.tilt(look)
	var eye:=lens.eye*Vector3(1,1,-1)
	camera.look_at_from_position(eye,eye+lens.forward*Vector3(1,1,-1))
	paint.set_shader_parameter("clock",now)
	paint.set_shader_parameter("growth",growth)
	paint.set_shader_parameter("lit",flight if planted>=0 else 0.)
	paint.set_shader_parameter("dye",DYES[maxi(0,planted)])
	for i in 3:
		var stone:=jewels[i]
		var pos:=socket(i)
		var radius:=1.93
		var spin:=float(i)*2.+now*.35
		if i==planted:
			radius+=growth*(3.48 if learned[2] else 2.58)
			var dest:=BATH+Vector3.UP*(radius*.59+.22*sin(2.1*now))
			pos=pos.lerp(dest,smoothstep(0.,1.,flight))
			pos.y+=sin(flight*PI)*5.
			spin+=now*.48
		var anchor:=lens.project(pos)
		stone.visible=anchor.y<390. and (pos-lens.eye).dot(lens.forward)>3.
		if not stone.visible:continue
		stone.position=anchor.round()-Vector2(86,68)
		var mat:=stone.material as ShaderMaterial
		var scale_px:=radius*lens.focal/maxf(5.,(pos-lens.eye).dot(lens.forward))
		mat.set_shader_parameter("scale_px",minf(54.,scale_px))
		var lifted:=flight if planted==i else 0.
		var angle:=sin(spin*.65)*.14+.25*i-.18+lifted*spin*.25
		var turn:=sin(spin)*(.14+.55*lifted)
		mat.set_shader_parameter("view_to_cut",Basis(Vector3.RIGHT,.28+look*.92)*Basis(Vector3.UP,turn)*Basis(Vector3.BACK,angle))
		mat.set_shader_parameter("phase",spin)
	room.render_target_update_mode=SubViewport.UPDATE_ONCE
	labels.queue_redraw()

func _process(dt:float) -> void:
	if not preview and not focus_lost:advance(minf(.1,dt))

func drag(id:int,p:Vector2) -> void:
	if id!=pointer:return
	if (p-start).length()>6.:moved=true
	if moved:look=clampf(first+(start.y-p.y)/172.,0.,1.)

func touch(id:int,p:Vector2,down:bool,canceled:=false) -> void:
	if down:
		if pointer!=-2:return
		pointer=id
		start=p
		first=look
		moved=false
	elif pointer==id:
		drag(id,p)
		pointer=-2
		if canceled:goal=roundf(first)
		elif moved:goal=roundf(look)
		else:tap(p)

func _notification(what:int) -> void:
	if what==NOTIFICATION_APPLICATION_FOCUS_OUT:
		focus_lost=true
		pointer=-2
		goal=roundf(look)
	elif what==NOTIFICATION_APPLICATION_FOCUS_IN:
		focus_lost=false

func _input(e:InputEvent) -> void:
	if preview:return
	if e is InputEventScreenTouch:touch(e.index,e.position,e.pressed,e.canceled)
	elif e is InputEventScreenDrag:drag(e.index,e.position)
	elif e is InputEventMouseButton and e.button_index==MOUSE_BUTTON_LEFT:touch(-1,e.position,e.pressed)
	elif e is InputEventMouseMotion:drag(-1,e.position)
	elif e is InputEventKey and e.pressed and not e.echo:
		match e.keycode:
			KEY_UP:goal=1.
			KEY_DOWN:goal=0.
			KEY_SPACE:goal=1.-goal

func board(p:Vector2) -> Vector2:
	return lens.project(Vector3(p.x,p.y,115.35)).round()

func caption(s:String,p:Vector2,size:int,tint:Color) -> void:
	var width:=font.get_string_size(s,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x
	labels.draw_string(font,(p+Vector2(-width*.5,size*.36)).round(),s,HORIZONTAL_ALIGNMENT_LEFT,-1,size,tint)

func line(a:Vector2,b:Vector2,tint:Color) -> void:
	labels.draw_line(a.round(),b.round(),tint,1.)

func star(p:Vector2,r:float,c:Color) -> void:
	line(p-Vector2.RIGHT*r,p+Vector2.RIGHT*r,c)
	line(p-Vector2.DOWN*r,p+Vector2.DOWN*r,c)
	if r>=4.:labels.draw_rect(Rect2(p.round()-Vector2(1,1),Vector2(3,3)),c)

func symbol(i:int,q:Vector2,tint:Color) -> void:
	if i==0:
		labels.draw_circle(q,4,tint,false,1.5)
		for j in 8:
			var ray:=Vector2.from_angle(j*PI*.25)
			line(q+ray*7,q+ray*10,tint)
	elif i==1:
		for s in [-1.,1.]:
			var v:=q+Vector2(s*4,0)
			for side in [-1.,1.]:
				var corner:=v+Vector2(side*3,-3)
				line(v+Vector2.UP*7,corner,tint)
				line(corner,v+Vector2.DOWN*7,tint)
			line(v+Vector2(-3,-3),v+Vector2(3,-3),tint)
	else:
		labels.draw_arc(q+Vector2.DOWN*2,6,-.55,PI+.55,14,tint,1.5)
		for s in [-1.,1.]:line(q+Vector2.UP*9,q+Vector2(5*s,-1),tint)
		line(q+Vector2(-3,2),q+Vector2(-2,5),tint)

func chalkboard() -> void:
	var opacity:=smoothstep(.56,.92,look)
	var ivory:=Color(CHALK,opacity)
	var gold:=Color(AMBER,opacity)
	var title:=board(Vector2(0,63))
	caption("晶 体 培 育",title,13,ivory)
	for side in [-1.,1.]:
		line(title+Vector2(40*side,0),title+Vector2(53*side,0),gold)
		star(title+Vector2(side*58,0),3,gold)
	var forks:=board(Vector2(0,37))
	line(board(STUDY[0])+Vector2.DOWN*30,forks,Color(CHALK,opacity*.6))
	for i in [1,2]:
		var q:=board(STUDY[i])
		var color:=Color(MINT if learned[i] else CHALK,opacity*(.9 if learned[0] else .38))
		line(forks,Vector2(q.x,forks.y),color)
		line(Vector2(q.x,forks.y),q-Vector2.DOWN*16,color)
	labels.draw_rect(Rect2(forks-Vector2(1,1),Vector2(3,3)),gold)
	for i in 3:
		var q:=board(STUDY[i])
		var ready:bool=points>0 and (i==0 or learned[0])
		var tint:=Color(MINT if learned[i] else (AMBER if ready else CHALK),opacity if learned[i] or ready else .57*opacity)
		labels.draw_circle(q,15,tint,false,1.)
		if learned[i] or ready:
			labels.draw_arc(q,17,.6,3.9,24,Color(tint,.53*opacity),1.)
			star(q+Vector2(12,-12),3,tint)
		symbol(i,q,tint)
		caption(NAMES[i],q+Vector2(0,22),11,tint)
		if i>0:caption(["产量 ×2","大小 +20%"][i-1],q+Vector2(0,35),9,Color(CHALK,opacity*.87))
	var origin:=board(STUDY[0])
	caption("速度 ×2",origin-Vector2.RIGHT*52,10,ivory)
	var count:=origin+Vector2.RIGHT*52
	star(count-Vector2.RIGHT*9,4,gold)
	caption(str(points),count+Vector2.RIGHT*3,11,gold)

func overlay() -> void:
	if look>.56:chalkboard()
	if look<.04:
		for i in 3:
			if stock[i]>0:
				caption("×"+str(stock[i]),Vector2(lens.project(socket(i)).x,310.),10,CHALK)
	if look<.4:
		var center:=lens.project(BATH)
		var ink:=Color("acffec",1.-smoothstep(.02,.40,look))
		if planted<0:
			var q:=center+Vector2(0,2.*sin(now*2.))
			for side in [-1.,1.]:
				var corner:=q+Vector2(side*11,-3)
				line(q+Vector2(side*6,-9),corner,ink)
				line(q+Vector2(side*6,-9),q+Vector2(-side*6,-9),ink)
				line(corner,q+Vector2.DOWN*10,ink)
				line(q+Vector2(side*4,-3),q+Vector2.DOWN*10,ink)
			line(q+Vector2(-11,-3),q+Vector2(11,-3),ink)
		for i in 14:
			var a:=i*2.4+.18*now
			var r:=.42+fmod(i*.27,.56)
			var pos:=lens.project(BATH+Vector3(cos(a)*8.*r,1.,sin(a)*8.*r))
			var u:=fmod(now*.51+i*.38,1.)
			if u<.6:star(pos-Vector2.DOWN*u*24.,sin(u*5.2)*1.8,Color(ink,sin(u*5.2)*ink.a))
		if growth>=1.:
			for i in 6:
				var ray:=Vector2.from_angle(i*TAU/6.+now*.4)
				star(center+ray*(46.+flash*16.),2.+2.*sin(now*3.+i),CHALK)
	# An unobtrusive direction mark; the whole screen also accepts a drag.
	if look<.08 or look>.92:
		var s:=1. if look<.5 else -1.
		var q:=Vector2(108,17 if s>0. else 301)+Vector2.DOWN*roundf(sin(now*2.)*1.5)
		for side in [-1.,1.]:
			var tip:=q+Vector2(6*side,4*s)
			line(q+Vector2.DOWN,tip+Vector2.DOWN,Color("381a30"))
			line(q,tip,CHALK)
	if now<until:
		var y:=228 if look>.5 else 217
		var w:=font.get_string_size(message,HORIZONTAL_ALIGNMENT_LEFT,-1,11).x+16
		labels.draw_rect(Rect2(roundf(108-w*.5),y-10,w,20),Color("1a1628",.92))
		caption(message,Vector2(108,y),11,CHALK)

func still(folder:String,key:String) -> void:
	update_scene()
	for i in 3:await RenderingServer.frame_post_draw
	var image:=get_viewport().get_texture().get_image()
	image.resize(648,960,Image.INTERPOLATE_NEAREST)
	assert(image.save_png(folder+"/"+key+".png")==OK)

func check(folder:String) -> void:
	await still(folder,"desk")
	tap(lens.project(socket(1)))
	assert(planted==1)
	advance(.4)
	advance(3.)
	await still(folder,"growing")
	touch(0,Vector2(100,250),true)
	drag(0,Vector2(100,165))
	await still(folder,"half")
	touch(0,Vector2(100,42),false)
	advance(1.)
	assert(look==1.)
	await still(folder,"board")
	tap(board(STUDY[0]))
	assert(learned[0] and points==0)
	await still(folder,"learned")
	advance(4.2)
	assert(growth==1.)
	touch(-1,Vector2(108,30),true)
	touch(-1,Vector2(108,240),false)
	advance(1.)
	await still(folder,"ripe")
	tap(lens.project(BATH))
	assert(stock[1]==1 and points==1 and planted<0)
	goal=1.
	advance(2.)
	await still(folder,"next")
	tap(board(STUDY[1]))
	goal=0.
	advance(1.)
	tap(lens.project(socket(0)))
	advance(.4)
	advance(6.1)
	tap(lens.project(BATH))
	assert(stock[0]==2 and points==1)
	learn(2)
	tap(lens.project(socket(2)))
	advance(.4)
	advance(6.1)
	await still(folder,"green")
	tap(lens.project(BATH))
	advance(2.)
	assert(stock==[2,1,2])
	await still(folder,"harvest")
	print("NURSERY PASS ",stock," ",learned)
	get_tree().quit()
