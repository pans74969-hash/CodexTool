extends "res://workshop/bench.gd"

# The grinding axis points at the camera. Axes X and Z span the lap.
const LAP:=Basis(Vector3.LEFT,Vector3.BACK,Vector3.UP)
const CENTER:=Vector2(108,144)
const REST:=Vector2(108,157)
const TRAVEL:=46.
const RADIUS:=80
const ORE_SWITCH:=Rect2(6,5,39,30)
const INFINITE_HIT:=Rect2(6,42,39,30)
const SPEED_HIT:=Rect2(45,42,39,30)
# Distances in bench pixels. The lens and abrasive plane never move.
const LENS_DISTANCE:=72.
const FOCAL:=LENS_DISTANCE+TRAVEL
# Even at maximum magnification the stone must stay inside the rim.
const MAX_REACH:=(RADIUS-3.-(REST.y-CENTER.y))*LENS_DISTANCE/FOCAL
const GRIT:=[Color("38415d"),Color("566689"),Color("8098b9"),Color("b1c9df"),Color("e2f4fc")]
const FELT:=[Color("977369"),Color("bf9985"),Color("e2c6a5"),Color("fff0ce"),Color("fffdf4")]
var glove:ImageTexture
var idle:=0.
var spin:=0.
var discs:Array[ImageTexture]=[]
var raw_scale:=32.
var finish_scale:=40.
var projection:=1.
var engagement:=0.
var visibility:=0.
var distance:=TRAVEL
# Keep the final cut against the lap. Only a new action can lift it.
const LIFT_TIME:=.13
var held_feed:=0.
var lift_elapsed:=0.

func clear_hold() -> void:
	held_feed=0.
	lift_elapsed=0.

func lift_fraction() -> float:
	return smoothstep(0.,LIFT_TIME,lift_elapsed)

func lift(dt:float) -> void:
	lift_elapsed+=dt
	if lift_elapsed>=LIFT_TIME: clear_hold()


func _init() -> void:
	for tones in [GRIT,FELT]: discs.append(disc_texture(tones))
	var rows:=[
		"    ###","   #www#","   #wws#","   #wws#","   #wws#","   #wws####",
		"   #wws#ww###","   #wws#ww#ww##"," ##wwww#ww#ww#w#","#ww#wwwwww#ww#w#",
		"#wwwswwwwwwwwws#"," #wwwwwwwwwwwws#","  #wwwwwwwwwwws#","   #wwwwwwwwwss#",
		"    #wwwwwwwss#","     #sssssss#","    ###########","    #wwwwwwwws#",
		"    #sssssssss#","    #rrrrrrrrd#","    #rgrrrrrrd#","    ###########"]
	var palette:={"#":INK,"w":Color("fffdf5"),"s":Color("adbfda"),"r":Color("c33342"),"d":Color("7f2035"),"g":Color("ffe49a")}
	var image:=Image.create(16,rows.size(),false,Image.FORMAT_RGBA8)
	for y in rows.size():
		for x in rows[y].length():
			var key:String=rows[y][x]
			if palette.has(key): image.set_pixel(x,y,palette[key])
	glove=ImageTexture.create_from_image(image)

func hint(surface:Node2D,from:Vector2) -> void:
	var t:=fposmod(idle-.7,3.)
	if idle<.7 or t>1.42: return
	var alpha:=smoothstep(0.,.19,t)*(1.-smoothstep(1.12,1.42,t))
	var press:=smoothstep(.14,.36,t)*(1.-smoothstep(.93,1.18,t))
	if t>.3 and t<.77:
		var u:=(t-.3)/.47
		surface.draw_arc(from,4.+10.*u,0.,TAU,24,Color("6a5860",.8*(1.-u)),1.,false)
	surface.draw_texture(glove,(from+Vector2(-5,7.-7.*press)).round(),Color(1.,1.,1.,alpha))

