extends "res://gallery/cuts.gd"

var axes:=Vector2.ONE

# A shared girdle drives both the cut planes and the polished surface normal.
# Convex silhouettes keep each pass a physical half-space cut.
func contour(id:int) -> PackedVector2Array:
	var result:=PackedVector2Array()
	match id:
		7,12:
			# Three shallow arcs with clipped tips.
			for j in 3:
				for pt in [Vector2(-.16,-.96),Vector2(.16,-.96),Vector2(.566,-.327),Vector2(.752,.341)]:
					result.append(pt.rotated(j*TAU/3.))
		8:
			result=PackedVector2Array([Vector2(-.58,-1),Vector2(.58,-1),Vector2(1,-.48),Vector2(.86,.28),Vector2(0,1),Vector2(-.86,.28),Vector2(-1,-.48)])
		9:
			for j in 14:
				var t:=TAU*j/14.
				result.append(Vector2(sin(t)*(.67+.33*absf(sin(t))),-cos(t)))
		11,14,15,17:
			var c:=.65 if id==11 else .81 if id==14 else .48 if id==15 else .86
			for j in 4:
				result.append(Vector2(-c,-1).rotated(j*PI*.5))
				result.append(Vector2(c,-1).rotated(j*PI*.5))
		16:
			result=PackedVector2Array([Vector2(0,-1),Vector2(.95,-.3),Vector2(1,-.12),Vector2(0,1),Vector2(-1,-.12),Vector2(-.95,-.3)])
		_:
			var count:=6 if id==10 else 12 if id in [6,28] else 14 if id==13 else 16
			for j in count:
				var t:=TAU*j/count
				var pt:=Vector2(sin(t),-cos(t))
				if id in [6,20,27]:
					var expo:=.55 if id==20 else .69 if id==6 else .76
					pt=pt.sign()*Vector2(pow(absf(pt.x),expo),pow(absf(pt.y),expo))
				if id==18: pt.x*=.93+.33*pt.y
				if id==22: pt*=.94+.06*sin(3.*t+.42)-.04*cos(2.*t)
				if id==25: pt*=.98+.05*cos(3.*t-.8)+.035*sin(4.*t)
				if id==28: pt.x+=.23*pt.y
				result.append(pt)
	return result

func design(id:int) -> void:
	axes=[Vector2(.94,1.02),Vector2(1.04,1.09),Vector2(.89,1.07),Vector2(.72,1.22),
		Vector2(1.11,1.02),Vector2(.72,1.10),Vector2(1.01,1.12),Vector2(1.14,.82),
		Vector2(.64,1.18),Vector2(.91,.91),Vector2(.93,1.15),Vector2(.86,.86),
		Vector2(.91,1.13),Vector2(.86,1.06),Vector2(.78,1.),Vector2(1.12,.84),
		Vector2(.96,1.08),Vector2(1.,1.),Vector2(.85,1.13),Vector2(1.,.98),
		Vector2(.73,1.16),Vector2(.93,.95),Vector2(.88,1.07),Vector2(.99,.99)][id-6]
	var outline:=Geometry2D.convex_hull(contour(id))
	outline.resize(outline.size()-1)
	var dome:=id>=18 and id!=28
	var high:=.63 if id in [19,24,29] else .27 if id in [12,23,25] else .48
	var top:=.51 if id==10 else .34
	var back:=.29 if id==12 else .77
	for i in outline.size():
		var a:=outline[i]*axes
		var b:=outline[(i+1)%outline.size()]*axes
		var n:=(b-a).orthogonal().normalized()
		if n.dot(a)<0.: n=-n
		var h:=n.dot(a)
		plane(n,0.,h)
		if dome:
			band(n,h,.025,1.,high*.39,.95)
			band(n,h,high*.39,.95,high*.73,.76)
			band(n,h,high*.73,.76,high*.93,.45)
			band(n,h,high*.93,.45,high,.15)
			continue
		var step_cut:=id in [11,12,14,17]
		var table:=.16 if id==10 else .66 if step_cut else .49
		band(n,h,.027,1.,top*.55,.86 if step_cut else .81)
		band(n,h,top*.55,.86 if step_cut else .81,top,table)
		band(n,h,-.032,1.,-back,.04)
		if step_cut:
			band(n,h,-.032,1.,-back*.41,.78)
			band(n,h,-back*.41,.78,-back*.78,.42)
		if not step_cut or id==14:
			var v:=a.normalized()
			var r:=v.dot(a)
			band(v,r,.06,.97,top,.37 if id!=10 else .055)
			band(v,r,-.065,.948,-back,.12)
	plane(Vector2.ZERO,1.,high if dome else top)
	plane(Vector2.ZERO,-1.,.14 if dome else back)

