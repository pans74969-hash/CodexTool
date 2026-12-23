extends RefCounted

# One stroke, one half-space. Never apply the rest of a sector on return.
const Piece = preload("res://workshop/workpiece.gd")
const Bench = preload("res://workshop/bench.gd")
const PIVOT := Vector2(108,116)
const SCALE := 45.
const RETURN_TIME := .20
const BRASS := Color("e8a043")
const GLOW := Color("3de6ff")
const RIM := Color("158bcc")
const LIGHT := Color("fff4bf")

var stone: Piece
var remaining: Array[int]=[]
var face: int
var normal: Vector3
var side: float
var tangent: Vector2
var outward: Vector2
var goal: float
var excess: float
var pose: Basis
var initial: Basis
var from: Vector2
var to: Vector2
var nominal_from: Vector2
var nominal_to: Vector2
var timer:=0.
var duration:=0.
var entry:=0.
var started:=false
var returning:=false
var detached:=false
var contact:=false
var strokes:=0
var factor:=1.
var next_hull: PackedVector3Array
var tiles: Array[ColorRect]
var flying: Array[Dictionary]=[]

func _init(piece: Piece, step: int, sections: int) -> void:
	stone=piece
	for i in stone.faces:
		if stone.groups[i]>=step and stone.groups[i]<step+sections: remaining.append(i)
	side=-1. if step in [2,3] else 1.
	var angle:=side*(.9 if step<4 else .74)
	select_face(true)
	# Rotate only around the cutting normal to show the crown to the player.
	var right:=Vector3(-normal.y,normal.x,0.).normalized()
	if right.length_squared()<.5: right=Vector3.RIGHT
	pose=Basis(Vector3.BACK,angle)*Basis(right,-normal,right.cross(-normal)).transposed()
	pose=pose*Basis(normal,1.34)
	align_edge(pose)
	set_line(stone.finish[face].w)
	nominal_from=from
	nominal_to=to

func cleft(i: int) -> bool:
	return stone.kind==0 and i>=stone.faces-4

func select_face(first: bool) -> void:
	# Prefer an edge already in profile on the other side of the crystal.
	# The beam can change direction faster than the workpiece can turn.
	var best:=-INF
	for i in remaining:
		var n:=stone.normal(i)
		var score: float
		if first:
			score=stone.reach(stone.hull,n)-stone.finish[i].w*factor
		else:
			var q:=initial*n
			var change:=1.-outward.dot(Vector2(q.x,q.y).normalized())
			score=-absf(q.z)+minf(change,.95)*.24
		if cleft(i): score-=3.
		if score>best:
			best=score
			face=i
	normal=stone.normal(face)

func align_edge(base: Basis) -> void:
	# Tilt only as much as needed to bring the plane edge-on. Its projected
	# normal chooses the location and slope of the slash, not the reverse.
	var q:=base*normal
	var projected:=Vector2(q.x,q.y)
	if projected.length_squared()<.00001: projected=Vector2.UP
	outward=projected.normalized()
	var target:=Vector3(outward.x,outward.y,0.)
	pose=(Basis(Quaternion(q,target))*base).orthonormalized()
	var direction:=side if strokes%4 in [0,1] else -side
	tangent=Vector2(-outward.y,outward.x)*direction

func set_line(depth: float) -> void:
	goal=depth
	excess=stone.reach(stone.hull,normal)-depth
	# The cut polygon consists of exactly the new hull vertices on the plane.
	var clipped:=stone.cuts.duplicate()
	var plane:=clipped[face]
	plane.w=depth
	clipped[face]=plane
	next_hull=stone.vertices(clipped,true,stone.rim)
	var low:=INF
	var high:=-INF
	for p in next_hull:
		if absf(p.dot(normal)-depth)>.0004: continue
		if cleft(face) and p.x*normal.x>.0001: continue
		var q:=pose*p
		var x:=Vector2(q.x,q.y).dot(tangent)*SCALE
		low=minf(low,x)
		high=maxf(high,x)
	if high<low:
		excess=0.
		low=-4.
		high=4.
	var center:=PIVOT+outward*depth*SCALE
	from=center+tangent*low
	to=center+tangent*high

