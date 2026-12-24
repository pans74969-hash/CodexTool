extends "res://workshop/bench.gd"

const NAVY:=Color("17223b")
const IVORY:=Color("fff6df")
const GOLD:=Color("efb85e")
const STAR:=Color("ffed9f")
const PINE:=Color("0d5348")
const WINE:=Color("88203a")
var night:=0.
var clock:=0.

func tint(a:String,b:String) -> Color:
	return Color(a).lerp(Color(b),night)

func gleam(x:int,y:int,r:int,c:Color) -> void:
	box(x-r,y,2*r+1,1,c)
	box(x,y-r,1,2*r+1,c)
	if r>=3: box(x-1,y-1,3,3,c)
	box(x,y,1,1,Color.WHITE)

func halo(x:int,y:int,r:int,c:Color,power:float) -> void:
	if power<.02: return
	for i in [r,roundi(r*.67),roundi(r*.38)]:
		oval(x,y,i,i,Color(c,power*.22))

func sky() -> void:
	var top:=tint("6ba9d6","0e1535")
	var mid:=tint("bde6ed","293263")
	var low:=tint("fff3d9","ac5a79")
	for i in 37:
		var t:=i/36.
		box(0,4*i,216,4,top.lerp(mid,t/.55) if t<.55 else mid.lerp(low,(t-.55)/.45))
	# The low winter sun gives way to a crescent over the tree line.
	var y:=roundi(59.+99.*night)
	var sun:=Color("fff9db")
	halo(36,y,25,sun,1.-night)
	oval(36,y,10,10,sun)
	if night>.1:
		var moon_y:=roundi(45.+94.*(1.-night))
		halo(177,moon_y,18,Color("ffe5aa"),night*.64)
		for i in range(-10,11):
			var w:=roundi(sqrt(100.-i*i))
			var stop:=w
			if absi(i+3)<10: stop=mini(w,5-roundi(sqrt(100.-(i+3)*(i+3))))
			if stop>=-w: box(177-w,moon_y+i,w+stop+1,1,Color(IVORY,night))
	for j in 32:
		var x:=(j*157+25)%216
		var sy:=10+(j*31+19)%99
		var glint:=sin(clock*2.3+j*13.)
		if glint>.83 and night>.5: gleam(x,sy,2,Color(IVORY,night))
		else: box(x,sy,1,1,Color(IVORY,night*(.65+.35*glint)))
	for i in 2:
		var shade:=tint("97bdd2","41416a") if i==0 else tint("729ebf","242e57")
		var snow:=tint("e0eff2","8f81a3") if i==0 else tint("b1d6e3","545480")
		for x in range(0,216,2):
			var row:=roundi(115.+i*18.+16.*sin(x*.048+i*2.2)-12.*absf(sin(x*.102+i)) +2.*sin(x*.63))
			box(x,row,2,160-row,shade)
			box(x,row,2,2+roundi(4.*absf(sin(x*.125))),snow)
	box(0,146,216,64,tint("d9eaed","767ca2"))
	for j in 18:
		var x:=(j*35+3)%217
		var h:=12+(j*11)%21
		for row in range(0,h,2):
			var w:=row/5+1
			box(x-w,142-h+row,w*2,3,tint("78a2b0","253354"))

func chalet(x:int,y:int,w:int) -> void:
	var side:=tint("86535a","402741")
	var front:=tint("bb7760","834453")
	var roof:=tint("954344","65253d")
	var snow:=tint("fffdf0","bac4ec")
	box(x-w,y-w,2*w,w,NAVY)
	box(x-w+1,y-w,2*w-2,w-1,front)
	box(x+3,y-w,w-4,w-1,side)
	box(x+w/2,y-w-10,4,10,NAVY)
	box(x+w/2-1,y-w-11,6,2,snow)
	for row in range(w+2):
		var n:=row
		box(x-n,y-2*w+row,2*n+1,1,roof)
		box(x-n-1,y-2*w+row-1,3,2,snow)
		box(x+n-1,y-2*w+row-1,3,2,snow)
	box(x-w-2,y-w,2*w+5,2,NAVY)
	for z in [-1,1]:
		var a:int=x+z*(w/2)-2
		box(a-1,y-8,6,7,NAVY)
		box(a,y-7,4,5,tint("82afba","ffa547"))
		box(a,y-7,1,4,tint("bfdee1","fff6a0"))
		box(a,y-5,4,1,side)
		halo(a+1,y-5,7,GOLD,night*.64)
	box(x-1,y-2*w+5,3,3,tint("582d3d","ffdd78"))
	for j in 4:
		var puff:=fmod(clock*4.+j*4.,16.)
		oval(x+w/2+2+roundi(puff*.56),y-w-13-roundi(puff),1+j%2,1,Color(IVORY,.47-.026*puff))

