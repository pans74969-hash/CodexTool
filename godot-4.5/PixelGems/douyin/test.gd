extends SceneTree
func _initialize():
 run.call_deferred()
func rub_count(h,pressure:float,polish:bool) -> int:
 var pulses=[]
 var record=func(strength): pulses.append(strength)
 h.set_hidden(false)
 h.pulse.connect(record)
 for i in 120:
  h.advance(1./60.)
  h.rub(pressure,polish,1./60.,true)
 var count=pulses.size()
 for i in 40:
  h.advance(1./60.)
  h.rub(pressure,polish,1./60.,false)
 assert(pulses.size()==count)
 h.pulse.disconnect(record)
 return count
func run():
 var g=load("res://workshop/christmas.tscn").instantiate()
 g.test_mode=true
 root.add_child(g)
 # The test advances the workshop explicitly, including across scene changes.
 g.set_process(false)
 var weak=rub_count(g.haptics,.1,false)
 var strong=rub_count(g.haptics,.9,false)
 var polish=rub_count(g.haptics,.9,true)
 assert(weak>0 and weak<strong and polish>1 and polish<strong and strong<=30)
 print("Pulses over 2s: small=",weak," large=",strong," polish=",polish)
 var impacts=[]
 g.haptics.pulse.connect(func(strength): impacts.append(strength))
 var key_v=g.vibration_rect().get_center()
 g.pointer_down(1,key_v)
 g.pointer_up(1,key_v)
 assert(not g.haptics.enabled and g.stage==g.Stage.MINE)
 g.haptics.feedback(g.sound.Feedback.BLOW)
 g.haptics.rub(.9,true,.03,true)
 g.haptics.rub(.9,false,.03,true)
 assert(impacts.is_empty())
 g.pointer_down(1,key_v)
 g.pointer_up(1,key_v)
 assert(g.haptics.enabled and g.stage==g.Stage.MINE)
 var limiter=AudioServer.get_bus_effect(0,AudioServer.get_bus_effect_count(0)-1)
 assert(limiter is AudioEffectHardLimiter and is_zero_approx(limiter.pre_gain_db))
 for player in [g.sound]+g.sound.get_children():
  assert(player.playback_type==AudioServer.PLAYBACK_TYPE_STREAM)
 assert(is_equal_approx(limiter.ceiling_db,g.sound.CEILING_DB) and limiter.ceiling_db<=-3.)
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
 g.haptics.feedback(g.sound.Feedback.BLOW)
 g.haptics.rub(1.,false,.05)
 assert(impacts.is_empty())
 var piece=g.piece
 g._host_event(["state",true,"detail"])
 assert(not g.suspended and g.piece==piece)
 print("Touch, pause and page continuity OK")
 g._host_event(["state",true,"feed"])
 g._host_event(["layout",.05,.12,.8,.71])
 var entry=g.entry_hit.get_center()
 for ch in "全屏游玩":
  assert(g.ui.art.font.has_char(ch.unicode_at(0)))
 assert(g.in_feed and g.entry_hit.position.y>=288.+g.tray.extra)
 g.pointer_down(2,entry)
 assert(g.pointer==-2 and g.entry_pointer==2)
 g.pointer_move(2,Vector2(108,124))
 assert(not g.entry_pressed)
 g.pointer_up(2,entry)
 g._host_event(["state",true,"detail"])
 g._host_event(["layout",.05,.12,.8,.71])
 assert(not g.in_feed and g.piece==piece)
 print("Feed entry isolated from board and detail OK")
 g.reset(5,true,true,true)
 assert(g.pixels.size==Vector2i(172,168) and g.pixels.render_target_update_mode==SubViewport.UPDATE_DISABLED)
 assert(g.get_node("Stone").texture==g.pixels.get_texture())
 assert(g.page.icons.is_empty())
 assert(g.station.discs.is_empty() and g.tray.gems.is_empty())
 if DisplayServer.get_name()=="headless":
  # The dummy display does not emit frame_post_draw. Exercise the same callback.
  assert(not g.sound.music.stream)
  g._first_draw()
 elif not g.first_drawn:
  await RenderingServer.frame_post_draw
 g.prepare_next()
 assert(g.sound.music.stream and g.sound.music.stream.loop)
 var seen_split=false
 for j in 4:
  g.pointer_down(1,g.ruby.tip)
  g.pointer_up(1,g.ruby.tip)
  for i in 85:
   g.tick(.04)
   if g.ruby.splitting and g.ruby.revealed and not g.ruby.shell.opened:
    seen_split=true
    assert(g.get_node("Stone").visible and g.ruby.shell.crystal.visible)
    assert(g.pixels.render_target_update_mode==SubViewport.UPDATE_ONCE)
   if g.stage==g.Stage.MINE: break
 assert(seen_split and g.ruby.shell.opened and g.get_node("Stone").visible)
 assert(impacts.has(1.) and impacts.size()>=5)
 impacts.clear()
 for i in 10: g.prepare_next()
 if g.sound.silent: assert(not g.sound.music.playing)
 assert(g.sound.sounds.size()==g.WARM_CUES.size() and g.sound.sounds[g.sound.Cue.POLISH].loop)
 assert(g.station.discs.size()==2 and g.station.discs[0].get_size()==Vector2(161,179))
 assert(not g.sound.phrase.stream)
 print("Gem visible through split and seating")
 for j in 4:
  var grip=g.ruby.pry.grip_point()
  g.pointer_down(1,grip)
  g.pointer_up(1,grip)
  for i in 100:
   g.tick(.04)
   if g.stage==g.Stage.MINE or g.stage==g.Stage.AIM: break
 assert(g.stage==g.Stage.AIM and g.grind_speed==2 and not g.speed_hint_visible())
 assert(impacts.has(.68) and impacts.size()>=4)
 g.cursor=g.TARGETS[0]
 g.pointer_down(1,Vector2(108,268))
 g.pointer_up(1,Vector2(108,268))
 assert(g.stage==g.Stage.CUT)
 for i in 33:
  g.tick(1./30.)
  if g.age<.65 or g.grinder.sequential==1: assert(not g.speed_hint_visible())
 assert(g.speed_hint_visible() and g.grinder.sequential>=2 and g.grind_speed==2)
 if not OS.get_cmdline_user_args().is_empty():
  await RenderingServer.frame_post_draw
  root.get_texture().get_image().save_png(OS.get_cmdline_user_args()[0])
 var depth=g.grinder.height
 var face=g.grinder.face
 var key=g.Station.SPEED_HIT.get_center()
 g.pointer_down(1,key)
 g.pointer_up(1,key)
 assert(g.grind_speed==3 and not g.speed_hint_visible() and g.hits.size()==1)
 assert(g.grinder.face==face and g.grinder.height==depth)
 for i in 180:
  g.tick(1./30.)
  assert(not g.speed_hint_visible())
  if g.stage!=g.Stage.CUT: break
 assert(g.stage==g.Stage.AIM and g.step==1)
 print("2x prompt and uninterrupted 3x switch OK")
 check_case_path(g.tray)
 check_unlock(g)
 quit()

