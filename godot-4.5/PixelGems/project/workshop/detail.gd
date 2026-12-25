extends Node2D

const Game = preload("res://workshop/grind.gd")
const Stage = Game.Stage
const Piece = Game.Piece
const Prices=preload("res://workshop/auction_prices.gd")
const Art = Game.Art
const Grinder = Game.Grinder
const INK = Game.INK
const BLUE = Game.BLUE
const DIM = Game.DIM
const ROSE = Game.ROSE
const JADE = Game.JADE
const LAP = Game.LAP
const CHOICES = Game.CHOICES
var w: Game
var ui: Game.Bench
var icons: Array[ColorRect]=[]
var slots:=5
var options:=CHOICES.duplicate()
var web_label:=false
var last_title:="-"
var last_amount:=-1
var last_speed:=-1
var last_infinite:=false
var last_mode_visible:=false
var last_speed_hint:=false
var last_vibration:=-1

func slot_x(i:int) -> int:
	return 28+40*i if slots==5 else 18+30*i

func setup(board: Game) -> void:
	w=board
	web_label=w.christmas_entry and OS.has_feature("web") and JavaScriptBridge.eval("typeof window.gemLabel==='function'")
	if not w.standalone: options.append(Piece.ALEXANDRITE)
	slots=5 if w.standalone else options.size()+1
	ui=w.ui
	for i in options.size():
		var icon := ColorRect.new()
		var glass := ShaderMaterial.new()
		glass.shader = w.mat.shader
		Piece.configure(glass,options[i])
		glass.set_shader_parameter("view_to_cut",Basis(Vector3.RIGHT,.25))
		glass.set_shader_parameter("scale_px",56.)
		glass.set_shader_parameter("phase",1.)
		icon.size = Vector2(34,30)
		icon.position = Vector2(slot_x(i)-17,258)
		icon.material = glass
		icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(icon)
		icons.append(icon)

func sync() -> void:
	for icon in icons:
		icon.visible=not w.ruby and w.stage in [Stage.MINE,Stage.STRIKE] or (w.standalone and w.stage==Stage.FREE)

func tap(pos: Vector2) -> void:
	if w.station and not w.christmas_entry and pos.x>=0. and pos.x<100. and pos.y<47.:
		w.reset(0)
		return
	if w.station and w.stage==Stage.DONE: return
	if not w.station and Game.RESET.has_point(pos):
		w.replay()
		return
	if w.ruby and w.stage==Stage.MINE:
		w.perform(1,pos)
		return
	if w.stage==Stage.MINE or (w.standalone and w.stage==Stage.FREE):
		if pos.y>=252.:
			for i in slots:
				if absf(pos.x-slot_x(i))<=(20. if slots==5 else 15.):
					if i==options.size(): w.mystery()
					elif options[i]==Piece.ALEXANDRITE: w.start_alexandrite()
					else: w.reset(options[i])
					return
			return
	if w.stage==Stage.DONE and not w.preview:
		if pos.y>=270. and pos.x>108.:
			w.next_stone()
		elif pos.y>=270. or pos.x<0.: w.replay()
		return
	w.perform(1,pos)

func motion(p: Vector2) -> void:
	var delta:=p-w.last_point
	w.last_point=p
	if w.station:
		if w.speed_hit(w.pressed_at): return
		if w.stage==Stage.AIM and w.pressed_at.y>=241.: return
		if w.stage==Stage.MINE and w.ruby.shell.opened: return
		if w.stage==Stage.DONE and w.pressed_at.y>=241.: return
	if w.stage not in [Stage.MINE,Stage.FREE,Stage.AIM,Stage.ROUGH,Stage.DONE]: return
	var yaw:=Basis(Vector3(0,1,0),delta.x*.021)
	var pitch:=Basis(Vector3.RIGHT,-delta.y*.021)
	w.orbit=(yaw*pitch*w.orbit).orthonormalized()
	if w.ruby and w.stage==Stage.MINE:
		w.ruby.rotate()
		w.ruby.touched=false
	w.pause_spin=1.8
	w.refresh()

