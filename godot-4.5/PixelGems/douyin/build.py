from pathlib import Path
import sys,re,shutil
base=Path(__file__).resolve().parent
root=Path(sys.argv[1]).resolve()
ref=Path(sys.argv[2]).resolve()
out=Path(sys.argv[3]).resolve()
project=out.parent/(out.name+"-src")
if project.exists() or out.exists() or root in out.parents:
 raise SystemExit("Choose a new output path outside the project")
shutil.copytree(root,project,ignore=shutil.ignore_patterns('.godot','check_*.gd*'))
def patch(name,fn):
 p=project/name
 p.write_text(fn(p.read_text(encoding='utf8')),encoding='utf8')
patch('project.godot',lambda s:s.replace('workshop/grind.tscn','workshop/christmas.tscn').replace('像素宝石图鉴 · Pixel Gems','宝石工坊'))
# Keep logical coordinates, but render the 2D canvas and font atlas at display resolution.
patch('project.godot',lambda s:s.replace('window/stretch/mode="viewport"','window/stretch/mode="canvas_items"').replace('window/stretch/aspect="keep"','window/stretch/aspect="expand"'))
for name in ['main.gd','gallery/gallery.gd']:
 patch(name,lambda s:re.sub(r'get_tree\(\).quit\(\d?\)','return',s))
# Visible preview identifier independent of server-side draft numbering.
badge = sys.argv[4] if len(sys.argv)>4 else ""
if badge and not re.fullmatch(r"[A-Za-z0-9.-]{1,12}",badge):
 raise ValueError("Invalid build label")
def grind(s):
 if badge:
  s=s.replace('page.draw_ui()', 'page.draw_ui()\n\tfront.draw_string(ThemeDB.fallback_font,Vector2(8,283),"'+badge+'",HORIZONTAL_ALIGNMENT_LEFT,-1,9,Color("43546b"))')
 s=s.replace('front.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST','texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST')
 s=s.replace('ui.box(0,0,216,320,Art.PAPER)','ui.box(-512,-768,1240,1824,Art.PAPER)')
 i=s.index('\tif OS.has_feature("web"):',s.index('var start_page'))
 j=s.index('\tshow_page("detail"',i)
 s=s[:i]+s[j:]
 s=s.replace(' or (OS.has_feature("web") and JavaScriptBridge.eval("location.hash===\'#ruby\'"))','')
 i=s.index('\tif OS.has_feature("web"):',s.index('else: reset(0)'))
 j=s.index('func show_page',i)
 s=s[:i]+(base/'bridge.gdpart').read_text()+s[j:]
 i=s.index('\tif OS.has_feature("web"):',s.index('func show_page'))
 j=s.index('\t\tget_window().title',i)
 s=s[:i]+'\tif not OS.has_feature("web"):\n'+s[j:]
 s=s[:s.index('func announce')]+ 'func announce(_gem:int) -> void:\n\tpass\n\n'+s[s.index('func reset('):]
 # The 3D mask must be present when the halves first separate.
 # Only defer the costly 2D gem shader while the shell is intact.
 s=s.replace('ruby.shell.crystal.visible=mining','ruby.shell.crystal.visible=mining\n\t\t$Stone.visible=not mining or ruby.splitting or ruby.shell.opened')
 return s.replace('e.index,e.position','e.index,to_local(e.position)').replace('(-1,e.position','(-1,to_local(e.position)')
patch('workshop/grind.gd',grind)
patch('workshop/detail.gd',lambda s:re.sub(r'\t\tif web_label:.*?elif not title','\t\tif not title',re.sub(r'\tweb_label=.*','\tweb_label=false',s),flags=re.S))
patch('workshop/ore_tray.gd',lambda s:re.sub(r'func sync_labels.*?func update_case','func sync_labels(_enabled:bool) -> void:\n\tpass\n\nfunc update_case',re.sub(r'\tweb_labels=.*','\tweb_labels=false',s),flags=re.S))
# Reflow the picker while keeping the workshop and collection at native aspect.
def picker(s):
 s=s.replace('func lay_out(batch:Array)', """var extra:=0
func fit_height(height:float) -> void:
	var next:=clampi(floori((height-288.)*.5),0,64)
	if extra==next: return
	extra=next
	if ready_for_ore():
		clear_rocks()
		lay_out(pool)
		update_rocks()
		update_case()
		queue_redraw()

func lay_out(batch:Array)""")
 s=s.replace('var width:float=[0.,90.,76.,50.][rows]', """var room:=minf(extra/50.,1.)
	var width:float=[0.,90.,76.,50.][rows]+roundf(room*[0.,10.,15.,24.][rows])""")
 s=s.replace('var p:=Vector3(x,y,width)',"""if rows>1:
			y+=roundf(extra*lerpf(-.52,.66,floorf(i*.5)/(rows-1)))
		var p:=Vector3(x,y,width)""")
 s=s.replace('Mode.ORES: shrink=1.', 'Mode.ORES: shrink=1.; lift=0.')
 s=s.replace('jewel_case.occupied=0',"""if jewel_case.stowed: jewel_case.position.y-=extra
	jewel_case.occupied=0""")
 s=s.replace('gem.visible=first+i<archive.entries.size() and (flying or lift>.005)','gem.visible=not jewel_case.stowed and first+i<archive.entries.size() and (flying or lift>.005) and (focus<1. or i==selected)')
 s=s.replace('var center:=PAGER','var center:=PAGER+Vector2i(0,extra-7 if ores else 0)')
 s=s.replace('ORE_BAR.has_point(pos)','ORE_BAR.has_point(pos-Vector2(0,extra-7))')
 s=s.replace('ICON_HIT.has_point(pos) and hit(pos)<0','ICON_HIT.has_point(pos+Vector2(0,extra)) and hit(pos)<0')
 return s
