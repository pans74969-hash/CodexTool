#!/usr/bin/env python3
"""Lean one-shot intake probe for Douyin Interact Bridge conversions.

Stage 1: fetches entry HTML + up to 4 first-party JS scripts (hard timeout) and
screens for blocked engines, WebGPU, pointerLock/keyboard vs touch signals.
Stage 2: opens the URL once in headless mobile Chromium (390x844, has_touch=True),
captures orig.png via CDP Page.captureScreenshot (no font/rAF stall), and dumps
canvas dimensions + visible buttons into intake-probe.json.
"""

from __future__ import annotations

import argparse
import base64
import json
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

SCRIPT_SRC_RE = re.compile(r"""<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']""", re.IGNORECASE)
SIGNALS = {
    "pointer_lock": re.compile(r"\b(?:requestPointerLock|pointerlockchange)\b"),
    "keyboard_wasd": re.compile(r"""['"](?:KeyW|KeyA|KeyS|KeyD|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)['"]"""),
    "touch_listener": re.compile(r"""addEventListener\s*\(\s*['"]touch(?:start|move|end)['"]|ontouchstart\b|maxTouchPoints"""),
    "pointer_listener": re.compile(r"""addEventListener\s*\(\s*['"]pointer(?:down|move|up)['"]|onpointerdown\b"""),
    "threejs": re.compile(r"""\b(?:WebGLRenderer|PerspectiveCamera|OrthographicCamera|from\s+['"]three['"])\b"""),
    "canvas2d": re.compile(r"""getContext\s*\(\s*['"]2d['"]"""),
    "webgpu": re.compile(r"""\bnavigator\.gpu\b|getContext\s*\(\s*['"]webgpu['"]"""),
    "unity": re.compile(r"""\b(?:createUnityInstance|UnityLoader)\b"""),
    "godot": re.compile(r"""\bGodot\s*\(|GODOT_CONFIG"""),
    "babylon": re.compile(r"""\bBABYLON\.Engine\b|@babylonjs/core"""),
    "playcanvas": re.compile(r"""\bpc\.Application\b|playcanvas"""),
    "phaser": re.compile(r"""\bPhaser\.Game\b|from\s+['"]phaser['"]"""),
    "pixi": re.compile(r"""\bPIXI\.Application\b|from\s+['"]pixi\.js['"]"""),
    "rust_wgpu": re.compile(r"""\bwgpu\b|\bwasm_bindgen\b"""),
}


def fetch_text(url: str, timeout: float) -> Tuple[Optional[str], str, Optional[str]]:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read(2 * 1024 * 1024).decode("utf-8", errors="replace"), resp.geturl(), None
    except Exception as exc:
        return None, url, f"{type(exc).__name__}: {exc}"


def static_screen(target: str, timeout: float) -> Dict[str, Any]:
    t0 = time.monotonic()
    texts: List[Tuple[str, str]] = []
    if target.startswith(("http://", "https://")):
        html, final_url, err = fetch_text(target, min(timeout, 10.0))
        if err or html is None:
            return {"ok": False, "error": err or "fetch failed", "elapsed_ms": int((time.monotonic() - t0) * 1000)}
        texts.append((final_url, html))
        host = urllib.parse.urlparse(final_url).netloc
        for src in SCRIPT_SRC_RE.findall(html)[:4]:
            full = urllib.parse.urljoin(final_url, src)
            if urllib.parse.urlparse(full).netloc != host or time.monotonic() - t0 > min(timeout, 12.0):
                continue
            body, _, _ = fetch_text(full, 5.0)
            if body is not None:
                texts.append((full, body))
    else:
        root = Path(target).resolve()
        if not root.exists():
            return {"ok": False, "error": "path not found"}
        files = [root] if root.is_file() else [p for p in [root / "index.html", *sorted(root.glob("*.js"))[:3], *sorted(root.glob("src/*.js"))[:2]] if p.is_file()]
        for p in files[:5]:
            texts.append((str(p), p.read_text("utf-8", errors="replace")[:2 * 1024 * 1024]))

    combined = "\n".join(body for _, body in texts)
    counts = {k: len(pat.findall(combined)) for k, pat in SIGNALS.items()}
    blocked = [e for e in ("unity", "godot", "babylon", "playcanvas", "rust_wgpu") if counts[e] > 0]
    hint = "needs_runtime_probe"
    if blocked:
        hint = "likely_blocked_engine:" + ",".join(blocked)
    elif counts["webgpu"] > 0 and counts["threejs"] == 0 and counts["canvas2d"] == 0:
        hint = "likely_webgpu_only"
    elif counts["pointer_lock"] > 0 and counts["touch_listener"] == 0:
        hint = "likely_pc_only_pointer_lock"
    elif counts["threejs"] > 0:
        hint = "likely_threejs"
    elif counts["canvas2d"] > 0:
        hint = "likely_canvas2d"

    return {
        "ok": True,
        "inspected": [name for name, _ in texts],
        "signals": counts,
        "blocked_engines": blocked,
        "verdict_hint": hint,
        "elapsed_ms": int((time.monotonic() - t0) * 1000),
    }


