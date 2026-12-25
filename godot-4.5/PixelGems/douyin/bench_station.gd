extends SceneTree

# Run on a freshly built -src copy. Time the real first fixture per process,
# independently of project loading, archive, frame pacing and GPU presentation.
const Station=preload("res://workshop/side_station.gd")

func _initialize() -> void:
	var start:=Time.get_ticks_usec()
	var station:=Station.new()
	station.prepare_discs()
	var elapsed:=Time.get_ticks_usec()-start
	assert(station.discs.size()==2 and station.glove!=null)
	print("station_us=",elapsed)
	quit()
