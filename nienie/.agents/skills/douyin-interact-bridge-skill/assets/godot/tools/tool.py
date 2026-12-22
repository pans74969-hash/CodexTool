#!/usr/bin/env python3
"""Godot Douyin command entry point."""
import argparse
import hashlib
import json
import os
import re
import signal
import time
import zipfile
from urllib.error import URLError
from urllib.request import urlopen

from urllib.parse import urlencode
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
SDK = HERE.parent / 'ttsdk.zip'


SETTINGS_URL = 'https://is.snssdk.com/service/settings/v3/'


def cache_root():
    if sys.platform == 'darwin':
        return Path.home() / 'Library/Caches/godot-douyin/templates'
    return Path(os.environ.get('XDG_CACHE_HOME', Path.home() / '.cache')) / 'godot-douyin/templates'


def template_for(project, preset, version, mode):
    custom = preset['custom_template']
    if custom:
        path = project / custom.removeprefix('res://') if custom.startswith('res://') else Path(custom)
        if not path.is_absolute():
            path = project / path
        path = path.resolve()
        if not path.is_file():
            raise RuntimeError(f'Custom template does not exist: {path}')
        digest = hashlib.md5(path.read_bytes()).hexdigest()
    else:
        query = urlencode({'aid': '247', 'caller_name': 'gameplus_uge',
                           'device_id': preset['settings_debug_id'] or '0'})
        with urlopen(SETTINGS_URL + '?' + query, timeout=30) as response:
            data = json.load(response)
        available = data.get('data', {}).get('settings', {}).get('godot_sdk_config', {}).get('engine_templates', {}).get(version, {})
        variant = available.get(preset['template'], {}).get(mode)
        if not isinstance(variant, dict) or not variant.get('url') or not variant.get('md5'):
            raise RuntimeError(f'Template {preset["template"]!r}/{mode} unavailable for Godot {version}; available: {", ".join(available)}')
        digest = variant['md5'].lower()
        if len(digest) != 32 or any(c not in '0123456789abcdef' for c in digest):
            raise RuntimeError('Template catalog returned an invalid MD5')
        directory = cache_root() / version / digest
        directory.mkdir(parents=True, exist_ok=True)
        path = directory / 'template.zip'
        if not path.is_file() or hashlib.md5(path.read_bytes()).hexdigest() != digest:
            with tempfile.NamedTemporaryFile(dir=directory, suffix='.download', delete=False) as download:
                pending = Path(download.name)
                try:
                    with urlopen(variant['url'], timeout=60) as response:
                        while chunk := response.read(1024 * 1024):
                            download.write(chunk)
                    download.close()
                    if hashlib.md5(pending.read_bytes()).hexdigest() != digest:
                        raise RuntimeError('Downloaded template MD5 does not match the catalog')
                    pending.replace(path)
                finally:
                    pending.unlink(missing_ok=True)
    with zipfile.ZipFile(path) as archive:
        names = set(archive.namelist())
        if not {'godot.html', 'godot.js'} <= names or not names.intersection({'godot.wasm', 'godot.wasm.br'}):
            raise RuntimeError('Selected ZIP is not a complete Web template')
    derived = cache_root() / version / digest / 'preview.zip'
    derived.parent.mkdir(parents=True, exist_ok=True)
    return path, derived, digest

class GodotTasks:
    def __init__(self, godot, project, workspace):
        self.godot = godot
        self.project = project
        self.workspace = workspace
        # Target resources and autoloads must not execute while editing configuration.
        self.resource_root = workspace / 'project'
        self.resource_root.mkdir()
        (self.resource_root / 'project.godot').write_text('config_version=5\n', encoding='utf-8')

    def run(self, task, options=None):
        request = self.workspace / 'request.json'
        response = self.workspace / 'response.json'
        response.unlink(missing_ok=True)
        request.write_text(json.dumps({'task': task, 'project': str(self.project),
                                       'options': options or {}}), encoding='utf-8')
        editor_scan = task == 'scan_unused_resource'
        command = [self.godot, '--headless']
        if editor_scan:
            command.append('--editor')
        command += ['--path', str(self.project if editor_scan else self.resource_root),
                    '--script', str(HERE / 'tasks.gd'), '--', str(request), str(response)]
        process = subprocess.run(
            command,
            capture_output=True, text=True, timeout=120,
        )
        if not response.is_file():
            raise RuntimeError(f'{task}: Godot produced no result (exit {process.returncode})\n'
                               + process.stdout + process.stderr)
        result = json.loads(response.read_text(encoding='utf-8'))
        if process.returncode != 0 or 'error' in result:
            raise RuntimeError(f'{task}: {result.get("error", "Godot failed")}\n'
                               + process.stdout + process.stderr)
        if process.stderr:
            print(process.stderr, file=sys.stderr, end='')
        return result


