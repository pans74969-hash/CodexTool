extends SubViewport
const Shop=preload("res://shop/interior.gd")
var figure:=MeshInstance3D.new()
var poses: Array[ArrayMesh]=[]
var current:=-1

func _ready() -> void:
	size=Vector2i(72,100)
	transparent_bg=true
	own_world_3d=true
	var camera:=Camera3D.new()
	camera.projection=Camera3D.PROJECTION_ORTHOGONAL
	camera.size=37.
	add_child(camera)
	var aim:=Vector3(54,28.2,41)*Shop.GRID
	camera.look_at_from_position(aim+Vector3(0,12,68),aim)
	var mat:=ShaderMaterial.new()
	mat.shader=preload("res://shop/daylight.gdshader")
	figure.material_override=mat
	add_child(figure)
	for guest in 2:
		for blink in [false,true]:
			var model:=Shop.new()
			model.jeweller(guest,blink)
			var colors:=["532838","622f2b","622e2b","45202b","59232a","682e27","9d4b32"]
			var replacement:=["5a5060","a79ba0","b2a6a9","776775","938393","b1a5b3","ded1c6"] if guest==0 else ["572634","a4482d","8d352c","712735","8d3c29","ba512d","e87b42"]
			var palette:={}
			for j in colors.size():palette[Color(colors[j])]=Color(replacement[j])
			for i in model.colors.size():
				model.colors[i]=palette.get(model.colors[i],model.colors[i])
				# Keep the windowsill and face visually separate at sprite scale.
				if model.colors[i]==Color("f4bc83") and model.normals[i].x>.6:
					model.colors[i]=Color("df905d")
			poses.append(model.mesh())
	set_guest(0,false)

func set_guest(guest:int,blink:bool) -> void:
	var pose:=guest*2+int(blink)
	if pose==current:return
	current=pose
	figure.mesh=poses[pose]
	render_target_update_mode=SubViewport.UPDATE_ONCE