patch('workshop/ore_tray.gd',picker)
def controls(s):
 s=s.replace('func infinite_rect()',"""func picker_top() -> Vector2:
	return Vector2(0,-tray.extra) if stage==Stage.CHOOSE and tray and tray.ready_for_ore() else Vector2.ZERO

func infinite_rect()""")
 s=s.replace('infinite_rect().has_point(pos)','infinite_rect().has_point(pos-picker_top())').replace('Station.speed_rect(stage==Stage.CHOOSE).has_point(pos)','Station.speed_rect(stage==Stage.CHOOSE).has_point(pos-picker_top())')
 s=s.replace('not Rect2(Vector2.ZERO,SIZE).has_point(p)','not Rect2(Vector2.ZERO,SIZE).grow_individual(0,-picker_top().y,0,-picker_top().y).has_point(p)')
 return s.replace('Vector2(8,283)','Vector2(8,276-picker_top().y if stage==Stage.CHOOSE else 248)')
patch('workshop/grind.gd',controls)
patch('workshop/detail.gd',lambda s:s.replace('		if not web_label and w.speed_visible():','		w.front.draw_set_transform(w.picker_top())\n		if not web_label and w.speed_visible():').replace('		if w.stage==Stage.CHOOSE:\n			if w.pointer','		w.front.draw_set_transform(Vector2.ZERO)\n		if w.stage==Stage.CHOOSE:\n			if w.pointer'))
patch('workshop/alexandrite.gd',lambda s:re.sub(r'\t\tJavaScriptBridge.eval.*','\t\tpass',s))
patch('workshop/gem_archive.gd',lambda s:s[:s.index('func restore')]+'''var bridge:JavaScriptObject
func restore() -> void:
	if OS.has_feature("web"):
		bridge=JavaScriptBridge.get_interface("GemHost")

func save() -> void:
	if bridge: bridge.save(Marshalls.variant_to_base64(entries))
''')
# Wheel and contact lighting are drawn in separate layers.
def finish_wheel(s):
 # Keep the wheel on the foreground canvas. Bake the lip and its shadow once.
 i=s.index('	var img:=Image.create')
 j=s.index('	return ImageTexture.create_from_image',i)
 s=s[:i]+(base/'lap.gdpart').read_text()+s[j:]
 s=s.replace('var opacity:=visibility*lerpf(1.,.42,engagement)','var opacity:=visibility')
 # Offset the spindle in projection; don't change stock fit or grinding depth.
 s=s.replace('var visibility:=0.',"""var visibility:=0.
var arrival:=0.
var raised:=0.""")
 s=s.replace('visibility=smoothstep(0.,.33,w.age)',"""visibility=1.
	var incoming:=1.-smoothstep(0.,.68,arrival)
	if w.grinder:
		incoming*=1.-smoothstep(0.,.30,w.grinder.elapsed) if w.grinder.sequential==1 else 0.
		if w.grinder.contact: incoming=0.
	var outgoing:float=w.buff.reveal if w.buff else 0.
	raised=maxf(incoming,outgoing)
	visibility=1.-smoothstep(.68,1.,raised)""")
 s=s.replace('func wheel(surface:',(base/'depth.gdpart').read_text()+'func wheel(surface:')
 s=s.replace('var pos:=CENTER',"""var pos:=REST
	# The head approaches from above, then retracts toward the viewer.
	var lift:=1.-pow(1.-raised,2.)
	var retreat:=smoothstep(.20,1.,raised)
	var mag:=1.+.17*lift
	var pivot:=pos+Vector2(18.*retreat,-12.*lift-111.*retreat)
	canvas.draw_set_transform(pivot-pos*mag,0.,Vector2.ONE*mag)""")

 i=s.index('	for i in 18:',s.index('func wheel('))
 j=s.index('func gem_shadow(',i)
 s=s[:i]+(base/'rim.gdpart').read_text()+s[j:]
 return s
patch('workshop/side_station.gd',finish_wheel)
patch('workshop/grind.gd',lambda s:s.replace('		station.spin=fposmod','		station.arrival=minf(.68,station.arrival+dt)\n		station.spin=fposmod'))
# Draw controls above the raised wheel.
def layer(s):
 block="		if w.at_wheel():\n			if not w.free_action(): w.station.wheel(w.front,w.buff!=null)\n"
 return s.replace(block,"").replace("		var title:=specimen_title()",block+"		var title:=specimen_title()")
