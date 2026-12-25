extends "res://shop/joinery.gd"

# Coordinates are the same isometric map units used by the shop. Each
# stair has one physical top, shared with the walking and camera paths.
const DROP:=80.
const COUNT:=16
const RISE:=DROP/COUNT
const RUN:=4.25
const X0:=14.
const LANE:=76.
const END_X:=X0+COUNT*RUN
const SLATE:="393852"
const SHALE:="26263e"
const OAK:="8e5138"
const TREAD:="d89354"
const GREEN:="186054"

# Street is +Z. The last 22 units behind the drawers contain the secret stair.
const MIRROR:=Vector3(121,0,87)
const DRAWER_X:=96.
const DRAWER_Z:=22.
const GATE:=96.

func upstairs() -> ArrayMesh:
	block(0,22,-9,121,190,7,DARK)
	block(0,22,-6,121,190,1.6,HONEY)
	block(0,22,-2,121,190,2,HONEY,0)
	# Full-height end wall. The back room has no street windows.
	block(0,22,0,3,190,68,"f2d5a6")
	block(0,22,0,4,190,15,GREEN)
	for u in range(25,209,10):block(4,u,2,.5,8.5,10,"297665")
	for bar in [[0.,2.,DARK],[13.,2.,TRIM],[15.,1.,LIGHT],[65.,4.,TRIM],[69.,2.,HONEY],[64.,1.,GOLD]]:
		block(0,22,bar[0],4.6,190,bar[1],bar[2])
	for u in [22,85,208]:
		block(0,u,0,5.,4.,71,TRIM)
		block(5,u+.7,2,.4,1.3,66,TIMBER)
		for y in [3,63]:block(0,u,y,5.6,4.,1.2,METAL)
	block(3,109,18,1.6,45,33,TEAL)
	block(4.62,110,19,.45,43,31,GLASS,2)
	for z in [109.,123.5,138.,152.5]:
		block(5.1,z,18,1.,1.35,33,TEAL)
		block(6.1,z,18,.12,.45,33,LIGHT)
	for y in [18,38,50]:block(5.1,109,y,1.1,45,1.5,TEAL)
	block(3.,107,17,6.,49,2.3,TIMBER)
	block(3.,107,19.35,6.,49,.75,LIGHT)
	for i in 10:
		block(3.5,108+i*4.8,49,4.,4.8,5.,CREAM if i%2==0 else "60a57a")
		block(5.,108.45+i*4.8,47.8,2.5,3.9,1.4,BONE if i%2==0 else "418973")
	# Velvet counter, returned against the side wall. Lift-up staff flap on the right.
	block(4,127,0,92,14,2.2,DARK)
	block(5,127,2,90,13,13,TIMBER)
	for i in 4:
		var x:=6.+i*22
		block(x,140,3.,21,.6,10.5,TRIM)
		block(x+1,140.65,4.,19,.4,8.5,"ae6741")
		block(x+9,141.1,9.,2.5,.7,1.15,GOLD)
	block(4,126,14.3,92,16,2.,TRIM)
	block(4,125.7,16.3,92,16.6,1.,METAL)
	block(4,126,17.3,92,16,1.,GREEN)
	block(5,127,18.31,90,14,.4,TEAL)
	for i in 3:
		var x:=33.+i*25.
		block(x-6,128.5,18.75,12,11,.9,HONEY)
		block(x-5.5,129,19.65,11,10,1.,INK)
		jewel(x,134,20.6,4.4,["de4266","4cc6fb","13c488"][i])
	block(5,111,0,13,16,17,TRIM)
	block(5,110,17,14,17,1.5,HONEY)
	block(8,112,18.5,9,12,.9,WINE)
	block(8,113,19.4,8,10,.3,CREAM)
	for i in 3:block(10,115+i*2,19.7,5,.65,.2,TIMBER)
	plant(14,163,0.)
	plant(110,96,0.)
	block(116,127,0,5,14,18,TRIM)
	block(116,141,2,5,.7,13,TIMBER)
	block(117,126,18,4,15,1.5,METAL)
	# In the cutaway the glazed street frontage is represented by the sill,
	# jewellery displays, and an openwork frame around the actual door.
	block(4,201,0,87,11,11,TEAL)
	block(4,211.9,2,87,.4,1.2,METAL)
	block(4,200,11,88,12,1.3,HONEY)
	block(4,200,12.3,88,12,.7,CREAM)
	for i in 3:
		var x:=27.+i*24.
		block(x-5,202,13,10,7,1,BRASS)
		lathe(x,205,14,[[0,4.8],[3,3.6],[9,2],[10,2.3]],BLUE,8,.72)
		for side in [-1.,1.]:rod(Vector3(x+side*2.9,22,206),Vector3(x,18,208),.48,GOLD)
		jewel(x,208,16,1.6,["fa5e7b","9bf5fc","a182f8"][i])
	for x in [5,89,118]:
		block(x,209,0,3,3,59,TEAL)
		block(x,212,3,3,.35,52,JADE)
		block(x,209,56,3,3,2,METAL)
	block(89,209,58,32,3,3,TEAL)
	block(89,209,61,32,3,1,LIGHT)
	block(92,209,0,26,3,2,BRASS)
	block(92,210,2,26,1.6,10,GREEN)
	block(93,211.6,3,24,.6,7,TEAL)
	for y in [12,49]:block(92,210,y,26,1.6,1.4,HONEY)
	block(112,208,16,1.5,5,6,GOLD)
	block(115,211,16,3,1.8,4,BRASS)
	block(118,212,16,2,1,4,BRASS)
	block(93,195,.1,24,12,.35,TRIM)
	block(94,196,.5,22,10,.3,"a64a3e")
	for z in [197.,204.]:block(95,z,.8,20,.7,.15,LIGHT)
	# Packing bench and steel safe in the stockroom.
	block(5,29,0,12,12,22,INK)
	block(6,41,2,10,1,18,BLUE)
	lathe(11,42,12,[[0,3],[1,3],[1.6,1.6]],METAL,8,1.,Vector3.BACK)
	for x in [40,67]:
		for z in [49,58]:block(x+11,z+15,0,3,3,16,TRIM)
	block(50,63,12,32,13,4,TRIM)
	block(49,62,16,34,14,2,HONEY)
	block(52,63,18,13,11,.5,CREAM)
	block(67,64,18,11,9,6,"b77844")
	block(71,64,18,1.3,9,6.2,LIGHT)
	block(67,68,24,11,1,.25,LIGHT)
	# Solid rear wall with a real opening only behind the last stack.
	block(0,22,0,96,2,68,"ba8056")
	block(119,22,0,2,3,68,TRIM)
	block(96,22,48,23,2,20,TRIM)
	block(0,22,68,121,4,3,HONEY)
	for i in 4:drawers(4+i*23.,24.)
	return mesh()

