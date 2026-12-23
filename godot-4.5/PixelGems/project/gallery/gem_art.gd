extends RefCounted

const Cuts = preload("res://gallery/cuts.gd")
const PAPER := Color("ece9e3")
const INK := Color("302b38")
const RULE := Color("d4cdc4")
const SHIFTS := [0.,1.82,3.43,5.1]
var font: FontFile = preload("res://assets/GemStudioSC.ttf")

static func orientation(i: int,show: float) -> Basis:
	var gem: Dictionary = Cuts.GEMS[i]
	var shift: float = SHIFTS[i]
	var p: Vector3 = gem.tilt + gem.motion * Vector3(
		sin(2.*show+shift),sin(show+.42*shift),sin(show+shift))
	return Basis(Vector3.BACK,p.z) * Basis(Vector3.RIGHT,p.x) * Basis(Vector3.UP,p.y)

func caption(card: Node2D, index: int,center: int=86,baseline: int=169) -> void:
	var gem: Dictionary = Cuts.GEMS[index]
	var tone := Color(gem.ramp[2])
	var label: String = gem.name
	for i in label.length():
		var x := center-9*label.length()+i*18
		card.draw_string(font,Vector2(x,baseline),label[i],HORIZONTAL_ALIGNMENT_CENTER,18,15,INK)
	var title: String = gem.latin
	var width := title.length()*5 - 1
	var left := center-ceili(width*.5)
	for x in [left-16,left+width+5]:
		card.draw_rect(Rect2(x,baseline+9,11,1),tone)
	for i in title.length():
		var rows: Array = LETTERS[title[i]]
		for y in 5:
			for x in 4:
				if rows[y] & (8 >> x):
					card.draw_rect(Rect2(left+i*5+x,baseline+7+y,1,1),tone)

const LETTERS := {
	"A":[6,9,15,9,9], "B":[14,9,14,9,14], "D":[14,9,9,9,14], "E":[15,8,14,8,15],
	"H":[9,9,15,9,9], "I":[14,4,4,4,14], "L":[8,8,8,8,15], "M":[9,15,15,9,9],
	"N":[9,13,15,11,9], "O":[6,9,9,9,6], "R":[14,9,14,10,9], "S":[7,8,6,1,14],
	"T":[14,4,4,4,4], "U":[9,9,9,9,6], "Y":[9,9,6,4,4]
}
