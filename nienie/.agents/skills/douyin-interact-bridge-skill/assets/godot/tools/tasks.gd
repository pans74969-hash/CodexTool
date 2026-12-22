extends SceneTree

const PLUGIN := "res://addons/ttsdk.editor/plugin.cfg"
const PREPARED_PRESET := "export_preset"
const DEFAULT_NAME := "tt-minigame"
const TEMPLATE_KEY := "douyin_optimize/export_template"
const SHARED_KEYS := ["export_filter", "export_files", "include_filter", "exclude_filter", "script_export_mode"]

func _initialize() -> void:
	call_deferred("_run")

# Private protocol: Python supplies validated arguments and owns process execution.
func _run() -> void:
	var args := OS.get_cmdline_user_args()
	var request: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(args[0]))
	var result: Dictionary
	match request.task:
		"register_scene_events": result = register_scene_events(request.project)
		"ensure_ttsdk": result = ensure_ttsdk(request.project)
		"init_export_resources": result = init_export_resources(request.project, request.options.config_path)
		"generate_preset": result = generate_preset(request.project, request.options)
		"fix_project_settings": result = fix_project_settings(request.project)
		"read_tt_preset": result = read_tt_preset(request.project, request.options)
		"generate_web_preset": result = generate_web_preset(request.project, request.options)
		"web_template": result = web_template(request.options)
		"enable_resource_optimizer": result = enable_resource_optimizer(request.project)
		"inspect_pack": result = inspect_pack(request.options)
		"scan_unused_resource": result = await scan_unused_resource(request.options)
		"config_export_resources": result = config_export_resources(request.project, request.options)
		"configure_tt_export": result = configure_tt_export(request.project, request.options)
		_: result = {"error": "Unknown internal task: " + str(request.task)}
	var response := FileAccess.open(args[1], FileAccess.WRITE)
	if response == null:
		printerr("Cannot write task result: " + error_string(FileAccess.get_open_error()))
		quit(1)
		return
	response.store_string(JSON.stringify(result))
	response.close()
	quit(1 if result.has("error") else 0)

func register_scene_events(project_path: String) -> Dictionary:
	var settings := ConfigFile.new()
	var path := project_path.path_join("project.godot")
	var err := settings.load(path)
	if err != OK:
		return {"error": error_string(err)}
	var script_path := "*res://addons/douyin_scene_events/scene_events.gd"
	var name_key := "DouyinSceneEvents"
	if settings.has_section_key("autoload", name_key):
		if settings.get_value("autoload", name_key) != script_path:
			return {"error": "Autoload name already in use: " + name_key}
		return {"changed": false}
	settings.set_value("autoload", name_key, script_path)
	err = settings.save(path)
	return {"changed": true} if err == OK else {"error": error_string(err)}

func ensure_ttsdk(project_path: String) -> Dictionary:
	var settings := ConfigFile.new()
	var path := project_path.path_join("project.godot")
	var err := settings.load(path)
	if err != OK:
		return {"error": "Cannot read project.godot: " + error_string(err)}
	var plugins: PackedStringArray = settings.get_value("editor_plugins", "enabled", PackedStringArray())
	if plugins.has(PLUGIN):
		return {"plugin_enabled": true, "changed": false}
	plugins.append(PLUGIN)
	settings.set_value("editor_plugins", "enabled", plugins)
	err = settings.save(path)
	return {"plugin_enabled": true, "changed": true} if err == OK else {"error": "Cannot enable SDK plugin: " + error_string(err)}

func fix_project_settings(project_path: String) -> Dictionary:
	var settings := ConfigFile.new()
	var path := project_path.path_join("project.godot")
	var err := settings.load(path)
	if err != OK:
		return {"error": "Cannot read project.godot: " + error_string(err)}
	var key := "textures/vram_compression/import_etc2_astc"
	if settings.get_value("rendering", key, false) == true:
		return {"changed": false}
	settings.set_value("rendering", key, true)
	err = settings.save(path)
	return {"changed": true} if err == OK else {"error": "Cannot save project settings: " + error_string(err)}