func drawers(x:float,z:float) -> void:
	block(x,z,0,23,5,47,DARK)
	for y in [0.,25.,45.]:block(x,z,y,23,6,2,TIMBER)
	block(x+.5,z,47,22,6,1,LIGHT)
	for j in 3:
		for i in 2:
			var a:=x+1.+10.75*i
			var b:=2.+7.65*j
			block(a,z+5,b,9.9,.8,6.9,"a16542" if (i+j)%2==0 else "965338")
			block(a+3.3,z+5.8,b+3,3.2,.65,1.55,GOLD)
	for a in [x,x+21.5]:block(a,z+5,27,1.5,1,18,TIMBER)
	block(x+1,z+5,27,21,1,1.1,HONEY)
	for i in 2:
		var a:=x+6.+i*10.
		block(a-3.6,z+3,28.1,7.2,3.5,1.6,BLUE)
		lathe(a,z+4.5,29.7,[[0,3.3],[3,3.7],[6+i*2,1.6]],["80b9aa","bd96c9","db9964","bfd4d2"][posmod(int(x/23)+i,4)],6,.6,Vector3(-.18+i*.35,1,0))

func sliding_unit() -> ArrayMesh:
	drawers(0.,0.)
	return mesh()

func partition() -> ArrayMesh:
	for span in [Vector2(0,14),Vector2(35,86)]:
		block(span.x,62,0,span.y,3,67,"f4d6a1")
		block(span.x,62,0,span.y,4,16,GREEN)
		for i in range(2,int(span.y)-8,10):block(span.x+i,66,2,9,.4,11,JADE)
		block(span.x,65,14,span.y,2,2,TRIM)
		block(span.x,65,16,span.y,2,.8,LIGHT)
		block(span.x,66,0,span.y,.9,2,DARK)
	block(14,62,47,21,3,20,CREAM)
	for x in [11,35,117]:block(x,62,0,3.5,5,67,TRIM)
	block(11,62,46,27.5,5,3,TRIM)
	block(0,62,65,121,5,4,TRIM)
	block(0,62,69,121,5,2,HONEY)
	block(0,66,64,121,1,1,METAL)
	block(60,65,23,37,1.6,25,TRIM)
	block(61,66.6,24,35,1,23,METAL)
	block(62,67.6,25,33,1,21,TEAL)
	var a:=Vector3(67,38,69)
	var b:=Vector3(72,43,69)
	var c:=Vector3(85,43,69)
	var d:=Vector3(90,38,69)
	var e:=Vector3(78.5,27,69)
	for pair in [[a,b],[b,c],[c,d],[d,e],[e,a],[a,d],[b,e],[c,e]]:rod(pair[0],pair[1],.76,GOLD)
	return mesh()

