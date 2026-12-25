extends TextureRect

const Piece=preload("res://workshop/workpiece.gd")
const Lode=preload("res://workshop/ruby_lode.gd")
const SIZE:=Vector2(216,178)
var center:Vector2
var label:Rect2
var extent:Vector2
var preview:Vector3
var camera:=Camera3D.new()
var view:=SubViewport.new()
var stone:Lode.Shell.Half
var pose:Basis
var registration:Vector2
var framing:Vector2
var fit:float
var floor_x:float
var cast:=PackedVector2Array()
var contact:=PackedVector2Array()

# Each pose is fitted to the mesh's actual projected outline. Reuse that
# mesh from the tiny preview through the turn onto the chisel bench.
var table_pitch:=0.
var bench_x:=108.
var bench_pose:=Lode.TILT

func make_stone(kind:int) -> Lode.Shell.Half:
	return Lode.Shell.new(view,PackedVector4Array(),Basis.IDENTITY,kind).stone

func setup(kind:int,slot:Vector4,miniature:Vector3) -> void:
	center=Vector2(slot.x,slot.y)
	label=Rect2(center.x-50,center.y+ceilf(slot.z*.43)+4.,100,28)
	preview=miniature
	if not stone:
		mouse_filter=Control.MOUSE_FILTER_IGNORE
		texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
		view.size=Vector2i(SIZE)
		view.transparent_bg=true
		view.own_world_3d=true
		add_child(view)
		camera.projection=Camera3D.PROJECTION_ORTHOGONAL
		camera.position.z=300.
		view.add_child(camera)
		camera.current=true
		texture=view.get_texture()
		size=SIZE
		var shader_mat:=ShaderMaterial.new()
		shader_mat.shader=Lode.Pixels
		material=shader_mat
	else:
		# Retain the render target and camera, never the previous ore's silhouette.
		stone.node.hide()
		stone.node.queue_free()
		cast.clear()
		contact.clear()
		z_index=0
	stone=make_stone(kind)
	var pitch:=Basis(Vector3.RIGHT,-.54)
	var yaw:=Basis(Vector3.UP,slot.w)
	pose=pitch*yaw
	stone.place(pose)
	framing=Lode.closed_bounds(stone.tris,Lode.TILT)
	var rect:=Rect2()
	for v in stone.tris:
		var p:=pose*v
		rect=rect.expand(Vector2(p.x,p.y))
	registration=rect.get_center()
	fit=minf(slot.z/rect.size.x,slot.z*.86/rect.size.y)
	extent=rect.size*fit*.5
	var base:=Vector2(INF,-INF)
	for v in stone.tris:
		var p:=pose*v
		if p.y>rect.end.y-8.:
			base.x=minf(base.x,p.x)
			base.y=maxf(base.y,p.x)
	floor_x=((base.x+base.y)*.5-registration.x)*fit
	# Project the actual hull onto the floor along the light direction.
	var floor_y:=0.
	for v in stone.tris: floor_y=maxf(floor_y,(yaw*v).y)
	for v in stone.tris:
		var u:=yaw*v
		var drop:=floor_y-u.y
		var q:=pitch*(u+Vector3(.31,1.,-.10)*drop)
		cast.append((center+(Vector2(q.x,q.y)-registration)*fit).round())
		if drop<floor_y*.5:
			var f:=pitch*Vector3(u.x,floor_y,u.z)
			contact.append((center+(Vector2(f.x,f.y)-registration)*fit).round())
	cast=Geometry2D.convex_hull(cast)
	contact=Geometry2D.convex_hull(contact)
	var pixels:=material as ShaderMaterial
	pixels.set_shader_parameter("accent",Color(Piece.ACCENT[kind]))
	pixels.set_shader_parameter("land",Piece.colors(Piece.ROCKS[kind]))
	render_at(Vector2(preview.x,preview.y),fit*preview.z/slot.z)
	view.render_target_update_mode=SubViewport.UPDATE_ONCE