func pine(x:int,base:int,h:int,decorated:bool) -> void:
	var deep:=tint("143b49","0b162c")
	var leaf:=tint("23685e","123643")
	var light:=tint("448c79","225460")
	var snow:=tint("fffef3","c3cde9")
	var ice:=tint("b7d9df","7985ac")
	box(x-3,base-16,7,17,deep)
	for i in range(3,-1,-1):
		var y:=base-h+(h*i)/6
		var height:=h*(21+i*3)/70
		var width:=h*(9+i*4)/80
		for j in height:
			var w:=maxi(1,roundi(float(j)*width/height))
			var left:=x-w-j%3/2
			box(left,y+j,2*w+1,1,deep)
			if j>=height-2: continue
			box(left+1,y+j,maxi(1,2*w-2),1,leaf)
			box(left+1,y+j,w,1,light)
			if j<height*2/3:
				box(left,y+j,maxi(1,w/2+1),1,ice)
				box(left,y+j,maxi(1,w/3+1),1,snow)
				box(x+w-w/3,y+j,maxi(1,w/3),1,ice)
			if j==height-4: box(left,y+j,2*w,1,deep)
		if decorated:
			for k in 3:
				var a:=x+(k-1)*width*2/3
				var b:=y+height-6-((k+i)%3)*2
				var color:Color=[Color("fc4f49"),Color("ffd95d"),Color("68dfde")][(i+k)%3]
				halo(a,b,6,color,night*.91)
				box(a-2,b-1,5,3,deep)
				box(a-1,b-2,3,5,deep)
				box(a-1,b-1,3,3,color)
				box(a-1,b-1,1,1,IVORY)
	if decorated:
		halo(x,base-h,10,GOLD,night)
		gleam(x,base-h,4,GOLD)
		gleam(x,base-h,2,IVORY)

func garland() -> void:
	for x in 216:
		var y:=roundi(3.+14.*absf(sin(PI*x/108.)))
		box(x,y,1,3,NAVY)
		box(x,y,1,1,Color("5f8056"))
		if x%3==0:
			var side:=1 if x%6 else -1
			box(x-1,y-2,2,5,PINE)
			box(x+side,y-3,1,3,Color("32845c"))
	for i in 14:
		var x:=6+roundi(i*203./13.)
		if absi(x-108)<13: continue
		var y:=roundi(10.+14.*absf(sin(PI*x/108.)))
		var bulb:Color=[Color("eb384d"),Color("ffc04c"),Color("37c697"),Color("ff9561")][i%4]
		var energy:=smoothstep(.03+.02*(i%5),.59+.07*(i%5),night)*(.90+.10*sin(clock*3.+i))
		box(x-1,y-6,3,6,NAVY)
		box(x-2,y-4,5,2,GOLD)
		halo(x,y,13,bulb,energy*1.4)
		oval(x,y,4,5,NAVY)
		oval(x,y,3,4,bulb.lerp(IVORY,.36*energy))
		oval(x,y,2,3,Color(IVORY,energy))
		box(x-2,y-2,2,2,Color.WHITE)
	# Gold star suspended from the centre of a velvet bow.
	var ruby:=Color("d63340")
	for side in [-1,1]:
		for j in 13:
			var h:=mini(6,2+j/2)
			box(108+side*j,6-h,1,2*h+1,WINE)
			if j<11: box(108+side*j,6-h+1,1,h+1,ruby)
			if j>4 and j<11: box(108+side*j,5-h+2,1,1,Color("ff8960"))
		for j in 11:
			var xx:int=108+side*(4+j/2)
			box(xx-2,9+j,5,1,WINE)
			box(xx-1,9+j,3,1,ruby)
	box(105,3,7,7,WINE)
	box(106,4,5,5,Color("ff634c"))
	box(107,10,2,12,GOLD)
	halo(108,25,13,GOLD,night)
	var widths:=[0,1,1,2,7,6,5,4,3,4,4,5,2]
	for i in widths.size():
		var w:int=widths[i]
		box(108-w,18+i,2*w+1,1,Color("b16a34"))
		if w>0: box(108-w+1,18+i,2*w-1,1,GOLD)
		if i<9: box(108-w+1,18+i,w,1,STAR)
	box(106,29,5,3,tint("98c9e2","1c2249"))
	gleam(108,24,2,IVORY)

