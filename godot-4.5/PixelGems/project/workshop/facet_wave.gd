extends RefCounted

# Parallel passes in the crystal's own coordinates. Only planes which
# haven't been ground manually participate, so a partial cut survives.
const Piece=preload("res://workshop/workpiece.gd")
# Visual cue points measured on the finished marimba recording, including
# its lead-in. The recording plays once, continuously, at its original speed.
const ATTACKS:=[.54,.82,1.105,1.385,1.69,2.225,2.545,2.825,3.335,3.685]
const HOLD:=.065
const SETTLE:=.018
const VIEWS:=3
const RIM:=-2
var style:int
var marks:Array
var duration:float
var stone:Piece
var bands:Array=[]
var angles:Array[float]=[0.]
var entry:Basis
var view:Basis
var poses:Array[Basis]=[]
var starts:=PackedFloat32Array()
var light:=PackedFloat32Array()
var elapsed:=0.
var completed:=0
var size_px:=0.

static func fit(points:PackedVector3Array) -> float:
	var radius:=.01
	for p in points: radius=maxf(radius,p.length())
	return minf(64.,66./radius)

func _init(piece:Piece,already_done:int,pose:Basis,scale_px:float,variant:int) -> void:
	style=variant
	marks=[]
	stone=piece
	entry=pose
	view=pose
	size_px=scale_px
	light.resize(96)
	starts.resize(96)
	plan_bands(already_done)
	match_recording()
	duration=ATTACKS[-1]+.53
	plan_turns()
	begin_band()

func plan_bands(already_done:int) -> void:
	# Work in cut coordinates. Z points through the table toward the viewer.
	var available:Array[int]=[]
	var notch:Array[int]=[]
	var seed:=-1
	var top:=-INF
	for id in stone.faces:
		if stone.groups[id]<already_done: continue
		if stone.kind==0 and id>=stone.faces-4:
			notch.append(id)
			continue
		available.append(id)
		var n:=stone.normal(id)
		var score:=n.z+minf(.12,maxf(0.,stone.reach(stone.hull,n)-stone.finish[id].w))*.1
		if score>top:
			top=score
			seed=id
	if available.is_empty():
		bands.append(notch)
		return
	available.erase(seed)
	bands.append([seed])
	# One real bevel in each remaining quadrant. Prefer outline planes,
	# then the nearest crown facet for cuts without a straight girdle.
	var corners:Array[int]=[]
	for q in 4:
		var best:=-INF
		var chosen:=-1
		var sx:=1. if q%2==0 else -1.
		var sy:=1. if q<2 else -1.
		for id in available:
			var n:=stone.normal(id)
			if n.x*sx<.001 or n.y*sy<.001: continue
			var reach:=stone.reach(stone.hull,n)-stone.finish[id].w
			var score:=minf(absf(n.x),absf(n.y))-.24*absf(n.z)
			if n.z<-.01: score-=1.
			if reach<.005: score-=2.
			if score>best:
				best=score
				chosen=id
		if chosen>=0:
			corners.append(chosen)
			available.erase(chosen)
	if not corners.is_empty():
		bands.append(corners)
		angles.append(0.)
	plan_rings(available,notch)

# IDs are in construction order, not convex-hull order. A tier follows the
# outline, including the different slopes on the long and short sides.
# 0 = girdle, negative = pavilion, positive = crown, outside to inside.
static func tier(kind:int,id:int,faces:int) -> int:
	match kind:
		1,4: return [0,1,2,3,-1,-2,-3,-4][id%8]
		0,2:
			if id>=faces-(6 if kind==0 else 2):
				if kind==0 and id>=faces-4: return 5 if id%2==0 else -4
				return -3
			return [0,1,2,-1,-2,3][id%6]
		3:
			if id<8: return -2
			if id<17: return 2
			if id<25: return 3
			if id<41: return -1
			return 1
		5:
			if id>=64: return -3
			if id>=56: return 4
			return [0,2,-2,0,1,3,-1][id%7]
	if id>=faces-2: return -5
	if kind>=18 and kind!=28: return id%5
	if kind==14: return [0,1,2,-1,-2,-3,3,-4][id%8]
	if kind in [11,12,17]: return [0,1,2,-1,-2,-3][id%6]
	return [0,1,2,-1,3,-2][id%6]

func plan_rings(ids:Array[int],notch:Array[int]) -> void:
	var rings:Dictionary={}
	for id in ids+notch:
		var key:=tier(stone.kind,id,stone.faces)
		if not rings.has(key):
			var empty:Array[int]=[]
			rings[key]=empty
		rings[key].append(id)
	if stone.kind==3:
		var rim:Array[int]=[RIM]
		rings[0]=rim
	if rings.has(0): add_pass(rings[0],45.)
	# Turn toward the pavilion, then hold a nearly straight-on view over
	# the crown so consecutive nested outlines can be compared.
	for k in range(1,6):
		if rings.has(-k): add_pass(rings[-k],105. if k==5 else 85.+k*7.)
	for k in range(1,6):
		if rings.has(k): add_pass(rings[k],maxf(5.,26.-5.*k))

