extends RefCounted

# Keep the closed exterior intact until the main joint has propagated.
# All coordinates use the workshop's pixel scale in the stone's local frame.
const Catalog=preload("res://workshop/mineral_catalog.gd")
const GEM_SIZE:=24.
const INVERT:=Basis(Vector3.RIGHT,Vector3.DOWN,Vector3.BACK)
const RockShader=preload("res://workshop/marble.gdshader")
class Half:
	var tris:=PackedVector3Array()
	var uv:=PackedVector2Array()
	var wall:=PackedVector2Array()
	var node:=MeshInstance3D.new()
	var mat:=ShaderMaterial.new()
	func triangle(a:Vector3,b:Vector3,c:Vector3,kind:float,dist:=Vector3.ZERO) -> void:
		tris.append_array(PackedVector3Array([a,b,c]))
		for i in 3:
			uv.append(Vector2(absf(dist[i]),0.))
			wall.append(Vector2(kind,0.))
	func build(parent:Node,variant:int) -> void:
		var data:=[]
		data.resize(Mesh.ARRAY_MAX)
		data[Mesh.ARRAY_VERTEX]=tris
		data[Mesh.ARRAY_TEX_UV]=uv
		data[Mesh.ARRAY_TEX_UV2]=wall
		var mesh:=ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,data)
		node.mesh=mesh
		mat.shader=RockShader
		mat.set_shader_parameter("ore",variant)
		node.material_override=mat
		parent.add_child(node)
	func place(rot:Basis,offset:=Vector3.ZERO,zoom:=1.) -> void:
		node.transform=Transform3D(INVERT*rot.scaled(Vector3.ONE*zoom),INVERT*offset)

var halves:Array[Half]=[]
var stone:=Half.new()
var crystal:MeshInstance3D
var shape:=-1
var axes:Array[Plane]=[]
var root:SubViewport
var normal:=Vector3.RIGHT
var grain:=Vector3.UP
var strike_origin:=Vector3.ZERO
var marks:=PackedVector4Array()
var opened:=false

func outside(d:Vector3) -> Vector3:
	var q:=d/Vector3(78.,64.,62.)
	# Vary the silhouette while retaining a solid core around the raw gem.
	if shape==0: q.y*=1.13
	if shape==2: q.x*=1.14
	if shape==3: q.x+=.19*q.y
	if shape==4: q.y+=.21*q.x
	q.x+=.06*q.y
	q.y-=.06*q.z
	var power:=2.68
	if shape>=6:
		var profile:Vector4=Catalog.PROFILES[shape-6]
		q=d/Vector3(profile.x,profile.y,60.+4.*sin(shape*1.34))
		q.y+=q.x*profile.w
		power=profile.z
	var r:=pow(pow(absf(q.x),power)+pow(absf(q.y),power)+pow(absf(q.z),power),-1./power)
	var breaks:=.061*sin(d.x*11.+d.z*4.)+.045*sin(d.y*9.-d.x*4.+d.z)+.023*cos(d.z*21.+d.y*14.)
	if shape>=6:
		breaks=.056*sin(d.x*8.4+d.y*5.2+shape)+.053*cos(d.z*8.-shape*1.7)+.032*sin(d.y*15.-d.x*6.3)
		if shape in [6,8,16,26]: breaks+=.038*sin(d.y*23.+d.z*2.)
	var v:=d*r*(.97+breaks)
	v.x+=v.z*.062-.11*v.y
	v.y-=maxf(0.,v.x-32.)*.16
	return v

func socket(d:Vector3) -> Vector3:
	var t:=58.
	for f in axes:
		var den:=d.dot(f.normal)
		if den>.0001: t=minf(t,(f.d+1.8)/den)
	return d*t

func gem(planes:PackedVector4Array,orient:Basis) -> void:
	axes.clear()
	for f in planes: axes.append(Plane(orient*Vector3(f.x,f.y,f.z),f.w*GEM_SIZE))
	var hull:=Geometry3D.compute_convex_mesh_points(axes)
	var verts:=PackedVector3Array()
	for f in axes:
		var face:Array[Vector3]=[]
		var center:=Vector3.ZERO
		for v in hull:
			if absf(f.distance_to(v))<.008:
				face.append(v)
				center+=v
		if face.size()<3: continue
		center/=face.size()
		sort_face(face,center,f.normal)
		for j in face.size():
			verts.append_array(PackedVector3Array([center,face[j-1],face[j]]))
	var mesh:=ArrayMesh.new()
	var data:=[]
	data.resize(Mesh.ARRAY_MAX)
	data[Mesh.ARRAY_VERTEX]=verts
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,data)
	crystal.mesh=mesh

