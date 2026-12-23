extends RefCounted

# Pointed culet, 57 planar facets. All lengths below use the girdle radius.
# The round girdle is a cylinder, so it has no index in this list.
const FACETS := 57
const TABLE := .56
const RIM := .035
const CROWN := tan(deg_to_rad(34.5))
const PAVILION := tan(deg_to_rad(40.8))
const HALF := PI/8.
const STAR_R := (1.+TABLE*cos(HALF))*.5
const LOWER_R := .25
const TABLE_Z := RIM+(1.-TABLE)*CROWN
const TIP := Vector3(0.,0.,-RIM-PAVILION)

var planes := PackedVector4Array()
var labels := PackedStringArray()

func point(i: int,r: float,z: float) -> Vector3:
	return Vector3(cos(i*HALF)*r,sin(i*HALF)*r,z)

func table(i: int) -> Vector3:
	return point(i,TABLE,TABLE_Z)

func star(i: int) -> Vector3:
	return point(i,STAR_R,RIM+(1.-STAR_R*cos(HALF))*CROWN)

func lower(i: int) -> Vector3:
	return point(i,LOWER_R,-RIM-(1.-LOWER_R*cos(HALF))*PAVILION)

func facet(label: String,a: Vector3,b: Vector3,c: Vector3) -> void:
	var n := (b-a).cross(c-a).normalized()
	if n.dot(a)<0.: n = -n
	planes.append(Vector4(n.x,n.y,n.z,n.dot(a)))
	labels.append(label)

func _init() -> void:
	# The vertices are shared. Adjacent planes meet at the same physical
	# junctions rather than being tuned independently by eye.
	for i in range(0,16,2):
		facet("亭部主面",point(i,1.,-RIM),TIP,lower(i+1))
	facet("台面",table(0),table(2),table(4))
	for i in range(0,16,2):
		facet("冠部主面",point(i,1.,RIM),table(i),star(i+1))
	for i in range(0,16,2):
		facet("星面",table(i),table(i+2),star(i+1))
	for i in 16:
		facet("下腰面",point(i,1.,-RIM),point(i+1,1.,-RIM),lower(i|1))
	for i in 16:
		facet("上腰面",point(i,1.,RIM),point(i+1,1.,RIM),star(i|1))
	assert(planes.size()==FACETS)
