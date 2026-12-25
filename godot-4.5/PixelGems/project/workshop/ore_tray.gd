extends Node2D

signal feedback_requested(kind:int)
const Feedback=preload("res://workshop/machine_sound.gd").Feedback

const Piece=preload("res://workshop/workpiece.gd")
const Specimen=preload("res://workshop/ore_specimen.gd")
const Bench=preload("res://workshop/bench.gd")
# In each row, an ore and its caption share a single horizontal center.
const BATCH:=[0,3,4,2,1,5]
const BATCHES:=[BATCH,[6,7,8,9,10,11],[12,13,14,15,16,17],[18,19,20,21,22,23],[24,25,26,27,28,29]]
const YAW:=[.43,1.12,-.28,-1.13,-.5,.74,.22,-.8,.48,-.62,.31,.72,
	-.2,.49,.24,-1.15,-.42,.62,-.35,.88,-.28,-.66,1.04,.14,.6,-.65,.19,.72,-.3,-.91]
var batch_index:=0
var ore_pages:=BATCHES.duplicate(true)
const VIEW_TIME:=4.
const PREVIEW_FADE:=VIEW_TIME-.30
const PREVIEW_HIT:=Rect2(56,254,102,44)
const Case=preload("res://workshop/jewel_case.gd")
const Archive=preload("res://workshop/gem_archive.gd")
const PICK_TIME:=.34
const CAPACITY:=6
const ICON_HIT:=Rect2(156,0,60,48)
const PAGER:=Vector2i(108,282)
const PAGE_SPREAD:=66
const ORE_BAR:=Rect2(0,261,216,59)
const CASE_BAR:=Rect2(0,251,216,69)
const PREV_PRESS:=-3
const NEXT_PRESS:=-4
const CLOSE_PRESS:=-2
const LAND:=1.05
const FOLD:=1.68
const TUCK:=2.10
const READY:=2.99
const CASE_TIME:=.74
const LID_START:=.36
const STORE_LID_START:=.31
const FOCUS_TIME:=.42
const POSE:=Basis(Vector3.RIGHT,.22)
enum Mode { PREVIEW, STORE, ORES, OPEN, BOX, CLOSE, INSPECT, RETURN }
var mode:=Mode.STORE
var archive:=Archive.new()
var jewel_case:=Case.new()
var gems:Array[ColorRect]=[]
var slot_entries:Array=[]
var gem_shader:Shader
var pending_preview:Array=[]
var upcoming:Array[int]=[]
var warm_at:=0.
var first:=0
var selected:=-1
var spin:=0.
var pause:=0.
var view:=Basis.IDENTITY
var moving:=-1
var finger:=false
var pressed_mode:Mode
var ui:=Bench.new()
var choices:Array[int]=[]
var rocks:Array[Specimen]=[]
var extra:=0
var pool:Array:
	get: return ore_pages[batch_index]
var web_labels:=false
var labelled:=false
var start_pos:Vector2
var start_size:float
var start_view:Basis
var picked:=-1
var elapsed:=0.
var pressed:=-1
var displayed_press:=-1

func setup(w) -> void:
	web_labels=w.christmas_entry and OS.has_feature("web") and JavaScriptBridge.eval("typeof window.gemOreLabels==='function'")
	if not w.test_mode: archive.restore()
	restore_pool()
	add_child(jewel_case)
	gem_shader=w.mat.shader

func ensure_slots() -> void:
	if not gems.is_empty(): return
	slot_entries.resize(CAPACITY)
	for i in CAPACITY:
		var mini:=ColorRect.new()
		mini.hide()
		mini.material=ShaderMaterial.new()
		mini.material.shader=gem_shader
		mini.size=Vector2(172,168)
		mini.mouse_filter=Control.MOUSE_FILTER_IGNORE
		jewel_case.add_child(mini)
		gems.append(mini)

func load_page(start:int) -> void:
	ensure_slots()
	first=start
	for i in CAPACITY:
		gems[i].visible=first+i<archive.entries.size()
		if not gems[i].visible: continue
		# Archive entries are immutable. A new stone only changes its own slot.
		var entry:Array=archive.entries[first+i]
		if not is_same(slot_entries[i],entry):
			archive.materialize(gems[i].material,first+i)
			slot_entries[i]=entry

