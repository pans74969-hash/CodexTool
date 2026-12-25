extends "res://shop/joinery.gd"

# Close-up of the visitor's gloved hand and the folded silk it carries.
const VELVET:="292233"
const CUFF:="153e43"
const EDGE:="c98944"

func ribbon(a:Vector3,b:Vector3,c:Vector3,d:Vector3,color:String,mode:=1) -> void:
	face([a,b,c,d],(b-a).cross(c-a).normalized(),color,mode)

func tilt(start:int,origin:Vector3,angle:float) -> void:
	for i in range(start,vertices.size()):
		var p:=vertices[i]/GRID
		vertices[i]=(origin+(p-origin).rotated(Vector3.UP,angle))*GRID
		normals[i]=normals[i].rotated(Vector3.UP,angle)

func visitor() -> void:
	var first:=vertices.size()
	lathe(-4,-26,-37,[[0,33],[28,25],[52,28],[81,34],[122,33]],"16464b",16,.65,Vector3.UP,6)
	# Inner waistcoat and leather belt.
	lathe(-4,-26,3,[[0,28],[6,28]],"46252a",16,.73)
	for y in [3,8]: lathe(-4,-26,y,[[0,28.4],[.8,28.4]],"9e5736",16,.73)
	for i in 10:
		var pt:=Vector3(-3+2.8*i,22-i*1.58,-5.7-.24*i*i)
		lathe(pt.x,pt.z,pt.y,[[0,.78],[.4,.85]],GOLD,8,1.4,Vector3.BACK,3)
	for y in [13,23,33,43]:
		lathe(-6,-7,y,[[0,2],[1,2],[1.5,1.6]],GOLD,10,1.,Vector3.BACK,3)
	# Pleated outer coat.
	for side in [-1,1]:
		for i in range(7):
			var x:float=-5+side*(13+i*4.55)
			var y:float=4+abs(i-4)*2
			var front:=float(2+3*(i%2)-i*.98)
			var a:=Vector3(x,y,front)
			var b:=Vector3(x+4.55*side,4+abs(i-3)*2,2+3*((i+1)%2)-(i+1)*.98)
			var c:=Vector3(-5+side*(8+(i+1)*4),55,-2-i)
			var d:=Vector3(-5+side*(8+i*4),55,-1-i)
			if side<0: ribbon(b,a,d,c,CUFF,6)
			else: ribbon(a,b,c,d,CUFF,6)
			rod(a,b,.83,EDGE,3)
			rod(a.lerp(d,.07),b.lerp(c,.07),.38,EDGE,3)
			if i==0:
				rod(a,d,1,EDGE,3)
				rod(a.lerp(b,.51),d.lerp(c,.51),.46,EDGE,3)
	# Pendant in a gold bezel.
	for side in [-1,1]:
		rod(Vector3(-4+side*9,47,6),Vector3(-4,28,6),.54,EDGE,3)
	lathe(-4,6,25,[[0,4],[1,4.5],[2,3.3]],GOLD,8,1.32,Vector3.BACK,3)
	lathe(-4,8,25,[[0,3.1],[1.5,2.3],[2.2,.97]],"06947a",8,1.36,Vector3.BACK,8)
	tilt(first,Vector3(0,0,-18),-.17)
	# Forearm with gathered shirt and embroidered cuff.
	var wrist:=Vector3(-25,9,16)
	var axis:=Vector3(.63,-.32,.74).normalized()
	var elbow:=wrist-axis*37.
	lathe(elbow.x,elbow.z,elbow.y,[[0,14],[8,15],[19,13],[24,14],[27,12],[28,9]],"f4deaf",14,.95,axis,7)
	lathe(elbow.x,elbow.z,elbow.y,[[27,10],[28,11],[36,9],[37,9]],"12403e",12,1.,axis)
	for h in [28,30,36]:
		var r:=float(11.4-(h-28)*.2)
		lathe(elbow.x,elbow.z,elbow.y,[[h,r],[h+.9,r]],EDGE,12,1.,axis,3)
	# Model the metacarpals, each finger joint, the nails of the glove and thumb.
	var hand:=Vector3(-19,5.3,22)
	var heading:=Vector3(.74,-.32,.68).normalized()
	lathe(wrist.x-1,wrist.z-1,wrist.y,[[0,7.6],[6,7.4],[12,8.1],[14,7.3],[16,4.4]],VELVET,14,.58,heading,9)
	for j in 4:
		var root:=hand+Vector3(.68,0,-.74)*(j-1.5)*3.68+heading*4.
		var tip:=Vector3(-16+j*4.28,2.75,36-1.45*j-absf(j-1.7)*1.7)
		var middle:=root.lerp(tip,.54)+Vector3(0,1.,.1)
		var axis1:=middle-root
		var axis2:=tip-middle
		lathe(root.x,root.z,root.y,[[-1,2.05],[axis1.length(),1.83]],VELVET,9,.88,axis1,9)
		lathe(middle.x,middle.z,middle.y,[[-.6,1.82],[axis2.length()-.8,1.58],[axis2.length()+.2,.89]],VELVET,9,1.,axis2,9)
		if j==2:
			lathe(root.x,root.z,root.y,[[1,2.2],[2.7,2.15]],GOLD,10,1.,axis1,3)
			lathe(root.x+1.4,root.z+1.,root.y+1.65,[[0,1.5],[.6,1.3],[.9,.81]],"0aa289",8,1.,Vector3.UP,8)
	var thumb:=Vector3(.94,-.28,-.02)
	lathe(-16,18,6,[[0,3],[6,2.6],[11,1.91],[12,1.1]],VELVET,10,1.,thumb,9)
	for j in 3:
		var a:=Vector3(-23+j*2,11.,21-j*2)
		rod(a,a+Vector3(6,-2.95,4),.24,"83615a")