# Seen along the spindle, both caps coincide. Keep the hub translucent.
func disc_texture(tones:Array) -> ImageTexture:
	var img:=Image.create(2*RADIUS+1,2*RADIUS+1,false,Image.FORMAT_RGBA8)
	for y in range(-RADIUS,RADIUS+1):
		for x in range(-RADIUS,RADIUS+1):
			var r:=Vector2(x,y).length()
			if r>RADIUS: continue
			var alpha:=lerpf(.76,.12,smoothstep(-53.,6.,y))
			var c:Color=tones[3 if x+y<0 else 2]
			if r>=RADIUS-1.: c=INK
			elif r>=RADIUS-3.: c=tones[4]
			elif r>=RADIUS-7.: c=tones[2 if x<0 else 1]
			elif r>=RADIUS-8.: c=tones[0]
			elif r>=RADIUS-10.: c=tones[4]
			elif r<14.:
				c=INK
				if r<13.: c=tones[4 if y<0 else 1]
				if r<10.: c=tones[2]
				if r<7.: c=tones[0]
				if r<5.: c=tones[1]
				if r<3.: c=INK
			elif r<17. or absf(r-57.)<.53 or absf(r-40.)<.53 or absf(r-26.)<.57:
				c=tones[1]
			elif posmod(7*x+11*y+x*y,37)==1:
				c=tones[4]
			c.a=alpha
			img.set_pixel(RADIUS+x,RADIUS+y,c)
	return ImageTexture.create_from_image(img)

# Fit the whole rotation envelope once, without changing scale between
# faces. Depth along the camera axis controls the projected size.
func fit_stock(points:PackedVector3Array,finished:=false) -> void:
	var radius:=0.
	for point in points: radius=maxf(radius,point.length())
	var scale_limit:=MAX_REACH/maxf(.01,radius)
	if finished: finish_scale=minf(finish_scale,scale_limit)
	else: raw_scale=minf(raw_scale,scale_limit)

# Distance is the gap from the workpiece centre to the fixed lap plane.
# Project only the gem. Its screen centre and the spindle stay fixed.
func stone_position(w) -> Vector2:
	distance=TRAVEL
	visibility=1.
	if held_feed>0.:
		distance-=held_feed*(1.-lift_fraction())
	elif w.grinder:
		distance-=w.grinder.drop*raw_scale/w.Piece.SCALE
	elif w.buff:
		distance-=w.buff.drop*finish_scale/w.buff.radius
		visibility=1.-smoothstep(0.,.65,w.buff.reveal)
	elif w.step==0:
		visibility=smoothstep(0.,.33,w.age)
	engagement=clampf((TRAVEL-distance)/TRAVEL,0.,1.)
	projection=FOCAL/(LENS_DISTANCE+distance)
	return REST

# Follow the two loops through the intersection without jumping branches.
const LOOP:=[Vector2(0,0),Vector2(2,-2),Vector2(4,-4),Vector2(6,-4),Vector2(8,-4),
	Vector2(10,-2),Vector2(10,0),Vector2(10,2),Vector2(8,4),Vector2(6,4),Vector2(4,4),Vector2(2,2)]
func track(t:float) -> Vector2:
	var k:=fposmod(t*2.,LOOP.size()*2.)
	var i:=floori(k)%LOOP.size()
	var a:Vector2=LOOP[i]
	var b:Vector2=LOOP[(i+1)%LOOP.size()]
	return a.lerp(b,k-floorf(k))*(-1. if k>=LOOP.size() else 1.)

