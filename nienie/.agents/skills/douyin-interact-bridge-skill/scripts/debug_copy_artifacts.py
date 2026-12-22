#!/usr/bin/env python3
"""Copy debug test inputs, track reversible GM instrumentation, and verify clean delivery."""
import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import shutil
import stat
import sys
import uuid
import zipfile

sys.dont_write_bytecode = True

IGNORED = {".git", ".svn", "node_modules", "__pycache__", ".douyin-interact-bridge-cli"}
TEST_TOKENS = (b"GD_DEBUG", b"PMDebug", b"perf-game.js", b"DOUBRIDGE_DEBUG_TEST_",
               b"DOUBRIDGE_PERF_TEST_")


def digest(path):
    result = hashlib.sha256()
    files = [path] if path.is_file() else sorted(path.rglob("*"))
    for item in files:
        relative = item.relative_to(path if path.is_dir() else path.parent)
        if not item.is_file() or (path.is_dir() and any(part in IGNORED for part in relative.parts)):
            continue
        if path.is_dir():
            result.update(relative.as_posix().encode() + b"\0" + str(item.stat().st_size).encode() + b"\0")
        with item.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                result.update(chunk)
    return result.hexdigest()


def save(path, value):
    temporary = path.with_suffix(".partial")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.chmod(0o600)
    temporary.replace(path)


def load(path):
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"记录须是 JSON 对象：{path}")
    return value


def inside(root, path):
    return path == root or root in path.parents


def copy_inputs(directory, inputs, label="debug"):
    """Copies are siblings of originals. Resume never overwrites an existing copy."""
    ledger = directory / "artifacts.json"
    originals = sorted({path.resolve() for path in inputs if path}, key=lambda path: len(path.parts))
    if ledger.exists():
        data = load(ledger)
        if data["inputs"] != [str(path) for path in originals]:
            raise ValueError("此 Workspace 的包体副本属于其他输入，请使用独立 Workspace")
        check_originals(data)
        for item in data["copies"]:
            if not Path(item["copy"]).exists() or not Path(item["root"]).is_dir():
                raise ValueError("已记录的测试副本丢失，请核对路径或用新 Workspace 重新准备")
    else:
        data = {"inputs": [str(path) for path in originals], "copies": [], "injections": []}
        save(ledger, data)
    suffix = hashlib.sha256(str(directory.resolve()).encode()).hexdigest()[:10]
    for original in originals:
        if any(inside(Path(item["original"]), original) for item in data["copies"]):
            continue
        if not original.exists():
            raise ValueError(f"找不到互动内容包体或源码：{original}")
        name = original.stem if original.is_file() else original.name
        copied = original.with_name(name + ".gd-" + label + "-" + suffix + (original.suffix if original.is_file() else ""))
        root = copied.with_suffix("") if original.is_file() else copied
        if copied.exists() or root.exists():
            raise ValueError(f"副本路径已存在但没有可恢复记录，禁止覆盖：{copied}")
        original_digest = digest(original)
        if original.is_dir():
            try:
                shutil.copytree(original, copied, ignore=shutil.ignore_patterns(*IGNORED))
            except BaseException:
                if copied.exists():
                    shutil.rmtree(copied)
                raise
        else:
            shutil.copy2(original, copied)
            root.mkdir()
            try:
                with zipfile.ZipFile(copied) as archive:
                    names = set()
                    for info in archive.infolist():
                        target = (root / info.filename).resolve()
                        if (not inside(root, target) or "\\" in info.filename
                                or stat.S_ISLNK(info.external_attr >> 16) or target in names):
                            raise ValueError(f"ZIP 含越界、链接或重复条目：{info.filename}")
                        names.add(target)
                    archive.extractall(root)
            except BaseException as error:
                shutil.rmtree(root)
                copied.unlink()
                if isinstance(error, zipfile.BadZipFile):
                    raise ValueError(f"无效的互动内容 ZIP：{original}") from error
                raise
        if digest(original) != original_digest:
            shutil.rmtree(root)
            if copied != root:
                copied.unlink()
            raise ValueError("复制过程中原输入发生变化，请停止原工程写入后重新准备")
        data["copies"].append({"original": str(original), "copy": str(copied),
                               "root": str(root), "original_sha256": original_digest})
        save(ledger, data)
    return data


def check_originals(data):
    for item in data["copies"]:
        original = Path(item["original"])
        if not original.exists() or digest(original) != item["original_sha256"]:
            raise ValueError(f"原包或原工程与副本创建时不一致，不能交付：{original}")


def target_file(data, value):
    path = Path(value).expanduser().resolve()
    if not any(inside(Path(item["root"]), path) for item in data["copies"]):
        raise ValueError("注入只允许写同级测试副本中的文件")
    # Resolved paths also reject symlinks that would escape a writable copy.
    return path


