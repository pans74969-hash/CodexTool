extends "res://shop/joinery.gd"

const COUNTER_SHIFT:=Vector3(4,0,4)

func model() -> ArrayMesh:
	room()
	window()
	bookcase()
	wall_display()
	door()
	rug()
	bench()
	showcase()
	jeweller()
	plant(82,10,0,1.3)
	return mesh()

func room() -> void:
	# Only two standing walls; the floor is the third visible plane.
	block(-3,-3,-8,96,96,7,DARK)
	block(-3,-3,-6,96,96,3,TRIM)
	block(-3,-3,-3,96,96,2,HONEY)
	block(0,0,-1.1,92,92,1.1,HONEY,0)
	for i in 2:
		var side:=i==1
		wall(side,-3.1,0,95,66,3,"efd8b2")
		wall(side,-3,0,95,17,4.1,TEAL)
		for u in range(1,89,9):
			wall(side,u,2,7.6,13,4.35,"357168")
		for h in [0,15]:
			wall(side,-3,h,96,2.2,5.,DARK)
			wall(side,-3,h+2,96,1.,5.1,HONEY)
		for u in [-3,89]:
			wall(side,u,0,4.25,68.2,5.,TRIM)
			wall(side,u+1,0,1.6,68,5.25,TIMBER)
		wall(side,-3,61,96,5,4.2,TRIM)
		wall(side,-3,61,96,1,4.7,METAL)
		wall(side,-3,65,96,3,5.2,TIMBER)
		wall(side,-3,67,96,1.,5.2,HONEY)
		wall(side,92.1,.1,1.4,68.4,5.2,DARK)
		wall(side,92.,2,1.75,2,5.6,HONEY)
		wall(side,92.,63,1.75,2,5.6,HONEY)
	block(-3,-3,0,6,6,68,TRIM)
	block(-3.25,-3.25,68.05,6.5,6.5,1,HONEY)

func wall(side:bool,u:float,h:float,w:float,t:float,d:float,c:String) -> void:
	if side: block(u,-3,h,w,d,t,c)
	else: block(-3,u,h,d,w,t,c)

func window() -> void:
	block(.1,32,17,2.8,50,42,TEAL)
	block(2.95,34,19,.3,46,38,"c2dfeb",2)
	for i in range(5):
		block(3.3,34+i*11.2,18,1,1.4,40,"356560")
		block(4.32,34+i*11.2,18,.18,.55,40,"83af89",3)
	for h in [18,37,56]: block(3.3,33,h,1.2,48,1.5,TEAL)
	block(.1,31,16,6,52,2,TRIM)
	block(.1,31,17.6,6.4,52,1.2,LIGHT)
	block(2.5,31,57.5,2.2,52,2,HONEY)
	# Rolled linen valance.
	for i in 11:
		var z:=32+i*4.5
		var c:=BONE if i%2==0 else "67a682"
		block(3,z,54,2,4.51,5.5,c)
		block(4,z+.48,53,1.,3.54,1.,c)
	plant(4,77,19,.62)

func bookcase() -> void:
	block(1,5,1,8,23,54,DARK)
	block(9.1,5,3,.4,23,51,INK)
	for z in [4,27]:
		block(1,z,0,11,1.8,56,TIMBER)
	for y in [1,13,24,35,46,55]:
		block(1,4,y,11,25,1.55,TIMBER)
		block(11.2,4,y+1.1,1,25,.65,HONEY)
	block(1,3,56,12,27,1.6,HONEY)
	block(2,4,57.7,10,25,.5,TIMBER)
	block(2,28.95,4,8,.3,48,TRIM)
	block(3,29.28,5.5,6,.5,45,TIMBER)
	for i in 2:
		block(9,6+i*10,3,2,9.6,9,TRIM)
		block(11,10+i*10,7,1.4,2,1.6,GOLD)
	var tones:=[TEAL,"ad3940","6a809a",HONEY,"458572",WINE,"deaf6a"]
	for s in 3:
		for i in 8:
			if (s==1 and i<4) or (s==2 and i>5):continue
			var h:=5.5+(i*5+s*2)%4
			var z:=6.5+2.45*i
			var y:=14.5+s*11.
			block(9,z,y,2.,2.1,h,tones[(i+s*2)%7])
			if i%3!=1:block(11.02,z,y+h-2,.3,2,.7,LIGHT)
	block(9,7,25.55,2.4,8,6,WINE)
	block(11.5,7,28.2,.4,8,.8,METAL)
	block(11.9,10,27.2,.6,2,2.7,GOLD)
	# Small brass strongbox and bottle on top shelf.
	block(9.65,8,47.6,1,11,5,TEAL)
	block(10.65,8,50,.7,11,1,METAL)
	lathe(10,23,47.6,[[0,1.8],[3,1.8],[4,.9],[6,.9]],"2ac6bb",8)
	block(10.2,26.6,8,.45,.55,34,"59dbce",3)

