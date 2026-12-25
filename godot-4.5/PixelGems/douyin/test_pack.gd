extends SceneTree

# Boot from the actual exported PCKs, isolated from the source assets.
func _initialize() -> void:
	run.call_deferred()

func run() -> void:
	var args:=OS.get_cmdline_user_args()
	var root_path:="res://assets/quiet_workshop.mp3"
	var split:=not args.is_empty()
	assert(ResourceLoader.exists(root_path)!=split)
	var scene:=load("res://workshop/christmas.tscn") as PackedScene
	assert(scene)
	var g=scene.instantiate()
	g.test_mode=true
	root.add_child(g)
	g.set_process(false)
	assert(not g.sound.music.stream and g.sound.sounds.is_empty())
	assert(g.sound.accents.is_empty())
	for kind in g.sound.ACCENTS.size():
		g.sound.prepare_feedback(kind)
		assert(g.sound.accents[kind].stream.get_length()>.05)
	g._first_draw()
	g.prepare_next()
	if split:
		assert(not g.sound.music.stream)
		assert(ProjectSettings.load_resource_pack(args[0],false))
		g.sound.prepare_music()
	assert(g.sound.music.stream and g.sound.music.stream.loop)
	assert(absf(g.sound.music.stream.get_length()-48.)<.15)
	for cue in g.WARM_CUES:
		g.sound.prepare_cue(cue)
		assert(g.sound.sounds[cue].get_length()>0.)
	g.sound.prepare_phrase()
	assert(g.sound.phrase.stream and absf(g.sound.phrase.stream.get_length()-5.56)<.08)
	assert(not ResourceLoader.exists("res://assets/piano/take_00.ogg"))
	print("Pack playback resources OK, split=",split)
	g.queue_free()
	await process_frame
	quit()
