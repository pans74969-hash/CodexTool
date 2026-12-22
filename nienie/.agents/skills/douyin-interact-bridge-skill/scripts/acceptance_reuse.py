"""Fingerprints for reusing evidence against a fixed ZIP."""

import hashlib
import json
from pathlib import Path
import platform
import shutil
import subprocess


SCRIPTS = Path(__file__).resolve().parent
SITE_VARIABLES = (
    "DOUYIN_INTERACT_BRIDGE_PREVIEW_SITE",
    "DOUYIN_OPEN_INTERACT_PREVIEW_SITE",
    "DOUYIN_OPEN_INTERACT_SIMULATOR_URL",
)


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def executable(path):
    return [str(Path(path).resolve()), sha256(Path(path))] if path else None


def browser_identity(env):
    try:
        path = subprocess.check_output(
            ["bash", str(SCRIPTS / "web-preview.sh"), "selftest-browser"],
            env=env, stderr=subprocess.DEVNULL, text=True, timeout=10).strip()
        path = str(Path(path).absolute())
        version = subprocess.check_output([path, "--version"], env=env, stderr=subprocess.DEVNULL,
                                          text=True, timeout=10).strip()
        if version:
            env["DOUYIN_PREVIEW_HEADLESS"] = path
            return [executable(path), version]
    except (OSError, subprocess.SubprocessError):
        pass
    return None


def action_identity(path):
    scenario = json.loads(path.read_text(encoding="utf-8"))
    images = {}
    for step in scenario["steps"]:
        expected = step.get("expect") or {}
        for target in (step.get("target"), expected.get("appear"), expected.get("disappear")):
            if target and target not in images:
                relative = Path(target)
                image = (path.parent / relative).resolve()
                if relative.is_absolute() or ".." in relative.parts or not image.is_relative_to(path.parent):
                    raise ValueError("图片必须位于用例目录内")
                images[target] = sha256(image)
    return sha256(path), images


def fingerprints(digest, env, lane, actions, static_checks):
    def key(*parts):
        payload = [digest, list(platform.uname()), *parts]
        return hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()

    cli = executable(env["DOUYIN_PREVIEW_CLI"])
    result = {}
    if static_checks:
        if not env.get("DOUYIN_INTERACT_BRIDGE_DEBUG_COPY"):
            node = executable(shutil.which("node", path=env.get("PATH")))
            result["check-zip"] = key("check", cli, node, env.get("NODE_OPTIONS"), env.get("NODE_PATH"))
        rules = ("check-canvas2d.py", "canvas2d_policy.py", "canvas2d_render_compat.py", "canvas2d-capabilities.json")
        result["static-zip"] = key("static", platform.python_version(), [sha256(SCRIPTS / name) for name in rules])
    if not any(env.get(name) for name in SITE_VARIABLES) and (browser := browser_identity(env)):
        runtime = [cli, sha256(SCRIPTS / "web-preview.sh"), browser, lane,
                   env.get("DOUYIN_INTERACT_BRIDGE_API"), env.get("DOUYIN_INTERACT_BRIDGE_SITE")]
        result["detail-cold"] = key("detail", runtime, [1])
        for i, path in enumerate(actions, 1):
            try:
                result[f"actions-{i}"] = key("actions", runtime, [1, 2], action_identity(path))
            except (OSError, ValueError, AttributeError, KeyError, TypeError):
                # The CLI should report invalid or missing input for this case.
                continue
    return result