func generate_preset(project_path: String, options: Dictionary) -> Dictionary:
	var presets := ConfigFile.new()
	var err := OK
	if FileAccess.file_exists(project_path.path_join("export_presets.cfg")):
		err = presets.load(project_path.path_join("export_presets.cfg"))
		if err != OK:
			return {"error": "Cannot read export_presets.cfg: " + error_string(err)}
	var candidates: Array[String] = []
	var source := ""
	var max_index := -1
	for section in presets.get_sections():
		if not section.begins_with("preset.") or not section.trim_prefix("preset.").is_valid_int():
			continue
		max_index = maxi(max_index, int(section.trim_prefix("preset.")))
		var name: String = presets.get_value(section, "name", "")
		if presets.get_value(section, "platform", "") == "tt-minigame":
			if not options.has("preset") or name == options["preset"]:
				candidates.append(section)
		if options.has("fork_from_preset") and name == options["fork_from_preset"]:
			if not source.is_empty() or presets.get_value(section, "platform", "") != "Web":
				return {"error": "--fork-from-preset must uniquely identify a Web preset"}
			source = section
	if candidates.size() > 1:
		return {"error": "Multiple TT presets found; select one with --preset"}
	if options.has("fork_from_preset") and (source.is_empty() or not candidates.is_empty()):
		return {"error": "--fork-from-preset requires an existing Web preset and is only used when creating a TT preset"}
	var created := candidates.is_empty()
	var section := "preset.%d" % (max_index + 1) if created else candidates[0]
	var name: String = options.get("preset", DEFAULT_NAME) if created else presets.get_value(section, "name")
	if created:
		for existing in presets.get_sections():
			if presets.get_value(existing, "name", "") == name:
				return {"error": "Preset name is already in use: " + name}
		var values := {
			"name": name, "platform": "tt-minigame", "runnable": false,
			"advanced_options": true, "export_filter": "all_resources",
			"include_filter": "", "exclude_filter": "addons/ttsdk.editor/*", "script_export_mode": 2
		}
		for key in values:
			presets.set_value(section, key, values[key])
		if not source.is_empty():
			# Resource selection is preserved; platform-specific options come from TT SDK defaults.
			for key in SHARED_KEYS:
				if presets.has_section_key(source, key):
					presets.set_value(section, key, presets.get_value(source, key))
			var excluded: String = presets.get_value(section, "exclude_filter", "")
			presets.set_value(section, "exclude_filter", "addons/ttsdk.editor/*" if excluded.is_empty() else excluded + ",addons/ttsdk.editor/*")
	var platform_options := section + ".options"
	var template: String = options.get("template", presets.get_value(platform_options, TEMPLATE_KEY, ""))
	if template.is_empty():
		template = "web"
	if options.has("template"):
		presets.set_value(platform_options, TEMPLATE_KEY, template)
	var app_id: String = options.get("app_id", presets.get_value(platform_options, "douyin/app_id", ""))
	if app_id.is_empty():
		app_id = "testappId"
	presets.set_value(platform_options, "douyin/app_id", app_id)
	if created:
		presets.set_value(platform_options, "douyin/extensions_support", false)
	# Explicitly choosing a named template must not leave a prior custom-template override active.
	if options.has("template"):
		for mode in ["debug", "release"]:
			presets.set_value(platform_options, "douyin_custom_template/" + mode, "")
	err = presets.save(project_path.path_join("export_presets.cfg"))
	if err != OK:
		return {"error": "Cannot save export presets: " + error_string(err)}
	var settings := ConfigFile.new()
	err = settings.load(project_path.path_join("project.godot"))
	if err != OK:
		return {"error": "Cannot read project settings to bind prepared preset"}
	settings.set_value("godot_douyin", PREPARED_PRESET, name)
	err = settings.save(project_path.path_join("project.godot"))
	if err != OK:
		return {"error": "Cannot save prepared preset binding"}
	return {"preset": name, "created": created, "template": template, "app_id": app_id}

func select_tt_preset(project_path: String, options: Dictionary) -> Dictionary:
	options = options.duplicate()
	if not options.has("preset"):
		var settings := ConfigFile.new()
		if settings.load(project_path.path_join("project.godot")) == OK:
			var bound: String = settings.get_value("godot_douyin", PREPARED_PRESET, "")
			if not bound.is_empty():
				options.preset = bound
	var presets := ConfigFile.new()
	var err := presets.load(project_path.path_join("export_presets.cfg"))
	if err != OK:
		return {"error": "Cannot read export_presets.cfg; run prepare first"}
	var matches: Array[String] = []
	for section in presets.get_sections():
		if section.begins_with("preset.") and section.trim_prefix("preset.").is_valid_int():
			if presets.get_value(section, "platform", "") == "tt-minigame":
				if not options.has("preset") or presets.get_value(section, "name", "") == options.preset:
					matches.append(section)
	if matches.size() != 1:
		return {"error": "Select exactly one TT preset with --preset; run prepare if none exists"}
	return {"presets": presets, "section": matches[0]}

