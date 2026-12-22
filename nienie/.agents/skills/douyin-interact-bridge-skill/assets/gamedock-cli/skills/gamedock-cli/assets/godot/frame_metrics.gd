extends RefCounted

var stage_name := ""
var _last_usec := 0
var _window := PackedFloat64Array()
var _stage := PackedFloat64Array()
var _window_ms := 0.0

func sample(now_usec: int) -> void:
	if _last_usec != 0:
		var milliseconds := (now_usec - _last_usec) / 1000.0
		_window.append(milliseconds)
		_stage.append(milliseconds)
		_window_ms += milliseconds
	_last_usec = now_usec

func reset(stage: String) -> void:
	stage_name = stage
	_last_usec = 0
	_window.clear()
	_stage.clear()
	_window_ms = 0.0

func window_seconds() -> float:
	return _window_ms / 1000.0

func take_window() -> Dictionary:
	var result := _summarize(_window)
	_window.clear()
	_window_ms = 0.0
	return result

func stage_metrics() -> Dictionary:
	return _summarize(_stage)

func _summarize(samples: PackedFloat64Array) -> Dictionary:
	if samples.is_empty():
		return {"frames": 0, "seconds": 0.0}
	var sorted := samples.duplicate()
	sorted.sort()
	var total := 0.0
	var over50 := 0
	var over100 := 0
	for milliseconds in sorted:
		total += milliseconds
		if milliseconds > 50.0:
			over50 += 1
		if milliseconds > 100.0:
			over100 += 1
	var count := sorted.size()
	return {
		"frames": count, "seconds": total / 1000.0,
		"fps": count * 1000.0 / total, "mean_ms": total / count,
		"p50_ms": sorted[ceili(count * 0.50) - 1],
		"p95_ms": sorted[ceili(count * 0.95) - 1],
		"p99_ms": sorted[ceili(count * 0.99) - 1],
		"max_ms": sorted[-1], "over50": over50, "over100": over100,
	}
