extends RefCounted

# All distances are in the workshop's 216 x 320 pixel grid. The striking
# face and the chisel cap share an anchor at contact, even after mirroring.
const Bench=preload("res://workshop/bench.gd")
const WINDUP:=.039
const HIT:=.14
const HOLD:=.042
const END:=.46
const TIPS:=[Vector2(57,117),Vector2(159,117),Vector2(126,144),Vector2(116,159)]
const INK:=Bench.INK
const STEEL:=[Color("33415e"),Color("617595"),Color("9bb4d1"),Color("d8eafa"),Color("fffdfa")]
const BRASS:=[Color("83402c"),Color("c67136"),Color("f4aa45"),Color("ffe096")]
const HANDLE_LENGTH:=51.
const SHAFT:=35.
const FACE:=15.
var hammer: ImageTexture
var chisel: ImageTexture
var trimming: ImageTexture
var hammer_pose:Transform2D
var chisel_pose:Transform2D

func on_tool(pos:Vector2) -> bool:
	var h:=hammer_pose.affine_inverse()*pos
	var c:=chisel_pose.affine_inverse()*pos
	return Rect2(-13,-18,26,36).has_point(h) or Rect2(0,-8,58,16).has_point(h) or Rect2(-9,-2,18,39).has_point(c)

# Draw in the tools' own coordinates. x runs down the handle and y points
# towards the working face. The steel bands and pins are single pixel details.
func bar(img: Image,x:int,y:int,w:int,h:int,c:Color) -> void:
	img.fill_rect(Rect2i(x,y,w,h),c)

func _init() -> void:
	var img:=Image.create(70,32,false,Image.FORMAT_RGBA8)
	# Hickory handle with a brass socket and leather grip.
	bar(img,14,11,52,10,INK)
	bar(img,16,12,49,8,BRASS[0])
	bar(img,16,12,48,5,BRASS[1])
	bar(img,16,12,48,2,BRASS[3])
	bar(img,29,15,9,1,BRASS[2])
	bar(img,39,10,26,12,INK)
	bar(img,40,11,24,10,Color("633334"))
	bar(img,40,12,24,6,Color("a04b32"))
	bar(img,40,12,24,2,Color("dc8051"))
	for x in [44,50,56]:
		for y in 10: bar(img,x-y/4,11+y,1,1,Color("553035"))
	for x in [20,37,61]:
		bar(img,x,10,6,12,INK)
		bar(img,x+1,11,4,10,BRASS[0])
		bar(img,x+1,11,4,6,BRASS[2])
		bar(img,x+1,12,4,2,BRASS[3])
	# Chamfered, double-faced club hammer, center at (11,16).
	for y in 32:
		var edge:=mini(y,31-y)
		var w:=10 if edge<7 else 9 if edge<9 else 8
		if edge<2: w-=2-edge
		bar(img,11-w,y,2*w+1,1,INK)
		if edge==0 or edge==6: continue
		bar(img,12-w,y,2*w-1,1,STEEL[0])
		bar(img,12-w,y,2*w-5,1,STEEL[1])
		bar(img,12-w,y,4,1,STEEL[2])
		bar(img,13-w,y,1,1,STEEL[4])
		if edge==1 or edge==5: bar(img,12-w,y,2*w-1,1,STEEL[3 if edge==1 else 2])
		if edge==2: bar(img,12-w,y,2*w-4,1,STEEL[2])
	bar(img,7,11,9,10,INK)
	bar(img,6,12,11,8,INK)
	bar(img,7,12,9,8,BRASS[0])
	bar(img,7,12,9,6,BRASS[2])
	bar(img,8,12,7,2,BRASS[3])
	bar(img,9,14,5,4,INK)
	bar(img,10,14,3,3,STEEL[2])
	bar(img,10,14,2,1,STEEL[4])
	hammer=ImageTexture.create_from_image(img)
	img=Image.create(19,36,false,Image.FORMAT_RGBA8)
	for y in 36:
		var w:=mini(4,1+(35-y)/3)
		if y<=5: w=7 if y>0 and y<5 else 6
		elif y<=19: w=5
		elif y<=23: w=9 if y in [21,22] else 8
		bar(img,9-w,y,2*w+1,1,INK)
		if y in [0,5,20,23,35]: continue
		var gold:=y>=6 and y<=22
		var tones:=BRASS if gold else STEEL
		bar(img,10-w,y,2*w-1,1,tones[0])
		bar(img,10-w,y,w+1,1,tones[2])
		bar(img,10-w,y,maxi(1,w/2),1,tones[3])
		if y in [1,2]: bar(img,10-w,y,2*w-1,1,STEEL[4 if y==1 else 2])
		if y in [9,14,18]: bar(img,10-w,y,2*w-1,1,BRASS[0])
	chisel=ImageTexture.create_from_image(img)
	# A lighter, all-steel trimming tool with a narrow flat blade.
	img=Image.create(19,36,false,Image.FORMAT_RGBA8)
	for y in 36:
		var w:=5 if y<5 else 3 if y<25 else 2 if y<32 else 1
		bar(img,9-w,y,2*w+1,1,INK)
		if y in [0,4,24,35]: continue
		bar(img,10-w,y,2*w-1,1,STEEL[1])
		bar(img,10-w,y,w,1,STEEL[3])
		if y in [1,17,19,21]: bar(img,10-w,y,2*w-1,1,STEEL[4] if y==1 else STEEL[0])
	trimming=ImageTexture.create_from_image(img)

