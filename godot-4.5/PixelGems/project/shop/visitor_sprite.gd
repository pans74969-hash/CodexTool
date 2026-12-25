extends RefCounted

# Each line runs from the centre seam to the right. The shared face, hair,
# collar and accessories can be replaced independently. One cell = two pixels.
const BASE := {
	"#":"211d30", "s":"ffcf9d", "r":"e89571", "d":"a25148", "p":"fa8870",
	"w":"fffae2", "c":"ffdfa4", "t":"c58962", "g":"ffd05e", "b":"a55d32",
	"i":"4a2a34", "q":"fff7c3", "n":"583440"
}
const LOOKS := [
	{"H":"fffae5","h":"e0deeb","m":"aaa5be","l":"736781","o":"39304e",
	 "J":"5bc0a1","j":"20847b","k":"18555c","a":"18314a"},
	{"H":"ffbf73","h":"cd693b","m":"a44330","l":"792836","o":"461e31",
	 "J":"ff9574","j":"bf4144","k":"88243a","a":"481f36"}
]
const COAT:=[
	"ddddd#####",
	"rrrd#ccwwc##",
	"ssr#cwwwwctk##",
	"sr#cwwwcctkjjj##",
	"r#cwwwcttajjJJjk#",
	"#cwwcttajjjjjjjjk#",
	"tccttaJJjjjjjjkjjk#",
	"tttajjjjjjjjjjkjjk#",
	"aaajjjjjjjjjjkkkjjk#",
	"akkkkkkkkkjjjakkjjk#",
	"akjjjjjjjjjjakkkjjk#",
	"akjjjjjjjjjjakkkjjk#",
	"akjjjjjjjjjjakkkjjk#",
	"akjjjjjjjjjjakkkjjk#",
	"akjjjjjjjjjjakkkjjk#"
]
const JACKET:=[
	"ddddd#####",
	"rrrd#w#jjjk##",
	"ssr#ww#jjJjjk##",
	"sr#wwwckjJJJjjk#",
	"r#wwcctkjjjjjjjk#",
	"#wctttakkkkkJJjjk#",
	"cctcckajjjjkjjJjjk#",
	"twwcckajjjkjjjjjjk#",
	"gwwctajjjkjjjjjkjjk#",
	"wwctajjjkjjjjjkkjjk#",
	"wwctajjjkjjjjjkkjjk#",
	"wwctajjjkjjjjjkkjjk#",
	"wwctajjjkjjjjjkkjjk#",
	"wwctajjjkjjjjjkkjjk#",
	"wwctajjjkjjjjjkkjjk#"
]
const FACE:=[
	"rrrrrrrrrrdd#",
	"sssssssssrrrd#",
	"sssssssssssrd#",
	"sssssssssssrd#",
	"ssssssssssssr#",
	"ssssssssssssr#",
	"ssssssssssssr#r#",
	"ssssssssssssrdr#",
	"ssssssssssssrrd#",
	"ssssssppppssrd#",
	"ssssssppppsr#",
	"sssssssssssr#",
	"ssssssssssrd#",
	"sssssssssrd#",
	"ssssssssrr#",
	"ssssssrr##",
	"rrrrrr##",
	"######"
]
const BUN:=[
	"#####",
	"hhhHm##",
	"mhhhHHm#",
	"hmhhhmml#",
	"lhmmhmlm#",
	"lllmlll#",
	"ggggbb#",
	"######"
]
const SILVER:=[
	"#######",
	"hHHHHhh##",
	"mhhHHHHhh##",
	"lmhhhhHHHhm#",
	"hhmmhhhhHhhm#",
	"hhhmmhhhhhhhm#",
	"mhhhhmmhhhhhm#",
	"lmhhhhhmhhhmm#",
	"rolmhhhmmmmhm#",
	".rrllmmhhhhmm#",
	"...rrllmmhmml#",
	".....rroollll#",
	"........rlmml#",
	".........rlml#",
	"..........rl#"
]
const BOB:=[
	"######",
	"hhhHhh###",
	"hhhhhHHhh##",
	"hhhhhhhhhhm#",
	"mhhmhhhhmhhm#",
	"hhmmhhmhhmhhm#",
	"HHhhHHhhHHhmhm#",
	"hHHhhHHhhhmhmh#",
	"hhhhhhhmhmhhhml#",
	"mhmhhmmhmhhhmml#",
	"lmmmhhmlhmhhmml#",
	"olmlmmorllmhmml#",
	"rrolorr.rolhmml#",
	"...r.....rlhhml#",
	".........rlhhml#",
	".........rlhmml#",
	"..........lhmml#",
	"..........lhmml#",
	"..........lhmml#",
	"..........lmml#",
	"..........lmml#",
	"..........lmmml#",
	"..........olmml#",
	"..........#oll#",
	"...........###"
]
const SPECS:=[
	"...iiiii",
	"..ig...gi",
	".ig.....gi",
	"ii.......ii#",
	".i.......i",
	".i.......i",
	"..i.....i",
	"...iiiii"
]
const PIN:=["..#.",".#g#","#qwgb",".#gb","..#."]
const CLASP:=["##","gg#","bjg#","kJb#","akb#","gg#","##"]

var swatch:Dictionary
var canvas:Image

func stamp(rows:Array,x:int,y:int,mirror:=true) -> void:
	for row in rows.size():
		for col in rows[row].length():
			var ink:String=rows[row][col]
			if ink==".":continue
			var u:int=20+x+col
			canvas.set_pixel(u,y+row,swatch[ink])
			if mirror:canvas.set_pixel(39-u,y+row,swatch[ink])

func make(guest:int,blink:bool) -> Texture2D:
	swatch=BASE.duplicate()
	swatch.merge(LOOKS[guest])
	for token in swatch:swatch[token]=Color(swatch[token])
	canvas=Image.create(40,46,false,Image.FORMAT_RGBA8)
	stamp(COAT if guest==0 else JACKET,0,31)
	stamp(FACE,0,14)
	if guest==0:
		stamp(BUN,0,0)
		stamp(SILVER,0,5)
		stamp(["...llmm","..l"],0,17)
		stamp([".b","bqg#",".gb#",".##"],12,24)
		stamp(SPECS,0,19)
		stamp(["Hhhm","HHhhm",".HHhhm","..HHhhm","....Hhhm","......hhm"],-4,6,false)
	else:
		stamp(BOB,0,4)
		stamp(["....nnn","...n...n"],0,18)
		stamp(PIN,9,14,false)
		stamp(PIN,13,12,false)
	if blink:
		stamp(["iii"],4,23)
	else:
		stamp(["###","##i","i##"],4,21)
		stamp(["w"],5,21)
	stamp(["r"],0,25)
	if guest==0:
		stamp([".n","n"],0,27)
		stamp(CLASP,0,36)
	else:
		stamp([".ii","id"],0,27)
	return ImageTexture.create_from_image(canvas)