func inspecting_kind() -> int:
	if mode==Mode.INSPECT: return archive.entries[first+selected][0]
	return -1

func ready_for_ore() -> bool:
	return mode==Mode.ORES and picked<0 and elapsed>=READY

func close() -> void:
	hide()
	clear_rocks()

func clear_rocks() -> void:
	sync_labels(false)
	pending_preview.clear()
	upcoming.clear()
	for rock in rocks:
		rock.hide()
		rock.queue_free()
	rocks.clear()
	choices.clear()
	picked=-1
	pressed=-1

# Opening a saved collection before the first hammer blow leaves the rock untouched.
func browse() -> void:
	close()
	show()
	mode=Mode.OPEN
	elapsed=0.
	selected=-1
	var last:=archive.entries.size()-1
	load_page(last-last%CAPACITY)
	update_view(0.)

# Replay the existing collection in order. Each page has its own supply.
# Merely previewing a result, changing page or retrying spends nothing.
func restore_pool() -> void:
	batch_index=0
	ore_pages=BATCHES.duplicate(true)
	for entry in archive.entries:
		collect_ore(entry[0])

func adjacent_page(page:int,direction:int) -> int:
	for step in range(1,ore_pages.size()):
		var next:=posmod(page+direction*step,ore_pages.size())
		if not ore_pages[next].is_empty(): return next
	return page

func collect_ore(kind:int) -> void:
	batch_index=kind/CAPACITY
	pool.erase(kind)
	if not pool.is_empty(): return
	var next:=adjacent_page(batch_index,1)
	if next==batch_index:
		ore_pages=BATCHES.duplicate(true)
		batch_index=0
	else:
		batch_index=next

func preview_pool(kind:int) -> Array:
	var page:=kind/CAPACITY
	var left:Array=ore_pages[page].duplicate()
	left.erase(kind)
	if not left.is_empty(): return left
	var next:=adjacent_page(page,1)
	return BATCH if next==page else ore_pages[next]

func resume_floor() -> void:
	close()
	show()
	mode=Mode.ORES
	elapsed=0.
	first=(archive.entries.size()-1)/CAPACITY*CAPACITY
	lay_out(pool)
	update_view(READY)

func prepare_preview(kind:int) -> void:
	close()
	show()
	mode=Mode.PREVIEW
	jewel_case.hide()
	pending_preview=preview_pool(kind).duplicate()

func lay_out(batch:Array) -> void:
	# Reuse the current page's viewports. The number retained never exceeds
	# the new page size, even when some of its stones were already collected.
	sync_labels(false)
	pressed=-1
	picked=-1
	choices.clear()
	while rocks.size()>batch.size():
		var old:Specimen=rocks.pop_back()
		old.hide()
		old.queue_free()
	append_ores(batch,batch.size())
	queue_neighbors()

func append_ores(batch:Array,end:int) -> void:
	var rows:=ceili(batch.size()*.5)
	var spacing:float=[0.,0.,106.,76.][rows]
	var width:float=[0.,90.,76.,50.][rows]
	for i in range(choices.size(),end):
		var k:int=batch[i]
		var single:=i==batch.size()-1 and i%2==0
		var x:=108. if single else 55.+106.*(i%2)
		var y:=float([0,117,74,54][rows])+floorf(i*.5)*spacing
		var p:=Vector3(x,y,width)
		var slot:=Vector4(p.x,p.y,p.z,YAW[k])
		if i==rocks.size():
			var fresh:=Specimen.new()
			add_child(fresh)
			rocks.append(fresh)
		var specimen:=rocks[i]
		# Compress the same arrangement into a small, overlapping cluster.
		var miniature:=Vector3(95.+(x-108.)*.22,276.+(y-154.)*.126,width*.32)
		specimen.setup(k,slot,miniature)
		choices.append(k)
	if rocks.size()==batch.size():
		pending_preview.clear()

# Only cache CPU geometry while the picker is idle. Neighboring pages own
# no cameras, subviewports or input targets until the player switches pages.
func queue_neighbors() -> void:
	upcoming.clear()
	for direction in [1,-1]:
		var page:=adjacent_page(batch_index,direction)
		if page==batch_index: continue
		for kind in ore_pages[page]:
			if not Specimen.Lode.Shell.shells.has(kind) and not upcoming.has(kind):
				upcoming.append(kind)
	warm_at=READY+.25