func mode_switch(surface:Node2D,unlimited:bool,pop:=1.,choosing:=false,phase:=0.) -> void:
	canvas=surface
	var x:=int(INFINITE_HIT.get_center().x)
	var y:=int((ORE_SWITCH if choosing else INFINITE_HIT).get_center().y)
	if pop<.72:
		var scale:=.08+1.22*smoothstep(0.,.20,pop)-.39*smoothstep(.20,.34,pop)+.09*smoothstep(.34,.48,pop)
		var center:=Vector2(x,y)
		surface.draw_set_transform(center*(1.-scale),0.,Vector2.ONE*scale)
	var fill:=Color("075c56") if unlimited else Color("ffcf58").lerp(Color("dcdce0"),smoothstep(.48,.92,pop))
	var ink:=Color("88e9c9") if unlimited else GRIT[1]
	box(x-14,y-8,28,16,fill)
	box(x-12,y-10,24,20,fill)
	if unlimited:
		box(x-11,y-10,22,1,Color("45bc97"))
		box(x-11,y+9,22,1,Color("03473f"))
	var symbol:=[" ###   ### ","#   # #   #","#    #    #","#   # #   #"," ###   ### "]
	for row in 5:
		for col in 11:
			if symbol[row][col]=="#": box(x-11+2*col,y-5+2*row,2,2,ink)

	if unlimited:
		var center:=Vector2(x,y)
		var head:=phase*LOOP.size()
		for j in range(10,-1,-1):
			var pos:=track(head-j*.26)
			var u:=1.-j/11.
			var p:=center+pos.round()
			box(int(p.x)-2,int(p.y)-2,4,4,Color(1.,.72,.12,.13*u))
			box(int(p.x)-1,int(p.y)-1,2,2,Color("88e9c9").lerp(Color("ffbd28"),minf(1.,u*1.6)))
		var tip:=(center+track(head)).round()
		var pulse:=1.+sin(phase*TAU*4.)
		surface.draw_circle(tip,4.+pulse*.6,Color(1.,.81,.16,.14))
		surface.draw_circle(tip,2.6,Color("ffcf48"))
		surface.draw_circle(tip,1.65,Color("ffffdc"))
		if pulse>1.65:
			box(int(tip.x)-3,int(tip.y),6,1,Color("fff6a8"))
			box(int(tip.x),int(tip.y)-3,1,6,Color("fff6a8"))
	if pop<.72:
		surface.draw_set_transform(Vector2.ZERO)
		var t:=smoothstep(.09,.72,pop)
		for i in 6:
			var offset:=Vector2.from_angle(i*TAU/6.+.35)*Vector2(17.+7.*t,13.+6.*t)
			var pt:=(Vector2(x,y)+offset).round()
			var gold:=Color("e7a023",sin(t*PI))
			box(int(pt.x)-2,int(pt.y),5,1,gold)
			box(int(pt.x),int(pt.y)-2,1,5,gold)

static func speed_rect(choosing:bool) -> Rect2:
	return Rect2(SPEED_HIT.position.x,ORE_SWITCH.position.y,SPEED_HIT.size.x,SPEED_HIT.size.y) if choosing else SPEED_HIT

func speed_switch(surface:Node2D,selected:int,unlimited:bool,choosing:=false,paired:=false) -> void:
	canvas=surface
	var digits:=[[" # ","## "," # "," # ","###"],["###","  #","###","#  ","###"],["###","  #"," ##","  #","###"],["###","#  ","###","  #","###"]]
	var x:=int(SPEED_HIT.get_center().x)
	var y:=int(speed_rect(choosing).get_center().y)
	if paired:
		var rail:=Color("dcdce0")
		box(x-51,y-10,63,20,rail)
		box(x-53,y-8,67,16,rail)
		box(x-19,y-6,1,12,Color("b2b7c3"))
	var ink:=GRIT[1] if unlimited else Color("fffdf5")
	var fill:=Color("dcdce0") if unlimited else GREEN
	box(x-14,y-8,28,16,fill)
	box(x-12,y-10,24,20,fill)
	for row in 5:
		for col in 3:
			if digits[3 if selected==5 else selected-1][row][col]=="#": box(x-9+2*col,y-5+2*row,2,2,ink)
		box(x-1+2*row,y-5+2*row,2,2,ink)
		box(x+7-2*row,y-5+2*row,2,2,ink)

func wheel(surface:Node2D,polish:bool) -> void:
	if visibility<=0.: return
	canvas=surface
	var pos:=CENTER
	var opacity:=visibility*lerpf(1.,.42,engagement)
	canvas.draw_texture(discs[int(polish)],pos-Vector2.ONE*RADIUS,Color(1.,1.,1.,opacity))
	var tones:=FELT if polish else GRIT
	for i in 18:
		var a:=spin+TAU*i/18.
		var radius:=19.+float(i*17%49)
		for j in 5+i%8:
			var angle:=a+j/radius
			var p:=pos+Vector2.from_angle(angle)*radius
			var alpha:=opacity*lerpf(.80,.12,smoothstep(-30.,17.,p.y-pos.y))
			box(roundi(p.x),roundi(p.y),1,1,Color(tones[4 if i%3 else 1],alpha))

func gem_shadow(surface:Node2D,gem_x:float,y:=233,alpha:=1.) -> void:
	canvas=surface
	oval(roundi(gem_x),y,29,4,Color("cdc9c8",alpha))
	oval(roundi(gem_x),y-1,18,2,Color("acacba",alpha))
