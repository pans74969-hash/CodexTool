extends AudioStreamPlayer

signal feedback_triggered(kind:int)
signal beat_reached(index:int)

enum Feedback { LOCK, GLINT, SEAT, LATCH, TAP, BLOW, SPLIT, CHIPS, WEDGE, STRAIN, FACET, PICK, PAGE, OPEN, REVEAL, TOGGLE }
const ACCENTS:=["lap_lock","polish_glint","gem_seat","case_latch","mallet","mallet_deep",
	"split","chip_fall","wedge","strain","facet_set","ore_pick","tray_slide","lid_open","reveal","toggle"]
var accents:Dictionary={}

# Keep the gain on the players themselves. Web Sample playback bypasses
# bus effects, so use the mixer for peak protection when sounds overlap.
const MUSIC_DB:=.5
const MUSIC_DUCK_DB:=-15.
const FADE_START_DB:=-12.
# A sample peak of -1 dB still overshot full scale after resampling.
const CEILING_DB:=-3.
const TRIM_DB:={Feedback.LOCK:-3., Feedback.OPEN:-3., Feedback.TOGGLE:-2.,
	Feedback.GLINT:-1.5, Feedback.WEDGE:-1.5, Feedback.LATCH:-1.,
	Feedback.CHIPS:2., Feedback.PAGE:1.5, Feedback.REVEAL:1.}

# Baked from the original workshop effects at 44.1 kHz.
enum Cue { REST, MOTOR, GRIND, DONE, MISS, POLISH }
var silent := DisplayServer.get_name()=="headless" and not OS.get_cmdline_args().has("--write-movie")
var cue := Cue.REST
var music:=AudioStreamPlayer.new()
var phrase:=AudioStreamPlayer.new()
var native_phrase:=false
var clock_stall:=0.
var duck_left:=0.
var quiet:=false
var surface:=Cue.REST
var pressure:=0.
const WORKSHOP_LOOPS:={Cue.GRIND:"wheel",Cue.POLISH:"felt"}
const TRACKS := {
	Cue.MOTOR: "motor",
	Cue.GRIND: "grind",
	Cue.DONE: "success",
	Cue.MISS: "miss",
	Cue.POLISH: "polish"
}
var sounds := {}
var music_requested:=false
var music_host:JavaScriptObject
var host_level:=-100.
var success := AudioStreamPlayer.new()
var miss_note := AudioStreamPlayer.new()
var slash := AudioStreamPlayer.new()
var chisel := AudioStreamPlayer.new()
var fracture := AudioStreamPlayer.new()
var tumble := AudioStreamPlayer.new()
var strikes: Array[AudioStreamMP3] = [
	preload("res://assets/strike1.mp3"),preload("res://assets/strike2.mp3"),
	preload("res://assets/strike3.mp3"),preload("res://assets/strike4.mp3")
]

func _ready() -> void:
	for player in [self,chisel,tumble,fracture,success,miss_note,slash,music,phrase]:
		player.playback_type=AudioServer.PLAYBACK_TYPE_STREAM
	if not AudioServer.has_meta("gem_gain"):
		var limiter:=AudioEffectHardLimiter.new()
		limiter.pre_gain_db=0.
		# Native music bypasses the Web mixer. Reserve half the amplitude
		# for it even when several tool impacts coincide.
		limiter.ceiling_db=-6. if OS.has_feature("web") else CEILING_DB
		AudioServer.add_bus_effect(0,limiter)
		AudioServer.set_meta("gem_gain",true)
	# MovieWriter mixes via Dummy too. Record the same samples used in play.
	# A result outlives the brief return animation and the next motor start.
	for player in [success,miss_note,slash]:
		add_child(player)
		player.volume_db=-15.
	slash.max_polyphony=3
	slash.volume_db=-12.
	add_child(chisel)
	add_child(tumble)
	tumble.volume_db = -19.
	tumble.max_polyphony = 3
	tumble.stream = preload("res://assets/land.mp3")
	add_child(fracture)
	fracture.stream=tumble.stream
	volume_db = -15.
	add_child(music)
	music.volume_db=FADE_START_DB
	add_child(phrase)
	phrase.volume_db=.5

func prepare_music() -> void:
	if music.stream: return
	var path:="res://assets/quiet_workshop.mp3"
	if not ResourceLoader.exists(path): return
	var bed:=ResourceLoader.load(path) as AudioStreamMP3
	if bed==null: return
	bed.loop=true
	music.stream=bed
	if music_requested and quiet and not silent and not music.stream_paused:
		music.play()