def entries(path, depth=0):
    """Inspect archive contents, including nested ZIPs, without extracting."""
    def archive_entries(blob, prefix, level):
        if level > 8:
            raise ValueError("嵌套 ZIP 超过检查深度，不能确认清理完成")
        with zipfile.ZipFile(io.BytesIO(blob)) as archive:
            for info in archive.infolist():
                name = prefix + info.filename
                if not info.is_dir():
                    value = archive.read(info)
                    yield name, value
                    if value.startswith(b"PK\x03\x04"):
                        yield from archive_entries(value, name + "/", level + 1)
    if path.is_file():
        yield from archive_entries(path.read_bytes(), "", depth)
    else:
        for item in path.rglob("*"):
            relative = item.relative_to(path)
            if item.is_file() and not any(part in IGNORED for part in relative.parts):
                blob = item.read_bytes()
                yield relative.as_posix(), blob
                if blob.startswith(b"PK\x03\x04"):
                    yield from archive_entries(blob, relative.as_posix() + "/", depth + 1)


def assert_clean(data, package=None):
    injections = [*data.get("removed_injections", []), *data["injections"]]
    needles = [*TEST_TOKENS]
    needles.extend(item["marker"].encode() for item in injections if item.get("marker"))
    names = {Path(item["path"]).name for item in injections if item["kind"] == "file"}
    roots = [Path(item["root"]) for item in data["copies"]]
    for root in [*roots, *([package] if package else [])]:
        if not root.exists():
            raise ValueError(f"清理检查目标不存在：{root}")
        for name, blob in entries(root):
            if Path(name).name in names or any(token in blob or token in name.encode() for token in needles):
                raise ValueError(f"仍含测试注入代码或文件，禁止交付：{root} / {name}")
    # Replacement records also catch injected flags/configuration without a GD token.
    for item in injections:
        if item["kind"] == "replacement":
            path = Path(item["path"])
            if path.exists() and item["after"] in path.read_text(encoding="utf-8"):
                raise ValueError(f"仍含测试配置：{path}")
            if package and any(item["after"].encode() in blob for _, blob in entries(package)):
                raise ValueError("最终包仍含登记的测试配置")


def sync_archives(data):
    for item in data["copies"]:
        copied, root = Path(item["copy"]), Path(item["root"])
        if copied == root:
            continue
        temporary = copied.with_suffix(".partial")
        with zipfile.ZipFile(temporary, "w", zipfile.ZIP_DEFLATED) as archive:
            for path in sorted(root.rglob("*")):
                relative = path.relative_to(root)
                if path.is_file() and not any(part in IGNORED for part in relative.parts):
                    archive.write(path, relative.as_posix())
        temporary.replace(copied)


def ready(ledger, product):
    data = load(ledger)
    check_originals(data)
    product = target_file(data, product)
    if not product.is_dir():
        raise ValueError("--product 须是已构建、已注入的可上传目录")
    if not data["injections"]:
        raise ValueError("尚未登记可移除的测试注入，禁止跳过 GD_DEBUG 接入")
    if not any(b"GD_DEBUG" in blob or b"PMDebug" in blob for _, blob in entries(product)):
        raise ValueError("上传目录缺少 GD_DEBUG／对应引擎调试接入；先完成注入和构建")
    sync_archives(data)
    data["prepared"] = {"product": str(product), "sha256": digest(product)}
    data.pop("cleaned_at", None)
    save(ledger, data)
    return data["prepared"]


def clean(ledger):
    data = load(ledger)
    check_originals(data)
    # Compute every edit before writing; malformed markers cannot cause partial cleanup.
    edits, deletions = {}, []
    for item in reversed(data["injections"]):
        path = target_file(data, item["path"])
        if item["kind"] == "file":
            if path.exists():
                if digest(path) != item["sha256"]:
                    raise ValueError(f"测试文件已被修改；先核对并保留业务修复，再移除：{path}")
                deletions.append(path)
            continue
        text = edits.get(path, path.read_text(encoding="utf-8"))
        if item["kind"] == "block":
            begin, end = item["begin"], item["end"]
            if begin not in text and end not in text:
                continue
            if text.count(begin) != 1 or text.count(end) != 1 or text.index(end) < text.index(begin):
                raise ValueError(f"注入边界损坏，必须人工核对后清理：{path}")
            start, stop = text.index(begin), text.index(end) + len(end)
            text = text[:start] + text[stop:]
        else:
            if item["after"] not in text:
                if item["before"] in text:
                    continue
                raise ValueError(f"测试配置已变化，必须人工核对后清理：{path}")
            if text.count(item["after"]) != 1:
                raise ValueError(f"测试配置匹配不唯一：{path}")
            text = text.replace(item["after"], item["before"], 1)
        edits[path] = text
    for path, text in edits.items():
        path.write_text(text, encoding="utf-8")
    for path in deletions:
        path.unlink()
    for item in data["injections"]:
        path = Path(item["path"])
        if item["kind"] == "file" and path.exists():
            raise ValueError(f"测试文件尚未移除：{path}")
        if path.exists() and item.get("marker") and item["marker"] in path.read_text(encoding="utf-8"):
            raise ValueError(f"测试代码尚未移除：{path}")
    # Generated bundles can still contain the old injection until rebuilt.
    # The delivery verifier scans both rebuilt roots and the final ZIP.
    sync_archives(data)
    data.setdefault("removed_injections", []).extend(data["injections"])
    data["injections"] = []
    data["cleaned_at"] = datetime.now(timezone.utc).isoformat()
    data.pop("prepared", None)
    save(ledger, data)
    return {"cleaned_at": data["cleaned_at"], "next": "重新构建干净包并 check／功能自检，再执行 verify"}