func begin(error: float,before: Basis,pool: Array[ColorRect]) -> void:
	started=true
	initial=before
	tiles=pool
	stone.shallow=stone.shallow or error<0.
	factor=Piece.depth_factor(error)
	set_line(stone.finish[face].w*factor)
	prepare(true)

func prepare(first: bool) -> void:
	# A neighbouring stroke may already have cleared the stock. Skip air
	# passes without changing the stone or creating a fictitious chip.
	while true:
		if remaining.is_empty():
			returning=true
			timer=0.
			return
		if not first:
			select_face(false)
			align_edge(initial)
			set_line(stone.finish[face].w*factor)
		remaining.erase(face)
		if excess>.00003: break
		first=false
	var turn:=initial.get_rotation_quaternion().angle_to(pose.get_rotation_quaternion())
	entry=.046 if strokes==0 else clampf(turn*.065,.009,.072)
	duration=entry+(.132 if strokes==0 else clampf(.043+excess*.080,.045,.105))

func separate() -> void:
	# Freeze the old solid and clip it by the inverse plane before updating
	# the single face on the retained crystal. A small pool keeps shards alive
	# independently of subsequent strokes.
	var cap:=tiles[strokes%tiles.size()]
	var m:=cap.material as ShaderMaterial
	if m==null:
		m=ShaderMaterial.new()
		m.shader=stone.mat.shader
		cap.material=m
	Piece.configure(m,stone.kind)
	m.set_shader_parameter("count",stone.faces)
	m.set_shader_parameter("journey",true)
	m.set_shader_parameter("workshop",true)
	m.set_shader_parameter("polish",0.)
	m.set_shader_parameter("girdle_radius",stone.rim)
	var bounds:=stone.raw.duplicate()
	bounds.append(Vector4(-normal.x,-normal.y,-normal.z,-goal))
	if cleft(face): bounds.append(Vector4(signf(normal.x),0.,0.,0.))
	m.set_shader_parameter("limit_count",bounds.size())
	bounds.resize(28)
	m.set_shader_parameter("limits",bounds)
	m.set_shader_parameter("planes",stone.cuts.duplicate())
	m.set_shader_parameter("scale_px",SCALE)
	cap.show()
	var anchor:=normal*(goal+excess*.45)
	# Keep velocity, rotation and light trail in the frame of this stroke.
	flying.append({"node":cap,"time":0.,"pose":pose,"anchor":anchor,
		"spin":(4.+strokes%4)*outward.cross(tangent),
		"axis":Vector3(-outward.y,outward.x,0.),
		"velocity":outward*500.+tangent*141.,"start":from,"end":to,"dir":tangent})
	stone.set_face(face,goal)
	stone.hull=next_hull
	strokes+=1
	detached=true

func fly(dt: float) -> void:
	for i in range(flying.size()-1,-1,-1):
		var shard:=flying[i]
		var cap: ColorRect=shard.node
		shard.time+=dt
		var t: float=shard.time
		if t>=RETURN_TIME:
			cap.hide()
			flying.remove_at(i)
			continue
		var spin:=Basis(Vector3.BACK,t*shard.spin)*Basis(shard.axis,t*6.)
		var loose: Basis=spin*shard.pose
		var shift: Vector3=shard.pose*shard.anchor-loose*shard.anchor
		var offset: Vector2=shard.velocity*t+Vector2.DOWN*(1450.*t*t-75.*t)
		cap.modulate.a=1.-smoothstep(.058,.164,t)
		cap.position=(PIVOT+offset+Vector2(shift.x,shift.y)*SCALE-cap.size*.5).round()
		cap.material.set_shader_parameter("offcut_y",cap.position.y)
		cap.material.set_shader_parameter("view_to_cut",loose.transposed())

