extends RefCounted

const Piece = preload("res://workshop/workpiece.gd")
const Art = preload("res://gallery/gem_art.gd")
var total: int
var fast := false
var quick_finish := false
var radius: float
var final_view: Basis
const INTRO := .68
const REVEAL := 1.12

# Time and pose for each contact. Order follows the azimuth of each
# ring so the stone turns smoothly about its own axis between contacts.
var order := PackedInt32Array()
var poses: Array[Basis] = []
var start: Array[float] = []
var end: Array[float] = []
var gloss := PackedFloat32Array()
var hull := PackedVector3Array()
var initial := Basis.IDENTITY
var duration := 0.
var elapsed := 0.
var index := 0
var view := Basis.IDENTITY
var drop := 0.
var contact := false
var contact_area:=0.
var footprint := Vector2.ZERO
var progress := 0.
var reveal := 0.
var center_clearance: float
var lap_basis:=Basis.IDENTITY

func _init(plan: Piece,clearance: float,quick: bool,lap:=Basis.IDENTITY) -> void:
	lap_basis=lap
	total = plan.faces
	fast = quick
	radius = plan.display_size()
	final_view = plan.presentation(0.)
	center_clearance = clearance
	gloss.resize(96)
	duration = INTRO
	# Main and half facets of the pavilion, then the crown, stars and table.
	var sequence: Array = [range(8),range(25,41),range(9,17),range(41,57),range(17,25),[8]]
	if plan.kind!=3:
		sequence.clear()
		# Sort by hemisphere and angle so adjacent surfaces meet the lap in order.
		for side in [-1,0,1]:
			var ring: Array[int] = []
			for i in total:
				if signi(roundi(plan.normal(i).z*100.))==side and absf(plan.normal(i).z)<.999:
					ring.append(i)
			ring.sort_custom(func(a,b): return atan2(plan.normal(a).y,plan.normal(a).x)<atan2(plan.normal(b).y,plan.normal(b).x))
			sequence.append(ring)
		for i in total:
			if absf(plan.normal(i).z)>=.999: sequence.append([i])
	for ring in sequence:
		for id in ring:
			var n := plan.normal(id)
			var front := Vector3.RIGHT
			if absf(n.z)<.999:
				var axis := Vector3(n.y,-n.x,0.).normalized()
				front = axis.rotated(n,.85 if n.z<0. else -.88)
			var right := n.cross(front).normalized()
			var pose := lap_basis*Basis(right,n,right.cross(n)).transposed()
			if not order.is_empty():
				var turn := poses[-1].get_rotation_quaternion().angle_to(pose.get_rotation_quaternion())
				# Allow a longer lift for flipping from pavilion to crown.
				duration+=.72 if turn>2. else (.42 if absf(n.z)>.999 else clampf(turn*.158,.065,.26))
			order.append(id)
			poses.append(pose)
			start.append(duration)
			duration+=.58 if absf(n.z)>.999 else (.070 if ring.size()==8 else .052)
			end.append(duration)
	duration+=REVEAL
	assert(order.size()==total)
	hull=plan.hull


func begin(from: Basis) -> void:
	initial = from
	index = 0
	elapsed = 0.
	progress = 0.
	reveal = 0.
	contact = false
	contact_area=0.
	gloss.fill(0.)
	view = from
	drop = 0.

func advance(dt: float) -> void:
	if quick_finish:
		advance_sweep(dt)
		return
	elapsed = minf(duration,elapsed+dt*(maxf(1.,duration/6.2) if fast else 1.))
	while index<total and elapsed>=end[index]:
		gloss[order[index]] = 1.
		index+=1
	contact = false
	contact_area=0.
	var lift := 0.
	if index==total:
		reveal = smoothstep(end[-1],duration,elapsed)
		view = poses[-1].slerp(final_view,reveal)
		lift = smoothstep(end[-1],end[-1]+.57,elapsed)
		progress = 1.
	elif elapsed<start[index]:
		var first := index==0
		var from := initial if first else poses[index-1]
		var begin_at := 0. if first else end[index-1]
		var u := clampf((elapsed-begin_at)/(start[index]-begin_at),0.,1.)
		var flip := start[index]-begin_at>.24
		var blend := smoothstep(0.,1.,u) if first or flip else lerpf(u,smoothstep(0.,1.,u),.32)
		view = from.slerp(poses[index],blend)
		lift = 1.-smoothstep(.24,1.,u) if first else sin(PI*u)*(.87 if flip else .018)
		progress = index/float(total)
	else:
		contact = true
		view = poses[index]
		var u := (elapsed-start[index])/(end[index]-start[index])
		gloss[order[index]] = smoothstep(0.,1.,u)
		progress = (index+u)/float(total)
	var toward_lap := view.transposed()*lap_basis.y
	var height := 0.
	footprint = Vector2(100.,-100.)
	for p in hull: height = maxf(height,p.dot(toward_lap))
	if contact:
		var patch:=PackedVector2Array()
		for p in hull:
			if height-p.dot(toward_lap)>.0001: continue
			var local:=lap_basis.transposed()*(view*p)
			patch.append(Vector2(local.x,local.z))
			var x:=local.x*radius
			footprint.x = minf(footprint.x,x)
			footprint.y = maxf(footprint.y,x)
		if patch.size()>=3:
			var outline:=Geometry2D.convex_hull(patch)
			for i in range(1,outline.size()):
				contact_area+=outline[i-1].cross(outline[i])
			contact_area=absf(contact_area)*.5
	drop = (center_clearance-height*radius)*(1.-lift)

# A single rolling pass for the short session. Use the real cut hull and
# the same per-face gloss array, without fast-forwarding the 57 camera flips.
func advance_sweep(dt: float) -> void:
	elapsed=minf(duration,elapsed+dt*duration/1.5)
	var t:=elapsed/duration
	progress=smoothstep(.13,.78,t)
	reveal=smoothstep(.69,1.,t)
	contact=t>.13 and t<.77
	contact_area=.15 if contact else 0.
	index=mini(total,floori(total*progress))
	for j in total:
		gloss[order[j]]=smoothstep(-3.,3.,progress*(total+6.)-3.-j)
	view=Basis(Vector3.BACK,TAU*smoothstep(.08,.94,t))*initial.slerp(final_view,t)
	var down:=view.transposed()*Vector3(0.,1.,0.)
	var h:=0.
	for p in hull: h=maxf(h,p.dot(down))
	drop=(center_clearance-h*radius)*smoothstep(0.,.14,t)*(1.-smoothstep(.76,1.,t))
	footprint=Vector2(100.,-100.)
	for p in hull:
		if h-p.dot(down)>.055: continue
		var x:=(view*p).x*radius
		footprint.x=minf(footprint.x,x)
		footprint.y=maxf(footprint.y,x)

# One simultaneous polish. The shader's reveal sweep travels over every facet.
func flash(dt:float) -> void:
	const FLASH_TIME:=.34
	elapsed=minf(duration,elapsed+dt*duration/FLASH_TIME)
	var u:=elapsed/duration
	reveal=smoothstep(0.,1.,u)
	progress=smoothstep(.0,.72,u)
	for face in order: gloss[face]=progress
	view=initial.slerp(final_view,reveal)
	if u>=1.: index=total