func check_unlock(g):
 g.tray.archive.add(g)
 g.stage=g.Stage.CHOOSE
 for extra in [0,32,64]:
  g.tray.mode=g.Tray.Mode.BOX
  g.tray.fit_height(288.+2.*extra)
  g.tray.resume_floor()
  g.unlock_pending=true
  g.tick(.01)
  assert(g.infinite_visible() and g.unlock_age==0.)
  var origin=g.Station.ORE_SWITCH.get_center()-Vector2(0,extra)
  var pivot=origin.floor()
  for frame in 101:
   assert(g.infinite_rect().get_center()==origin)
   assert(g.speed_rect().get_center()==origin+Vector2(39,0))
   assert(g.vibration_rect().get_center()==origin+Vector2(78,0))
   var transform=g.Station.unlock_transform(pivot,g.unlock_age)
   assert((transform*pivot).distance_to(pivot)<.001)
   if frame>=48: assert(transform.is_equal_approx(Transform2D.IDENTITY))
   if frame==18 or frame==76:
    g.pointer_down(1,origin)
    g.pointer_up(1,origin)
    assert(g.unlimited==(frame==18) and g.tray.picked<0)
   g.tick(.01)
 print("Infinity unlock pivot, adjacent controls and touch at 3 heights OK")

func check_case_path(tray):
 var box=tray.jewel_case
 for extra in [0,32,64]:
  tray.mode=tray.Mode.BOX
  tray.fit_height(288.+2.*extra)
  tray.resume_floor()
  tray.moving=0
  for picker in [true,false]:
   if not picker: tray.clear_rocks()
   var target=tray.Case.ICON-Vector2(0,extra if picker else 0)
   for action in [tray.Mode.STORE,tray.Mode.OPEN,tray.Mode.CLOSE]:
    if not picker and action==tray.Mode.STORE: continue
    tray.mode=action
    tray.elapsed=tray.TUCK+.369 if action==tray.Mode.STORE else (.041 if action==tray.Mode.OPEN else tray.CASE_TIME-.041)
    tray.update_case()
    assert(not box.stowed)
    var center=box.transform*tray.Case.PIVOT
    tray.elapsed=tray.TUCK+.38 if action==tray.Mode.STORE else (0. if action==tray.Mode.OPEN else tray.CASE_TIME)
    tray.update_case()
    assert(box.stowed and box.position==target and center.distance_to(target)<1.)
 print("Case icon and animation aligned at 3 heights, workshop and picker OK")
