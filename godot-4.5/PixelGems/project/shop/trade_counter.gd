extends RefCounted

const Lens=preload("res://shop/seated_view.gd")
const Art=preload("res://gallery/gem_art.gd")

# The straight counter spans the field of view. With pitch only, points
# along each horizontal edge share depth, so each projects to a single row.
static func draw(canvas:CanvasItem,lens:Lens,back:int) -> void:
	var shadow:=roundi(lens.project(Lens.TRADE_BASE+Vector3.FORWARD*1.5).y)
	if shadow<=0:return
	var width:=Lens.CENTER.x*2.
	var lip:=roundi(lens.project(Lens.TRADE_LIP).y)
	var base:=roundi(lens.project(Lens.TRADE_BASE).y)
	canvas.draw_rect(Rect2(0,back,width,lip-back),Art.PAPER)
	canvas.draw_rect(Rect2(0,back,width,1),Color("b7b2ae"))
	canvas.draw_rect(Rect2(0,back+1,width,1),Color("f7f4ed"))
	canvas.draw_rect(Rect2(0,lip-1,width,1),Color("faf8f3"))
	# A plain 2 cm cap casts a short shadow on the recessed upright.
	var underside:=roundi(lens.project(Lens.TRADE_LIP+Vector3.DOWN*2.).y)
	var shade:=roundi(lens.project(Lens.TRADE_LIP+Vector3.DOWN*3.2).y)
	canvas.draw_rect(Rect2(0,lip,width,underside-lip),Color("dcd7cf"))
	canvas.draw_rect(Rect2(0,underside,width,shade-underside),Color("b9b3ab"))
	canvas.draw_rect(Rect2(0,shade,width,base-shade),Color("cfcac3"))
	canvas.draw_rect(Rect2(0,base,width,shadow-base),Color("dfdbd5"))
	canvas.draw_rect(Rect2(0,base,width,1),Color("bcb7b1"))
