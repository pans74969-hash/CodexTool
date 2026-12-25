extends SceneTree

# Measure the actual game mix on the dummy driver without writing audio.
func _initialize() -> void:
	run.call_deferred()

func surface_peak(capture:AudioEffectCapture) -> float:
	# The dummy driver delivers samples in batches, independent of scene time.
	# Discard one gain ramp and the limiter's lookahead, then check the gap.
	capture.clear_buffer()
	while capture.get_frames_available()<8192: await process_frame
	capture.get_buffer(1024)
	var frames:=capture.get_buffer(7168)
	var peak:=0.
	for frame in frames:
		peak=maxf(peak,maxf(absf(frame.x),absf(frame.y)))
	return peak

func check_surface(sound,capture:AudioEffectCapture,polish:bool) -> bool:
	sound.respond(not polish,false,false,false,polish)
	var approach:=await surface_peak(capture)
	sound.respond(not polish,true,false,false,polish,.015)
	var small_gain:float=sound.volume_linear
	var small_load:float=sound.pressure
	var first:=await surface_peak(capture)
	var cursor=sound.get_stream_playback()
	sound.respond(not polish,true,false,false,polish,1.5)
	var grows:bool=sound.volume_linear>small_gain*2. and sound.pressure>small_load
	sound.respond(not polish,false,false,false,polish)
	grows=grows and sound.pressure==0. and sound.volume_linear==0.
	var lift:=await surface_peak(capture)
	sound.respond(not polish,true,false,false,polish)
	var resumed:=await surface_peak(capture)
	var reused:bool=sound.playing and sound.get_stream_playback()==cursor
	sound.respond(false,false,false,false,false)
	var release:=await surface_peak(capture)
	print("polish=",polish," approach/contact/lift/contact/release=", [approach,first,lift,resumed,release])
	return grows and reused and not sound.playing and minf(first,resumed)>.001 and maxf(approach,maxf(lift,release))<.00001

func run() -> void:
	assert(AudioServer.get_driver_name()=="Dummy")
	var sound=load("res://workshop/machine_sound.gd").new()
	root.add_child(sound)
	sound.silent=false
	sound.set_workshop(true)
	var capture:=AudioEffectCapture.new()
	capture.buffer_length=2.
	AudioServer.add_bus_effect(0,capture)
	var audible:=await check_surface(sound,capture,false)
	var polish_ok:=await check_surface(sound,capture,true)
	audible=audible and polish_ok
	var ceiling:=db_to_linear(sound.CEILING_DB+.01)
	for i in sound.ACCENTS.size():
		capture.clear_buffer()
		sound.feedback(i)
		await create_timer(.35).timeout
		var onset:=0.
		for sample in capture.get_buffer(capture.get_frames_available()):
			onset=maxf(onset,maxf(absf(sample.x),absf(sample.y)))
		print(sound.ACCENTS[i]," onset_db=",linear_to_db(onset))
		audible=audible and onset>db_to_linear(-12.) and onset<=ceiling
		sound.accents[i].stop()
		await create_timer(.08).timeout
	sound.begin_music()
	await create_timer(1.).timeout
	capture.clear_buffer()
	sound.strike(0)
	sound.crack(false)
	sound.land()
	sound.respond(true,true,false,false,false)
	await create_timer(.55).timeout
	sound.respond(false,false,true,false,false)
	sound.finish_group(0.)
	sound.start_phrase()
	await create_timer(.8).timeout
	var frames:=capture.get_buffer(capture.get_frames_available())
	var peak:=0.
	var power:=0.
	for pair in frames:
		peak=maxf(peak,maxf(absf(pair.x),absf(pair.y)))
		power+=pair.length_squared()
	print("frames=",frames.size()," peak_db=",linear_to_db(peak)," rms_db=",linear_to_db(sqrt(power/maxf(1.,frames.size()*2.))))
	var ok:=audible and peak>0. and peak<=ceiling and capture.get_discarded_frames()==0
	print("Levels and surface release OK: ",ok)
	AudioServer.remove_bus_effect(0,AudioServer.get_bus_effect_count(0)-1)
	sound.set_workshop(false)
	await create_timer(.12).timeout
	sound.queue_free()
	await process_frame
	quit(0 if ok else 1)