static func axis(step:int) -> Vector2:
	if step<2: return Vector2(-.43 if step==0 else .43,-.90).normalized()
	return Vector2(.56,-.83).normalized()

static func kick(step:int,elapsed:float,below:bool=false) -> Vector2:
	var t:=elapsed-HIT
	if t<0. or t>.17: return Vector2.ZERO
	var direction:=axis(step)
	if below: direction.y*=-1.
	return (-direction*3.*cos(t*64.)*pow(1.-t/.17,2.)).round()

func ray(canvas:Node2D,a:Vector2,b:Vector2,c:Color,width:float=1.) -> void:
	canvas.draw_line(a.round(),b.round(),c,width,false)

func sparks(canvas:Node2D,p:Vector2,axis_out:Vector2,t:float) -> void:
	var u:=t/.14
	if u>=1.: return
	if t<.055:
		var r:=roundi(13.-t*135.)
		ray(canvas,p-Vector2.RIGHT*r,p+Vector2.RIGHT*r,BRASS[2],3.)
		ray(canvas,p-Vector2.DOWN*r,p+Vector2.DOWN*r,BRASS[2],3.)
		ray(canvas,p-Vector2.RIGHT*r,p+Vector2.RIGHT*r,Color.WHITE)
		ray(canvas,p-Vector2.DOWN*r,p+Vector2.DOWN*r,Color.WHITE)
		canvas.draw_rect(Rect2(p.round()-Vector2(3,3),Vector2(7,7)),Color.WHITE)
	for i in 8:
		var d:=axis_out.rotated((1.15+.32*(i%4))*(1. if i<4 else -1.))
		var q:=p+d*(5.+(23.+i%3*6.)*(1.-(1.-u)*(1.-u)))+Vector2.DOWN*u*u*12.
		var tail:=q-d*(1.-u)*8.
		ray(canvas,tail,q,Color("d87829",1.-u*u),3. if u<.52 else 1.)
		ray(canvas,tail,q,Color("fff8bd",1.-u*u))

