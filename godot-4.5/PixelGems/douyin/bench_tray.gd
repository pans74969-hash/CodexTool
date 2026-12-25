extends SceneTree

# Use the same scripted inputs on both exported -src copies. Timings exclude GPU work.
func _initialize() -> void:
	run.call_deferred()

func run() -> void:
	var g=load("res://workshop/christmas.tscn").instantiate()
	g.test_mode=true
	root.add_child(g)
	g.set_process(false)
	var tray=g.tray
	var output:=OS.get_cmdline_user_args()
	var start:=Time.get_ticks_usec()
	tray.prepare_preview(5)
	tray.preview_at(0.,false)
	var finish:=Time.get_ticks_usec()-start
	var peak:=0
	for i in range(1,111):
		start=Time.get_ticks_usec()
		tray.preview_at(i/60.,false)
		peak=maxi(peak,Time.get_ticks_usec()-start)
	assert(tray.rocks.size()==5 and tray.rocks.all(func(r):return not r.visible))
	print("finish_us=",finish," preview_peak_us=",peak)
	tray.close()
	g.piece.finished_preview()
	g.exhibit_size=56.
	tray.archive.add(g)
	tray.restore_pool()
	start=Time.get_ticks_usec()
	tray.resume_floor()
	print("resume_us=",Time.get_ticks_usec()-start)
	g.stage=g.Stage.CHOOSE
	g.refresh()
	var pages:=[]
	var idle_peak:=0
	for n in 10:
		for frame in 90:
			start=Time.get_ticks_usec()
			tray.update_view(tray.elapsed+1./60.)
			idle_peak=maxi(idle_peak,Time.get_ticks_usec()-start)
		start=Time.get_ticks_usec()
		tray.turn_page(1)
		pages.append(Time.get_ticks_usec()-start)
		assert(tray.choices==tray.pool and tray.rocks.size()<=6)
		await process_frame
		if output.size()>0 and n<5:
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png(output[0].get_basename()+"-page%d.png"%n)
	pages.sort()
	print("turn_median_us=",pages[5]," turn_max_us=",pages.back()," idle_peak_us=",idle_peak)
	g.pointer_down(1,g.Tray.Case.ICON)
	g.pointer_up(1,g.Tray.Case.ICON)
	for i in 30: g.tick(1./30.)
	assert(tray.mode==tray.Mode.BOX)
	g.pointer_down(1,g.Tray.Case.SLOTS[0])
	g.pointer_up(1,g.Tray.Case.SLOTS[0])
	for i in 30: g.tick(1./30.)
	assert(tray.inspecting_kind()==5 and g.page.price_fen()>0)
	if not output.is_empty():
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png(output[0])
	g.pointer_down(1,g.Tray.Case.ICON)
	g.pointer_up(1,g.Tray.Case.ICON)
	for i in 30: g.tick(1./30.)
	assert(tray.mode==tray.Mode.BOX)
	print("inspect and close OK")
	g.queue_free()
	await process_frame
	quit()
