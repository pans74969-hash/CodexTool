extends Node2D

# Local coordinates are in the same 216 x 320 pixel grid as the workshop.
const Bench=preload("res://workshop/bench.gd")
const INK:=Bench.INK
const WINE:=Color("752040")
const SHADE:=Color("39182f")
const ROSE:=Color("b63a55")
const GOLD:=Color("d78a48")
const LIT:=Color("ffe9a2")
const HINGE:=137
const PIVOT:=Vector2(108,185)
const ICON:=Vector2(191,23)
const SLOTS:=[Vector2(58,161),Vector2(108,161),Vector2(158,161),
	Vector2(56,202),Vector2(108,202),Vector2(160,202)]
var ui:=Bench.new()
var cover:=Node2D.new()
var lift:=0.
var sparkle:=0.
var glint_at:Vector2
var stowed:=false
var occupied:=0

func _ready() -> void:
	add_child(cover)
	cover.z_index=1
	cover.draw.connect(draw_cover)

func pose(offset:float,opening:float,shrink:float,target:Vector2=ICON) -> void:
	lift=opening
	stowed=shrink>=1.
	scale=Vector2.ONE*lerpf(1.,.135,shrink)
	position=(PIVOT.lerp(target,shrink)-PIVOT*scale+Vector2(0,offset-25.*sin(shrink*PI))).round()
	if stowed:
		scale=Vector2.ONE
		position=target
	queue_redraw()
	cover.queue_redraw()

# Bevels follow the perspective of the two parallel edges. Rasterize
# the steps on integer scanlines to keep single-pixel seams on the hinge.
func panel(y:int,dy:int,back:int,front:int,c:int,tone:Color) -> void:
	var h:=absi(dy)
	if h==0: return
	var edge:=-1
	var top:=0
	for j in h+1:
		var r:=roundi(lerpf(back,front,float(j)/h))-maxi(0,c-mini(j,h-1-j))
		if r==edge and j<h: continue
		if edge>0: ui.box(108-edge,y+top if dy>0 else y-j,2*edge,j-top,tone)
		edge=r
		top=j

func clasp(y:int) -> void:
	ui.box(98,y,20,10,INK)
	ui.box(100,y+10,16,2,INK)
	ui.box(99,y+1,18,8,GOLD)
	ui.box(101,y+8,14,3,Color("9d5037"))
	ui.box(99,y+1,18,2,LIT)
	ui.box(101,y+3,3,5,Color("ffcc71"))
	ui.box(112,y+3,2,5,Color("b2603a"))
	ui.box(106,y+4,4,3,SHADE)
	ui.box(107,y+7,2,2,SHADE)

func draw_icon(surface:Node2D) -> void:
	ui.canvas=surface
	surface.draw_set_transform(ICON)
	icon()
	surface.draw_set_transform_matrix(Transform2D.IDENTITY)
	ui.canvas=self

func icon() -> void:
	ui.box(-10,-8,20,16,INK)
	ui.box(-12,-4,24,11,INK)
	ui.box(-11,-6,22,12,INK)
	ui.box(-9,-7,18,2,ROSE)
	ui.box(-10,-5,20,2,ROSE)
	ui.box(-11,-3,22,9,WINE)
	ui.box(-9,-6,17,1,Color("fb9676"))
	ui.box(-10,-4,2,2,Color("e05e63"))
	ui.box(-11,-2,22,1,ROSE)
	ui.box(-11,0,22,1,GOLD)
	ui.box(-11,1,22,1,SHADE)
	ui.box(-10,3,2,3,ROSE)
	ui.box(8,2,2,4,SHADE)
	ui.box(-3,-1,6,5,INK)
	ui.box(-2,0,4,3,GOLD)
	ui.box(-2,0,4,1,LIT)
	ui.box(-1,-5,2,3,LIT)
	ui.box(-2,-4,4,1,LIT)