func wall_display() -> void:
	block(7,1,1,42,10,16,TRIM)
	for j in 4:
		var x:=8.+j*10.2
		block(x,11,2,9.3,.9,13,TIMBER)
		block(x+1,12,4,7,.4,9,TRIM)
		block(x+4,12.6,11,1.8,.65,1.3,GOLD)
	block(6,1,16,44,12,2,HONEY)
	block(7,1,18,42,11,1,TEAL)
	block(7,1,19,42,1.8,35,TRIM)
	block(9,2.9,20,38,.7,32,"183f49")
	for x in [7,47]:
		block(x,1,18,2,10,37,TIMBER)
		block(x+.5,11,19,.9,.35,35,METAL)
	block(6,1,53,44,8,2,HONEY)
	block(8,1,55,40,7,1,TIMBER)
	for i in 3: bust(16+i*13,9,19,[ROSE,"25cab8","60adff"][i])
	# Inlaid brass outline of a cut stone.
	var pts:=[Vector3(21,43,5),Vector3(24,47,5),Vector3(32,47,5),Vector3(35,43,5),Vector3(28,36,5)]
	for i in 5:rod(pts[i],pts[(i+1)%5],.65,GOLD,3)
	rod(pts[0],pts[3],.5,GOLD,3)
	for x in [25,31]:
		rod(Vector3(x,43,5),pts[4],.44,METAL,3)
		rod(Vector3(x,43,5),Vector3(28,47,5),.4,LIGHT,3)

func bust(x:float,z:float,h:float,tone:String) -> void:
	var start:=vertices.size()
	block(x-4,z-2.4,h,8,5,1.4,DARK)
	lathe(x,z,h+1.4,[[0,3.3],[3,3.1],[8,5.25],[10,4.7],[11.6,2.1],[14,2.2]],BONE,10,.64)
	for side in [-1,1]:
		rod(Vector3(x+side*3.35,h+12,z+2.8),Vector3(x,h+7,z+3.9),.57,BRASS,3)
	lathe(x,z+3.92,h+4.4,[[0,.28],[2,1.55],[3,1.1]],tone,6,1.,Vector3.UP,3)
	block(x+.3,z+5.2,h+6.2,.8,.3,.8,BONE,3)
	rotate_part(start,x,z,.54)

