@tool
extends EditorPlugin

const CONFIG := "res://resource_optimization.json"
const REPORT := "res://.godot/resource-optimizer/report.json"
var _rules: Array = []
var _digest := ""
var _valid := false
var _importing := false
var _busy := false
var _elapsed := 0.0
var _pending := PackedStringArray()
var _fs: EditorFileSystem
func _enter_tree() -> void:
	_fs = EditorInterface.get_resource_filesystem()
	_fs.resources_reimporting.connect(_before_import)
	_fs.resources_reimported.connect(_after_import)
	_fs.filesystem_changed.connect(_filesystem_changed)
	_load_config()
	# Apply existing settings before the initial filesystem scan, including --editor --import.
	_sync(false)
	set_process(true)

func _exit_tree() -> void:
	_fs.resources_reimporting.disconnect(_before_import)
	_fs.resources_reimported.disconnect(_after_import)
	_fs.filesystem_changed.disconnect(_filesystem_changed)

func _process(delta: float) -> void:
	_elapsed += delta
	if _elapsed < 0.5 or _busy or _importing or _fs.is_scanning():
		return
	_elapsed = 0.0
	if not _pending.is_empty():
		var paths := _pending
		_pending = PackedStringArray()
		_fs.reimport_files(paths)
	var digest := FileAccess.get_sha256(CONFIG) if FileAccess.file_exists(CONFIG) else "missing"
	digest += FileAccess.get_sha256(get_script().resource_path)
	if digest != _digest:
		_load_config()
		_sync(true)

func _filesystem_changed() -> void:
	if not _busy and not _importing and not _fs.is_scanning():
		_load_config()
		_sync(true)

func _before_import(paths: PackedStringArray) -> void:
	_importing = true
	_load_config()
	if _valid:
		_apply(paths)

func _after_import(paths: PackedStringArray) -> void:
	for path in paths:
		var index := _pending.find(path)
		if index >= 0:
			_pending.remove_at(index)
	_importing = false

func _fail(message: String) -> void:
	_valid = false
	push_error("Resource optimizer: " + message)
	_write_report({"error": message})

func _load_config() -> void:
	_digest = (FileAccess.get_sha256(CONFIG) if FileAccess.file_exists(CONFIG) else "missing") + FileAccess.get_sha256(get_script().resource_path)
	_rules = []
	_valid = false
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(CONFIG)) != OK or not json.data is Dictionary:
		_fail("Expected a JSON object in " + CONFIG)
		return
	for importer in json.data:
		if importer != "texture":
			_fail("Unsupported importer: " + str(importer))
			return
		var group = json.data[importer]
		if not group is Dictionary or not group.get("presets") is Dictionary or not group.get("rules") is Array:
			_fail("Importer requires presets and rules: " + importer)
			return
		for name in group.presets:
			var preset = group.presets[name]
			if not preset is Dictionary or not preset.get("options") is Dictionary or not preset.get("usage", "") is String:
				_fail("Preset requires options and optional usage: " + str(name))
				return
			for key in preset:
				if key not in ["usage", "options"]:
					_fail("Unknown preset field: " + str(key))
					return
		for rule in group.rules:
			if not rule is Dictionary or not rule.get("preset") is String or not group.presets.has(rule.preset):
				_fail("Rule references an unknown preset")
				return
			for key in rule:
				if key not in ["match", "exclude", "preset"]:
					_fail("Unknown rule field: " + str(key))
					return
			var compiled := {"preset": rule.preset, "options": group.presets[rule.preset].options}
			for key in ["match", "exclude"]:
				var patterns = rule.get(key, [] if key == "exclude" else null)
				if not patterns is Array or (key == "match" and patterns.is_empty()):
					_fail(key + " must be an array; match must not be empty")
					return
				compiled[key] = []
				for pattern in patterns:
					if not pattern is String or pattern.is_empty():
						_fail("Expected nonempty " + key + " pattern in " + rule.preset)
						return
					compiled[key].append(pattern)
			_rules.append(compiled)
	_valid = true

func _paths(directory: String) -> PackedStringArray:
	var paths := PackedStringArray()
	for child in DirAccess.get_directories_at(directory):
		var path := directory.path_join(child)
		if child.begins_with(".") or FileAccess.file_exists(path.path_join(".gdignore")):
			continue
		paths.append_array(_paths(path))
	for child in DirAccess.get_files_at(directory):
		if child.ends_with(".import"):
			paths.append(directory.path_join(child.trim_suffix(".import")))
	return paths

func _matches(patterns: Array, path: String) -> bool:
	for pattern in patterns:
		if path.matchn(pattern) or path.trim_prefix("res://").matchn(pattern):
			return true
	return false

func _apply(paths: PackedStringArray) -> PackedStringArray:
	var pending: Array = []
	for path in paths:
		var rule := {}
		for candidate in _rules:
			if _matches(candidate.match, path) and not _matches(candidate.exclude, path):
				rule = candidate
				break
		if rule.is_empty():
			continue
		var config := ConfigFile.new()
		var existing := config.load(path + ".import") == OK
		if existing:
			if config.get_value("remap", "importer", "") != "texture":
				continue
		else:
			if not path.get_extension().to_lower() in ResourceLoader.get_recognized_extensions_for_type("Texture2D"):
				continue
			config.set_value("remap", "importer", "texture")
		var changes := {}
		for key in rule.options:
			if existing and not config.has_section_key("params", key):
				_fail("Unknown import option %s in %s" % [key, path])
				return PackedStringArray()
			var value = rule.options[key]
			var previous = config.get_value("params", key) if config.has_section_key("params", key) else null
			# JSON numbers are floats; preserve native integer option types when known.
			if typeof(previous) == TYPE_INT and typeof(value) == TYPE_FLOAT:
				if value != floor(value):
					_fail("Expected integer option: " + key)
					return PackedStringArray()
				value = int(value)
			if previous != null and typeof(previous) != typeof(value):
				_fail("Wrong value type for option: " + key)
				return PackedStringArray()
			if previous != value:
				changes[key] = {"before": previous, "after": value}
				config.set_value("params", key, value)
		if not changes.is_empty():
			pending.append({"path": path, "config": config, "changes": changes, "preset": rule.preset})
	var changed := PackedStringArray()
	var entries: Array = []
	for item in pending:
		if item.config.save(item.path + ".import") != OK:
			_fail("Cannot save import options: " + item.path)
			return changed
		changed.append(item.path)
		entries.append({"path": item.path, "preset": item.preset, "changes": item.changes})
	if not entries.is_empty():
		_write_report({"changed": entries})
		print("Resource optimizer: updated %d import settings" % entries.size())
	return changed

func _sync(reimport: bool) -> void:
	if not _valid or _busy or _importing:
		return
	_busy = true
	var changed := _apply(_paths("res://"))
	if not changed.is_empty():
		if reimport:
			_fs.reimport_files(changed)
		else:
			_pending.append_array(changed)
	_busy = false

func _write_report(report: Dictionary) -> void:
	DirAccess.make_dir_recursive_absolute(REPORT.get_base_dir())
	var file := FileAccess.open(REPORT, FileAccess.WRITE)
	if file != null:
		file.store_string(JSON.stringify(report, "  "))
