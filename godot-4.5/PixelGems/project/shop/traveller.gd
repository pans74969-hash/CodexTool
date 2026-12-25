extends "res://shop/joinery.gd"

const SKIN:="ffca97"
const HAIR:="78372b"
const LOCK:="a14c2b"
const LINEN:="ffedc6"

# Swept elliptical sections [x, height, depth, lateral radius, depth radius].
func sweep(rows:Array,c:String,mode:=1,sides:=12) -> void:
	var previous:Array=[]
	for r in rows:
		var ring:Array=[]
		for i in sides:
			var a:=TAU*(i+.5)/sides
			ring.append(Vector3(r[0]+r[3]*cos(a),r[1],r[2]-r[4]*sin(a)))
		if previous.is_empty():
			face(ring,Vector3.DOWN,c,mode)
		else:
			for i in sides:
				var j:=(i+1)%sides
				var n:Vector3=(ring[j]-ring[i]).cross(ring[i]-previous[i]).normalized()
				face([previous[i],previous[j],ring[j],ring[i]],n,c,mode)
		previous=ring
	face(previous,Vector3.UP,c,mode)

func jewel(x:float,h:float,z:float,r:float,c:String) -> void:
	lathe(x,z,h,[[0,r],[.9,r],[1.35,.76*r]],GOLD,8,1.,Vector3.BACK,3)
	lathe(x,z+1.35,h,[[0,.78*r],[1,.47*r]],c,8,1.,Vector3.BACK)