# The prism grows along Y. Side planes get separate upper and lower
# terminations, so a truncated crystal can retain its natural base.
func prism(sides:int,width:float,depth:float,top:float,base:float,bevel:float,tilt:=0.,twist:=0.) -> void:
	for j in sides:
		var a:=TAU*j/sides+twist
		var n:=Vector2(cos(a)/width,-tilt*cos(a))
		var z:=sin(a)/depth
		plane(n,z,1.)
		if bevel>0.:
			plane(n+Vector2.UP,z,1.+top-bevel)
			plane(n+Vector2.DOWN,z,1.+base-bevel*(.94 if sides==4 else .63))
	plane(Vector2.UP,0.,top)
	plane(Vector2.DOWN,0.,base)

func block(size:Vector3,shear:float,incline:float,chamfer:float) -> void:
	for side in [-1.,1.]:
		plane(Vector2(side,-side*shear),0.,size.x)
		plane(Vector2(0,side),incline*side,size.y)
		plane(Vector2.ZERO,side,size.z)
		for cross_side in [-1.,1.]:
			plane(Vector2(side,cross_side),0.,size.x+size.y-chamfer)
			plane(Vector2(side,0.),cross_side,size.x+size.z-chamfer*.63)
			plane(Vector2(0.,side),cross_side,size.y+size.z-chamfer*.85)

func grow(id:int) -> void:
	match id:
		6:
			for j in 6:
				var a:=j*TAU/6.+.16
				for side in [-1.,1.]:
					plane(Vector2(cos(a),side*.70),sin(a),1.20)
			plane(Vector2.UP,0.,1.36)
			plane(Vector2.DOWN,0.,1.27)
		7:
			for x in [-1.,1.]:
				for y in [-1.,1.]:
					for z in [-1.,1.]: plane(Vector2(x,y),z,1.57)
		8: prism(8,1.03,.94,1.34,1.16,.46,.13,.24)
		9: prism(6,.92,.96,1.36,1.32,.74,-.15,.31)
		10:
			for x in [-1.,1.]:
				for y in [-1.,1.]:
					plane(Vector2(x,y),0.,1.53)
					plane(Vector2(x,0.),y,1.53)
					plane(Vector2(0.,x),y,1.53)
		11: prism(8,.88,.91,1.44,1.22,.51,0.,.36)
		12:
			# The crystal axis points out of the table in a cross-cut slice.
			for i in 9:
				var n:=Vector2.from_angle(TAU*i/9.+PI*.5)
				var r:=.90-.13*cos(3.*(i*TAU/9.))
				plane(n,0.,r)
				plane(n,1.,r+.62)
			plane(Vector2.ZERO,1.,.79)
			plane(Vector2.ZERO,-1.,.91)
		13: prism(6,1.28,1.01,.95,.94,.21,0.,.05)
		14: block(Vector3(.82,1.32,.84),-.12,.21,.27)
		15: prism(4,1.01,.99,1.54,1.41,.98,0.,.09)
		16: prism(6,1.09,.89,1.22,1.26,.29,.03,.19)
		17: block(Vector3(1.04,1.02,1.),0.,0.,.09)
		19: block(Vector3(1.,1.19,.74),.28,-.10,.32)
		20: block(Vector3(.98,1.19,.69),-.23,.14,.22)
		26: block(Vector3(.93,1.26,.71),.09,.2,.42)
		28: block(Vector3(1.04,1.19,.85),.21,-.08,.31)
		29: prism(8,1.12,.86,1.15,1.08,.27,.01,.19)
		_:
			var radii:Vector3={18:Vector3(1.02,1.26,.95),21:Vector3(1.33,1.,.92),
				22:Vector3(1.02,1.17,.73),23:Vector3(1.2,1.14,.78),24:Vector3(1.,1.31,.94),
				25:Vector3(1.13,1.1,.66),27:Vector3(1.04,1.16,.81)}[id]
			for i in 25:
				var z:=1.-(i+.5)*2./25.
				var a:=i*2.39996+id*1.71
				var v:=Vector2.from_angle(a)*sqrt(1.-z*z)
				plane(v/Vector2(radii.x,radii.y),z/radii.z,1.+.105*sin(i*7.21+id*4.1))
