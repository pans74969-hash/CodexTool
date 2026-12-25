extends SceneTree

# Run with Godot --headless --path project --script res://workshop/check_performance.gd.
# CPU timings only. No GPU frame times, archive reads, or player saves.
const Game=preload("res://workshop/grind.gd")
const Station=Game.Station
var samples:={}

func _initialize() -> void:
	run.call_deferred()

func measure(label:String,start:int,iterations:=1) -> void:
	var dt:=Time.get_ticks_usec()-start
	if not samples.has(label): samples[label]=[]
	samples[label].append(float(dt)/iterations)

func run() -> void:
	var g:Game=load("res://workshop/christmas.tscn").instantiate()
	g.test_mode=true
	root.add_child(g)
	g.set_process(false)
	var start:int
	for n in Game.Piece.NAMES.size():
		start=Time.get_ticks_usec()
		g.reset(n,true,true,true)
		measure("reset",start)
		start=Time.get_ticks_usec()
		var fixture:=Station.new()
		measure("fixture",start)
		assert(fixture.spin==0.)
		# Flush queued viewport frees outside timed samples.
		if n%3==2: await process_frame
	g.tray.archive.add(g)
	g.tray.resume_floor()
	assert(g.tray.ready_for_ore() and g.tray.rocks.size()==6)
	g.stage=Game.Stage.CHOOSE
	for n in 30:
		start=Time.get_ticks_usec()
		for j in 200: g.tray.update_view(g.tray.elapsed+1./60.)
		measure("idle_picker",start,200)
	g.reset(5,true,true,true)
	g.stage=Game.Stage.AIM
	g.unlimited=true
	g.previous=g.raw_pose(0.)
	g.refresh()
	g.phrase_bag.assign([0])
	g.perform()
	var changed:=0
	var frames:=0
	var old:=g.piece.cuts.duplicate()
	while g.wave and frames<1200:
		g.tick(1./60.)
		frames+=1
		if old!=g.piece.cuts:
			changed+=1
			old=g.piece.cuts.duplicate()
	print("Wave frames=",frames," frames with plane changes=",changed)
	for label in samples:
		var data:Array=samples[label]
		data.sort()
		print(label," n=",data.size()," median_us=",data[data.size()/2]," p95_us=",data[ceili(.95*data.size())-1])
	quit()
