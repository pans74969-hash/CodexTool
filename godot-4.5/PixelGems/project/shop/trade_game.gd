extends "res://shop/sightline.gd"

const Book=preload("res://shop/trade_book.gd")
const MarketTray=preload("res://shop/trade_tray.gd")
const MarketDetail=preload("res://shop/trade_detail.gd")
const BUY:=Rect2(87,262,120,47)
const CANCEL:=Rect2(8,262,75,47)
const SELL:=Rect2(22,261,172,52)
const PAPER:=Color("ece9e3")
const MUTED:=Color("635d69")
const LOSS:=Color("a04351")
const GREEN:=Color("106753")
var book:=Book.new()
var trade_font:=SystemFont.new()
var hud:=Node2D.new()
var selected:=-1
var taking:=false
var pick_time:=0.
var receipt_time:=0.
var warn:=""
var locked:=false
var ui_finger:=-2
var ui_start:=Vector2.ZERO

func _ready() -> void:
	trade_font.font_names=PackedStringArray(["Microsoft YaHei","Noto Sans CJK SC","PingFang SC"])
	trade_font.font_weight=600
	if test_mode and book.path==Book.SAVE:book.path=""
	if not book.restore():
		locked=true
		warn="账本读取失败"
	tray=MarketTray.new()
	tray.hide()
	add_child(tray)
	move_child(tray,front.get_index())
	tray.setup(self)
	tray.feedback_requested.connect(sound.feedback)
	super()
	get_window().title="宝石工坊 · 原石买卖"
	grind_speed=3
	hud.z_index=20
	add_child(hud)
	hud.draw.connect(draw_market)
	if book.stock>=0:
		tray.batch_index=Book.ROWS.find(book.stock)/3
		reset(book.stock,true,true,true)
		sync_table()
		if not book.cuts.is_empty():restore_work()

func inspect_item(close:float) -> void:
	super(close)
	# Frame every row over the same clear part of the counter. Only the
	# camera pans, so the adjacent stones and their shadows move with it.
	var lens:=camera_model
	var focus:=pieces[focus_item].pivot
	var depth:float=(focus-lens.eye).dot(lens.forward)
	var pan:=smoothstep(0.,.74,close)
	lens.focal*=1.+.09*pan
	var delta:=lens.project(focus)-Vector2(108.,116.)
	lens.eye+=(Vector3.RIGHT*delta.x+lens.down*delta.y)*depth*pan/lens.focal

func arrange() -> void:
	super()
	# Both prices share one baseline, below the larger silhouette.
	for i in range(0,tray.rocks.size(),2):
		var a:=tray.rocks[i]
		var b:=tray.rocks[i+1]
		var edge:=maxf(a.center.y+a.extent.y,b.center.y+b.extent.y)
		var top:=maxf([76.,152.,227.][i/2],ceilf(edge)+1.)
		for item in [a,b]:
			item.label.position.y=top
			item.label.size.y=25.

func create_lode() -> Lode:
	if book.stock!=kind:return super()
	var ratio:=book.gem_scale(kind,book.exposed)
	# The wheel and its travel stay fixed. Fit the stock before applying
	# its size tier, so a large crystal cannot clip the wheel rim.
	piece.size_factor=ratio
	station.raw_scale*=ratio
	station.finish_scale*=ratio
	var ore:=Lode.new(self,book.rock_scale(kind,book.exposed),ratio)
	if book.exposed:ore.start_exposed()
	return ore

func show_page(_name:String) -> void:
	if page:return
	page_name="detail"
	page=MarketDetail.new()
	front.add_child(page)
	page.setup(self)

func restore_work() -> void:
	piece.cuts=book.cuts.duplicate()
	piece.shallow=book.shallow
	piece.set_rim(book.rim)
	mat.set_shader_parameter("planes",piece.cuts)
	step=book.deviations.size()
	for miss in book.deviations:hits.append(int(signf(miss)))
	previous=raw_pose(0.)
	station.arrival=.68
	if step<piece.sections:
		piece.hull=piece.vertices(piece.cuts,true,piece.rim)
		stage=Stage.AIM
		dial=page.dial_start(step)
		cursor=dial
		refresh()
		return
	piece.finish_grinding()
	if not book.polished:
		enter_rough()
		refresh()
		return
	station.fit_stock(piece.hull,true)
	exhibit_size=59.
	for v in piece.hull:exhibit_size=minf(exhibit_size,66./maxf(.01,v.length()))
	var gloss:=PackedFloat32Array()
	gloss.resize(96)
	gloss.fill(1.)
	mat.set_shader_parameter("cut_age",gloss)
	mat.set_shader_parameter("polish",1.)
	mat.set_shader_parameter("reveal",1.)
	stage=Stage.DONE
	age=1.
	refresh()