func read_tt_preset(project_path: String, options: Dictionary) -> Dictionary:
	var selected := select_tt_preset(project_path, options)
	if selected.has("error"):
		return selected
	var presets: ConfigFile = selected.presets
	var section: String = selected.section
	var template: String = presets.get_value(section + ".options", TEMPLATE_KEY, "")
	return {"preset": presets.get_value(section, "name"), "template": "web" if template.is_empty() else template,
		"settings_debug_id": presets.get_value(section + ".options", "douyin_debug/settings_debug_id", "") if presets.get_value(section, "advanced_options", false) else "",
		"custom_template": presets.get_value(section + ".options", "douyin_custom_template/" + options.mode, "")}

func generate_web_preset(project_path: String, options: Dictionary) -> Dictionary:
	var selected := select_tt_preset(project_path, options)
	if selected.has("error"):
		return selected
	var source: ConfigFile = selected.presets
	var section: String = selected.section
	var name: String = "TT Preview Web · " + str(source.get_value(section, "name"))
	var target := ""
	var max_index := -1
	for existing in source.get_sections():
		if existing.begins_with("preset.") and existing.trim_prefix("preset.").is_valid_int():
			max_index = maxi(max_index, int(existing.trim_prefix("preset.")))
			if source.get_value(existing, "name", "") == name:
				if not target.is_empty() or source.get_value(existing, "platform", "") != "Web":
					return {"error": "Preview preset name is ambiguous or belongs to another platform: " + name}
				target = existing
	if target.is_empty():
		target = "preset.%d" % (max_index + 1)
	# This name is managed by preview-web; rebuild it from TT on every invocation.
	for owned in [target, target + ".options"]:
		if source.has_section(owned):
			source.erase_section(owned)
	for key in source.get_section_keys(section):
		source.set_value(target, key, source.get_value(section, key))
	source.set_value(target, "name", name)
	source.set_value(target, "platform", "Web")
	source.set_value(target, "runnable", true)
	source.set_value(target, "export_path", options.output)
	var features: String = source.get_value(section, "custom_features", "")
	var feature_list := features.split(",", false)
	for feature in ["tt", "astc", "etc2"]:
		if not feature_list.has(feature):
			feature_list.append(feature)
	source.set_value(target, "custom_features", ",".join(feature_list))
	var mapped := {
		"variant/thread_support": false,
		"variant/extensions_support": source.get_value(section + ".options", "douyin/extensions_support", false),
		"vram_texture_compression/for_desktop": false,
		"vram_texture_compression/for_mobile": true,
		"html/canvas_resize_policy": source.get_value(section + ".options", "douyin/canvas_resize_policy", 0),
		"progressive_web_app/enabled": false,
		"custom_template/" + options.mode: options.template_path
	}
	for key in mapped:
		source.set_value(target + ".options", key, mapped[key])
	var err := source.save(project_path.path_join("export_presets.cfg"))
	return {"preset": name} if err == OK else {"error": "Cannot save internal Web preset: " + error_string(err)}

func web_template(options: Dictionary) -> Dictionary:
	var reader := ZIPReader.new()
	var err := reader.open(options.source)
	if err != OK:
		return {"error": "Cannot open template ZIP: " + error_string(err)}
	for required in ["godot.html", "godot.js"]:
		if not reader.file_exists(required):
			return {"error": "Web template is missing " + required}
	if reader.file_exists("godot.wasm"):
		return {"path": options.source}
	if not reader.file_exists("godot.wasm.br"):
		return {"error": "Template has neither godot.wasm nor godot.wasm.br"}
	var wasm := reader.read_file("godot.wasm.br").decompress_dynamic(-1, FileAccess.COMPRESSION_BROTLI)
	if wasm.size() < 4 or wasm.slice(0, 4) != PackedByteArray([0, 97, 115, 109]):
		return {"error": "Cannot decompress template WASM"}
	var writer := ZIPPacker.new()
	err = writer.open(options.output)
	if err != OK:
		return {"error": "Cannot write Web template ZIP: " + error_string(err)}
	for file in reader.get_files():
		if file.ends_with("/"):
			continue
		var name := "godot.wasm" if file == "godot.wasm.br" else file
		err = writer.start_file(name)
		if err == OK:
			err = writer.write_file(wasm if file == "godot.wasm.br" else reader.read_file(file))
		if err == OK:
			err = writer.close_file()
		if err != OK:
			writer.close()
			return {"error": "Cannot build Web template ZIP: " + error_string(err)}
	err = writer.close()
	return {"path": options.output} if err == OK else {"error": "Cannot finalize Web template ZIP"}