func inner_door() -> ArrayMesh:
	block(0,0,0,21,1.75,46,TIMBER)
	for y in [3,22]:
		block(2,1.75,y,17,.5,15,TRIM)
		block(3,2.25,y+1,15,.4,13,"a9633b")
	block(2,1.75,40,17,.5,3,TRIM)
	lathe(4,2.5,19,[[0,1],[1,1.6],[2,1]],GOLD,8,1.,Vector3.BACK)
	return mesh()

func flap() -> ArrayMesh:
	block(0,0,-1,21,12,2,TIMBER)
	block(0,0,1,21,12,1,GREEN)
	block(0,12,-1,21,1,2.5,METAL)
	return mesh()

func latch() -> ArrayMesh:
	block(0,0,0,6,1.3,1.6,GOLD)
	block(0,1.3,-.5,1.5,.65,2.6,LIGHT)
	return mesh()

func plaque() -> ArrayMesh:
	for dx in [-4.,4.]:rod(Vector3(0,6,0),Vector3(dx,1,0),.42,BRASS)
	block(-6,0,-4,12,1,6,DARK)
	block(-5.5,1,-3.5,11,.35,5,JADE)
	block(-4,1.4,-1.6,8,.25,1,GOLD)
	block(-5.5,-.35,-3.5,11,.35,5,WINE)
	block(-3,-.7,-1.6,6,.35,1,CREAM)
	return mesh()

# Inside face of the masonry behind the first landing. The camera peels
# past this return before rounding the corner to face the stairs.
func recess() -> ArrayMesh:
	block(90,-1,0,31,2,52,SLATE,7)
	block(91,1,0,31,1,3,TRIM)
	block(101,1,0,3,1.2,51,TRIM)
	block(101,2,24,3,3,1.5,BRASS)
	block(101,2,33,3,3,1.5,BRASS)
	block(101,2,25,3,3,8,GOLD,3)
	return mesh()

