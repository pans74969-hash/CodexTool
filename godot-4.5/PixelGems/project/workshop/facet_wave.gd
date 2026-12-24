extends RefCounted

# Parallel passes in the crystal's own coordinates. Only planes which
# haven't been ground manually participate, so a partial cut survives.
const Piece=preload("res://workshop/workpiece.gd")
# A sustained opening tone gives one plane time to grow. The remaining
# groups close on progressively closer accents in the recorded flourish.
const PHRASES:=[
	{"clip":preload("res://assets/phrase_0.wav"),"marks":[.91,1.48,1.86,2.15,2.36,2.52],"azimuth":-2.45},
	{"clip":preload("res://assets/phrase_1.wav"),"marks":[.86,1.40,1.79,2.06,2.26],"azimuth":-1.23},
	{"clip":preload("res://assets/phrase_2.wav"),"marks":[.81,1.32,1.70,2.02,2.24,2.41],"azimuth":2.9}
]
const RIM:=-2
var style:int
var marks:Array
var duration:float
var clip:AudioStreamWAV
var stone:Piece
var bands:Array=[]
var first_normal:Vector3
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
	marks=PHRASES[style].marks
	duration=clip.get_length()
	stone=piece
	view=pose
	size_px=scale_px
	light.resize(96)
	starts.resize(96)
	plan_bands(already_done)
	plan_turns()
	begin_band()

func plan_bands(already_done:int) -> void:
	var ids:Array[int]=[]
	var notch:Array[int]=[]
	var seed:=-1
	var best:=-INF
	var side:=Vector2.from_angle(PHRASES[style].azimuth)
	var direction:=view.transposed()*Vector3(side.x,side.y,1.).normalized()
	for id in stone.faces:
		if stone.groups[id]<already_done: continue
		if stone.kind==0 and id>=stone.faces-4:
			notch.append(id)
			continue
		ids.append(id)
		var n:=stone.normal(id)
		var stock:=stone.reach(stone.hull,n)-stone.finish[id].w
		# Pick a broad facet facing the player in the actual held pose.
		var score:=n.dot(direction)+minf(stock,.55)
		if (view*n).z<.28: score-=2.
		if stock<.015: score-=3.
		if score>best:
			best=score
			seed=id
	if ids.is_empty():
		bands.append(notch)
		marks=[marks[-1]]
		return
	first_normal=stone.normal(seed)
	ids.erase(seed)
	ids.sort_custom(func(a,b): return stone.normal(a).dot(first_normal)>stone.normal(b).dot(first_normal))
	var front:Array[int]=[seed]
	var back:Array[int]=[]
	for id in ids:
		if (view*stone.normal(id)).z>.12: front.append(id)
		else: back.append(id)
	if stone.kind==3: back.append(RIM)
	# Pair hidden cuts with visible neighbours
	# throughout the pass so no beat is spent solely on the far side.
	var total:=front.size()+back.size()
	var count:=mini(marks.size(),total)
	if count<marks.size(): marks=marks.slice(marks.size()-count)
	var shown:=0
	var offset:=0
	for i in count:
		var fraction:=pow(i/float(maxi(1,count-1)),2.5)
		var limit:=i+1+roundi((total-count)*fraction)
		var reserve:=mini(count-1-i,maxi(0,front.size()-shown-1))
		var min_front:=maxi(limit-back.size(),mini(front.size(),shown+1))
		var max_front:=mini(front.size()-reserve,shown+limit-offset)
		# Let the first small cluster grow entirely in view if possible.
		var desired:=limit if i<2 else roundi(limit*front.size()/float(total))
		var next:=clampi(desired,min_front,max_front)
		var band:=front.slice(shown,next)
		band.append_array(back.slice(offset-shown,limit-next))
		bands.append(band)
		shown=next
		offset=limit
	bands[-1].append_array(notch)

# Use the short gap after a group to present the next group. A restrained
# roll follows the sweep, then unwinds as the last cuts meet at the crown.
func plan_turns() -> void:
	poses.append(view)
	for i in range(1,bands.size()):
		var prior:=poses[-1]
		var normal:=Vector3.ZERO
		for id in bands[i]:
			if id==RIM: continue
			var n:=prior*stone.normal(id)
			if n.z>.12: normal+=n
		var fraction:=i/float(bands.size()-1)
		var limit:=deg_to_rad(14.-9.*fraction)
		var tilt:=Basis.IDENTITY
		if normal.length_squared()>.001:
			var axis:=normal.cross(Vector3.BACK)
			if axis.length_squared()>.0001:
				tilt=Basis(axis.normalized(),minf(limit,.45*normal.angle_to(Vector3.BACK)))
		var roll:=deg_to_rad(5.-2.*fraction)*(1. if style==1 else -1.)
		if fraction>.65: roll=-roll
		poses.append((Basis(Vector3.BACK,roll)*tilt*prior).orthonormalized())

func turn_time(index:int) -> float:
	if index==0: return 0.
	return minf(.16,.36*(marks[index]-marks[index-1]))

func begin_band() -> void:
	for id in bands[completed]:
		if id==RIM:
			continue
		starts[id]=maxf(stone.finish[id].w,stone.reach(stone.hull,stone.normal(id)))

func cut_band(index:int,t:float) -> void:
	var u:=smoothstep(.0,1.,t)
	for id in bands[index]:
		if id==RIM:
			stone.set_rim(lerpf(1.49,1.,u))
			continue
		var f:=stone.finish[id]
		f.w=lerpf(starts[id],f.w,u)
		stone.cuts[id]=f
		light[id]=smoothstep(.01,.25,t)

func advance(dt:float) -> bool:
	elapsed=minf(duration,elapsed+dt)
	# Finish every plane even when a slow frame crosses several attacks.
	while completed<bands.size():
		var start:float=0. if completed==0 else marks[completed-1]
		var end:float=marks[completed]
		light.fill(0.)
		var ready:=start+turn_time(completed)
		if elapsed<ready:
			view=poses[completed-1].slerp(poses[completed],smoothstep(start,ready,elapsed))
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
		var glow:=1.-smoothstep(.035,.15,elapsed-marks[completed-1])
		for id in bands[completed-1]:
			if id!=RIM: light[id]=glow
	return elapsed>=duration
