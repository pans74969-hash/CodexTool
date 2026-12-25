extends RefCounted

const PryBar=preload("res://workshop/pry_bar.gd")
const Shell=preload("res://workshop/ruby_shell.gd")
const Mason=preload("res://workshop/masonry.gd")
const Pixels=preload("res://workshop/marble_pixels.gdshader")
const CENTER:=Vector2(108,112)
const ORE_SCALE:=.86
const BENCH_FLOOR:=250.
const BENCH_TOP:=BENCH_FLOOR-129.*ORE_SCALE
const CHISEL_X:=87.
const CONTACT:=.215
const BREAK:=.415
const OPEN_TIME:=2.55
const REVEAL_TIME:=1.78
const SPLIT_LOAD:=6.
const FREE_LOAD:=3.6
const TILT:=Basis(Vector3.RIGHT,-.17)
const Piece=preload("res://workshop/workpiece.gd")
var mineral:String
var matrix:String
var board
var viewport:=SubViewport.new()
var camera:=Camera3D.new()
var center:=CENTER
var framing:=1.
var closed_center:=CENTER
var closed_scale:=1.
var layer:=TextureRect.new()
var shell:Shell
var turn:=Basis.IDENTITY
var chosen:Dictionary
var tip:=Vector2.ZERO
var last_tip:=Vector2.ZERO
var fine:=false
var guided:bool
var pry:PryBar
var tool_visible:=false
var previous_tool:=0
var seating:=0.
var seat_floor:=228.
var stress:=0.
var loosened:=0.
var splitting:=false
var single_blow:=false
var extracting:=false
var trace_from:=0.
var trace_to:=0.
var start_turn:=Basis.IDENTITY
var aligned:=Basis.IDENTITY
var cradle:=Basis.IDENTITY
var offset:=Vector3.ZERO
var zoom:=1.
var left_shadow:=0.
var right_shadow:=0.
var spread:=0.
var tool:=0
var taps:=0
var chips:=0
var revealed:=false
var message:=""
var linger:=0.
var touched:=false
var chip_alert:=false


func _init(game,body_scale:=1.,crystal_scale:=1.) -> void:
	board=game
	guided=board.station!=null
	mineral=Piece.NAMES[board.kind]
	matrix=Piece.HOSTS[board.kind]
	viewport.size=Vector2i(216,178)
	viewport.transparent_bg=true
	viewport.own_world_3d=true
	viewport.render_target_update_mode=SubViewport.UPDATE_ONCE
	board.add_child(viewport)
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	camera.size=178.
	camera.position.z=300.
	viewport.add_child(camera)
	camera.current=true
	shell=Shell.new(viewport,board.piece.raw,board.raw_pose(0.),board.kind if guided else -1,body_scale,crystal_scale)
	layer.size=Vector2(216,178)
	layer.texture=viewport.get_texture()
	layer.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	layer.mouse_filter=Control.MOUSE_FILTER_IGNORE
	var pixels:=ShaderMaterial.new()
	pixels.shader=Pixels
	pixels.set_shader_parameter("accent",Color(Piece.ACCENT[board.kind]))
	pixels.set_shader_parameter("land",board.fall.palette)
	layer.material=pixels
	board.add_child(layer)
	board.move_child(layer,board.front.get_index())
	rotate()

func dispose() -> void:
	layer.hide()
	layer.queue_free()
	viewport.queue_free()

static func closed_bounds(vertices:PackedVector3Array,pose:Basis) -> Vector2:
	var top:=0.
	var bottom:=0.
	for v in vertices:
		var y:float=(pose*v).y
		top=minf(top,y)
		bottom=maxf(bottom,y)
	var size:=minf(1.02*ORE_SCALE,(BENCH_FLOOR-BENCH_TOP)/(bottom-top))
	return Vector2(size,roundf(BENCH_FLOOR-bottom*size))

