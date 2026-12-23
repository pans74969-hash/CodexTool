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

const GOLD := Color("dc9138")
const PALE := Color("ffdc87")
const TEAL := Color("197a72")
const NAVY := Color("243457")
var auto_start:=true
var freeze_pointer:=false

func setup(board: Game) -> void:
	w=board
	ui=w.ui
	w.pause_spin=0.

func sync() -> void:
	pass

func motion(_p: Vector2) -> void:
	# The host owns all gestures. Movement cancels the pending tap.
	pass

func accept_tap(time: float) -> bool:
	return time<.42

func tap(pos: Vector2) -> void:
	if w.stage==Stage.DONE:
		if pos.x<0. or pos.y>=260.:
			w.reset(w.kind if pos.x<108. else CHOICES[(CHOICES.find(w.kind)+1)%5])
		return
	if w.stage==Stage.AIM and pos.x>=0.: w.cursor=w.press_cursor
	if w.stage in [Stage.MINE,Stage.AIM,Stage.ROUGH]:
		w.perform(2)

func dial_start(step: int) -> float:
	return 1. if step in [2,3] else 0.

func readout() -> String:
	return "%d / 3"%(1+w.step/2)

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

func tap_button(word:String) -> void:
	var y:=265+roundi(sin(w.clock*4.))
	w.bevel(30,y+3,156,36,NAVY)
	w.bevel(30,y,156,36,TEAL)
	ui.label(word,y+24,16,Color.WHITE)
	star(47,y+17,4,PALE)
	star(169,y+17,4,PALE)

func backdrop() -> bool:
	if w.stage!=Stage.DONE: return false
	# A velvet display plinth replaces the wheel once the cut is finished.
	var c:=Vector2(108,103)
	for i in 24:
		var a:=i*TAU/24.+w.age*.1
		var v:=Vector2.from_angle(a)
		for j in range(61,70+i%3*5):
			var p:=(c+v*j).round()
			ui.box(int(p.x),int(p.y),1,1,Color("d6b881"))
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
		var p:=c+Vector2.from_angle(i*.785+.24)*77.
		star(roundi(p.x),roundi(p.y),2+roundi(1.8*sin(i*3.+w.age*5.)),GOLD)
	return true

func draw_ui() -> void:
	match w.stage:
		Stage.MINE,Stage.STRIKE:
			banner("宝石工坊")
			var first:=w.taps==0
			if w.stage==Stage.MINE:
				star(101,63,3+roundi(2.*sin(w.clock*4.)),Color.WHITE)
				star(113,72,2,PALE)
			ui.label("石头里藏着什么？" if first else "宝石露出来了！",225,17,INK)
			for i in 2:
				var x:=98+20*i
				diamond(x,244,6,NAVY)
				diamond(x,244,4,PALE if w.taps>i*2 else Art.PAPER)
			if w.stage==Stage.MINE: tap_button("轻点凿石" if first else "再凿一下")
			else: ui.label("围岩正在剥落",288,14,TEAL)
		Stage.LIFT,Stage.FREE:
			banner("取出原石")
			ui.label(Piece.NAMES[w.kind]+"原石",232,17,NAVY)
			ui.label("准备切削",261,13,TEAL)
		Stage.AIM,Stage.CUT:
			banner("精准切削" if w.saw!=null else "精准打磨")
			w.meter(true)
			if w.saw!=null and w.stage==Stage.CUT:
				ui.label("第 %d 刀"%maxi(1,w.saw.strokes+(0 if w.saw.detached or w.saw.returning else 1)),218,12,NAVY)
			for i in 3:
				var x:=84+i*24
				var k:=i*2
				diamond(x,297,7,NAVY)
				diamond(x,297,5,w.result_color(w.hits[k]) if w.hits.size()>k else PALE if w.step/2==i else Art.PAPER)
				if w.hits.size()>k and w.hits[k]==0: star(x,297,2,Color.WHITE)
			if w.stage==Stage.CUT and w.grinder!=null and w.grinder.contact:
				ui.box(108+roundi(w.grinder.edges.x),LAP,maxi(1,roundi(w.grinder.edges.y-w.grinder.edges.x)),1,PALE)
		Stage.ROUGH:
			banner("切削完成")
			ui.label("抛光后会有多亮？",246,15,NAVY)
			tap_button("一键抛光")
		Stage.POLISH:
			banner("宝石抛光")
			if w.buff.contact and w.buff.footprint.x<=w.buff.footprint.y:
				ui.polish_glint(w.front,LAP,w.buff.footprint,w.buff.progress)
			ui.label("抛光中",249,16,TEAL)
			w.bevel(33,269,150,10,NAVY)
			ui.box(36,272,roundi(144.*w.buff.progress),4,PALE)
		Stage.DONE:
			banner("成品鉴赏")
			ui.label(Piece.SHAPES[w.kind]+" · "+Piece.NAMES[w.kind],225,17,NAVY)
			var score:=w.hits.count(0)
			var grade:="完美切工" if score==6 else "出色切工" if score>=4 else "普通切工" if score>=2 else "有待打磨"
			ui.label(grade,250,14,TEAL)
			for s in [-1,1]: star(108+s*44,244,4,GOLD)
			w.bevel(14,270,90,34,BLUE)
			w.bevel(112,270,90,34,TEAL)
			w.text_at(59,292,"重新制作",13,Color.WHITE)
			w.text_at(157,292,"下一颗",13,Color.WHITE)
