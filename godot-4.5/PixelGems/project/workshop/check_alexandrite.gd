extends SceneTree
const Game=preload("res://workshop/grind.gd")
var g:Game
var failures:=0
func _initialize() -> void:
	run.call_deferred()

func verify(ok:bool,label:String) -> void:
	if not ok:
		push_error(label)
		failures+=1

func wait_steps(n:int) -> void:
	for j in n: g.tick(.04)

func tap(pos:Vector2) -> void:
	g.pointer_down(1,pos)
	g.pointer_up(1,pos)
	wait_steps(17)

func drag(dx:float,dy:float) -> void:
	var from:=Vector2(106,100)
	g.pointer_down(1,from)
	g.pointer_move(1,from+Vector2(dx,dy))
	g.pointer_up(1,from+Vector2(dx,dy))

func swipe(distance:float, cancel:=false) -> void:
	var from:=Vector2(160,165)
	g.pointer_down(1,from)
	for i in range(1,7):
		g.pointer_move(1,from-Vector2(distance*i/6.,0.))
		g.tick(.04)
	g.pointer_up(1,from-Vector2(distance,0.),cancel)

func check_contact(axis:Vector3,height:float) -> void:
	var lap:=Game.Station.LAP
	verify((g.orientation*axis).is_equal_approx(Vector3.BACK) and lap.y==Vector3.BACK,"facet not square to camera")
	var scale:float=g.mat.get_shader_parameter("scale_px")
	verify(absf(g.station.distance-height*scale/g.station.projection)<.01,"detached or buried contact")
	var center:Vector2=g.get_node("Stone").position+Vector2(86,84)
	verify(center==Game.Station.REST and g.station.projection>1.,"wrong axial feed")
	var active:int=g.mat.get_shader_parameter("lap_face")
	verify(active==(g.grinder.face if g.grinder else g.buff.order[g.buff.index]),"wrong lit facet")
	var points:=g.piece.hull if g.grinder else g.buff.hull
	for v in points:
		var q:=lap.transposed()*g.orientation*v*(scale/g.station.projection)
		q*=Game.Station.FOCAL/(Game.Station.LENS_DISTANCE+g.station.distance-minf(q.y,g.station.distance))
		verify(Vector2(q.x,q.z+center.y-Game.Station.CENTER.y).length()<=Game.Station.RADIUS,"contact outside disc")