func rotate() -> void:
	turn=board.orbit*TILT
	if guided:
		# Leave a clear band above the rock for the entire hammer swing.
		# Refit the actual outline when the player turns the specimen.
		var bounds:=closed_bounds(shell.stone.tris,turn)
		closed_scale=bounds.x
		closed_center=Vector2(CENTER.x,bounds.y)
		frame_rock(0.)
		var low:=int(BENCH_TOP)-1
		var high:=int(center.y)
		while high-low>1:
			var y:=(low+high)/2
			if pick(Vector2(CHISEL_X,y)).is_empty(): low=y
			else: high=y
		tip=Vector2(CHISEL_X,high+2)
		tool=1
		tool_visible=false
	shell.pose(turn)
	redraw()

func frame_rock(progress:float) -> void:
	center=closed_center.lerp(CENTER,progress).round()
	framing=lerpf(closed_scale,1.,progress)
	camera.size=viewport.size.y/framing

func from_below() -> bool:
	return not guided and tip.y<97.

func redraw() -> void:
	viewport.render_target_update_mode=SubViewport.UPDATE_ONCE

func note(text:String,seconds:float=1.1) -> void:
	message=text
	linger=seconds

func pick(pos:Vector2) -> Dictionary:
	return shell.pick((pos-center)/framing,turn)

func begin(pos:Vector2) -> bool:
	if pry:
		pry.single_press=board.unlimited
		return not pry.released()
	if guided:
		if pos.x<0. or (tool_visible and board.tools.on_tool(pos)):
			pos=tip
	elif pos.y>=258. and pos.y<308.:
		chip_alert=false
		fine=pos.x>=108.
		note("小凿清理晶体边缘" if fine else "重锤开石，避开晶体")
		return false
	if pos.x<0.:
		pos=tip if taps>0 else CENTER
		if shell.opened:
			# Keyboard trimming must land on the remaining seat, not the gem.
			for i in 12:
				var probe:=CENTER+Vector2.from_angle(i*TAU/12.)*42.
				if pick(probe).get("id",-1)>0:
					pos=probe
					break
	chosen=pick(pos)
	if guided and chosen.is_empty():
		pos=tip
		chosen=pick(pos)
	if chosen.is_empty():
		note("拖动翻面，轻点剩余的岩石")
		return false
	if chosen.id<0 and (fine or board.piece.raw.size()>=28):
		fine=true
		chip_alert=false
		note("这里是晶体，轻敲旁边的围岩")
		return false
	last_tip=tip if touched or guided else pos+Vector2(-22. if pos.x<108. else 22.,-9.)
	if not guided and last_tip.distance_to(pos)>61.: last_tip=pos+(last_tip-pos).normalized()*61.
	tip=pos
	previous_tool=tool
	if guided:
		# Keep the long handle over the work area at either edge.
		if pos.x<90.: tool=1
		elif pos.x>126.: tool=0
	else:
		tool=(0 if pos.x<108. else 1)+(2 if fine else 0)
	touched=true
	chip_alert=false
	linger=0.
	# Changing mode during the swing only affects the next action.
	single_blow=guided and board.unlimited
	splitting=false
	extracting=false
	return true

func hurt_ruby(p:Vector3) -> void:
	# A blow on the exposed crystal clips one actual plane from the blank.
	# Keep the same boundary when transferring it to the grinding fixture.
	var piece=board.piece
	if piece.raw.size()>=28: return
	var axis:Vector3=board.raw_pose(0.).transposed()*p.normalized()
	var h:float=piece.reach(piece.hull,axis)
	var limit:=maxf(.86,h-.21)
	if limit>=h: return
	piece.raw.append(Vector4(axis.x,axis.y,axis.z,limit))
	piece.upload_limits()
	piece.hull=piece.vertices(piece.cuts,true)
	piece.shallow=true
	shell.gem(piece.raw,board.raw_pose(0.))
	chips+=1
	chip_alert=true
	note("晶体崩角了，换小凿",1.65)
	fine=true
	redraw()

