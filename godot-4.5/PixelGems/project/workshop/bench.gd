extends RefCounted

const Art = preload("res://gallery/gem_art.gd")
const Cuts = preload("res://gallery/cuts.gd")
const INK := Color("1c1926")
const GREY := Color("c1c0c6")
const SHADE := Color("76768b")
const RED := Color("d43348")
const GREEN := Color("128a6a")
const PALETTE := Cuts.GEMS[3].ramp
const FIRE := Cuts.GEMS[3].glow

var art := Art.new()
var canvas: CanvasItem
var edges := Vector2.ZERO

func box(x: int,y: int,w: int,h: int,tone: Color) -> void:
	canvas.draw_rect(Rect2(x,y,w,h),tone)

func oval(x: int,y: int,w: int,h: int,tone: Color) -> void:
	for i in range(-h,h+1):
		var l := roundi(w*sqrt(1.-pow(i/(h+.15),2.)))
		box(x-l,y+i,2*l+1,1,tone)

func label(text: String,baseline: int,size: int,tone: Color) -> void:
	canvas.draw_string(art.font,Vector2(0,baseline),text,HORIZONTAL_ALIGNMENT_CENTER,216,size,tone)

func workshop(node: CanvasItem,y: int,t: float,active: bool,remaining: float,tolerance: float,
		gloss: float,shine: float,phase: float) -> void:
	canvas = node
	box(0,0,216,288,Art.PAPER)
	# A low steel lap on the same flat grey shadow as the gallery.
	oval(112,y+42,66,8,GREY)
	oval(108,y+36,53,7,INK)
	box(55,y+14,107,23,INK)
	oval(108,y+33,52,7,Color(PALETTE[1]))
	box(56,y+15,105,19,Color(PALETTE[1]))
	oval(108,y+30,52,7,Color(PALETTE[3]))
	box(56,y+15,105,16,Color(PALETTE[3]))
	box(61,y+21,6,11,Color(PALETTE[5]))
	box(68,y+22,2,11,Color(PALETTE[4]))
	box(148,y+20,8,13,Color(PALETTE[2]))
	for x in [74,78,82,134,138,142]:
		box(x,y+24,2,7,Color(PALETTE[1]))
		box(x,y+31,2,1,Color(PALETTE[5]))
	box(89,y+20,38,15,Color(PALETTE[4]))
	box(89,y+19,38,15,INK)
	box(90,y+20,36,13,Color(PALETTE[0]))
	var light := GREEN if absf(remaining)<=tolerance else (RED if remaining<0 else Color(PALETTE[7]))
	# A small readout in the base leaves the stone and its target unobstructed.
	if gloss>=0.:
		label("%d%%" % floori(gloss*100.),y+31,11,Color("b0f9ef"))
	else:
		label("%.2f" % (remaining*.1),y+31,11,light.lightened(.32))
	box(62,y+24,4,3,Color(FIRE[0]) if active else Color(PALETTE[6]))
	oval(108,y+10,78,11,INK)
	box(30,y,157,11,INK)
	oval(108,y+9,77,11,Color(PALETTE[2]))
	box(31,y,155,10,Color(PALETTE[2]))
	oval(108,y+7,77,10,Color(PALETTE[4]))
	box(31,y,155,8,Color(PALETTE[4]))
	# Rotating grain, in the diamond's own blue-white palette.
	for j in 38:
		var a := TAU*j/38.+t*4.
		if sin(a)<.04: continue
		var x := 108+roundi(cos(a)*76.)
		box(x,y+roundi(10.*sin(a)),ceili(4.*sin(a)),6,Color(PALETTE[3]))
	oval(108,y,78,11,INK)
	oval(108,y,77,10,Color(PALETTE[7]))
	oval(108,y-1,74,9,Color(PALETTE[4]))
	oval(108,y-1,65,7,Color(PALETTE[5]))
	for i in 76:
		var a := i*2.4+t*4.
		var r := 19.+float((31*i)%54)
		box(108+roundi(cos(a)*r),y-1+roundi(sin(a)*r*.11),1+i%3,1,Color(PALETTE[6 if i%3 else 3]))
	# The unpolished stone does not cast spectral caustics.
	oval(108,y,37,4,Color(PALETTE[4]))
	oval(108,y,30,3,Color(PALETTE[3]))
	oval(108,y,23,2,Color(PALETTE[4]))
	if gloss>=0.: polishing_pad(y,t,gloss,shine,phase)
	# Small reset arrow.
	box(190,13,9,1,SHADE)
	box(189,14,2,1,SHADE)
	box(198,14,2,1,SHADE)
	box(199,15,1,7,SHADE)
	box(198,22,2,1,SHADE)
	box(190,23,9,1,SHADE)
	box(189,22,2,1,SHADE)
	box(189,15,1,3,SHADE)
	for i in 4: box(186+i,16+i,7-2*i,1,SHADE)

