extends SceneTree
const Game=preload("res://workshop/grind.gd")
const Prices=preload("res://workshop/auction_prices.gd")
const Stage=Game.Stage
const Feedback=Game.MachineSound.Feedback
var events:Array[int]=[]
var pulses:=0
var onsets:=0
var g:Game
var failures:=0

func _initialize() -> void:
	run.call_deferred()

func verify(ok:bool,what:String) -> void:
	if not ok:
		failures+=1
		push_error(what)

func advance(frames:int) -> void:
	for j in frames: g.tick(1./30.)

func tap(pos:Vector2) -> void:
	g.pointer_down(1,pos)
	g.pointer_up(1,pos)

func reach(stage:int) -> bool:
	# The full 1x polishing pass lasts about 19 seconds at 30 fps.
	for j in (630 if stage==Stage.DONE else 300):
		if g.stage==stage: return true
		g.tick(1./30.)
		if stage==Stage.DONE:
			var touching:=g.stage==Stage.POLISH and g.buff.contact
			verify(g.sound.cue==(g.sound.Cue.POLISH if touching else g.sound.Cue.REST),"polish sound out of contact")
	verify(false,"stalled in %d going to %d for %d"%[g.stage,stage,g.kind])
	return false

func play_round(index:int) -> void:
	var gem:=g.kind
	for formula in [g.Piece.GEM_FORMULAS[gem],g.Piece.HOST_FORMULAS[gem]]:
		for ch in formula:
			verify(ch.unicode_at(0)<128 or ch=="·","unexpected chemical label "+formula)
	var finished:=g.piece.vertices(g.piece.finish,false)
	var stone:=g.piece
	verify(not finished.is_empty() and not stone.hull.is_empty(),"invalid geometry")
	verify(stone.raw.size()<=28 and stone.faces<=96,"too many planes")
	verify(stone.sections==4 and stone.groups.size()==stone.faces,"incorrect station plan")
	for step in 4:
		verify(step in stone.groups,"missing contact group %d for %d"%[step,gem])
	if gem>=6:
		for f in stone.raw:
			verify(stone.reach(finished,Vector3(f.x,f.y,f.z))<=f.w+.001,"cut extends beyond rough")
		for v in stone.hull:
			verify(v.length()<2.04,"raw stone too large %d %s"%[gem,v])
	verify(g.stage==Stage.MINE and g.ruby.guided and g.ruby.taps==0 and g.hits.is_empty(),"new round not clean")
	verify(g.page.specimen_title()==g.Piece.HOSTS[gem],"wrong host")
	if index==1:
		verify(g.case_available(),"case unavailable on return")
		tap(Game.Tray.Case.ICON)
		advance(25)
		verify(g.tray.mode==Game.Tray.Mode.BOX and not g.ruby.layer.visible,"ore visible while viewing saved gems")
		tap(Game.Tray.Case.ICON)
		advance(25)
		verify(g.stage==Stage.MINE and g.ruby.taps==0 and g.ruby.layer.visible,"case disturbed untouched ore")
	for ch in g.page.specimen_formula()+g.page.specimen_title():
		verify(g.ui.art.font.has_char(ch.unicode_at(0)),"missing glyph "+ch)
	events.clear()
	for j in 4:
		tap(Game.Station.REST if j==1 and index%2==1 else g.ruby.tip)
		if not reach(Stage.MINE): return
	verify(g.ruby.taps==4 and g.ruby.shell.opened and g.ruby.pry!=null,"missing lever")
	verify(events.count(Feedback.TAP)==2 and events.count(Feedback.BLOW)==2 and events.count(Feedback.SPLIT)==1,"hammer and split sounds")
	for j in 4:
		tap(g.ruby.pry.grip_point())
		if not reach(Stage.MINE if j<3 else Stage.AIM): return
		verify(g.ruby.pry.step==j+1,"wrong pry tap count")
	verify(g.page.specimen_title()==g.Piece.NAMES[gem]+"原石","wrong raw gem")
	verify(events.count(Feedback.WEDGE)==1 and events.count(Feedback.STRAIN)==3 and events.count(Feedback.FACET)==1,"lever feedback")
	events.clear()
	verify(g.page.price_fen()==0,"price carried over from last round")
	for section in stone.sections:
		var prior_price:int=g.page.price_fen()
		verify(g.stage==Stage.AIM and g.step==section,"wrong group")
		var inspect:=index==0 and section==0
		if index>0: g.grind_speed=[1,2,3,5][(index+section)%4]
		if index==0 and section==1:
			tap(Game.Station.SPEED_HIT.get_center())
			tap(Game.Station.SPEED_HIT.get_center())
			tap(Game.Station.SPEED_HIT.get_center())
			verify(g.grind_speed==2 and g.stage==Stage.AIM and g.hits.size()==1,"2x tap scored")
		if inspect:
			verify(g.grind_speed==2,"workshop must start at 2x")
			tap(Game.Station.SPEED_HIT.get_center())
			verify(g.grind_speed==3,"first speed tap must switch to 3x")
			tap(Game.Station.SPEED_HIT.get_center())
			verify(g.grind_speed==5,"missing 5x speed")
			tap(Game.Station.SPEED_HIT.get_center())
			verify(g.grind_speed==1 and g.stage==Stage.AIM and g.hits.is_empty(),"speed tap scored")
		g.cursor=.11 if index%2 and section==2 else float(Game.TARGETS[section])
		var held_pose:=g.orientation
		var held_size:float=g.mat.get_shader_parameter("scale_px")
		var before_tap:=pulses
		tap(Vector2(108,268))
		verify(pulses==before_tap,"vibration before reaching the lap")
		verify(events.count(Feedback.LOCK)==section+1 and events[-1]==Feedback.LOCK,"lock must sound once per tap")
		verify(g.orientation.is_equal_approx(held_pose) and is_equal_approx(g.mat.get_shader_parameter("scale_px"),held_size),"jump on tap")
		if g.stage!=Stage.CUT:
			verify(false,"tap did not start group")
			return
		var touched:Dictionary={}
		var last:=-1
		var lift:=true
		var prior:=stone.hull
		var approached:=false
		var rest:=Game.Station.REST
		var center:=Game.Station.CENTER
		var frames:=0
		var final_pose:=g.orientation
		var final_size:float=g.mat.get_shader_parameter("scale_px")
		for frame in 400:
			if g.stage!=Stage.CUT: break
			frames+=1
			var before:=stone.cuts.duplicate()
			var count_before:=pulses
			g.tick(1./30. if index%2==0 else .05)
			var active:int=g.mat.get_shader_parameter("lap_face")
			verify(g.sound.cue==(g.sound.Cue.GRIND if active!=-1 else g.sound.Cue.REST),"grind sound out of contact")
			var pos:Vector2=g.get_node("Stone").position+Vector2(86,84)
			verify(pos==rest,"stone moved across screen")
			if not approached and g.station.projection>1.005:
				approached=true
				verify(stone.cuts==before and active==-1,"cut before reaching disc")
			if g.grinder and g.grinder.contact:
				if lift:
					onsets+=1
					verify(pulses==count_before+1,"missing vibration on first contact")
				verify(is_finite(g.grinder.contact_area) and g.grinder.contact_area>=0.,"invalid grinding area")
				verify(g.grinder.contact_area<.0001 or g.sound.pressure>0.,"missing grinding pressure")
				verify(g.station.head_center().is_equal_approx(rest) and g.station.visibility==1.,"lap moved during contact")
				final_pose=g.orientation
				final_size=g.mat.get_shader_parameter("scale_px")
				var face:=g.grinder.face
				if inspect and touched.is_empty():
					var depth:=g.grinder.height
					tap(Game.Station.SPEED_HIT.get_center())
					verify(g.grind_speed==2 and g.grinder.height==depth,"speed toggle moved face")
					tap(Game.Station.SPEED_HIT.get_center())
					tap(Game.Station.SPEED_HIT.get_center())
					tap(Game.Station.SPEED_HIT.get_center())
					verify(g.grind_speed==1 and g.hits.size()==1,"speed toggle consumed tap")
				verify(active==face,"incorrect contact highlight")
				if face>=0:
					var removed:=(g.grinder.origin-stone.cuts[face].w)*g.station.raw_scale
					var feed:=g.grinder.origin*g.station.raw_scale-g.station.distance
					verify(absf(removed-feed)<.001,"feed differs from removed stock")
					var focal:float=1./g.mat.get_shader_parameter("inverse_focal")
					var plane_scale:float=g.mat.get_shader_parameter("scale_px")/(1.-g.station.distance*g.station.projection/focal)
					verify(absf(plane_scale-g.station.raw_scale*focal/Game.Station.LENS_DISTANCE)<.001,"lap plane moved")
				verify(face==Game.Grinder.GIRDLE or stone.groups[face]==section,"cut outside group")
				if face!=last:
					verify(lift and not touched.has(face),"switched without lifting")
					if face>=0: verify(not g.grinder.committed,"skipped facet growth")
					touched[face]=true
					last=face
				lift=false
				if face>=0:
					verify((g.orientation*stone.normal(face)).is_equal_approx(Vector3.BACK),"facet tilted away from camera")
				verify(approached and g.station.projection>1.,"no upward feed")
				for v in prior:
					var point:=g.orientation*v*g.station.raw_scale
					point*=Game.Station.FOCAL/(Game.Station.LENS_DISTANCE+g.station.distance-minf(point.z,g.station.distance))
					verify((pos+Vector2(point.x,point.y)).distance_to(center)<=Game.Station.RADIUS,"contact missed disc")
				verify(absf(g.station.distance-g.grinder.height*g.station.raw_scale)<.01,"lost lap contact")
			else:
				if g.grinder==null or g.grinder.returning:
					verify(g.orientation.is_equal_approx(final_pose) and is_equal_approx(g.mat.get_shader_parameter("scale_px"),final_size),"snap during result")
				lift=true
				verify(pulses==count_before,"delayed vibration after lift")
				verify(g.sound.pressure==0.,"residual pressure while turning")
				verify(active==-1,"stale highlight while turning")
			# Planes with no remaining stock may be retired in the same
			# tick. Only the active one can remove material from the hull.
			for id in stone.faces:
				if before[id].w==stone.cuts[id].w or active==id: continue
				verify(stone.reach(prior,stone.normal(id))<=stone.cuts[id].w+.0001,"simultaneous cuts")
			prior=stone.hull
		if index==0 and section<=1:
			var expected:=(.54*touched.size()+.14+Game.Grinder.RETURN_TIME)*30./g.grind_speed
			if section>0: expected+=ceilf(Game.Station.LIFT_TIME*30.)
			verify(absf(frames-expected)<2.,"incorrect playback duration")
			if section==0: tap(Game.Station.SPEED_HIT.get_center())
			tap(Game.Station.SPEED_HIT.get_center())
			verify(g.grind_speed==3 and g.stage==Stage.AIM,"failed to resume fast mode")
		verify(g.station.projection>1. and g.get_node("Stone").position+Vector2(86,84)==rest,"lost final feed")
		advance(12)
		verify(g.orientation.is_equal_approx(final_pose) and is_equal_approx(g.mat.get_shader_parameter("scale_px"),final_size),"moved before next tap")
		verify(not touched.is_empty() and g.hits.size()==section+1,"missing contact or wrong tap count")
		verify(g.page.price_fen()>prior_price and g.page.price_fen()==roundi(Prices.full_fen(gem)*(section+1)/4.),"incorrect price increase")
		if section+1<stone.sections:
			var held:=stone.cuts.duplicate()
			advance(4)
			verify(stone.cuts==held and g.stage==Stage.AIM,"continued grinding without a tap")
	verify(g.stage==Stage.ROUGH and g.hits.size()==4,"expected four taps")
	verify(g.page.price_fen()==Prices.full_fen(gem),"final price differs from recorded lot")
	if g.stage!=Stage.ROUGH: return
	if index%2==0:
		for j in stone.faces:
			verify(is_equal_approx(stone.cuts[j].w,stone.finish[j].w),"wrong final depth")
	print("  ",g.Piece.NAMES[gem]," taps ",g.hits.size())
	for ch in g.page.specimen_formula()+g.page.specimen_title():
		verify(g.ui.art.font.has_char(ch.unicode_at(0)),"missing glyph "+ch)
	var result:=g.piece.cuts.duplicate()
	var rough_pose:=g.orientation
	var rough_size:float=g.mat.get_shader_parameter("scale_px")
	var before_polish:=pulses
	tap(Game.Station.REST)
	verify(pulses==before_polish,"vibration before touching felt")
	verify(events.count(Feedback.FACET)+events.count(Feedback.STRAIN)==4,"grind result count")
	verify(events[-1]==Feedback.TOGGLE and not events.has(Feedback.GLINT),"premature polish sound")
	verify(g.orientation.is_equal_approx(rough_pose) and is_equal_approx(g.mat.get_shader_parameter("scale_px"),rough_size),"jump on polish tap")
	if not reach(Stage.DONE): return
	verify(pulses>before_polish,"missing felt contact pulses")
	verify(events.count(Feedback.GLINT)==1 and events[-1]==Feedback.GLINT,"missing polish sound")
	events.clear()
	verify(g.buff.gloss.count(1.)==g.piece.faces,"unfinished polish")
	verify(g.page.specimen_title()==g.Piece.NAMES[gem],"wrong exhibit")
	advance(40)
	verify(not g.tray.rocks[0].visible,"preview interrupted initial reveal")
	tap(Vector2(146,276))
	verify(g.stage==Stage.DONE,"invisible preview accepted tap")
	if index in [2,3]:
		g.pointer_down(1,Vector2(100,144))
		g.pointer_move(1,Vector2(150,130))
	advance(41)
	if index==2:
		g.pointer_up(1,Vector2(150,130))
		verify(g.stage==Stage.DONE,"early release skipped remaining viewing time")
	var preview:=g.tray.choices.duplicate()
	verify(preview.size()==6-(index+1)%6 and g.tray.rocks[-1].visible,"missing next ore preview")
	if index==1:
		tap(Vector2(146,276))
		verify(g.stage==Stage.CHOOSE and g.tray.mode==Game.Tray.Mode.STORE,"preview tap skipped storage")
	else:
		advance(38)
		verify(g.stage==Stage.DONE,"collected before four seconds")
		if index in [0,2]:
			advance(2)
			verify(g.stage==Stage.CHOOSE,"still displaying after four seconds")
		else:
			check_hold(index==3)
	if not reach(Stage.CHOOSE): return
	verify(g.tray.choices==preview,"options changed after preview")
	tap(g.tray.rocks[0].center)
	verify(g.tray.picked<0,"tap leaked through animation")
	advance(96)
	verify(events==[Feedback.OPEN,Feedback.SEAT,Feedback.LATCH],"automatic storage sounds")
	verify(g.tray.archive.entries.size()==index+1,"wrong shelf count")
	verify(g.infinite_visible(),"wrong unlock threshold")
	verify((g.unlock_age<1.)==(index==0),"button animation at wrong collection")
	if index==0:
		verify(not g.unlimited,"mode enabled without consent")
		tap(Game.Station.ORE_SWITCH.get_center())
		verify(g.unlimited and g.tray.picked<0,"unlock tap leaked")
		var remembered:=g.grind_speed
		tap(Game.Station.speed_rect(true).get_center())
		verify(not g.unlimited and g.grind_speed==remembered and g.tray.picked<0,"speed did not resume")
	var mini_gem:=g.tray.gems[index%Game.Tray.CAPACITY]
	verify(mini_gem.material.get_shader_parameter("planes")==result,"changed a collected cut")
	verify(g.tray.choices.size()==preview.size() and g.page.specimen_title().is_empty(),"wrong choices")
	var expected:=Game.Tray.BATCHES[((index+1)/6)%Game.Tray.BATCHES.size()].duplicate() as Array
	for j in range(index+1-(index+1)%6,index+1):
		expected.erase(g.tray.archive.entries[j][0])
	verify(g.tray.choices==expected,"missing or repeated remaining ore")
	g.tray.restore_pool()
	verify(g.tray.pool==expected,"incorrect restored batch")
	if index==0:
		check_paging()
	if index==2:
		g.tray.resume_floor()
		verify(g.tray.choices==expected and g.tray.ready_for_ore(),"floor restore failed")
	tap(Game.Tray.Case.ICON)
	advance(25)
	verify(g.tray.mode==Game.Tray.Mode.BOX and g.tray.picked<0,"failed to open case")
	if index==6:
		g.pointer_down(1,Vector2(50,178))
		g.pointer_move(1,Vector2(153,173))
		g.pointer_up(1,Vector2(153,173))
		verify(g.tray.first==0,"cannot return to older page")
		tap(Vector2(132,277))
		verify(g.tray.first==6,"page tap failed")
		tap(Vector2(7,309))
		verify(g.tray.first==0 and g.tray.mode==Game.Tray.Mode.BOX,"left edge closed case")
		tap(Vector2(204,257))
		verify(g.tray.first==6 and g.tray.mode==Game.Tray.Mode.BOX,"right edge closed case")
		tap(Vector2(110,301))
		verify(g.tray.first==0,"page wrap failed")
		tap(Vector2(14,257))
		verify(g.tray.first==6,"backwards wrap failed")
	var slot_pos:Vector2=Game.Tray.Case.SLOTS[index%Game.Tray.CAPACITY]
	events.clear()
	tap(slot_pos)
	advance(15)
	verify(g.page.specimen_title()==Game.Piece.NAMES[gem],"wrong collected gem")
	verify(g.page.price_fen()==Prices.full_fen(gem),"incorrect archived price")
	var old_view:=g.tray.view
	g.pointer_down(1,Vector2(112,122))
	g.pointer_move(1,Vector2(90,140))
	g.pointer_up(1,Vector2(90,140))
	verify(g.tray.view!=old_view and g.tray.mode==Game.Tray.Mode.INSPECT,"cannot inspect gem")
	tap(Game.Tray.Case.ICON if index%2 else Vector2(112,122))
	advance(15)
	verify(g.tray.mode==Game.Tray.Mode.BOX,"did not return to case")
	tap(Game.Tray.Case.ICON if index%2 else Vector2(8,92))
	advance(25)
	verify(g.tray.ready_for_ore(),"failed to return to ores")
	verify(events==[Feedback.REVEAL,Feedback.SEAT,Feedback.LATCH],"inspect return and manual close sounds")
	var vibration_key:=g.vibration_rect().get_center()
	tap(vibration_key)
	verify(not g.haptics.enabled and g.tray.picked<0,"disable vibration picked an ore")
	tap(vibration_key)
	verify(g.haptics.enabled and g.tray.picked<0,"restore vibration picked an ore")
	tap(Vector2(134,16))
	verify(g.tray.picked<0,"empty space picked an ore")
	for j in preview.size():
		var rock:=g.tray.rocks[j]
		verify(g.tray.hit(rock.center)==j and g.tray.hit(rock.label.get_center())==j,"wrong hit area")
		verify(rock.label.get_center().x==rock.center.x and rock.label.position.y>rock.center.y+rock.extent.y,"misaligned caption")
		verify(rock.label.end.y<=Game.Tray.ORE_BAR.position.y,"clipped caption")
		for other in g.tray.rocks:
			if other==rock: continue
			verify(not rock.label.intersects(other.label) and not rock.label.intersects(Rect2(other.center-other.extent,other.extent*2.)),"caption overlap")
		verify(rock.center.x-rock.extent.x>=6. and rock.center.x+rock.extent.x<=210.,"clipped specimen")
	var slot:int=[0,3,1,1,0,5][index%6]
	var chosen:=g.tray.choices[slot]
	var point:=g.tray.rocks[slot].center
	var rest_height:=g.tray.rocks[slot].camera.size
	events.clear()
	g.pointer_down(1,point)
	advance(3)
	verify(g.tray.picked<0,"selected on press")
	verify(g.tray.rocks[slot].camera.size<rest_height,"missing press feedback")
	g.pointer_up(1,point,true)
	advance(1)
	verify(is_equal_approx(g.tray.rocks[slot].camera.size,rest_height),"stuck press after cancel")
	verify(g.tray.picked<0,"cancel selected a stone")
	g.pointer_down(1,point)
	g.pointer_move(1,point+Vector2(15,0))
	g.pointer_up(1,point+Vector2(15,0))
	verify(g.tray.picked<0,"drag selected a stone")
	print(index+1," ",gem," -> ",g.tray.choices," picked ",chosen)
	tap(g.tray.rocks[slot].center if index%2==0 else g.tray.rocks[slot].label.get_center())
	tap(g.tray.rocks[(slot+1)%preview.size()].center)
	if not reach(Stage.MINE): return
	verify(events==[Feedback.PICK],"cancel, drag or repeated tap triggered an extra pick")
	verify(g.kind==chosen and g.station and not g.tray.visible,"selection not honored")
	verify(mini_gem.material!=g.mat and mini_gem.material.get_shader_parameter("planes")==result,"new stone overwrote collection")