func run() -> void:
	g=load("res://workshop/christmas.tscn").instantiate()
	g.test_mode=true
	root.add_child(g)
	g.set_process(false)
	wait_steps(65)
	verify(g.ruby.center==Vector2(108,193) and g.ruby.tip==Vector2(87,145),"unexpected opening composition")
	verify(g.ruby.taps==0 and g.stage==Game.Stage.MINE,"idle hint struck the rock")
	verify(g.page.specimen_title()=="云母片岩" and g.page.specimen_formula()=="白云母  KAl2(AlSi3O10)(OH)2","incorrect host label")
	for ch in g.page.specimen_formula():
		verify(g.ui.art.font.has_char(ch.unicode_at(0)),"missing formula glyph "+ch)
	for i in 12:
		drag(30.,-10.)
		var tip:=g.ruby.tip
		verify(g.ruby.pick(tip).get("id",-1)==0 and g.ruby.pick(tip-Vector2(0,3)).is_empty(),"chisel off upper edge")
		verify(tip.y>=g.ruby.BENCH_TOP,"not enough room to swing")
	verify(g.ruby.taps==0 and g.orbit!=Basis.IDENTITY,"drag registered as a tap")
	var rotated_tip:=g.ruby.tip
	tap(rotated_tip)
	verify(g.ruby.taps==1 and g.ruby.tip==rotated_tip,"failed to strike after rotating")
	g.replay()
	for imperfect in [false,true]:
		var initial:=g.piece
		var rough:=initial.hull
		var cut:=initial.vertices(initial.finish,false)
		verify(initial.kind==Game.Piece.ALEXANDRITE and g.ruby!=null and g.stage==Game.Stage.MINE,"wrong specimen")
		verify(g.mat.get_shader_parameter("lamplight")==0.,"unexpected lighting")
		for f in initial.raw:
			var axis:=Vector3(f.x,f.y,f.z)
			verify(initial.reach(cut,axis)<=f.w+.0001,"oval exceeds rough")
		verify(g.ruby.pick(g.ruby.tip).get("id",-1)==0 and g.ruby.pick(g.ruby.tip-Vector2(0,3)).is_empty(),"chisel not on upper edge")
		verify(not g.ruby.fine and g.ruby.taps==0,"hidden tool selected")
		var point:=Vector2(90,181) if imperfect else g.ruby.tip
		for j in 4:
			tap(point)
			if j<3:
				verify(not g.ruby.splitting and g.ruby.trace_to>g.ruby.trace_from,"crack did not grow before fourth strike")
			verify(g.ruby.tip==point and g.ruby.taps==j+1,"wrong point or strike count")
		wait_steps(9)
		verify(g.ruby.revealed and g.ruby.splitting and g.ruby.spread>.95,"missing split")
		verify(not g.fall.splinters.is_empty(),"no flying flakes on landing")
		wait_steps(8)
		verify(g.fall.splinters.is_empty() and g.fall.dust.is_empty(),"debris remained beside the two halves")
		wait_steps(64)
		verify(g.stage==Game.Stage.MINE and g.ruby.shell.opened and g.ruby.taps==4,"missing manual release")
		verify(g.page.specimen_title()=="云母片岩" and g.page.specimen_formula()=="白云母  KAl2(AlSi3O10)(OH)2","premature mineral change")
		var socket:=g.ruby.shell.halves[1].node.transform
		verify(socket==g.ruby.shell.crystal.transform,"crystal left socket too early")
		drag(-40.,2.)
		verify(g.ruby.shell.halves[1].node.transform==socket,"drag displaced the seat")
		var bar:=g.ruby.pry
		verify(bar!=null and bar.step==0,"no bar at the seam")
		tap(bar.grip_point())
		verify(g.stage==Game.Stage.MINE and bar.step==1 and bar.seated==1.,"blade did not seat")
		verify(g.ruby.shell.crystal.transform==socket and g.ruby.taps==4,"inserting the tool hit the crystal")
		var support:=bar.pivot
		var last_peak:=0.
		for i in 3:
			var grip:=bar.grip_point()
			g.pointer_down(1,grip)
			g.pointer_up(1,grip)
			var peak:=0.
			var pressed:=false
			for frame in 60:
				if g.stage!=Game.Stage.STRIKE: break
				g.tick(1./120.)
				peak=maxf(peak,bar.rise)
				pressed=pressed or bar.grip_point().y>grip.y+3.
				if i<2 or frame<27:
					verify(bar.rise<2. and bar.shift.length()<1.5,"crystal lifted before release")
					verify(g.ruby.shell.halves[1].node.transform==socket,"prying moved the rock")
			verify(bar.pivot==support and pressed,"handle did not press on its fulcrum")
			verify(g.ruby.taps==4 and g.ruby.chips==0,"lever triggered a hammer impact")
			if i<2:
				verify(peak>last_peak,"second attempt did not loosen the crystal")
				last_peak=peak
				verify(peak>.5 and peak<2.,"expected only a small movement")
				verify(g.stage==Game.Stage.MINE and g.page.specimen_title()=="云母片岩","early release")
				verify(bar.grip_point()==grip and g.ruby.shell.crystal.transform==socket,"failed press left a gap")
				wait_steps(22)
				verify(bar.step==i+2 and bar.rise==0.,"auto pry")
			else:
				verify(peak>20.,"missing final release")
		verify(g.stage==Game.Stage.LIFT and bar.step==4 and bar.released(),"fourth tap did not release")
		verify(g.page.specimen_title()=="亚历山大变石原石" and g.page.specimen_formula()=="BeAl2O4","wrong label after extraction")
		var start_y:float=g.get_node("Stone").position.y
		var apex:=start_y
		verify(g.fall.splinters.size()==6,"missing release flakes")
		for frame in 15:
			g.tick(.04)
			var height:float=g.get_node("Stone").position.y
			apex=minf(apex,height)
			if frame==0: verify(height<=start_y-13.,"release stalled")
			if frame==2: verify(g.mat.get_shader_parameter("release_light")>.9,"missing reflection")
		verify(apex<start_y-46. and apex> -30.,"unexpected flight arc")
		verify(g.get_node("Stone").position+Vector2(86,84)==Game.Station.REST,"missed working position")
		verify(g.mat.get_shader_parameter("release_light")==0.,"reflection stuck")
		verify(g.stage==Game.Stage.AIM and not g.ruby.layer.visible,"no overhead lap")
		verify(g.page.specimen_title()=="亚历山大变石原石","wrong rough name")
		verify(initial.hull==rough and g.fall.splinters.is_empty() and g.fall.dust.is_empty(),"damaged blank or debris")
		var meter:=Vector2(108,268)
		g.pointer_down(1,meter)
		g.pointer_up(1,meter,true)
		swipe(55.)
		verify(g.stage==Game.Stage.AIM and g.hits.is_empty(),"drag or cancelled tap scored")
		var prev:=g.cursor
		var bounced:=false
		for frame in 185:
			g.tick(.016)
			if g.cursor<prev: bounced=true
			prev=g.cursor
		verify(bounced and g.cursor>0.,"needle did not reverse")
		for step in 4:
			verify(g.step==step,"wrong step")
			var seen:Dictionary={}
			var zone:=g.target_zone()
			verify(g.deviation(zone.x/172.)==0. and g.deviation(zone.y/172.)==0.,"excluded target boundary")
			verify(g.deviation((zone.x-1)/172.)<0. and g.deviation((zone.y+1)/172.)>0.,"wrong sides")
			var outcome:=1 if imperfect and step==1 else -1 if imperfect and step==3 else 0
			var goal:=.91 if outcome==1 else .13 if outcome==-1 else float(g.TARGETS[step%g.TARGETS.size()])
			for frame in 190:
				if absf(g.cursor-goal)<.012: break
				g.tick(.016)
			var stopped:=g.cursor
			var target:=meter if step%2==0 else Vector2(155,164)
			g.pointer_down(1,target)
			wait_steps(6)
			verify(g.cursor==stopped,"pointer slipped while held")
			g.pointer_up(1,target)
			verify(g.stage==Game.Stage.CUT and g.hits[step]==outcome,"wrong tap score")
			g.pointer_down(1,meter)
			g.pointer_up(1,meter)
			verify(g.hits.size()==step+1 and g.cursor==stopped,"double tap or moving result")
			var contacts:=0
			for frame in 460:
				if g.stage!=Game.Stage.CUT: break
				g.tick(.016)
				if g.grinder and g.grinder.contact:
					seen[g.grinder.face]=true
					verify(initial.groups[g.grinder.face]==step,"wrong group")
					check_contact(g.grinder.axis,g.grinder.height)
					contacts+=1
			verify(contacts>0 and seen.size()>1,"expected several consecutive contacts")
		verify(g.stage==Game.Stage.ROUGH and g.hits.count(0)==(2 if imperfect else 4),"wrong score")
		verify(g.page.specimen_title()=="亚历山大变石半成品" and g.page.specimen_formula()=="BeAl2O4","wrong pre-polish name")
		var planes:=initial.cuts.duplicate()
		var limits:int=g.mat.get_shader_parameter("limit_count")
		verify((limits>0)==imperfect,"missing blank limits")
		var exact:=true
		for i in initial.faces:
			if absf(planes[i].w-initial.finish[i].w)>.0001: exact=false
		verify(exact!=imperfect,"lost deviations")
		swipe(-28.)
		swipe(55.)
		verify(g.stage==Game.Stage.ROUGH,"drag started polishing")
		g.pointer_down(1,Game.Station.REST)
		g.pointer_up(1,Game.Station.REST,true)
		verify(g.stage==Game.Stage.ROUGH,"cancel started polishing")
		tap(Game.Station.REST)
		verify(g.stage==Game.Stage.POLISH and g.buff.elapsed>0.,"tap did not start polishing")
		for i in 450:
			if g.stage!=Game.Stage.POLISH: break
			g.tick(.016)
			if g.buff.contact:
				var axis:=initial.normal(g.buff.order[g.buff.index])
				check_contact(axis,initial.reach(g.buff.hull,axis))
		verify(g.stage==Game.Stage.DONE and g.buff.gloss.count(1.)==initial.faces,"polishing unfinished")
		verify(g.page.specimen_title()=="亚历山大变石" and g.page.specimen_formula()=="BeAl2O4","missing exhibit label")
		tap(Vector2(108,24))
		wait_steps(50)
		verify(g.stage==Game.Stage.DONE and g.mat.get_shader_parameter("lamplight")==0.,"tap changed exhibit")
		g.set_hidden(true)
		var saved:=g.age
		wait_steps(25)
		verify(saved==g.age,"time advanced while hidden")
		g.set_hidden(false)
		drag(28.,-12.)
		verify(g.orbit!=Basis.IDENTITY,"rotation failed")
		verify(g.piece==initial and g.mat.get_shader_parameter("planes")==planes and g.mat.get_shader_parameter("limit_count")==limits,"swapped result")
		print("Alexandrite / imperfect ",imperfect," planes ",initial.faces," hits ",g.hits," chips ",g.ruby.chips)
		g.pointer_down(1,Vector2(108,288))
		g.pointer_up(1,Vector2(108,179))
		verify(g.stage==Game.Stage.MINE and g.ruby.chips==0,"failed to replay")
		verify(g.page.specimen_title()=="云母片岩" and g.page.specimen_formula()=="白云母  KAl2(AlSi3O10)(OH)2","stale label after replay")
	g.christmas_entry=false
	tap(Vector2(14,12))
	verify(g.kind==0 and not g.station,"back to selection")
	tap(Vector2(168,276))
	verify(g.kind==Game.Piece.ALEXANDRITE and g.ruby!=null,"missing workshop entry")
	print("Alexandrite: ",failures," failures")
	quit(1 if failures else 0)
