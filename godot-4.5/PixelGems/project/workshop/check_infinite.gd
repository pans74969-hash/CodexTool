extends SceneTree
const Game=preload("res://workshop/grind.gd")
const Stage=Game.Stage
var g:Game
var failures:=0
var previous_style:=-1
var events:Array[int]=[]
var notes:Array[int]=[]
var polish_pulses:=0

func _initialize() -> void:
	run.call_deferred()

func verify(ok:bool,why:String) -> void:
	if not ok:
		failures+=1
		push_error("%d: %s"%[g.kind,why])

func tap(pos:Vector2) -> void:
	g.pointer_down(1,pos)
	g.pointer_up(1,pos)

func check_pry() -> void:
	g.reset(5,true,true,true)
	tap(Game.Station.INFINITE_HIT.get_center())
	verify(g.unlimited and g.stage==Stage.MINE and g.ruby.taps==0,"switch hit the stone")
	for already in [0,1,2]:
		g.reset(5,true,true,true)
		verify(g.unlimited,"mode did not persist")
		if already: tap(Game.Station.INFINITE_HIT.get_center())
		for hit in already:
			tap(g.ruby.tip)
			for i in 15: g.tick(.04)
		if already: tap(Game.Station.INFINITE_HIT.get_center())
		verify(g.ruby.taps==already and not g.ruby.shell.opened,"switch struck the stone")
		tap(g.ruby.tip)
		for i in 8: g.tick(.04)
		verify(g.ruby.splitting and not g.ruby.shell.opened,"missing fracture before split")
		for i in 70:
			g.tick(.04)
			if g.stage==Stage.MINE: break
		verify(g.ruby.taps==already+1 and g.ruby.shell.opened and g.ruby.pry!=null,"one blow did not open ore")
		if not g.ruby.pry: return
		if already:
			tap(Game.Station.INFINITE_HIT.get_center())
			for j in already:
				tap(g.ruby.pry.grip_point())
				for frame in 15: g.tick(.04)
			tap(Game.Station.INFINITE_HIT.get_center())
			verify(g.ruby.pry.step==already,"toggle triggered pry")
		tap(g.ruby.pry.grip_point())
		var loaded:=false
		for i in 40:
			g.tick(.04)
			if g.ruby.pry.seated==1. and g.ruby.pry.angle>.05 and not g.ruby.pry.released(): loaded=true
		verify(loaded and g.ruby.pry.released() and g.stage==Stage.AIM and g.step==0,"single press did not lift")