func prepare_cue(kind:int) -> void:
	if sounds.has(kind): return
	if quiet and kind in WORKSHOP_LOOPS:
		var loop:=ResourceLoader.load("res://assets/%s.ogg"%WORKSHOP_LOOPS[kind]) as AudioStreamOggVorbis
		if not loop: return
		loop.loop=true
		sounds[kind]=loop
		return
	var path:="res://assets/%s.mp3"%TRACKS[kind]
	var sample:=ResourceLoader.load(path) as AudioStreamMP3
	if not sample: return
	if kind in [Cue.MOTOR,Cue.GRIND,Cue.POLISH]: sample.loop=true
	if kind==Cue.DONE: success.stream=sample
	if kind==Cue.MISS: miss_note.stream=sample
	sounds[kind]=sample

func prepare_feedback(kind:int) -> void:
	if accents.has(kind): return
	var sample:=ResourceLoader.load("res://assets/%s.mp3"%ACCENTS[kind]) as AudioStreamMP3
	if not sample: return
	var player:=AudioStreamPlayer.new()
	player.playback_type=AudioServer.PLAYBACK_TYPE_STREAM
	# Let the previous tap decay naturally on quick repeats.
	player.max_polyphony=2
	player.stream=sample
	add_child(player)
	accents[kind]=player

func feedback(kind:int,pitch:=1.,gain_db:=0.) -> void:
	prepare_feedback(kind)
	if not accents.has(kind): return
	var player:AudioStreamPlayer=accents[kind]
	player.pitch_scale=pitch
	player.volume_db=gain_db+TRIM_DB.get(kind,0.)
	if not silent: player.play()
	feedback_triggered.emit(kind)

func prepare_phrase() -> void:
	if phrase.stream: return
	var clip:=load("res://assets/marimba.mp3") as AudioStreamMP3
	if not clip: return
	phrase.stream=clip
	if music_host: music_host.preparePhrase(Marshalls.raw_to_base64(clip.data))

func start_phrase() -> void:
	prepare_phrase()
	clock_stall=0.
	native_phrase=false
	if not phrase.stream: return
	duck_left=phrase.stream.get_length()-.92
	if silent: return
	if music_host: native_phrase=bool(music_host.startPhrase(phrase.volume_linear))
	if not native_phrase: phrase.play()

func phrase_step(elapsed:float,dt:float) -> float:
	# Follow the audible playback cursor, including after a slow frame.
	# Silent tests and unavailable audio devices fall back to game time.
	var position:=-1.
	if native_phrase:
		position=float(music_host.phraseTime())
		if position==-2.: return 0.
	elif phrase.playing and not silent:
		position=phrase.get_playback_position()+AudioServer.get_time_since_last_mix()-AudioServer.get_output_latency()
		position=maxf(0.,position)
	if position<0.: return dt
	if position>elapsed:
		clock_stall=0.
		return position-elapsed
	clock_stall+=dt
	return dt if clock_stall>.25 else 0.

func set_workshop(enabled:bool) -> void:
	if quiet!=enabled:
		stop()
		cue=Cue.REST
		surface=Cue.REST
		pressure=0.
		sounds.clear()
	quiet=enabled
	if native_phrase and music_host: music_host.stopPhrase()
	native_phrase=false
	phrase.stop()
	duck_left=0.
	success.volume_db=3. if quiet else -15.
	miss_note.volume_db=5. if quiet else -15.
	tumble.volume_db=-2. if quiet else -19.
	if not quiet:
		music_requested=false
		if music_host: music_host.stopBed()
		host_level=-100.
		music.stop()
		music.volume_db=FADE_START_DB

func begin_music() -> void:
	if quiet and not silent and not music.playing:
		if music_host and not music_requested: music_host.startBed()
		music_requested=true
		if music.stream: music.play()
		else: prepare_music()

func _process(dt:float) -> void:
	if not quiet or music.stream_paused: return
	duck_left=maxf(0.,duck_left-dt)
	if music.playing or (music_host and music_requested):
		var bed_level:=MUSIC_DB
		if duck_left>0.: bed_level=MUSIC_DUCK_DB
		# Don't pump the music between short contacts.
		elif surface in WORKSHOP_LOOPS: bed_level-=2.5
		if music_host and not music.playing:
			if host_level!=bed_level:
				music_host.bedGain(db_to_linear(bed_level))
				host_level=bed_level
			return
		var rate:=48. if bed_level<music.volume_db else 15.
		music.volume_db=move_toward(music.volume_db,bed_level,dt*rate)