func warm_neighbor() -> void:
	if upcoming.is_empty() or finger or elapsed<warm_at: return
	Specimen.Lode.Shell.exterior(upcoming.pop_front())
	warm_at=elapsed+.075

func preview_alpha(index:int) -> float:
	var t:=elapsed-.075*index
	return smoothstep(1.85,2.18,t)*(1.-smoothstep(PREVIEW_FADE,VIEW_TIME,elapsed))

func preview_at(t:float,held:bool) -> void:
	# Leave the next ores visible until the player lets go.
	elapsed=minf(t,PREVIEW_FADE) if held else t
	# First fade begins at 1.85 s. Stagger preparations away from the reveal.
	if not pending_preview.is_empty() and elapsed>=.20+.14*rocks.size():
		var end:=pending_preview.size() if elapsed>=1.80 else rocks.size()+1
		append_ores(pending_preview,end)
	for i in rocks.size():
		rocks[i].preview_at(preview_alpha(i))
	queue_redraw()

func open(w) -> void:
	elapsed=0.
	mode=Mode.STORE
	selected=-1
	var stone:ColorRect=w.get_node("Stone")
	start_pos=stone.position+Vector2(86,84)
	start_size=stone.material.get_shader_parameter("scale_px")
	start_view=stone.material.get_shader_parameter("view_to_cut")
	archive.add(w)
	if not w.test_mode: archive.save()
	var last:=archive.entries.size()-1
	load_page(last-last%CAPACITY)
	moving=last-first
	collect_ore(w.kind)
	queue_neighbors()
	update_view(0.)

func hit(pos:Vector2) -> int:
	if not ready_for_ore() or ORE_BAR.has_point(pos): return -1
	var nearest:=-1
	var best:=1.
	for i in rocks.size():
		var score:=rocks[i].hit_score(pos)
		if score<best:
			nearest=i
			best=score
	return nearest

func page_direction(pos:Vector2) -> int:
	if mode==Mode.BOX and archive.entries.size()>CAPACITY and CASE_BAR.has_point(pos):
		return -1 if pos.x<CASE_BAR.get_center().x else 1
	if ready_for_ore() and ORE_BAR.has_point(pos) and adjacent_page(batch_index,1)!=batch_index:
		return -1 if pos.x<ORE_BAR.get_center().x else 1
	return 0

func press(pos:Vector2) -> void:
	pressed_mode=mode
	finger=true
	var direction:=page_direction(pos)
	if direction:
		pressed=PREV_PRESS if direction<0 else NEXT_PRESS
	elif mode in [Mode.BOX,Mode.INSPECT] and ICON_HIT.has_point(pos):
		pressed=CLOSE_PRESS
	else:
		pressed=hit(pos)
	queue_redraw()

func drag(delta:Vector2) -> void:
	pressed=-1
	queue_redraw()
	if mode==Mode.INSPECT:
		var yaw:=Basis(Vector3.UP,delta.x*.021)
		var pitch:=Basis(Vector3.RIGHT,-delta.y*.021)
		view=(view*(yaw*pitch).transposed()).orthonormalized()
		pause=1.8

func turn_page(direction:int) -> void:
	if mode==Mode.BOX and archive.entries.size()>CAPACITY:
		var count:=ceili(float(archive.entries.size())/CAPACITY)
		load_page(posmod(first/CAPACITY+direction,count)*CAPACITY)
		update_case()
	elif ready_for_ore():
		var next:=adjacent_page(batch_index,direction)
		if next==batch_index: return
		batch_index=next
		lay_out(pool)
		update_rocks()
		sync_labels(true)
	else:
		return
	feedback_requested.emit(Feedback.PAGE)
	queue_redraw()

func swipe(delta:Vector2) -> void:
	if pressed_mode==mode and absf(delta.x)>maxf(26.,absf(delta.y)*1.25):
		turn_page(-signi(roundi(delta.x)))

