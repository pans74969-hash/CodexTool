extends RefCounted

const Piece = preload("res://workshop/workpiece.gd")
const GIRDLE := -2
const RETURN_TIME := .17
var stone: Piece
var order: Array[int] = []
var index := -1
var face := -1
var error: float
var axis: Vector3
var initial: Basis
var working: Basis
var view: Basis
var height := 0.
var origin := 0.
var goal := 0.
var elapsed := 0.
var turn := 0.
var duration := 0.
var returning := false
var contact := false
var drop := 0.
var clearance: float
var edges := Vector2.ZERO
var profile := PackedVector2Array()
var committed := false
var sequential := 0
var speed := 1.

func _init(piece: Piece, section: int, deviation: float, pose: Basis, distance: float) -> void:
	stone = piece
	error = deviation
	stone.shallow = stone.shallow or error < 0.
	clearance = distance
	view = pose
	for i in stone.faces:
		if stone.groups[i]==section: order.append(i)
	# Work around the same side from pavilion to crown, with the table last.
	order.sort_custom(func(a,b):
		var na:=stone.normal(a)
		var nb:=stone.normal(b)
		if absf(na.z-nb.z)>.0001: return na.z<nb.z
		return atan2(na.y,na.x)<atan2(nb.y,nb.x))
	if section+1==Piece.STEPS and stone.kind==3: order.append(GIRDLE)
	# Give a group roughly a second of face work plus approach and return.
	speed=clampf(order.size()/6.,1.,2.6)
	next_face()

func max_radius() -> float:
	var r:=0.
	for p in stone.hull: r=maxf(r,Vector2(p.x,p.y).length())
	return r

func next_face() -> void:
	initial=view
	contact=false
	elapsed=0.
	while true:
		index+=1
		if index>=order.size():
			returning=true
			return
		face=order[index]
		if face==GIRDLE:
			origin=max_radius()
			goal=1.
			axis=Vector3(0.,1.,0.)
		else:
			axis=stone.normal(face)
			goal=stone.finish[face].w
			origin=stone.reach(stone.hull,axis)
			# Measure error along the current plane normal. Keep the same
			# fractional offset across tiers so the facets still meet.
			goal*=Piece.depth_factor(error)
		if origin-goal>.00003: break
		# Earlier cuts have already removed all material beyond this plane.
		if face>=0: stone.set_face(face,goal)
		elif face==GIRDLE: stone.set_rim(1.)
	sequential+=1
	height=origin
	# Map the active facet normal to screen down. The third row keeps the
	# stone's crown facing the viewer as far as the normal allows.
	var right:=Vector3(axis.y,-axis.x,0.).normalized()
	if right.length_squared()<.5: right=Vector3.RIGHT
	working=Basis(right,axis,right.cross(axis)).transposed()
	var radians:=initial.get_rotation_quaternion().angle_to(working.get_rotation_quaternion())
	turn=.14 if sequential==1 else clampf((.069+radians*.031)/speed,.034,.118)
	duration=.235 if face==GIRDLE else clampf((.084+(origin-goal)*.095)/speed,.038,.125)
	var projected:=PackedVector2Array()
	for p in stone.hull:
		var q:=working*p
		projected.append(Vector2(q.x,q.y))
	profile=Geometry2D.convex_hull(projected)

func footprint() -> Vector2:
	if face==GIRDLE: return Vector2(-1.,1.)
	# Intersect the current grinding line with the pre-pass profile.
	var span:=Vector2(4.,-4.)
	for i in range(1,profile.size()):
		var a:=profile[i-1]
		var b:=profile[i]
		if height<minf(a.y,b.y)-.00001 or height>maxf(a.y,b.y)+.00001: continue
		var x:=a.x if absf(b.y-a.y)<.00001 else lerpf(a.x,b.x,clampf((height-a.y)/(b.y-a.y),0.,1.))
		span.x=minf(span.x,x)
		span.y=maxf(span.y,x)
	return span*Piece.SCALE if span.x<=span.y else Vector2.ZERO

func apply_depth(u: float) -> void:
	height=lerpf(origin,goal,smoothstep(0.,1.,u))
	if face==GIRDLE:
		view=Basis(Vector3.BACK,TAU*u)
		stone.set_rim(height)
		# A previously overcut segment can sit inside the rolling radius.
		var support:=stone.reach(stone.hull,view.transposed()*axis)
		contact=support>=height-.0001
		height=minf(height,support)
	else:
		stone.set_face(face,height)
	edges=footprint()
	drop=clearance-height*Piece.SCALE

func advance(dt: float) -> bool:
	var switching:=committed
	if committed:
		committed=false
		var carry:=elapsed-turn-duration
		next_face()
		elapsed=minf(carry+dt,turn+duration)
	else:
		elapsed+=dt
	if returning:
		var t:=clampf(elapsed/RETURN_TIME,0.,1.)
		view=initial.slerp(stone.presentation(0.),smoothstep(.25,1.,t))
		drop=(clearance-height*Piece.SCALE)*(1.-smoothstep(0.,.56,t)) if sequential>0 else 0.
		return t>=1.
	if elapsed<turn or switching:
		# Always show the lift, but carry the full frame time into the cut.
		var u:=minf(elapsed/turn,.72) if switching else elapsed/turn
		view=initial.slerp(working,smoothstep(.14,.86,u))
		var limit:=clearance-stone.reach(stone.hull,view.transposed()*Vector3(0.,1.,0.))*Piece.SCALE
		var gap:=limit*(1.-smoothstep(.35,1.,u)) if sequential==1 else minf(limit,3.+12.*turn)*sin(PI*u)
		drop=limit-gap
		return false
	view=working
	contact=true
	var advance_by:=minf(1.,(elapsed-turn)/duration)
	apply_depth(advance_by)
	if advance_by>=1.:
		stone.hull=stone.vertices(stone.cuts,true,stone.rim)
		committed=true
	return false
