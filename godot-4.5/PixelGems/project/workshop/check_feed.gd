extends SceneTree

const Game=preload("res://workshop/grind.gd")
const Stage=Game.Stage
var g: Game
var failures:=0

func _initialize() -> void:
	run.call_deferred()

func verify(ok: bool,label: String) -> void:
	if not ok:
		failures+=1
		push_error(label)

func tap(aim: float=0.,pos:=Vector2(105,278)) -> void:
	g.cursor=aim
	var e:=InputEventScreenTouch.new()
	e.position=pos
	e.pressed=true
	g._input(e)
	e.pressed=false
	g._input(e)

func reach(target: int) -> void:
	for i in 300:
		if g.stage==target: return
		g.tick(1./30.)
	verify(false,"timeout waiting for stage %s"%target)

func check_strokes(dt: float) -> int:
	var saw:=g.saw
	var seen: Array[int]=[]
	var contact:=-1
	var directions: Array[Vector2]=[]
	for frame in 600:
		if g.stage!=Stage.CUT: break
		var before:=g.piece.cuts.duplicate()
		var rim:=g.piece.rim
		g.tick(dt)
		var changed: Array[int]=[]
		for i in g.piece.faces:
			if g.piece.cuts[i]!=before[i]: changed.append(i)
		verify(rim==g.piece.rim,"unexpected girdle change")
		if saw.contact:
			var target:=Vector3(saw.outward.x,saw.outward.y,0.)
			verify((g.orientation*saw.normal).distance_to(target)<.001,"blade misaligned")
			if not saw.detached: contact=saw.face
		if saw.detached:
			verify(contact==saw.face and not seen.has(saw.face),"missing entry or duplicate cut")
			verify(changed.size()==1 and changed[0]==saw.face,"wrong plane or multiple cuts")
			verify(saw.excess>0. and not saw.flying.is_empty(),"missing offcut")
			verify(absf(saw.tangent.dot(saw.outward))<.001,"light misses the facet")
			directions.append(saw.tangent)
			seen.append(saw.face)
			contact=-1
		else:
			verify(changed.is_empty(),"geometry changed between cuts")
	verify(g.stage!=Stage.CUT and saw.strokes==seen.size() and saw.strokes>0,"unfinished cuts")
	if g.piece.kind==3 and seen.size()>=12:
		var changes:=0
		for i in range(1,directions.size()):
			if absf(directions[i].dot(directions[i-1]))<.85: changes+=1
		verify(changes>=3,"repetitive light direction")
	return seen.size()

func precise_round(gem: int, fps: int) -> void:
	g.reset(gem)
	tap()
	reach(Stage.MINE)
	tap()
	reach(Stage.AIM)
	var total:=0
	for i in 3:
		tap(Game.TARGETS[g.step])
		total+=check_strokes(1./fps)
	verify(g.stage==Stage.ROUGH,"cutting did not finish")
	print("gem ",gem," ",fps," fps: ",total," cuts / ",g.piece.faces," planes")
	if gem==3: verify(total==57,"diamond facets")
	# Redundant planes can be skipped only if the finish already fits.
	var piece:=g.piece
	for i in piece.faces:
		var n:=piece.normal(i)
		for p in piece.hull:
			if gem==0 and i>=piece.faces-4 and p.x*n.x>.0001: continue
			verify(p.dot(n)<=piece.finish[i].w+.0005,"uncut face %d on gem %d"%[i,gem])

func feed_round(gem:int) -> void:
	g.reset(gem,true)
	g.pointer_down(2,Vector2(72,96))
	g.pointer_move(2,Vector2(140,91))
	g.pointer_up(2,Vector2(140,91))
	verify(g.stage==Stage.MINE and g.orbit==Basis.IDENTITY,"drag in feed")
	g.pointer_down(2,Vector2(72,96))
	for i in 18: g.tick(.04)
	g.pointer_up(2,Vector2(72,96))
	verify(g.stage==Stage.MINE,"long press in feed")
	tap()
	for frame in 11: g.tick(1./60.)
	verify(g.fall.blocks.size()==2,"paired wall fractures")
	for frame in 2: g.tick(1./60.)
	var moving:=0
	for b in g.fall.blocks:
		if b.time>0.: moving+=1
	verify(moving==1,"second wall should break after the first")
	reach(Stage.MINE)
	verify(g.taps==2,"two side walls")
	var original:=g.piece
	g.show_page("detail")
	verify(g.taps==2 and g.piece==original and g.enclosed,"mine handoff")
	g.show_page("feed")
	tap()
	reach(Stage.AIM)
	for i in 3:
		tap([.1,Game.TARGETS[2],.92][i])
		var motor:=g.saw
		g.tick(.04)
		g.set_hidden(true)
		var time:=g.age
		g.tick(.05)
		verify(g.age==time,"hidden time")
		g.set_hidden(false)
		g.show_page("detail")
		verify(motor!=null and g.saw==motor and g.stage==Stage.CUT and g.piece==original,"cut handoff")
		g.show_page("feed")
		check_strokes(1./30.)
	verify(g.step==6 and g.hits==[-1,-1,0,0,1,1],"depth or tap count")
	var cuts:=g.piece.cuts.duplicate()
	tap()
	for i in 48: g.tick(1./30.)
	verify(g.stage==Stage.DONE and g.buff.progress==1.,"quick polish")
	g.show_page("detail")
	verify(g.piece==original and g.piece.cuts==cuts,"result handoff")
	g.show_page("feed")
	tap()
	verify(g.stage==Stage.MINE and g.taps==0 and g.hits.is_empty(),"replay")

func run() -> void:
	g=load("res://workshop/grind.tscn").instantiate()
	g.test_mode=true
	root.add_child(g)
	g.set_process(false)
	g.show_page("feed")
	g.reset(0)
	g.next_stone()
	verify(g.enclosed and not g.get_node("Stone").visible,"feed mystery stone")
	g.next_stone()
	verify(not g.enclosed and g.get_node("Stone").visible,"feed exposed stone")
	for gem in Game.CHOICES:
		for fps in [20,30,60]: precise_round(gem,fps)
		feed_round(gem)
	g.show_page("detail")
	tap(0.,g.seam.target())
	reach(Stage.MINE)
	g.show_page("feed")
	verify(g.taps==0 and g.seam.progress==2,"partial mining progress")
	g.show_page("detail")
	for i in 8:
		if g.taps==1: break
		tap(0.,g.seam.target())
		reach(Stage.MINE)
	g.show_page("feed")
	tap()
	reach(Stage.MINE)
	tap()
	reach(Stage.AIM)
	g.show_page("detail")
	tap(Game.TARGETS[0])
	reach(Stage.AIM)
	g.show_page("feed")
	for i in 3:
		tap(Game.TARGETS[g.step])
		reach(Stage.ROUGH if i==2 else Stage.AIM)
	verify(g.hits.size()==6 and g.hits.count(0)==6,"odd step handoff")
	print("Feed and scene handoff: %d failures"%failures)
	quit(1 if failures else 0)
