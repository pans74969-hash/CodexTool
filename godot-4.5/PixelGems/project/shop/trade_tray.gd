extends "res://workshop/ore_tray.gd"

const Book=preload("res://shop/trade_book.gd")
const Lot=preload("res://shop/trade_specimen.gd")
var book:Book
var label_font:Font

func setup(board) -> void:
	book=board.book
	label_font=board.trade_font
	ore_pages.clear()
	for page in range(0,Book.ROWS.size(),3):
		var row:=[]
		for id in Book.ROWS.slice(page,page+3):row.append_array([id,id])
		ore_pages.append(row)
	add_child(jewel_case)
	jewel_case.hide()

# No collection writes or automatic preview of the next batch during an offer.
func ensure_slots() -> void:pass
func update_case() -> void:pass
func prepare_preview(_kind:int) -> void:pass
func preview_at(_t:float,_held:bool) -> void:pass

func append_ores(batch:Array,end:int) -> void:
	while rocks.size()<end:
		var lot:=Lot.new()
		lot.ledger=book
		lot.font=label_font
		lot.exposed=rocks.size()%2==1
		add_child(lot)
		rocks.append(lot)
	super(batch,end)

func _draw() -> void:
	ui.canvas=self
	if rocks.is_empty():return
	var fade:=1.-smoothstep(0.,.21,elapsed) if picked>=0 else 1.
	if fade>0.:ground(fade)
	if ready_for_ore():draw_pager(batch_index,ore_pages.size(),true)
	for i in rocks.size():
		var item:=rocks[i]
		if not item.visible or fade<=0.:continue
		item.shadow(ui,fade)
		item.caption(ui,choices[i],fade)
