extends RefCounted

# Local X points right, Y points down and Z points out of the table.
# A band connects two cross sections (height, fraction of the outline).
const MAX_PLANES := 96
const GEMS := [
	{
		"name": "红宝石", "latin": "RUBY", "size": 51.5, "ior": 1.76,
		"ramp": ["370e2b","65092d","951032","c10836","e6113e","ff3654","ff627b","ffa499","fff0df"],
		"glow": ["e64263","ff8994","ffbc96","ffdddc"],
		"tilt": Vector3(0.23,-0.15,-0.11), "motion": Vector3(.16,.48,.18)
	},
	{
		"name": "祖母绿", "latin": "EMERALD", "size": 48.0, "ior": 1.58,
		"ramp": ["082d32","004439","006244","008656","00a767","24c982","63e9a5","acf8cc","e3fff4"],
		"glow": ["2bad88","72dfae","8ce9df","ccffce"],
		"tilt": Vector3(.29,.08,.25), "motion": Vector3(.15,.52,.26)
	},
	{
		"name": "紫水晶", "latin": "AMETHYST", "size": 49.0, "ior": 1.55,
		"ramp": ["280c53","411373","5f1b99","7934b5","9440d7","b66bf6","ce9bff","edc9ff","fff1ff"],
		"glow": ["a671d8","c198ff","faa6ee","f2d1ff"],
		"tilt": Vector3(.18,-.17,-.20), "motion": Vector3(.21,.45,.26)
	},
	{
		"name": "钻石", "latin": "DIAMOND", "size": 51.5, "ior": 2.42,
		"ramp": ["162649","314772","576897","82a1cc","afcae9","d0e2fa","e0f5ff","f5fcff","ffffff"],
		"glow": ["7bddef","c3adf5","ffaacd","ffe398"],
		"tilt": Vector3(.25,.02,.12), "motion": Vector3(.22,.47,.46)
	}
]

var faces := PackedVector4Array()

func plane(n: Vector2, z: float, d: float) -> void:
	var v := Vector3(n.x,n.y,z)
	var scale := v.length()
	faces.append(Vector4(v.x/scale,v.y/scale,v.z/scale,d/scale))

func band(n: Vector2, support: float, z0: float, r0: float, z1: float, r1: float) -> void:
	var k := support * (r0-r1) / (z1-z0)
	plane(n,k,support*r0 + k*z0)

func stepped() -> void:
	for i in 8:
		var n := Vector2.from_angle(PI * i / 4.0)
		# The long opposing sides meet in a short keel along the bottom.
		var radius := [.765, 1.074, 1.035, 1.074][i % 4] as float
		var taper := 1.21 if i%2 else 1.
		plane(n,0.,radius)
		for ring in [[.036,0.,.169,.101],[.169,.101,.258,.221],[.258,.221,.314,.37],
				[-.036,0.,-.246,.151],[-.246,.151,-.451,.347],[-.451,.347,-.58,.555],[-.58,.555,-.67,.77]]:
			var k: float = taper * (ring[3]-ring[1]) / (ring[2]-ring[0])
			plane(n,k,radius - taper*ring[1] + k*ring[0])
	plane(Vector2.ZERO,1.,.314)

func brilliant() -> void:
	for i in 16:
		var n := Vector2.from_angle(TAU*float(i)/16.)
		plane(n,0.,.986)
		if i%2 == 0:
			band(n,1.,.025,1.,.352,.528)
			band(n,1.,-.025,1.,-.835,.01)
		else:
			band(n,1.,.025,.986,.205,.77)
			band(n,1.,.205,.77,.352,.53)
			band(n,1.,-.025,.986,-.48,.47)
	# Eight star facets above the principal pavilion facets.
	for i in 8:
		var n := Vector2.from_angle(TAU*(float(i)+.5)/8.)
		band(n,1.,.30,.62,.352,.492)
	plane(Vector2.ZERO,1.,.352)
	plane(Vector2.ZERO,-1.,.834)

func fancy(heart: bool) -> void:
	# Build a mirrored polygon. The heart cleft is a union of two clipped
	# intervals in the shader, so both halves transmit and reflect light.
	var right := [Vector2(.43,-.91),Vector2(.69,-.86),Vector2(.921,-.685),
		Vector2(1.021,-.413),Vector2(.996,-.115),Vector2(.84,.178),Vector2(0,1.01)] if heart else [
		Vector2(0,-1.216),Vector2(.51,-.517),Vector2(.73,-.075),Vector2(.77,.288),
		Vector2(.66,.67),Vector2(.375,.942),Vector2(0,1.041)]
	var outline := right.duplicate()
	for i in range(right.size()-2,-1,-1):
		if right[i].x>0.0:
			outline.append(Vector2(-right[i].x,right[i].y))
	var center := Vector2(0.,-.075 if heart else .13)
	for i in outline.size():
		var a: Vector2 = outline[i]
		var b: Vector2 = outline[(i+1)%outline.size()]
		var n := (b-a).orthogonal().normalized()
		var h := n.dot(a)
		var offset := n.dot(center)
		plane(n,0.,h)
		# A pair of crown tiers, plus the pavilion below the girdle.
		band(n,h,.035,1.,.166,.875)
		band(n,h,.166,.875,.365,.51)
		plane(n,-(h-offset)/.794,h+(h-offset)*.04/.794)
		# Cut the corners between adjacent planes to make reflected kites.
		var bisector := (a-center).normalized()
		var r := bisector.dot(a-center)
		plane(bisector,-r/.88,bisector.dot(a)-.015)
		plane(bisector,2.49*r,bisector.dot(center)+r*1.407)
	plane(Vector2.ZERO,1.,.365)
	plane(Vector2.ZERO,-1.,.814)
	if heart:
		for side in [-1.,1.]:
			plane(Vector2(side*1.10,-1.),.71,.462)
			plane(Vector2(side*1.10,-1.),-.68,.462)

func configure(mat: ShaderMaterial, kind: int) -> void:
	faces.clear()
	match kind:
		0: fancy(true)
		1: stepped()
		2: fancy(false)
		3: brilliant()
	assert(faces.size() <= MAX_PLANES)
	mat.set_shader_parameter("count",faces.size())
	faces.resize(MAX_PLANES)
	mat.set_shader_parameter("planes",faces)
	mat.set_shader_parameter("kind",kind)
	mat.set_shader_parameter("ior",GEMS[kind].ior)
	var ramp := PackedColorArray()
	for hex in GEMS[kind].ramp:
		ramp.append(Color(hex))
	mat.set_shader_parameter("ramp",ramp)
	var fire := PackedColorArray()
	for hex in GEMS[kind].glow:
		fire.append(Color(hex))
	mat.set_shader_parameter("fire",fire)