func check_paging() -> void:
	var tray:=g.tray
	events.clear()
	var initial:=tray.choices.duplicate()
	g.pointer_down(1,Vector2(172,281))
	g.pointer_up(1,Vector2(177,285))
	verify(tray.choices==Game.Tray.BATCHES[1],"tap with finger drift missed page")
	verify(events==[Feedback.PAGE],"page sound")
	for page in [2,3,4]:
		tap(Vector2(174,282))
		verify(tray.choices==Game.Tray.BATCHES[page],"wrong ore page")
	g.pointer_down(1,tray.rocks[0].center)
	g.pointer_up(1,Vector2(135,67))
	verify(tray.batch_index==3 and tray.picked<0,"swipe selected a stone")
	tap(Vector2(159,19))
	advance(25)
	verify(tray.mode==Game.Tray.Mode.BOX,"expanded box icon missed")
	tap(Game.Tray.Case.ICON)
	advance(25)
	verify(tray.ready_for_ore() and tray.batch_index==3,"case changed ore group")
	tap(Vector2(185,303))
	tap(Vector2(185,303))
	verify(tray.choices==initial,"page wrap refilled harvested ore")
	tap(Vector2(18,272))
	verify(tray.batch_index==4,"previous page missed")
	g.pointer_down(1,Vector2(161,156))
	g.pointer_up(1,Vector2(55,156))
	verify(tray.choices==initial and tray.picked<0,"swipe did not wrap")
	# Simulate interleaved saves without changing the live collection.
	var mixed:=Game.Tray.new()
	for k in [5,6,20,12,7,8,10,9,11]:
		mixed.archive.entries.append([k])
	mixed.restore_pool()
	verify(mixed.batch_index==2 and mixed.pool==[13,14,15,16,17],"incorrect interleaved restore")
	verify(mixed.adjacent_page(2,-1)==0 and not mixed.ore_pages[3].has(20),"empty page not skipped")
	verify(mixed.preview_pool(13)==[14,15,16,17] and mixed.pool.has(13),"preview spent stone")
	mixed.jewel_case.cover.free()
	mixed.jewel_case.free()
	mixed.free()

