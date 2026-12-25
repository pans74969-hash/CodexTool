extends RefCounted

const Lens=preload("res://shop/seated_view.gd")
const EDGE:=8.0 # centimetres on both surfaces
const CORNERS:=[Vector2(-1,-1),Vector2(1,-1),Vector2(1,1),Vector2(-1,1)]
const INK:=Color("243940")
const TOP:=Color("91c6bf")
const FRONT:=Color("528e8f")
const LEFT:=Color("70aaa6")
const RIGHT:=Color("355f6e")

# Each corner is projected from the shared room, never fitted to a slot.
static func draw(canvas:CanvasItem,lens:Lens,feet:PackedVector3Array) -> void:
	var cubes:Array[PackedVector2Array]=[]
	for foot in feet:
		var points:=PackedVector2Array()
		var shadow:=PackedVector2Array()
		for corner:Vector2 in CORNERS:
			var base:=foot+Vector3(corner.x,0,corner.y)*(.5*EDGE)
			points.append(lens.project(base))
			shadow.append(lens.project(base))
			shadow.append(lens.project(base+Vector3(.53,0,.19)*EDGE))
		for corner:Vector2 in CORNERS:
			points.append(lens.project(foot+Vector3(corner.x*.5,1,corner.y*.5)*EDGE))
		cubes.append(points)
		canvas.draw_colored_polygon(Geometry2D.convex_hull(shadow),Color("9c9093",.51))
	# Far to near, with only the faces towards the observer exposed.
	for i in feet.size():
		var p:=cubes[i]
		var eye:=lens.eye-feet[i]
		if eye.x>EDGE*.5:face(canvas,p,[1,2,6,5],RIGHT)
		if eye.x< -EDGE*.5:face(canvas,p,[3,0,4,7],LEFT)
		if eye.z< -EDGE*.5:face(canvas,p,[0,1,5,4],FRONT)
		if eye.z>EDGE*.5:face(canvas,p,[2,3,7,6],RIGHT)
		face(canvas,p,[4,5,6,7],TOP)

static func face(canvas:CanvasItem,p:PackedVector2Array,indices:Array,tone:Color) -> void:
	var quad:=PackedVector2Array()
	for index in indices:quad.append(p[index])
	canvas.draw_colored_polygon(quad,tone)
	quad.append(quad[0])
	canvas.draw_polyline(quad,INK,1.)