func advance(dt: float) -> bool:
	fly(dt)
	contact=false
	if detached:
		detached=false
		initial=pose
		timer=maxf(0.,timer-duration)
		prepare(false)
		timer=minf(timer,entry)
	var entering:=timer<=entry
	timer+=dt
	if returning: return timer>=RETURN_TIME
	# Keep at least one frame inside the stone, and an individual exit frame.
	if entering and timer>=duration:
		timer=lerpf(entry,duration,.42)
	contact=timer>=entry
	if timer>=duration:
		separate()
		fly(0.)
	return false

func view() -> Basis:
	if returning:
		return pose.slerp(stone.presentation(0.),smoothstep(.05,RETURN_TIME,timer))
	return initial.slerp(pose,smoothstep(0.,entry,timer))

func stroke(canvas: Node2D, a: Vector2,b: Vector2,c: Color,width: float) -> void:
	canvas.draw_line(a.round(),b.round(),c,width,false)

func draw(ui: Bench) -> void:
	var canvas:=ui.canvas as Node2D
	if not started:
		var length:=(nominal_to-nominal_from).length()
		var a:=nominal_from-tangent*9.
		for j in range(0,int(length)+18,8):
			var p:=a+tangent*j
			stroke(canvas,p,p+tangent*5.,Bench.INK,3.)
			stroke(canvas,p,p+tangent*5.,LIGHT,1.)
		for p in [a,nominal_to+tangent*9.]:
			ui.box(roundi(p.x)-3,roundi(p.y)-3,7,7,Bench.INK)
			ui.box(roundi(p.x)-2,roundi(p.y)-2,5,5,BRASS)
			ui.box(roundi(p.x)-1,roundi(p.y)-1,3,3,LIGHT)
		return
	# A short fading seam and a few pixels of ejecta follow the slice.
	for chip in flying:
		var age: float=chip.time
		if age<=0. or age>.115: continue
		var a: Vector2=chip.start
		var b: Vector2=chip.end
		var d: Vector2=chip.dir
		var fade:=1.-smoothstep(0.,.055,age)
		if fade>0.:
			stroke(canvas,a,b+d*12.,Color(GLOW,.45*fade),3.)
			stroke(canvas,a,b+d*12.,Color(Color.WHITE,fade),1.)
		for i in 3:
			var p:=b+d.rotated((i-1)*.64)*(5.+age*(172.+i*35.))
			ui.box(roundi(p.x),roundi(p.y),2,2,Color(LIGHT,1.-age/.115))
	if returning: return
	var u:=clampf((timer-entry)/(duration-entry),0.,1.)
	var lead:=from-tangent*21.
	var tip:=from.lerp(to,u)+tangent*lerpf(-4.,10.,u)
	if timer<entry:
		tip=lead.lerp(from-tangent*4.,timer/entry)
	# Tapered ice-blue bloom, a white hot core and a travelling glint.
	var span:=lead.distance_to(tip)
	if span<1.: return
	var tail:=tip-tangent*minf(span,52.)
	stroke(canvas,lead,tip,Color(RIM,.61),5.)
	stroke(canvas,tail,tip,Color(GLOW,.26),9.)
	stroke(canvas,tail,tip,Color(GLOW,.56),5.)
	stroke(canvas,lead,tip,Color("bcffff"),1.)
	stroke(canvas,tail.lerp(tip,.25),tip,Color.WHITE,2.)
	stroke(canvas,tip,tip+tangent*8.,Color(GLOW,.77),1.)
	var x:=roundi(tip.x)
	var y:=roundi(tip.y)
	ui.box(x-4,y-4,9,9,Color(GLOW,.28))
	ui.box(x-2,y-2,5,5,Color.WHITE)
	ui.box(x-7,y,15,1,Color.WHITE)
	ui.box(x,y-7,1,15,Color.WHITE)
