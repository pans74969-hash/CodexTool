extends RefCounted

const Bench = preload("res://workshop/bench.gd")
const GRAVITY := 1060.
const CENTER := Vector2(108,112)
const SCALE := 69.
var blocks: Array[Dictionary] = []
var splinters: Array[Dictionary] = []
var dust: Array[Dictionary] = []
var palette: PackedColorArray
var rng := RandomNumberGenerator.new()

func clear() -> void:
	for block in blocks:
		block.node.hide()
		block.node.queue_free()
	blocks.clear()
	splinters.clear()
	dust.clear()

func split(host: ColorRect, front: Node, step: int, delay: float) -> void:
	var rock: ShaderMaterial=host.material
	var inv: Basis=rock.get_shader_parameter("eye_to_rock")
	var pose:=inv.transposed()
	var gem: Basis=rock.get_shader_parameter("view_to_cut")
	var socket: Vector3=rock.get_shader_parameter("gem_pos")
	socket=inv*Vector3((socket.x-108.)/SCALE,(socket.y-81.)/SCALE,socket.z)
	for i in (2 if step==3 else 1):
		var node:=ColorRect.new()
		node.size=host.size
		node.position=host.position
		node.mouse_filter=Control.MOUSE_FILTER_IGNORE
		var mat:=rock.duplicate() as ShaderMaterial
		node.material=mat
		mat.set_shader_parameter("land",palette)
		host.get_parent().add_child(node)
		host.get_parent().move_child(node,front.get_index() if step<3 else 0)
		mat.set_shader_parameter("excavation",float(step))
		mat.set_shader_parameter("slice_id",i)
		mat.set_shader_parameter("socket",socket)
		mat.set_shader_parameter("rock_to_gem",gem*pose)
		# The first three seams free a single solid plate. Only the final
		# seam separates two moving halves, with opposite lateral impulses.
		var side:float=[-1.,1.,-1.,-1. if i==0 else 1.][step]
		var pivot:Vector3=[Vector3(-.64,0.,.08),Vector3(.64,0.,.08),
			Vector3(0.,-.21,.48),Vector3(.24*side,.26,-.21)][step]
		var q:=pose*pivot
		var p:=CENTER+Vector2(q.x,q.y)*SCALE
		var speed:=Vector2(side*(94. if step<2 else 137.),-17. if step<2 else -42.)
		var spin:=Vector3(-.34,-side*.56,side*.78).normalized()*1.94
		# Open just the new edge on release instead of overlaying both ink outlines.
		var start:=Vector2(side*1.5,0.) if step!=2 else Vector2(0.,-2.)
		mat.set_shader_parameter("origin",CENTER-node.position+start)
		blocks.append({"node":node,"home":host.position,"pivot":pivot,"pose":pose,"pos":p+start,"speed":speed,
			"spin":spin,"time":-delay,"bottom":55. if step<2 else 39.,"landed":false})

func powder(tip:Vector2,axis:Vector2,fine:bool) -> void:
	for i in (4 if fine else 8):
		var v:=axis.rotated(rng.randf_range(-1.25,1.25))*rng.randf_range(45.,90.)
		dust.append({"pos":tip,"speed":v*(.74 if fine else 1.),"life":rng.randf_range(.09,.21)})

# One sharp point and a broken heel. Project the two faces as the flake
# tumbles. Its flight ends at the bench, with no resting sprite or shadow.
func flake(pos:Vector2,v:Vector2,r:float,ground:float) -> void:
	var flight:=(sqrt(v.y*v.y+2.*GRAVITY*maxf(0.,ground-pos.y))-v.y)/GRAVITY
	if flight<=0.: return
	splinters.append({
		"pos":pos,"speed":v,"life":minf(flight,.61),"tone":rng.randi_range(2,4),
		"size":r,"width":r*rng.randf_range(.34,.6),"heel":rng.randf_range(-.72,.14),
		"angle":rng.randf_range(0.,TAU),"spin":rng.randf_range(6.,15.)*signf(v.x)
	})

func spall(tip:Vector2,axis:Vector2,fine:bool) -> void:
	for i in (2 if fine else 5):
		var dir:=axis.rotated(rng.randf_range(.8,1.57)*(1. if i%2 else -1.))
		var v:=dir*rng.randf_range(60.,124.)+Vector2.UP*54.
		flake(tip,v,2.7 if fine else rng.randf_range(3.,6.),193.)

