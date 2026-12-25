extends SceneTree
# Render a still using the same meshes, materials and tools as the workshop.
# Run with --path project --script <this file> -- <output.png> [scale]
const Piece=preload("res://workshop/workpiece.gd")
const Lode=preload("res://workshop/ruby_lode.gd")
const Mason=preload("res://workshop/masonry.gd")
const Bench=preload("res://workshop/bench.gd")
const Archive=preload("res://workshop/gem_archive.gd")
const Gem=preload("res://gallery/gem.gdshader")
const SIZE=Vector2i(270,360)
const INK=Color("232438")
var paper:=SubViewport.new()
var bench:=Bench.new()
var tools:=Mason.new()
var title:=FontFile.new()
var top:=Node2D.new()
var floor_layer:=Node2D.new()

func _initialize() -> void:
	render.call_deferred()

func render() -> void:
	var args:=OS.get_cmdline_user_args()
	var factor:=int(args[1]) if args.size()>1 else 4
	root.content_scale_mode=Window.CONTENT_SCALE_MODE_DISABLED
	root.size=SIZE
	var path:="C:/Windows/Fonts/Source Han Serif SC Heavy (TrueType).ttf"
	if title.load_dynamic_font(path)!=OK:
		quit(1)
		return
	title.antialiasing=TextServer.FONT_ANTIALIASING_NONE
	title.hinting=TextServer.HINTING_NONE
	title.subpixel_positioning=TextServer.SUBPIXEL_POSITIONING_DISABLED
	paper.size=SIZE
	paper.canvas_item_default_texture_filter=Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
	paper.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	root.add_child(paper)
	paper.add_child(floor_layer)
	floor_layer.draw.connect(ground)
	ore()
	gem(0,Vector2(50,278),32.,.15,.26)
	gem(4,Vector2(219,278),32.,1.42,-.16)
	gem(5,Vector2(135,282),50.,1.45,-.40)
	paper.add_child(top)
	top.draw.connect(details)
	var striker:=Node2D.new()
	striker.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	striker.position=Vector2(4,27)
	striker.scale=Vector2(.9,.9)
	top.add_child(striker)
	striker.draw.connect(func():
		tools.draw(striker,1,-1.,1.00,1.,Vector2(111,139),false,true,false,true,false,true,true))
	var output:=SubViewport.new()
	output.size=SIZE*factor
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
	view.size=Vector2i(216,178)
	view.transparent_bg=true
	view.own_world_3d=true
	view.render_target_update_mode=SubViewport.UPDATE_ALWAYS
	paper.add_child(view)
	var camera:=Camera3D.new()
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	camera.size=178.
	camera.position.z=300.
	view.add_child(camera)
	camera.current=true
	var shell:=Lode.Shell.new(view,PackedVector4Array(),Basis.IDENTITY,5)
	shell.stone.place(Lode.TILT)
	var layer:=TextureRect.new()
	layer.texture=view.get_texture()
	layer.size=view.size
	layer.position=Vector2(27,113)
	var pixel:=ShaderMaterial.new()
	pixel.shader=Lode.Pixels
	pixel.set_shader_parameter("accent",Color(Piece.ACCENT[5]))
	pixel.set_shader_parameter("land",Piece.colors(Piece.ROCKS[5]))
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

func shadow(x:int,y:int,w:int,h:int) -> void:
	bench.oval(x,y,w,h,Color("cfcbca"))
	bench.oval(x,y-1,w*2/3,h*2/3,Color("acacba"))

func ground() -> void:
	bench.canvas=floor_layer
	bench.box(0,0,270,360,Bench.Art.PAPER)
	shadow(134,261,86,10)
	shadow(51,314,31,4)
	shadow(219,315,31,4)
	shadow(135,339,39,5)

func star(x:int,y:int,r:int,light:Color) -> void:
	for n in range(-r,r+1):
		var w:=floori(r*.72*pow(1.-absf(n)/r,3.))
		bench.box(x-w,y+n,2*w+1,1,light)
		bench.box(x+n,y-w,1,2*w+1,light)
	bench.box(x-1,y-1,3,3,Color("fffcef"))

func headline() -> void:
	var word:="再敲一颗"
	for p in [Vector2(1,4),Vector2(0,2),Vector2.ZERO]:
		var color:=Color("b5793a") if p.y==4. else Color("ffd483") if p.y==2. else INK
		for i in word.length():
			top.draw_string(title,Vector2(35+50*i,53)+p,word[i],HORIZONTAL_ALIGNMENT_CENTER,50,47,color)
	star(22,36,7,Color("db9240"))
	star(248,36,7,Color("db9240"))

func details() -> void:
	bench.canvas=top
	headline()
	star(52,123,6,Color("d39745"))
	star(229,193,5,Color("af8260"))
	star(109,253,6,Color("fffcdf"))
	star(169,299,5,Color("fffcdf"))
