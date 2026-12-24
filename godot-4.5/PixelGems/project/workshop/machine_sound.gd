extends AudioStreamPlayer

# Baked from the original workshop effects at 44.1 kHz.
enum Cue { REST, MOTOR, GRIND, DONE, MISS, POLISH }
var silent := DisplayServer.get_name()=="headless" and not OS.get_cmdline_args().has("--write-movie")
var cue := Cue.REST
var music:=AudioStreamPlayer.new()
var phrase:=AudioStreamPlayer.new()
var quiet:=false
var loop_level:=-22.
var sounds := {
	Cue.MOTOR: preload("res://assets/motor.mp3"),
	Cue.GRIND: preload("res://assets/grind.mp3"),
	Cue.DONE: preload("res://assets/success.mp3"),
	Cue.MISS: preload("res://assets/miss.mp3"),
	Cue.POLISH: preload("res://assets/polish.mp3")
}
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
	# MovieWriter mixes via Dummy too. Record the same samples used in play.
	# A result outlives the brief return animation and the next motor start.
	for player in [success,miss_note,slash]:
		add_child(player)
		player.volume_db=-15.
	success.stream=sounds[Cue.DONE]
	miss_note.stream=sounds[Cue.MISS]
	slash.stream=preload("res://assets/slice.mp3")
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
	for kind in [Cue.MOTOR,Cue.GRIND,Cue.POLISH]: sounds[kind].loop=true
	add_child(music)
	var bed:AudioStreamMP3=preload("res://assets/quiet_workshop.mp3")
	bed.loop=true
	music.stream=bed
	music.volume_db=-45.
	add_child(phrase)
	phrase.volume_db=-9.

func play_phrase(clip:AudioStreamWAV) -> void:
	phrase.stream=clip
	if not silent: phrase.play()

func set_workshop(enabled:bool) -> void:
	quiet=enabled
	phrase.stop()
	success.volume_db=-23. if quiet else -15.
	miss_note.volume_db=-26. if quiet else -15.
	tumble.volume_db=-25. if quiet else -19.
	if not quiet:
		music.stop()
		music.volume_db=-45.

func begin_music() -> void:
	if quiet and not silent and not music.playing:
		music.play()

func _process(dt:float) -> void:
	if not quiet or music.stream_paused: return
	if music.playing:
		var bed_level:=-15. if phrase.playing else -11.
		music.volume_db=move_toward(music.volume_db,bed_level,dt*10.)
	# Smooth changes over consecutive contacts so the motor doesn't pulse.
	if playing: volume_db=lerpf(volume_db,loop_level,1.-exp(-dt*10.))

func respond(down: bool,contact: bool,hit: bool,miss: bool,polishing: bool) -> void:
	if sounds.is_empty(): return
	var next := Cue.REST
	# Keep the loop running across rapid lifts instead of retriggering it on every face.
	if down: next = Cue.GRIND if contact or cue==Cue.GRIND else Cue.MOTOR
	elif hit: next = Cue.DONE
	elif miss: next = Cue.MISS
	elif polishing: next = Cue.POLISH
	if quiet:
		loop_level=-24. if contact else -27.
		if next==Cue.POLISH: loop_level=-19.
	else:
		volume_db=-22. if next==Cue.GRIND and not contact else -15.
	if next==cue: return
	cue = next
	stop()
	if silent: return
	if cue==Cue.DONE:
		success.play()
	elif cue==Cue.MISS:
		miss_note.play()
	elif cue!=Cue.REST:
		stream = sounds[cue]
		if quiet: volume_db=loop_level-9.
		play()

func strike(index: int, chip_strength:int=-1,fine:bool=false) -> void:
	chisel.volume_db = -13. if index==1 else -9.
	chisel.pitch_scale=1.
	if chip_strength>=0:
		chisel.volume_db-=5. if chip_strength else 9.
		chisel.pitch_scale=1.12 if chip_strength else .87
	if fine:
		chisel.volume_db-=4.
		chisel.pitch_scale*=1.21
	if quiet:
		chisel.volume_db-=7.
		chisel.pitch_scale*=.88
	chisel.stream = strikes[index]
	if not silent: chisel.play()

func crack(fine:bool) -> void:
	fracture.pitch_scale=.89 if fine else .68
	fracture.volume_db=-16. if fine else -12.
	if quiet: fracture.volume_db-=7.
	if not silent: fracture.play()

func land() -> void:
	if not silent: tumble.play()

func slice() -> void:
	if not silent: slash.play()

func pause_all(value: bool) -> void:
	for channel in [self,chisel,tumble,fracture,success,miss_note,slash,music,phrase]:
		channel.stream_paused=value

func _exit_tree() -> void:
	for channel in [self,chisel,tumble,fracture,success,miss_note,slash,music,phrase]:
		channel.stop()
