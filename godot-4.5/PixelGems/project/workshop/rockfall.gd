extends RefCounted

const Bench = preload("res://workshop/bench.gd")
const GRAVITY := 1060.
const CENTER := Vector2(108,112)
const SCALE := 69.
var blocks: Array[Dictionary] = []
var gravel: Array[Dictionary] = []
var dust: Array[Dictionary] = []
var palette: PackedColorArray
var rng := RandomNumberGenerator.new()

func clear() -> void:
	for block in blocks:
		block.node.hide()
		block.node.queue_free()
	blocks.clear()
	gravel.clear()
	dust.clear()

func split(host: ColorRect, front: Node, step: int) -> void:
	var rock: ShaderMaterial=host.material
	var inv: Basis=rock.get_shader_parameter("eye_to_rock")
	var pose:=inv.transposed()
	var gem: Basis=rock.get_shader_parameter("view_to_cut")
	var socket: Vector3=rock.get_shader_parameter("gem_pos")
	socket=inv*Vector3((socket.x-108.)/SCALE,(socket.y-81.)/SCALE,socket.z)
	for i in 3:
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
		var side:=(-1. if step==0 else 1.) if step<2 else (i-1. if i!=1 else -.34)
		var pivot:=Vector3(.64*side,-.23+.38*i,.19)
		if step>=2: pivot=Vector3(.29*(i-1),.23,.48 if step==2 else -.28)
		var q:=pose*pivot
		var p:=CENTER+Vector2(q.x,q.y)*SCALE
		var speed:=Vector2(side*(37.+33.*i if step<2 else 104.),-56.+i*25.)
		var spin:=Vector3(.54*(i-1),-side*.68,side*(-.62 if i==1 else 1.)).normalized()*(1.45+.5*i)
		blocks.append({"node":node,"pivot":pivot,"pose":pose,"pos":p,"speed":speed,
			"spin":spin,"time":0.,"bottom":(37. if step<2 else 41.)-i*3.})

func scatter(p: Vector2, side: float) -> void:
	for i in 8:
		var v:=Vector2(rng.randf_range(-120.,120.),rng.randf_range(-96.,-38.))
		dust.append({"pos":Vector2(p.x+rng.randf_range(-15.,15.),189.),"speed":v,"life":rng.randf_range(.13,.24)})
	for i in 6:
		var r:=rng.randi_range(6,10) if i<2 else rng.randi_range(2,4)
		var ground:=rng.randf_range(186.,200.)-r
		var pos:=Vector2(clampf(p.x+rng.randf_range(-16.,16.),10.,206.),ground)
		var v:=Vector2(rng.randf_range(-71.,71.)+side*17.,rng.randf_range(-128.,-52.))
		gravel.append({"pos":pos,"speed":v,"ground":ground,"r":r,"tone":rng.randi_range(2,5)})

func advance(dt: float) -> bool:
	var landed:=false
	for i in range(dust.size()-1,-1,-1):
		var d:=dust[i]
		d.pos+=d.speed*dt
		d.speed.y+=410.*dt
		d.life-=dt
		if d.life<=0.: dust.remove_at(i)
	for i in range(blocks.size()-1,-1,-1):
		var b:=blocks[i]
		b.time+=dt
		b.pos+=b.speed*dt+Vector2(0.,.5*GRAVITY*dt*dt)
		b.speed.y+=GRAVITY*dt
		var spin: Vector3=b.spin
		var pose: Basis=Basis(spin.normalized(),spin.length()*b.time)*b.pose
		var center: Vector3=pose*b.pivot
		var material: ShaderMaterial=b.node.material
		material.set_shader_parameter("origin",b.pos-Vector2(center.x,center.y)*SCALE-b.node.position)
		material.set_shader_parameter("eye_to_rock",pose.transposed())
		if b.pos.y+b.bottom>=196.:
			scatter(b.pos,signf(b.speed.x))
			b.node.hide()
			b.node.queue_free()
			blocks.remove_at(i)
			landed=true
	for chip in gravel:
		if chip.speed==Vector2.ZERO: continue
		chip.pos+=chip.speed*dt
		chip.speed.y+=GRAVITY*dt
		if chip.pos.y>=chip.ground:
			chip.pos.y=chip.ground
			chip.speed*=Vector2(.58,-.29)
			if absf(chip.speed.y)<46.: chip.speed=Vector2.ZERO
	return landed

func draw(ui: Bench) -> void:
	for b in blocks:
		var width:=clampi(roundi((b.pos.y-62.)*.16),5,20)
		ui.oval(roundi(b.pos.x),192,width,2,Bench.GREY)
	for chip in gravel:
		var x:=roundi(chip.pos.x)
		var y:=roundi(chip.pos.y)
		var r: int=chip.r
		var tone: int=chip.tone
		ui.oval(x+2,roundi(chip.ground)+r,r+2,1,Bench.GREY)
		for row in range(-r,r+1):
			var left:=x-r+maxi(0,-row-r/3)+maxi(0,row-r/2)
			var right:=x+r-maxi(0,absi(row)-r/2)
			ui.box(left,y+row,right-left+1,1,Bench.INK)
			if absi(row)==r: continue
			ui.box(left+1,y+row,right-left-1,1,palette[tone if row<r/2 else tone-1])
			ui.box(left+1,y+row,maxi(1,(right-left)/2-row/2),1,palette[tone+2 if row<0 else tone+1])
	for d in dust:
		var r:=ceili(d.life*15.)
		ui.oval(roundi(d.pos.x),roundi(d.pos.y),r+1,r,palette[6].lerp(palette[8],.48))