func configure_tt_export(project_path: String, options: Dictionary) -> Dictionary:
	var selected := select_tt_preset(project_path, options)
	if selected.has("error"):
		return selected
	var presets: ConfigFile = selected.presets
	var section: String = selected.section
	# The bundled SDK only reads custom template paths with advanced options enabled.
	presets.set_value(section, "advanced_options", true)
	presets.set_value(section, "export_path", options.output)
	presets.set_value(section + ".options", "douyin_custom_template/" + options.mode, options.template_path)
	var result := {"preset": presets.get_value(section, "name")}
	var extra_packages: Array[Dictionary] = []
	if options.has("detail_preset"):
		var feed_roots: PackedStringArray = presets.get_value(section, "export_files", PackedStringArray())
		if presets.get_value(section, "export_filter", "") not in ["scenes", "resources"] or feed_roots.is_empty():
			return {"error": "The TT Feed preset must select explicit scene or resource roots"}
		var detail := find_tt_subpackage_preset(presets, options.detail_preset)
		if detail.is_empty():
			return {"error": "--detail-preset must select one tt-minigame-subpackage preset"}
		var roots: PackedStringArray = presets.get_value(detail, "export_files", PackedStringArray())
		if presets.get_value(detail, "export_filter", "") not in ["scenes", "resources"] or roots.is_empty():
			return {"error": "The TT detail preset must select explicit scene or resource roots"}
		var settings := ConfigFile.new()
		if settings.load(project_path.path_join("project.godot")) != OK:
			return {"error": "Cannot read the Feed startup scene from project.godot"}
		presets.set_value(detail + ".options", "douyin/project_config_file", options.output)
		result.detail = {
			"name": presets.get_value(detail + ".options", "douyin/subpackage_name", ""),
			"roots": roots, "feed_scene": settings.get_value("application", "run/main_scene", "")
		}
	for preset_name in options.get("extra_presets", []):
		var extra := find_tt_subpackage_preset(presets, preset_name)
		if extra.is_empty():
			return {"error": "--extra-preset must select one tt-minigame-subpackage preset: " + preset_name}
		presets.set_value(extra + ".options", "douyin/project_config_file", options.output)
		extra_packages.append({
			"preset": preset_name,
			"name": presets.get_value(extra + ".options", "douyin/subpackage_name", "")
		})
	result.extra_packages = extra_packages
	var err := presets.save(project_path.path_join("export_presets.cfg"))
	return result if err == OK else {"error": "Cannot save TT export preset: " + error_string(err)}

func find_tt_subpackage_preset(presets: ConfigFile, name: String) -> String:
	var matches: Array[String] = []
	for section in presets.get_sections():
		if presets.get_value(section, "name", "") == name:
			matches.append(section)
	if matches.size() != 1 or presets.get_value(matches[0], "platform", "") != "tt-minigame-subpackage":
		return ""
	return matches[0]

func enable_resource_optimizer(project_path: String) -> Dictionary:
	var config := ConfigFile.new()
	var path := project_path.path_join("project.godot")
	var err := config.load(path)
	if err != OK:
		return {"error": "Cannot read project.godot: " + error_string(err)}
	var plugin := "res://addons/resource_optimizer/plugin.cfg"
	var enabled: PackedStringArray = config.get_value("editor_plugins", "enabled", PackedStringArray())
	if enabled.has(plugin):
		return {"plugin_enabled": true, "changed": false}
	enabled.append(plugin)
	config.set_value("editor_plugins", "enabled", enabled)
	err = config.save(path)
	return {"plugin_enabled": true, "changed": true} if err == OK else {"error": error_string(err)}

