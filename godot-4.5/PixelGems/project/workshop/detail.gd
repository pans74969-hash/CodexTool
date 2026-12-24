extends Node2D

const Game = preload("res://workshop/grind.gd")
const Stage = Game.Stage
const Piece = Game.Piece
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

func setup(board: Game) -> void:
	w=board
	ui=w.ui
	for i in CHOICES.size():
		var icon := ColorRect.new()
		var glass := ShaderMaterial.new()
		glass.shader = w.mat.shader
		Piece.configure(glass,CHOICES[i])
		glass.set_shader_parameter("view_to_cut",Basis(Vector3.RIGHT,.25))
		glass.set_shader_parameter("scale_px",56.)
		glass.set_shader_parameter("phase",1.)
		icon.size = Vector2(34,30)
		icon.position = Vector2(11+i*40,258)
		icon.material = glass
		icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(icon)
		icons.append(icon)

func sync() -> void:
	for icon in icons:
		icon.visible=w.stage in [Stage.MINE,Stage.STRIKE] or (w.standalone and w.stage==Stage.FREE)

func tap(pos: Vector2) -> void:
	if Game.RESET.has_point(pos):
		w.reset(w.kind)
		return
	if w.stage==Stage.MINE or (w.standalone and w.stage==Stage.FREE):
		if pos.y>=252. and pos.x>=8. and pos.x<208.:
			w.reset(CHOICES[int((pos.x-8.)/40.)])
			return
	if w.stage==Stage.DONE and not w.preview:
		if pos.y>=270. and pos.x>108.:
			w.reset(CHOICES[(CHOICES.find(w.kind)+1)%5])
		elif pos.y>=270. or pos.x<0.: w.reset(w.kind)
		return
	w.perform()

func motion(p: Vector2) -> void:
	var delta:=p-w.last_point
	w.last_point=p
	if w.stage not in [Stage.MINE,Stage.FREE,Stage.AIM,Stage.ROUGH,Stage.DONE]: return
	var yaw:=Basis(Vector3(0,1,0),delta.x*.021)
	var pitch:=Basis(Vector3.RIGHT,-delta.y*.021)
	w.orbit=(yaw*pitch*w.orbit).orthonormalized()
	w.pause_spin=1.8
	w.refresh()

func draw_ui() -> void:
	if w.stage==Stage.DONE:
		banner("成品鉴赏")
	else:
		var idx:=0 if w.stage<=Stage.STRIKE else 1 if w.stage<=Stage.FREE else 2 if w.stage<=Stage.CUT else 3
		for i in 4:
			var x:=26+40*i
			w.text_at(x,18,["凿石","取石","切削" if w.saw!=null else "打磨","抛光"][i],12,INK if i==idx else DIM)
			ui.box(x-15,24,30,2,JADE if i<idx else BLUE if i==idx else Art.RULE)
		w.text_at(192,18,"重来",11,BLUE)
	if w.stage==Stage.MINE or w.stage==Stage.STRIKE or (w.standalone and w.stage==Stage.FREE):
		if w.stage==Stage.FREE:
			ui.label(Piece.NAMES[w.kind]+"原石",220,16,INK)
			ui.label("轻点开始打磨",241,12,BLUE)
		else:
			ui.label("%s  ·  %s"%[Piece.HOSTS[w.kind],Piece.NAMES[w.kind]],220,15,INK)
			ui.label("轻点凿石 %d/4   ·   拖动旋转"%w.taps,241,12,BLUE)
		ui.box(12,250,192,1,Art.RULE)
		for i in 5:
			var x:=28+40*i
			var chosen: bool=CHOICES[i]==w.kind
			w.text_at(x,302,Piece.NAMES[CHOICES[i]],11,INK if chosen else DIM)
			if chosen: ui.box(x-14,308,28,2,BLUE)
	elif w.stage==Stage.FREE or w.stage==Stage.LIFT:
		ui.label(Piece.NAMES[w.kind]+"原石",224,17,INK)
		ui.label("拖动旋转原石" if w.stage==Stage.FREE else "围岩已剥离",246,12,JADE)
		if w.stage==Stage.FREE: w.button("开始打磨")
	elif w.stage in [Stage.AIM,Stage.CUT]:
		w.meter()
	elif w.stage==Stage.ROUGH:
		ui.label(Piece.NAMES[w.kind]+"  ·  粗磨完成",246,14,INK)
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
			var perfect:=w.hits.count(0)==Piece.STEPS
			var score:="命中 %d   欠磨 %d   过磨 %d"%[w.hits.count(0),w.hits.count(-1),w.hits.count(1)]
			ui.label("全部命中 · 完美无损" if perfect else score,248,12,JADE if perfect else INK)
			ui.label("拖动旋转",265,10,DIM)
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
	return "%d / 6"%(w.step+1)

func dial_start(step: int) -> float:
	return 0. if step%2==0 else 1.
