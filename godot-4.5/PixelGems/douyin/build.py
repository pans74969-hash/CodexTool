from pathlib import Path
import os,sys,re,shutil
import mobile
import audio_pack
base=Path(__file__).resolve().parent
root=Path(sys.argv[1]).resolve()
ref=Path(sys.argv[2]).resolve()
out=Path(sys.argv[3]).resolve()
project=out.parent/(out.name+"-src")
if project.exists() or out.exists() or root in out.parents:
 raise SystemExit("Choose a new output path outside the project")
shutil.copytree(root,project,ignore=mobile.ignore(root))
(project/'openplay.json').write_text('{"customDetailEntryButton":true}',encoding='utf8')
def patch(name,fn):
 p=project/name
 p.write_text(fn(p.read_text(encoding='utf8')),encoding='utf8')
patch('project.godot',lambda s:s.replace('workshop/grind.tscn','workshop/christmas.tscn').replace('像素宝石图鉴 · Pixel Gems','宝石工坊'))
# Keep logical coordinates, but render the 2D canvas and font atlas at display resolution.
patch('project.godot',lambda s:s.replace('window/stretch/mode="viewport"','window/stretch/mode="canvas_items"').replace('window/stretch/aspect="keep"','window/stretch/aspect="expand"'))
# Visible preview identifier independent of server-side draft numbering.
badge = sys.argv[4] if len(sys.argv)>4 else ""
if badge and not re.fullmatch(r"[A-Za-z0-9.-]{1,12}",badge):
 raise ValueError("Invalid build label")
def grind(s):
 s=s.replace('page.draw_ui()', 'page.draw_ui()\n\tdraw_detail_entry()')
 s=s.replace('func cancel_pointer() -> void:', 'func cancel_pointer() -> void:\n\tentry_pointer=-2')
 s=s.replace('var extra:=-picker_top().y', '''if entry_pointer!=-2: return
	if pointer==-2 and in_feed and entry_hit.has_point(p):
		entry_pointer=id
		entry_pressed=true
		front.queue_redraw()
		return
	var extra:=-picker_top().y''')
 s=s.replace('func pointer_move(id: int,p: Vector2) -> void:', '''func pointer_move(id: int,p: Vector2) -> void:
	if id==entry_pointer and not entry_hit.has_point(p):
		entry_pressed=false
		front.queue_redraw()
		return''')
 s=s.replace('func pointer_up(id: int,p: Vector2,canceled: bool=false) -> void:', '''func pointer_up(id: int,p: Vector2,canceled: bool=false) -> void:
	if id==entry_pointer:
		entry_pointer=-2
		front.queue_redraw()
		if not canceled and entry_pressed and in_feed and entry_hit.has_point(p) and tray.archive.bridge:
			tray.archive.bridge.enterWorkshop()
		return''')
 if badge:
  s=s.replace('page.draw_ui()', 'page.draw_ui()\n\tfront.draw_string(ThemeDB.fallback_font,Vector2(8,276-picker_top().y if stage==Stage.CHOOSE else 248),"'+badge+'",HORIZONTAL_ALIGNMENT_LEFT,-1,9,Color("43546b"))')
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
 s=s.replace('func lay_out(batch:Array)', """func fit_height(height:float) -> void:
	var next:=clampi(floori((height-288.)*.5),0,64)
	if extra==next: return
	extra=next
	if mode==Mode.PREVIEW and not pending_preview.is_empty() and not rocks.is_empty():
		# The viewport changed between two staggered builds. Keep one layout.
		var batch:=pending_preview.duplicate()
		clear_rocks()
		pending_preview=batch
	if ready_for_ore() and not rocks.is_empty():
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
 s=s.replace('var center:=PAGER','var center:=PAGER+Vector2i(0,extra-7 if ores else 0)')
 s=s.replace('ORE_BAR.has_point(pos)','ORE_BAR.has_point(pos-Vector2(0,extra-7))')
 return s
patch('workshop/ore_tray.gd',picker)
patch('workshop/gem_archive.gd',lambda s:s[:s.index('func restore')]+'''var bridge:JavaScriptObject
func restore() -> void:
	if OS.has_feature("web"):
		bridge=JavaScriptBridge.get_interface("GemHost")

func save() -> void:
	if bridge: bridge.save(Marshalls.variant_to_base64(entries))
''')
# The station and contact shader are shared with the native workshop.
mobile.optimize(project,patch)
tool=Path.home()/'.agents/skills/douyin-interact-bridge-skill/assets/godot/tools/tool.py'
def run(args):
 sys.argv=[str(tool),*args,'--project',str(project)]
 # Upstream initializes validation only in split mode.
 code=tool.read_text(encoding='utf8').replace("if 'custom_config' in validation:", "if detail and 'custom_config' in validation:")
 try: exec(compile(code,str(tool),'exec'),dict(__name__='__main__',__file__=str(tool)))
 except SystemExit as e:
  if e.code: raise
app_id=os.environ.get('DOUYIN_APP_ID')
run(['prepare',*(['--app-id',app_id] if app_id else [])])
split=os.environ.get('DOUYIN_SPLIT')=='1'
args=audio_pack.presets(project,out,split)
run(['export','--output',str(out),*args])
helpers='\n'.join((ref/f).read_text(encoding='utf8').replace('export function','function') for f in ('safe-layout.js','cloud-progress.js'))
entry=out/'game.js'
host=(base/'host.js').read_text(encoding='utf8').replace('const splitMusic=false;', 'const splitMusic='+str(split).lower()+';')
if split:
 # Locate the exact packaged MP3 at build time, keeping one copy and a PCK fallback.
 track=(project/'assets/quiet_workshop.mp3').read_bytes()
 offset=(out/'detail/detail.bin').read_bytes().find(track)
 if offset>=0:
  host=host.replace('const bedRange=null;',f'const bedRange=[{offset},{offset+len(track)}];')
entry.write_text('(function(){\n'+helpers+'\n'+host+'\n})();\n'+entry.read_text(encoding='utf8'),encoding='utf8')
# The CLI web simulator loads godot.js directly instead of game.js.
loader=out/'godot/godot.js'
boot=entry.read_text(encoding='utf8').split("require('./douyin-scene-events.js')")[0]
assert 'GemHost' in boot and 'module.exports' not in boot
loader.write_text("if(!globalThis.GemHost && typeof dy!=='undefined'){\n"+boot+"\n}\n"+loader.read_text(encoding='utf8'),encoding='utf8')
