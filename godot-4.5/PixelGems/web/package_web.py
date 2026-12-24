"""Bundle the single-threaded Godot 4.5 player with the Web export pack."""
from pathlib import Path
import gzip
import sys
import zipfile

root = Path(__file__).resolve().parents[1]
build = root / "build"
out = build / "web"
out.mkdir(parents=True, exist_ok=True)
pack = build / "index.pck"
with zipfile.ZipFile(sys.argv[1]) as player:
    runtime = player.read('godot.wasm')
    for name in ['godot.js', 'godot.audio.worklet.js', 'godot.audio.position.worklet.js']:
        (out / name.replace('godot.', 'index.')).write_bytes(player.read(name))
(out / 'assets.bin').write_bytes(pack.read_bytes())
(out / 'runtime.bin').write_bytes(gzip.compress(runtime, compresslevel=7, mtime=0))
html = (root / 'web/review.html').read_text(encoding='utf-8')
html = html.replace('__PCK__', str(pack.stat().st_size)).replace('__WASM__', str(len(runtime)))
(out / 'index.html').write_bytes(html.encode('utf-8'))
license_text = '\n\n'.join(p.read_text(encoding='utf-8') for p in
    [root / 'web/Godot-LICENSE.txt', root / 'project/assets/OFL.txt'])
(out / 'LICENSE.txt').write_text(license_text, encoding='utf-8')
for archive, front_page in [
    ('PixelGems-Web.zip', html),
    ('Alexandrite-Web.zip', html.replace('/*__WINTER__*/false', 'true')),
]:
    with zipfile.ZipFile(build / archive, 'w', compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr('index.html', front_page.encode('utf-8'))
        for name in ['index.js','index.audio.worklet.js','index.audio.position.worklet.js',
                     'assets.bin','runtime.bin','LICENSE.txt']:
            z.write(out / name, name)
    print(build / archive)