func silk(x:float,z:float) -> Vector3:
	var u:=Vector2(x,z)
	var h:=.94+.29*sin(x*.42+z*.36)+.2*cos(z*.5-x*.1)
	h+=(maxf(absf(x),absf(z))/22.)**3*(1.+sin(x*.47)*cos(.23*z)*.9)
	h+=2.4*exp(-.031*(u-Vector2(-15,-19)).length_squared())
	var p:=u.rotated(.32)
	return Vector3(p.x,h,p.y+54.)

func still_life() -> void:
	block(-100,0,-15,200,115,15,TIMBER,4)
	block(-100,-4,-6,200,4,6,TRIM)
	block(-100,-1,-.3,200,1,.3,METAL,3)
	for i in range(-22,22,2):
		for j in range(-22,22,2):
			ribbon(silk(i,j),silk(i,j+2),silk(i+2,j+2),silk(i+2,j),BONE,5)
	for s in [-1,1]:
		for i in range(-22,22,2):
			for a in [silk(s*22,i),silk(i,s*22)]:
				var b:=silk(s*22,i+2) if a==silk(s*22,i) else silk(i+2,s*22)
				ribbon(a,b,Vector3(b.x,0,b.z),Vector3(a.x,0,a.z),"976554")
	# Left foreground loupe.
	var p:=Vector3(-32,2,74)
	var dir:=Vector3(.535,0,.845)
	rod(p+dir*10,p+dir*18,2.15,METAL,3)
	rod(p+dir*16,p+dir*45,3.1,"321d23")
	for d in [16,18,21,38]: rod(p+dir*d,p+dir*(d+1.),3.24,GOLD,3)
	lathe(p.x,p.z,0,[[0,11],[1,12.2],[4,12.2],[4.8,11.7],[4.8,10.3],[4,10.3]],METAL,32,1.,Vector3.UP,3)
	lathe(p.x,p.z,4,[[0,10.42],[.3,10.4]],GLASS,32,1.,Vector3.UP,10)
	# Leather journal, paged block, gilt protective corners and silk bookmark.
	var first:=vertices.size()
	block(11,85,0,48,46,1.3,VELVET)
	block(12,86,1,46,44,4,CREAM)
	block(11,85,5,48,46,1.4,"184745",11)
	block(10,85,0,3,46,6.6,"1e4242")
	block(11,85,6.45,4.3,1.4,.5,METAL,3)
	block(11,85,6.45,1.4,4.3,.5,METAL,3)
	block(22,79,2,4.5,7,.5,"a63131")
	tilt(first,Vector3(11,0,85),.34)
	var a:=Vector3(18,7,95)
	var u:=Vector3(.83,0,-.55)
	lathe(a.x,a.z,a.y,[[0,.21],[6,1.55],[7,.89],[10,1.25]],GOLD,8,1.,u,3)
	lathe(a.x,a.z,a.y,[[9,1.7],[38,1.6]],"391f29",10,1.,u)
	for d in [9,12,27,29]: lathe(a.x,a.z,a.y,[[d,1.8],[d+.8,1.8]],METAL,10,1.,u,3)

func foliage() -> void:
	block(-145,-135,-35,290,150,2,"8d643f",12)
	block(32,-130,-34,6,130,50,"312b2e")
	block(31,-130,14,8,130,4,TRIM)
	for z in [-93,-42,-10]:
		block(35,z,17,3,3,88,"563326")
	lathe(52,9,0,[[0,10],[17,14],[18,15],[21,15]],"613434",14)
	lathe(52,9,21,[[0,13],[.8,12]],"2d1d27",14)
	for i in 36:
		var angle:=i*2.4
		var r:=13.+i%5*3.
		var top:=Vector3(52+cos(angle)*r,25+i*19%20,9+sin(angle)*r)
		var base:=Vector3(52,20,9)
		var mid:=base.lerp(top,.62)+Vector3.UP*6.
		var side:=Vector3(cos(angle+PI/2),0,sin(angle+PI/2))*(3.+i%3)
		var c:String=["184334","487539","91aa40","236044"][i%4]
		rod(base,mid,.35,"486532")
		for s in [-1,1]:
			var corner:Vector3=mid+side*s-Vector3.UP*1.5
			face([top,corner,mid,base],Vector3(s*.5,.8,0),c)
		rod(mid,top,.23,"abc455")

func model() -> ArrayMesh:
	visitor()
	still_life()
	foliage()
	for i in vertices.size(): vertices[i]=vertices[i]/GRID
	return mesh()