def ensure_ttsdk(project, tasks):
    editor = project / 'addons/ttsdk.editor'
    installed = not (editor / 'plugin.cfg').is_file()
    if installed and editor.exists():
        raise RuntimeError('Existing ttsdk.editor directory has no plugin.cfg; inspect it before installing')
    runtime = project / 'addons/ttsdk'
    runtime_installed = not runtime.exists()
    if installed or runtime_installed:
        with tempfile.TemporaryDirectory(prefix='godot-ttsdk-') as temporary:
            with zipfile.ZipFile(SDK) as archive:
                archive.extractall(temporary)
            source = Path(temporary) / 'addons'
            if installed:
                shutil.copytree(source / 'ttsdk.editor', editor)
            if runtime_installed:
                shutil.copytree(source / 'ttsdk', runtime)
    return {'sdk_installed': installed, 'runtime_installed': runtime_installed,
            **tasks.run('ensure_ttsdk')}


def prepare(args):
    project = args.project.expanduser().resolve()
    if not (project / 'project.godot').is_file():
        raise RuntimeError(f'Not a Godot project: {project}')
    godot = shutil.which(args.godot_bin)
    if godot is None:
        raise RuntimeError('Godot executable not found; specify --godot-bin')
    options = {key: getattr(args, key) for key in
               ('preset', 'fork_from_preset', 'template', 'app_id') if getattr(args, key) is not None}
    with tempfile.TemporaryDirectory(prefix='godot-douyin-') as temporary:
        tasks = GodotTasks(godot, project, Path(temporary))
        sdk = ensure_ttsdk(project, tasks)
        preset = tasks.run('generate_preset', options)
        settings = tasks.run('fix_project_settings')
        optimizer = install_resource_optimizer(project, tasks)
        resource_config = tasks.run('init_export_resources', {'config_path': str(project / 'export_resources.json')})
    return {'command': 'prepare', 'project': str(project), **preset,
            'sdk_installed': sdk['sdk_installed'], 'template_downloaded': False,
            'resource_config': resource_config, 'resource_optimizer': optimizer,
            'tasks': {'ensure_ttsdk': sdk, 'generate_preset': preset, 'fix_project_settings': settings}}


def output_path(project, requested, directory, mode):
    if requested:
        output = requested.expanduser().resolve()
        if output.exists() and any(output.iterdir()):
            raise RuntimeError('Output directory must be empty: ' + str(output))
        return output
    return project / '.godot' / directory / mode


def prepare_output(project, requested, directory, mode):
    output = output_path(project, requested, directory, mode)
    # Only our generated output is replaceable; explicit user paths keep the empty-directory contract.
    if not requested and output.exists():
        shutil.rmtree(output)
    output.mkdir(parents=True, exist_ok=True)
    (output / '.gdignore').touch()
    return output