func visitor() -> void:
	# Shirt, waistcoat, neck, folded scarf.
	sweep([[5,-16,-27,19,11],[5,12,-26,19,11],[5,27,-26,22,14],[5,38,-27,20,11],[5,43,-28,9,7]],"167b75",8)
	lathe(5,-28,39,[[0,8],[8,6],[18,6]],"d68664")
	for s in [-1,1]:
		var x:=float(5+s*20)
		sweep([[x+s*7,4,-12,6,7],[x+s*5,14,-19,8,9],[x+s*4,27,-24,8,10],[x+s*2,34,-26,9,10],[x,39,-26,7,7],[x-s*3,40,-27,4,5]],LINEN)
		face([Vector3(5,26,-11),Vector3(5+s*13,40,-18),Vector3(5+s*7,44,-20),Vector3(5,38,-14)],Vector3.BACK,LINEN)
		rod(Vector3(5+s*12,40,-18),Vector3(5+s*15,18,-16),1.25,TEAL)
		jewel(5+s*14,28,-14.5,1.4,METAL)
	for h in [8,15,22]: jewel(5,h,-12,1.2,METAL)
	# Hands rest on the far edge, sleeve cuffs sit behind the knuckles.
	for s in [-1,1]:
		var x:=float(5+(23 if s<0 else 16)*s)
		var end:=10. if s<0 else 9.
		rod(Vector3(5+s*26,9,-18),Vector3(x,5,-4),7.4,LINEN)
		rod(Vector3(x,5,-6),Vector3(x,4,-1),6.8,"dfb886")
		rod(Vector3(x,4,-3),Vector3(x,3.8,-1),7.1,LINEN)
		sweep([[x-s,0,1,5,6],[x-s,3,2,5.5,7],[x,6,1,4,5],[x,7,0,2,3]],SKIN)
		for j in 4:
			var fx:float=x-s*(j*2.3-2)
			rod(Vector3(fx,3.5,3),Vector3(fx-s*2,.95,end+3-absf(j-1.6)*1.75),1.38,SKIN)
		rod(Vector3(x-s*4,3,0),Vector3(x-s*8,1.6,7),1.8,SKIN)
	# Satchel strap.
	rod(Vector3(-12,40,-21),Vector3(0,24,-11),2.7,TRIM)
	rod(Vector3(0,24,-11),Vector3(20,0,-13),2.7,TRIM)
	rod(Vector3(-11,39,-18.4),Vector3(1,23.4,-8.5),.52,HONEY)
	jewel(-4,29,-9,2.0,BRASS)
	for j in range(5):
		var a:=j*2.8
		rod(Vector3(a,23.-a*1.2,-8.6),Vector3(a+.7,22.16-a*1.2,-8.6),.29,"dd9456")
	sweep([[5,34,-26,6,12],[5,39,-26,12,13],[5,43,-26,13,13],[5,47,-27,8,9]],"c63f36",13)
	sweep([[16,26,-11,.4,1],[13,31,-11,3,2],[11,39,-12,2,2]],"b52b37")
	sweep([[11,36,-12,2,2],[11,39,-12,4,3],[11,42,-13,2,2]],"e45d31")
	# Hair behind shoulders, plait, ears and chin.
	lathe(5,-36,41,[[0,13],[13,17],[29,17],[38,15],[43,9]],"542334",16,.62)
	sweep([[20,45,-22,4,3],[21,53,-24,4,4],[18,61,-27,3,2]],HAIR,7)
	for j in 5:
		var x:float=21+1.15*cos(j*PI)
		var z:float=-12-j*2
		lathe(x,z,30+5*j,[[0,1],[4,4+j*.35],[7,3],[9,1]],LOCK if j%2==0 else HAIR,8,.83,Vector3.UP,7)
	lathe(21,-12,30,[[0,2.4],[2,2.6]],GOLD,8,1.,Vector3.UP,3)
	sweep([[18,23,-10,.4,.4],[21,26,-11,3,2],[21,31,-12,1.5,1.8]],HAIR,7)
	for s in [-1,1]:
		lathe(5+14*s,-27,57,[[0,.8],[3,3.3],[7,3],[9,1]],"f9ae79")
		jewel(5+15*s,57,-24,1.35,"26c1a3")
		lathe(5+15*s,-23,51,[[0,.1],[3,1.6],[5,.5]],GOLD,6,1.,Vector3.UP,3)
	sweep([[5,51,-24,2,3.8],[5,52,-25,5,7],[5,55,-26,9,9],[5,60,-28,13,13],[5,68,-29,14,14],[5,76,-29,14,13],[5,82,-30,11,10]],SKIN,6,24)
	for s in [-1,1]:
		sweep([[5+s*11,54,-20,.25,.25],[5+s*13,61,-20,1.7,2.1],[5+s*13.1,69,-21,3.7,5],[5+s*11,77,-23,6,8],[5+s*9,82,-25,6,6]],HAIR,7)
	# Side-swept fringe.
	sweep([[-8,62,-17,.2,.2],[-6,70,-16,3,2.5],[0,75,-16,7.5,3],[5,79,-19,8,4],[6,83,-23,7,6]],LOCK,7)
	sweep([[-3,68,-13,.1,.1],[2,73,-13,3,1.5],[7,77,-15,4,3],[7,81,-18,4,3]],HAIR,7)
	sweep([[18,62,-18,.4,.2],[16,69,-17,3,3],[13,76,-17,5,3],[11,82,-22,6,5]],LOCK,7)
	# Straw travelling hat with a folded ribbon and a stone hatpin.
	lathe(5,-29,77.65,[[0,27.1],[.6,27.25]],BRASS,24,.92)
	lathe(5,-29,78,[[0,27],[1,28],[2,27],[4,18],[11,16],[14,13],[14.5,9]],"efb44f",24,.92,Vector3.UP,9)
	lathe(5,-29,81,[[0,18.9],[4.9,17.55]],"176860",24,.92)
	lathe(5,-29,85.4,[[0,17.8],[.55,17.6]],GOLD,24,.92,Vector3.UP,3)
	lathe(5,-29,81,[[0,19],[.7,19]],"34ad87",24,.92)
	jewel(17,83.6,-15,3.25,"2bcbb0")
	for f in [Vector3(12.5,85.4,-11),Vector3(19.2,87,-14)]:
		for j in 5:
			var a:=j*TAU/5+.37
			lathe(f.x+cos(a)*2.,f.z,f.y+sin(a)*2.,[[0,1.35],[.5,1.28]],BONE,6,1.,Vector3.BACK,12)
		lathe(f.x,f.z+.6,f.y,[[0,1.2],[.5,1.15]],"ffac27",6,1.,Vector3.BACK,12)
