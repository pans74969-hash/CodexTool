extends Node3D

const Parts=preload("res://shop/joinery.gd")
const Map=preload("res://shop/cellar_model.gd")
const GRID=Parts.GRID
const SKIN:="ffc68b"
const HAIR:="532537"
const AUBURN:="933e2b"
const SHIRT:="fff0c5"
const APRON:="147669"
const PANTS:="33415a"
const SHOE:="432235"
const START:=Vector3(65,0,112)
const FINISH:=Vector3(9,-Map.DROP,58)
var body:MeshInstance3D
var boots:Array[MeshInstance3D]=[]
var limbs:Array[MeshInstance3D]=[]
var shadow:MeshInstance3D
var path:Array[Vector3]=[]
var yaw:Array[float]=[]
var times:Array[float]=[]
var duration:=0.
var mat:ShaderMaterial
var root_at:=START

func part(model:Parts) -> MeshInstance3D:
	var piece:=MeshInstance3D.new()
	piece.mesh=model.mesh()
	piece.material_override=mat
	add_child(piece)
	return piece

func build(shading:ShaderMaterial) -> void:
	mat=shading
	var m:=Parts.new()
	# Upper body origin is the pelvis, face looks along +Z.
	m.lathe(0,0,0,[[0,4.9],[7,4.1],[10.5,5.3],[12,3.3]],SHIRT,10,.8)
	m.lathe(0,0,-2,[[0,5.4],[5,4.5],[7,4.3]],APRON,10,.85)
	m.block(-3,2.5,5,6,1.4,5.8,APRON)
	m.block(-4,2.65,4,8,1.05,1.7,"154b54")
	m.block(-1,3.8,4,2,.7,1.7,Parts.GOLD)
	for side in [-1.,1.]:
		m.rod(Vector3(2.5*side,10.5,3.6),Vector3(2.5*side,12,.2),.68,"aa6334")
		m.block(2.5*side-.5,3.85,9.8,1,.6,1,Parts.GOLD)
	m.lathe(0,0,11,[[0,2.4],[3,2.5]],SKIN,8)
	m.lathe(0,.55,12.3,[[0,3.45],[2,5.55],[8,6.0],[10,5.1]],SKIN,10,.95,Vector3.UP,3)
	m.lathe(0,-1.45,14,[[0,5.45],[4,6.75],[8,6.8],[11,5.7],[12,3.4]],HAIR,10)
	m.lathe(0,-.4,20.6,[[0,6.55],[2,7.1],[5,5.65],[6.7,3.8]],"77312b",10)
	m.lathe(0,-4.5,24,[[0,2.6],[2,4.25],[5,4.15],[6.6,2.4]],AUBURN,9)
	m.lathe(0,-4.5,24.5,[[0,3.6],[1.2,3.85]],Parts.GOLD,9)
	for side in [-1.,1.]:
		m.block(5.1*side-.9,2,15,1.8,2.25,7,HAIR)
		m.block(side*2.3-.83,5.80,16,1.68,1.12,2.65,"271d32",3)
		m.block(side*3.6-.7,5.3,15,1.45,.55,.82,"e47854",3)
		m.block(side*5.55-.6,3.,13.6,1.2,1,1.8,Parts.GOLD)
	m.block(-4.6,4.9,19,2.45,1,4,"763032")
	m.block(-2.2,5.6,20,2.45,1,3.4,AUBURN)
	m.block(.1,5.45,21,3.5,1,2.6,"b45731")
	m.block(-5.7,3.8,21,1.8,1.3,1.8,Parts.GOLD)
	body=part(m)
	for side in 2:
		var shoe:=Parts.new()
		shoe.block(-1.43,-1.42,0,2.86,3.35,2.35,SHOE)
		shoe.block(-1.42,-1.35,2.3,2.84,2.58,1.07,"763a31")
		boots.append(part(shoe))
		for k in 4:
			var segment:=Parts.new()
			var radius:float=[1.48,1.34,1.95,1.37][k]
			segment.lathe(0,0,0,[[0,radius],[1,radius*.93]],[PANTS,PANTS,SHIRT,SKIN][k],8)
			limbs.append(part(segment))
	var disk:=Parts.new()
	disk.lathe(0,0,0,[[0,5.7],[.12,5.7]],"49344b",12,.69,Vector3.UP,9)
	shadow=part(disk)
	route()
	pose_at(0.,false)

func straight(end:Vector3,count:int,angle:float) -> void:
	var start:Vector3=path.back()
	for i in range(1,count+1):
		path.append(start.lerp(end,float(i)/count))
		yaw.append(angle)

# Cut from the public counter straight to the concealed door. The rest
# of the shot, including all sixteen stair contacts, runs in world space.
const CUT:=.59
const OPEN:=1.21
var landing_time:=0.
var foot_time:=0.
var bench_time:=0.