def preview_web(args):
    project = args.project.expanduser().resolve()
    if not (project / 'project.godot').is_file():
        raise RuntimeError(f'Not a Godot project: {project}')
    godot = shutil.which(args.godot_bin)
    if godot is None:
        raise RuntimeError('Godot executable not found; specify --godot-bin')
    mode = 'debug' if args.debug else 'release'
    options = {'mode': mode}
    if args.preset:
        options['preset'] = args.preset
    with tempfile.TemporaryDirectory(prefix='godot-douyin-') as temporary:
        tasks = GodotTasks(godot, project, Path(temporary))
        tt = tasks.run('read_tt_preset', options)
        probe = subprocess.run([godot, '--headless', '--version'], capture_output=True, text=True, timeout=30, check=True)
        version = probe.stdout.strip().splitlines()[-1]
        engine = version.split('.')
        if len(engine) < 2 or not all(part.isdigit() for part in engine[:2]):
            raise RuntimeError('Unexpected Godot version: ' + version)
        template, derived, digest = template_for(project, tt, '.'.join(engine[:2]), mode)
        # Decode the same TT WASM; no replacement with an official generic Web engine.
        if derived.is_file():
            with zipfile.ZipFile(derived) as archive:
                valid = archive.testzip() is None and 'godot.wasm' in archive.namelist()
            if not valid:
                derived.unlink()
        if derived.is_file():
            web_template = derived
        else:
            pending = derived.with_suffix('.tmp.zip')
            try:
                converted = tasks.run('web_template', {'source': str(template), 'output': str(pending)})
                if Path(converted['path']) == pending:
                    pending.replace(derived)
                    web_template = derived
                else:
                    web_template = template
            finally:
                pending.unlink(missing_ok=True)
        output = prepare_output(project, args.output, 'douyin-preview-web', mode)
        preset = tasks.run('generate_web_preset', {**options, 'template_path': str(web_template),
                                                   'output': str(output / 'index.html')})
    log_path = output / 'export.log'
    with log_path.open('w', encoding='utf-8') as log:
        for flags in (['--editor', '--import'], ['--export-' + mode, preset['preset'], str(output / 'index.html')]):
            command = [godot, '--headless', '--path', str(project), *flags]
            log.write(json.dumps(command) + '\n')
            log.flush()
            process = subprocess.run(command, stdout=log, stderr=subprocess.STDOUT, timeout=300)
            if process.returncode:
                raise RuntimeError(f'Godot failed (exit {process.returncode}); see {log_path}')
    for name in ('index.html', 'index.js', 'index.wasm', 'index.pck'):
        if not (output / name).is_file():
            raise RuntimeError(f'Export did not produce {name}; see {log_path}')
    # Policy 0 leaves canvas sizing to the host, just as in the minigame container.
    html_path = output / 'index.html'
    html = html_path.read_text(encoding='utf-8')
    canvas_setup = """<script>
const previewViewport = window.parent.previewViewport || {
    width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1
};
const previewCanvas = document.getElementById('canvas');
previewCanvas.width = previewViewport.width * previewViewport.dpr;
previewCanvas.height = previewViewport.height * previewViewport.dpr;
previewCanvas.style.width = `${previewViewport.width}px`;
previewCanvas.style.height = `${previewViewport.height}px`;
</script>
"""
    marker = '<script src="index.js"></script>'
    if marker not in html:
        raise RuntimeError('Web template has no expected engine script tag; cannot initialize preview canvas')
    html_path.write_text(html.replace(marker, canvas_setup + marker, 1), encoding='utf-8')
    shutil.copyfile(HERE / 'preview.html', output / 'preview.html')
    url = f'http://127.0.0.1:{args.port}/preview.html'
    result = {'command': 'preview-web', 'tt_preset': tt['preset'], 'web_preset': preset['preset'],
              'mode': mode, 'template': tt['template'], 'template_md5': digest,
              'template_path': str(template), 'web_template_path': str(web_template),
              'output': str(output), 'url': url, 'log': str(log_path)}
    command = [sys.executable, '-u', str(HERE / 'vendor/serve.py'), '--root', str(output), '--port', str(args.port), '--no-browser']
    with (output / 'preview.log').open('w', encoding='utf-8') as log:
        server = subprocess.Popen(command, stdout=log, stderr=subprocess.STDOUT)
        try:
            for _ in range(50):
                if server.poll() is not None:
                    raise RuntimeError(f'Preview server failed; see {output / "preview.log"}')
                try:
                    with urlopen(url, timeout=0.2) as response:
                        ready = response.status == 200
                    if ready:
                        break
                except (URLError, TimeoutError):
                    pass
                time.sleep(0.1)
            else:
                raise RuntimeError('Preview server did not become ready')
            # Catch a bind failure even if another service happened to answer the URL.
            time.sleep(0.1)
            if server.poll() is not None:
                raise RuntimeError(f'Preview server failed; see {output / "preview.log"}')
            print(json.dumps(result, ensure_ascii=False, indent=2), flush=True)
            if not args.no_browser:
                import webbrowser
                webbrowser.open(url)
            server.wait()
        finally:
            if server.poll() is None:
                server.terminate()
                try:
                    server.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait()
    return None