func door() -> void:
	block(54,.1,.1,28,3.,55,TRIM)
	block(56,3,.25,24,.6,52,TEAL)
	block(58,3.65,24,20,.4,26,"88cdd4",4)
	for x in [58,67.5,77]: block(x,4,23,1,.75,28,JADE)
	for h in [23,39,50]: block(57,4,h,22,.7,1.3,JADE)
	for x in [58,68.5]:
		block(x,3.65,3,9,.47,17,"2b7668")
		block(x+1,4.2,4.5,7,.35,14,TEAL)
	block(53,0,54,30,4.7,2,HONEY)
	block(57,4.5,17,2,1,5,BRASS)
	lathe(58,6,20,[[0,1.1],[1.8,1.25]],GOLD,7)
	block(55,4,.1,25,2,1.3,HONEY)
	# Stained cut-glass fanlight.
	for i in 5:
		var u:=56.+4.5*i
		block(u,4.45,40,.8,.65,10,TEAL)
	var medallion:=[Vector3(68,39,5),Vector3(74,33,5),Vector3(68,26,5),Vector3(62,33,5)]
	face(medallion,Vector3.BACK,TEAL,3)
	for i in 4: rod(medallion[i],medallion[(i+1)%4],.6,GOLD,3)
	face([Vector3(68,37,5.25),Vector3(71.6,33,5.25),Vector3(68,28,5.25)],Vector3.BACK,"069a9f",3)
	face([Vector3(68,37,5.25),Vector3(64.4,33,5.25),Vector3(68,28,5.25)],Vector3.BACK,"bdffec",3)
	rod(Vector3(60,6,4.9),Vector3(60,18,4.9),.52,JADE)
	rod(Vector3(75,6,4.9),Vector3(75,18,4.9),.52,JADE)
	block(56,6,.2,24,9,.22,TEAL)
	block(57,7,.45,22,7,.2,"548176")

func rug() -> void:
	block(22,39,.08,57,46,.2,"782940")
	block(23,40,.34,55,44,.1,"c6855e")
	block(24,41,.48,53,42,.1,"92384a")
	block(26,43,.62,49,38,.08,"d79666")
	block(27,44,.73,47,36,.06,"a44450")
	for i in 18:
		block(24+i*3,85,.06,1.8,1.8,.12,CREAM)
	for i in 7:
		var x:=32+i*6
		block(x,75,.85,1.6,1.6,.1,"e6aa6e")
		if i%2==1:
			for dx in [-1,1]:
				block(x+dx*1.55,76.5,.85,1.5,1.5,.1,"e6aa6e")
			block(x,78,.85,1.6,1.6,.1,"e6aa6e")
	for x in [29,71]:
		for z in [46,77]:
			block(x-1.5,z-.5,.84,3,1,.06,LIGHT)
			block(x-.5,z-1.5,.84,1,3,.06,LIGHT)

func plant(x:float,z:float,h:float,k:float) -> void:
	lathe(x,z,h,[[0,2.6*k],[5*k,3.6*k],[6*k,3.8*k]],"c25d36")
	lathe(x,z,h+5*k,[[0,4*k],[1.3*k,4*k]],"ed9860")
	for i in 9:
		var a:=i*2.4
		var root:=Vector3(x,h+5*k,z)
		var end:=root+Vector3(cos(a)*5,6.+(7*i)%10,sin(a)*5)*k
		rod(root,end,.55*k,"336747")
		var c:String=["438247","79ab40","276349","a4c54d"][i%4]
		lathe(end.x,end.z,end.y,[[0,.2],[3*k,2.25*k],[6*k,.1]],c,5,.68,Vector3(cos(a),.68,sin(a)))

func bench() -> void:
	for z in [36,64]:
		block(2,z,0,13,8,16,TRIM)
		for i in 3:
			block(14.9,z+.35,1+i*5,1,7.3,4,TIMBER)
			block(16,z+2.5,3+i*5,.6,3,1,METAL)
	block(2,35,15,15,38,2.6,HONEY)
	block(11,35,16.6,6,38,1,LIGHT)
	block(4,40,18,10,6,1,BRASS)
	rod(Vector3(10,18,43),Vector3(6,30,43),.65,DARK)
	rod(Vector3(6,30,43),Vector3(11,35,48),.75,METAL)
	lathe(11,48,31,[[0,4],[1,4.2],[4,1.35],[5,1.25]],TEAL)
	lathe(11,48,30,[[0,3.7],[1,4]],GOLD,10,1.,Vector3.UP,3)
	block(5,51,17.7,10,10,.4,TEAL)
	block(6,63,17.65,8,7,3,DARK)
	lathe(10,64,24,[[0,5.9],[3,5.9]],"74788b",14,1.,Vector3.BACK)
	lathe(10,67,24,[[0,5.6],[.5,5.6]],"abb0b5",14,1.,Vector3.BACK)
	rod(Vector3(10,24,62),Vector3(10,24,69),1.35,BRASS)
	for i in 3:rod(Vector3(6,18.55,53+2*i),Vector3(11+i,18.55,54+2*i),.46,[GOLD,CREAM,HONEY][i])
	for i in 3:
		var a:=i*TAU/3.
		rod(Vector3(24+4*cos(a),0,75+4*sin(a)),Vector3(24+3*cos(a),10,75+3*sin(a)),1.15,TRIM)
	lathe(24,75,9,[[0,5],[1,5.4],[2,5.4]],TIMBER)
	lathe(24,75,11,[[0,5],[2,4.5]],"b95439")