func check_hold(already_held:bool) -> void:
	if not already_held:
		g.pointer_down(1,Vector2(100,144))
		g.pointer_move(1,Vector2(150,130))
	advance(60)
	verify(g.stage==Stage.DONE and g.age>=Game.Tray.VIEW_TIME,"inspection paused time or collected early")
	verify(g.tray.rocks[-1].visible,"ore preview disappeared during inspection")
	g.pointer_move(1,Vector2(156,125))
	g.pointer_up(1,Vector2(156,125))
	verify(g.stage==Stage.CHOOSE and g.tray.mode==Game.Tray.Mode.STORE,"late release delayed the case")

func check_optional_hint() -> void:
	var sample:Game=load("res://workshop/christmas.tscn").instantiate()
	sample.test_mode=true
	root.add_child(sample)
	sample.set_process(false)
	for pass_index in 2:
		sample.reset(5,true,true,true)
		sample.stage=Stage.AIM
		sample.previous=sample.raw_pose(0.)
		sample.refresh()
		sample.cursor=Game.TARGETS[0]
		sample.perform()
		var prompted:=0
		for i in 300:
			sample.tick(1./30.)
			if sample.speed_hint_visible(): prompted+=1
			if sample.stage!=Stage.CUT: break
		verify(sample.stage==Stage.AIM and sample.hits.size()==1 and sample.grind_speed==2,"guide interfered with play")
		verify(prompted in range(39,45) if pass_index==0 else prompted==0,"speed prompt duration or replay")
	sample.queue_free()