def export_minigame(args):
    if (args.extra_preset or args.pack_validation) and not args.detail_preset:
        raise ValueError('--extra-preset requires --detail-preset')
    project = args.project.expanduser().resolve()
    if not (project / 'project.godot').is_file():
        raise RuntimeError(f'Not a Godot project: {project}')
    godot = shutil.which(args.godot_bin)
    if godot is None:
        raise RuntimeError('Godot executable not found; specify --godot-bin')
    mode = 'debug' if args.debug else 'release'
    options = {'mode': mode}
    if args.preset:
        options['preset'] = args.preset
    if args.detail_preset:
        options['detail_preset'] = args.detail_preset
    if args.extra_preset:
        options['extra_presets'] = args.extra_preset
    output = output_path(project, args.output, 'douyin-export', mode)
    with tempfile.TemporaryDirectory(prefix='godot-douyin-') as temporary:
        tasks = GodotTasks(godot, project, Path(temporary))
        tt = tasks.run('read_tt_preset', options)
        probe = subprocess.run([godot, '--headless', '--version'], capture_output=True, text=True, timeout=30, check=True)
        version = probe.stdout.strip().splitlines()[-1]
        template, _, digest = template_for(project, tt, '.'.join(version.split('.')[:2]), mode)
        with zipfile.ZipFile(template) as archive:
            if 'godot.wasm.br' not in archive.namelist():
                raise RuntimeError('TT export requires godot.wasm.br in the custom template')
        configured = tasks.run('configure_tt_export', {**options, 'template_path': str(template),
                                                      'output': str(output / 'project.config.json')})
        source = HERE / 'container/scene_events.gd'
        target = project / 'addons/douyin_scene_events/scene_events.gd'
        installed = target.read_bytes() if target.exists() else None
        if installed != source.read_bytes():
            # Only upgrade the previous exporter-owned script, preserving local customizations.
            if installed is not None and hashlib.sha256(installed).hexdigest() != 'a69ee21ab2531e9576402861b3c2a2c5e100b1df20cb3ca67894304a5adc82d1':
                raise RuntimeError(f'Existing scene events script differs from the exporter: {target}')
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        tasks.run('register_scene_events')
    detail = configured.get('detail')
    steps = [['--editor', '--import'], ['--export-' + mode, tt['preset'], str(output / 'project.config.json')]]
    packages = configured['extra_packages']
    if detail:
        detail_name = detail['name']
        packages = [{'name': detail_name, 'preset': args.detail_preset}, *packages]
    names = {'godot'}
    pack_paths = {}
    for package in packages:
        name = package['name']
        if not isinstance(name, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]*', name) or name.lower() in names:
            raise RuntimeError(f'TT subpackage name must be a unique directory name distinct from godot: {name}')
        names.add(name.lower())
        pack = output / name / (name + '.pck')
        pack_paths[name] = pack
        steps.append(['--export-pack', package['preset'], str(pack)])
    prepare_output(project, args.output, 'douyin-export', mode)
    for pack in pack_paths.values():
        pack.parent.mkdir()
    log_path = output.with_name(output.name + '.export.log')
    with log_path.open('w', encoding='utf-8') as log:
        for flags in steps:
            command = [godot, '--headless', '--path', str(project), *flags]
            log.write(json.dumps(command) + '\n')
            log.flush()
            process = subprocess.run(command, stdout=log, stderr=subprocess.STDOUT, timeout=300)
            if process.returncode:
                raise RuntimeError(f'Godot failed (exit {process.returncode}); see {log_path}')
    for name in ('project.config.json', 'game.json', 'game.js', 'godot/godot.js', 'godot/godot.wasm.br'):
        if not (output / name).is_file():
            raise RuntimeError(f'Export did not produce {name}; see {log_path}')
    # The SDK retains its intermediate PCK; the IDE consumes the identical .bin instead.
    main_pack = verify_binary_pack(output / 'godot/main.pck', log_path)
    subpackage_packs = {name: verify_binary_pack(pack, log_path) for name, pack in pack_paths.items()}
    if detail:
        detail_pack = subpackage_packs[detail_name]
        feed_entries = pack_entries(godot, project, main_pack)
        detail_entries = pack_entries(godot, project, detail_pack)
        check_split_packs(feed_entries, detail_entries, detail)
    if args.pack_validation:
        subpackage_entries = detail_entries.copy()
        for name, pack in subpackage_packs.items():
            if name != detail_name:
                subpackage_entries.update(pack_entries(godot, project, pack))
        validation = {'feed': sorted(feed_entries), 'subpackages': sorted(subpackage_entries)}
        args.pack_validation.write_text(json.dumps(validation, ensure_ascii=False), encoding='utf-8')
    if detail:
        manifest_path = output / 'project.config.json'
        manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
        manifest['godotDetailPreload'] = detail_name
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    # Keep the SDK/custom entry in its own CommonJS module (including directives
    # and relative imports). Both the embedded launcher and requirePlugin go through it.
    original = output / 'godot-entry.js'
    bridge = output / 'douyin-scene-events.js'
    if original.exists() or bridge.exists():
        raise RuntimeError('Godot export contains a reserved scene-events module name')
    entry = output / 'game.js'
    # Keep the SDK's launcher selection and route both implementations through the loading page.
    code = entry.read_text(encoding='utf-8')
    for loader, path, plugin in [('require', './godot.launcher.js', 'false'),
                                 ('requirePlugin', 'GodotPlugin/index.js', 'true')]:
        pattern = rf"""\b{loader}\s*\(\s*(['"]){re.escape(path)}\1\s*\)"""
        code = re.sub(pattern, f'globalThis.__douyinGodotSceneEvents.loadLauncher({plugin})', code)
    original.write_text(code, encoding='utf-8')
    container = HERE / 'container'
    bridge.write_bytes(
        b"'use strict';\n" + (container / 'first-scene-ready.js').read_bytes()
        + (container / 'report-game-entry.js').read_bytes()
        + b'\n' + (container / 'loading-page.js').read_bytes()
        + b'\n' + (container / 'scene-events.js').read_bytes()
    )
    entry.write_text("require('./douyin-scene-events.js');\nmodule.exports = require('./godot-entry.js');\n", encoding='utf-8')
    game_path = output / 'game.json'
    game = json.loads(game_path.read_text(encoding='utf-8'))
    declared = {(package.get('name'), package.get('root')) for package in game.get('subpackages', [])}
    for name in subpackage_packs:
        if not (output / name / 'game.js').is_file() or (name, name) not in declared:
            raise RuntimeError(f'Export did not declare or create the TT subpackage {name}; see {log_path}')
    # TTSDK exports high performance enabled but hardcodes the Plus flag to false.
    if game.get('enableIOSHighPerformanceMode') is True and game.get('enableIOSHighPerformanceModePlus') is not True:
        game['enableIOSHighPerformanceModePlus'] = True
        game_path.write_text(json.dumps(game, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    roots = [item['root'].strip('/') + '/' for item in game.get('subpackages', [])]
    files = [{'path': f.relative_to(output).as_posix(), 'bytes': f.stat().st_size}
             for f in output.rglob('*') if f.is_file() and f.name != '.gdignore']
    if 'custom_config' in validation:
        config_entry = next(file for file in files if file['path'] == 'project.config.json')
        config_entry['bytes'] = len(validation['custom_config'].encode('utf-8'))
    total = sum(f['bytes'] for f in files)
    main = sum(f['bytes'] for f in files if not any(f['path'].startswith(root) for root in roots))
    size = {'measurement': 'Exported file bytes, excluding .gdignore; not IDE upload-compressed size',
            'total_bytes': total, 'main_bytes': main,
            'subpackages': {root: sum(f['bytes'] for f in files if f['path'].startswith(root)) for root in roots},
            'largest_files': sorted(files, key=lambda f: f['bytes'], reverse=True)[:10]}
    if detail:
        size.update(wasm_bytes=(output / 'godot/godot.wasm.br').stat().st_size,
                    feed_pck_bytes=main_pack.stat().st_size, detail_pck_bytes=detail_pack.stat().st_size)
    result = {'command': 'export', 'preset': tt['preset'], 'mode': mode,
              'template': tt['template'], 'template_md5': digest,
              'output': str(output), 'project_config': str(output / 'project.config.json'),
              'log': str(log_path), 'size': size}
    report = output.with_name(output.name + '.report.json')
    report.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    result['report'] = str(report)
    return result


def verify_binary_pack(pack, log_path):
    import filecmp
    binary = pack.with_suffix('.bin')
    if not binary.is_file():
        raise RuntimeError(f'Export did not produce {binary}; see {log_path}')
    if pack.is_file():
        if not filecmp.cmp(pack, binary, shallow=False):
            raise RuntimeError(f'Intermediate PCK differs from {binary.name}; output retained for inspection')
        pack.unlink()
    return binary


def pack_entries(godot, project, pack):
    with tempfile.TemporaryDirectory(prefix='godot-pack-') as temporary:
        tasks = GodotTasks(godot, project, Path(temporary))
        result = tasks.run('inspect_pack', {'pack': str(pack)})
    return {entry['source_path'] or entry['path'] for group in result['types'] for entry in group['entries']}


def check_split_packs(main_entries, detail_entries, detail):
    scene = detail['feed_scene']
    if scene.startswith('res://') and scene not in main_entries:
        raise RuntimeError(f'Feed startup scene is missing from the main pack: {scene}')
    for path in detail['roots']:
        if path in main_entries or path not in detail_entries:
            raise RuntimeError(f'Detail root must be exported only in the detail pack: {path}')


def install_resource_optimizer(project, tasks):
    source = HERE / 'resource_optimizer'
    destination = project / 'addons/resource_optimizer'
    destination.mkdir(parents=True, exist_ok=True)
    for name in ('plugin.gd', 'plugin.cfg'):
        shutil.copy2(source / name, destination / name)
    # The enabled plugin loads by explicit path; its editor-only files need no import or export.
    (destination / '.gdignore').touch()
    config = project / 'resource_optimization.json'
    created = not config.exists()
    if created:
        shutil.copy2(source / config.name, config)
    return {'config_created': created, **tasks.run('enable_resource_optimizer')}


def inspect_pack(args):
    pack = args.pack.expanduser().resolve()
    if not pack.is_file():
        raise RuntimeError(f'Pack does not exist: {pack}')
    output = args.output.expanduser().resolve() if args.output else None
    if output == pack or (output and output.exists() and output.samefile(pack)):
        raise ValueError('Report must differ from the input pack')
    target = args.extract_to.expanduser().absolute() if args.extract_to else None
    if target:
        if target.exists() or target.is_symlink():
            raise ValueError(f'Extraction directory already exists: {target}')
        if output and (target.resolve().is_relative_to(output) or output.is_relative_to(target.resolve())):
            raise ValueError('Write the report outside the extraction directory')
        target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='godot-pack-', dir=target.parent if target else None) as temporary:
        workspace = Path(temporary)
        options = {'pack': str(pack)}
        if target:
            extracted = workspace / 'extracted'
            extracted.mkdir()
            options['extract_dir'] = str(extracted)
        result = GodotTasks(args.godot_bin, workspace, workspace).run('inspect_pack', options)
        if target:
            extracted.rename(target)
            result['extracted_to'] = str(target)
            print(f'Extracted {result["count"]} entries to {target}')
    if output:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(f'Report: {output.resolve()}')
    else:
        print(f"Pack: {pack}\nPack bytes: {result['pack_bytes']:,}\nEntry bytes: {result['entry_bytes']:,}\nEntries: {result['count']}")
        groups = sorted(result['types'], key=lambda group: -group['bytes'])
        type_width = max([len('Type'), *(len(group['type'] or '(unknown type)') for group in groups)])
        print("\nType summary (share of entry bytes)")
        print(f"{'Type':<{type_width}}  {'Entries':>7}  {'Bytes':>14}  {'MiB':>9}  {'Share':>8}")
        for group in groups:
            label = group['type'] if group['type'] is not None else '(unknown type)'
            print(f"{label:<{type_width}}  {group['count']:>7}  {group['bytes']:>14,}  {group['bytes'] / 1048576:>9.2f}  {group['percent']:>7.2f}%")
        if args.entries == 'none':
            return
        ranked = sorted((entry for group in groups for entry in group['entries']),
                        key=lambda entry: (-entry['bytes'], entry['path']))
        selected = {entry['path'] for entry in (ranked if args.entries == 'all' else ranked[:args.entries])}
        print(f"\nEntry details: showing {len(selected)} / {result['count']} entries (largest across the pack, grouped by type)")
        for group in groups:
            entries = sorted((entry for entry in group['entries'] if entry['path'] in selected),
                             key=lambda entry: (-entry['bytes'], entry['path']))
            if not entries:
                continue
            print(f"\nType: {group['type'] if group['type'] is not None else '(unknown type)'} | showing {len(entries)} / {group['count']} entries | {group['bytes']:,} bytes total | {group['percent']:.2f}%")
            for entry in entries:
                source = f" <- {entry['source_path']}" if entry['source_path'] else ''
                print(f"  {entry['bytes']:>12,}  {entry['path']}{source}")


def resource_config_report(args, initialize):
    project = args.project.expanduser().resolve()
    if not (project / 'project.godot').is_file():
        raise RuntimeError(f'Not a Godot project: {project}')
    config = args.config.expanduser().resolve() if args.config else project / 'export_resources.json'
    if hasattr(args, 'output') and args.output.resolve() == config:
        raise ValueError('--output must differ from the persistent resource config')
    with tempfile.TemporaryDirectory(prefix='godot-resource-config-') as temporary:
        return GodotTasks(args.godot_bin, project, Path(temporary)).run(
            'scan_unused_resource', {'config_path': str(config), 'initialize': initialize})


def scan_unused_resource(args):
    report = resource_config_report(args, True)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f"Mode: {report['mode']} | Config: {report['config']} ({'created' if report['config_created'] else 'read'})")
    print(f"Resources: {report['summary']['total']} | Used: {report['summary']['used']} | Excluded: {report['summary']['excluded']} | Unused candidates: {report['summary']['unused']}")
    print(f'Report: {args.output.resolve()}')
    for limitation in report['limitations']:
        print(f'Note: {limitation}')
    print('\nUnused candidates:')
    for path in report['unused']:
        print(f"  {report['resources'][path]['type'] or '(unknown type)'}: {path}")
    if report['exclude_conflicts']:
        print('\nExclude conflicts (retained):')
        for conflict in report['exclude_conflicts']:
            print(f"  {conflict['path']} | excluded by {', '.join(conflict['excluded_by'])}")
            for chain in conflict['keep_chains']:
                print(f"    {chain['rule']}: {' -> '.join(chain['paths'])}")