# The rock is a mixture. Identify the mineral whose formula is shown.
const GEM_FORMULAS:=Piece.GEM_FORMULAS

func in_host() -> bool:
	return w.stage in [Stage.MINE,Stage.STRIKE]

func specimen_title() -> String:
	if w.stage==Stage.CHOOSE:
		var k:=w.tray.inspecting_kind()
		return Piece.NAMES[k] if k>=0 else ""
	if in_host(): return Piece.HOSTS[w.kind]
	var gem:String=Piece.NAMES[w.kind]
	match w.stage:
		Stage.LIFT,Stage.FREE,Stage.AIM,Stage.CUT: return gem+"原石"
		Stage.ROUGH,Stage.POLISH: return gem+"半成品"
	return gem

func specimen_formula() -> String:
	if w.stage==Stage.CHOOSE:
		var k:=w.tray.inspecting_kind()
		return GEM_FORMULAS[k] if k>=0 else ""
	if in_host(): return Piece.HOST_MINERALS[w.kind]+"  "+Piece.HOST_FORMULAS[w.kind]
	return GEM_FORMULAS[w.kind]

func price_fen() -> int:
	if w.stage==Stage.CHOOSE:
		var selected:=w.tray.inspecting_kind()
		return Prices.full_fen(selected) if selected>=0 else -1
	if in_host(): return -1
	if w.wave:
		var count:int=w.wave.bands.size()
		var completed:int=w.step*count+w.cut_sections*w.wave.completed
		return Prices.value(w.kind,completed,w.piece.sections*count)
	return Prices.value(w.kind,w.step,w.piece.sections)

func specimen_label(title:String,formula:String,amount:String,caption:String) -> void:
	var font:=ui.art.font
	var y:=20
	var title_size:=14
	var inspecting:=w.stage==Stage.CHOOSE
	var title_width:=Game.Tray.ICON_HIT.position.x-15. if inspecting else 113.
	while title_size>10 and not amount.is_empty() and font.get_string_size(title,HORIZONTAL_ALIGNMENT_LEFT,-1,title_size).x>title_width:
		title_size-=1
	w.front.draw_string(font,Vector2(13,y),title,HORIZONTAL_ALIGNMENT_LEFT,-1,title_size,INK)
	if inspecting and not amount.is_empty():
		# Keep the full close target free, including the pressed state.
		w.front.draw_string(font,Vector2(0,262),amount,HORIZONTAL_ALIGNMENT_CENTER,216,14,JADE)
		w.front.draw_string(font,Vector2(0,277),caption,HORIZONTAL_ALIGNMENT_CENTER,216,10,DIM)
	elif not amount.is_empty():
		var ink:=Color("94521f") if caption=="游戏估值" else JADE
		w.front.draw_string(font,Vector2(128,y),amount,HORIZONTAL_ALIGNMENT_RIGHT,75,12,ink)
		w.front.draw_string(font,Vector2(153,y+16),caption,HORIZONTAL_ALIGNMENT_RIGHT,50,10,DIM)
	# The bundled font has no dedicated subscript glyphs.
	var x:=13.
	var prev:=""
	for ch in formula:
		var sub:bool=ch.is_valid_int() and prev!="·"
		prev=ch
		var compact:=formula.length()>24 or (not amount.is_empty() and formula.length()>17)
		var size:=(6 if sub else 8) if compact else (9 if sub else 13)
		w.front.draw_string(font,Vector2(x,y+20 if sub else y+17),ch,HORIZONTAL_ALIGNMENT_LEFT,-1,size,BLUE)
		x+=roundf(font.get_string_size(ch,HORIZONTAL_ALIGNMENT_LEFT,-1,size).x)

