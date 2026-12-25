extends RefCounted

# Angle measured from the first seated position. The heel stays on the
# rock, so the handle and the toe move in opposite directions.
const Mason=preload("res://workshop/masonry.gd")
const REST:=.36
const PRESSES:=3 # After insertion, two resisted presses and one release.
const BREAK_FREE:=.265
const EJECT:=.335
const FLIGHT:=.46
const SETTLE:=.13
const TOE:=Vector2(23,10)
const GRIP:=Vector2(-2,-55)
const ORIGIN:=Vector2(10,74)
const INSERT:=Vector2(14,20)
const STEEL:=Mason.STEEL
const RED:=[Color("5a2031"),Color("95233c"),Color("d83b42"),Color("ff8062"),Color("ffccb0")]
var texture:ImageTexture
var pivot:Vector2
var step:=0
var single_press:=false
var seated:=0.
var angle:=0.
var rise:=0.
var shift:=Vector3.ZERO
var tilt:=Basis.IDENTITY

func _init(lip:Vector2) -> void:
	pivot=lip+Vector2(-8,2)
	var img:=Image.create(36,89,false,Image.FORMAT_RGBA8)
	# A lacquered grip, two steel ferrules and a long forged shank.
	for y in range(-72,1):
		var grip:=y>=-69 and y<=-39
		var ferrule:=y in [-72,-71,-70,-38,-37,-36,-35]
		var radius:=6 if grip else 4
		if ferrule: radius=7 if y!=-72 else 5
		var palette:=RED if grip else STEEL
		var row:=y+int(ORIGIN.y)
		var x:=int(ORIGIN.x)-2-radius
		img.fill_rect(Rect2i(x,row,2*radius+1,1),Mason.INK)
		if y in [-72,-70,-39,-35]: continue
		img.fill_rect(Rect2i(x+1,row,2*radius-1,1),palette[0])
		img.fill_rect(Rect2i(x+2,row,radius+1,1),palette[2])
		img.fill_rect(Rect2i(x+3,row,1,1),palette[3])
		if ferrule: img.fill_rect(Rect2i(x+2,row,radius+2,1),STEEL[4])
		if grip:
			for j in range(1,2*radius):
				if (y+72+j/3)%6==0: img.set_pixel(x+j,row,RED[1])
	# Round fulcrum with a flattened, tapered foot, facing the crystal.
	for layer in 4:
		for i in 25:
			var t:=float(i)/24.
			var p:=Vector2(-2,-4).bezier_interpolate(Vector2(-2,12),Vector2(9,9),TOE,t)
			var r:=maxi(1,roundi(4.-2.6*t*t))
			var c:Color=[Mason.INK,STEEL[0],STEEL[2],STEEL[4]][layer]
			if layer==0:
				img.fill_rect(Rect2i(Vector2i((p+ORIGIN).round())-Vector2i(r,r),Vector2i.ONE*(2*r+1)),c)
			else:
				var h:=maxi(1,2*r-layer*2+1)
				img.fill_rect(Rect2i(roundi(p.x+ORIGIN.x)-1,roundi(p.y+ORIGIN.y)-r+1,3,h),c)
	texture=ImageTexture.create_from_image(img)

func grip_point() -> Vector2:
	return pivot-INSERT*(1.-seated)+GRIP.rotated(-REST-angle)

func released() -> bool:
	return step>PRESSES

func advance(t:float,old:float,sound) -> bool:
	var last:=step==PRESSES or single_press
	if single_press and step==0:
		# Keep insertion and release in one continuous lever stroke.
		seated=smoothstep(.015,.18,t)
		if old<.05 and t>=.05: sound.insert_bar()
		if t<.18: return false
		t-=.18
		old-=.18
	if step==0 and not single_press:
		# The first tap only wedges the blade between stone and crystal.
		seated=smoothstep(.04,.235,t)
		if old<.07 and t>=.07: sound.insert_bar()
		if t<.32: return false
	else:
		# Two attempts give progressively more play, but both spring back.
		var pressure:=smoothstep(.015,.18,t)
		if not last: pressure*=1.-smoothstep(.21,.34,t)
		var travel:=.16 if step==1 else .23
		angle=travel*pressure
		if not last:
			angle-=.026*sin(PI*smoothstep(.31,.39,t))
			if t>=.39: angle=0.
		var give:=.85 if step==1 else 1.55
		rise=give*pressure
		if last:
			# Hold under load, then accelerate through the release. Do not
			# ease back to zero speed while the toe is still pushing.
			var strain:=smoothstep(.12,BREAK_FREE,t)
			var snap:=clampf((t-BREAK_FREE)/(EJECT-BREAK_FREE),0.,1.)
			angle+=strain*(.07+.015*sin(110.*t))
			angle=lerpf(angle,1.08,snap*snap)
			var arc:=TOE.rotated(-REST).y-TOE.rotated(-REST-angle).y
			rise=lerpf(rise,arc,snap*snap)
		shift=Vector3(.20,-.82,.16)*rise
		tilt=Basis(Vector3.BACK,.007*rise)
		if old<.065 and t>=.065: sound.lever(step,last)
		if last and old<BREAK_FREE and t>=BREAK_FREE: sound.release_gem()
		if t<(EJECT if last else .39): return false
	step=PRESSES+1 if last else step+1
	return true

# Carry the released crystal past the rim at speed, then ease into
# the working position. Only the final short catch damps the fall.
func flight_position(start:Vector2,finish:Vector2,t:float) -> Vector2:
	var u:=clampf(t/FLIGHT,0.,1.)
	var settle:=clampf((t-FLIGHT)/SETTLE,0.,1.)
	var pos:=start.lerp(finish,1.-(1.-u)*(1.-u))
	pos.y-=4.*63.*u*(1.-u)*(1.-.76*smoothstep(.76,1.,u))
	pos.y+=4.*sin(PI*settle)*(1.-settle)
	return pos

func flight_turn(start:Basis,finish:Basis,t:float) -> Basis:
	# Force the turn in the direction of the lever instead of taking
	# the shortest path back through the socket.
	var u:=clampf(t/FLIGHT,0.,1.)
	var rotation:=(finish*start.transposed()).get_rotation_quaternion()
	if rotation.z<0.: rotation=-rotation
	var spin:=1.-pow(1.-u,1.55)
	return Basis(Quaternion.IDENTITY.slerpni(rotation,spin))*start

func draw(canvas:Node2D,age:float,idle:bool) -> void:
	var entering:=1.-smoothstep(0.,.18,age) if step==0 and idle else 0.
	var exit:=smoothstep(0.,.23,age) if released() else 0.
	if exit>=1.: return
	var recoil:=sin(PI*smoothstep(0.,.11,age)) if released() else 0.
	var pos:=pivot-INSERT*(1.-seated)+Vector2(-9,-16)*entering+Vector2(-58,36)*exit
	canvas.draw_set_transform(pos.round(),-REST-angle-.19*recoil+.46*exit)
	# Hide the part of the blade that has gone beneath the crystal.
	var region:=Rect2(0,0,36-roundi(14.*seated*(1.-exit)),89)
	canvas.draw_texture_rect_region(texture,Rect2(-ORIGIN,region.size),region,Color(1,1,1,(1.-entering)*(1.-exit)))
	canvas.draw_set_transform_matrix(Transform2D.IDENTITY)
