extends "res://workshop/ore_specimen.gd"

const Lens=preload("res://shop/seated_view.gd")
const Tray=preload("res://workshop/ore_tray.gd")
const KIND:=3 # Kimberlite
const FOOT:=Lens.TRADE_LIP+Vector3.BACK*10.

func _ready() -> void:
	setup(KIND,Vector4(0,0,50,Tray.YAW[KIND]),Vector3(0,0,50))
	hide()