func impact() -> void:
	taps+=1
	var p:Vector3=chosen.pos
	var dir:=Mason.axis(tool)
	board.fall.powder(tip,dir,fine)
	if chosen.id<0:
		hurt_ruby(p)
		board.sound.strike(1,1,true)
		return
	if shell.halves.is_empty(): shell.score(p,turn)
	shell.imprint(p,.78 if fine else 1.)
	if not shell.opened:
		var near:=1.-smoothstep(4.,26.,absf(shell.fault(p)))
		trace_from=trace_to
		if guided:
			# Score, extend the same fault, then drive it through both halves.
			splitting=single_blow or taps>=4
			match taps:
				1: trace_to=11.
				2: trace_to=27.+9.*near
				3: trace_to=52.+17.*near
		else:
			stress+=(.36+.69*near)*(.63 if fine else 1.)
			trace_to=pow(smoothstep(1.25,6.7,stress),1.35)*78.
			splitting=stress>=SPLIT_LOAD
		if splitting:
			start_turn=turn
			# Show the joint edge-on before opening it. Rotation is relative
			# to the player's actual view, even after turning the rock over.
			var axis:=turn*shell.normal
			var target:=Vector3(1.,.09,0.).normalized()
			aligned=Basis(Quaternion(axis,target))*turn
			cradle=Basis(Vector3.UP,1.31)*aligned
		elif near<.25: note("这里很硬，沿凿痕继续敲")
		elif trace_to>44.: note("裂缝快接通了，再补一锤")
		elif trace_to>4.: note("沿着细裂纹继续敲")
		else: note("沿凿痕再敲几下")
	else:
		# Loosen the exposed seat without deleting any part of the half.
		var rim:=1.-smoothstep(34.,69.,p.length())
		loosened+=(.51+.65*rim)*(1. if fine else 1.16)
		extracting=loosened>=FREE_LOAD
		if extracting: start_turn=turn
		else: note("轻敲晶体边缘的石托" if rim<.25 else "石托松动了，沿边缘轻敲")
	board.sound.strike(0 if single_blow else taps%4,-1 if splitting or extracting else 1,fine)
	if taps>1 and not splitting and not extracting:
		board.fall.burst(tip,dir,false,fine,BENCH_FLOOR if guided else 193.)
	redraw()

func open_halves(t:float) -> void:
	# Both halves pivot away from their common rear edge, then land as
	# separate solids. Keep the ruby fixed in the right socket throughout.
	var ease:=smoothstep(0.,.56,t)
	if guided: frame_rock(ease)
	var align:=smoothstep(0.,.29,t)
	var leave:=smoothstep(1.75,OPEN_TIME,t)
	var slide:=smoothstep(1.68,2.41,t)
	var base:=start_turn.slerp(aligned,align)
	var yaw:=.75*ease
	var space:=sin(yaw)*74.+ease*6.
	var drop:=26.*ease-4.5*sin(PI*smoothstep(.53,.76,t))
	zoom=1.-.305*smoothstep(0.,.48,t)+.305*leave
	offset=Vector3(space*zoom,drop,0.)*(1.-leave)
	var other:=Vector3(-space*zoom-154.*slide,drop+10.*slide,0.)
	var left:=Basis(Vector3.BACK,-.43*slide)*Basis(Vector3.UP,-yaw)*base
	turn=Basis(Vector3.UP,yaw+.56*leave)*base
	shell.halves[0].place(left,other,zoom)
	shell.halves[1].place(turn,offset,zoom)
	shell.place_ruby(turn,offset,zoom)
	left_shadow=other.x-24.
	right_shadow=offset.x+24.
	spread=ease*(1.-leave)
	if not revealed and t>=.22:
		revealed=true
		board.announce(board.kind)
		note("裂缝贯通了" if guided else "晶体还嵌在右半块里",1.67)
	if guided and t>=1.04:
		seat_crystal(t,left,other)
	elif t>=OPEN_TIME:
		shell.halves[0].node.hide()
		shell.opened=true
		turn=cradle
		board.orbit=turn*TILT.transposed()
		shell.pose(turn)
		fine=true
		touched=false
		note("换上小凿，沿晶体边缘轻敲",1.8)
	redraw()