func render_at(p:Vector2,zoom:float,turn:=0.) -> void:
	position=(p-registration*zoom*(1.-turn)).round()-SIZE*.5
	var height:=SIZE.y/zoom
	if turn>0.:
		stone.place(pose.slerp(Lode.TILT,turn))
	if turn>0. or not is_equal_approx(camera.size,height):
		camera.size=height
		view.render_target_update_mode=SubViewport.UPDATE_ONCE

func preview_at(alpha:float) -> void:
	visible=alpha>0.
	material.set_shader_parameter("opacity",alpha)
	position.y=roundf(preview.y+4.*(1.-alpha)-registration.y*SIZE.y/camera.size)-SIZE.y*.5

func display(progress:float,pressed:bool,turn:float) -> void:
	visible=progress>0.
	if not visible: return
	material.set_shader_parameter("opacity",progress)
	var p:=center-Vector2(0,6.*(1.-progress))
	var zoom:=fit
	if pressed:
		p.y-=3.
		zoom*=1.04
	if turn>0.:
		z_index=1
		p=p.lerp(Vector2(108,framing.y),turn)
		p.y-=14.*sin(PI*turn)
		zoom=lerpf(zoom,framing.x,turn)
	render_at(p,zoom,turn)

func hit_score(p:Vector2) -> float:
	if label.has_point(p): return 0.
	var offset:=(p-center)/(extent+Vector2(7,7))
	return offset.length_squared()

func shadow(ui,alpha:float) -> void:
	var y:=roundi(center.y+extent.y)
	var r:=roundi(extent.x*.65)
	ui.canvas.draw_colored_polygon(cast,Color("9c9093",alpha*.51))
	ui.canvas.draw_colored_polygon(contact,Color("625669",alpha*.44))
	ui.oval(roundi(center.x+floor_x*.6),y-2,r,3,Color("726376",alpha*.42))

func caption(ui,kind:int,alpha:float) -> void:
	var font:Font=ui.art.font
	var baseline:=label.get_center().y
	var ink:=Color("302b38",alpha)
	var blue:=Color("354971",alpha)
	var title:String=Piece.HOSTS[kind]
	var mineral:String=" · "+Piece.HOST_MINERALS[kind]
	var formula:String=Piece.HOST_FORMULAS[kind]
	var font_px:=11
	var name_width:=font.get_string_size(title,HORIZONTAL_ALIGNMENT_LEFT,-1,font_px).x
	var width:=name_width+font.get_string_size(mineral,HORIZONTAL_ALIGNMENT_LEFT,-1,9).x
	while width>label.size.x-3. and font_px>8:
		font_px-=1
		width-=name_width
		name_width=font.get_string_size(title,HORIZONTAL_ALIGNMENT_LEFT,-1,font_px).x
		width+=name_width
	var x:=roundf(label.get_center().x-width*.5)
	ui.canvas.draw_string(font,Vector2(x,baseline-1),title,HORIZONTAL_ALIGNMENT_LEFT,-1,font_px,ink)
	ui.canvas.draw_string(font,Vector2(x+name_width,baseline-1),mineral,HORIZONTAL_ALIGNMENT_LEFT,-1,9,Color("655861",alpha))
	var advances:=PackedFloat32Array()
	width=0.
	for ch in formula:
		var size_px:=7 if ch.is_valid_int() else 10
		var advance:=roundf(font.get_string_size(ch,HORIZONTAL_ALIGNMENT_LEFT,-1,size_px).x)
		advances.append(advance)
		width+=advance
	x=roundf(label.get_center().x-width*.5)
	for i in formula.length():
		var sub:=formula[i].is_valid_int()
		ui.canvas.draw_string(font,Vector2(x,baseline+(12 if sub else 10)),formula[i],HORIZONTAL_ALIGNMENT_LEFT,-1,7 if sub else 10,blue)
		x+=advances[i]