func shutter() -> ArrayMesh:
	for i in 12:
		block(0,0,-(i+1)*3,81,1.3,3,TEAL)
		block(0,1.3,-(i+1)*3,81,.25,.65,"37776c")
	block(0,0,-36,81,1.6,1.2,BRASS)
	return mesh()

func jewel(x:float,z:float,y:float,r:float,tone:String) -> void:
	lathe(x,z,y,[[0,r*.53],[r*.58,r],[r*.85,r],[r*1.5,r*.5]],tone,8,1.,Vector3.UP,5)
	lathe(x-.3*r,z+.24*r,y+1.5*r,[[0,r*.19],[.62,r*.1]],"fffcdd",5,1.,Vector3.UP,3)

func plant(x:float,z:float,y:float) -> void:
	lathe(x,z,y,[[0,3.6],[7,5],[8.5,5.5]],"ad5039",8)
	lathe(x,z,y+8.45,[[0,5.6],[1,5.6]],LIGHT,8)
	for i in 11:
		var a:=TAU*i/11.
		var length:=8.+(7*i)%9
		var dir:=Vector3(cos(a),.7+float(i%3)*.7,sin(a))
		lathe(x,z,y+9,[[0,.3],[length*.55,2.6],[length,.12]],["387759","83a941","a8c85c","287453"][i%4],5,.55,dir)

func stairs() -> ArrayMesh:
	block(0,65,-6,X0,22,6,TIMBER)
	block(0,65,-1,X0,22,1,TREAD)
	# Back of the bank of drawers on the upper landing.
	block(0,63.3,48,41,1.7,5,TRIM)
	block(0,63.3,0,2,1.7,48,TRIM)
	block(25,63.3,0,16,1.7,48,DARK)
	for x in [25,38]:block(x,65,0,3,1,48,TIMBER)
	block(0,65,52,41,1,1,HONEY)
	block(0,65,47,41,1,1,METAL)
	block(2,65,3,22,1,2,TRIM)
	block(2,62.75,0,22,1,48,DARK,10)
	# First tread is one riser below the landing. Treads touch the next
	# vertical board, including the final flush tread on the cellar floor.
	for i in COUNT:
		var x:=X0+i*RUN
		var h:=-(i+1)*RISE
		block(x,65,h-RISE-1.,RUN,22,RISE,TIMBER)
		block(x,65,h-1.4,RUN,22,1.4,TREAD)
		block(x+RUN-.72,65,h-.95,.8,22,1.05,LIGHT)
		block(x,86.8,h-4.75,RUN+.05,.6,4.,TRIM)
	# Joinery along the exposed diagonal.
	for z in [66.,86.]:
		var a:=Vector3(X0,-6,z)
		var b:=Vector3(END_X,-DROP-6,z)
		rod(a,b,1.5,DARK)
		if z<70:
			for i in range(0,COUNT+1,4):
				var p:=Vector3(X0+i*RUN,-i*RISE,z)
				rod(p,p+Vector3.UP*15.,.85,TIMBER)
			rod(a+Vector3.UP*21.,b+Vector3.UP*21.,1.,METAL)
		else:
			rod(a+Vector3.BACK,b+Vector3.BACK,.64,HONEY)
	# Small square brass lanterns on the outer stringer.
	for i:int in [0,5,10,15]:
		var x:=X0+i*RUN
		var h:=-i*RISE
		block(x-1.,85,h-3,2.5,2.5,10,TRIM)
		block(x-1.75,84.25,h+6,4,4,1,METAL)
		block(x-1.25,84.75,h+7,3,3,4,GOLD,3)
		block(x-1.75,84.25,h+11,4,4,1,DARK)
		lathe(x+.25,86.25,h+12,[[0,2],[2,.3]],METAL,4)
	return mesh()

