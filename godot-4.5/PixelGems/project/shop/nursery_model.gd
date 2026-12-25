extends "res://shop/joinery.gd"

# Work in the seated camera's centimetres, with the positive Z axis
# pointing away from the seat. Only the final mesh uses Godot's -Z.
const OAK:="945338"
const EDGE:="462239"
const BLACK:="231b30"
const OXIDE:="175051"
const LEATHER:="236761"
const PAPER:="fff0b8"

func ring(x:float,z:float,y:float,r:float,h:float,c:String,m:=1,s:=40) -> void:
	lathe(x,z,y,[[0,r],[h,r]],c,s,1.,Vector3.UP,m)

func room() -> ArrayMesh:
	block(-85,-16,-6,170,129,6,OAK,2)
	var wall_start:=vertices.size()
	block(-90,112,-38,180,4,170,"423857",3)
	for x in [-51,46]:
		block(x,108,0,5,4,98,EDGE)
		block(x,107.5,1,1,1,95,BRASS)
	# Recessed slate, moulding and a chalk ledge.
	block(-38.5,107,4,77,4,69,BLACK)
	block(-38,105.5,5,76,2,67,TIMBER)
	block(-36.4,105,6.6,72.8,1,63.8,METAL)
	block(-35.8,104.7,7.2,71.6,1,62.6,EDGE)
	block(-35,104.5,8,70,1,61,"164344",4)
	for x in [-37.6,35.6]:
		for h in [5.4,69.5]:
			block(x,104.3,h,2,1.3,2,BRASS)
			block(x+.6,104.05,h+.6,.8,.5,.8,GOLD)
	block(-39,101,4.6,78,7,1.6,TRIM)
	block(-39,101,6.2,78,7,.6,HONEY)
	for i in 3:
		block(-15+4.7*i,101.4,6.8,4,1.1,.9,[BONE,"eebc76","87e6db"][i])
	block(11,101,6.8,9,3,1.6,"814030")
	block(11,101,8.4,9,3,.7,"eeb97c")
	block(-48,104,0,96,5,2,TRIM)
	for i in range(wall_start,vertices.size()):vertices[i].z+=11.*GRID.z
	# Three stacks of old notebooks and pigment jars below the board.
	for j in 3:
		var x:float=[-13.,-12.,-14.][j]
		var z:=70.+j*1.1
		var h:=j*2.45
		var color:String=[WINE,TEAL,TRIM][j]
		block(x,z,h,20,14,.4,color)
		block(x+.4,z+.35,h+.4,19,13.5,1.55,CREAM)
		block(x,z,h+1.95,20,14,.43,color)
		block(x,z,h,1.4,14,2.4,color)
		block(x+4,z-.2,h+.86,15,.2,.21,HONEY)
	block(-13.1,72.5,7.24,17.4,10.3,.12,BRASS)
	block(-12.7,72.9,7.36,16.6,9.5,.11,TRIM)
	ring(-4.8,77.7,7.47,2.5,.1,METAL,1,4)
	ring(-4.8,77.7,7.57,1.75,.1,OXIDE,1,4)
	block(-7,70,5.1,1.1,4.8,.2,WINE)
	for i in 3:
		bottle(11.5+5.6*i,78.+i%2*4.,.63+i*.095,["55d6ce","bf81ef","fc797b"][i])
	# A low candle beyond the work area, visible when looking up.
	ring(-20.,72.,0.,4.,.9,BRASS)
	ring(-20.,72.,.9,2.5,7.,BONE)
	ring(-20.,72.,7.9,.3,1.,BLACK)
	flame(-20.,72.,8.7,1.)
	# Closer objects pass below the eye as the head tilts.
	for i in 2:
		var x:=-19.+i*.9
		var h:=i*1.9
		block(x,31+i,h,13,14,1.8,WINE if not i else TEAL)
		block(x+.4,30.9+i,h+.32,12.3,14,1.14,"e4b889")
		block(x+.4,30.8+i,h+1.05,12.3,14,.1,BRASS)
		block(x+.3,31+i,h+1.8,12.5,13.7,.13,METAL)
		block(x+.55,31.3+i,h+1.94,12,13.1,.07,OXIDE)
	ring(-11.,32.8,3.95,3.25,.45,BRASS)
	ring(-11.,32.8,4.4,2.96,.17,GOLD)
	ring(-11.,32.8,4.57,2.05,3.1,CREAM)
	ring(-11.,32.8,7.67,.16,.62,BLACK)
	flame(-11.,32.8,8.15,.6)
	bottle(12.4,32.7,.94,"5bf0ce")
	bottle(6.6,36.8,.60,"ac74ec")
	# Rosewood base, inlaid green baize and brass rim of the growing bath.
	block(-13,5.6,0,26,26,.33,EDGE)
	block(-12.75,5.85,.33,25.5,25.5,.10,BRASS)
	block(-12.45,6.15,.43,24.9,24.9,.10,OXIDE,5)
	for side in [-1.,1.]:
		for end in [-1.,1.]:
			var x:float=side*10.8
			var z:float=18.6+end*10.8
			ring(x,z,.53,.98,.09,BRASS,1,4)
			ring(x,z,.62,.49,.12,GOLD,1,4)
	lathe(0,18.6,.52,[[0,10.1],[.57,10.55],[1.1,10.14],[1.85,10.6]],EDGE,48)
	ring(0,18.6,1.14,10.55,.25,HONEY)
	ring(0,18.6,2.30,10.8,.52,METAL,6,48)
	ring(0,18.6,2.82,10.38,.10,GOLD,6,48)
	ring(0,18.6,2.92,10.12,.08,TRIM,6,48)
	ring(0,18.6,3,9.32,.08,GOLD,6,48)
	ring(0,18.6,3.08,9.04,.06,BLACK,1,48)
	ring(0,18.6,3.14,8.62,.06,TEAL,7,48)
	# Three separate velvet sockets. The seeds use the workshop's gem shader.
	block(-12.6,-3.5,0,25.2,8.2,1.2,TRIM)
	block(-12.55,-3.45,1.2,25.1,8.1,.25,METAL)
	block(-12.23,-3.13,1.45,24.46,7.46,.1,EDGE)
	for x in [-8.,0.,8.]:
		ring(x,.6,1.55,3.58,.15,BRASS,1,12)
		ring(x,.6,1.70,3.37,.16,"232337",1,12)
		ring(x,.6,1.86,2.72,.06,"10172b",1,12)
	for i in vertices.size():
		vertices[i]=vertices[i]/GRID*Vector3(1,1,-1)
		normals[i].z=-normals[i].z
	return mesh()

func flame(x:float,z:float,y:float,s:float) -> void:
	lathe(x,z,y,[[0,.45*s],[1.3*s,1.08*s],[2.6*s,.78*s],[5*s,.05]],"ffeb98",7,1.,Vector3(.15,1,.05),8)

func bottle(x:float,z:float,s:float,tone:String) -> void:
	lathe(x,z,0,[[0,2.8*s],[.55*s,3.22*s],[4.6*s,3.1*s],[6.6*s,1.44*s],[8.4*s,1.4*s]],tone,10,1.,Vector3.UP,9)
	ring(x,z,1.25*s,3.26*s,.17*s,METAL,1,10)
	ring(x,z,5.65*s,2.36*s,.24*s,"ffe1a1",1,10)
	ring(x,z,6.8*s,1.5*s,.54*s,BRASS,1,10)
	ring(x,z,8.25*s,1.77*s,.59*s,"9ce5d9",1,10)
	ring(x,z,8.84*s,1.24*s,1.6*s,TIMBER,1,9)
	ring(x,z,10.44*s,1.21*s,.1*s,HONEY,1,9)
	block(x-.8*s,z-3.1*s,2.2*s,1.6*s,.22*s,1.8*s,CREAM)
