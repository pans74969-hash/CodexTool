extends RefCounted

const Piece=preload("res://workshop/workpiece.gd")
const FILE:="user://jewel_case_v1.dat"
const KEY:="pixelgems.jewel_case.v1"
var entries:Array=[]

# Only keep the cut planes and original limits. Palettes and display
# materials can be recreated for the six visible slots on demand.
func add(w) -> void:
	var p:Piece=w.piece
	var limits:=p.raw.duplicate() if p.shallow else PackedVector4Array()
	var planes:=p.cuts.slice(0,p.faces)
	entries.append([p.kind,w.exhibit_size,p.rim,planes,limits])

func materialize(m:ShaderMaterial,index:int) -> void:
	var entry:Array=entries[index]
	Piece.configure(m,entry[0])
	m.set_shader_parameter("workshop",true)
	m.set_shader_parameter("journey",true)
	m.set_shader_parameter("reveal",1.)
	m.set_shader_parameter("polish",1.)
	m.set_shader_parameter("girdle_radius",entry[2])
	var planes:PackedVector4Array=entry[3].duplicate()
	var limits:PackedVector4Array=entry[4].duplicate()
	m.set_shader_parameter("count",planes.size())
	m.set_shader_parameter("limit_count",limits.size())
	planes.resize(96)
	limits.resize(28)
	m.set_shader_parameter("planes",planes)
	m.set_shader_parameter("limits",limits)
	var gloss:=PackedFloat32Array()
	gloss.resize(96)
	gloss.fill(1.)
	m.set_shader_parameter("cut_age",gloss)

func valid(entry:Variant) -> bool:
	return entry is Array and entry.size()==5 and entry[0] is int and entry[0]>=0 and entry[0]<Piece.NAMES.size() \
		and entry[1] is float and entry[1]>0. and entry[1]<=66. and entry[2] is float \
		and entry[3] is PackedVector4Array and entry[3].size() in range(5,97) \
		and entry[4] is PackedVector4Array and entry[4].size()<=28

func restore() -> void:
	var data:Variant
	if OS.has_feature("web"):
		var encoded:Variant=JavaScriptBridge.eval("try { localStorage.getItem('%s') } catch(e) { null }"%KEY)
		if encoded is String and not encoded.is_empty(): data=Marshalls.base64_to_variant(encoded,false)
	elif FileAccess.file_exists(FILE):
		var file:=FileAccess.open(FILE,FileAccess.READ)
		if file: data=file.get_var(false)
	if data is Array: entries=data.filter(valid)

func save() -> void:
	if OS.has_feature("web"):
		var ok:Variant=JavaScriptBridge.eval("try { localStorage.setItem('%s','%s'); true } catch(e) { false }"%[KEY,Marshalls.variant_to_base64(entries)])
		if not ok: push_warning("Collection storage unavailable, keeping gems for this session.")
	else:
		var file:=FileAccess.open(FILE,FileAccess.WRITE)
		if file: file.store_var(entries)
		else: push_warning("Collection storage unavailable, keeping gems for this session.")