# Tip the loaded half over onto its back. Both the mask and the actual
# uncut gem stay in its socket until the tool is seated in the seam.
func seat_crystal(t:float,left:Basis,other:Vector3) -> void:
	seating=smoothstep(1.04,REVEAL_TIME,t)
	var slide:=smoothstep(1.04,1.52,t)
	var seat:=Basis(Vector3.RIGHT,-.26)*Basis(Vector3.BACK,PI*.5-.09)*aligned
	turn=turn.slerp(seat,seating)
	zoom=lerpf(zoom,.85,seating)
	center=CENTER.lerp(Vector2(120,172),seating).round()
	offset=offset.lerp(Vector3(2,0,0),seating)
	other.x-=slide*155.
	other.y+=slide*29.
	shell.halves[0].place(Basis(Vector3.BACK,-.6*slide)*left,other,zoom)
	shell.halves[1].place(turn,offset,zoom)
	shell.place_ruby(turn,offset,zoom)
	left_shadow=other.x-24.
	right_shadow=lerpf(64.,0.,seating)
	var low:=0.
	for v in shell.halves[1].tris:
		low=maxf(low,(turn*v).y)
	seat_floor=center.y+offset.y+zoom*low+2.
	if t<REVEAL_TIME: return
	shell.halves[0].node.hide()
	shell.opened=true
	var rim:float=board.piece.reach(board.piece.hull,(turn*board.raw_pose(0.)).transposed()*Vector3.LEFT)*shell.gem_size
	var point:=Vector2(-rim-4.,-46.)
	while point.y<42. and shell.pick(point,turn).get("id",-1)!=1: point.y+=1.
	tip=(center+Vector2(offset.x,offset.y)+point*zoom+Vector2.DOWN).round()
	pry=PryBar.new(tip)
	board.station.idle=0.
	touched=false

func start_exposed() -> void:
	aligned=shell.expose()
	revealed=true
	frame_rock(1.)
	seat_crystal(REVEAL_TIME,Basis.IDENTITY,Vector3.ZERO)
	redraw()

func crystal_offset() -> Vector3:
	return offset+pry.shift if pry else offset

func crystal_turn() -> Basis:
	return pry.tilt*turn if pry else turn

func lift(k:float) -> void:
	if guided:
		# Translate the viewport with the falling half so its silhouette
		# remains intact all the way to the bottom of the screen.
		var shove:=1.-pow(1.-k,3.)
		var jolt:=sin(k*TAU*3.)*maxf(0.,1.-k*4.)
		layer.position+=Vector2(-36.*shove-3.*jolt,213.*k*k+4.*jolt).round()
		shell.halves[1].place(Basis(Vector3.BACK,-.52*shove)*turn,offset,zoom*(1.-.18*k))
		spread=1.-smoothstep(.0,.48,k)
		right_shadow=offset.x-36.*shove
		redraw()
		return
	# Keep the entire stone seat visible as the gem is drawn out.
	shell.halves[1].place(Basis(Vector3.RIGHT,-.38*k)*turn,Vector3(0.,195.*k*k,-58.*k),1.-.18*k)
	redraw()

func tick(dt:float,old:float) -> void:
	linger=maxf(0.,linger-dt)
	if board.stage!=board.Stage.STRIKE: return
	var t:float=board.age
	if pry:
		var finished:=pry.advance(t,old,board.sound)
		shell.place_ruby(crystal_turn(),crystal_offset(),zoom)
		redraw()
		if finished:
			board.station.idle=0.
			if pry.released(): start_lift()
			else:
				board.age=0.
				board.stage=board.Stage.MINE
		return
	if old<CONTACT and t>=CONTACT: impact()
	if t>=CONTACT and not shell.opened and old<BREAK:
		var radius:=lerpf(trace_from,trace_to,smoothstep(CONTACT,CONTACT+.145,t))
		if splitting: radius=lerpf(trace_from,195.,smoothstep(CONTACT+.058,BREAK-.028,t))
		shell.trace(radius)
		redraw()
	if splitting or extracting:
		if old<CONTACT+.059 and t>=CONTACT+.059:
			board.sound.crack(fine)
			board.fall.spall(tip,Mason.axis(tool),fine)
	if splitting:
		if t<BREAK: return
		if old<BREAK+.105 and t>=BREAK+.105: shell.trace(0.)
		open_halves(t-BREAK)
		if old<BREAK+.53 and t>=BREAK+.53:
			board.sound.land()
			board.fall.scatter(CENTER+Vector2(left_shadow,0.),-1.)
			board.fall.scatter(CENTER+Vector2(right_shadow,0.),1.)
		if not shell.opened: return
		splitting=false
	elif extracting:
		turn=start_turn.slerp(cradle,smoothstep(.34,.78,t))
		shell.pose(turn)
		redraw()
		if t<.78: return
	elif t<.47: return
	board.age=0.
	if extracting: start_lift()
	else: board.stage=board.Stage.MINE