func burst(tip:Vector2,axis:Vector2,broken:bool,fine:bool=false,ground:float=193.) -> void:
	for i in (7 if broken else 2 if fine else 3):
		var dir:=axis.rotated((1. if i%2 else -1.)*rng.randf_range(.7,1.58))
		var v:=dir*rng.randf_range(90.,163.)+Vector2.UP*49.
		var size:=rng.randf_range(2.5,4.6) if i<2 else 1.7
		flake(tip,v,size*(.64 if fine else 1.),ground)

func scatter(p:Vector2,side:float) -> void:
	for i in 5:
		var v:=Vector2(rng.randf_range(-105.,105.),rng.randf_range(-96.,-38.))
		dust.append({"pos":Vector2(p.x+rng.randf_range(-15.,15.),189.),"speed":v,"life":rng.randf_range(.09,.19)})
	for i in 3:
		var pos:=Vector2(clampf(p.x+rng.randf_range(-16.,16.),10.,206.),187.)
		var v:=Vector2(side*rng.randf_range(34.,96.),rng.randf_range(-129.,-63.))
		flake(pos,v,rng.randf_range(2.2,4.8),193.)

var chips_landed:=false

func advance(dt: float) -> bool:
	chips_landed=false
	var landed:=false
	for i in range(splinters.size()-1,-1,-1):
		var chip:=splinters[i]
		chip.pos+=chip.speed*dt+Vector2.DOWN*(.5*GRAVITY*dt*dt)
		chip.angle+=chip.spin*dt
		chip.speed.y+=GRAVITY*dt
		chip.life-=dt
		if chip.life<=0. or chip.pos.x< -8. or chip.pos.x>224.:
			splinters.remove_at(i)
			# One scatter sound per handful, not one per fragment.
			if chip.life<=0. and splinters.is_empty(): chips_landed=true
	for i in range(dust.size()-1,-1,-1):
		var d:=dust[i]
		d.pos+=d.speed*dt
		d.speed.y+=410.*dt
		d.life-=dt
		if d.life<=0.: dust.remove_at(i)
	for i in range(blocks.size()-1,-1,-1):
		var b:=blocks[i]
		b.time+=dt
		if b.time<=0.: continue
		var travel:=minf(dt,b.time)
		b.pos+=b.speed*travel+Vector2(0.,.5*GRAVITY*travel*travel)
		b.speed.y+=GRAVITY*travel
		if b.pos.y+b.bottom>=196.:
			b.pos.y=196.-b.bottom
			if not b.landed:
				b.landed=true
				landed=true
				scatter(b.pos,signf(b.speed.x))
				b.speed.y=-b.speed.y*.28
				b.speed.x=signf(b.speed.x)*maxf(228.,absf(b.speed.x)*1.6)
			else:
				b.speed.y=0.
		# Keep the original mesh moving over the table until it clears
		# the viewport.
		var spin: Vector3=b.spin
		var pose: Basis=Basis(spin.normalized(),spin.length()*b.time)*b.pose
		var center: Vector3=pose*b.pivot
		var material: ShaderMaterial=b.node.material
		material.set_shader_parameter("origin",b.pos-Vector2(center.x,center.y)*SCALE-b.home)
		material.set_shader_parameter("eye_to_rock",pose.transposed())
		if absf(b.pos.x-108.)>197.:
			b.node.hide()
			b.node.queue_free()
			blocks.remove_at(i)
	return landed

func draw(ui: Bench) -> void:
	for b in blocks:
		var width:=clampi(roundi((b.pos.y-62.)*.16),5,20)
		ui.oval(roundi(b.pos.x),192,width,2,Bench.GREY)
	for d in dust:
		var c:=palette[7].lerp(Color.WHITE,.35)
		c.a=minf(.85,d.life*9.)
		ui.box(roundi(d.pos.x),roundi(d.pos.y),2 if d.life>.12 else 1,1,c)
	for chip in splinters:
		var p:Vector2=chip.pos.round()
		var axis:=Vector2.from_angle(chip.angle)
		var along:Vector2=axis*chip.size
		var across:Vector2=axis.orthogonal()*chip.width
		var a:=p-along
		var b:Vector2=p+along*chip.heel+across
		var c:=p+along
		var d:=p-along*.26-across*.65
		var alpha:=smoothstep(0.,.09,chip.life)
		var tone:int=chip.tone
		ui.canvas.draw_colored_polygon(PackedVector2Array([a,b,c]),Color(palette[tone+2],alpha))
		ui.canvas.draw_colored_polygon(PackedVector2Array([a,c,d]),Color(palette[tone],alpha))
		ui.canvas.draw_polyline(PackedVector2Array([a,b,c,d,a]),Color(Bench.INK,alpha),1.,false)
