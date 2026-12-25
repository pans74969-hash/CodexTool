extends RefCounted

# One map unit along X or Z projects to (±1, 0.5) pixels. Y projects straight up.
const GRID:=Vector3(1.414213562,1.154700538,1.414213562)
const TIMBER:="955335"
const DARK:="542e32"
const TRIM:="714039"
const HONEY:="ca8050"
const LIGHT:="f7ca84"
const METAL:="dc933a"
const GOLD:="ffda73"
const BRASS:="a25d30"
const INK:="30243a"
const BLUE:="325467"
const JADE:="187765"
const TEAL:="124853"
const BONE:="fff1ce"
const CREAM:="f8dcac"
const WINE:="8f2543"
const ROSE:="c53a51"
const GLASS:="77b6ba"

var vertices:=PackedVector3Array()
var normals:=PackedVector3Array()
var colors:=PackedColorArray()
var modes:=PackedVector2Array()
var indices:=PackedInt32Array()

func face(points:Array,n:Vector3,c:String,mode:=1) -> void:
	var start:=vertices.size()
	var color:=Color(c)
	for p in points:
		vertices.append(p*GRID)
		normals.append(n)
		colors.append(color)
		modes.append(Vector2(mode,0.))
	for i in range(2,points.size()):
		indices.append_array(PackedInt32Array([start,start+i-1,start+i]))

# Furniture dimensions use footprint corner x,z and bottom height.
func block(x:float,z:float,h:float,w:float,d:float,t:float,c:String,mode:=1) -> void:
	var a:=Vector3(x,h,z)
	var u:=Vector3(w,0,0)
	var v:=Vector3(0,0,d)
	var y:=Vector3(0,t,0)
	face([a+y,a+y+u,a+y+u+v,a+y+v],Vector3.UP,c,mode)
	face([a+v,a+v+y,a+v+u+y,a+v+u],Vector3.BACK,c,mode)
	face([a+u,a+u+y,a+u+v+y,a+u+v],Vector3.RIGHT,c,mode)
	face([a,a+v,a+v+y,a+y],Vector3.LEFT,c,mode)
	face([a,a+u,a+u+y,a+y],Vector3.FORWARD,c,mode)
	face([a,a+u,a+u+v,a+v],Vector3.DOWN,c,mode)

func lathe(x:float,z:float,h:float,rings:Array,c:String,sides:=10,aspect:=1.,axis:=Vector3.UP,mode:=1) -> void:
	var origin:=Vector3(x,h,z)
	var up:=axis.normalized()
	var u:=Vector3.RIGHT if absf(up.x)<.95 else Vector3.BACK
	var v:=up.cross(u).normalized()
	u=v.cross(up).normalized()
	var prev:Array=[]
	for k in rings.size():
		var row:Array=[]
		for i in sides:
			var a:=TAU*(i+.5)/sides
			row.append(origin+up*rings[k][0]+(u*cos(a)+v*sin(a)*aspect)*rings[k][1])
		if k==0:
			face(row,-up,c,mode)
		else:
			for i in sides:
				var j:=(i+1)%sides
				var n:Vector3=(row[j]-row[i]).cross(row[i]-prev[i]).normalized()
				face([prev[i],prev[j],row[j],row[i]],n,c,mode)
		prev=row
	face(prev,up,c,mode)

func rod(a:Vector3,b:Vector3,r:float,c:String,mode:=1) -> void:
	lathe(a.x,a.z,a.y,[[0,r],[a.distance_to(b),r]],c,6,1.,b-a,mode)

func mesh() -> ArrayMesh:
	var data:=[]
	data.resize(Mesh.ARRAY_MAX)
	data[Mesh.ARRAY_VERTEX]=vertices
	data[Mesh.ARRAY_NORMAL]=normals
	data[Mesh.ARRAY_COLOR]=colors
	data[Mesh.ARRAY_TEX_UV]=modes
	data[Mesh.ARRAY_INDEX]=indices
	var result:=ArrayMesh.new()
	result.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,data)
	return result