func run() -> void:
	check_optional_hint()
	g=load("res://workshop/christmas.tscn").instantiate()
	g.test_mode=true
	root.add_child(g)
	g.set_process(false)
	g.sound.feedback_triggered.connect(func(kind:int): events.append(kind))
	g.haptics.pulse.connect(func(_strength:float):
		pulses+=1
		if g.stage==Stage.CUT: verify(g.grinder!=null and g.grinder.contact,"grinding pulse without contact")
		if g.stage==Stage.POLISH: verify(g.buff.contact,"polishing pulse without contact"))
	g.station.prepare_discs()
	verify(g.station.discs.size()==2,"grinding and polishing textures required")
	for disc in g.station.discs:
		var img:=disc.get_image()
		verify(img.get_size()==Vector2i(161,179),"missing glass lap rim")
		verify(img.get_pixel(80,80).a<.12 and img.get_pixel(110,50).a<.12,"glass obscures facets")
		verify(img.get_pixel(80,4).a>.98,"missing solid outer ring")
	verify(Prices.USD_CENTS.size()==Game.Piece.NAMES.size(),"missing auction lot")
	verify(Prices.full_fen(5)==15084000 and Prices.money(Prices.full_fen(5))=="¥15.08万","incorrect auction conversion")
	var examples:={0:"¥0",123400:"¥1,234",1000000:"¥1万",134080000:"¥1.34百万",1000000000:"¥1千万",10000000000:"¥1亿"}
	for amount in examples:
		verify(Prices.money(amount)==examples[amount],"incorrect currency format")
	for ch in "游戏估值拍卖参考¥万千百亿,.0123456789":
		verify(g.ui.art.font.has_char(ch.unicode_at(0)),"price glyph missing "+ch)
	for i in 31:
		play_round(i)
		if failures>0: break
	print("First-contact pulses checked: ",onsets)
	print("Workshop rounds: ",failures," failures")
	quit(1 if failures else 0)