func vibration_visible() -> bool:
	return stage!=Stage.CHOOSE and stage!=Stage.DONE and super()

# In this mode a polished piece remains on the counter until the player
# accepts the offer. Never send sold stock to the original collection.
func collect_gem() -> void:pass
func replay() -> void:pass
func open_cellar() -> void:pass

func perform(batch:int=1,pos:=Vector2(-1,-1)) -> void:
	var cutting:=stage==Stage.AIM
	super(batch,pos)
	if cutting and stage==Stage.CUT:book.deviations.append(error)

func tick(dt:float) -> void:
	var before:=stage
	super(dt)
	if before!=stage and stage in [Stage.AIM,Stage.ROUGH,Stage.DONE]:
		warn="" if book.checkpoint(piece,stage==Stage.DONE) else "保存失败"

func _process(dt:float) -> void:
	super(dt)
	if suspended:return
	receipt_time=maxf(0.,receipt_time-dt)
	if selected>=0:pick_time+=dt
	if taking and focus_item<0:
		var p:=tray.rocks[selected].center
		selected=-1
		taking=false
		tray.press(p)
		tray.choose(p)
		tray.finger=false
		sync_table()
	hud.queue_redraw()

func act(pos:Vector2=Vector2(-1,-1)) -> void:
	if stage==Stage.DONE:return
	if stage!=Stage.CHOOSE:
		super(pos)
		return
	if not picking() or not at_rest() or selected>=0 or locked:return
	var direction:=tray.page_direction(pos)
	if direction:
		tray.turn_page(direction)
		return
	var i:=tray.hit(pos)
	if i<0:return
	selected=i
	pick_time=0.
	receipt_time=0.
	warn=""
	focus_on(i)
	focus_goal=.74
	sound.feedback(MachineSound.Feedback.OPEN)

func decide(buy:bool) -> void:
	if taking or selected<0:return
	if buy:
		var id:=tray.choices[selected]
		var open:=selected%2==1
		if book.cost(id,open)>book.cash or pick_time<.20:return
		if not book.buy(id,open):
			warn="无法保存，未扣款"
			return
		taking=true
		sound.feedback(MachineSound.Feedback.SEAT)
	else:
		selected=-1
		sound.feedback(MachineSound.Feedback.LATCH)
	warn=""
	focus_on(-1)

func sell() -> void:
	if stage!=Stage.DONE or age<.5:return
	if not book.sell():
		warn="无法保存，未出售"
		return
	warn=""
	sound.feedback(MachineSound.Feedback.SEAT)
	stage=Stage.CHOOSE
	age=0.
	cancel_pointer()
	tray.resume_floor()
	station.idle=0.
	receipt_time=3.5
	sync_table()
	refresh()

func _input(e:InputEvent) -> void:
	if suspended or taking or locked:return
	if picking() and e is InputEventMouseButton and e.pressed and e.button_index in [MOUSE_BUTTON_RIGHT,MOUSE_BUTTON_WHEEL_DOWN,MOUSE_BUTTON_WHEEL_UP]:
		if active_id==-2 and ui_finger==-2:
			if selected>=0 and e.button_index!=MOUSE_BUTTON_WHEEL_UP:decide(false)
			elif selected<0 and e.button_index!=MOUSE_BUTTON_WHEEL_DOWN:act(e.position)
		return
	if e is InputEventKey and e.pressed:
		if e.keycode in [KEY_J,KEY_D,KEY_B,KEY_R,KEY_A]:return
		if selected>=0:
			if not e.echo and e.keycode==KEY_ESCAPE:decide(false)
			return
		if stage==Stage.DONE:return
	super(e)

func pointer_down(id:int,p:Vector2) -> void:
	if taking or locked or ui_finger!=-2:return
	if selected>=0 or (stage==Stage.DONE and SELL.has_point(p)):
		ui_finger=id
		ui_start=p
		return
	super(id,p)

func pointer_move(id:int,p:Vector2) -> void:
	if ui_finger!=-2:return
	super(id,p)

func pointer_up(id:int,p:Vector2,canceled:bool=false) -> void:
	if ui_finger!=-2:
		if id!=ui_finger:return
		ui_finger=-2
		if canceled or p.distance_to(ui_start)>10.:return
		if selected>=0:
			if BUY.has_point(p) and BUY.has_point(ui_start):decide(true)
			elif CANCEL.has_point(p) or p.y<205.:decide(false)
		elif SELL.has_point(p):sell()
		return
	super(id,p,canceled)

