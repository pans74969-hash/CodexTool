extends RefCounted

const Lens=preload("res://shop/seated_view.gd")
const Specimen=preload("res://workshop/ore_specimen.gd")
const Shell=preload("res://workshop/ruby_shell.gd")
const Piece=preload("res://workshop/workpiece.gd")
# One ruler for the host mesh and the stone inside its socket. The cut
# planes in Workpiece use the same local unit as RubyShell.gem().
const UNITS_PER_CM:=30.
const CUT_CM:=Shell.GEM_SIZE/UNITS_PER_CM
var rock:Specimen
var mesh:Shell.Half
var kind:int
var foot:Vector3
var yaw:Basis
var pivot:Vector3
var base:Vector3
var cast:=PackedVector3Array()
var contact:=PackedVector3Array()
var jewel:ColorRect
var jewel_center:Vector3
var jewel_shadow:=PackedVector3Array()

func _init(item:Specimen,id:int,anchor:Vector3,azimuth:float) -> void:
	rock=item
	mesh=rock.stone
	kind=id
	foot=anchor
	yaw=Basis(Vector3.RIGHT,rock.table_pitch)*Basis(Vector3.UP,azimuth)
	var bounds:=AABB(yaw*mesh.tris[0],Vector3.ZERO)
	for v in mesh.tris:bounds=bounds.expand(yaw*v)
	base=Vector3(bounds.get_center().x,bounds.end.y,bounds.get_center().z)
	pivot=foot+Vector3(-base.x,base.y,base.z)/UNITS_PER_CM
	var shadow:=PackedVector2Array()
	var patch:=PackedVector2Array()
	for v in mesh.tris:
		var q:=(yaw*v-base)/UNITS_PER_CM
		var ground:=Vector2(q.x,-q.z)
		shadow.append(ground-Vector2(.53,.19)*q.y)
		if -q.y<bounds.size.y*.21/UNITS_PER_CM:patch.append(ground)
	cast=on_table(shadow)
	contact=on_table(patch)
	rock.size=Lens.CENTER*2.
	rock.view.size=Vector2i(rock.size)
	rock.material.set_shader_parameter("opacity",1.)

func on_table(points:PackedVector2Array) -> PackedVector3Array:
	var hull:=PackedVector3Array()
	for v in Geometry2D.convex_hull(points):hull.append(foot+Vector3(v.x,0,v.y))
	return hull

func projected(points:PackedVector3Array,lens:Lens) -> PackedVector2Array:
	var hull:=PackedVector2Array()
	for p in points:hull.append(lens.project(p))
	return hull

# Hit tests, text and the resting tray's shadows follow the projected
# geometry. None of them supplies a size or a position to the model.
func register(lens:Lens) -> void:
	var box:=Rect2(lens.project(pivot),Vector2.ZERO)
	for v in mesh.tris:
		box=box.expand(lens.project(pivot+(yaw*v)*Vector3(1,-1,-1)/UNITS_PER_CM))
	rock.center=box.get_center()
	rock.extent=box.size*.5
	rock.label=Rect2(roundf(rock.center.x)-50.,roundf(box.end.y),100,28)
	rock.cast=projected(cast,lens)
	rock.contact=projected(contact,lens)
	rock.floor_x=lens.project(foot).x-rock.center.x

