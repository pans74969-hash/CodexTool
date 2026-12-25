extends "res://shop/traveller.gd"

func model() -> ArrayMesh:
	frontage()
	visitor()
	counter()
	# The shop joinery normally compensates for the isometric projection.
	# This camera uses true world proportions.
	for i in vertices.size(): vertices[i]=vertices[i]/GRID
	return mesh()

func frontage() -> void:
	block(-300,-331,-200,600,1,500,BONE,2)
	for x in [-109,-44,28,104]:
		block(x,-127,-70,6,9,225,TEAL)
		block(x,-118,-70,1.5,1,225,"439687")
	for h in [-17,108]:
		block(-125,-127,h,250,12,6,TEAL)
		block(-125,-115,h+4,250,2,2,"65b29b")
	block(-125,-127,-84,250,13,63,"255d64")
	block(-125,-114,-25,250,4,7,"194352")
	block(-125,-115,-16,250,10,4,HONEY)
	for x in [-86,-18,76]:
		block(x,-126,-15,1.9,5,104,"5f9183")
	block(-125,-126,53,250,5,2,"5f9183")
	# Glass entrance door on the right with brass handle and a small bell.
	for x in [36,95]:
		block(x,-118,-70,5,5,158,JADE)
		block(x,-113,-70,1,1,158,"82bb87")
	block(36,-118,-68,64,6,79,JADE)
	block(36,-112,8,64,3,4,"44917b")
	rod(Vector3(91,2,-108),Vector3(91,33,-108),1.6,METAL,3)
	for h in [5,30]: rod(Vector3(91,h,-108),Vector3(91,h,-115),1.8,GOLD,3)
	rod(Vector3(70,73,-111),Vector3(70,110,-111),.8,TRIM)
	lathe(70,-111,65,[[0,6],[2,4],[8,3],[10,1]],METAL,10,1.,Vector3.UP,3)
	lathe(70,-111,63,[[0,1],[2,1.8],[4,.5]],BRASS)
	# Outside sunblind.
	for i in range(-10,10):
		var x:=float(i*16)
		var c:=BONE if i%2 else "2e9489"
		block(x,-153,114,16,3,62,c,12)
		face([Vector3(x,115,-150),Vector3(x+3,110,-150),Vector3(x+8,109,-150),Vector3(x+13,110,-150),Vector3(x+16,115,-150)],Vector3.BACK,c,12)
	# Windowsill and a little planter.
	block(-122,-102,-11,84,33,5,TIMBER)
	block(-122,-102,-7,84,33,3,LIGHT)
	lathe(-78,-85,-4,[[0,9],[14,13],[14,14],[18,14]],"c65f3d",12)
	lathe(-78,-85,14,[[0,12],[1,12]],DARK)
	for i in 25:
		var a:=i*2.4
		var r:=8.+i%5*3.
		var top:=Vector3(-78+cos(a)*r,21+i*19%21,-85+sin(a)*r*.65)
		var start:=Vector3(-78,12,-85).lerp(top,.22)
		rod(Vector3(-78,13,-85),top,.55,"285d40")
		lathe(start.x,start.z,start.y,[[0,1],[start.distance_to(top)*.65,4],[start.distance_to(top),.12]],["396c37","78a232","a4ce40","28574a"][i%4],6,.55,top-start)
	for x in [-91,-80,-68]:
		var h:=float(37+posmod(x,9))
		rod(Vector3(-78,13,-85),Vector3(x,h,-80),.7,"38713d")
		for j in 6:
			lathe(x+cos(j*PI/3)*3,-80,h+sin(j*PI/3)*3,[[0,2],[2,2]],BONE,6,1,Vector3.BACK)
		lathe(x,-78,h,[[0,2],[2,2]],GOLD,6,1,Vector3.BACK,3)

