extends AudioStreamPlayer

# Baked from the original workshop effects at 44.1 kHz.
enum Cue { REST, MOTOR, GRIND, DONE, MISS, POLISH }
var silent := DisplayServer.get_name()=="headless" and not OS.get_cmdline_args().has("--write-movie")
var cue := Cue.REST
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
	volume_db = -15.
	for kind in [Cue.MOTOR,Cue.GRIND,Cue.POLISH]: sounds[kind].loop=true

func respond(down: bool,contact: bool,hit: bool,miss: bool,polishing: bool) -> void:
	if sounds.is_empty(): return
	var next := Cue.REST
	# Keep the loop running across rapid lifts instead of retriggering it on every face.
	if down: next = Cue.GRIND if contact or cue==Cue.GRIND else Cue.MOTOR
	elif hit: next = Cue.DONE
	elif miss: next = Cue.MISS
	elif polishing: next = Cue.POLISH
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
		play()

func strike(index: int) -> void:
	chisel.volume_db = -13. if index==1 else -9.
	chisel.stream = strikes[index]
	if not silent: chisel.play()

func land() -> void:
	if not silent: tumble.play()

func slice() -> void:
	if not silent: slash.play()

func pause_all(value: bool) -> void:
	for channel in [self,chisel,tumble,success,miss_note,slash]:
		channel.stream_paused=value