func route() -> void:
	path=[Vector3(108,0,39)]
	yaw=[PI]
	straight(Vector3(108,0,11),5,PI)
	straight(Vector3(Map.MIRROR.x-Map.X0+Map.RUN*.5,0,11),1,-PI*.5)
	var top:=path.size()
	for i in Map.COUNT:
		path.append(Map.MIRROR-Vector3(Map.X0+(i+.5)*Map.RUN,(i+1)*Map.RISE,Map.LANE))
		yaw.append(-PI*.5)
	var bottom:=path.size()
	straight(Vector3(27,-Map.DROP,11),2,-PI*.5)
	straight(Vector3(27,-Map.DROP,39),4,0.)
	straight(Vector3(9,-Map.DROP,39),3,-PI*.5)
	straight(FINISH,3,0.)
	duration=OPEN
	for i in path.size():
		times.append(duration)
		if i==top:landing_time=duration
		if i==bottom:foot_time=duration
		if i>=top and i<bottom:
			# Linger on the first and last treads, run through the middle.
			var u:=float(i-top)/(Map.COUNT-1)
			duration+=.066+.053*pow(2.*u-1.,2.)
		else:
			duration+=.093 if i<bottom else .083
	bench_time=duration
	times.append(duration)
	path.append(FINISH)
	yaw.append(1.51)
	duration+=.22
	times.append(duration)

func place_segment(k:int,a:Vector3,b:Vector3) -> void:
	var axis:=(b-a)*GRID
	var y:=axis.normalized()
	var x:=Vector3.FORWARD.cross(y).normalized()
	if x.length_squared()<.01:x=Vector3.RIGHT
	limbs[k].transform=Transform3D(Basis(x,axis/GRID.y,x.cross(y)),a*GRID)

func foot_at(i:int,side:float) -> Vector3:
	return path[i]+Vector3.RIGHT.rotated(Vector3.UP,yaw[i])*side*2.

func pose_at(seconds:float,ascending:bool) -> void:
	var shop_shot:=seconds<CUT
	var last:=path.size()-1
	var i:=clampi(times.bsearch(seconds,true)-1,0,last)
	var u:=clampf(inverse_lerp(times[i],times[i+1],seconds),0.,1.)
	var prev:=maxi(i-1,0)
	var next:=mini(i+1,last)
	var phase:=i+u
	var gait:=smoothstep(0.,1.4,phase)*(1.-smoothstep(last-1.,last+1.,phase))
	var reach:=smoothstep(CUT,CUT+.14,seconds)*(1.-smoothstep(CUT+.22,OPEN,seconds))
	var end_blend:=smoothstep(last-2.,last*1.,phase)
	gait*=1.-end_blend
	var bob:=sin(PI*u)*gait
	root_at=path[prev].lerp(path[i],.5).lerp(path[i].lerp(path[next],.5),u)
	var turn:=lerp_angle(yaw[i],yaw[next],smoothstep(.15,1.,u))
	var start_blend:=smoothstep(0.,1.55,phase)
	if ascending:turn+=PI*start_blend
	turn=lerp_angle(turn,1.51,end_blend)
	if shop_shot:
		root_at=START
		turn=lerp_angle(PI*.24,-PI*.42,smoothstep(.04,.46,seconds))
	var rot:=Basis(Vector3.UP,turn)
	var forward:=rot.z
	var right:=rot.x
	var pelvis:=root_at+Vector3.UP*(11.6+.95*bob)
	var swing:=cos(phase*PI)*gait
	body.transform=Transform3D(rot*Basis(Vector3.RIGHT,.05*gait)*Basis(Vector3.UP,swing*.10),pelvis*GRID)
	shadow.visible=path[i].y==path[next].y and path[prev].y==path[i].y
	shadow.position=(root_at+Vector3.UP*.22)*GRID
	for k in 2:
		var side:=(k*2.-1.)*(-1. if ascending else 1.)
		var foot:=foot_at(i,side)
		var shoe_angle:=yaw[i]
		if i%2==k:
			var a:=foot_at(prev,side)
			var b:=foot_at(next,side)
			var fall:=a.y-b.y
			# Leading foot clears the nosing before it drops. Reversing the
			# timeline lifts the toe before crossing the same nosing uphill.
			var slide:=smoothstep(.03,.88,u) if fall>0. else smoothstep(0.,1.,u)
			foot=a.lerp(b,slide)
			foot.y=lerpf(a.y,b.y,smoothstep(.47,1.,u))+sin(PI*u)*(1.8 if fall>0. else 2.)*gait
			shoe_angle=lerp_angle(yaw[prev],yaw[next],slide)
		var sign_side:=k*2.-1.
		var rest:=root_at+right*sign_side*2.
		foot=rest.lerp(foot,gait)
		var shoe_turn:=lerp_angle(turn,shoe_angle+(PI if ascending else 0.),gait)
		boots[k].transform=Transform3D(Basis(Vector3.UP,shoe_turn),foot*GRID)
		var hip:=pelvis+right*(sign_side*2.)
		var ankle:=foot+Vector3.UP*2.2
		var leg:=ankle-hip
		var bend:=(forward-leg.normalized()*forward.dot(leg.normalized())).normalized()
		var knee:=(hip+ankle)*.5+bend*sqrt(maxf(0.,36.-leg.length_squared()*.25))
		place_segment(k*4,hip,knee)
		place_segment(k*4+1,knee,ankle)
		var shoulder:=pelvis+right*sign_side*4.75+Vector3.UP*10.5
		var elbow:=shoulder+right*sign_side*1.55-Vector3.UP*4.9+forward*(swing*side*2.4)
		var hand:=elbow+forward*(1.95+swing*side*2.)-Vector3.UP*3.85
		if k==1:
			elbow=elbow.lerp(shoulder+forward*4.8-Vector3.UP*2.,reach)
			hand=hand.lerp(shoulder+forward*9.-Vector3.UP,reach)
		place_segment(k*4+2,shoulder,elbow)
		place_segment(k*4+3,elbow,hand)