func choose(pos:Vector2) -> void:
	if pressed_mode!=mode: return
	var direction:=page_direction(pos)
	if direction:
		turn_page(direction)
		return
	match mode:
		Mode.ORES:
			if not ready_for_ore(): return
			if ICON_HIT.has_point(pos+(Case.ICON-icon_center())) and hit(pos)<0:
				load_page(first)
				mode=Mode.OPEN
				elapsed=0.
				update_case()
				return
			var i:=hit(pos)
			if i<0: return
			picked=i
			feedback_requested.emit(Feedback.PICK)
			pressed=-1
			elapsed=0.
		Mode.BOX:
			if Rect2(27,135,162,94).has_point(pos):
				var slot:=floori((pos.x-27.)/54.)+(3 if pos.y>=182. else 0)
				if first+slot<archive.entries.size():
					mode=Mode.INSPECT
					feedback_requested.emit(Feedback.REVEAL)
					selected=slot
					view=POSE
					pause=0.
					elapsed=0.
					return
			if not Rect2(18,50,180,201).has_point(pos):
				mode=Mode.CLOSE
				elapsed=0.
		Mode.INSPECT:
			if elapsed>=FOCUS_TIME:
				mode=Mode.RETURN
				elapsed=0.

func update_view(t:float) -> void:
	var before:=elapsed
	var dt:=t-before
	var still:=ready_for_ore()
	elapsed=t
	if still:
		# Only a changed press can affect a settled ore. The hint and
		# controls animate independently on the foreground canvas.
		if pressed!=displayed_press: update_rocks()
		warm_neighbor()
		return
	spin+=dt
	# Cross the contact frame once, even when a slow frame skips past it.
	if mode==Mode.STORE:
		if before<STORE_LID_START and t>=STORE_LID_START: feedback_requested.emit(Feedback.OPEN)
		if before<LAND and t>=LAND: feedback_requested.emit(Feedback.SEAT)
		if before<TUCK and t>=TUCK: feedback_requested.emit(Feedback.LATCH)
	elif mode==Mode.OPEN and before<LID_START and t>=LID_START:
		feedback_requested.emit(Feedback.OPEN)
	elif mode==Mode.RETURN and before<FOCUS_TIME and t>=FOCUS_TIME:
		feedback_requested.emit(Feedback.SEAT)
	elif mode==Mode.CLOSE and before<CASE_TIME-LID_START and t>=CASE_TIME-LID_START:
		feedback_requested.emit(Feedback.LATCH)
	if mode==Mode.STORE and t>=TUCK+.37: mode=Mode.ORES
	if mode==Mode.OPEN and t>=CASE_TIME: mode=Mode.BOX
	if mode==Mode.CLOSE and t>=CASE_TIME:
		mode=Mode.ORES
		elapsed=READY
	if mode==Mode.RETURN and t>=FOCUS_TIME:
		mode=Mode.BOX
		selected=-1
	if mode==Mode.INSPECT and elapsed>=FOCUS_TIME:
		pause=maxf(0.,pause-dt)
		if pause<=0. and not finger: view=(view*Basis(Vector3.UP,-.61*dt)).orthonormalized()
	update_case()
	update_rocks()
	sync_labels(ready_for_ore() and not rocks.is_empty())
	queue_redraw()

func icon_center() -> Vector2:
	# Browsing from the first hammer blow returns to the fixed workshop icon.
	return Case.ICON if rocks.is_empty() else Case.ICON-Vector2(0,extra)

# In the web build the caption layer stays at the browser's native resolution.
func sync_labels(enabled:bool) -> void:
	if not web_labels or enabled==labelled: return
	labelled=enabled
	var tags:=[]
	if enabled:
		for i in rocks.size():
			var k:=choices[i]
			var p:=rocks[i].label.get_center()
			tags.append([p.x,p.y,Piece.HOSTS[k],Piece.HOST_MINERALS[k],Piece.HOST_FORMULAS[k]])
	JavaScriptBridge.eval("window.gemOreLabels(%s)"%JSON.stringify(tags))