func sort_face(face:Array[Vector3],center:Vector3,axis:Vector3) -> void:
	var u:=axis.cross(Vector3.RIGHT if absf(axis.x)<.9 else Vector3.UP).normalized()
	var v:=axis.cross(u)
	face.sort_custom(func(a:Vector3,b:Vector3):
		return atan2((a-center).dot(u),(a-center).dot(v))<atan2((b-center).dot(u),(b-center).dot(v)))

func _init(view:SubViewport,planes:PackedVector4Array,orient:Basis,variant:=-1) -> void:
	root=view
	shape=variant
	if not planes.is_empty():
		crystal=MeshInstance3D.new()
		gem(planes,orient)
		var mask:=StandardMaterial3D.new()
		mask.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
		mask.cull_mode=BaseMaterial3D.CULL_DISABLED
		mask.albedo_color=Color.GREEN
		crystal.material_override=mask
		root.add_child(crystal)
	# One continuous triangulated outer skin. These sites shape the
	# weathered surface only, they never act as detachable chunks.
	const COUNT:=26
	var seeds:=PackedVector3Array()
	var corners:=[]
	for i in COUNT:
		var y:float=1.-2.*(i+.5)/COUNT
		var theta:=2.399963*i+.34+.14*sin(i*4.1)
		if shape>=0 and shape!=5: theta+=.69*(shape+1)
		var r:=sqrt(1.-y*y)
		seeds.append(Vector3(r*cos(theta),y,r*sin(theta)))
		corners.append([] as Array[Vector3])
	# Only triples on the convex hull give a vertex of the spherical dual.
	for i in COUNT:
		for j in range(i+1,COUNT):
			for k in range(j+1,COUNT):
				var d:=(seeds[j]-seeds[i]).cross(seeds[k]-seeds[i]).normalized()
				var limit:=d.dot(seeds[i])
				if limit<0.:
					d=-d
					limit=-limit
				if limit<.72: continue
				var ok:=true
				for c in seeds:
					if d.dot(c)>limit+.0001:
						ok=false
						break
				if not ok: continue
				for a in [i,j,k]:
					corners[a].append(d)
	for i in COUNT:
		var ring:Array[Vector3]=corners[i]
		sort_face(ring,Vector3.ZERO,seeds[i])
		var border:Array[Vector3]=[]
		for j in ring.size():
			var a:=ring[j-1]
			var b:=ring[j]
			border.append(a)
			# Deterministic shared kinks on both sides of each joint.
			if a.distance_to(b)>.16:
				var mid:=(a+b).normalized()
				var axis:=a.cross(b).normalized()
				border.append((mid+axis*.043*sin(axis.dot(Vector3(14,37,28)))).normalized())
		var top:=outside(seeds[i])
		for j in border.size():
			stone.triangle(top,outside(border[j-1]),outside(border[j]),0.)
	stone.build(root,shape)

func fault(p:Vector3) -> float:
	var u:=(p-strike_origin).dot(grain)
	var v:=(p-strike_origin).dot(normal.cross(grain))
	return p.dot(normal)+2.9*sin(u*.131+v*.09)+1.55*sin(u*.367-v*.184)+.85*sin(v*.44+u*.55)

func score(p:Vector3,turn:Basis) -> void:
	strike_origin=p
	var radial:=(turn*p).normalized()
	var guide:=Vector3(1.,.22,.0)
	var axis:=(guide-radial*guide.dot(radial)).normalized()
	if absf(axis.z)>.57 or axis.length_squared()<.5:
		axis=Vector3(radial.y,-radial.x,0.).normalized()
	if axis.x<0.: axis=-axis
	normal=turn.transposed()*axis
	grain=turn.transposed()*Vector3(-axis.y,axis.x,0.).normalized()
	halves=[Half.new(),Half.new()]
	var v:=stone.tris
	for j in range(0,v.size(),3): divide(v[j],v[j+1],v[j+2],2)
	for h in halves: h.build(root,shape)
	stone.node.hide()
	pose(turn)