func balance() -> void:
	var x:=-37.4
	var z:=8.
	lathe(x,z,0,[[0,9],[2,9],[4,7],[5,6]],TRIM,16)
	lathe(x,z,3,[[0,8],[1,8],[2,5],[3,3],[6,2],[7,2],[8,1.3],[34,1.3],[36,2],[37,1],[39,2.2],[41,.6]],METAL,12,1.,Vector3.UP,3)
	for h in [10,30,35]: lathe(x,z,h,[[0,2],[1,2]],GOLD,10,1.,Vector3.UP,3)
	for s in [-1,1]:
		var u:float=x+12.*s
		rod(Vector3(x,37,z),Vector3(u,34,z),1.,GOLD,3)
		lathe(u,z,33,[[0,1],[2,1.4],[3,.4]],METAL,8,1.,Vector3.UP,3)
		for i in 3:
			var a:=TAU*i/3+.26
			rod(Vector3(u,34,z),Vector3(u+cos(a)*7.3,17,z+sin(a)*7.3),.36,"d49446",3)
		lathe(u,z,13,[[0,1],[1,4],[3,7],[4,7.6],[4.6,7.4],[4.7,6.8],[3,5],[2,3]],METAL,14,1.,Vector3.UP,3)

func counter() -> void:
	block(-110,0,-12,220,100,12,HONEY,4)
	block(-110,-3,-9,220,3,9,TIMBER)
	balance()
	# Velvet presentation pad.
	for i in 4:
		var r:=float([19.6,19.3,18.2,17.8][i])
		var u:=r-3.
		var h:=float([0.,1.1,2.1,2.35][i])
		var t:=float([1.1,1.,.25,.2][i])
		var c:String=[DARK,"18504f","e5ae58","194451"][i]
		var ps:=[]
		for p in [Vector2(-u,-r),Vector2(u,-r),Vector2(r,-u),Vector2(r,u),Vector2(u,r),Vector2(-u,r),Vector2(-r,u),Vector2(-r,-u)]:
			ps.append(Vector3(p.x,h+t,48+p.y*1.14))
		face(ps,Vector3.UP,c,5 if i==3 else 1)
		for j in 8:
			var a:Vector3=ps[j]
			var b:Vector3=ps[(j+1)%8]
			face([a,b,b-Vector3.UP*t,a-Vector3.UP*t],Vector3.BACK,c)
	# Open box.
	block(21,24,0,22,21,5,"79203b")
	block(21,24,5,22,21,1,METAL,3)
	block(22,25,6,20,19,.4,"471b34")
	block(21,23,6,22,2,15,WINE)
	block(21.5,25,6,21,.7,14.5,GOLD,3)
	block(22,25.7,6,20,.6,14,WINE)
	block(23.5,26.3,7,17,.6,12,"511834",11)
	block(30,45,2,4,1,4,BRASS,3)
	block(30.5,46,3,3,1,2,GOLD,3)
	block(31.5,47,2.9,1,.5,1.4,DARK)
	for x in [21,41.5]:
		block(x,44.8,0,1.5,.5,1.5,BRASS,3)
		block(x,43.8,5.8,1.5,1.2,.5,GOLD,3)
	for x in [27,37]:
		lathe(x,35,6.4,[[0,4.9],[2,4.6],[3,3.8]],"36253c",8)
	# Magnifier with turned rosewood handle.
	var p:=Vector3(-28.6,1.7,53)
	var dir:=Vector3(.43,0,.90)
	rod(p+dir*8,p+dir*14,1.35,METAL,3)
	rod(p+dir*13,p+dir*30,2.,TRIM)
	for d in [13,15,29]: rod(p+dir*d,p+dir*(d+.85),2.1,GOLD,3)
	lathe(p.x,p.z,0,[[0,9],[1,9.6],[3,9.6],[3.6,9.2],[3.6,8.3],[3,8.3]],METAL,24,1.,Vector3.UP,3)
	lathe(p.x,p.z,3.08,[[0,8.25],[.4,8.25]],GLASS,24,1.,Vector3.UP,10)
	# Brass-tipped jeweller's tweezers.
	for s in [-1,1]:
		rod(Vector3(27+s*1.7,1.,54),Vector3(24,1.,78),.63,"c6c8bd")
		rod(Vector3(27+s*1.7,1.,54),Vector3(26+s*1.6,.2,51),.43,GOLD,3)
	rod(Vector3(24.5,1,74),Vector3(23.6,1,80),1.2,METAL,3)