func set_hidden(value:bool) -> void:
	if value:ui_finger=-2
	super(value)

func market_text(s:String,x:float,y:float,width:float,px:int,tone:Color,align:=HORIZONTAL_ALIGNMENT_CENTER) -> void:
	hud.draw_string(trade_font,Vector2(x,y),s,align,width,px,tone)

func price(n:int) -> String:
	return "¥"+str(n)

func wallet() -> void:
	var amount:=price(book.cash)
	# A small brass coin, with the square glint of the original case hardware.
	for j in 2:
		var y:=18+j*2
		var c:=Color("6c452e") if j==0 else Color("e89c35")
		hud.draw_rect(Rect2(12,y-4,13,9),c)
		hud.draw_rect(Rect2(14,y-6,9,13),c)
	hud.draw_rect(Rect2(15,15,7,2),Color("fff2ae"))
	hud.draw_rect(Rect2(14,17,2,4),Color("fff2ae"))
	hud.draw_rect(Rect2(18,19,3,3),Color("9d5629"))
	market_text(amount,30,24,93,14,INK,HORIZONTAL_ALIGNMENT_LEFT)

func trade_button(area:Rect2,title:String,main:bool,enabled:=true) -> void:
	var pressed:=ui_finger!=-2 and area.has_point(ui_start) and enabled
	var box:=area.grow(-5.)
	var c:=GREEN if main else Color("dbd7d2")
	if not enabled:c=Color("b7b4b5")
	if pressed:box.position.y+=2.
	for row in 2:
		var p:=box.position+Vector2(0,2 if row==0 else 0)
		var fill:=c.darkened(.20) if row==0 else c
		hud.draw_rect(Rect2(p+Vector2(3,0),box.size-Vector2(6,0)),fill)
		hud.draw_rect(Rect2(p+Vector2(0,3),box.size-Vector2(0,6)),fill)
	market_text(title,box.position.x,box.get_center().y+5.,box.size.x,13,Color("fff9e8") if main and enabled else INK)

func net(n:int) -> String:
	return ("赚 " if n>0 else "亏 " if n<0 else "持平 ")+price(absi(n))

func draw_market() -> void:
	if stage==Stage.CHOOSE and picking() and look==0.:
		if selected>=0 and not taking:
			var k:=tray.choices[selected]
			var open:=selected%2==1
			var cost:=book.cost(k,open)
			hud.draw_rect(Rect2(0,0,216,34),PAPER)
			wallet()
			var size_label:String=Book.ROCK_LABEL[book.rock_tier(k,open)]
			market_text(size_label+" · "+Piece.HOSTS[k],83,23,120,11,INK,HORIZONTAL_ALIGNMENT_RIGHT)
			hud.draw_rect(Rect2(0,216,216,104),PAPER)
			hud.draw_rect(Rect2(12,216,192,1),Color("c9c2bb"))
			var info:="全包裹 · 晶体大小未知"
			if open:info=Piece.NAMES[k]+"露头 · "+Book.GEM_LABEL[book.gem_tier(k,true)]
			market_text(info,0,206,216,12,GREEN if open else INK)
			market_text("成品出价   %s – %s"%[price(book.range_price(k,open,false)),price(book.range_price(k,open,true))],0,236,216,12,INK)
			var hint:="买后余额 "+price(book.cash-cost) if cost<=book.cash else "还差 "+price(cost-book.cash)
			market_text(hint if warn.is_empty() else warn,0,254,216,10,MUTED if cost<=book.cash else LOSS)
			trade_button(CANCEL,"再看看",false)
			trade_button(BUY,"买入 "+price(cost),true,cost<=book.cash)
		elif at_rest() and not taking:
			wallet()
			var s:="第 %d 单"%(book.sold+1)
			if receipt_time>0.:s="上单 "+net(book.last_profit)
			market_text(s if warn.is_empty() else warn,98,23,105,11,LOSS if receipt_time>0. and book.last_profit<0 else MUTED,HORIZONTAL_ALIGNMENT_RIGHT)
	elif stage==Stage.DONE:
		var bid:=book.offer(step)
		var profit:=bid-book.paid
		var line:="成本 %s    %s"%[price(book.paid),net(profit)]
		market_text(Piece.NAMES[kind]+" · "+Book.GEM_LABEL[book.gem_tier(kind,book.exposed)],0,234,216,11,MUTED)
		market_text(line if warn.is_empty() else warn,0,253,216,12,GREEN if profit>=0 else LOSS)
		trade_button(SELL,"出售   "+price(bid),true,age>=.5)
