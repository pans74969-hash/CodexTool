extends SceneTree
func _initialize():
 run.call_deferred()
func run():
 var g=load("res://workshop/christmas.tscn").instantiate()
 g.test_mode=true
 root.add_child(g)
 await process_frame
 g._host_event(["layout",.05,.12,.8,.71])
 var t=InputEventScreenTouch.new()
 t.pressed=true
 t.index=3
 t.position=g.to_global(Vector2(108,144))
 g._input(t)
 assert(g.pointer==3 and g.pressed_at.distance_to(Vector2(108,144))<.1)
 g._host_event(["state",false,"feed"])
 assert(g.suspended and g.pointer==-2)
 var piece=g.piece
 g._host_event(["state",true,"detail"])
 assert(not g.suspended and g.piece==piece)
 print("Touch, pause and page continuity OK")
 g.reset(5,true,true,true)
 var seen_split=false
 for j in 4:
  g.pointer_down(1,g.ruby.tip)
  g.pointer_up(1,g.ruby.tip)
  for i in 85:
   g.tick(.04)
   if g.ruby.splitting and g.ruby.revealed and not g.ruby.shell.opened:
    seen_split=true
    assert(g.get_node("Stone").visible and g.ruby.shell.crystal.visible)
   if g.stage==g.Stage.MINE: break
 assert(seen_split and g.ruby.shell.opened and g.get_node("Stone").visible)
 print("Gem visible through split and seating")
 quit()