func cellar() -> ArrayMesh:
	var h:=-DROP
	block(0,2,h-10,121,85,9,SHALE)
	block(0,2,h-7.5,121,85,1.5,"594968")
	block(0,2,h-2,121,85,2,SLATE,6)
	block(0,2,h,121,3,DROP-7,SLATE,7)
	block(0,2,h,3,85,DROP-7,SLATE,7)
	# Masonry riser between stair and cellar.
	for i in COUNT:
		var x:=X0+i*RUN
		block(x,62,h,RUN,3,DROP-i*RISE-1,SLATE,7)
	block(0,62,h,X0,3,DROP-7,SHALE)
	for x in [4,60,115]:
		block(x,4.9,h,4,4,DROP-7,"513a4e")
		for u in [0,8,59]:block(x-.5,4.7,h+u,5,4.7,3,"735166")
	var basin_start:=vertices.size()
	# Old washstand at the foot of the stairs.
	block(79,30,h,14,14,15,"574457")
	block(78,29,h+15,16,16,2,"9a8583")
	lathe(86,37,h+17,[[0,4],[3,6],[4,6]],"b8bab1",10)
	lathe(86,37,h+21,[[0,5],[.2,5]],BLUE,10)
	rod(Vector3(87,h+17,30),Vector3(87,h+26,30),.9,BRASS)
	rod(Vector3(87,h+26,30),Vector3(87,h+26,35),.9,BRASS)
	for i in range(basin_start,vertices.size()):vertices[i]-=Vector3(69,0,19)*GRID
	for y in [31,44]:
		block(25,5,h+y,33,6,1.5,TIMBER)
		for j in 4:
			lathe(29+j*8,8,h+y+1.5,[[0,2],[4+j%2,2],[6,1],[8,1]],["397188","be6f44","8271ac","548286"][j],8)
	var bench_start:=vertices.size()
	# Single workbench with a lamp, a stoppered potion and a crystal cluster.
	for x in [53,88]:
		for z in [12,29]:block(x,z,h,3.5,3.5,15,TRIM)
	block(52,12,h+4,39,21,1.5,TIMBER)
	block(51,11,h+10,41,22,5,TRIM)
	block(50,10,h+15,43,24,2.,TIMBER)
	block(50,10,h+17,43,24,1.,HONEY)
	for i in 3:
		block(52+i*13,33,h+11,12,.42,3.6,TIMBER)
		block(57+i*13,33.5,h+12,2,.9,1.5,GOLD)
	block(64,14,h+18,18,17,.65,TEAL)
	lathe(73,22,h+18.7,[[0,7.5],[1.75,7.5],[2.25,6.5]],BRASS,10)
	lathe(73,22,h+21,[[0,6.4],[.8,6.4]],"224863",10)
	for i in 5:
		var a:=TAU*i/5.
		var dir:=Vector3(cos(a)*.52,1,sin(a)*.52)
		var l:=9.+(i*3)%5
		lathe(73+2*cos(a),22+2*sin(a),h+21.5,[[0,1.3],[l*.73,2.3],[l,0.08]],"47e6df",5,1.,dir,8)
	lathe(73,22,h+21.4,[[0,3],[12,3.25],[17,.08]],"72ffff",6,1.,Vector3.UP,8)
	lathe(86,13.8,h+18,[[0,2.2],[1,3.6],[5,3.4],[7,1.45],[10,1.45]],"b078ef",8,1.,Vector3.UP,5)
	block(85,12.8,h+28,2,2,1.8,HONEY)
	lathe(57,27,h+18,[[0,4.4],[2,4.4],[3,2.1]],BRASS,8)
	lathe(57,27,h+21,[[0,2.1],[6,2.6],[9,2.1]],"ffcc73",8,1.,Vector3.UP,3)
	lathe(57,27,h+30,[[0,3.55],[1,3.55],[3,.8]],BRASS,8)
	for dx in [-2.5,2.5]:
		rod(Vector3(57+dx,h+21,27),Vector3(57+dx,h+30,27),.48,DARK)
	for i in range(bench_start,vertices.size()):
		vertices[i]+=Vector3(11,0,5)*GRID
	return mesh()