func draw_ui() -> void:
	if w.station:
		if w.at_wheel() and not w.free_action(): w.station.wheel(w.front,w.buff!=null)
		var title:=specimen_title()
		var formula:=specimen_formula()
		var fen:=price_fen()
		var amount:=Prices.money(fen) if fen>=0 else ""
		var caption:="拍卖参考" if w.stage==Stage.CHOOSE or w.step==w.piece.sections else "游戏估值"
		if web_label:
			var speed:=w.grind_speed if w.speed_visible() else 0
			var mode_visible:=w.infinite_visible()
			var guide:=w.speed_hint_visible()
			var vibration:=int(w.haptics.enabled) if w.vibration_visible() else -1
			if vibration!=last_vibration or guide!=last_speed_hint or mode_visible!=last_mode_visible or title!=last_title or fen!=last_amount or speed!=last_speed or last_infinite!=w.unlimited:
				last_vibration=vibration
				var args:=JSON.stringify([title,formula,amount,caption,speed,w.unlimited,mode_visible,mode_visible and not last_mode_visible and w.unlock_age<.1,w.stage==Stage.CHOOSE,guide,vibration])
				JavaScriptBridge.eval("window.gemLabel?.(...%s)"%args)
				last_speed_hint=guide
				last_title=title
				last_amount=fen
				last_speed=speed
				last_infinite=w.unlimited
				last_mode_visible=mode_visible
		elif not title.is_empty(): specimen_label(title,formula,amount,caption)
		if not web_label and w.speed_visible():
			w.station.speed_switch(w.front,w.speed_rect().get_center(),w.grind_speed,w.unlimited,w.infinite_visible())
		if not web_label and w.infinite_visible():
			w.station.mode_switch(w.front,w.infinite_rect().get_center(),w.unlimited,w.unlock_age,w.infinity_phase)
		if not web_label and w.vibration_visible():
			w.station.vibration_switch(w.front,w.vibration_rect().get_center(),w.haptics.enabled)
		if w.stage==Stage.CHOOSE:
			if w.pointer==-2 and w.tray.ready_for_ore():
				var index:=int(w.station.idle/3.)%w.tray.rocks.size()
				w.station.hint(w.front,w.tray.rocks[index].center+Vector2(7,2))
			return
		if w.case_available(): w.tray.jewel_case.draw_icon(w.front)
		if not w.free_action() and w.stage in [Stage.AIM,Stage.CUT]:
			w.meter()
			if not web_label and w.speed_hint_visible():
				w.station.draw_tap(w.front,Game.Station.SPEED_HIT.get_center()+Vector2(6,7),w.speed_hint_time)
			return
		if w.pointer!=-2: return
		if w.stage==Stage.MINE and w.ruby.pry:
			w.station.hint(w.front,w.ruby.pry.grip_point())
		elif w.stage==Stage.MINE and w.ruby.taps==0:
			w.station.hint(w.front,w.ruby.tip)
		elif w.stage==Stage.ROUGH or (w.unlimited and w.stage==Stage.AIM):
			w.station.hint(w.front,Game.Station.REST)
		return
	elif w.stage==Stage.DONE:
		banner("成品鉴赏")
	else:
		var idx:=0 if w.stage<=Stage.STRIKE else 1 if w.stage<=Stage.FREE else 2 if w.stage<=Stage.CUT else 3
		for i in 4:
			var x:=26+40*i
			w.text_at(x,18,["凿石","取石","切削" if w.saw!=null else "打磨","抛光"][i],12,INK if i==idx else DIM)
			if w.stage not in [Stage.MINE,Stage.STRIKE]:
				ui.box(x-15,24,30,2,JADE if i<idx else BLUE if i==idx else Art.RULE)
		w.text_at(192,18,"重来",11,BLUE)
	if w.ruby and w.stage in [Stage.MINE,Stage.STRIKE]:
		w.ruby.draw_ui()
	elif w.stage==Stage.MINE or w.stage==Stage.STRIKE or (w.standalone and w.stage==Stage.FREE):
		if w.stage==Stage.FREE:
			ui.label(Piece.NAMES[w.kind]+"原石",220,16,INK)
			ui.label("轻点开始打磨",241,12,BLUE)
		else:
			var hidden:=w.enclosed and w.taps==0
			var label: String="石头里藏着什么？" if hidden else "%s · %s"%[Piece.HOSTS[w.kind],Piece.NAMES[w.kind]]
			ui.label(label,219,14,INK)
			var text:=w.seam.prompt() if w.orbit.is_equal_approx(Basis.IDENTITY) else "轻点回正 · 拖动观察"
			ui.label(text,243,12,BLUE)
		ui.box(12,250,192,1,Art.RULE)
		for i in slots:
			var x:=slot_x(i)
			var hidden:=i==options.size()
			var chosen: bool=w.enclosed if hidden else not w.enclosed and options[i]==w.kind
			if hidden: draw_mystery(x)
			var label:String="藏石" if hidden else Piece.NAMES[options[i]]
			if not hidden and options[i]==Piece.ALEXANDRITE:
				label="变石"
				star(x+10,260,3,GOLD)
			w.text_at(x,302,label,10 if slots==7 else 11,INK if chosen else DIM)
			if chosen: ui.box(x-14,308,28,2,BLUE)
	elif w.stage==Stage.FREE or w.stage==Stage.LIFT:
		ui.label(Piece.NAMES[w.kind]+"原石",224,17,INK)
		if w.ruby:
			var report:="晶体完好" if not w.ruby.chips else "崩角 %d 处"%w.ruby.chips
			ui.label("取石 %d 锤 · "%w.ruby.taps+report,246,12,JADE if not w.ruby.chips else ROSE)
		else: ui.label("取石 %d 锤 · 精准 %d 次"%[w.seam.blows,w.seam.precise] if w.seam.blows else "围岩已剥离",246,12,JADE)
		if w.stage==Stage.FREE: w.button("开始打磨")
	elif w.stage in [Stage.AIM,Stage.CUT]:
		w.meter()
	elif w.stage==Stage.ROUGH:
		ui.label(Piece.NAMES[w.kind]+" · 粗磨完成",246,14,INK)
		w.button("一键抛光")
	elif w.stage==Stage.POLISH:
		if w.buff.contact and w.buff.footprint.x<=w.buff.footprint.y:
			ui.polish_glint(w.front,LAP,w.buff.footprint,w.buff.gloss[w.buff.order[w.buff.index]])
		ui.label("逐面抛光",252,15,INK)
		ui.box(30,268,156,6,Art.RULE)
		ui.box(30,268,roundi(w.buff.progress*156.),6,BLUE)
		ui.label("%d / %d 面"%[mini(w.buff.index+1,w.buff.total),w.buff.total],295,12,DIM)
	elif w.stage==Stage.DONE:
		ui.label(Piece.SHAPES[w.kind]+" · "+Piece.NAMES[w.kind],228,16,INK)
		if w.preview: w.button("重播抛光")
		else:
			var perfect:=w.hits.count(0)==w.piece.sections and (not w.ruby or not w.ruby.chips)
			var score:="命中 %d   欠磨 %d   过磨 %d"%[w.hits.count(0),w.hits.count(-1),w.hits.count(1)]
			ui.label("全部命中 · 完美无损" if perfect else score,248,12,JADE if perfect else INK)
			ui.label("原石崩角 %d 处"%w.ruby.chips if w.ruby and w.ruby.chips else "拖动旋转",265,10,DIM)
			w.bevel(14,277,90,31,BLUE)
			w.bevel(112,277,90,31,TEAL)
			w.text_at(59,297,"重新制作",13,Color.WHITE)
			w.text_at(157,297,"下一颗",13,Color.WHITE)