func match_recording() -> void:
	# Keep the opening facet and corners intact. Combine neighbouring tiers
	# for dense cuts, or work alternating facets of a wide tier in two passes.
	while bands.size()>ATTACKS.size():
		var merge:=3
		for i in range(4,bands.size()):
			if absf(angles[i]-angles[i-1])<absf(angles[merge]-angles[merge-1]): merge=i
		bands[merge-1].append_array(bands[merge])
		bands.remove_at(merge)
		angles.remove_at(merge)
	while bands.size()<ATTACKS.size():
		var split:=-1
		var pairs:=0
		for band in bands:
			if band.size()>1: pairs+=1
		for i in range(3,bands.size()):
			if bands[i].size()>1 and (split<0 or bands[i].size()>bands[split].size()): split=i
		# Leave the final pair together when most facets were cut by hand.
		if split<0 or (pairs==1 and bands[split].size()==2): break
		var tier_faces:Array=bands[split]
		bands[split]=tier_faces.slice(0,tier_faces.size(),2)
		bands.insert(split+1,tier_faces.slice(1,tier_faces.size(),2))
		angles.insert(split+1,angles[split]+2.5)
	# Very short partial passes can run out of material. Never recut a face.
	for i in bands.size():
		var index:=roundi(float(i)*(ATTACKS.size()-1)/maxi(1,bands.size()-1))
		marks.append(ATTACKS[index])


func add_pass(ids:Array[int],degrees:float) -> void:
	if ids.is_empty(): return
	bands.append(ids)
	angles.append(degrees)

func plan_turns() -> void:
	# Unwind a hand-rotated or wheel-facing stone before the first contact.
	var front:=view.z.dot(Vector3.BACK)
	if front<.62 or view.y.y<.45 or front>.99:
		poses.append(Basis(Vector3.RIGHT,-.27)*Basis(Vector3.UP,.48))
	else:
		poses.append(view)
	var side:float=-1. if style==1 else 1.
	var axis:=Vector3.UP if style!=2 else Vector3.RIGHT
	for i in range(1,angles.size()):
		# Carry the large pavilion-to-crown rotation across the longer breaths.
		var angle:=angles[i]
		if marks[i]-marks[i-1]<.4 and i>=4:
			angle=clampf(angle,angles[i-1]-42.,angles[i-1]+42.)
		if i>=2 and absf(angle-angles[i-1])<1.:
			angle=angles[i-1]+2.5
		angles[i]=angle
		poses.append(Basis(axis,side*deg_to_rad(angle)))

func turn_time(index:int) -> float:
	if index==0: return 0. if entry.is_equal_approx(poses[0]) else .24
	var gap:float=marks[index]-marks[index-1]
	var turn:=poses[index-1].get_rotation_quaternion().angle_to(poses[index].get_rotation_quaternion())
	return HOLD+minf(.045+.122*turn,gap*.48)+SETTLE

func begin_band() -> void:
	for id in bands[completed]:
		if id==RIM:
			continue
		starts[id]=maxf(stone.finish[id].w,stone.reach(stone.hull,stone.normal(id)))

func cut_band(index:int,t:float) -> bool:
	var changed:=false
	var u:=smoothstep(.06,1.,t)
	for id in bands[index]:
		if id==RIM:
			stone.set_rim(lerpf(1.49,1.,u))
			continue
		var f:=stone.finish[id]
		f.w=lerpf(starts[id],f.w,u)
		if stone.cuts[id].w!=f.w:
			stone.cuts[id]=f
			changed=true
		light[id]=smoothstep(.12,.85,t)
	return changed

func advance(dt:float) -> bool:
	elapsed=minf(duration,elapsed+dt)
	var planes_changed:=false
	# Finish every plane even when a slow frame crosses several attacks.
	while completed<bands.size():
		var start:float=0. if completed==0 else marks[completed-1]
		var end:float=marks[completed]
		light.fill(0.)
		var ready:=start+turn_time(completed)
		if elapsed<ready:
			var origin:=entry if completed==0 else poses[completed-1]
			var turn_start:=start if completed==0 else start+HOLD
			var turn_end:=ready if completed==0 else ready-SETTLE
			view=origin.slerp(poses[completed],smoothstep(turn_start,turn_end,elapsed))
			break
		view=poses[completed]
		if cut_band(completed,inverse_lerp(ready,end,minf(elapsed,end))):
			planes_changed=true
		if elapsed<end: break
		completed+=1
		stone.hull=stone.vertices(stone.cuts,true,stone.rim)
		if completed<bands.size(): begin_band()
	if planes_changed: stone.mat.set_shader_parameter("planes",stone.cuts)
	if completed==bands.size(): light.fill(0.)
	if completed>0:
		var glow:=1.-smoothstep(.045,HOLD,elapsed-marks[completed-1])
		for id in bands[completed-1]:
			if id!=RIM: light[id]=glow
	return elapsed>=duration
