"""Explicit Godot roots for the workshop and its optional music package."""
import json


def presets(project, out, split):
    # Explicit roots for identical comparisons, including all dynamic loads.
    cfg = project / 'export_presets.cfg'
    text = cfg.read_text(encoding='utf8')
    head, body = text.split('[preset.1]', 1)
    assert 'platform="tt-minigame"' in body and 'export_filter="all_resources"' in body
    # Godot's selected-resources preset does not follow all script preloads.
    roots = ['res://'+path.relative_to(project).as_posix()
             for folder in ['workshop','gallery','specimen']
             for path in sorted((project/folder).iterdir())
             if path.suffix in {'.tscn','.gd','.gdshader','.gdshaderinc'}]
    assets = ['res://assets/' + f.name for f in sorted((project/'assets').iterdir())
              if f.suffix in {'.wav', '.ogg', '.mp3', '.ttf'}]
    detail = ['res://assets/quiet_workshop.mp3'] if split else []
    roots += [asset for asset in assets if asset not in detail]
    def selected(files):
        return 'export_filter="resources"\nexport_files=PackedStringArray(' + ', '.join(map(json.dumps,files)) + ')'
    body = body.replace('export_filter="all_resources"', selected(roots))
    args = []
    if split:
        body += f'''
[preset.2]
name="Music"
platform="tt-minigame-subpackage"
runnable=false
{selected(detail)}
include_filter=""
exclude_filter="addons/ttsdk.editor/*"
script_export_mode=2

[preset.2.options]
douyin/subpackage_name="detail"
'''
        args = ['--detail-preset', 'Music', '--pack-validation', str(out)+'.roots.json']
    cfg.write_text(head+'[preset.1]'+body,encoding='utf8')
    return args
