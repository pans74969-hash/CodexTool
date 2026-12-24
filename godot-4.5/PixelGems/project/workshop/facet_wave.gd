extends RefCounted

# Parallel passes in the crystal's own coordinates. Only planes which
# haven't been ground manually participate, so a partial cut survives.
const Piece=preload("res://workshop/workpiece.gd")
# Keep a regular pulse, with a little more room for the opening and final reveal.
const BEAT:=.78
const RING_BEAT:=.43
const HOLD:=.13
const TURN:=.31
const SETTLE:=.06
const PHRASES:=[
	{"clip":preload("res://assets/phrase_0.wav")},
	{"clip":preload("res://assets/phrase_1.wav")},
	{"clip":preload("res://assets/phrase_2.wav")}
]
var phrase_start:=0.
var phrase_started:=false
const RIM:=-2
var style:int
var marks:Array
var duration:float
var clip:AudioStreamWAV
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
	clip=PHRASES[style].clip
	marks=[]
	stone=piece
	entry=pose
	view=pose
	size_px=scale_px
	light.resize(96)
	starts.resize(96)
	plan_bands(already_done)
	for i in bands.size():
		marks.append(.88 if i==0 else marks[-1]+(RING_BEAT if short_beat(i) else BEAT))
	duration=marks[-1]+.48
	phrase_start=maxf(0.,duration-clip.get_length())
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

func short_beat(index:int) -> bool:
	return index>1 and absf(angles[index]-angles[index-1])<16.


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
		poses.append(Basis(axis,side*deg_to_rad(angles[i])))

func turn_time(index:int) -> float:
	if index==0: return 0. if entry.is_equal_approx(poses[0]) else .44
	return HOLD+(.085 if short_beat(index) else TURN)+SETTLE

func begin_band() -> void:
	for id in bands[completed]:
		if id==RIM:
			continue
		starts[id]=maxf(stone.finish[id].w,stone.reach(stone.hull,stone.normal(id)))

func cut_band(index:int,t:float) -> void:
	var u:=smoothstep(.06,1.,t)
	for id in bands[index]:
		if id==RIM:
			stone.set_rim(lerpf(1.49,1.,u))
			continue
		var f:=stone.finish[id]
		f.w=lerpf(starts[id],f.w,u)
		stone.cuts[id]=f
		light[id]=smoothstep(.12,.85,t)

func advance(dt:float) -> bool:
	elapsed=minf(duration,elapsed+dt)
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
		cut_band(completed,inverse_lerp(ready,end,minf(elapsed,end)))
		if elapsed<end: break
		completed+=1
		stone.hull=stone.vertices(stone.cuts,true,stone.rim)
		if completed<bands.size(): begin_band()
	stone.mat.set_shader_parameter("planes",stone.cuts)
	if completed==bands.size(): light.fill(0.)
	if completed>0:
		var glow:=1.-smoothstep(.045,HOLD,elapsed-marks[completed-1])
		for id in bands[completed-1]:
			if id!=RIM: light[id]=glow
	return elapsed>=duration