func pack_paths(directory: String) -> PackedStringArray:
	var paths := PackedStringArray()
	var dir := DirAccess.open(directory)
	if dir == null:
		return paths
	dir.include_hidden = true
	for child in dir.get_directories():
		paths.append_array(pack_paths(directory.path_join(child)))
	for child in dir.get_files():
		paths.append(directory.path_join(child))
	return paths

# Ask native loaders which types they accept. Shared extensions (.res/.tres)
# remain unresolved; never invent categories or load scripts to identify them.
func native_extension_types() -> Dictionary:
	var candidates := {}
	for type in ClassDB.get_class_list():
		if not ClassDB.is_parent_class(type, "Resource"):
			continue
		for extension in ResourceLoader.get_recognized_extensions_for_type(type):
			if not candidates.has(extension):
				candidates[extension] = []
			candidates[extension].append(type)
	var result := {}
	for extension in candidates:
		for type in candidates[extension]:
			var specific := true
			for other in candidates[extension]:
				if type != other and not ClassDB.is_parent_class(type, other):
					specific = false
					break
			if specific:
				result[extension] = type
				break
	return result

func inspect_pack(options: Dictionary) -> Dictionary:
	var pack := FileAccess.open(options.pack, FileAccess.READ)
	if pack == null:
		return {"error": "Cannot open pack: " + str(options.pack)}
	var pack_bytes := pack.get_length()
	pack.close()
	# The helper project contains no user files. Remove its sole file before mounting
	# so DirAccess cannot mix host files into the pack listing.
	DirAccess.remove_absolute(ProjectSettings.globalize_path("res://project.godot"))
	# Mount only: never load or instantiate resources from the inspected pack.
	if not ProjectSettings.load_resource_pack(options.pack):
		return {"error": "Cannot mount pack (encrypted or externally compressed packs are unsupported)"}
	var paths := pack_paths("res://")
	var metadata := {}
	for path in paths:
		if path.ends_with(".import") or path.ends_with(".remap"):
			var config := ConfigFile.new()
			if config.load(path) == OK and config.has_section("remap"):
				for key in config.get_section_keys("remap"):
					if key == "path" or key.begins_with("path."):
						metadata[config.get_value("remap", key)] = {"type": (config.get_value("remap", "type") if config.has_section_key("remap", "type") else null), "source_path": path.trim_suffix(".import").trim_suffix(".remap")}
	var extension_types := native_extension_types()
	var entries: Array = []
	var total := 0
	for path in paths:
		var file := FileAccess.open(path, FileAccess.READ)
		if file == null:
			return {"error": "Cannot read entry: " + path}
		var size := file.get_length()
		if options.has("extract_dir"):
			var relative := path.trim_prefix("res://")
			for part in relative.split("/"):
				if part.is_empty() or part in [".", ".."] or part.contains("\\") or part.contains(":"):
					return {"error": "Invalid pack path: " + path}
			var target: String = options.extract_dir.path_join(relative)
			var err := DirAccess.make_dir_recursive_absolute(target.get_base_dir())
			if err != OK or FileAccess.file_exists(target):
				return {"error": "Cannot create unique output path: " + relative}
			var dest := FileAccess.open(target, FileAccess.WRITE)
			if dest == null:
				return {"error": "Cannot open extraction target: " + target}
			var remaining := size
			while remaining > 0:
				var count := mini(remaining, 1024 * 1024)
				var chunk := file.get_buffer(count)
				if chunk.size() != count or not dest.store_buffer(chunk):
					return {"error": "Cannot extract complete entry: " + path}
				remaining -= count
			dest.close()
		file.close()
		var info: Dictionary = metadata.get(path, {})
		entries.append({"path": path, "source_path": info.get("source_path"), "type": info.get("type") if info.get("type") != null else extension_types.get(path.get_extension()), "bytes": size})
		total += size
	var groups := {}
	for entry in entries:
		var key: String = entry.type if entry.type != null else ""
		if not groups.has(key):
			groups[key] = {"type": entry.type, "count": 0, "bytes": 0, "entries": []}
		groups[key].count += 1
		groups[key].bytes += entry.bytes
		groups[key].entries.append(entry)
	var types: Array = groups.values()
	for group in types:
		group.percent = 100.0 * group.bytes / total if total > 0 else 0.0
		group.entries.sort_custom(func(a, b): return a.bytes > b.bytes if a.bytes != b.bytes else a.path < b.path)
	types.sort_custom(func(a, b): return a.bytes > b.bytes if a.bytes != b.bytes else str(a.type) < str(b.type))
	return {"pack": options.pack, "pack_bytes": pack_bytes, "entry_bytes": total, "count": entries.size(), "types": types}