patch('workshop/detail.gd',layer)
# Leave the contact schedule untouched. Give the final lift its own wall clock.
patch('workshop/grind.gd',lambda s:s.replace('else: buff.advance(dt*grind_speed*buff.duration/18.6 if station else dt)',"""elif station:
				var last:=buff.duration-buff.REVEAL
				var amount:=dt*grind_speed*buff.duration/18.6
				if buff.elapsed>=last: amount=dt*buff.REVEAL/.64
				else: amount=minf(amount,last-buff.elapsed)
				buff.advance(amount)
			else: buff.advance(dt)"""))
def shadows(s):
 i=s.index('	if stage==Stage.DONE and station:',s.index('func _draw()'))
 j=s.index('	if page.backdrop()',i)
 s=s[:i]+"""	if station and (stage==Stage.DONE or at_wheel()):
		var normal:=at_wheel() and not free_action()
		if normal: station.cast_floor(self)
		var pressure:float=station.engagement if normal else 0.
		station.cast_stone(self,piece.hull,orientation,$Stone.position+Vector2(86,84),float(mat.get_shader_parameter("scale_px")),pressure)
		return
"""+s[j:]
 return s.replace('	mat.set_shader_parameter("lap_face",active)',"""	mat.set_shader_parameter("lap_face",active)
	var rim:=Vector4.ZERO
	if at_wheel() and not free_action():
		var lift:=station.raised
		var rise:=1.-pow(1.-lift,2.)
		var retreat:=smoothstep(.20,1.,lift)
		var center:=Vector2(108.+18.*retreat,157.-12.*rise-111.*retreat)
		var delta:=center-pos+Vector2(5.,10.)*(1.+2.*rise)
		rim=Vector4(delta.x,delta.y,80.*(1.+.17*rise),station.visibility*(1.-.7*rise))
	mat.set_shader_parameter("rim_shadow",rim)""")
patch('workshop/grind.gd',shadows)
def contact(s):
 s=s.replace('uniform int lap_face','uniform vec4 rim_shadow=vec4(0.);\nuniform int lap_face')
 s=s.replace('	vec2 offset=floor(pixel)',"""	if (covered && rim_shadow.w>0.) {
		float gap=abs(length(pixel-center-rim_shadow.xy)-rim_shadow.z+4.);
		col*=1.-rim_shadow.w*.28*(1.-smoothstep(1.,10.,gap));
	}
	vec2 offset=floor(pixel)""")
 s=s.replace('if (reveal>0. && reveal<1.)','if (lap_face==-3 && reveal>0. && reveal<1.)')
 i=s.index('				float edge=',s.index('// Light only the visible surface'))
 j=s.index('			}\n		} else {',i)
 return s[:i]+(base/'contact.gdshaderpart').read_text()+s[j:]
patch('gallery/gem.gdshader',contact)
patch('workshop/machine_sound.gd',lambda s:s.replace('func _ready() -> void:',"""func _ready() -> void:
	# Gain on the existing mix only. Leave headroom for overlapping impacts.
	if not AudioServer.has_meta("gem_gain"):
		var limiter:=AudioEffectHardLimiter.new()
		limiter.pre_gain_db=4.0
		limiter.ceiling_db=-1.0
		AudioServer.add_bus_effect(0,limiter)
		AudioServer.set_meta("gem_gain",true)"""))
tool=Path.home()/'.agents/skills/douyin-interact-bridge-skill/assets/godot/tools/tool.py'
def run(args):
 sys.argv=[str(tool),*args,'--project',str(project)]
 # Upstream initializes validation only in split mode.
 code=tool.read_text(encoding='utf8').replace("if 'custom_config' in validation:", "if detail and 'custom_config' in validation:")
 try: exec(compile(code,str(tool),'exec'),dict(__name__='__main__',__file__=str(tool)))
 except SystemExit as e:
  if e.code: raise
run(['prepare'])
run(['export','--output',str(out)])
helpers='\n'.join((ref/f).read_text(encoding='utf8').replace('export function','function') for f in ('safe-layout.js','cloud-progress.js'))
entry=out/'game.js'
entry.write_text('(function(){\n'+helpers+'\n'+(base/'host.js').read_text(encoding='utf8')+'\n})();\n'+entry.read_text(encoding='utf8'),encoding='utf8')
# The CLI web simulator loads godot.js directly instead of game.js.
loader=out/'godot/godot.js'
boot=entry.read_text(encoding='utf8').split("require('./douyin-scene-events.js')")[0]
assert 'GemHost' in boot and 'module.exports' not in boot
loader.write_text("if(!globalThis.GemHost && typeof dy!=='undefined'){\n"+boot+"\n}\n"+loader.read_text(encoding='utf8'),encoding='utf8')
