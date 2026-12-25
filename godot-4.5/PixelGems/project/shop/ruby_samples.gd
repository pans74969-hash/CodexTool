extends RefCounted

const Cuts=preload("res://gallery/cuts.gd")
const Base=preload("res://gallery/gem.gdshader")
# Nine palette steps, absorption, colour weight and description. All
# weights are designed for this comparison game, not retail appraisals.
const PALETTE:=[
	["39081f 670422 a40527 ce032c f00830 ff3046 ff6368 ffac94 fff2d8", .015,1.00,"浓艳正红"],
	["380b28 640a33 921032 c10836 e6113e ff3654 ff627b ffa499 fff0df", .04,.89,"鲜红"],
	["581637 8d2749 b63d5d dc566f f87786 ff9ba4 ffbabe ffd4c2 fff6ea", .012,.54,"浅粉红"],
	["210e22 3b1027 540f28 800e29 9e1631 c02142 e64b59 ff8b8a ffd7c0", .29,.57,"深酒红"],
	["310c34 580f46 84104e ac0c50 d91862 f33778 ff6897 ffaec1 fff0e6", .052,.78,"偏紫红"],
	["47131e 741126 9f2226 d52b22 f0402c ff6141 ff895e ffb69b fff6db", .046,.68,"偏橙红"]
]
# Body palette, relative strengths of cloud / crystal / feather / zone,
# a location and direction in the same 3D cut frame, then the loupe note.
const CASES:=[
	[0,Vector4.ZERO,Vector4.ZERO,"颜色均匀，转动时内部仍然明亮"],
	[1,Vector4.ZERO,Vector4.ZERO,"晶体清透，红色比浓红稍浅"],
	[2,Vector4.ZERO,Vector4.ZERO,"净度高，整体颜色偏浅"],
	[3,Vector4.ZERO,Vector4.ZERO,"色调过深，背光处容易发黑"],
	[4,Vector4(.28,0.,0.,0.),Vector4(.51,-.23,.05,.42),"右边缘有一小团薄雾"],
	[5,Vector4.ZERO,Vector4.ZERO,"通透均匀，亮处带橙色"],
	[1,Vector4(.95,0.,0.,0.),Vector4(-.13,.06,-.1,.72),"中央的棉絮遮住了部分反光"],
	[0,Vector4(0.,.99,0.,0.),Vector4(.07,-.08,.09,.57),"台面下方有一簇深色包裹体"],
	[0,Vector4(0.,.46,0.,0.),Vector4(-.65,-.23,.01,-.48),"左侧边缘有小黑点，中心透亮"],
	[1,Vector4(0.,0.,.98,0.),Vector4(-.09,.03,.03,.64),"斜裂穿过中心，转动时会闪白"],
	[0,Vector4(0.,0.,.43,0.),Vector4(.46,-.21,.0,-.92),"右肩有短裂，中心颜色饱满"],
	[1,Vector4(0.,0.,0.,.95),Vector4(.27,-.11,.02,-1.16),"浅色带斜穿右侧，颜色分布不均"]
]

static func shader_variant(inspect:=false) -> Shader:
	# Opt in only here. The trading and cutting shaders skip every
	# inclusion calculation when the preprocessor flag is absent.
	var effect:=Shader.new()
	effect.code="#define RUBY_LOUPE\n"+("#define RUBY_INSPECT\n" if inspect else "")+Base.code
	return effect

static func material(id:int,effect:Shader) -> ShaderMaterial:
	var mat:=ShaderMaterial.new()
	mat.shader=effect
	var sample:Array=CASES[id]
	var dye:Array=PALETTE[sample[0]]
	Cuts.new().configure(mat,0)
	var ramp:=PackedColorArray()
	for shade in dye[0].split(" "):ramp.append(Color(shade))
	var ages:=PackedFloat32Array()
	ages.resize(Cuts.MAX_PLANES)
	ages.fill(1.)
	mat.set_shader_parameter("workshop",true)
	mat.set_shader_parameter("journey",true)
	mat.set_shader_parameter("cut_age",ages)
	mat.set_shader_parameter("ramp",ramp)
	mat.set_shader_parameter("extinction",dye[1])
	mat.set_shader_parameter("veil",sample[1])
	mat.set_shader_parameter("site",sample[2])
	return mat

static func quote(id:int) -> int:
	var sample:Array=CASES[id]
	var v:Vector4=sample[1]
	var site:Vector4=sample[2]
	var center:=1.-smoothstep(.08,.77,Vector2(site.x,site.y).length())
	var loss:=v.x*(.23+.39*center)+v.y*(.32+.35*center)+v.z*(.48+.30*center)+v.w*.37
	return 10*roundi(1280.*PALETTE[sample[0]][2]*maxf(.12,1.-loss))

static func colour(id:int) -> String:
	return PALETTE[CASES[id][0]][3]