#region Resource dependency report and export selection
func dependency_path(value: String) -> String:
	var parts := value.split("::")
	var path := parts[0]
	if path.begins_with("uid://"):
		var id := ResourceUID.text_to_id(path)
		if ResourceUID.has_id(id):
			return ResourceUID.get_id_path(id)
		if parts.size() == 3:
			return parts[2]
	return path

func collect_editor_resources(directory: EditorFileSystemDirectory, resources: Dictionary) -> void:
	for index in directory.get_file_count():
		var type := directory.get_file_type(index)
		if not type.is_empty():
			var path := directory.get_file_path(index)
			resources[path] = {"type": type, "dependencies": []}
	for index in directory.get_subdir_count():
		collect_editor_resources(directory.get_subdir(index), resources)

func matches_resource_rules(path: String, patterns: Array) -> bool:
	for pattern in patterns:
		if path.matchn(dependency_path(pattern)) or path.trim_prefix("res://").matchn(dependency_path(pattern)):
			return true
	return false

func collect_rule_files(directory: String, patterns: Array, resources: Dictionary) -> void:
	for child in DirAccess.get_directories_at(directory):
		var path := directory.path_join(child)
		if not child.begins_with(".") and not FileAccess.file_exists(path.path_join(".gdignore")):
			collect_rule_files(path, patterns, resources)
	for child in DirAccess.get_files_at(directory):
		var path := directory.path_join(child)
		if not child.begins_with(".") and not child.ends_with(".import") and not child.ends_with(".uid") and matches_resource_rules(path, patterns) and not resources.has(path):
			resources[path] = {"type": null, "dependencies": []}

func init_export_resources(project_path: String, path: String) -> Dictionary:
	if FileAccess.file_exists(path):
		return {"config": path, "created": false}
	var settings := ConfigFile.new()
	var err := settings.load(project_path.path_join("project.godot"))
	if err != OK:
		return {"error": "Cannot read project settings: " + error_string(err)}
	var keep: Array[String] = []
	var main: String = settings.get_value("application", "run/main_scene", "")
	if not main.is_empty():
		keep.append(main)
	if settings.has_section("autoload"):
		for key in settings.get_section_keys("autoload"):
			var autoload := str(settings.get_value("autoload", key)).trim_prefix("*")
			if not keep.has(autoload):
				keep.append(autoload)
	# Godot adds these project resources even when no scene references them.
	for key in ["config/icon", "boot_splash/image"]:
		var required: String = settings.get_value("application", key, "")
		if not required.is_empty() and not keep.has(required):
			keep.append(required)
	for key in ["theme/custom", "theme/custom_font"]:
		var required: String = settings.get_value("gui", key, "")
		if not required.is_empty() and not keep.has(required):
			keep.append(required)
	keep.append_array(["res://addons/ttsdk/*", "*.gd"])
	var exclude: Array[String] = ["res://addons/ttsdk.editor/*", "res://addons/resource_optimizer/*", "res://resource_optimization.json"]
	if path.begins_with(project_path.trim_suffix("/") + "/"):
		exclude.append("res://" + path.trim_prefix(project_path.trim_suffix("/") + "/"))
	var initial := {"mode": "simple", "rules": [
		{"name": "default", "keep": keep, "exclude": exclude},
		{"name": "custom", "keep": [], "exclude": []}]}
	err = DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	if err != OK:
		return {"error": "Cannot create config directory: " + error_string(err)}
	var output := FileAccess.open(path, FileAccess.WRITE)
	if output == null:
		return {"error": "Cannot create resource configuration: " + path}
	output.store_string(JSON.stringify(initial, "  ", false))
	output.close()
	return {"config": path, "created": true}

