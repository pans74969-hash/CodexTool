#!/usr/bin/env python3
"""Capture and verify acceptance evidence for one final Canvas 2D ZIP."""

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from zipfile import is_zipfile

from acceptance_reuse import fingerprints, sha256


SCRIPTS = Path(__file__).resolve().parent
CLI = "douyin-interact-bridge-cli"
SCENES = ("feed", "detail", "feed-return")
REQUIRED_COMPARISONS = {"feed-init", "detail", "feed-return", "detail-cold", "action"}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load_json(path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        require(isinstance(data, dict), "需要 JSON 对象")
        return data
    except (OSError, ValueError) as error:
        raise ValueError(f"{path}: {error}") from error


def nonempty_text(value):
    return isinstance(value, str) and bool(value.strip())


def action_plan(path):
    steps = load_json(path).get("steps")
    require(isinstance(steps, list) and 1 <= len(steps) <= 12, f"{path}: 需要 1–12 步操作")
    for step in steps:
        require(isinstance(step, dict) and step.get("scene") in SCENES
                and nonempty_text(step.get("name")), f"{path}: 操作缺少有效的 scene 或 name")
    # The CLI executes actions in scene order, keeping the file order within each scene.
    return [[step["scene"], step["name"]] for scene in SCENES
            for step in steps if step["scene"] == scene]


def capture(args, zip_path, digest):
    bundle = args.out.resolve()
    actions = [path.resolve() for path in args.actions]
    plans = [action_plan(path) for path in actions]
    cli = shutil.which(os.environ.get("DOUYIN_PREVIEW_CLI") or CLI)
    if cli is None and not os.environ.get("DOUYIN_PREVIEW_CLI"):
        cli = shutil.which(str(Path.home() / ".local/bin" / CLI))
    require(cli is not None, f"找不到 {CLI}")
    env = dict(os.environ, DOUYIN_PREVIEW_CLI=str(Path(cli).resolve()), DOUYIN_INTERACT_BRIDGE_NO_UPDATE_CHECK="1")
    preview = ["bash", str(SCRIPTS / "web-preview.sh"), "selftest", str(zip_path)]
    if args.lane:
        preview.extend(["--lane", args.lane])
    commands = {} if args.selftest_only else {
        "check-zip": [env["DOUYIN_PREVIEW_CLI"], "check", str(zip_path), "--json"],
        "static-zip": [sys.executable, str(SCRIPTS / "check-canvas2d.py"), str(zip_path)],
    }
    commands["detail-cold"] = preview + ["--scene", "detail"]
    commands.update({f"actions-{i}": preview + ["--actions", str(path)] for i, path in enumerate(actions, 1)})

    inputs = fingerprints(digest, env, args.lane, actions, not args.selftest_only)
    previous = reusable_capture(args.reuse_from, digest)
    bundle.mkdir()
    checks = {}
    files = {}
    reused = {}
    for name, command in commands.items():
        if name not in ("check-zip", "static-zip"):
            command.extend(["--evidence", str(bundle / name)])
        report = bundle / f"{name}.json"
        log = bundle / f"{name}.log"
        if evidence := reuse_check(previous, name, inputs.get(name), bundle):
            checks[name] = 0
            reused[name] = evidence
        else:
            with report.open("wb") as stdout, log.open("wb") as stderr:
                completed = subprocess.run(command, stdout=stdout, stderr=stderr, env=env, check=False)
            checks[name] = completed.returncode
        for path in (report, log, *sorted((bundle / name).glob("*.png"))):
            files[path.relative_to(bundle).as_posix()] = sha256(path)
        summary = bundle / name / "selftest-report.json"
        if summary.is_file():
            files[summary.relative_to(bundle).as_posix()] = sha256(summary)

    require(sha256(zip_path) == digest, "取证期间 ZIP 已变化，请固定候选后重新取证")
    require(inputs == fingerprints(digest, env, args.lane, actions, not args.selftest_only),
            "取证期间校验环境或操作用例已变化，请重试")
    manifest = {"sha256": digest, "checks": checks, "files": files, "action_plans": plans,
                "inputs": inputs, "reused": reused, "finished_at": datetime.now(timezone.utc).isoformat()}
    findings = []
    verify_capture(bundle, manifest, {}, findings, commands)
    (bundle / "capture.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"ok": not findings, "sha256": digest, "capture": str(bundle / "capture.json"),
            "checks": checks, "reused": reused, "findings": findings}


def reusable_capture(path, digest):
    if path is None:
        return None
    manifest_path = (path / "capture.json" if path.is_dir() else path).resolve()
    try:
        manifest = load_json(manifest_path)
        if (manifest.get("sha256") == digest and nonempty_text(manifest.get("finished_at"))
                and all(isinstance(manifest.get(key), dict) for key in ("inputs", "reused", "checks", "files"))
                and isinstance(manifest.get("action_plans"), list)):
            return manifest_path, manifest
    except (OSError, ValueError):
        pass
    return None


def reuse_check(previous, name, fingerprint, bundle):
    if not previous or not fingerprint:
        return None
    path, manifest = previous
    if manifest["inputs"].get(name) != fingerprint:
        return None
    files = manifest["files"]
    try:
        report = read_check(path.parent, manifest, name)
        if name.startswith("actions-") and int(name.split("-")[1]) > len(manifest["action_plans"]):
            return None
        findings = []
        verify_capture(path.parent, manifest, {}, findings, {name})
        if findings:
            return None
        if name == "check-zip":
            container = report.get("container")
            if not isinstance(container, dict) or container.get("status") not in ("passed", "not_applicable"):
                return None
            api_compat = report.get("api_compatibility")
            if isinstance(api_compat, dict) and api_compat.get("status") == "failed":
                return None
        keys = [f"{name}.json", f"{name}.log"]
        keys.extend(key for key in files if Path(key).parent.as_posix() == name and Path(key).suffix == ".png")
        if (summary := f"{name}/selftest-report.json") in files:
            keys.append(summary)
        sources = [check_file(path.parent, files, key) for key in keys]
    except (OSError, ValueError, TypeError, KeyError):
        return None
    for key, source in zip(keys, sources):
        destination = bundle / key
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
        require(sha256(destination) == files[key], f"复用期间证据已变化 {key}")
    earlier = manifest["reused"].get(name)
    ran_at = earlier.get("ran_at") if isinstance(earlier, dict) else None
    return {"from": str(path), "ran_at": ran_at or manifest["finished_at"]}


def check_file(bundle, files, key):
    path = bundle / key
    require(path.resolve().is_relative_to(bundle) and path.is_file(), f"缺少取证文件 {key}")
    require(key in files and sha256(path) == files[key], f"取证文件的 SHA-256 不匹配 {key}")
    return path


def png_path(path):
    with path.open("rb") as source:
        header = source.read(24)
        source.seek(max(24, path.stat().st_size - 12))
        end = source.read(12)
    require(len(header) == 24 and header[:16] == b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR"
            and int.from_bytes(header[16:20], "big") > 0 and int.from_bytes(header[20:24], "big") > 0
            and end == b"\0\0\0\0IEND\xaeB`\x82",
            f"截图需要有效的 PNG 文件 {path}")
    return path


def read_check(bundle, manifest, name):
    code = manifest["checks"].get(name)
    require(type(code) is int and code == 0, f"{name}: 缺少成功的命令退出码，查看对应日志")
    report = load_json(check_file(bundle, manifest["files"], f"{name}.json"))
    require(report.get("ok") is True, f"{name}: 报告未通过")
    return report


def selftest_images(bundle, files, name, run, dpr, plan=None):
    require(type(run.get("device_pixel_ratio")) is int and run["device_pixel_ratio"] == dpr,
            f"{name}: 缺少 DPR {dpr} 自检结果")
    require(run.get("startup") == run.get("stability") == "passed"
            and not run.get("error") and not run.get("webgl_errors"), f"{name}: DPR {dpr} 启动或运行未通过")
    if plan is None:
        stages = {"detail-init": ("detail-cold", "detail")}
    else:
        require(run.get("round_trip") == run.get("actions") == "passed", f"{name}: DPR {dpr} 操作或往返未通过")
        steps = run.get("steps")
        require(isinstance(steps, list) and all(isinstance(step, dict) for step in steps)
                and [[step.get("scene"), step.get("name")] for step in steps] == plan
                and all(step.get("status") == "passed" for step in steps), f"{name}: DPR {dpr} 操作步骤缺失或未通过")
        stages = {"feed-init": ("feed-init", "feed"), "detail": ("detail", "detail"),
                  "feed-return": ("feed-return", "feed-return")}
        stages.update({f"action-{i:02d}": ("action", scene) for i, (scene, _) in enumerate(plan, 1)})

    evidence = run.get("evidence")
    require(isinstance(evidence, list) and all(nonempty_text(item) for item in evidence), f"{name}: DPR {dpr} 缺少截图列表")
    images = {}
    for stage, label in stages.items():
        prefix = f"dpr-{dpr}-{stage}-"
        matches = [Path(item).name for item in evidence if Path(item).name.startswith(prefix)
                   and Path(item).suffix == ".png"]
        require(len(matches) == 1, f"{name}: 缺少唯一的 DPR {dpr} {stage} 截图")
        key = f"{name}/{matches[0]}"
        png_path(check_file(bundle, files, key))
        images[key] = label
    return images


def verify_capture(bundle, manifest, images, findings, names=None):
    for name in ("check-zip", "static-zip"):
        if names is not None and name not in names:
            continue
        try:
            report = read_check(bundle, manifest, name)
            require(report.get("errors") == [], f"{name}: 缺少空 errors 列表")
            if name == "check-zip":
                api_compat = report.get("api_compatibility")
                if isinstance(api_compat, dict):
                    require(api_compat.get("status") != "failed", f"{name}: api_compatibility 未通过")
        except (OSError, ValueError) as error:
            findings.append(str(error))

    for name, plan in [("detail-cold", None)] + [(f"actions-{i}", plan)
                                                 for i, plan in enumerate(manifest["action_plans"], 1)]:
        if names is not None and name not in names:
            continue
        try:
            report = read_check(bundle, manifest, name)
            require(isinstance(report.get("report"), dict) and report["report"].get("errors") == [],
                    f"{name}: 缺少无运行错误的模拟器报告")
            selftest = report.get("selftest")
            require(isinstance(selftest, dict), f"{name}: 缺少 selftest")
            if plan is None:
                images.update(selftest_images(bundle, manifest["files"], name, selftest, 1))
                continue
            runs = selftest.get("pixel_ratio_runs")
            require(isinstance(runs, list) and len(runs) == 2 and all(isinstance(run, dict) for run in runs),
                    f"{name}: 需要 DPR 1 和 2 两份操作结果")
            policy_hashes = set()
            for dpr, run in enumerate(runs, 1):
                images.update(selftest_images(bundle, manifest["files"], name, run, dpr, plan))
                env_info = run.get("environment")
                if isinstance(env_info, dict) and nonempty_text(env_info.get("policy_sha256")):
                    policy_hashes.add(env_info["policy_sha256"])
            require(len(policy_hashes) <= 1, f"{name}: DPR 1 和 2 的 API 策略摘要不一致")
        except (OSError, ValueError) as error:
            findings.append(str(error))


def required_assertions(path):
    features = load_json(path).get("features")
    require(isinstance(features, list) and features, "玩法清单缺少 features")
    required = set()
    for feature in features:
        require(isinstance(feature, dict) and nonempty_text(feature.get("id"))
                and type(feature.get("required")) is bool, "玩法项需要 id 和 required 布尔值")
        if not feature["required"]:
            continue
        assertions = feature.get("assertions")
        require(isinstance(assertions, list) and assertions, f"{feature['id']}: 必保玩法缺少断言")
        for item in assertions:
            require(isinstance(item, dict) and nonempty_text(item.get("id")), f"{feature['id']}: 断言缺少 id")
            assertion_id = item["id"]
            require(assertion_id not in required, f"断言 ID 重复: {assertion_id}")
            required.add(assertion_id)
    require(required, "玩法清单没有必验断言")
    return required


def verify_review(required, path, review, bundle, images, findings):
    assertions = review.get("assertions")
    require(isinstance(assertions, dict), "验收记录缺少 assertions")
    for name in sorted(required):
        item = assertions.get(name)
        if not isinstance(item, dict) or item.get("result") != "passed":
            findings.append(f"{name}: 必验断言未通过或未覆盖")
            continue
        evidence = item.get("evidence")
        if not isinstance(evidence, list) or not evidence or not all(
            nonempty_text(entry) and (path.parent / entry).is_file() and (path.parent / entry).stat().st_size > 0
            for entry in evidence
        ):
            findings.append(f"{name}: 缺少可读取的断言证据")

    comparisons = review.get("comparisons")
    require(isinstance(comparisons, list), "验收记录缺少 comparisons")
    covered = set()
    for i, item in enumerate(comparisons, 1):
        try:
            require(isinstance(item, dict) and all(nonempty_text(item.get(key))
                    for key in ("scene", "state", "original", "candidate", "notes")), "需要场景、状态、两张截图及复核说明")
            require(item.get("result") == "passed", "原版画面对照未通过或未覆盖")
            if "checks" in item:
                checks = item["checks"]
                require(isinstance(checks, dict), "L3 视觉核验 checks 需要 JSON 对象")
                for dim in ("assets", "background", "layers", "alignment"):
                    require(checks.get(dim) == "passed", f"L3 视觉核验项 {dim} 未通过或缺失")
            candidate = item["candidate"]
            require(candidate in images and images[candidate][1] == item["scene"],
                    "候选截图需要来自本 ZIP 的通过记录，且对应同一场景")
            original = (path.parent / item["original"]).resolve()
            require(not original.is_relative_to(bundle) and not original.samefile(bundle / candidate),
                    "原版截图需要独立取证")
            png_path(original)
            covered.add(images[candidate][0])
        except (OSError, ValueError) as error:
            findings.append(f"第 {i} 组原版对照: {error}")
    missing = REQUIRED_COMPARISONS - covered
    if missing:
        findings.append("缺少原版对照: " + ", ".join(sorted(missing)))


def verify(args, zip_path, digest):
    bundle = args.capture.resolve()
    manifest = load_json(bundle / "capture.json")
    review = load_json(args.review)
    require(manifest.get("sha256") == review.get("sha256") == digest, "ZIP、取证记录和人工验收记录的 SHA-256 不一致")
    plans = manifest.get("action_plans")
    require(isinstance(plans, list) and plans and all(
        isinstance(plan, list) and 1 <= len(plan) <= 12 and all(
            isinstance(step, list) and len(step) == 2 and step[0] in SCENES and nonempty_text(step[1])
            for step in plan
        ) for plan in plans
    ), "取证记录缺少有效的操作计划")
    expected_checks = {"check-zip", "static-zip", "detail-cold"}
    expected_checks.update(f"actions-{i}" for i in range(1, len(plans) + 1))
    require(isinstance(manifest.get("checks"), dict) and set(manifest["checks"]) == expected_checks
            and isinstance(manifest.get("files"), dict), "取证记录不完整")
    required = required_assertions(args.features)
    images = {}
    findings = []
    verify_capture(bundle, manifest, images, findings)
    verify_review(required, args.review, review, bundle, images, findings)
    require(sha256(zip_path) == digest, "核验期间 ZIP 已变化")
    return {"ok": not findings, "zip": str(zip_path), "sha256": digest,
            "capture": str(bundle / "capture.json"), "features": str(args.features.resolve()),
            "review": str(args.review.resolve()), "required_assertions": sorted(required), "findings": findings}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="mode", required=True)
    record = sub.add_parser("capture", help="运行现有检查和模拟器，保存按 ZIP SHA-256 关联的证据")
    record.add_argument("zip", type=Path)
    record.add_argument("--actions", action="append", type=Path, required=True, help="可重复传入操作用例")
    record.add_argument("--out", type=Path, required=True, help="新的工程外证据目录")
    record.add_argument("--lane", help="透传给 Web 自检脚本")
    record.add_argument("--reuse-from", type=Path, help="已有取证目录或 capture.json")
    record.add_argument("--selftest-only", action="store_true", help="仅运行浏览器自检，已另做工程校验时使用")
    check = sub.add_parser("verify", help="核验取证结果与人工原版对照")
    check.add_argument("zip", type=Path)
    check.add_argument("--capture", type=Path, required=True)
    check.add_argument("--features", type=Path, required=True)
    check.add_argument("--review", type=Path, required=True)
    args = parser.parse_args()
    try:
        zip_path = args.zip.resolve()
        require(zip_path.suffix.lower() == ".zip" and zip_path.is_file() and is_zipfile(zip_path), "需要可读的最终 ZIP")
        result = (capture if args.mode == "capture" else verify)(args, zip_path, sha256(zip_path))
    except (OSError, ValueError) as error:
        result = {"ok": False, "findings": [str(error)]}
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