func update_case() -> void:
	var t:=elapsed
	var offset:=0.
	var lift:=1.
	var shrink:=0.
	var focus:=0.
	jewel_case.sparkle=0.
	jewel_case.visible=picked<0
	if picked>=0: return
	match mode:
		Mode.STORE:
			offset=205.*(1.-smoothstep(.02,.62,t))+36.*(1.-smoothstep(.86,1.3,t))
			lift=smoothstep(STORE_LID_START,.77,t)*(1.-smoothstep(FOLD,TUCK,t))
			shrink=smoothstep(TUCK+.02,TUCK+.37,t)
			jewel_case.glint_at=Case.SLOTS[moving]
			jewel_case.sparkle=sin(PI*smoothstep(LAND+.04,LAND+.46,t))
		Mode.ORES: shrink=1.; lift=0.
		Mode.OPEN,Mode.CLOSE:
			var u:=t if mode==Mode.OPEN else CASE_TIME-t
			shrink=1.-smoothstep(.04,.38,u)
			lift=smoothstep(LID_START,CASE_TIME,u)
		Mode.INSPECT,Mode.RETURN:
			focus=smoothstep(0.,FOCUS_TIME,t)
			if mode==Mode.RETURN: focus=1.-focus
			offset=282.*focus
	jewel_case.pose(roundf(offset),lift,shrink,icon_center())
	jewel_case.occupied=0
	if gems.is_empty(): return
	for i in CAPACITY:
		var gem:=gems[i]
		var flying:=mode==Mode.STORE and i==moving and t<LAND+.22
		gem.visible=not jewel_case.stowed and first+i<archive.entries.size() and (flying or lift>.005) and (focus<1. or i==selected)
		if not gem.visible: continue
		var pos:Vector2=Case.SLOTS[i]
		var size_px:float=archive.entries[first+i][1]
		var radius:=size_px*.255
		var angle:=POSE
		if flying:
			var rise:=smoothstep(0.,.50,t)
			var fall:=clampf((t-.50)/(LAND-.50),0.,1.)
			var end:=pos+Vector2(0,offset)
			pos=start_pos.lerp(Vector2(108,67),rise)
			pos.x=lerpf(pos.x,end.x,smoothstep(0.,1.,fall))
			pos.y=lerpf(pos.y,end.y,fall*fall)
			var bounce:=clampf((t-LAND)/.22,0.,1.)
			pos.y-=sin(PI*bounce)*6.*(1.-bounce)
			pos.y-=offset
			radius=lerpf(start_size,radius,smoothstep(0.,LAND,t))
			angle=start_view.slerp(POSE,smoothstep(0.,LAND,t))
			if t>=LAND-.055: jewel_case.occupied|=1<<i
		elif i==selected:
			pos=pos.lerp(Vector2(108,157),focus)-Vector2(0,offset)
			radius=lerpf(radius,size_px,focus)
			angle=POSE.slerp(view,focus)
		else: jewel_case.occupied|=1<<i
		gem.z_index=2 if flying or i==selected else 0
		gem.position=pos.round()-Vector2(86,84)
		gem.material.set_shader_parameter("scale_px",radius)
		gem.material.set_shader_parameter("view_to_cut",angle)
		gem.material.set_shader_parameter("phase",spin+i*1.94)

func rock_progress(i:int) -> float:
	var delay:=.17*i/maxi(1,rocks.size()-1)
	match mode:
		Mode.ORES: return 1. if picked>=0 else smoothstep(2.44+delay,2.81+delay,elapsed)
		Mode.OPEN: return 1.-smoothstep(0.,.19,elapsed)
		Mode.CLOSE: return smoothstep(.32+delay,.57+delay,elapsed)
	return 0.

func update_rocks() -> void:
	displayed_press=pressed
	for i in rocks.size():
		var turn:=smoothstep(0.,PICK_TIME,elapsed) if i==picked else 0.
		var k:=rock_progress(i)
		if picked>=0 and picked!=i: k=1.-smoothstep(0.,.23,elapsed)
		rocks[i].display(k,pressed==i,turn)

# Keep the exit at the case's original position. The entire corner
# remains tappable like the rest of the space outside the lid.
func draw_close() -> void:
	var down:=pressed==CLOSE_PRESS
	var x:=int(Case.ICON.x)
	var y:=int(Case.ICON.y)+(1 if down else 0)
	for i in range(-5,6):
		for dx in [i,-i]:
			ui.box(x+dx-1,y+i,3,3,Case.SHADE)
	for i in range(-5,6):
		for dx in [i,-i]:
			ui.box(x+dx-1,y+i-1,3,3,Case.ROSE if down else Case.WINE)