func plinth() -> void:
	var navy:=Color("17273e")
	var gilt:=Color("b86e38")
	var top:=tint("26555c","482740")
	var glow:=tint("2ee3ad","ff497b")
	oval(108,202,78,6,tint("98b8ce","424361"))
	oval(108,195,72,12,navy)
	box(36,184,145,12,navy)
	oval(108,194,70,11,gilt)
	oval(108,192,70,11,GOLD)
	oval(108,190,69,11,navy)
	box(39,184,139,9,navy)
	for x in [44,49,56,65,149,158,165,170]:
		box(x,188,2,8,gilt)
	oval(108,183,73,13,navy)
	oval(108,183,71,12,GOLD)
	oval(108,182,69,11,STAR)
	oval(108,182,66,10,navy)
	oval(108,181,64,9,top)
	for i in 5:
		oval(108,181,45-i*6,7-i,Color(glow,.1+.065*i))
	for j in 22:
		var x:=roundi(108.+sin(j*8.6+clock*.86)*34.)
		var y:=181+roundi(sin(j*19.8+clock)*4.)
		box(x,y,1+j%5,1,Color(glow.lerp(IVORY,.42),.75))
	for i in range(-4,5):
		oval(108+14*i,198-roundi(i*i*.26),2,2,gilt)
		box(108+14*i,197-roundi(i*i*.26),1,1,STAR)
	gleam(108,198,3,GOLD)

func display(surface:Node2D,t:float,light:float,hits:Array[int]) -> void:
	canvas=surface
	night=light
	clock=t
	box(0,0,216,320,tint("6ba9d6","0e1535"))
	surface.draw_set_transform(Vector2(0,53))
	landscape()
	var ice:=tint("e0edf2","8589b3")
	box(0,206,216,61,ice)
	for side in [-1,1]:
		oval(108+side*108,248,86,30,tint("f8fcfa","b9bdda"))
		oval(108+side*98,269,87,27,tint("cadfeb","6f789f"))
		pine(108+side*101,242,51,true)
	surface.draw_set_transform_matrix(Transform2D.IDENTITY)
	for i in 6:
		var c:=tint("ca842c","ffed9f") if hits[i]==0 else tint("98b0c9","54557f")
		gleam(68+i*16,279,4,c)
	garland()

func plaque(lit:bool,pressed:bool) -> void:
	box(0,208,216,112,NAVY)
	box(0,209,216,2,GOLD)
	box(0,212,216,108,Color("fff3d9"))
	box(0,214,216,1,Color("e8cca1"))
	for x in [13,152]:
		box(x,223,51,1,Color("bf915d"))
		gleam(x+25,223,3,Color("bd774a"))
	label("圣 诞 奇 迹",228,11,WINE)
	label("亚历山大变石",249,18,NAVY)
	var hue:="红紫色" if night>.72 else "蓝绿色" if night<.28 else "红绿交映"
	var tone:=PINE if night<.32 else WINE
	label(hue+"   ·   拖动旋转",265,11,tone)
	var y:=275+(2 if pressed else 0)
	var body:=Color("23696a") if lit else Color("bc3041")
	for i in 3:
		var c:Color=[NAVY,GOLD,body][i]
		box(27+i,y+i,162-2*i,34-2*i,c)
		box(23+i,y+4+i,170-2*i,26-2*i,c)
	box(29,y+3,158,1,Color(IVORY,.39))
	box(29,y+30,158,2,Color(NAVY,.38))
	label("切回日光" if lit else "点亮圣诞灯",y+22,15,IVORY)
	for x in [46,170]: gleam(x,y+16,4,STAR)

func paint(surface:Node2D,t:float,light:float,lit:bool,pressed:bool) -> void:
	canvas=surface
	night=light
	clock=t
	landscape()
	garland()
	plaque(lit,pressed)

func landscape() -> void:
	sky()
	chalet(39,149,12)
	chalet(173,145,11)
	chalet(197,151,14)
	oval(102,173,150,23,tint("faffff","a6acd1"))
	box(0,173,216,37,tint("e0edf2","8589b3"))
	pine(30,162,54,false)
	pine(186,170,48,false)
	pine(8,181,91,true)
	pine(208,184,94,true)
	for j in 107:
		var y:=roundi(fposmod(j*71.+clock*(7.+j%13),185.))
		var x:=roundi(fposmod(j*113.+clock*4.+4.*sin(j+.045*y),216.))
		var r:=2 if j%6==0 else 1
		box(x,y,r,r,Color(Color.WHITE,.55+.42*(j%3)*.5))
	plinth()