func start_lift() -> void:
	board.age=0.
	board.move_child(layer,board.get_node("Stone").get_index())
	board.orbit=Basis.IDENTITY
	board.stage=board.Stage.LIFT
	if pry:
		# Two small, outward fans of stone from the socket, never the gem.
		for side in [-1,1]:
			var edge:=tip if side<0 else Vector2(2.*(center.x+offset.x)-tip.x,tip.y)
			for i in 3:
				var speed:=Vector2(side*(82.+28.*i),-164.+41.*i)
				speed+=Vector2(board.fall.rng.randf_range(-18.,18.),board.fall.rng.randf_range(-24.,24.))
				board.fall.flake(edge,speed,3.8-i*.85,seat_floor)

func draw_tools() -> void:
	if pry:
		if board.stage in [board.Stage.MINE,board.Stage.STRIKE,board.Stage.LIFT]:
			pry.draw(board.front,board.age,board.stage==board.Stage.MINE)
		return
	var elapsed:float=board.age-(CONTACT-Mason.HIT)
	if guided and board.stage in [board.Stage.MINE,board.Stage.STRIKE]:
		var idle:bool=board.stage==board.Stage.MINE
		tool_visible=idle and not board.dragging
		if idle and not tool_visible: return
		var moving:=not idle and elapsed<0.
		var contact:=last_tip.lerp(tip,smoothstep(-.075,0.,elapsed)) if moving else tip
		var side:=previous_tool if moving and elapsed<-.02 else tool
		board.tools.draw(board.front,side,-1. if idle else maxf(0.,elapsed),board.clock,board.age,contact,false,true,false,true,false,not splitting,true)
		return
	if board.stage==board.Stage.STRIKE:
		var contact:=last_tip.lerp(tip,smoothstep(-.075,.064,elapsed))
		board.tools.draw(board.front,tool,maxf(0.,elapsed),board.clock,board.age,contact,false,true,false,true,from_below())

func draw_ui() -> void:
	var ui=board.ui
	var ink:Color=board.INK
	var blue:Color=board.BLUE
	var white:=Color("fffbef")
	var label:=mineral+" · "+matrix if revealed else matrix+"原矿"
	ui.label(label,220,13 if label.length()>10 else 15,ink)
	var hint:="轻点石面开凿 · 拖动翻面"
	if taps>0: hint="沿着裂纹敲击 · 拖动翻面"
	if revealed: hint="轻敲围岩，避开晶体"
	if shell.opened: hint="沿晶体边缘轻敲，松开石托"
	elif splitting and not revealed: hint="裂缝贯通了"
	elif taps>0 and trace_to<4.: hint="沿凿痕再敲几下"
	ui.label(message if linger>0. else hint,242,12,board.ROSE if chip_alert and linger>0. else blue)
	for k in 2:
		var x:=11+k*99
		var active:=fine==(k==1)
		board.bevel(x,263,94,38,blue if active else Color("d6d0c7"))
		board.text_at(x+61,287,"小凿" if k else "重锤",14,white if active else ink)
		var canvas:Node2D=board.front
		if k==0:
			canvas.draw_set_transform(Vector2(x+17,277),.67,Vector2(.43,.43))
			canvas.draw_texture(board.tools.hammer,Vector2(-11,-16))
		else:
			canvas.draw_set_transform(Vector2(x+33,271),.65,Vector2(.85,.85))
			canvas.draw_texture(board.tools.trimming,Vector2(-9,0))
		canvas.draw_set_transform_matrix(Transform2D.IDENTITY)