def verify_delivery(ledger, package, version, write_proof=True):
    data = load(ledger)
    check_originals(data)
    if not data.get("cleaned_at"):
        raise ValueError("没有测试代码清理记录，禁止返回测试通过或最终包")
    package = Path(package).expanduser().resolve()
    protected = {Path(item[key]) for item in data["copies"] for key in ("original", "copy")}
    if not package.is_file() or package.suffix.lower() != ".zip" or package in protected:
        raise ValueError("最终包须是独立的干净 ZIP；禁止交付原包或测试副本 ZIP")
    if not version:
        raise ValueError("须绑定已复测的当前平台版本")
    assert_clean(data, package)
    proof = {"path": str(package), "sha256": digest(package), "size_bytes": package.stat().st_size,
             "version": version, "cleaned_at": data["cleaned_at"], "instrumentation_removed": True,
             "clean_roots": [{"path": item["root"], "sha256": digest(Path(item["root"]))}
                             for item in data["copies"]]}
    if write_proof:
        save(ledger.parent / "delivery.json", proof)
    return proof


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ledger", required=True)
    parser.add_argument("action", choices=("copy", "inject", "new-file", "replace", "ready", "clean", "verify"))
    parser.add_argument("--input", action="append", type=Path, default=[])
    for name in ("file", "code-file", "old-file", "anchor", "product", "package", "version"):
        parser.add_argument("--" + name, default="")
    parser.add_argument("--syntax", choices=("js", "html", "hash"), default="js")
    parser.add_argument("--position", choices=("prepend", "append", "before"), default="append")
    options = parser.parse_args()
    ledger = Path(options.ledger).expanduser().resolve()
    try:
        if options.action == "copy":
            if not options.input or ledger.name != "artifacts.json":
                raise ValueError("copy 需要 --input 和名为 artifacts.json 的记录路径")
            ledger.parent.mkdir(parents=True, exist_ok=True)
            result = copy_inputs(ledger.parent, options.input, label="debug")
        elif options.action == "ready":
            result = ready(ledger, options.product)
        elif options.action == "clean":
            result = clean(ledger)
        elif options.action == "verify":
            result = verify_delivery(ledger, options.package, options.version)
        else:
            data = load(ledger)
            check_originals(data)
            path = target_file(data, options.file)
            code = Path(options.code_file).read_text(encoding="utf-8")
            if not code:
                raise ValueError("注入内容不能为空")
            if options.action == "new-file":
                if path.exists():
                    raise ValueError("新增测试文件不能覆盖已有文件")
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(code, encoding="utf-8")
                item = {"kind": "file", "path": str(path), "sha256": digest(path)}
            else:
                text = path.read_text(encoding="utf-8")
                if options.action == "replace":
                    before = Path(options.old_file).read_text(encoding="utf-8")
                    if not before or text.count(before) != 1 or before in code:
                        raise ValueError("配置替换须有唯一旧片段，且新片段不能包含整个旧片段")
                    updated = text.replace(before, code, 1)
                    item = {"kind": "replacement", "path": str(path), "before": before, "after": code}
                else:
                    marker = "DOUBRIDGE_DEBUG_TEST_" + uuid.uuid4().hex
                    comments = {"js": ("/* ", " */"), "html": ("<!-- ", " -->"), "hash": ("# ", "")}
                    left, right = comments[options.syntax]
                    begin, end = "\n" + left + marker + "_BEGIN" + right + "\n", "\n" + left + marker + "_END" + right + "\n"
                    block = begin + code + end
                    if options.position == "before":
                        if not options.anchor or text.count(options.anchor) != 1:
                            raise ValueError("--anchor 须唯一匹配插入位置")
                        offset = text.index(options.anchor)
                    else:
                        offset = 0 if options.position == "prepend" else len(text)
                    updated = text[:offset] + block + text[offset:]
                    item = {"kind": "block", "path": str(path), "marker": marker, "begin": begin, "end": end}
                path.write_text(updated, encoding="utf-8")
            data["injections"].append(item)
            data.pop("prepared", None)
            data.pop("cleaned_at", None)
            save(ledger, data)
            result = item
        print(json.dumps({"ok": True, **result}, ensure_ascii=False))
        return 0
    except (ValueError, KeyError, OSError, zipfile.BadZipFile) as error:
        print(json.dumps({"ok": False, "error": str(error)}, ensure_ascii=False))
        return 3


if __name__ == "__main__":
    sys.exit(main())
