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
# The artwork is identical across ores. Keep only the immutable textures
# shared; feed, projection, interaction and animation belong to each station.
static var glove:ImageTexture
static var discs:Array[ImageTexture]=[]
var idle:=0.
var spin:=0.
var raw_scale:=32.
var finish_scale:=40.
var projection:=1.
var engagement:=0.
var visibility:=0.
var arrival:=0.
var raised:=0.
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
	if glove!=null: return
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

func prepare_discs() -> void:
	if not discs.is_empty(): return
	for tones in [GRIT,FELT]: discs.append(disc_texture(tones))

const HINT_LENGTH:=1.42
func hint(surface:Node2D,from:Vector2) -> void:
	if idle>=.7: draw_tap(surface,from,fposmod(idle-.7,3.))

func draw_tap(surface:Node2D,from:Vector2,t:float) -> void:
	if t<0. or t>=HINT_LENGTH: return
	var alpha:=smoothstep(0.,.19,t)*(1.-smoothstep(1.12,HINT_LENGTH,t))
	var press:=smoothstep(.14,.36,t)*(1.-smoothstep(.93,1.18,t))
	if t>.3 and t<.77:
		var u:=(t-.3)/.47
		surface.draw_arc(from,4.+10.*u,0.,TAU,24,Color("6a5860",.8*(1.-u)),1.,false)
	surface.draw_texture(glove,(from+Vector2(-5,7.-7.*press)).round(),Color(1.,1.,1.,alpha))

# Transparent lap with a solid rim. The mobile exporter bakes this same image.
func disc_texture(tones:Array) -> ImageTexture:
	var img:=Image.create(2*RADIUS+1,2*RADIUS+19,false,Image.FORMAT_RGBA8)
	for y in range(-RADIUS,RADIUS+19):
		for x in range(-RADIUS,RADIUS+1):
			var r:=Vector2(x,y).length()
			var c:Color
			if r>RADIUS:
				var lip:=Vector2(x,y-6).length()
				if lip<80.:
					c=INK if lip>79. else tones[0 if x>19 or x< -55 else 1]
					if lip<78. and x< -18 and x> -36: c=tones[2]
				else: continue
			elif r>79.: c=INK
			elif r>77.: c=tones[4] if x+y<55 else tones[1]
			elif r>73.: c=tones[2] if x<0 else tones[1]
			elif r>72.: c=tones[0]
			elif r>70.: c=tones[4]
			else:
				# Continuous window reflection over both stone and empty glass.
				var sheen:=absf(x+.55*y+6.)
				c=Color(tones[2],.095+.17*smoothstep(44.,70.,r))
				if r>66.: c=Color(tones[0],.32)
				elif absf(r-63.)<.6: c=Color(tones[4],.46)
				elif sheen<5.5: c=Color(tones[4],.23)
				elif absf(sheen-9.)<1.: c=Color(tones[4],.15)
				elif r>54. and posmod(7*x+11*y+x*y,59)==1: c=Color(tones[4],.26)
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
	var incoming:=1.-smoothstep(0.,.68,arrival)
	if w.grinder:
		incoming*=1.-smoothstep(0.,.30,w.grinder.elapsed) if w.grinder.sequential==1 else 0.
		if w.grinder.contact: incoming=0.
	var outgoing:float=w.buff.reveal if w.buff else 0.
	raised=maxf(incoming,outgoing)
	visibility=1.-smoothstep(.68,1.,raised)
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

static func unlock_transform(center:Vector2,pop:float) -> Transform2D:
	var scale:=.08+1.22*smoothstep(0.,.20,pop)-.39*smoothstep(.20,.34,pop)+.09*smoothstep(.34,.48,pop)
	return Transform2D(0.,Vector2.ONE*scale,0.,center*(1.-scale))

func mode_switch(surface:Node2D,pos:Vector2,unlimited:bool,pop:=1.,phase:=0.) -> void:
	canvas=surface
	var x:=int(pos.x)
	var y:=int(pos.y)
	if pop<.48:
		surface.draw_set_transform_matrix(unlock_transform(Vector2(x,y),pop))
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
			var trail:=track(head-j*.26)
			var u:=1.-j/11.
			var p:=center+trail.round()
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
	if pop<.48: surface.draw_set_transform(Vector2.ZERO)
	if pop<.72:
		var t:=smoothstep(.09,.72,pop)
		for i in 6:
			var offset:=Vector2.from_angle(i*TAU/6.+.35)*Vector2(17.+7.*t,13.+6.*t)
			var pt:=(Vector2(x,y)+offset).round()
			var gold:=Color("e7a023",sin(t*PI))
			box(int(pt.x)-2,int(pt.y),5,1,gold)
			box(int(pt.x),int(pt.y)-2,1,5,gold)

