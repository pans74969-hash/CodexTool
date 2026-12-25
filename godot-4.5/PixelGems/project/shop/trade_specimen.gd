extends "res://workshop/ore_specimen.gd"

const Ledger=preload("res://shop/trade_book.gd")
const Glass=preload("res://gallery/gem.gdshader")
var ledger:Ledger
var exposed:=false
var font:Font
var shell:Lode.Shell
var gem:ColorRect
var raw_pose:=Basis.IDENTITY

func make_stone(kind:int) -> Lode.Shell.Half:
	var scale_rock:=ledger.rock_scale(kind,exposed)
	if not exposed:
		return Lode.Shell.new(view,PackedVector4Array(),Basis.IDENTITY,kind,scale_rock).stone
	if shell:shell.crystal.queue_free()
	if not gem:
		gem=ColorRect.new()
		gem.show_behind_parent=true
		gem.mouse_filter=Control.MOUSE_FILTER_IGNORE
		gem.size=Vector2(172,168)
		add_child(gem)
	var glass:=ShaderMaterial.new()
	glass.shader=Glass
	gem.material=glass
	var stock:=Piece.new(glass,kind)
	raw_pose=Piece.rough_pose(kind)
	shell=Lode.Shell.new(view,stock.raw,raw_pose,kind,scale_rock,ledger.gem_scale(kind,true))
	shell.expose()
	shell.stone.node.queue_free()
	shell.halves[0].node.queue_free()
	return shell.halves[1]

func setup(kind:int,slot:Vector4,miniature:Vector3) -> void:
	super(kind,slot,miniature)
	if exposed:
		table_pitch=.57
		bench_x=122.
		bench_pose=Basis(Vector3.RIGHT,-.26)
		framing=Vector2(.85,172.)

# The 3D depth mask exposes only the portion of the raw gemstone in front
# of the seat. The same pixel shader as the workbench draws its facets.
func project_crystal(rot:Basis,xy:Vector2,depth:float,focal:float) -> void:
	if not exposed:return
	shell.place_ruby(rot,Vector3(xy.x,xy.y,0),1.)
	var center:=size*.5+xy*focal/depth
	gem.position=(center-gem.size*.5).round()
	var axis:=Vector3(xy.x,xy.y,-depth).normalized()
	var mat:=gem.material as ShaderMaterial
	mat.set_shader_parameter("view_to_cut",(rot*raw_pose).transposed()*Basis(Quaternion(Vector3.FORWARD,axis)))
	mat.set_shader_parameter("scale_px",shell.gem_size*focal/depth)
	mat.set_shader_parameter("inverse_focal",1./focal)
	gem.modulate.a=material.get_shader_parameter("opacity")

func caption(ui,kind:int,alpha:float) -> void:
	var p:=label.get_center()+Vector2(0.,1.5)
	var ink:=Color("302b38",alpha)
	var amount:=ledger.cost(kind,exposed)
	var tone:=Color("146b5d" if ledger.cash>=amount else "965d60",alpha)
	var title:String=Piece.NAMES[kind] if exposed else Piece.HOSTS[kind]
	var tag:String=ledger.GEM_LABEL[ledger.gem_tier(kind,true)] if exposed else ledger.ROCK_LABEL[ledger.rock_tier(kind,false)]
	var canvas:CanvasItem=ui.canvas
	canvas.draw_string(ui.art.font,Vector2(p.x-49,p.y-2),title,HORIZONTAL_ALIGNMENT_CENTER,98,11,ink)
	canvas.draw_string(font,Vector2(p.x-49,p.y+10),tag+"  ¥%d"%amount,HORIZONTAL_ALIGNMENT_CENTER,98,10,tone)
