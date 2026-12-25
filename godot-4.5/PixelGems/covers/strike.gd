extends SceneTree
# Render a still using the same meshes, materials and tools as the workshop.
# Run with --path project --script <this file> -- <output.png> [scale] [warm] [9x16]
const Piece=preload("res://workshop/workpiece.gd")
const Lode=preload("res://workshop/ruby_lode.gd")
const Mason=preload("res://workshop/masonry.gd")
const Bench=preload("res://workshop/bench.gd")
const Archive=preload("res://workshop/gem_archive.gd")
const Gem=preload("res://gallery/gem.gdshader")
var canvas_size:=Vector2i(270,360)
var title_offset:=0
var gem_offset:=0
var rock_offset:=0
const INK=Color("232438")
var warm:=false
var paper:=SubViewport.new()
var bench:=Bench.new()
var tools:=Mason.new()
var top:=Node2D.new()
var floor_layer:=Node2D.new()

func _initialize() -> void:
	render.call_deferred()

func render() -> void:
	var args:=OS.get_cmdline_user_args()
	var factor:=int(args[1]) if args.size()>1 else 4
	warm=args.has("warm")
	if args.has("9x16"):
		canvas_size.y=480
		title_offset=44
		gem_offset=60
		rock_offset=76
	root.content_scale_mode=Window.CONTENT_SCALE_MODE_DISABLED
	root.size=canvas_size
	paper.size=canvas_size
	paper.canvas_item_default_texture_filter=Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
	paper.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	root.add_child(paper)
	paper.add_child(floor_layer)
	floor_layer.draw.connect(ground)
	ore()
	gem(0,Vector2(134,186+gem_offset),69.,.20,.20)
	paper.add_child(top)
	top.draw.connect(details)
	var output:=SubViewport.new()
	output.size=canvas_size*factor
	output.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	root.add_child(output)
	var plane:=TextureRect.new()
	plane.texture=paper.get_texture()
	plane.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	plane.size=output.size
	output.add_child(plane)
	for i in 5: await RenderingServer.frame_post_draw
	var status:=output.get_texture().get_image().save_png(args[0])
	print("Cover ",output.size," ",status)
	quit(status)

func ore() -> void:
	var view:=SubViewport.new()
	view.size=Vector2i(344,228)
	view.transparent_bg=true
	view.own_world_3d=true
	view.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	paper.add_child(view)
	var camera:=Camera3D.new()
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	camera.size=228.
	camera.position.z=300.
	view.add_child(camera)
	camera.current=true
	var mat:=ShaderMaterial.new()
	mat.shader=Gem
	var piece:=Piece.new(mat,0,4)
	var shell:=Lode.Shell.new(view,piece.raw,Basis.IDENTITY,0)
	shell.score(Vector3(0,-60,0),Basis.IDENTITY)
	shell.crystal.hide()
	shell.trace(200.)
	shell.halves[0].place(Basis(Vector3.BACK,-.98)*Basis(Vector3.UP,-.24)*Lode.TILT,Vector3(-63,-4,0),.87)
	shell.halves[1].place(Basis(Vector3.BACK,.87)*Basis(Vector3.UP,.15)*Lode.TILT,Vector3(48,-4,0),.97)
	var layer:=TextureRect.new()
	layer.texture=view.get_texture()
	layer.size=view.size
	layer.position=Vector2(-37,154+rock_offset)
	var pixel:=ShaderMaterial.new()
	pixel.shader=Lode.Pixels
	pixel.set_shader_parameter("accent",Color(Piece.ACCENT[0]))
	pixel.set_shader_parameter("land",Piece.colors(Piece.ROCKS[0]))
	layer.material=pixel
	paper.add_child(layer)

func gem(k:int,center:Vector2,width:float,time:float,roll:float) -> void:
	var mat:=ShaderMaterial.new()
	mat.shader=Gem
	var piece:=Piece.new(mat,k,4)
	piece.finished_preview()
	var archive:=Archive.new()
	archive.entries.append([k,width,piece.rim,piece.cuts.slice(0,piece.faces),PackedVector4Array()])
	archive.materialize(mat,0)
	mat.set_shader_parameter("scale_px",width)
	mat.set_shader_parameter("view_to_cut",Basis(Vector3.BACK,roll)*piece.presentation(time).transposed())
	mat.set_shader_parameter("phase",time)
	var node:=ColorRect.new()
	node.size=Vector2(172,168)
	node.position=center-Vector2(86,84)
	node.material=mat
	paper.add_child(node)

