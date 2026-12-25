extends Node

# A palette study of the exact sales-counter scene. G changes no game state.
var grey:=ShaderMaterial.new()
var trial

func _ready() -> void:
	if get_tree().has_meta("ruby_trial"):
		trial=get_tree().get_meta("ruby_trial")
		get_tree().remove_meta("ruby_trial")
	grey.shader=preload("res://shop/grey_room.gdshader")
	get_parent().ready.connect(choose_palette.bind(true),CONNECT_ONE_SHOT)

func choose_palette(enabled:bool) -> void:
	var paint:Material=grey if enabled else null
	var view:=get_parent() as Node2D
	for layer in [view,view.tray,view.resting_counter]:
		layer.material=paint
	get_window().title="宝石工坊 · 地下室灰色对照" if enabled else "宝石工坊 · 营业原色对照"

func _input(event:InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and event.keycode==KEY_T:
		var desk:=get_parent()
		if desk.material==grey and desk.picking() and not desk.cellar and desk.active_id==-2:
			get_viewport().set_input_as_handled()
			open_growth(desk)
		return
	if event is InputEventKey and event.pressed and not event.echo and event.keycode==KEY_G:
		choose_palette(get_parent().material!=grey)
		get_viewport().set_input_as_handled()

# Keep the current page, camera and archive intact below the test bench.
func open_growth(desk:Node) -> void:
	var layer:=CanvasLayer.new()
	layer.layer=10
	layer.process_mode=Node.PROCESS_MODE_ALWAYS
	var previous:=desk.process_mode
	var title:=get_window().title
	var test:Node=load("res://shop/ruby_growth.tscn").instantiate()
	if trial:test.trial=trial
	test.leave.connect(func():
		trial=test.trial
		get_viewport().set_input_as_handled()
		layer.queue_free()
		desk.process_mode=previous
		get_window().title=title
	,CONNECT_ONE_SHOT)
	desk.process_mode=Node.PROCESS_MODE_DISABLED
	add_child(layer)
	layer.add_child(test)