func render(lens:Lens,finished:bool,turn:=0.) -> void:
	# The viewport always covers the full lens, even while the cut is shown.
	rock.position=Vector2.ZERO
	if finished:
		rock.hide()
		if not jewel:create_jewel()
		render_jewel(lens)
		return
	if jewel:jewel.hide()
	var offset:=(pivot-lens.eye)*UNITS_PER_CM
	var depth:=offset.dot(lens.forward)
	var pitch:=atan2(-lens.forward.y,lens.forward.z)
	var pose:=Basis(Vector3.RIGHT,-pitch)*yaw
	var xy:=Vector2(offset.x,offset.dot(lens.down))
	var focal:=lens.focal
	# When picked up, bring the sample to the existing workbench framing.
	# A narrowing field of view converges to the bench's orthographic lens.
	if turn>0.:
		pose=pose.slerp(rock.bench_pose,turn)
		var pixel:=(xy*focal/depth).lerp(Vector2(rock.bench_x-Lens.CENTER.x,rock.framing.y-Lens.CENTER.y),turn)
		pixel.y-=14.*sin(PI*turn)
		var magnification:=lerpf(focal/depth,rock.framing.x,turn)
		focal*=1.+12.*turn*turn
		depth=focal/magnification
		xy=pixel/magnification
	rock.visible=depth>0. and (turn>0. or lens.project(pivot).y<320.+5.*UNITS_PER_CM*focal/depth)
	if not rock.visible:return
	rock.camera.set_perspective(rad_to_deg(2.*atan(Lens.CENTER.y/focal)),1.,20000.)
	rock.camera.position.z=depth
	mesh.place(pose,Vector3(xy.x,xy.y,0))
	if rock.has_method("project_crystal"):rock.project_crystal(pose,xy,depth,focal)
	rock.view.render_target_update_mode=SubViewport.UPDATE_ONCE

func create_jewel() -> void:
	jewel=ColorRect.new()
	jewel.mouse_filter=Control.MOUSE_FILTER_IGNORE
	jewel.size=Vector2(172,168)
	var mat:=ShaderMaterial.new()
	mat.shader=load("res://gallery/gem.gdshader")
	var piece:=Piece.new(mat,kind)
	piece.finished_preview()
	var polish:=PackedFloat32Array()
	polish.resize(Piece.Cuts.MAX_PLANES)
	polish.fill(1.)
	mat.set_shader_parameter("cut_age",polish)
	mat.set_shader_parameter("polish",1.)
	jewel.material=mat
	rock.get_parent().add_child(jewel)
	# The pavilion touches the table. The girdle is above the table.
	var height:=piece.reach(piece.hull,Vector3.FORWARD)
	jewel_center=foot+Vector3.UP*height*CUT_CM
	var shadow:=PackedVector2Array()
	for v in piece.hull:
		shadow.append((Vector2(v.x,-v.y)+Vector2(.53,.19)*(v.z+height))*CUT_CM)
	jewel_shadow=on_table(shadow)

func render_jewel(lens:Lens) -> void:
	var offset:=jewel_center-lens.eye
	var depth:=offset.dot(lens.forward)
	var p:=lens.project(jewel_center)
	jewel.visible=depth>0. and p.y<400.
	if not jewel.visible:return
	jewel.position=p.round()-jewel.size*.5
	var mat:=jewel.material as ShaderMaterial
	# Rotate by the off-axis difference without rolling the gem as we lean.
	var axis:=Vector3(offset.x,offset.dot(lens.down),-depth).normalized()
	var pitch:=atan2(-lens.forward.y,lens.forward.z)
	var pose:=Basis(Vector3.RIGHT,pitch-PI*.5)*Basis(Quaternion(Vector3.FORWARD,axis))
	mat.set_shader_parameter("view_to_cut",pose)
	mat.set_shader_parameter("scale_px",CUT_CM*lens.focal/depth)
	mat.set_shader_parameter("inverse_focal",1./lens.focal)

func draw_footprint(canvas:CanvasItem,lens:Lens,finished:bool) -> void:
	if finished:
		if jewel and jewel.visible:
			canvas.draw_colored_polygon(projected(jewel_shadow,lens),Color("796c80",.45))
	elif rock.visible:
		canvas.draw_colored_polygon(projected(cast,lens),Color("9c9093",.51))
		canvas.draw_colored_polygon(projected(contact,lens),Color("625669",.48))

func dispose() -> void:
	if is_instance_valid(jewel):
		jewel.hide()
		jewel.queue_free()