func load_export_resource_rules(options: Dictionary) -> Dictionary:
	var path: String = options.config_path
	var created := false
	if not FileAccess.file_exists(path):
		if not options.initialize:
			return {"error": "Resource configuration not found; run prepare first: " + path}
		var initialized := init_export_resources(ProjectSettings.globalize_path("res://").trim_suffix("/"), path)
		if initialized.has("error"):
			return initialized
		created = initialized.created
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(path)) != OK or not json.data is Dictionary:
		return {"error": "Expected {mode, rules: [...]} in " + path}
	if json.data.get("mode") not in ["simple", "aggressive"] or not json.data.get("rules") is Array:
		return {"error": "Expected mode simple/aggressive and rules array in " + path}
	for key in json.data:
		if key not in ["mode", "rules"]:
			return {"error": "Unknown resource configuration field: " + str(key)}
	var rules := {}
	for index in json.data.rules.size():
		var rule = json.data.rules[index]
		if not rule is Dictionary:
			return {"error": "Rule must be an object at index " + str(index)}
		var name = rule.get("name", str(index))
		if not name is String or name.is_empty() or rules.has(name):
			return {"error": "Rule names must be unique nonempty strings"}
		for key in rule:
			if key == "name":
				continue
			if key not in ["keep", "exclude"] or not rule[key] is Array:
				return {"error": "Rule accepts name and keep/exclude arrays: " + name}
			for pattern in rule[key]:
				if not pattern is String or pattern.is_empty() or pattern.contains(","):
					return {"error": "Rule patterns must be nonempty strings without commas: " + name}
		rules[name] = rule
	return {"rules": rules, "mode": json.data.mode, "created": created}