var auto_start:=false
var freeze_pointer:=true

func accept_tap(_time: float) -> bool:
	return true

const GOLD := Color("dc9138")
const PALE := Color("ffdc87")
const TEAL := Color("197a72")
const NAVY := Color("243457")
func star(x:int,y:int,r:int,c:Color) -> void:
	ui.box(x-r,y,2*r+1,1,c)
	ui.box(x,y-r,1,2*r+1,c)
	if r>2:
		ui.box(x-1,y-1,3,3,c)
		ui.box(x,y,1,1,Color.WHITE)

func diamond(x:int,y:int,r:int,c:Color) -> void:
	for j in range(-r,r+1):
		var width:=r-absi(j)
		ui.box(x-width,y+j,width*2+1,1,c)

func banner(title:String) -> void:
	ui.label(title,23,16,NAVY)
	for s in [-1,1]:
		var x:=108+51*int(s)
		star(x,16,4,GOLD)
		ui.box(17 if s<0 else 168,16,31,1,Color("b8a280"))
		ui.box(15 if s<0 else 199,15,2,3,GOLD)

func backdrop() -> bool:
	if w.stage!=Stage.DONE: return false
	# A velvet display plinth replaces the wheel once the cut is finished.
	var reveal:=smoothstep(0.,.72,w.age)
	var c:=Vector2(108,98)
	var halo:=Color("d6b881")
	halo.a=.35+.65*reveal
	for i in 24:
		var a:=i*TAU/24.+w.age*.1
		var v:=Vector2.from_angle(a)
		for j in range(62,65+roundi((6+i%3*4)*reveal)):
			var p:=(c+v*j).round()
			ui.box(int(p.x),int(p.y),1,1,halo)
	ui.oval(108,195,69,7,Color("c1c0c6"))
	ui.oval(108,188,63,13,INK)
	ui.box(45,179,127,10,INK)
	ui.oval(108,187,61,12,NAVY)
	ui.box(47,177,123,11,NAVY)
	ui.oval(108,182,62,13,GOLD)
	ui.oval(108,179,63,14,INK)
	ui.oval(108,179,61,12,PALE)
	ui.oval(108,179,58,10,BLUE)
	ui.oval(108,179,44,7,NAVY)
	ui.oval(108,179,22,4,INK)
	for i in 8:
		var p:=c+Vector2.from_angle(i*.785+.24)*(63.+14.*reveal)
		star(roundi(p.x),roundi(p.y),2+roundi(1.8*sin(i*3.+w.age*5.)),GOLD)
	return true



