extends "res://workshop/detail.gd"

func specimen_title() -> String:
	if in_host() and w.ruby and w.ruby.pry:
		return Piece.NAMES[w.kind]+" · "+w.Book.GEM_LABEL[w.book.gem_tier(w.kind,w.book.exposed)]
	return super()

func specimen_formula() -> String:
	if in_host() and w.ruby and w.ruby.pry:return GEM_FORMULAS[w.kind]
	return super()

func price_fen() -> int:
	if w.stage==Stage.CHOOSE:return -1
	return 100*(w.book.cash if in_host() else w.book.offer(w.step))

func specimen_label(title:String,formula:String,amount:String,_caption:String) -> void:
	# Keep the workshop's existing mineral name, formula, and working area.
	super(title,formula,amount,"")
	var caption:="余额" if in_host() else "买家出价"
	var tone:=DIM
	if w.at_wheel():
		var change:int=w.book.offer(w.step)-w.book.paid
		caption=w.net(change)
		tone=w.GREEN if change>=0 else w.LOSS
	w.front.draw_string(w.trade_font,Vector2(118,36),caption,HORIZONTAL_ALIGNMENT_RIGHT,85,10,tone)

func draw_ui() -> void:
	if w.stage==Stage.CHOOSE:return
	super()
