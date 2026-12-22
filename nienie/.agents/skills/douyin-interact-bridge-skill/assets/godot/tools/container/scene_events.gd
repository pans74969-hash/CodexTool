extends Node
## Installed by godot-to-douyin. Scenes can connect to detail_page_ready in _ready().
signal detail_page_ready
var detail_received := false
var _detail_callback: JavaScriptObject
var _bridge: JavaScriptObject
var _defer_detail_ready := false

func defer_detail_ready() -> void:
	_defer_detail_ready = true

func report_detail_ready() -> void:
	if _bridge == null:
		return
	await RenderingServer.frame_post_draw
	_bridge.reportReady()

func _ready() -> void:
	if not OS.has_feature("web"):
		return
	_bridge = JavaScriptBridge.get_interface("__douyinGodotSceneEvents")
	if _bridge == null:
		return
	# An autoload enters the tree before the main scene. Wait for a real scene
	# and its rendered frame before reporting readiness or replaying early detail.
	while get_tree().current_scene == null:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	_detail_callback = JavaScriptBridge.create_callback(_on_detail)
	if _bridge.attach(_detail_callback, _defer_detail_ready) != true:
		_bridge.reportReady()

func _on_detail(_args: Array) -> void:
	detail_received = true
	detail_page_ready.emit()

func _exit_tree() -> void:
	if _bridge != null:
		_bridge.detach()
	_detail_callback = null