func vibration_switch(surface:Node2D,pos:Vector2,enabled:bool) -> void:
	canvas=surface
	var x:=int(pos.x)
	var y:=int(pos.y)
	var fill:=GREEN if enabled else Color("dcdce0")
	var ink:=Color("fffdf5") if enabled else GRIT[1]
	box(x-14,y-8,28,16,fill)
	box(x-12,y-10,24,20,fill)
	box(x-4,y-7,8,14,ink)
	box(x-3,y-5,6,9,fill)
	box(x-1,y+5,2,1,fill)
	if enabled:
		for side in [-1,1]:
			box(x+side*6-1,y-3,2,6,ink)
			box(x+side*9-1,y-4,2,8,ink)
	else:
		for i in range(-7,8):
			box(x+i-1,y-i-1,3,3,fill)
		for i in range(-7,8): box(x+i,y-i,2,2,Color("b93854"))

static func speed_rect(choosing:bool) -> Rect2:
	return Rect2(SPEED_HIT.position.x,ORE_SWITCH.position.y,SPEED_HIT.size.x,SPEED_HIT.size.y) if choosing else SPEED_HIT

func speed_switch(surface:Node2D,pos:Vector2,selected:int,unlimited:bool,paired:=false) -> void:
	canvas=surface
	var digits:=[[" # ","## "," # "," # ","###"],["###","  #","###","#  ","###"],["###","  #"," ##","  #","###"],["###","#  ","###","  #","###"]]
	var x:=int(pos.x)
	var y:=int(pos.y)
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

# The glass, its shadow on the worktop and the shade on the stone share
# one spindle position. The cutting plane stays fixed during contact.
func head_rise() -> float:
	return 1.-pow(1.-raised,2.)

func head_center() -> Vector2:
	var retreat:=smoothstep(.20,1.,raised)
	return REST+Vector2(18.*retreat,-12.*head_rise()-111.*retreat)

func rim_shadow(stone:Vector2) -> Vector4:
	var rise:=head_rise()
	var delta:=head_center()-stone+Vector2(5.,10.)*(1.+2.*rise)
	return Vector4(delta.x,delta.y,RADIUS*(1.+.17*rise),visibility*(1.-.7*rise))

static var shadow_maps:Array[ImageTexture]=[]
func cast_floor(surface:Node2D) -> void:
	if visibility<=0.: return
	if shadow_maps.is_empty():
		for blur in [9.,19.]:
			var img:=Image.create(202,202,false,Image.FORMAT_RGBA8)
			for y in 202:
				for x in 202:
					var r:=Vector2(x-101,y-101).length()
					var core:=.075*(1.-smoothstep(60.,91.,r))
					var ring:=.17*(1.-smoothstep(1.,blur,absf(r-73.)))
					img.set_pixel(x,y,Color("302942",core+ring))
			shadow_maps.append(ImageTexture.create_from_image(img))
	var rise:=head_rise()
	var center:=head_center()
	var footprint:=center+LIGHT_DROP*(1.+.81*rise)
	var size:=Vector2(202,180)
	for i in 2:
		var strength:float=visibility*(rise if i else 1.-rise)
		if strength>.001:
			surface.draw_texture_rect(shadow_maps[i],Rect2(footprint-size*.5,size),false,Color(1.,1.,1.,strength))

# The same oblique light casts both objects onto the bench.
const LIGHT_DROP:=Vector2(19.,48.)
func cast_stone(surface:Node2D,mesh:PackedVector3Array,pose:Basis,center:Vector2,px:float,pressure:float) -> void:
	if mesh.size()<3: return
	var points:=PackedVector2Array()
	var offset:=center+LIGHT_DROP*(.56+.29*pressure)
	var floor_scale:=px*.86/(1.+.43*pressure)
	for vertex in mesh:
		var p:=pose*vertex
		points.append(Vector2(p.x+.16*p.z,.89*p.y+.40*p.z)*floor_scale)
	var outline:=Geometry2D.convex_hull(points)
	if outline.size()<4: return
	outline.resize(outline.size()-1)
	# Feather the hull in the plane of the table, behind the gem.
	for n in 7:
		var t:=float(n)/6.
		var spread:=lerpf(1.20,.86,t)+.08*pressure*(1.-t)
		surface.draw_set_transform(offset,0.,Vector2.ONE*spread)
		surface.draw_colored_polygon(outline,Color("302942",(.023+.043*t)*(1.-.26*pressure)))
	surface.draw_set_transform(Vector2.ZERO)

func wheel(surface:Node2D,polish:bool) -> void:
	if visibility<=0.: return
	prepare_discs()
	canvas=surface
	var pos:=REST
	var mag:=1.+.17*head_rise()
	canvas.draw_set_transform(head_center()-pos*mag,0.,Vector2.ONE*mag)
	var opacity:=visibility
	canvas.draw_texture(discs[int(polish)],pos-Vector2.ONE*RADIUS,Color(1.,1.,1.,opacity))
	var tones:=FELT if polish else GRIT
	# Brushed metal witness marks stay on the rotating rim.
	for i in 12:
		var a:=spin+TAU*i/12.
		for j in 5:
			var p:=pos+Vector2.from_angle(a+float(j)/75.)*75.
			box(roundi(p.x),roundi(p.y),1,2,Color(tones[4],opacity*.72))

	canvas.draw_set_transform(Vector2.ZERO)
