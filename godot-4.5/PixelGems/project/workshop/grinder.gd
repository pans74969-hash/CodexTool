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
var contact_area:=0.
var section_bounds:Array[Plane]=[]
var drop := 0.
var clearance: float
var edges := Vector2.ZERO
var profile := PackedVector2Array()
var committed := false
var sequential := 0
var speed := 1.
var lap_basis:=Basis.IDENTITY
var overhead:=false

static func section_order(plan:Piece,section:int) -> Array[int]:
	var faces:Array[int]=[]
	for i in plan.faces:
		if plan.groups[i]==section: faces.append(i)
	# Work around the same side from pavilion to crown, with the table last.
	faces.sort_custom(func(a,b):
		var na:=plan.normal(a)
		var nb:=plan.normal(b)
		if absf(na.z-nb.z)>.0001: return na.z<nb.z
		return atan2(na.y,na.x)<atan2(nb.y,nb.x))
	if section+1==plan.sections and plan.kind==3: faces.append(GIRDLE)
	return faces

func pose_for(n:Vector3) -> Basis:
	var right:=Vector3(n.y,-n.x,0.).normalized()
	if right.length_squared()<.5: right=Vector3.RIGHT
	return lap_basis*Basis(right,n,right.cross(n)).transposed()

func _init(piece: Piece, section: int, deviation: float, pose: Basis, distance: float,lap:=Basis.IDENTITY) -> void:
	stone = piece
	overhead=lap.y.is_equal_approx(Vector3.BACK)
	lap_basis=lap
	error = deviation
	stone.shallow = stone.shallow or error < 0.
	clearance = distance
	view = pose
	order=section_order(stone,section)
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
	contact_area=0.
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
			var target:=goal
			goal*=Piece.depth_factor(error)
			if overhead and error<0. and origin>target:
				# Thin facets can have less stock than the requested undercut.
				goal=minf(goal,lerpf(target,origin,.9))
		if origin-goal>.00003: break
		# Earlier cuts have already removed all material beyond this plane.
		if face>=0: stone.set_face(face,goal)
		elif face==GIRDLE: stone.set_rim(1.)
	sequential+=1
	height=origin
	working=pose_for(axis)
	# The rest of the stone stays fixed throughout this pass. Cache its
	# half-spaces and only clip the moving face, never rebuild a mesh for audio.
	section_bounds.clear()
	for f in stone.raw:
		section_bounds.append(Plane(Vector3(f.x,f.y,f.z),f.w))
	var common:=stone.faces-4 if stone.kind==0 else stone.faces
	for i in common:
		if i!=face and stone.cuts[i].w<2.6:
			section_bounds.append(Plane(stone.normal(i),stone.cuts[i].w))
	if overhead:
		turn=.32 if sequential==1 else .18
		duration=.55 if face==GIRDLE else .36
		return
	var radians:=initial.get_rotation_quaternion().angle_to(working.get_rotation_quaternion())
	turn=.14 if sequential==1 else clampf((.069+radians*.031)/speed,.034,.118)
	duration=.235 if face==GIRDLE else clampf((.084+(origin-goal)*.095)/speed,.038,.125)
	var projected:=PackedVector2Array()
	for p in stone.hull:
		var q:=lap_basis.transposed()*working*p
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

static func polygon_area(points:PackedVector3Array) -> float:
	var sum:=Vector3.ZERO
	for i in range(2,points.size()):
		sum+=(points[i-1]-points[0]).cross(points[i]-points[0])
	return sum.length()*.5

func measure_contact() -> float:
	if not contact: return 0.
	var basis:=view.transposed()*lap_basis
	# The round girdle rolls over a narrow strip rather than a flat facet.
	var rolling:=face==GIRDLE
	var center:=basis.y*(height-.003 if rolling else height)
	var a:=basis.x*(.07 if rolling else 3.)
	var b:=basis.z*3.
	var section:=PackedVector3Array([center-a-b,center+a-b,center+a+b,center-a+b])
	for bound in section_bounds:
		section=Geometry3D.clip_polygon(section,bound)
		if section.size()<3: return 0.
	if stone.kind!=0: return polygon_area(section)
	# The heart's two lobes meet at x=0. Don't bridge the notch.
	var total:=0.
	for side in 2:
		var half:=Geometry3D.clip_polygon(section,Plane(Vector3.LEFT if side==0 else Vector3.RIGHT,0.))
		for j in 2:
			var i:=stone.faces-4+side*2+j
			if i!=face and stone.cuts[i].w<2.6 and half.size()>=3:
				half=Geometry3D.clip_polygon(half,Plane(stone.normal(i),stone.cuts[i].w))
		total+=polygon_area(half)
	return total

func apply_depth(u: float) -> void:
	# The fixed lap cuts away exactly the material advanced past first contact.
	var feed:=(origin-goal)*smoothstep(0.,1.,u)
	height=origin-feed
	if face==GIRDLE:
		view=lap_basis*Basis(Vector3.BACK,TAU*u)
		stone.set_rim(height)
		# A previously overcut segment can sit inside the rolling radius.
		var support:=stone.reach(stone.hull,view.transposed()*lap_basis.y)
		contact=support>=height-.0001
		height=minf(height,support)
	else:
		stone.set_face(face,height)
	contact_area=measure_contact()
	if not overhead: edges=footprint()
	drop=clearance-height*Piece.SCALE

func advance(dt: float) -> bool:
	var switching:=committed
	if committed:
		committed=false
		var carry:=elapsed-turn-duration
		next_face()
		# Even on a slow display the lift must not consume the next cut.
		elapsed=minf(carry+dt,turn if overhead else turn+duration)
	else:
		elapsed+=dt
	if returning:
		var t:=clampf(elapsed/RETURN_TIME,0.,1.)
		if overhead: return t>=1.
		view=initial.slerp(stone.presentation(0.),smoothstep(.25,1.,t))
		drop=(clearance-height*Piece.SCALE)*(1.-smoothstep(0.,.56,t)) if sequential>0 else 0.
		return t>=1.
	if elapsed<turn or switching:
		# Keep a visible lift between consecutive contacts.
		var u:=minf(elapsed/turn,.72) if switching else elapsed/turn
		view=initial.slerp(working,smoothstep(.14,.86,u))
		var limit:=clearance-stone.reach(stone.hull,view.transposed()*lap_basis.y)*Piece.SCALE
		var lift:=12. if overhead else 3.+12.*turn
		var gap:=maxf(0.,limit)*(1.-smoothstep(.35,1.,u)) if sequential==1 else minf(limit,lift)*sin(PI*u)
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