# The arrows mark two large hit areas. Spent groups shrink to a dash.
func draw_pager(page:int,count:int,ores:bool) -> void:
	var center:=PAGER
	var shown:=mini(7,count)
	var start:=clampi(page-3,0,count-shown)
	for i in shown:
		var x:=center.x+(2*i-shown+1)*6
		if ores and ore_pages[start+i].is_empty():
			ui.box(x-2,center.y,5,1,Bench.SHADE)
		elif i+start==page:
			ui.oval(x,center.y,4,4,Case.WINE)
			ui.box(x-1,center.y-2,2,2,Case.LIT)
		else:
			ui.oval(x,center.y,2,2,Color("a38e91"))
	for side in [-1,1]:
		var down:=pressed==(PREV_PRESS if side<0 else NEXT_PRESS)
		var x:int=center.x+side*PAGE_SPREAD
		var y:=center.y+int(down)
		for j in range(-6,7):
			var px:int=x+side*(3-absi(j))-2
			ui.box(px,y+j+2,5,1,Color("cdbabb"))
			ui.box(px,y+j,5,1,Case.ROSE if down else Case.WINE)

func _draw() -> void:
	ui.canvas=self
	if mode==Mode.PREVIEW:
		for i in rocks.size():
			var layer:=rocks[i]
			if layer.visible:
				var p:=layer.preview
				ui.oval(int(p.x),int(p.y+p.z*.38),int(p.z*.4),1,Color("c5c1c4",preview_alpha(i)))
		var shift:=roundi(1.5-1.5*cos((elapsed-2.2)*TAU))
		for i in 2:
			var ink:=Color(Bench.SHADE if i==0 else Case.WINE,preview_alpha(rocks.size()+i))
			for y in range(-4,5):
				ui.box(135+shift+6*i-absi(y),276+y,3,1,ink)
		return
	if mode==Mode.BOX or (mode==Mode.INSPECT and elapsed>=FOCUS_TIME):
		draw_close()
	if mode in [Mode.INSPECT,Mode.RETURN]:
		ui.oval(108,233,29,4,Color("cdc9c8"))
		ui.oval(108,232,18,2,Color("acacba"))
	if mode==Mode.BOX and archive.entries.size()>CAPACITY:
		draw_pager(first/CAPACITY,ceili(float(archive.entries.size())/CAPACITY),false)
	if not rocks.is_empty():
		var fade:=rock_progress(0) if picked<0 else 1.-smoothstep(0.,.21,elapsed)
		if fade>0.: ground(fade)
		if ready_for_ore() and adjacent_page(batch_index,1)!=batch_index:
			draw_pager(batch_index,ore_pages.size(),true)
	for i in rocks.size():
		if not rocks[i].visible: continue
		var alpha:=rock_progress(i) if picked<0 else 1.-smoothstep(0.,.18,elapsed)
		rocks[i].shadow(ui,alpha)
		if not web_labels: rocks[i].caption(ui,choices[i],alpha)

# Broad, broken runs of warm sand share one surface across all specimens.
func ground(alpha:float) -> void:
	var rng:=RandomNumberGenerator.new()
	rng.seed=7352
	var h:=64+mini(rocks.size(),6)*9
	var width:=80+mini(rocks.size(),4)*9
	for j in range(-h,h,3):
		var u:=float(j)/h
		var r:=roundi(width*sqrt(maxf(0.,1.-u*u)))
		var x:=108+roundi(7.*sin(u*9.)+10.*u)
		var a:=x-r+rng.randi_range(-6,6)
		var b:=x+r+rng.randi_range(-6,6)
		ui.box(a,139+j,maxi(1,b-a),3,Color("e8e3da",alpha))
		if r>25:
			var edge:=rng.randi_range(8,26)
			ui.box(a+edge,139+j,maxi(1,b-a-2*edge),3,Color("e2dbcf",alpha))
	for j in 67:
		var angle:=rng.randf()*TAU
		var d:=sqrt(rng.randf())
		var x:=roundi(105+width*cos(angle)*d)
		var y:=roundi(137+h*sin(angle)*d)
		var w:=rng.randi_range(2,9)
		ui.box(x,y,w,1,Color("c9bfae",alpha*.64))
		ui.box(x-1,y+1,w+1,1,Color("faf0de",alpha*.77))
		if j%4==0: ui.box(x+w+3,y-1,2,1,Color("bfb4a6",alpha*.78))