def capture_orig(url: str, out_dir: Path, timeout: float) -> Dict[str, Any]:
    t0 = time.monotonic()
    try:
        from playwright.sync_api import sync_playwright  # type: ignore
    except Exception as exc:
        return {"ok": False, "skipped": True, "error": str(exc)}

    orig_path = out_dir / "orig.png"
    errors: List[str] = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
            )
            ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)[:200]) if len(errors) < 10 else None)
            page.goto(url, wait_until="domcontentloaded", timeout=int(min(timeout, 15.0) * 1000))
            deadline = min(time.monotonic() + 4.5, t0 + timeout - 2.0)
            while time.monotonic() < deadline:
                if page.evaluate("() => Array.from(document.querySelectorAll('canvas')).some(c => c.width > 0 && c.height > 0)"):
                    page.wait_for_timeout(1200)
                    break
                page.wait_for_timeout(300)
            dom = page.evaluate("""() => ({
                title: document.title || '',
                canvases: Array.from(document.querySelectorAll('canvas')).map(c => ({w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height)})),
                buttons: Array.from(document.querySelectorAll('button,[role="button"],a')).slice(0, 10).map(el => (el.innerText || '').trim().slice(0, 40)).filter(Boolean)
            })""")
            cdp = ctx.new_cdp_session(page)
            shot = cdp.send("Page.captureScreenshot", {"format": "png", "fromSurface": True})
            orig_path.write_bytes(base64.b64decode(shot["data"]))
            ctx.close()
            browser.close()
            return {"ok": True, "orig_png": str(orig_path), "dom": dom, "page_errors": errors, "elapsed_ms": int((time.monotonic() - t0) * 1000)}
    except Exception as exc:
        return {"ok": False, "error": f"{type(exc).__name__}: {exc}", "page_errors": errors, "elapsed_ms": int((time.monotonic() - t0) * 1000)}


def main() -> int:
    ap = argparse.ArgumentParser(description="Lean one-shot intake probe for Douyin Interact Bridge.")
    ap.add_argument("target", help="Original game URL or local path")
    ap.add_argument("--out", required=True, help="Output directory outside project")
    ap.add_argument("--timeout", type=float, default=15.0, help="Per-stage timeout seconds (default: 15)")
    ap.add_argument("--static-only", action="store_true", help="Skip headless browser screenshot")
    args = ap.parse_args()

    out_dir = Path(args.out).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    static_res = static_screen(args.target, args.timeout)
    if args.static_only or not static_res.get("ok") or static_res.get("blocked_engines") or not args.target.startswith(("http://", "https://")):
        runtime_res: Dict[str, Any] = {"ok": False, "skipped": True}
    else:
        runtime_res = capture_orig(args.target, out_dir, args.timeout)

    report = {"target": args.target, "static": static_res, "runtime": runtime_res}
    (out_dir / "intake-probe.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