func readout() -> String:
	return "%d / %d"%[w.step+1,w.piece.sections]

func dial_start(step: int) -> float:
	return 0. if step%2==0 else 1.

func draw_mystery(x:int) -> void:
	# A little piece of matrix with a gold question mark.
	for y in range(-11,12):
		var left: int=x-14+maxi(0,-y-2)+maxi(0,y-4)
		var right: int=x+14-maxi(0,-y-5)-maxi(0,y-2)
		ui.box(left,273+y,right-left+1,1,INK)
		if absi(y)==11: continue
		ui.box(left+1,273+y,right-left-1,1,Color("434563"))
		ui.box(left+1,273+y,right-left-5,1,Color("747c99") if y<5 else Color("5b5f7d"))
		ui.box(left+1,273+y,3,1,Color("c4c4d2") if y<0 else Color("969eb5"))
	for r in [Rect2i(-4,-7,8,2),Rect2i(-5,-5,3,3),Rect2i(2,-5,3,5),Rect2i(0,-1,4,2),Rect2i(-1,0,3,3),Rect2i(-1,5,3,3)]:
		ui.box(x+r.position.x,274+r.position.y,r.size.x,r.size.y,INK)
		ui.box(x+r.position.x,273+r.position.y,r.size.x,r.size.y,Color("ffe08a"))
