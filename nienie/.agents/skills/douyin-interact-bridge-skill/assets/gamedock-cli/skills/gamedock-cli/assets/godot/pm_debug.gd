extends Node
## Install as the PMDebug Autoload, before business Autoloads.

const FrameMetrics = preload("frame_metrics.gd")

var _bridge: JavaScriptObject
var _commands: Dictionary = {}
var _captures: Dictionary = {}
var _metrics := FrameMetrics.new()
var _window: Dictionary = {"frames": 0, "seconds": 0.0}
var _monitors: Dictionary = {}

func _enter_tree() -> void:
	if not OS.has_feature("web"):
		return
	_bridge = JavaScriptBridge.get_interface("PM_Godot")
	register_states_capture("godot", get_metrics)

func _ready() -> void:
	# Godot enables _process before _ready; disable it here for native/offline runs.
	set_process(_bridge != null and _bridge.enabled)

func stage(name: String, data: Dictionary = {}) -> void:
	_metrics.reset(name)
	_window = {"frames": 0, "seconds": 0.0}
	if _bridge != null:
		_bridge.stage(name, JSON.stringify(data))

func event(name: String, data: Dictionary = {}) -> void:
	if _bridge != null:
		_bridge.event(name, JSON.stringify(data))

func counter(name: String, value: float) -> void:
	if _bridge != null:
		_bridge.counter(name, value)

func diagnosis_begin() -> void:
	if _bridge != null:
		_bridge.diagnosisBegin()

func diagnosis_end() -> void:
	if _bridge != null:
		_bridge.diagnosisEnd()

func task_begin(name: String, data: Dictionary = {}) -> void:
	if _bridge != null:
		_bridge.taskBegin(name, JSON.stringify(data))

func task_end(name: String) -> void:
	if _bridge != null:
		_bridge.taskEnd(name)

func register_commands(category: String, commands: Dictionary) -> void:
	if _bridge == null:
		return
	var callbacks: Array = []
	_commands[category] = callbacks
	var register := JavaScriptBridge.create_callback(_register_commands.bind(commands, callbacks))
	_bridge.registerCommands(category, register)

func _register_commands(args: Array, commands: Dictionary, callbacks: Array) -> void:
	for name in commands:
		var definition: Dictionary = commands[name]
		var callback := JavaScriptBridge.create_callback(_invoke_command.bind(definition.handler))
		callbacks.append(callback)
		args[0].addCmd(name, callback, definition.get("description", ""))

func _invoke_command(args: Array, handler: Callable) -> void:
	args[1].json = JSON.stringify(handler.call(JSON.parse_string(args[0])))

func unregister_commands(category: String) -> void:
	if _bridge != null:
		_bridge.unregisterCommands(category)
	_commands.erase(category)

func register_states_capture(name: String, capture: Callable) -> void:
	if _bridge == null:
		return
	var callback := JavaScriptBridge.create_callback(_capture_states.bind(capture))
	_captures[name] = callback
	_bridge.registerStatesCapture(name, callback)

func _capture_states(args: Array, capture: Callable) -> void:
	args[0].json = JSON.stringify(capture.call())

func unregister_states_capture(name: String) -> void:
	if _bridge != null:
		_bridge.unregisterStatesCapture(name)
	_captures.erase(name)

func get_metrics() -> Dictionary:
	return {"stage": _metrics.stage_name, "window": _window.duplicate(),
		"stage_metrics": _metrics.stage_metrics(), "monitors": _monitors.duplicate()}

func reset_metrics() -> void:
	_metrics.reset(_metrics.stage_name)
	_window = {"frames": 0, "seconds": 0.0}

func _process(_delta: float) -> void:
	# Wall-clock intervals include stalls; engine delta may be clamped or time-scaled.
	_metrics.sample(Time.get_ticks_usec())
	if _metrics.window_seconds() < 1.0:
		return
	_window = _metrics.take_window()
	_monitors = {
		"process_ms": Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0,
		"physics_ms": Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0,
		"draw_calls": Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
		"render_objects": Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME),
		"primitives": Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),
		"nodes": Performance.get_monitor(Performance.OBJECT_NODE_COUNT),
	}
	# One bridge crossing per window; the JS SDK batches counters on its profiler channel.
	_bridge.reportMetrics(JSON.stringify({"frame": _window, "monitors": _monitors}))

func _exit_tree() -> void:
	for category in _commands.keys():
		unregister_commands(category)
	for name in _captures.keys():
		unregister_states_capture(name)