func _draw() -> void:
	ui.canvas=self
	if stowed:
		icon()
		return
	ui.oval(109,248,91,9,Color("d3cfcd"))
	ui.oval(109,246,84,6,Color("aaa6af"))
	# Rolled leather front with turned edges and a narrow brass lip.
	panel(219,30,88,87,4,INK)
	panel(220,27,87,86,4,SHADE)
	panel(221,23,86,85,4,WINE)
	ui.box(27,232,162,9,ROSE)
	ui.box(28,241,160,2,Color("932d4b"))
	for x in [27,182]:
		ui.box(x,232,5,10,Color("d65160"))
		ui.box(x+1,232,2,9,Color("f48270"))
	panel(HINGE,96,79,88,4,INK)
	panel(HINGE+1,93,78,87,4,WINE)
	panel(HINGE+2,90,77,86,4,GOLD)
	panel(HINGE+3,88,76,85,4,LIT)
	panel(HINGE+4,86,75,84,4,SHADE)
	panel(HINGE+6,82,73,82,4,Color("531933"))
	for i in SLOTS.size():
		var p:Vector2=SLOTS[i]
		var x:=int(p.x)
		var y:=int(p.y)
		var r:=24 if i<3 else 25
		# Velvet folds pull into a short slit, even when no gem is set.
		ui.box(x-r+2,y-17,r*2-4,38,Color("772040"))
		ui.box(x-r,y-15,r*2,34,Color("842242"))
		ui.box(x-r+2,y-15,r*2-4,9,Color("902743"))
		ui.box(x-r+3,y-17,r*2-6,2,Color("ab304d"))
		ui.box(x-r+2,y-14,2,18,Color("a42d4c"))
		ui.box(x+r-2,y+1,2,16,Color("701c3a"))
		ui.box(x-14,y+5,28,2,Color("ac3251"))
		ui.box(x-r+5,y-14,9,1,Color("a92e49"))
		ui.box(x-r+3,y-12,3,2,Color("aa304b"))
		ui.box(x+r-13,y+17,9,1,Color("741a3c"))
		ui.oval(x,y+3,17,2,Color("621837"))
		ui.box(x-12,y+3,24,1,Color("37172e"))
		if occupied & (1<<i):
			ui.oval(x+1,y+6,17,10,Color("511331"))
			ui.oval(x,y+5,14,10,SHADE)
	clasp(231)
	if lift>0.:
		for x in [48,152]:
			ui.box(x,135,16,7,INK)
			ui.box(x+1,136,14,5,GOLD)
			ui.box(x+1,137,14,2,LIT)
			ui.box(x+5,136,1,5,Color("945035"))
			ui.box(x+10,136,1,5,Color("945035"))

func draw_cover() -> void:
	if stowed: return
	ui.canvas=cover
	var theta:=lift*1.82
	var depth:=roundi(93.*cos(theta)-61.*sin(theta))
	var edge:=79+roundi(9.*cos(theta))
	var lip:=roundi(10.*cos(theta)+9.*sin(theta))
	var y:=HINGE+depth
	if depth<0:
		# Pale pleated satin inside the lid.
		panel(HINGE-2,depth,79,edge,5,INK)
		panel(HINGE-2,depth+mini(2,-depth),78,edge-1,5,WINE)
		var h:=-depth
		if h>8:
			panel(HINGE-4,5-h,76,edge-3,4,GOLD)
			panel(HINGE-5,7-h,75,edge-4,4,SHADE)
		if h>18:
			panel(HINGE-7,11-h,73,edge-6,4,Color("bf7a73"))
			panel(HINGE-8,14-h,71,edge-8,4,Color("f6caa1"))
			panel(HINGE-10,17-h,69,edge-10,4,Color("ffebca"))
			for i in 5:
				var width:=14-i*3
				for side in [0,1]:
					ui.box(41+i if side==0 else 175-i-width,123+i,width,1,Color("ffdbad"))
					ui.box(42+i if side==0 else 174-i-width,y+9+i,width,1,Color("ffdbad"))
		if h>42: seal(HINGE-h/2-1,Color("ce8856"),Color("fff9df"))
	else:
		panel(HINGE-lip,depth,79,edge,4,INK)
		if depth>5:
			panel(HINGE-lip+1,depth-2,78,edge-1,4,ROSE)
			panel(HINGE-lip+2,depth-4,77,edge-2,4,Color("f07765"))
		if depth>12:
			panel(HINGE-lip+3,depth-6,76,edge-3,4,Color("a72b4a"))
			panel(HINGE-lip+5,depth-10,73,edge-6,4,GOLD)
			panel(HINGE-lip+6,depth-12,72,edge-7,4,WINE)
		if depth>42: seal(HINGE-lip+depth/2,GOLD,LIT)
	panel(y-lip-1,lip+2,edge,edge,2,INK)
	panel(y-lip,lip,edge-1,edge-1,2,WINE)
	ui.box(112-edge,y-lip,2*edge-8,1,Color("f4766a"))
	ui.box(112-edge,y-2,2*edge-8,1,GOLD)
	if depth>0: clasp(y-2)
	else:
		ui.box(99,y-lip-3,18,5,INK)
		ui.box(100,y-lip-2,16,3,GOLD)
		ui.box(102,y-lip-2,12,1,LIT)
	if sparkle>0.:
		star(glint_at+Vector2(9,-10),roundi(sparkle*8.))
		star(glint_at+Vector2(-13,5),roundi(sparkle*4.))

func seal(y:int,tone:Color,light:Color) -> void:
	for i in 10:
		var r:=10-i
		for s in [-1,1]:
			ui.box(108-r,y+s*i,r*2,1,tone)
			if r>2: ui.box(110-r,y+s*i,2*r-4,1,light)
	for j in range(-5,6):
		var w:=maxi(1,5-absi(j)*2)
		ui.box(108-w,y+j,2*w,1,tone)
	for x in [73,123]: ui.box(x,y,20,1,tone)
	for x in [70,146]: ui.box(x-1,y-1,2,3,tone)

func star(p:Vector2,r:int) -> void:
	if r<1: return
	ui.box(int(p.x)-r,int(p.y),2*r+1,1,LIT)
	ui.box(int(p.x),int(p.y)-r,1,2*r+1,LIT)
	ui.box(int(p.x)-1,int(p.y)-1,3,3,Color.WHITE)