func ground() -> void:
	bench.canvas=floor_layer
	var shadow:=Color("e8ac44" if warm else "dcd1cd")
	bench.box(0,0,canvas_size.x,canvas_size.y,Color("ffdc6b" if warm else "f3f0e8"))
	bench.oval(67,333+rock_offset,54,6,shadow)
	bench.oval(197,328+rock_offset,52,6,shadow)

func glint(x:int,y:int,r:int,tone:Color) -> void:
	for n in range(-r,r+1):
		var w:=floori(r*.58*pow(1.-absf(n)/r,3.3))
		bench.box(x-w,y+n,2*w+1,1,tone)
		bench.box(x+n,y-w,1,2*w+1,tone)

func block(x:int,y:int,w:int,h:int) -> void:
	top.draw_rect(Rect2(Vector2(x,y),Vector2(w+.4,h+.3)),INK)

func stroke(points:Array,weight:int=2) -> void:
	for j in range(2,points.size(),2):
		var a:=Vector2(points[j-2],points[j-1])
		var b:=Vector2(points[j],points[j+1])
		var count:=ceili((b-a).length()*2.)
		for i in count+1:
			var p:=a.lerp(b,float(i)/count).round()
			block(int(p.x),int(p.y),weight,weight)

func letter(i:int,x:int,y:int) -> void:
	top.draw_set_transform_matrix(Transform2D(Vector2(2.15,0),Vector2(-.20,2.15),Vector2(x+3,y+title_offset)))
	match i:
		0: # 再
			block(0,0,20,2)
			block(9,2,3,11)
			block(2,4,16,2)
			block(2,4,3,16)
			block(15,4,3,16)
			block(5,8,10,2)
			block(0,12,20,2)
			block(12,18,5,2)
		1: # 敲
			block(4,0,3,2)
			block(0,2,11,2)
			block(1,5,9,1)
			block(1,8,9,1)
			block(1,5,2,4)
			block(8,5,2,4)
			block(0,10,11,2)
			block(0,10,2,10)
			block(9,10,2,10)
			block(3,13,5,1)
			block(3,17,5,1)
			block(3,13,1,5)
			block(7,13,1,5)
			block(14,0,2,8)
			block(15,3,5,2)
			block(12,7,8,2)
			stroke([18,8,17,12,15,15,12,18])
			stroke([12,10,14,14,18,18])
		2: # 一
			block(0,8,20,3)
		3: # 颗
			block(0,0,9,2)
			block(0,4,9,1)
			block(0,7,9,2)
			block(0,0,2,8)
			block(7,0,2,8)
			block(4,1,2,19)
			block(0,10,9,2)
			stroke([3,12,0,16])
			stroke([5,12,7,15])
			block(10,0,10,2)
			block(14,1,2,4)
			block(10,4,10,2)
			block(10,4,2,11)
			block(18,4,2,11)
			stroke([14,8,14,13,13,16,10,18])
			stroke([15,15,18,18])
	top.draw_set_transform_matrix(Transform2D.IDENTITY)

func details() -> void:
	bench.canvas=top
	letter(0,22,24)
	letter(1,73,24)
	letter(2,17,74)
	letter(3,68,74)
	top.draw_set_transform(Vector2(197,62+title_offset),.70,Vector2.ONE*2.40)
	top.draw_texture(tools.hammer,Vector2(-11,-16))
	top.draw_set_transform(Vector2(0,gem_offset))
	var debris:=preload("res://workshop/rockfall.gd").new()
	debris.palette=Piece.colors(Piece.ROCKS[0])
	for bit in [[37,187,8,-.9],[29,171,3,.37],[67,219,4,1.38],[48,235,2,.28],[213,196,10,.83],[231,180,4,-.45],[224,217,3,-.2],[136,280,5,-1.19],[108,252,4,.09]]:
		debris.splinters.append({"pos":Vector2(bit[0],bit[1]),"angle":float(bit[3]),"size":float(bit[2]),"width":bit[2]*.58,"heel":-.24,"tone":2,"life":1.})
	debris.draw(bench)
	glint(91,151,10,Color.WHITE)
	glint(168,207,6,Color.WHITE)
	glint(54,133,4,Color.WHITE if warm else Color("ea3455"))
	glint(201,126,6,Color.WHITE if warm else Color("ea3455"))
