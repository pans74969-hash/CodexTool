extends RefCounted

const Lens=preload("res://shop/seated_view.gd")
const INK:=Color("56515c")
# A visitor leans a little over the far side of the counter. Outline
# coordinates are centimetres from the centre of the crown, Y down.
const HEIGHT:=149.
const DISTANCE:=Lens.BACK.z+15.
const PROFILE:=[
	Vector2(0,0),Vector2(3,0),Vector2(6,1),Vector2(8,3.5),Vector2(8.5,6),
	Vector2(8,8.5),Vector2(6,10),Vector2(10,11),Vector2(13,13.5),
	Vector2(15.5,17.5),Vector2(16,21),Vector2(15.5,25),Vector2(14,28),
	Vector2(15.5,27.5),Vector2(16.5,28.5),Vector2(16.5,30.5),
	Vector2(15,32),Vector2(13,32),Vector2(11,35),Vector2(7,38),
	Vector2(5,38.5),Vector2(5,41),Vector2(8,40),Vector2(9.5,42),
	Vector2(16,44),Vector2(19,46),Vector2(18,52),Vector2(16,58),
	Vector2(14,66),Vector2(14,70),Vector2(18,81),Vector2(22,130),Vector2(0,130)
]
const SLEEVE:=[
	Vector2(13,44),Vector2(17,44),Vector2(21,45),Vector2(24,48),
	Vector2(25,51),Vector2(25,55),Vector2(27.5,63),Vector2(28,67),
	Vector2(27,70),Vector2(24,73),Vector2(16,78),Vector2(15.5,77),
	Vector2(10,79),Vector2(7,78),Vector2(7,75),Vector2(12.5,72),Vector2(12,71),
	Vector2(19,66),Vector2(17,59),Vector2(14,56)
]
const DROP:=[Vector2(14.5,31),Vector2(15.5,31),Vector2(15.5,33),
	Vector2(17,35),Vector2(15,37.5),Vector2(13,35),Vector2(14.5,33)]


const WALK_TIME:=1.82
const STEPS:=4
var elapsed:=0.

func advance(dt:float,look:float) -> bool:
	# Wait until the first clear view of the room. Once started, walking
	# is independent of the viewer, even if they look down again.
	if elapsed>=WALK_TIME or (elapsed==0. and look<.94):return false
	elapsed=minf(WALK_TIME,elapsed+dt)
	return true

func draw(canvas:CanvasItem,lens:Lens) -> void:
	if elapsed<=0.:return
	var t:=elapsed/WALK_TIME
	# Come around from the left, then take a shorter final step straight
	# up to the counter. All distances and the step arc are in cm.
	var brake:=maxf(0.,t-.7)
	var u:=minf(1.,(t-brake*brake/.6)/.85)
	var pace:=PI*STEPS*t
	var moving:=1.-smoothstep(.75,1.,t)
	var sway:=sin(pace)*moving
	var bounce:=(sin(pace)*sin(pace)-.5)*3.1*moving
	var root:=Vector3(-106.*pow(1.-u,1.55)+1.65*sway,HEIGHT-Lens.DESK+bounce,
		DISTANCE+64.*(1.-u)*(.60+.40*u))
	var turn:=.91*(1.-smoothstep(.23,.87,t))
	var shoulders:=turn+.085*sway
	var head:=turn*.62
	var torso:=PackedVector2Array()
	for side:float in [-1.,1.]:
		for shape in [PROFILE,SLEEVE,DROP]:
			var points:=PackedVector2Array()
			var sleeve:bool=shape==SLEEVE
			for p:Vector2 in shape:
				var neck:=smoothstep(37.,44.,p.y)
				var angle:=lerpf(head,shoulders,neck)
				var local:=Vector3(side*p.x,-p.y,0.)
				if sleeve:
					# Swing about each shoulder, with opposite leading arms.
					var joint:=Vector3(side*17.,-45.,0.)
					local=joint+(local-joint).rotated(Vector3.RIGHT,side*.21*sway)
				local=local.rotated(Vector3.UP,-angle)
				local.x+=moving*(1.-neck)*1.5
				local.y+=side*neck*sway*.8
				points.append(lens.project(root+local))
			if shape==PROFILE:
				# One outline avoids subpixel cracks at the centre during a turn.
				if side<0.:
					torso=points
				else:
					points.reverse()
					torso.append_array(points.slice(1,points.size()-1))
					canvas.draw_colored_polygon(torso,INK)
			else:
				canvas.draw_colored_polygon(points,INK)