func showcase() -> void:
	var start:=vertices.size()
	# Waist-high solid plinth, recessed velvet top, framed glass front.
	block(26,53,1,50,14,2.6,DARK)
	block(27,54,3.5,48,12,8,TIMBER)
	for i in 3:
		var x:=28+i*16
		block(x,66,4.3,14,.3,6,TRIM)
		block(x+1,66.4,5.25,12,.24,4,TIMBER)
		block(x+6,66.7,7.2,2,.4,1.,METAL)
	block(26,53,11,50,14,1.5,HONEY)
	block(26,53,12.6,50,14,4.2,BLUE)
	block(26,67.05,12.7,50,.25,4.2,GLASS,4)
	block(76,53,12.7,.3,14,4.2,"54848a",4)
	block(25.5,52.5,16.9,51,15,.9,METAL)
	block(26,53,17.8,50,14,.41,"a5e0da",3)
	block(27,54,18.3,48,12,.35,TEAL)
	for i in 4: block(26+i*16.33,66.9,12,1,.9,5.5,METAL,3)
	for i in 3:
		var x:=29+i*16
		block(x,55,18.7,12,10,1.3,INK)
		block(x+.5,55.5,20,11,9,.54,"386b73")
		lathe(x+6,60,20.58,[[0.,4.3],[.26,4.3]],"182d40",10,.65)
	# Antique brass scales at the short return.
	block(26,34,1,12,20,16,TRIM)
	block(25,33,16,14,20,2,HONEY)
	block(26,34,18,12,17,.4,"935037")
	lathe(32,41,18.5,[[0,3.8],[2,2.6]],BRASS)
	rod(Vector3(32,20,41),Vector3(32,33,41),.85,GOLD)
	rod(Vector3(32,32,34),Vector3(32,32,48),.67,METAL)
	for z in [35,47]:
		lathe(32,z,24,[[0,1.55],[1.7,3.4]],GOLD)
		for sign_x in [-1.,1.]: rod(Vector3(32,32,z),Vector3(32+sign_x*3.,26,z),.34,LIGHT,3)
	for i in range(start,vertices.size()):
		vertices[i]+=COUNTER_SHIFT*GRID