func draw(canvas:Node2D,step:int,elapsed:float,clock:float,ready_age:float,contact:Vector2,small:bool,detailed:bool,fresh:bool,free:bool=false,from_below:bool=false,poised:bool=false,overhead:bool=false) -> void:
	var upper:=step<2
	var fine:=detailed and not upper
	var out:=axis(step)
	var below:=free and from_below
	if free:
		out=Vector2(-.43 if step%2==0 else .43,.90 if below else -.90).normalized()
	var grip:=Vector2(-out.y,out.x)*(-1. if step==1 or (free and step==3) else 1.)
	if overhead: grip=-grip
	if below: grip=-grip
	var t:=elapsed-HIT
	var lift:=.57+.07*sin(clock*4.)
	if poised: lift=.64+.18*sin(clock*4.)
	var rest:=lift
	if elapsed>=0.:
		lift=lerpf(lift,1.,smoothstep(0.,WINDUP,elapsed))
		lift*=1.-pow(clampf((elapsed-WINDUP)/(HIT-WINDUP),0.,1.),1.85)
		if t>=HOLD: lift=.76*smoothstep(HOLD,.126,t)+((rest if poised else .57)-.76)*smoothstep(.126,.22,t)
	var away:=0. if small else smoothstep(.155,END-HIT,t)
	var enter:=1.-smoothstep(0.,.082,ready_age) if elapsed<0. and step>0 and fresh else 0.
	if free: enter=1.-smoothstep(0.,.074,ready_age)
	if poised:
		enter=0.
		away=0.
	var opacity:=1.-maxf(away,enter)
	if opacity<=0.: return
	var tint:=Color(1.,1.,1.,opacity)
	var hit:=kick(step,elapsed,below)
	if small or fine: hit=(hit*.4).round()
	var tip:=contact+hit
	var size:=clampf((contact.y-34.)/90.,.55,1.)
	if free:
		var space:=206.-contact.y if below else contact.y-28.
		size=clampf(minf(space/86.,minf(contact.x,216.-contact.x)/42.),.51,1.)
		if overhead:
			var room:=216.-contact.x if step==1 else contact.x
			size=clampf(minf(space/83.,room/78.),.45,1.24)
	elif not upper: size=minf(size,(213.-contact.x)/86.)
	else: size=minf(size,minf(contact.x,216.-contact.x)/42.)
	if fine:
		size*=.71
		lift*=.66
	var depth:=0.
	if t>=0.:
		depth=3.*(1.-smoothstep(HOLD,.105,t))-7.*smoothstep(HOLD,.19,t)
		if small: depth=depth*(1.-smoothstep(.1,.21,t))-3.*smoothstep(.1,.21,t)
		if not detailed and t<.051:
			for j in 5:
				var d:=out.rotated(1.33+j*.91)
				ray(canvas,tip+d*3.,tip+d*(6.+t*145.),Color("ffea9b"),2.)
	var clearance:=((3. if detailed else 7.)+sin(clock*4.))*(1.-smoothstep(0.,.085,elapsed))
	if poised:
		clearance=0.
		depth*=1.-smoothstep(.105,.23,t)
	tip+=out*(clearance+away*6.+enter*3.-depth)
	var cap:=tip+out*SHAFT*size
	var pivot:=cap+(out*FACE+grip*HANDLE_LENGTH)*size
	if upper: pivot+=Vector2(-grip.x*5.,1.)*lift
	var turn:=lift*(.53 if upper else .76)*grip.cross(-out)
	var handle:=grip.rotated(turn)
	var face_dir:=-out.rotated(turn)
	var head:=pivot-handle*HANDLE_LENGTH*size
	if elapsed>.064 and t<0.:
		for j in 3:
			var start:=head+handle*(float(j-1)*7.)-face_dir*14.
			var dest:=start-face_dir*(4.+2.*j)
			if dest.y<28.: continue
			ray(canvas,start,dest,Color("7997bc",.65),2.)
			ray(canvas,start+handle,dest+handle,Color.WHITE)
	chisel_pose=Transform2D(grip*size,-out*size,cap.round())
	hammer_pose=Transform2D(handle*size,face_dir*size,head.round())
	canvas.draw_set_transform_matrix(chisel_pose)
	canvas.draw_texture(trimming if fine else chisel,Vector2(-9.5,0.),tint)
	canvas.draw_set_transform_matrix(hammer_pose)
	canvas.draw_texture(hammer,Vector2(-11.5,-16.),tint)
	canvas.draw_set_transform_matrix(Transform2D.IDENTITY)
	if t>=0. and not detailed: sparks(canvas,cap,out,t)
	elif t>=0. and t<.04:
		for j in [-1,1]:
			var side:Vector2=grip*j
			ray(canvas,cap+side*3.,cap+side*(6.+t*102.)+out*2.,STEEL[4])