func scan_unused_resource(options: Dictionary) -> Dictionary:
	var fs := EditorInterface.get_resource_filesystem()
	await fs.filesystem_changed
	await process_frame
	while fs.is_scanning():
		await process_frame
	var resources := {}
	collect_editor_resources(fs.get_filesystem(), resources)
	var loaded := load_export_resource_rules(options)
	if loaded.has("error"):
		return loaded
	var rules: Dictionary = loaded.rules
	var file_patterns: Array = []
	for rule in rules.values():
		if loaded.mode == "aggressive":
			file_patterns.append_array(rule.get("keep", []))
		file_patterns.append_array(rule.get("exclude", []))
	collect_rule_files("res://", file_patterns, resources)
	# Include the config created after the initial native filesystem scan.
	var local_config := ProjectSettings.localize_path(options.config_path)
	if local_config.begins_with("res://") and not resources.has(local_config):
		resources[local_config] = {"type": "JSON", "dependencies": []}
	var paths: Array = resources.keys()
	paths.sort()
	var ordered := {}
	var inventory: Array[String] = []
	for path in paths:
		var dependencies: Array[String] = []
		if loaded.mode == "aggressive" and resources[path].type != null and resources[path].type not in ["TextFile", "OtherFile"]:
			for dependency in ResourceLoader.get_dependencies(path):
				var resolved := dependency_path(dependency)
				if not dependencies.has(resolved):
					dependencies.append(resolved)
		dependencies.sort()
		resources[path].dependencies = dependencies
		ordered[path] = resources[path]
		# Ordinary text files are not native all_resources exports, but rules
		# can explicitly select them and later generate include_filter entries.
		if resources[path].type != "TextFile" or matches_resource_rules(path, file_patterns):
			inventory.append(path)
	if loaded.mode == "simple":
		var excluded: Array[String] = []
		var retained := {}
		for path in inventory:
			var omit := false
			for rule in rules.values():
				if matches_resource_rules(path, rule.get("exclude", [])):
					omit = true
			if omit:
				excluded.append(path)
			else:
				retained[path] = {"reason": "all_resources"}
		return {"project": ProjectSettings.globalize_path("res://").trim_suffix("/"),
			"mode": "simple", "config": options.config_path, "config_created": loaded.created,
			"rules": rules.values(), "inventory": inventory, "resources": ordered,
			"used": retained, "excluded": excluded, "unused": [], "exclude_conflicts": [],
			"summary": {"total": inventory.size(), "used": retained.size(), "excluded": excluded.size(), "unused": 0},
			"limitations": ["Simple mode ignores keep, applies exclude directly, and does not check dependencies. Validate the exported game."]}
	var used := {}
	var exclusion_rules := {}
	var rule_results := {}
	var unresolved := {}
	for name in rules:
		var rule: Dictionary = rules[name]
		var kept: Array[String] = []
		var matched_exclude: Array[String] = []
		for path in inventory:
			if matches_resource_rules(path, rule.get("exclude", [])):
				matched_exclude.append(path)
				if not exclusion_rules.has(path):
					exclusion_rules[path] = []
				exclusion_rules[path].append(name)
			elif matches_resource_rules(path, rule.get("keep", [])):
				kept.append(path)
		var reasons := {}
		for path in kept:
			reasons[path] = {"reason": "keep"}
		var pending: Array = kept.duplicate()
		var cursor := 0
		while cursor < pending.size():
			var path: String = pending[cursor]
			cursor += 1
			if not resources.has(path):
				unresolved[path] = true
				continue
			for dependency in resources[path].dependencies:
				if not reasons.has(dependency):
					reasons[dependency] = {"reason": "dependency", "via": path}
					pending.append(dependency)
		for path in inventory:
			if reasons.has(path):
				if not used.has(path):
					used[path] = {"rules": [], "reasons": {}}
				used[path].rules.append(name)
				used[path].reasons[name] = reasons[path]
		rule_results[name] = {"roots": kept, "exclude_matches": matched_exclude, "dependencies": reasons}
	var excluded: Array[String] = []
	var unused: Array[String] = []
	var conflicts: Array = []
	for path in inventory:
		if used.has(path):
			if exclusion_rules.has(path):
				var chains: Array = []
				for name in used[path].rules:
					var chain: Array[String] = [path]
					var current: String = path
					var reasons: Dictionary = rule_results[name].dependencies
					while reasons[current].has("via"):
						current = reasons[current].via
						chain.push_front(current)
					chains.append({"rule": name, "paths": chain})
				conflicts.append({"path": path, "excluded_by": exclusion_rules[path], "keep_chains": chains})
		elif exclusion_rules.has(path):
			excluded.append(path)
		else:
			unused.append(path)
	# Keep one full dependency graph; per-rule reasons only describe retention.
	for result in rule_results.values():
		result.erase("dependencies")
	return {"project": ProjectSettings.globalize_path("res://").trim_suffix("/"),
		"godot_version": Engine.get_version_info().string,
		"config": options.config_path, "config_created": loaded.created, "mode": "aggressive", "rules": rules.values(),
		"summary": {"total": inventory.size(), "used": used.size(), "excluded": excluded.size(), "unused": unused.size()},
		"inventory": inventory, "used": used, "excluded": excluded, "unused": unused,
		"rule_results": rule_results, "exclude_conflicts": conflicts, "resources": ordered,
		"unresolved_dependencies": unresolved.keys(),
		"limitations": ["Native dependencies only. Keeping GDScript does not identify its preload resources in Godot 4.5; add keep rules for those resources after review."]}

func config_export_resources(project_path: String, options: Dictionary) -> Dictionary:
	var selected := select_tt_preset(project_path, {})
	if selected.has("error"):
		return selected
	var presets: ConfigFile = selected.presets
	var section: String = selected.section
	if options.mode == "simple":
		# The caller passes the configured patterns directly, not dependency-derived omissions.
		options.included = str(presets.get_value(section, "include_filter", "")).split(",", false)
	var excluded: Array[String] = []
	for path in options.excluded:
		excluded.append(str(path).trim_prefix("res://"))
	var included: Array[String] = []
	for path in options.included:
		included.append(str(path).trim_prefix("res://"))
	# The persistent rules own resource selection. Do not merge stale manual
	# filters, which could silently override newly kept resources.
	var selection: String = presets.get_value(section, "export_filter", "all_resources")
	if selection not in ["scenes", "resources"]:
		selection = "all_resources"
		presets.set_value(section, "export_filter", selection)
		for key in ["export_files", "customized_files"]:
			if presets.has_section_key(section, key):
				presets.erase_section_key(section, key)
	presets.set_value(section, "include_filter", ",".join(included))
	presets.set_value(section, "exclude_filter", ",".join(excluded))
	var err := presets.save(project_path.path_join("export_presets.cfg"))
	return {"preset": presets.get_value(section, "name"), "export_filter": selection,
		"include_filter": ",".join(included), "exclude_filter": ",".join(excluded)} if err == OK else {"error": error_string(err)}
#endregion