# Keep the loop cursor moving silently while the stone turns. Let Godot
# ramp the gain within one mix block, even for a one-frame contact.
func update_surface(kind:int,contact:bool,area:=0.) -> void:
	var next:=kind if contact else Cue.REST
	# Model-space area, independent of camera zoom and playback speed.
	var load_ratio:=sqrt(area/(area+1.1)) if contact and area>0. else 0.
	if surface==kind and cue==next and is_equal_approx(pressure,load_ratio): return
	pressure=load_ratio
	if surface!=kind:
		stop()
		surface=kind
	cue=next
	if not contact:
		volume_linear=0.
		return
	prepare_cue(kind)
	if not sounds.has(kind): return
	var limit:=(4.5 if kind==Cue.POLISH else 2.) if quiet else -15.
	volume_linear=db_to_linear(limit)*lerpf(.08,1.,pressure)
	if playing: return
	stream=sounds[kind]
	if not silent: play()

func finish_group(error:float) -> void:
	if error==0.:
		feedback(Feedback.FACET)
	else:
		feedback(Feedback.STRAIN,.82 if error>0. else 1.15,-2.)

func respond(down: bool,contact: bool,hit: bool,miss: bool,polishing: bool,area:=.32) -> void:
	if down or polishing:
		update_surface(Cue.GRIND if down else Cue.POLISH,contact,area)
		return
	if surface!=Cue.REST:
		update_surface(Cue.REST,false)
	if quiet: return
	var next := Cue.REST
	if hit: next = Cue.DONE
	elif miss: next = Cue.MISS
	if next==cue: return
	if next!=Cue.REST:
		prepare_cue(next)
		if not sounds.has(next): return
	cue = next
	stop()
	if silent: return
	if cue==Cue.DONE:
		success.play()
	elif cue==Cue.MISS:
		miss_note.play()

func insert_bar() -> void:
	feedback(Feedback.WEDGE)

func lever(step:int,last:bool) -> void:
	feedback(Feedback.STRAIN,1.12 if step==1 else .96, -3. if last else 0.)

func release_gem() -> void:
	feedback(Feedback.FACET,.87)

func strike(index: int, chip_strength:int=-1,fine:bool=false) -> void:
	if quiet:
		# The guided sequence uses indices 1, 2, 3, 0. The second tap is lighter.
		var heavy:=index==0 or index==3
		feedback(Feedback.BLOW if heavy else Feedback.TAP,[.94,1.,1.07,1.04][index],
			-5. if fine else [0.,-1.,-3.,-1.][index])
		return
	chisel.volume_db = -13. if index==1 else -9.
	chisel.pitch_scale=1.
	if chip_strength>=0:
		chisel.volume_db-=5. if chip_strength else 9.
		chisel.pitch_scale=1.12 if chip_strength else .87
	if fine:
		chisel.volume_db-=4.
		chisel.pitch_scale*=1.21
	chisel.stream = strikes[index]
	if not silent: chisel.play()

func crack(fine:bool) -> void:
	if quiet:
		feedback(Feedback.SPLIT,1.1 if fine else 1.)
		return
	fracture.pitch_scale=.89 if fine else .68
	fracture.volume_db=-16. if fine else -12.
	if not silent: fracture.play()

func land() -> void:
	if quiet:
		feedback(Feedback.PICK,.8)
		return
	if not silent: tumble.play()

func slice() -> void:
	if not slash.stream: slash.stream=ResourceLoader.load("res://assets/slice.mp3")
	if not silent: slash.play()

func pause_all(value: bool) -> void:
	if native_phrase and music_host: music_host.pausePhrase(value)
	for player in accents.values(): player.stream_paused=value
	for channel in [self,chisel,tumble,fracture,success,miss_note,slash,music,phrase]:
		channel.stream_paused=value

func _exit_tree() -> void:
	if native_phrase and music_host: music_host.stopPhrase()
	if music_host: music_host.stopBed()
	for player in accents.values(): player.stop()
	for channel in [self,chisel,tumble,fracture,success,miss_note,slash,music,phrase]:
		channel.stop()
