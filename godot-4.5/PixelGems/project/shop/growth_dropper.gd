extends Node2D

const INK:=Color("292439")
const STEEL:=[Color("4a475e"),Color("8f93a0"),Color("eae7da"),Color("fffbeb"),Color("babaca"),Color("767188"),Color("504761")]
const GLASS:=[Color("637084"),Color("c7e6e5"),Color("f2ffff"),Color("b4c9d7"),Color("dae9ea"),Color("97abb9"),Color("72798a")]
const AQUA:=[Color("18685e"),Color("40d9a1"),Color("bcffe3"),Color("75f9bb"),Color("1ec38d"),Color("14917c"),Color("115660")]
const CAP:=[Color("28243a"),Color("464056"),Color("696177"),Color("4f4963"),Color("39354a"),Color("2f293e"),Color("231f32")]
const DIR:=Vector2(.599,-.801)
const SIDE:=Vector2(.801,.599)
var nozzle:Vector2
var bead:Vector2
var strength:=0.
var stretch:=1.
var fill:=1.
var press:=0.
var impact:Vector2
var ripple:=0.
var sparkle:Vector2
var flash:=0.
const Trial=preload("res://shop/ruby_trial.gd")
const TYPE=preload("res://assets/GemStudioSC.ttf")
const DAY_HIT:=Rect2(0,0,84,48)
var trial:Trial
var busy:=false
var shown:=0
var show_tube:=true

func strip(origin:Vector2,a:float,b:float,w:float,end:float,c:Color) -> void:
	draw_colored_polygon(PackedVector2Array([origin+a*DIR-w*SIDE,origin+a*DIR+w*SIDE,
		origin+b*DIR+end*SIDE,origin+b*DIR-end*SIDE]),c)

func section(a:float,b:float,w:float,end:float,colors:Array) -> void:
	strip(nozzle,a-1.,b+1.,w+1.6,end+1.6,INK)
	var x:float=-1.
	for i in colors.size():
		var y:float=[-.73,-.48,-.29,.08,.45,.77,1.][i]
		draw_colored_polygon(PackedVector2Array([nozzle+DIR*a+SIDE*w*x,nozzle+DIR*a+SIDE*w*y,
			nozzle+DIR*b+SIDE*end*y,nozzle+DIR*b+SIDE*end*x]),colors[i])
		x=y

func tube() -> void:
	section(0,6,2.,2.,GLASS)
	section(6,21,2.,6.6,GLASS)
	section(21,66,6.6,6.6,GLASS)
	if fill>0.:
		var top:=lerpf(24.,58.,fill)
		strip(nozzle,1.,21.,.85,4.85,AQUA[5])
		strip(nozzle,21.,top,4.85,4.85,AQUA[5])
		strip(nozzle-SIDE*.95,12.,22.,.85,3.1,AQUA[4])
		strip(nozzle-SIDE*.95,21.,top,3.1,3.1,AQUA[4])
		strip(nozzle,top-2.,top,4.8,4.8,AQUA[2])
		strip(nozzle-SIDE*2.7,22.,top,.7,.7,AQUA[2])
		if fill>.49:
			draw_circle((nozzle+DIR*30.+SIDE).round(),1.5,AQUA[2])
			draw_circle((nozzle+DIR*40.-SIDE).round(),1.,AQUA[2])
	draw_line(nozzle+DIR*33.-SIDE*4.,nozzle+DIR*55.-SIDE*4.,Color.WHITE,1.6)
	section(64,68,7.,9.,CAP)
	section(68,82,10.,10.,STEEL)
	for j in [69,72,78,81]:strip(nozzle,j,j+.82,10.,10.,Color("433e56",.6))
	section(83,86,8.,8.,STEEL)
	section(87,92,7.,9.-2.*press,CAP)
	section(92,112,9.-2.*press,9.-2.*press,CAP)
	section(112,118,9.-2.*press,5.,CAP)

func drop(center:Vector2,radius:float,aspect:float) -> void:
	if radius<.6:return
	var h:=radius*aspect
	var p:=center.round()
	for j in range(-ceili(h*1.6),ceili(h)+1):
		var v:=j/h
		var edge:=sqrt(maxf(0.,1.-v*v)) if v>-.4 else maxf(.05,.92*(1.6+v)/1.2)
		var r:=roundi(radius*edge)
		if v< -1.6 or v>1.:continue
		draw_rect(Rect2(p.x-r-1,p.y+j,r*2+3,1),INK)
		if v< -1.38 or v>.86:continue
		draw_rect(Rect2(p.x-r,p.y+j,2*r+1,1),AQUA[5 if v<.44 else 2])
		if r>1:draw_rect(Rect2(p.x-r+1,p.y+j,2*r-2,1),AQUA[3 if v<.14 else 4])
		if r>2 and v>-.58 and v<.0:draw_rect(Rect2(p.x-r+1,p.y+j,2,1),Color.WHITE)

func star(p:Vector2,t:float) -> void:
	var r:=roundi(t*7.)
	if r<1:return
	var q:=p.round()
	draw_rect(Rect2(q.x-r,q.y,2*r+1,1),Color("fff8d9"))
	draw_rect(Rect2(q.x,q.y-r-1,1,2*r+3),Color.WHITE)
	if r>=3:draw_rect(Rect2(q.x-1,q.y-1,3,3),Color.WHITE)

func _draw() -> void:
	if show_tube:tube()
	drop(bead,5.2*strength,stretch)
	if ripple>0. and ripple<1.:
		for i in 12:
			var a:=TAU*i/12.
			var dir:=Vector2(cos(a),sin(a)*.67)
			var p:=impact+dir*(3.+ripple*16.)+Vector2.UP*6.*sin(PI*ripple)
			var n:=2 if ripple<.48 else 1
			draw_rect(Rect2(p.round(),Vector2(n,n)),Color("dcfff0" if i%3 else "62ffc7",1.-ripple))
	star(sparkle,flash)
	star(impact,sin(ripple*PI)*.76)
	var rested:=not trial.available() and not busy
	var tomorrow:=rested and trial.doses<Trial.MAX_DOSES
	var p:=Vector2(18,20)
	if tomorrow:
		for i in 8:
			var ray:=Vector2.from_angle(i*PI/4.)
			draw_line(p+(ray*6.).round(),p+(ray*8.).round(),INK,1.5)
		draw_circle(p,4.8,INK)
		draw_circle(p,3.6,Color("ffdc90"))
		for i in 5:
			draw_rect(Rect2(53+i,16+i,2,2),INK)
			draw_rect(Rect2(53+i,24-i,2,2),INK)
	else:
		draw_circle(p,6.,INK)
		draw_circle(p+Vector2(3,-2),5.,Color("afb1b4"))
	draw_string(TYPE,Vector2(31,24),"%02d"%trial.day,HORIZONTAL_ALIGNMENT_LEFT,-1,12,INK)
	var mass:=Trial.weight(shown)
	var line:="%.2f ct   ·   ¥%d"%[mass/100.,Trial.quote(shown)]
	draw_string(TYPE,Vector2(0,277),line,HORIZONTAL_ALIGNMENT_CENTER,216,12,INK)