func polishing_pad(y: int,t: float,gloss: float,shine: float,phase: float) -> void:
	oval(108,y,77,10,Color("c6c3dc"))
	oval(108,y-1,76,9,Color("fffdfa"))
	oval(108,y-1,68,8,Color("e5e8f5"))
	for i in 24:
		var a := TAU*i/24.+t*4.
		box(106+roundi(cos(a)*71.),y-1+roundi(sin(a)*8.),4,1,Color("c9d5eb"))
	oval(108,y-1,49,6,Color("f9faff"))
	oval(108,y,42,5,Color("adb9d2"))
	if gloss<=0.: return
	# Reflected bands appear on the pale pad as more facets clear.
	var offset := roundi(5.*sin(phase*TAU/6.))
	var span := roundi(33.*gloss)
	var rise := roundi(1.+3.*shine)
	oval(108+offset,y,span,rise,Color(FIRE[1]))
	oval(108-span/2+offset,y,span/2,rise,Color(FIRE[0]))
	oval(108+span/3+offset,y,span/2,rise,Color(FIRE[2]))
	oval(108+span/2,y,maxi(1,span/3),maxi(1,rise-1),Color(FIRE[3]))
	oval(108-offset,y,maxi(1,span/2),maxi(1,rise-2),Color.WHITE)

func polish_button(node: Node2D) -> void:
	canvas = node
	art.caption(node,3,108,225)
	box(46,249,124,28,INK)
	box(44,251,128,24,INK)
	box(47,250,122,25,Color(PALETTE[1]))
	box(45,252,126,21,Color(PALETTE[1]))
	box(47,250,122,1,Color(PALETTE[5]))
	box(45,252,2,20,Color(PALETTE[3]))
	box(47,273,122,2,Color(PALETTE[0]))
	label("一键抛光",268,14,Color.WHITE)
	for x in [64,152]:
		box(x,257,1,11,Color(FIRE[0]))
		box(x-4,262,9,1,Color(FIRE[3]))
		box(x-1,261,3,3,Color.WHITE)

func polish_glint(node: Node2D,y: int,span: Vector2,amount: float) -> void:
	# Follow the actual patch where this facet meets the lap.
	canvas = node
	var x := 108+roundi(lerpf(span.x,span.y,amount))
	box(108+roundi(span.x),y,maxi(1,roundi(span.y-span.x)),1,Color(FIRE[0]))
	box(x-3,y,7,1,Color.WHITE)
	box(x,y-2,1,5,Color.WHITE)

func guide(y: int,dy: float,tolerance: float) -> void:
	var line := y-roundi(dy)
	var tone := GREEN if absf(dy)<=tolerance else RED
	for side in [-1,1]:
		var x: int = 108+side*75
		box(x-6,y-1,13,3,INK)
		box(x-5,y,11,1,Color.WHITE)
		for j in 5:
			box(108+side*(63-j),line-4+j,1,9-2*j,tone)
	for i in range(52,165,8):
		box(i-1,line-1,7,3,Color.WHITE)
		box(i,line,5,1,tone)

func foreground(node: CanvasItem,y: int,dy: float,tolerance: float,guided: bool,grit: Array,
		touching: bool,t: float,hit: bool,miss: bool,hint: String,action: String) -> void:
	canvas = node
	for chip in grit:
		var x := floori(chip.pos.x)
		var py := floori(chip.pos.y)
		var w := 2 if chip.life>.18 else 1
		box(x,py+1,w,1,Color(FIRE[3]) if chip.hot else Color(PALETTE[3]))
		box(x,py,w,1,Color.WHITE)
	if touching:
		for j in 5:
			var at := .5+.5*sin(j*5.7+floorf(t*30.))
			var x := 107+roundi(lerpf(edges.x,edges.y,at))
			box(x,y-1,2,1,Color.WHITE)
	if guided: guide(y,dy,tolerance)
	art.caption(node,3,108,225)
	box(42,245,132,1,Art.RULE)
	var tone := RED if miss else (GREEN if hit or (guided and absf(dy)<=tolerance) else Art.INK)
	label(hint,263 if not action.is_empty() else 269,13,tone)
	if not action.is_empty(): label(action,280,12,Color(PALETTE[2]))