func play(kind:int,manual:int) -> void:
	g.reset(kind,true,true,true)
	g.stage=Stage.AIM
	g.previous=g.raw_pose(0.)
	g.refresh()
	if g.unlimited: tap(Game.Station.INFINITE_HIT.get_center())
	if g.grind_speed==2: tap(Game.Station.SPEED_HIT.get_center())
	if g.grind_speed==3: tap(Game.Station.SPEED_HIT.get_center())
	verify(g.grind_speed==5,"missing fifth speed")
	for section in manual:
		g.cursor=.05
		tap(Game.Station.REST)
		for i in 180:
			g.tick(.05)
			if g.stage!=Stage.CUT: break
		verify(g.stage==Stage.AIM and g.step==section+1 and g.hits[section]==-1,"5x grinding failed")
	var prior:=g.piece.cuts.duplicate()
	var completed:=g.step
	events.clear()
	notes.clear()
	tap(Game.Station.INFINITE_HIT.get_center())
	verify(g.unlimited and g.stage==Stage.AIM and g.step==completed,"mode scored a tap")
	tap(Game.Station.REST)
	var pass_state:=g.wave
	verify(g.grinder==null and pass_state!=null,"wrong grinding mode")
	if not pass_state: return
	verify(pass_state.style!=previous_style,"repeated phrase")
	previous_style=pass_state.style
	verify(pass_state.bands.size()==pass_state.marks.size(),"marks and bands differ")
	if manual<3: verify(pass_state.marks==Game.Wave.ATTACKS,"not following recorded attacks")
	for mark in pass_state.marks: verify(mark in Game.Wave.ATTACKS,"group off the recording")
	verify(g.sound.phrase.stream!=null and not g.sound.phrase.stream.loop,"missing single performance")
	if manual==0:
		verify(pass_state.bands.size()>=6,"missing facet rings")
		verify(pass_state.bands[0].size()==1,"expected one opening facet")
		verify(pass_state.bands[1].size()==4,"missing four corners")
		var quadrants:=[]
		for id in pass_state.bands[1]:
			var normal:=g.piece.normal(id)
			var quadrant:=Vector2(signf(normal.x),signf(normal.y))
			verify(not quadrants.has(quadrant),"duplicate corner")
			quadrants.append(quadrant)
		verify(pass_state.poses[1].is_equal_approx(Basis.IDENTITY),"corners not face-on")
		verify(absf(pass_state.poses[3].z.z)<.45,"missing side view")
		if kind in [1,4]:
			verify(pass_state.bands.size()==10,"stepped cut must have seven bevel rings")
			for r in range(3,10):
				verify(pass_state.bands[r].size()==8,"incomplete octagonal ring")
				var offset:int=[4,5,6,7,1,2,3][r-3]
				for face in pass_state.bands[r]:
					verify(face%8==offset,"mixed stepped tiers")
		var prev_time:=0.
		for i in pass_state.bands.size():
			var gap:float=pass_state.marks[i]-prev_time
			verify(gap-pass_state.turn_time(i)>.05,"no visible time to cut")
			prev_time=pass_state.marks[i]
	var seen:=[]
	for band in pass_state.bands:
		verify(not band.is_empty(),"empty band")
		for id in band:
			verify(not seen.has(id),"duplicate plane")
			seen.append(id)
	var pose:=g.orientation
	verify(pass_state.poses.size()==pass_state.bands.size() and pose.is_equal_approx(pass_state.entry),"wrong opening pose")
	for j in range(1,pass_state.poses.size()):
		var turn:=pass_state.poses[j-1].get_rotation_quaternion().angle_to(pass_state.poses[j].get_rotation_quaternion())
		verify(turn>.01 and turn<2.1,"missing or excessive turn")
	var scale:float=g.mat.get_shader_parameter("scale_px")
	var count:=0
	var together:=false
	var old_value:int=g.page.price_fen()
	for i in 300:
		var old:=g.piece.cuts.duplicate()
		g.tick(1./30.)
		verify(g.mat.get_shader_parameter("planes")==g.piece.cuts,"stale shader planes")
		verify(g.sound.cue==g.sound.Cue.REST,"unexpected machine loop")
		var current:=pass_state.completed
		verify(notes.size()==current,"expected one cue per finished group")
		if current>0: verify(notes[-1]==current-1,"wrong recorded attack")
		if current==pass_state.bands.size():
			verify(g.orientation.is_equal_approx(pass_state.poses[-1]),"snapped after last cut")
		elif pass_state.elapsed>=(0. if current==0 else pass_state.marks[current-1])+pass_state.turn_time(current):
			verify(g.orientation.is_equal_approx(pass_state.poses[current]),"rotated as faces sank")
		elif current==count:
			if current>0 and pass_state.elapsed-pass_state.marks[current-1]<Game.Wave.HOLD:
				verify(g.orientation.is_equal_approx(pass_state.poses[current-1]),"no pause after cut")
			verify(old==g.piece.cuts,"removed stock between groups")
		verify(is_equal_approx(g.mat.get_shader_parameter("scale_px"),scale),"zoomed during free grinding")
		var changed:=0
		for k in g.piece.faces:
			if g.piece.cuts[k].w!=old[k].w:
				changed+=1
				verify(k in pass_state.bands[count],"cut leaked into another ring")
		if changed>1: together=true
		if pass_state.completed>count:
			var offset:float=pass_state.elapsed-pass_state.marks[count]
			verify(pass_state.completed==count+1 and offset>=0. and offset<.034,"missed marimba attack")
			for id in pass_state.bands[count]:
				if id>=0:
					verify(is_equal_approx(g.piece.cuts[id].w,g.piece.finish[id].w),"late face")
					verify(pass_state.light[id]>.95,"missing face highlight")
			verify(g.page.price_fen()>old_value,"price missed a beat")
			count+=1
		var value:int=g.page.price_fen()
		verify(value>=old_value,"price decreased")
		old_value=value
		if g.stage!=Stage.CUT:
			verify(absf((i+1)/30.-pass_state.duration)<.034,"wrong grinding time")
			verify(notes==range(pass_state.bands.size()),"wrong attack order")
			break
	# A late switch can leave only one facet per tier. Require concurrent
	# motion whenever the cut plan actually contains a multi-facet group.
	var grouped:=pass_state.bands.any(func(band): return band.size()>1)
	verify(grouped or (manual==3 and seen.size()<Game.Wave.ATTACKS.size()),"unexpected single-facet plan")
	verify(together==grouped,"incorrect simultaneous motion")
	verify(g.stage==Stage.ROUGH and count==pass_state.bands.size(),"unfinished cut")
	verify(g.step==4 and g.hits.size()==4 and not g.piece.hull.is_empty(),"invalid completed gem")
	for k in g.piece.faces:
		var expected:=prior[k].w if g.piece.groups[k]<completed else g.piece.finish[k].w
		verify(is_equal_approx(g.piece.cuts[k].w,expected),"wrong final cut")
	if kind==3: verify(g.piece.rim==1.,"unfinished rim")
	polish_pulses=0
	tap(Game.Station.REST)
	for i in 12: g.tick(1./30.)
	verify(polish_pulses==1,"expected a single short pulse on instant polish")
	verify(g.stage==Stage.DONE and g.buff.gloss.count(1.)==g.piece.faces,"instant polish failed")
	var fx=Game.MachineSound.Feedback
	verify(events==[fx.TOGGLE,fx.LOCK,fx.REVEAL,fx.GLINT],"instant action sounds")
	print(kind," bands ",count," manual ",manual," style ",pass_state.style)

func run() -> void:
	g=load("res://workshop/christmas.tscn").instantiate()
	g.test_mode=true
	root.add_child(g)
	g.set_process(false)
	g.sound.feedback_triggered.connect(func(kind:int): events.append(kind))
	g.sound.beat_reached.connect(func(index:int): notes.append(index))
	g.haptics.pulse.connect(func(_strength:float):
		if g.stage==Stage.POLISH: polish_pulses+=1)
	verify(not g.infinite_visible(),"unlocked on new save")
	g.toggle_infinite()
	verify(not g.unlimited,"locked shortcut enabled")
	g.tray.archive.add(g)
	g.toggle_infinite()
	verify(g.unlimited and g.infinite_visible(),"first gem did not unlock")
	g.toggle_infinite()
	g.tray.archive.add(g)
	verify(g.infinite_visible() and g.unlock_age==1.,"returning player unlock")
	check_pry()
	for k in Game.Piece.NAMES.size():
		var variants:=[]
		for i in Game.Wave.VIEWS:
			play(k,0)
			verify(not variants.has(previous_style),"missing variation")
			variants.append(previous_style)
		if failures: break
	for k in Game.Piece.NAMES.size():
		for manual in range(1,4): play(k,manual)
		if failures: break
	print("Infinite: ",failures," failures")
	quit(1 if failures else 0)