# Clip the same triangles against a single uneven fault. Every cut edge
# supplies both matching break faces, including the socket around the ruby.
func divide(a:Vector3,b:Vector3,c:Vector3,depth:int) -> void:
	var da:=a.dot(normal)
	var db:=b.dot(normal)
	var dc:=c.dot(normal)
	if depth>0 and minf(da,minf(db,dc))<9. and maxf(da,maxf(db,dc))> -9.:
		var ab:=(a+b)*.5
		var bc:=(b+c)*.5
		var ca:=(c+a)*.5
		divide(a,ab,ca,depth-1)
		divide(ab,b,bc,depth-1)
		divide(ca,bc,c,depth-1)
		divide(ab,bc,ca,depth-1)
		return
	var v:=[a,b,c]
	var d:=[fault(a),fault(b),fault(c)]
	var faces:=[[],[]]
	var border:=PackedVector3Array()
	for j in 3:
		var side:=int(d[j]>=0.)
		if side!=int(d[j-1]>=0.):
			var p:Vector3=v[j-1].lerp(v[j],d[j-1]/(d[j-1]-d[j]))
			faces[0].append(p)
			faces[1].append(p)
			border.append(p)
		faces[side].append(v[j])
	for i in 2:
		var face:=PackedVector3Array(faces[i])
		for j in range(2,face.size()):
			var dist:=Vector3.ZERO
			for k in 3:
				var vertex:=face[0 if k==0 else j-2+k]
				if not border.has(vertex): dist[k]=fault(vertex)
			halves[i].triangle(face[0],face[j-1],face[j],0.,dist)
	if border.size()!=2: return
	var u:=border[0]
	var w:=border[1]
	var s:=socket(u.normalized())
	var t:=socket(w.normalized())
	var m:=u.lerp(s,.54)+normal*(1.55*sin(u.dot(grain)*.17))
	var n:=w.lerp(t,.54)+normal*(1.55*sin(w.dot(grain)*.17))
	for i in 2:
		var h:=halves[i]
		h.triangle(u,w,n,1.)
		h.triangle(u,n,m,1.)
		h.triangle(m,n,t,1.)
		h.triangle(m,t,s,1.)
		h.triangle(s,t,socket(normal*(2.*i-1.)),2.)

func imprint(p:Vector3,strength:float) -> void:
	var index:=-1
	for i in marks.size():
		var m:=marks[i]
		if Vector3(m.x,m.y,m.z).distance_to(p)<4.: index=i
	if index>=0: marks[index].w=minf(1.65,marks[index].w+strength*.34)
	else:
		if marks.size()==16: marks.remove_at(0)
		marks.append(Vector4(p.x,p.y,p.z,strength))
	var stamps:=marks.duplicate()
	stamps.resize(16)
	for h in halves:
		h.mat.set_shader_parameter("marks",stamps)
		h.mat.set_shader_parameter("marked",marks.size())
		h.mat.set_shader_parameter("origin_hit",strike_origin)

func trace(radius:float) -> void:
	for h in halves: h.mat.set_shader_parameter("reach",radius)

func place_ruby(rot:Basis,offset:Vector3,zoom:float) -> void:
	crystal.transform=Transform3D(INVERT*rot.scaled(Vector3.ONE*zoom),INVERT*offset)

func pose(turn:Basis) -> void:
	if halves.is_empty(): stone.place(turn)
	else:
		if not opened: halves[0].place(turn)
		halves[1].place(turn)
	place_ruby(turn,Vector3.ZERO,1.)

# Intersect exactly the triangles that are drawn. A nearer facet of the
# ruby occludes the far walls, even through a small opening.
func pick(offset:Vector2,turn:Basis) -> Dictionary:
	var inv:=turn.transposed()
	var origin:=inv*Vector3(offset.x,offset.y,180.)
	var ray:=inv*Vector3.FORWARD
	var first:=0.
	var last:=400.
	for f in axes:
		var den:=ray.dot(f.normal)
		var gap:=-f.distance_to(origin)
		if absf(den)<.000001:
			if gap<0.: last=-1.
		elif den<0.: first=maxf(first,gap/den)
		else: last=minf(last,gap/den)
	var best:=first if first<=last else 400.
	var hit:={"id":-1,"pos":origin+ray*best} if first<=last else {}
	# The closed surface is invariant until the two halves separate.
	var v:=halves[1].tris if opened else stone.tris
	for j in range(0,v.size(),3):
		var p=Geometry3D.ray_intersects_triangle(origin,ray,v[j],v[j+1],v[j+2])
		if p==null: continue
		var t:float=(p-origin).dot(ray)
		if t<best:
			best=t
			hit={"id":1 if opened else 0,"pos":p}
	return hit