# The isometric shop and the face-to-face counter share one figure.
func jeweller(guest:=-1,blink:=false) -> void:
	var start:=vertices.size()
	var x:=54.
	var z:=41.
	for dx in [-2.3,2.3]:
		block(x+dx-1.6,z-1,0,3.2,4,3,INK)
		block(x+dx-1.5,z-1,2,3,3,9,BLUE)
	lathe(x,z,8,[[0,5.2],[9,3.8],[14,5.1],[16,3.1]],BONE,8,.78)
	lathe(x,z,7,[[0,5.7],[9,4.3],[11,4.15]],TEAL,8,.82)
	block(x-3,z+2.35,15,6,1.8,7,JADE if guest!=1 else WINE)
	for dx in [-2.25,2.25]:
		rod(Vector3(x+dx,21,z+3.6),Vector3(x+dx,23.5,z+.4),.55,BRASS)
		block(x+dx-.5,z+4,21,1,.5,1,GOLD)
	var skin:="f4bc83"
	lathe(x,z,23,[[0,1.9],[3,2.]],skin,8)
	if guest>=0:
		lathe(x,z,23.75,[[0,3.25],[1.52,4.78]],"a65a4c",8,.96)
	lathe(x,z,24,[[0,3],[2,5.2],[10,5.3],[11,4.2]],skin,8,.96,Vector3.UP,3)
	lathe(x,z-1.65,27,[[0,4.25],[4,5.8],[8,5.8],[10,4.5],[11,3.3]],"532838",10,.86)
	lathe(x,z,32,[[0,5.6],[2,6.1],[4.5,5.3],[6,3.4]],"622f2b",10,.95)
	if guest!=1:
		lathe(x-2,z-3,36,[[0,2.6],[2,3.2],[4,3.2],[5.5,2]],"622e2b",8)
		lathe(x-2,z-3,36.7,[[0,3.2],[.9,3.28]],METAL,8)
	for side in [-1.,1.]:
		block(x+side*4.65-.76,z+1.3,27,1.6,2.4,6,"45202b")
		block(x+side*2.15-.57,z+4.85,28.25,1.14,.7,.52 if blink else 2.05,"291e2f",3)
		block(x+side*3.12-.65,z+4.65,27.1,1.3,.42,1,"da7761",3)
	block(x-4.4,z+3.5,31,2.25,1.45,3.6,"59232a")
	block(x-2.15,z+4.8,32,1.8,1.,2.8,"682e27")
	block(x-.4,z+5.35,32.9,3.55,.55,1.7,"9d4b32")
	block(x-.65,z+4.92,26.6,1.3,.36,.8,"983e36",3)
	if guest>=0:
		lathe(x,z,21.8,[[0,3.9],[1,4.1],[2.1,2.8]],"175453" if guest==0 else "963449",10,.94)
		lathe(x,z+3.86,22.35,[[0,1.24],[.35,1.18],[.55,.82]],GOLD,8,1.,Vector3.BACK)
		lathe(x,z+4.4,22.35,[[0,.67],[.4,.48]],JADE if guest==0 else WINE,8,1.,Vector3.BACK)
		for side in [-1.,1.]:
			rod(Vector3(x+side*4,21,z),Vector3(x+side*5.9,15,z+2),1.96,BONE)
			rod(Vector3(x+side*5.9,15,z+2),Vector3(x+side*5,16,z+6),1.45,skin)
			if guest==1:
				lathe(x+side*5,z-.4,22,[[0,1.4],[3,2.2],[10,1.4]],"532838",8)
			else:
				block(x+side*5.1-.47,z+2.4,26,1,1,1.35,GOLD)
		if guest==1:
			lathe(x+4,z+4,32.5,[[0,1.5],[.55,1.3]],GOLD,5,1.,Vector3.BACK)
		return
	rod(Vector3(x+4,21,z),Vector3(x+6,16,z+2),1.95,CREAM)
	rod(Vector3(x+6,16,z+2),Vector3(x+5,19,z+9),1.35,skin)
	rod(Vector3(x-4,21,z),Vector3(x-5,17,z+3),2.05,BONE)
	rod(Vector3(x-5,17,z+3),Vector3(x-4,21,z+7),1.5,skin)
	rod(Vector3(x-4,21,z+7),Vector3(x-6,25,z+7),.65,DARK)
	lathe(x-6,z+7,25,[[0,2.5],[.86,2.5]],METAL,10,1.,Vector3.BACK)
	lathe(x-6,z+7.9,25,[[0,1.8],[.36,1.8]],"b4e2d9",9,1.,Vector3.BACK)
	rotate_part(start,x,z,PI/4.)

func rotate_part(start:int,x:float,z:float,angle:float) -> void:
	var center:=Vector3(x,0,z)*GRID
	for i in range(start,vertices.size()):
		vertices[i]=center+(vertices[i]-center).rotated(Vector3.UP,angle)
		normals[i]=normals[i].rotated(Vector3.UP,angle)
