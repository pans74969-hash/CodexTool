extends RefCounted

signal pulse(strength:float)
const Feedback=preload("res://workshop/machine_sound.gd").Feedback
const IMPACTS:={
	Feedback.TAP:.48, Feedback.BLOW:.80, Feedback.SPLIT:1.,
	Feedback.WEDGE:.38, Feedback.STRAIN:.46, Feedback.FACET:.68,
	Feedback.LOCK:.32, Feedback.GLINT:.55, Feedback.SEAT:.52, Feedback.LATCH:.62,
	Feedback.PICK:.35, Feedback.OPEN:.33, Feedback.PAGE:.20, Feedback.TOGGLE:.18
}
var bridge:JavaScriptObject
var enabled:=true
var hidden:=false
var cooldown:=0.
var split_pending:=false
var rub_tail:=0.
var grinding:=false
var travel:=.55
var gap:=0.
const PREFS:="user://workshop_haptics.cfg"

func restore() -> void:
	var config:=ConfigFile.new()
	if config.load(PREFS)==OK:
		enabled=config.get_value("controls","vibration",true)==true

func set_enabled(value:bool,save:=false) -> void:
	enabled=value
	set_hidden(hidden)
	if not save: return
	if bridge:
		bridge.setVibration(value)
	else:
		var config:=ConfigFile.new()
		config.set_value("controls","vibration",value)
		config.save(PREFS)

func set_hidden(value:bool) -> void:
	hidden=value
	split_pending=false
	rub_tail=0.
	grinding=false
	cooldown=0.
	travel=.55
	gap=0.

func advance(dt:float) -> void:
	cooldown=maxf(0.,cooldown-dt)
	if split_pending and cooldown<=0.:
		split_pending=false
		emit_pulse(1.)
	gap+=dt
	if gap>.45: travel=.55

func emit_pulse(strength:float,grinding:=false) -> void:
	if not enabled or hidden or cooldown>0.: return
	cooldown=.06 if grinding else .085
	pulse.emit(strength)
	if bridge:
		bridge.pulse()
	elif OS.has_feature("mobile") or OS.has_feature("web"):
		var ms:=roundi(lerpf(9.,38.,strength))+(16 if grinding else 0)
		Input.vibrate_handheld(ms,strength)

func feedback(kind:int) -> void:
	# The rock often splits only a few frames after the hammer impact.
	if kind==Feedback.SPLIT and cooldown>0. and not hidden:
		split_pending=true
		return
	if kind in IMPACTS: emit_pulse(IMPACTS[kind])

func note(_index:int) -> void:
	emit_pulse(.40)

# Douyin exposes short pulses, without an amplitude control. Increase their
# density with contact area. Never schedule a pulse past the next lift.
func rub(pressure:float,polish:bool,dt:float,touching:=false,remaining:=INF) -> void:
	if not enabled or hidden: return
	# Felt uses lighter, spaced taps. Don't restart the rhythm at every facet.
	if polish: rub_tail=0.
	# A 5x facet lasts only 72 ms. Start on its first contact frame, even
	# when the polygon is still a point or the lock click is cooling down.
	var first:=touching and not grinding
	grinding=touching and not polish
	if grinding and first:
		cooldown=0.
		travel=0.
		gap=0.
		emit_pulse(maxf(.18,pressure),true)
		rub_tail=.06 if remaining>.095 and (bridge or not OS.has_feature("mobile")) else 0.
		return
	if grinding and remaining<=.035:
		rub_tail=0.
		return
	if not touching or pressure<=0.:
		rub_tail=0.
		return
	gap=0.
	var strength:=pressure*(.62 if polish else 1.)
	travel+=minf(dt,.05)*lerpf(.8,9. if polish or strength<=.12 else 7.,strength)
	# Extend the beat with one adjacent tap only if this face is still down.
	if rub_tail>0.:
		rub_tail-=dt
		if rub_tail<=0. and strength>.12:
			emit_pulse(strength,true)
		return
	if travel>=1. and cooldown<=0.:
		travel=fmod(travel,1.)
		emit_pulse(strength,not polish)
		if not polish and strength>.12 and (bridge or not OS.has_feature("mobile")):
			rub_tail=.06
