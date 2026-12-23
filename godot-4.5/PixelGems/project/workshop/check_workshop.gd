extends SceneTree

# Run from the PixelGems directory with --headless --path project --script res://workshop/check_workshop.gd
const Game = preload("res://workshop/grind.gd")
var game: Game
var failures := 0

func _initialize() -> void:
	run.call_deferred()

func check(condition: bool, detail: String) -> void:
	if condition: return
	failures += 1
	push_error("%s: %s" % [Game.Piece.NAMES[game.kind], detail])

func press() -> void:
	var event := InputEventScreenTouch.new()
	event.pressed = true
	event.position = Vector2(108, 235)
	game._input(event)
	event.pressed = false
	game._input(event)

func drag(mouse: bool) -> void:
	var start:=Vector2(83,119)
	var dest:=Vector2(136,97)
	var before:=game.orientation
	var stage:=game.stage
	var taps:=game.taps
	var score:=game.hits.size()
	if mouse:
		var button:=InputEventMouseButton.new()
		button.button_index=MOUSE_BUTTON_LEFT
		button.position=start
		button.pressed=true
		game._input(button)
		var motion:=InputEventMouseMotion.new()
		motion.position=dest
		game._input(motion)
		button.position=dest
		button.pressed=false
		game._input(button)
	else:
		var finger:=InputEventScreenTouch.new()
		finger.pressed=true
		finger.position=start
		game._input(finger)
		var motion:=InputEventScreenDrag.new()
		motion.position=dest
		game._input(motion)
		finger.position=dest
		finger.pressed=false
		game._input(finger)
	check(game.stage==stage and game.taps==taps and score==game.hits.size(),"drag counted as tap")
	check(not before.is_equal_approx(game.orientation),"drag ignored")
	check(game.pointer==-2,"pointer stuck")

func wait_frames(n: int) -> void:
	for i in n: game.tick(.05)

func play(gem: int, outcomes: Array) -> void:
	game.reset(gem)
	var shape := game.piece
	var final_hull := shape.vertices(shape.finish,false)
	for f in shape.raw:
		check(shape.reach(final_hull,Vector3(f.x,f.y,f.z))<=f.w+.0001, "blank too small")
	drag(true)
	for hit in 4:
		press()
		if hit==0: wait_frames(5)
		wait_frames(2)
		check(game.sound.chisel.stream!=game.sound.strikes[hit], "premature strike")
		wait_frames(1)
		check(game.sound.chisel.stream==game.sound.strikes[hit], "missing strike")
		check(game.fall.blocks.size()==3,"missing falling rock")
		check(game.sound.chisel.volume_db==(-13. if hit==1 else -9.),"strike levels")
		wait_frames(7)
	wait_frames(12)
	check(game.stage==Game.Stage.FREE, "extraction")
	check(game.fall.blocks.is_empty() and game.fall.gravel.size()==72,"missing rubble")
	drag(false)
	press()
	check(game.fall.gravel.is_empty(),"rubble on lap")
	drag(true)
	for i in 6:
		var middle: float=Game.TARGETS[i]
		check(game.deviation(middle-game.half_zone())==0. and game.deviation(middle+game.half_zone())==0.,"boundary")
		game.cursor=middle if outcomes[i]==0 else .08 if outcomes[i]<0 else .92
		press()
		press()
		check(game.hits.size()==i+1 and game.hits[i]==outcomes[i], "result or duplicate click")
		if game.grinder.order.size()>6: check(game.grinder.speed>1.,"large group speed")
		var pass_count:=0
		var group_time:=0.
		var lifted:=true
		var last:=-10
		var depth:=0.
		for frame in 450:
			if game.stage!=Game.Stage.CUT: break
			var motor:=game.grinder
			var old:=shape.cuts.duplicate()
			game.tick(.04)
			group_time+=.04
			if not motor.contact:
				lifted=true
				continue
			if last!=motor.face:
				check(lifted,"missing lift between faces")
				last=motor.face
				pass_count+=1
				depth=motor.origin
			lifted=false
			check(motor.height<=depth+.0001,"face reversed")
			depth=motor.height
			check(absf(game.START+motor.drop+motor.height*shape.SCALE-game.LAP)<.001,"lap height")
			if motor.face!=motor.GIRDLE:
				check((motor.view*motor.axis).distance_to(Vector3(0,1,0))<.001,"wrong normal")
			for k in shape.faces:
				if k!=motor.face: check(old[k]==shape.cuts[k],"multiple moving faces")
		check(pass_count>0 and game.step==i+1, "no pass or unfinished group %d"%i)
		check(group_time<=2.2,"slow group %d: %.2f seconds"%[i,group_time])
	check(game.stage==Game.Stage.ROUGH, "grinding")
	check(game.hits==outcomes, "result count")
	var retained:=false
	for k in shape.faces:
		var h:=shape.reach(shape.hull,shape.normal(k))
		var outcome: int=outcomes[shape.groups[k]]
		check(signf(shape.finish[k].w-shape.cuts[k].w)==outcome,"incorrect depth")
		# The cleft is a union. Each pair of planes only binds its own lobe.
		if gem==0 and k>=shape.faces-4: continue
		if outcome>0: check(h<=shape.finish[k].w-.005,"overcut did not remove stock")
		if h>shape.finish[k].w+.01 and outcome<0: retained=true
	if gem==0:
		for p in shape.hull:
			var inside:=false
			for j in [shape.faces-4,shape.faces-2]:
				if p.dot(shape.normal(j))<=shape.cuts[j].w+.001 and p.dot(shape.normal(j+1))<=shape.cuts[j+1].w+.001:
					inside=true
			check(inside,"heart cleft exceeded both lobes")
	if outcomes.has(-1): check(retained,"no extra stock after short cut")
	drag(false)
	var planes:=shape.cuts.duplicate()
	press()
	wait_frames(129)
	check(game.stage==Game.Stage.DONE, "polishing")
	check(shape.cuts==planes and not shape.hull.is_empty(), "damage changed")
	check(game.mat.get_shader_parameter("limit_count")==(shape.raw.size() if shape.shallow else 0),"stock bounds missing from shader")
	check(game.mat.get_shader_parameter("planes")==planes,"polish changed cut depth")
	drag(true)
	game.act(Vector2(188,14))
	check(game.stage==Game.Stage.MINE and game.hits.is_empty() and not game.piece.shallow,"reset")

func run() -> void:
	game = load("res://workshop/grind.tscn").instantiate()
	game.test_mode = true
	root.add_child(game)
	game.set_process(false)
	for gem in Game.CHOICES:
		for outcomes in [[0,0,0,0,0,0],[-1,0,1,0,-1,1],[-1,-1,-1,-1,-1,-1],[1,1,1,1,1,1]]:
			play(gem,outcomes)
	print("Workshop: 20 cases, %d failures" % failures)
	quit(1 if failures else 0)
