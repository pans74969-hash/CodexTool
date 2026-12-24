extends "res://workshop/bench.gd"

# The grinding axis points at the camera. Axes X and Z span the lap.
const LAP:=Basis(Vector3.LEFT,Vector3.BACK,Vector3.UP)
const CENTER:=Vector2(108,144)
const REST:=Vector2(108,157)
const TRAVEL:=46.
const RADIUS:=80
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

func mode_switch(surface:Node2D,unlimited:bool) -> void:
	canvas=surface
	var x:=int(INFINITE_HIT.get_center().x)
	var y:=int(INFINITE_HIT.get_center().y)
	var fill:=GREEN if unlimited else Color("dcdce0")
	var ink:=Color("fffdf5") if unlimited else GRIT[1]
	box(x-14,y-8,28,16,fill)
	box(x-12,y-10,24,20,fill)
	var symbol:=[" ###   ### ","#   # #   #","#    #    #","#   # #   #"," ###   ### "]
	for row in 5:
		for col in 11:
			if symbol[row][col]=="#": box(x-11+2*col,y-5+2*row,2,2,ink)

func speed_switch(surface:Node2D,selected:int,unlimited:bool) -> void:
	canvas=surface
	var digits:=[[" # ","## "," # "," # ","###"],["###","  #","###","#  ","###"],["###","  #"," ##","  #","###"],["###","#  ","###","  #","###"]]
	var x:=int(SPEED_HIT.get_center().x)
	var y:=int(SPEED_HIT.get_center().y)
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
