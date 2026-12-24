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

func run() -> void:
	g=load("res://workshop/grind.tscn").instantiate()
	g.test_mode=true
	root.add_child(g)
	g.set_process(false)
	g.start_ruby()
	var rock:=g.ruby
	for j in 11:
		drag(32.,11.)
		verify(rock.pick(rock.CENTER).get("id",-2)==0,"visible ruby in closed rock")
	verify(rock.taps==0,"drag registered as hit")
	g.replay()
	tap(Vector2(2,67))
	verify(g.ruby.taps==0,"empty space counted")
	var normals:Array[Vector3]=[]
	for pos in [Vector2(62,108),Vector2(154,108),Vector2(110,87),Vector2(108,112)]:
		g.replay()
		if pos.x==154: drag(38.,-25.)
		var rot:=g.orbit
		tap(pos)
		var shell:=g.ruby.shell
		verify(g.orbit==rot and shell.marks.size()==1,"rotation or scar lost")
		normals.append(shell.normal)
		verify(shell.halves.size()==2,"more than two pieces")
		verify(absf(shell.fault(g.ruby.chosen.pos))<.002,"first hit is off the seam")
		var rims:=[]
		for h in shell.halves:
			var rim:=PackedVector3Array()
			for i in h.tris.size():
				if h.wall[i].x==1.: rim.append(h.tris[i])
			rims.append(rim)
		verify(rims[0].size()>60 and rims[0]==rims[1],"break faces do not match")
		for j in 4:
			tap(pos)
			verify(not shell.opened and not g.ruby.revealed,"shell opened early")
			verify(shell.halves[0].node.transform==shell.halves[1].node.transform,"hole before separation")
		g.pointer_down(1,pos)
		g.pointer_up(1,pos)
		wait_steps(9)
		verify(g.ruby.splitting and not g.ruby.revealed,"missing final fissure")
		wait_steps(22)
		verify(shell.halves[0].node.visible and shell.halves[1].node.visible,"half vanished")
		verify(shell.halves[0].node.position.x< -27. and shell.halves[1].node.position.x>27.,"halves never separated")
		verify(shell.crystal.transform==shell.halves[1].node.transform,"detached ruby")
		wait_steps(52)
		verify(g.stage==Game.Stage.MINE and shell.opened and g.ruby.fine,"no trimming stage")
		verify(not shell.halves[0].node.visible and shell.halves[1].node.visible,"missing seat")
	verify(not normals[0].is_equal_approx(normals[1]),"strike direction ignored")
	var raw_size:=g.piece.raw.size()
	var center:=Vector2(108,112)
	verify(g.ruby.revealed and g.ruby.pick(center).get("id",-2)==-1,"hidden ruby after opening")
	tap(Vector2(154,281))
	tap(center)
	verify(g.ruby.fine and g.piece.raw.size()==raw_size,"fine chisel hit ruby")
	tap(Vector2(55,281))
	tap(center)
	verify(g.ruby.fine and g.piece.raw.size()==raw_size+1 and g.ruby.chips==1,"heavy hit lost clip plane")
	var chip_plane:=g.piece.raw[-1]
	var seat:=g.ruby.shell.halves[1]
	for j in 10:
		if g.stage!=Game.Stage.MINE: break
		tap(Vector2(66,111))
		verify(seat.node.visible,"seat removed piecemeal")
	wait_steps(45)
	verify(g.ruby.layer.get_index()<g.get_node("Stone").get_index(),"seat occluded extraction")
	verify(g.stage==Game.Stage.FREE,"could not extract")
	tap(Vector2(108,284))
	verify(g.stage==Game.Stage.AIM,"did not start grinding")
	for step in 6:
		g.cursor=Game.TARGETS[step]
		tap(Vector2(109,258))
		for frame in 460:
			if g.stage!=Game.Stage.CUT: break
			wait_steps(1)
	verify(g.stage==Game.Stage.ROUGH and g.piece.raw[-1]==chip_plane,"grinding lost a fracture")
	tap(Vector2(108,285))
	wait_steps(400)
	verify(g.stage==Game.Stage.DONE and g.ruby.chips==1,"polish failed")
	g.replay()
	verify(g.ruby.shell.halves.is_empty() and g.ruby.taps==0,"replay kept damaged state")
	g.show_page("feed")
	verify(g.ruby==null and g.stage==Game.Stage.MINE,"mode switch")
	print("Ruby ore: ",failures," failures")
	quit(1 if failures else 0)