def config_export_resources(args):
    report = resource_config_report(args, False)
    project = args.project.expanduser().resolve()
    excluded = (sorted({pattern for rule in report['rules'] for pattern in rule.get('exclude', [])})
                if report['mode'] == 'simple' else sorted(report['excluded'] + report['unused']))
    included = sorted(path for path in report['used'] if report['resources'][path]['type'] in (None, 'TextFile'))
    # Write only after the editor scan exits, so its cached presets cannot
    # overwrite the generated selection during editor shutdown.
    with tempfile.TemporaryDirectory(prefix='godot-export-resources-') as temporary:
        result = GodotTasks(args.godot_bin, project, Path(temporary)).run(
            'config_export_resources', {'mode': report['mode'], 'excluded': excluded, 'included': included})
    return {'command': 'config-export-resources', 'config': report['config'], 'mode': report['mode'], **result,
            'summary': report['summary'], 'excluded': excluded,
            'exclude_conflicts': report['exclude_conflicts'], 'limitations': report['limitations']}


def entry_limit(value):
    if value in ('none', 'all'):
        return value
    try:
        number = int(value)
        if number > 0:
            return number
    except ValueError:
        pass
    raise argparse.ArgumentTypeError('Expected none, all, or a positive integer')


def nonempty(value):
    if not value.strip():
        raise argparse.ArgumentTypeError('Value must not be empty')
    return value


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    commands = parser.add_subparsers(dest='command', required=True)
    command = commands.add_parser('prepare', help='Install bundled TT SDK/resource optimizer and prepare a TT preset', allow_abbrev=False)
    command.add_argument('--project', type=Path, required=True)
    command.add_argument('--godot-bin', default=os.environ.get('GODOT_BIN') or 'godot')
    command.add_argument('--preset', type=nonempty, help='TT preset to reuse, or name to create')
    command.add_argument('--fork-from-preset', type=nonempty, help='Web preset whose resource settings seed a new TT preset')
    command.add_argument('--template', type=nonempty, help='Override template name; otherwise preserve SDK default or existing value')
    command.add_argument('--app-id', type=nonempty, help='Override AppID; missing IDs use testappId')
    preview = commands.add_parser('preview-web', help='Sync a Web preview preset from TT, export, and serve until interrupted', allow_abbrev=False)
    preview.add_argument('--project', type=Path, required=True)
    preview.add_argument('--godot-bin', default=os.environ.get('GODOT_BIN') or 'godot')
    preview.add_argument('--preset', type=nonempty, help='Source TT preset name')
    preview.add_argument('--debug', action='store_true', help='Use Debug instead of the default Release template')
    preview.add_argument('--output', type=Path, help='Empty custom output directory; defaults to reusable .godot/douyin-preview-web/<mode>')
    preview.add_argument('--port', type=int, default=8060)
    preview.add_argument('--no-browser', action='store_true', help='Serve without opening the default browser')
    export = commands.add_parser('export', help='Export interactive content for Douyin and report output package sizes', allow_abbrev=False)
    export.add_argument('--project', type=Path, required=True)
    export.add_argument('--godot-bin', default=os.environ.get('GODOT_BIN') or 'godot')
    export.add_argument('--preset', type=nonempty, help='TT preset name')
    export.add_argument('--detail-preset', type=nonempty, help='TT subpackage preset for the detail scene')
    export.add_argument('--extra-preset', type=nonempty, action='append', default=[],
                        help='Additional TT subpackage preset to export; repeat for each package')
    export.add_argument('--pack-validation', type=Path, help=argparse.SUPPRESS)
    export.add_argument('--debug', action='store_true', help='Use Debug instead of Release')
    export.add_argument('--output', type=Path, help='Empty custom output directory; defaults to reusable .godot/douyin-export/<mode>')
    inspect = commands.add_parser('inspect-pack', help='Report pack entries grouped by native resource type', allow_abbrev=False)
    inspect.add_argument('pack', type=Path)
    inspect.add_argument('--entries', type=entry_limit, default=10, metavar='none|N|all',
                         help='Text details: none, global top N grouped by type (default: 10), or all; JSON always includes every entry')
    inspect.add_argument('--extract-to', type=Path, help='Extract exported resource bytes into a new directory')
    inspect.add_argument('--output', type=Path, help='Write complete JSON instead of human-readable stdout')
    inspect.add_argument('--godot-bin', default=os.environ.get('GODOT_BIN') or 'godot')
    scan = commands.add_parser('scan-unused-resource', help='Initialize/read named keep/exclude rules and scan project resources', allow_abbrev=False)
    scan.add_argument('--project', type=Path, required=True)
    scan.add_argument('--config', type=Path, help='Persistent rules; defaults to <project>/export_resources.json; created only when absent')
    scan.add_argument('--output', type=Path, required=True, help='Computed report; separate from the persistent config')
    scan.add_argument('--godot-bin', default=os.environ.get('GODOT_BIN') or 'godot')
    config = commands.add_parser('config-export-resources', help='Read persistent rules and regenerate the prepared TT preset resource selection', allow_abbrev=False)
    config.add_argument('--project', type=Path, required=True)
    config.add_argument('--config', type=Path, help='Existing rules; defaults to <project>/export_resources.json')
    config.add_argument('--godot-bin', default=os.environ.get('GODOT_BIN') or 'godot')
    args = parser.parse_args(argv)
    if args.command == 'preview-web' and not 1 <= args.port <= 65535:
        parser.error('--port must be between 1 and 65535')
    try:
        result = {"prepare": prepare, "preview-web": preview_web, "export": export_minigame, "inspect-pack": inspect_pack, "scan-unused-resource": scan_unused_resource, "config-export-resources": config_export_resources}[args.command](args)
    except (OSError, RuntimeError, subprocess.SubprocessError, zipfile.BadZipFile, ValueError) as error:
        print(str(error), file=sys.stderr)
        return 1
    if result is not None:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0


if __name__ == '__main__':
    def stop(signum, frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, stop)
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
