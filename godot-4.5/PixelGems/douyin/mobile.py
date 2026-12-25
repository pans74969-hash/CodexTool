"""Build-only optimizations for the Douyin workshop copy."""
from pathlib import Path
import os
import shutil
import subprocess
import tempfile


def ignore(root):
    # The TTSDK creates a fresh all_resources preset, ignoring Web exclusions.
    unused = {
        '.': ['main.gd*', 'main.tscn', 'crystal.gdshader*', 'finish.gdshader*'],
        'gallery': ['gallery.gd*', 'gallery.tscn'],
        'specimen': ['rock_gallery.*', 'specimen.gd*', 'specimen.tscn'],
        'workshop': ['alexandrite.gd*', 'alexandrite.tscn', 'winter_village.gd*'],
        'assets': ['piano', 'facet_*.wav*', 'phrase_*.wav*', 'motor.mp3*', 'grind.mp3*',
                   'polish.mp3*', 'success.mp3*', 'miss.mp3*'],
    }

    def exclude(folder, files):
        local = Path(folder).relative_to(root).as_posix()
        return shutil.ignore_patterns('.godot', 'check_*.gd*', *unused.get(local, []))(folder, files)
    return exclude


def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Review Douyin patch for {old!r}")
    return source.replace(old, new)


def bake_station(project, source):
    # Run the actual drawing routines once in Godot. Keep exact RGBA, including
    # transparent edges, without invoking the editor's texture import filters.
    constants = ''.join(line for line in source.splitlines(True)
                        if line.startswith(('const GRIT', 'const FELT', 'const RADIUS')))
    disc = source[source.index('func disc_texture'):source.index('func fit_stock')]
    floor = source[source.index('\tif shadow_maps.is_empty():'):source.index('\tvar rise:=', source.index('func cast_floor'))]
    generator = ('extends SceneTree\nconst INK:=Color("1c1926")\n' + constants +
                 disc.replace('-> ImageTexture:', '-> Image:').replace('ImageTexture.create_from_image(img)', 'img') +
                 '''func emit(img:Image) -> void:
	var png:=img.save_png_to_buffer()
	var check:=Image.new()
	if check.load_png_from_buffer(png)!=OK or check.get_data()!=img.get_data():
		quit(1)
		return
	print("BAKED:",Marshalls.raw_to_base64(png))
func _initialize() -> void:
	for tones in [GRIT,FELT]: emit(disc_texture(tones))
''' + floor.replace('if shadow_maps.is_empty():', 'if true:').replace(
                     'shadow_maps.append(ImageTexture.create_from_image(img))', 'emit(img)') +
                 '\tquit()\n')
    with tempfile.TemporaryDirectory() as tmp:
        script = Path(tmp) / 'bake.gd'
        script.write_text(generator, encoding='utf8')
        result = subprocess.run([os.environ.get('GODOT_BIN') or 'godot', '--headless',
                                 '--path', project, '--script', script, '--log-file', Path(tmp)/'bake.log'],
                                stdout=subprocess.PIPE, check=True, timeout=45)
    images = [line[6:] for line in result.stdout.decode().splitlines() if line.startswith('BAKED:')]
    if len(images) != 4:
        raise ValueError('Missing workshop textures')
    source = once(source, disc, '''static func baked(data:String) -> ImageTexture:
	var image:=Image.new()
	var status:=image.load_png_from_buffer(Marshalls.base64_to_raw(data))
	assert(status==OK)
	return ImageTexture.create_from_image(image)

''')
    source = once(source, 'for tones in [GRIT,FELT]: discs.append(disc_texture(tones))',
                  f'discs.append(baked("{images[0]}"))\n\tdiscs.append(baked("{images[1]}"))')
    return once(source, floor, '\tif shadow_maps.is_empty():\n' +
                ''.join(f'\t\tshadow_maps.append(baked("{img}"))\n' for img in images[2:]))


def gem_surface(source):
    # gem.gdshader already quantizes UVs to 172 x 168. Shade each cell just once,
    # regardless of the physical DPR. The rest of the UI stays at native resolution.
    source = once(source, 'func _ready() -> void:', 'var pixels:=SubViewport.new()\n\nfunc _ready() -> void:')
    source = once(source, 'mat = $Stone.material\n', '''mat = $Stone.material
	pixels.size=Vector2i($Stone.size)
	pixels.disable_3d=true
	pixels.transparent_bg=true
	pixels.render_target_update_mode=SubViewport.UPDATE_DISABLED
	add_child(pixels)
	var plane:=ColorRect.new()
	plane.size=$Stone.size
	plane.material=mat
	pixels.add_child(plane)
	$Stone.material=null
	$Stone.texture_filter=CanvasItem.TEXTURE_FILTER_NEAREST
	$Stone.texture=pixels.get_texture()
''')
    # WHEN_VISIBLE can leave the first frame of a newly uncovered gem blank.
    source = once(source, '\t$Stone.position=pos.round()', '''	if $Stone.visible: pixels.render_target_update_mode=SubViewport.UPDATE_ONCE
	$Stone.position=pos.round()''')
    # A closed specimen completely hides the gem. Preserve motion, sound and
    # input, but skip invisible material writes until the split actually begins.
    return once(source, '\tvar active:=-1', '''	if mining and ruby and not $Stone.visible:
		sound.respond(false,false,false,false,false)
		queue_redraw()
		front.queue_redraw()
		return
	var active:=-1''')


def optimize(project, patch):
    patch('workshop/side_station.gd', lambda s: bake_station(project, s))
    patch('workshop/grind.tscn', lambda s: once(s, 'name="Stone" type="ColorRect"', 'name="Stone" type="TextureRect"'))
    patch('workshop/grind.gd', gem_surface)
    patch('workshop/ore_tray.gd', lambda s: once(s, 'var stone:ColorRect=', 'var stone:TextureRect=')
          .replace('stone.material.get_shader_parameter', 'w.mat.get_shader_parameter'))
    # The standalone gallery's six preset icons are never shown in this flow.
    patch('workshop/detail.gd', lambda s: once(s, '\tui=w.ui\n', '\tui=w.ui\n\tif w.christmas_entry: return\n'))
